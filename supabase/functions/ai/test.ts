// Run: deno test supabase/functions/ai/test.ts
import { cleanBody, cleanCfg, corsOrigin, DEFAULTS, isAllowed, runAi, toGroqBody } from './core.ts';

const eq = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const body = { contents: [{ parts: [{ text: 'hi' }] }], generationConfig: { responseMimeType: 'application/json' } };
const nowait = () => Promise.resolve();
const ok = (txt: string, groq: boolean) => new Response(JSON.stringify(groq ? { choices: [{ message: { content: txt } }] } : { candidates: [{ content: { parts: [{ text: txt }] } }] }), { status: 200 });
const err = (s: number) => new Response(JSON.stringify({ error: { message: 'x' } }), { status: s });

Deno.test('access: is_admin() OR (approved AND ai_access)', () => {
  eq(isAllowed(true, { status: 'pending', ai_access: false }), true, 'admin without ai_access');
  eq(isAllowed(true, null), true, 'admin with no profile row');
  eq(isAllowed(false, { status: 'approved', ai_access: true }), true, 'approved with ai_access');
  eq(isAllowed(false, { status: 'approved', ai_access: false }), false, 'approved without ai_access');
  eq(isAllowed(false, { status: 'approved', ai_access: null }), false, 'approved, ai_access null');
  eq(isAllowed(false, { status: 'pending', ai_access: true }), false, 'pending');
  eq(isAllowed(false, { status: 'blocked', ai_access: true }), false, 'blocked');
  eq(isAllowed(false, null), false, 'no profile');
});
Deno.test('cors: only the live site and https://localhost', () => {
  eq(corsOrigin('https://daily-log-5jbg.onrender.com'), 'https://daily-log-5jbg.onrender.com');
  eq(corsOrigin('https://localhost'), 'https://localhost');
  eq(corsOrigin('https://evil.example'), null);
  eq(corsOrigin('http://localhost'), null);
  eq(corsOrigin(null), null);
});
Deno.test('config: missing or bad row gives the defaults', () => {
  eq(cleanCfg(null), DEFAULTS);
  eq(cleanCfg({ groq_models: 'x', gemini_models: [], provider_order: ['evil'] }), DEFAULTS);
  eq(cleanCfg({ groq_models: ['m1'], gemini_models: ['g1'], provider_order: ['gemini', 'groq'] }), { order: ['gemini', 'groq'], groq: ['m1'], gemini: ['g1'] });
});
Deno.test('body: only known fields pass; empty is refused', () => {
  eq(cleanBody(null), null); eq(cleanBody({ contents: [] }), null);
  eq(Object.keys(cleanBody({ contents: [{}], evil: 1, tools: [] })), ['contents']);
});
Deno.test('groq body keeps system text and json mode', () => {
  const g = toGroqBody({ systemInstruction: { parts: [{ text: 'sys' }] }, ...body }, 'm');
  eq(g.messages[0], { role: 'system', content: 'sys' }); eq(g.response_format, { type: 'json_object' });
});
Deno.test('Groq answers first; Gemini is not called', async () => {
  const urls: string[] = [];
  const f = ((u: string) => { urls.push(u); return Promise.resolve(ok('{"a":1}', true)); }) as unknown as typeof fetch;
  const r = await runAi(f, { groq: 'g', gemini: 'm' }, DEFAULTS, body, 1000, nowait);
  eq(r.text, '{"a":1}'); eq(r.provider, 'groq'); eq(urls.length, 1);
});
Deno.test('Groq busy twice -> every Groq model busy -> Gemini answers', async () => {
  const f = ((u: string) => Promise.resolve(u.includes('groq') ? err(429) : ok('{"b":2}', false))) as unknown as typeof fetch;
  const r = await runAi(f, { groq: 'g', gemini: 'm' }, DEFAULTS, body, 1000, nowait);
  eq(r.provider, 'gemini'); eq(r.text, '{"b":2}');
});
Deno.test('both busy -> why busy; detail kept', async () => {
  const f = (() => Promise.resolve(err(503))) as unknown as typeof fetch;
  const r = await runAi(f, { groq: 'g', gemini: 'm' }, DEFAULTS, body, 1000, nowait);
  eq(r.why, 'busy'); eq(!!r.detail, true);
});
Deno.test('no keys on the server -> nokey', async () => {
  const r = await runAi((() => { throw new Error('no call'); }) as unknown as typeof fetch, {}, DEFAULTS, body, 1000, nowait);
  eq(r.why, 'nokey');
});
Deno.test('config order is respected (Gemini first)', async () => {
  const urls: string[] = [];
  const f = ((u: string) => { urls.push(u); return Promise.resolve(ok('{}', false)); }) as unknown as typeof fetch;
  await runAi(f, { groq: 'g', gemini: 'm' }, { ...DEFAULTS, order: ['gemini', 'groq'] }, body, 1000, nowait);
  eq(urls[0].includes('generativelanguage'), true);
});
Deno.test('404 model -> next model of same provider', async () => {
  let n = 0;
  const f = (() => Promise.resolve(++n === 1 ? err(404) : ok('{"c":3}', true))) as unknown as typeof fetch;
  const r = await runAi(f, { groq: 'g' }, DEFAULTS, body, 1000, nowait);
  eq(r.model, DEFAULTS.groq[1]);
});
