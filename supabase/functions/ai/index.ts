// Supabase Edge Function "ai". Keys live in Supabase secrets GROQ_API_KEY and GEMINI_API_KEY.
// Deploy with "Verify JWT" ON. Only signed-in, approved users with AI access get an answer.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { cleanBody, cleanCfg, corsOrigin, isAllowed, MAX_REQ_BYTES, runAi } from './core.ts';

const BASE_CORS = {
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};
// Only the live site and the Android app (https://localhost) get an Access-Control-Allow-Origin header.
function cors(req: Request): Record<string, string> {
  const o = corsOrigin(req.headers.get('Origin'));
  return o ? { ...BASE_CORS, 'Access-Control-Allow-Origin': o } : BASE_CORS;
}
const json = (req: Request, o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

// Per-instance limit: 30 calls a minute for each person.
const hits = new Map<string, number[]>();
function limited(uid: string): boolean {
  const now = Date.now();
  const a = (hits.get(uid) || []).filter((t) => now - t < 60000);
  a.push(now); hits.set(uid, a);
  return a.length > 30;
}

let cfgCache: { at: number; cfg: ReturnType<typeof cleanCfg> } | null = null;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json(req, { why: 'other', detail: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json(req, { why: 'auth', detail: 'not signed in' }, 401);
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: u, error: ue } = await admin.auth.getUser(token);
  if (ue || !u?.user) return json(req, { why: 'auth', detail: 'not signed in' }, 401);

  // Same rule as the old get_ai_keys: is_admin() OR (approved AND ai_access).
  // is_admin() is called with the CALLER's JWT (not the service role) so it sees auth.uid().
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: 'Bearer ' + token } }, auth: { persistSession: false } });
  const { data: adm } = await asUser.rpc('is_admin');
  const { data: prof } = await admin.from('profiles').select('status,ai_access').eq('id', u.user.id).maybeSingle();
  if (!isAllowed(adm === true, prof)) return json(req, { why: 'notallowed', detail: 'not approved or AI switch off' }, 403);
  if (limited(u.user.id)) return json(req, { why: 'busy', detail: 'rate limit' }, 429);

  const raw = await req.text();
  if (raw.length > MAX_REQ_BYTES) return json(req, { why: 'other', detail: 'request too big' }, 413);
  let msg: any = null;
  try { msg = JSON.parse(raw); } catch (_) { /* handled below */ }
  const body = cleanBody(msg && msg.body);
  if (!body) return json(req, { why: 'other', detail: 'bad request' }, 400);

  if (!cfgCache || Date.now() - cfgCache.at > 60000) {
    let row = null;
    try { const r = await admin.from('ai_config').select('provider_order,groq_models,gemini_models').eq('id', 1).maybeSingle(); row = r.data; } catch (_) { /* use defaults */ }
    cfgCache = { at: Date.now(), cfg: cleanCfg(row) };
  }
  const t = Math.min(Math.max(Number(msg.timeoutMs) || 20000, 4000), 28000);
  const r = await runAi(fetch, { groq: Deno.env.get('GROQ_API_KEY') || '', gemini: Deno.env.get('GEMINI_API_KEY') || '' }, cfgCache.cfg, body, t);
  if (r.text) return json(req, { text: r.text, provider: r.provider, model: r.model });
  return json(req, { why: r.why || 'other', detail: r.detail || '' }, r.why === 'busy' ? 503 : 502);
});
