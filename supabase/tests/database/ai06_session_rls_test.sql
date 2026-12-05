-- Run only in a disposable Supabase database after applying AI-06A candidate.
-- Transaction rolls back all synthetic rows. Requires pgTAP (standard Supabase CLI test stack).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(10);

insert into auth.users (id, aud, role, email) values
('00000000-0000-4000-8000-000000000061','authenticated','authenticated','ai06-a@example.invalid'),
('00000000-0000-4000-8000-000000000062','authenticated','authenticated','ai06-b@example.invalid');

insert into public.jalees_sessions (owner_id,kind,lifecycle,created_at,expires_at) values
('00000000-0000-4000-8000-000000000061','general','active',now(),now()+interval '1 hour'),
('00000000-0000-4000-8000-000000000062','majlis','active',now(),now()+interval '1 hour'),
('00000000-0000-4000-8000-000000000061','majlis','revoked',now(),now()+interval '1 hour'),
('00000000-0000-4000-8000-000000000061','majlis','active',now()-interval '2 hours',now()-interval '1 hour');

select ok((select relrowsecurity from pg_class where oid='public.jalees_sessions'::regclass),'RLS enabled');
set local role anon;
select ok(not has_table_privilege(current_user,'public.jalees_sessions','SELECT'),'anon cannot read');
select ok(not has_table_privilege(current_user,'public.jalees_sessions','INSERT'),'anon cannot insert');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000061","role":"authenticated","is_anonymous":false}';
select is((select count(*) from public.jalees_sessions),1::bigint,'A sees only own unexpired nonrevoked row');
select is((select count(*) from public.jalees_sessions where owner_id='00000000-0000-4000-8000-000000000062'),0::bigint,'A cannot read B');
select ok(not has_table_privilege(current_user,'public.jalees_sessions','INSERT'),'client insert denied');
select ok(not has_table_privilege(current_user,'public.jalees_sessions','UPDATE'),'client update denied');
select ok(not has_table_privilege(current_user,'public.jalees_sessions','DELETE'),'client delete denied');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000062","role":"authenticated","is_anonymous":false}';
select is((select count(*) from public.jalees_sessions),1::bigint,'B sees only own row');
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000061","role":"authenticated","is_anonymous":true}';
select is((select count(*) from public.jalees_sessions),0::bigint,'anonymous Auth identity denied');
reset role;
select * from finish();
rollback;
