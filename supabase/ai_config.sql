-- Daily Log AI settings. Run ONCE in Supabase > SQL Editor > New query > Run. Safe to run again.
-- The "ai" Edge Function reads this row. If the row is missing, it uses built-in defaults.
create table if not exists ai_config (
  id int primary key default 1 check (id = 1),
  provider_order text[] not null default '{groq,gemini}',
  groq_models text[] not null default '{openai/gpt-oss-20b,openai/gpt-oss-120b}',
  gemini_models text[] not null default '{gemini-3.5-flash-lite,gemini-3.8-flash,gemini-flash-latest}',
  updated_at timestamptz not null default now()
);
-- Locked: no policy means phones cannot read or write it. Only the function (service role) can.
alter table ai_config enable row level security;
insert into ai_config (id) values (1) on conflict (id) do nothing;
-- To change models later, edit the row in Table Editor > ai_config. No redeploy needed (the function re-reads every minute).
