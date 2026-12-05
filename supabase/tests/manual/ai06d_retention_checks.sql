-- AI-06D.4: rollback-only retention checks against isolated development DB.
begin;
grant jalees_checkpoint_executor to postgres with set true;
create temp table retention_checks(n int primary key,label text,passed boolean not null) on commit drop;
grant select,insert on retention_checks to jalees_checkpoint_executor;
insert into auth.users(id,aud,role,email,is_anonymous) values
('00000000-0000-4000-8000-0000000000f1','authenticated','authenticated','retention-a@example.invalid',false),
('00000000-0000-4000-8000-0000000000f2','authenticated','authenticated','retention-b@example.invalid',false);
insert into auth.sessions(id,user_id,not_after) values
('00000000-0000-4000-8000-0000000000e1','00000000-0000-4000-8000-0000000000f1',clock_timestamp()+interval '1 hour'),
('00000000-0000-4000-8000-0000000000e2','00000000-0000-4000-8000-0000000000f2',clock_timestamp()+interval '1 hour');
insert into public.jalees_sessions(id,owner_id,kind,created_at,expires_at,revision) values
('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000f1','general',now()-interval '2 days',now()-interval '1 day',1),
('00000000-0000-4000-8000-0000000000c2','00000000-0000-4000-8000-0000000000f2','general',now()-interval '2 days',now()-interval '1 day',1);
insert into jalees_private.turn_receipts(checkpoint_id,epoch,request_id,request_digest,revision)
select id,epoch,'fixture',repeat('a',64),1 from public.jalees_sessions where id in ('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-0000000000c2');
insert into jalees_private.turn_leases(checkpoint_id,epoch,revision,auth_session,request_id,request_digest,expires_at)
select id,epoch,1,'00000000-0000-4000-8000-0000000000e1','pending',repeat('b',64),expires_at from public.jalees_sessions where id='00000000-0000-4000-8000-0000000000c1';
set local role jalees_checkpoint_executor;
do $$
declare a uuid:='00000000-0000-4000-8000-0000000000f1'; b uuid:='00000000-0000-4000-8000-0000000000f2';
sa uuid:='00000000-0000-4000-8000-0000000000e1'; sb uuid:='00000000-0000-4000-8000-0000000000e2';
exp timestamptz:=clock_timestamp()+interval '1 hour'; x jsonb;
begin
 insert into retention_checks values(1,'expired A invisible',jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"list"}')='[]'::jsonb);
 insert into retention_checks values(2,'expired B invisible',jalees_private.runtime_checkpoint(b,sb,exp,'{"op":"list"}')='[]'::jsonb);
 x:=jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"open","kind":"general"}');
 insert into retention_checks values(3,'new checkpoint deadline near 24h',abs(extract(epoch from ((x->>'expires_at')::timestamptz-(x->>'created_at')::timestamptz))-86400)<5);
 insert into retention_checks values(4,'own sweep deletes one expired',jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"sweep"}')='{"deleted":1}'::jsonb);
 insert into retention_checks values(5,'live checkpoint retained',jsonb_array_length(jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"list"}'))=1);
 insert into retention_checks values(6,'repeat sweep idempotent',jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"sweep"}')='{"deleted":0}'::jsonb);
end $$;
reset role;
insert into retention_checks values
(7,'expired checkpoint physically removed',not exists(select 1 from public.jalees_sessions where id='00000000-0000-4000-8000-0000000000c1')),
(8,'receipt and lease cascade',not exists(select 1 from jalees_private.turn_receipts where checkpoint_id='00000000-0000-4000-8000-0000000000c1') and not exists(select 1 from jalees_private.turn_leases where checkpoint_id='00000000-0000-4000-8000-0000000000c1')),
(9,'other owner row and receipt retained',exists(select 1 from public.jalees_sessions where id='00000000-0000-4000-8000-0000000000c2') and exists(select 1 from jalees_private.turn_receipts where checkpoint_id='00000000-0000-4000-8000-0000000000c2'));
select count(*) as total,count(*) filter(where passed) as passed,jsonb_agg(jsonb_build_object('check',label,'pass',passed) order by n) as checks from retention_checks;
rollback;
