// Pure logic for the "ai" Edge Function. No secrets here. Tested by test.ts.
// The app sends a Gemini-style body; this turns it into a Groq one when needed.

export type Cfg = { order: string[]; groq: string[]; gemini: string[] };
export const DEFAULTS: Cfg = {
  order: ['groq', 'gemini'],
  groq: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'],
};
export const MAX_REQ_BYTES = 40000;
export const MAX_ANS_BYTES = 32000;

// Same rule as the old get_ai_keys: is_admin() OR (approved AND ai_access).
// isAdmin comes from public.is_admin() called with the caller's own JWT (so it sees auth.uid()).
export function isAllowed(isAdmin: boolean, p: { status?: string | null; ai_access?: boolean | null } | null | undefined): boolean {
  return isAdmin === true || ((p?.status ?? '') === 'approved' && (p?.ai_access ?? false) === true);
}

// Origins allowed to call the function: the live site and the Android app (Capacitor).
export const ALLOWED_ORIGINS = ['https://daily-log-5jbg.onrender.com', 'https://localhost'];
export function corsOrigin(origin: string | null): string | null { return origin && ALLOWED_ORIGINS.includes(origin) ? origin : null; }

// Reads the config row. Anything missing or wrong falls back to the defaults.
export function cleanCfg(row: any): Cfg {
  const list = (v: any, d: string[]) => Array.isArray(v) && v.length && v.every((x) => typeof x === 'string' && x.length < 80) ? v.slice(0, 8) : d;
  const order = list(row && row.provider_order, DEFAULTS.order).filter((k) => k === 'groq' || k === 'gemini');
  return { order: order.length ? order : DEFAULTS.order, groq: list(row && row.groq_models, DEFAULTS.groq), gemini: list(row && row.gemini_models, DEFAULTS.gemini) };
}

export function toGroqBody(body: any, model: string) {
  const msgs: any[] = [];
  let sys = body.systemInstruction && body.systemInstruction.parts ? body.systemInstruction.parts.map((p: any) => p.text).join('\n') : '';
  const gc = body.generationConfig || {};
  if (gc.responseSchema) sys += '\nReply with ONLY a JSON object that follows this schema (no other text):\n' + JSON.stringify(gc.responseSchema);
  if (sys) msgs.push({ role: 'system', content: sys.trim() });
  (body.contents || []).forEach((c: any) => {
    msgs.push({ role: c.role === 'model' ? 'assistant' : 'user', content: (c.parts || []).map((p: any) => p.text || '').join('\n') });
  });
  const out: any = { model, messages: msgs, temperature: gc.temperature == null ? 0.2 : gc.temperature };
  if (gc.responseMimeType === 'application/json') out.response_format = { type: 'json_object' };
  return out;
}

// Only these body fields are passed on. Anything else from the phone is dropped.
export function cleanBody(b: any): any | null {
  if (!b || typeof b !== 'object' || !Array.isArray(b.contents) || !b.contents.length) return null;
  const out: any = { contents: b.contents };
  if (b.systemInstruction) out.systemInstruction = b.systemInstruction;
  if (b.generationConfig) out.generationConfig = b.generationConfig;
  return out;
}

export type Result = { text?: string; provider?: string; model?: string; why?: string; detail?: string };
type Fetch = typeof fetch;

async function one(f: Fetch, kind: string, model: string, key: string, body: any, ms: number): Promise<{ text?: string; why?: string; detail?: string; retry?: boolean; next?: boolean }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const g = kind === 'groq';
    const res = await f(g ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', signal: ctrl.signal,
      headers: g ? { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key } : { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(g ? toGroqBody(body, model) : body),
    });
    if (!res.ok) {
      let msg = '';
      try { const j = await res.json(); msg = (j.error || {}).message || ''; } catch (_) { /* ignore */ }
      const busy = res.status === 429 || res.status >= 500;
      return { detail: kind + ' ' + model + ': ' + res.status + (msg ? ' - ' + String(msg).slice(0, 120) : ''), why: busy ? 'busy' : (res.status === 401 || res.status === 403) ? 'key' : 'other', retry: busy, next: res.status === 404 || res.status === 400 };
    }
    const d = await res.json();
    const raw = g ? d?.choices?.[0]?.message?.content : d?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return { detail: kind + ' ' + model + ': empty answer', why: 'other', next: true };
    return { text: String(raw) };
  } catch (e) {
    const slow = (e as any)?.name === 'AbortError';
    return { detail: kind + ': ' + (slow ? 'took too long' : 'unreachable'), why: slow ? 'slow' : 'offline', retry: true };
  } finally { clearTimeout(timer); }
}

// Groq first, then Gemini (or the order in the config row). One retry when a service is busy.
export async function runAi(f: Fetch, keys: { groq?: string; gemini?: string }, cfg: Cfg, body: any, ms = 20000, wait = (n: number) => new Promise((r) => setTimeout(r, n))): Promise<Result> {
  let last: Result = { why: 'nokey', detail: 'no provider key set on the server' };
  for (const kind of cfg.order) {
    const key = kind === 'groq' ? keys.groq : keys.gemini;
    if (!key) continue;
    for (const model of (kind === 'groq' ? cfg.groq : cfg.gemini)) {
      let r = await one(f, kind, model, key, body, ms);
      if (r.detail && r.retry) { await wait(600); r = await one(f, kind, model, key, body, ms); }
      if (r.text) {
        if (r.text.length > MAX_ANS_BYTES) return { why: 'other', detail: 'answer too long' };
        return { text: r.text, provider: kind, model };
      }
      last = { why: r.why, detail: r.detail };
      if (!r.next) break; // busy, bad key or offline: next provider
    }
  }
  return last;
}
