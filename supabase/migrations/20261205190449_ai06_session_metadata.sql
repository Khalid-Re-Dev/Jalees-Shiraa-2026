-- AI-06A candidate: isolated test environment only; not applied or verified.
-- Do not store raw learner text or enable production identity with this migration.
begin;

create table public.jalees_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('general', 'majlis')),
  lifecycle text not null default 'active' check (lifecycle in ('active', 'completed', 'revoked')),
  epoch uuid not null default gen_random_uuid(),
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create index jalees_sessions_owner_idx on public.jalees_sessions(owner_id);
alter table public.jalees_sessions enable row level security;
revoke all on table public.jalees_sessions from public, anon, authenticated, service_role;
grant select on table public.jalees_sessions to authenticated;
grant select, insert, update, delete on table public.jalees_sessions to service_role;

create policy jalees_session_owner_read on public.jalees_sessions
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
    and lifecycle in ('active', 'completed')
    and expires_at > now()
  );

commit;
