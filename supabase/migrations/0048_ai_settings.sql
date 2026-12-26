-- 0048: server-only secrets for the in-app AI assistant (the Gemini API key).
-- RLS is on with NO policies and every client role is revoked, so only the service role
-- (the ai-assistant edge function) can read it. The key itself is never stored in git.
create table if not exists public.app_secrets (
  name text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from public, anon, authenticated;
