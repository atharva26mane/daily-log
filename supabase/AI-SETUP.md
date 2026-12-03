# AI server function: setup, deploy, rotate keys

No keys are stored in this repo. They live only in Supabase secrets.

## A. Add the secrets (once)
1. Open https://supabase.com/dashboard and open your Daily Log project.
2. Left menu: **Edge Functions**.
3. At the top, click **Secrets** (also called "Manage secrets").
4. Click **Add new secret**. Name: `GROQ_API_KEY`. Value: paste your Groq key. Click **Save**.
5. Click **Add new secret** again. Name: `GEMINI_API_KEY`. Value: paste your Gemini key. Click **Save**.
6. Do not add `SUPABASE_URL`, `SUPABASE_ANON_KEY` or `SUPABASE_SERVICE_ROLE_KEY`. Supabase adds them for you.

## B. Create the model list (once)
1. Left menu: **SQL Editor** > **New query**.
2. Open `supabase/ai_config.sql` from this repo, copy everything, paste it in, click **Run**.
3. Check: **Table Editor** > `ai_config` has one row (id 1). To change models or the order later, edit that row. The function re-reads it every minute. If the row is deleted, built-in defaults are used.

## C. Deploy the function
1. Left menu: **Edge Functions** > **Deploy a new function** > **Via Editor**.
2. Function name: `ai` (exactly).
3. Delete the sample code. Open `supabase/functions/ai/index.ts` (ONE file, nothing else to add), copy all, paste.
4. Click **Deploy function**.
5. (Developers: `index.ts` is generated from `core.ts` + `server.ts` by `node scripts/build-ai-function.mjs`.)
6. Open the function > **Details** (or Settings). Make sure **Verify JWT** is **ON**.
7. Who is allowed: the same rule as the old `get_ai_keys`: `is_admin()` OR (approved AND `ai_access`). The function calls `public.is_admin()` with the caller's own login token. If an admin is refused, run `grant execute on function public.is_admin() to authenticated;` in the SQL Editor.
8. Browsers may only call the function from the live site (`https://daily-log-5jbg.onrender.com`) and the app (`https://localhost`).
9. Test: open the website or app-test, Settings > AI helper > "Check my AI access". It should say "Server AI is on for this account" and "AI call worked via server groq ...".

## D. Rotate a key (Groq or Gemini)
1. Make a NEW key: Groq at https://console.groq.com/keys, Gemini at https://aistudio.google.com/apikey.
2. Supabase dashboard > **Edge Functions** > **Secrets**. Find `GROQ_API_KEY` (or `GEMINI_API_KEY`), click it > edit, paste the new key, **Save**. It applies within about a minute. No redeploy.
3. Test: in the app, Settings > AI helper > "Check my AI access".
4. Only after it works: delete the OLD key at Groq or Google.
5. If the app said "AI is busy" after rotating, the new key was probably pasted wrongly (extra space). Edit the secret and save again.

## E. Order for removing the old keys path (do not skip steps)
1. You add the secrets and deploy the function (A, B, C).
2. You test app-test on your phone.
3. Claude removes the old `get_ai_keys` path and the "use my own key" option in one small commit. You merge it, and the live site deploys.
4. Only then run the SQL in the next section.
5. Then rotate both keys (D).

Never drop the RPC before the live site stops using it.

## F. SQL for step 4 (run ONLY after the new site is live)
```sql
do $$
declare r record;
begin
  -- drops every version of the old key functions, whatever their arguments
  for r in select oid::regprocedure as f from pg_proc
           where proname in ('get_ai_keys', 'set_ai_keys') and pronamespace = 'public'::regnamespace loop
    execute 'drop function ' || r.f;
  end loop;
end $$;
update public.app_config set groq_key = null, gemini_key = null where id = 1;
```
Before running it, if you want to confirm who is allowed, this shows the rule the old function uses:
```sql
select pg_get_functiondef('public.get_ai_keys'::regproc);
```
The new function allows exactly: `profiles.status = 'approved'` AND `profiles.ai_access = true`. If the definition above shows a different rule (for example admin is always allowed), tell Claude and it will be matched.
