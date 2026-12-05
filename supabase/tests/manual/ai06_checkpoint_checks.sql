-- Disposable development DB only. Synthetic fixtures rolled back.
begin;
create temp table checks(n int,test text,passed boolean) on commit drop;
create temp table fixture_checkpoints(label text primary key,id uuid,epoch uuid,revision int) on commit drop;
grant select,insert,update on checks,fixture_checkpoints to service_role,authenticated,anon;
insert into auth.users(id,aud,role,email,is_anonymous) values
('00000000-0000-4000-8000-000000000061','authenticated','authenticated','ai06-c1@example.invalid',false),
('00000000-0000-4000-8000-000000000062','authenticated','authenticated','ai06-c2@example.invalid',false);
insert into auth.sessions(id,user_id,not_after) values
('00000000-0000-4000-8000-000000000071','00000000-0000-4000-8000-000000000061',now()+interval '1 hour'),
('00000000-0000-4000-8000-000000000072','00000000-0000-4000-8000-000000000062',now()+interval '1 hour');
set local role service_role;
insert into fixture_checkpoints select 'A',id,epoch,revision from jalees_private.open_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000071',now()+interval '1 hour','majlis','al-jahiz','qa-audience-v1','foundation');
insert into fixture_checkpoints select 'B',id,epoch,revision from jalees_private.open_checkpoint('00000000-0000-4000-8000-000000000062','00000000-0000-4000-8000-000000000072',now()+interval '1 hour','general',null,null,null);
insert into checks select 1,'trusted checkpoint creation',count(*)=2 from fixture_checkpoints;
insert into checks values(2,'no direct service role update',not has_table_privilege(current_user,'public.jalees_sessions','UPDATE'));
insert into checks select 3,'atomic checkpoint save',s.revision=1 and s.stage='prior' from fixture_checkpoints f cross join lateral jalees_private.save_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000071',now()+interval '1 hour',f.id,f.epoch,0,'prior',0,0,false) s where f.label='A';
do $$begin
  perform jalees_private.save_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000071',now()+interval '1 hour',id,epoch,0,'observation',1,0,false) from fixture_checkpoints where label='A';
  insert into checks values(4,'stale revision rejected',false);
exception when serialization_failure then insert into checks values(4,'stale revision rejected',true);end$$;
do $$begin
  perform jalees_private.save_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000071',now()+interval '1 hour',id,epoch,0,null,0,0,false) from fixture_checkpoints where label='B';
  insert into checks values(5,'cross-owner save rejected',false);
exception when serialization_failure then insert into checks values(5,'cross-owner save rejected',true);end$$;
do $$begin
  perform jalees_private.open_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000072',now()+interval '1 hour','general',null,null,null);
  insert into checks values(6,'mismatched Auth session rejected',false);
exception when insufficient_privilege then insert into checks values(6,'mismatched Auth session rejected',true);end$$;
do $$begin
  perform jalees_private.open_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000071',now()-interval '1 second','general',null,null,null);
  insert into checks values(7,'expired token deadline rejected',false);
exception when insufficient_privilege then insert into checks values(7,'expired token deadline rejected',true);end$$;
reset role;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000061","session_id":"00000000-0000-4000-8000-000000000071","role":"authenticated","is_anonymous":false}';
insert into checks values(8,'active Auth session verified',public.jalees_auth_session_active());
insert into checks select 9,'A restores own checkpoint only',count(*)=1 and bool_and(stage='prior' and revision=1) from public.jalees_sessions;
insert into checks values(10,'browser cannot invoke writer',not has_function_privilege(current_user,'jalees_private.save_checkpoint(uuid,uuid,timestamptz,uuid,uuid,integer,text,integer,integer,boolean)','EXECUTE'));
insert into checks values(11,'browser cannot mutate table',not has_table_privilege(current_user,'public.jalees_sessions','INSERT,UPDATE,DELETE'));
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000062","session_id":"00000000-0000-4000-8000-000000000072","role":"authenticated","is_anonymous":false}';
insert into checks select 12,'B restores own general checkpoint',count(*)=1 and bool_and(kind='general' and revision=0) from public.jalees_sessions;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000061","session_id":"00000000-0000-4000-8000-000000000072","role":"authenticated","is_anonymous":false}';
insert into checks select 13,'wrong Auth session blocks reads',not public.jalees_auth_session_active() and count(*)=0 from public.jalees_sessions;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000061","session_id":"00000000-0000-4000-8000-000000000071","role":"authenticated","is_anonymous":true}';
insert into checks select 14,'anonymous identity blocks reads',not public.jalees_auth_session_active() and count(*)=0 from public.jalees_sessions;
reset role;
set local role service_role;
insert into checks select 15,'reset rotates epoch and clears progress',s.epoch<>f.epoch and s.revision=0 and s.stage='rapport' from fixture_checkpoints f cross join lateral jalees_private.reset_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000071',now()+interval '1 hour',f.id,f.epoch,1) s where f.label='A';
do $$begin
  perform jalees_private.save_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000071',now()+interval '1 hour',id,epoch,0,'prior',0,0,false) from fixture_checkpoints where label='A';
  insert into checks values(16,'old epoch rejected after reset',false);
exception when serialization_failure then insert into checks values(16,'old epoch rejected after reset',true);end$$;
reset role;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000071';
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000061","session_id":"00000000-0000-4000-8000-000000000071","role":"authenticated","is_anonymous":false}';
insert into checks select 17,'revoked Auth session blocks restore',not public.jalees_auth_session_active() and count(*)=0 from public.jalees_sessions;
reset role;
set local role service_role;
do $$begin
  perform jalees_private.open_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000071',now()+interval '1 hour','general',null,null,null);
  insert into checks values(18,'revoked Auth session blocks writes',false);
exception when insufficient_privilege then insert into checks values(18,'revoked Auth session blocks writes',true);end$$;
reset role;
set local role anon;
insert into checks values(19,'anonymous role cannot call session check',not has_function_privilege(current_user,'public.jalees_auth_session_active()','EXECUTE'));
reset role;
-- A new Auth session can restore the same account's saved checkpoint.
insert into auth.sessions(id,user_id,not_after) values
('00000000-0000-4000-8000-000000000073','00000000-0000-4000-8000-000000000061',now()+interval '1 hour');
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000061","session_id":"00000000-0000-4000-8000-000000000073","role":"authenticated","is_anonymous":false}';
insert into checks select 20,'new login restores same owner checkpoint',public.jalees_auth_session_active() and count(*)=1 and bool_and(stage='rapport' and revision=0) from public.jalees_sessions;
reset role;
update public.jalees_sessions set created_at=now()-interval '2 days',expires_at=now()-interval '1 day' where id=(select id from fixture_checkpoints where label='A');
set local role authenticated;
insert into checks select 21,'expired learning checkpoint hidden after reauthentication',count(*)=0 from public.jalees_sessions;
reset role;
set local role service_role;
do $$begin
  perform jalees_private.reset_checkpoint('00000000-0000-4000-8000-000000000061','00000000-0000-4000-8000-000000000073',now()+interval '1 hour',id,epoch,revision) from public.jalees_sessions where id=(select id from fixture_checkpoints where label='A');
  insert into checks values(22,'expired checkpoint cannot be reset',false);
exception when serialization_failure then insert into checks values(22,'expired checkpoint cannot be reset',true);end$$;
reset role;
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-8000-000000000062","session_id":"00000000-0000-4000-8000-000000000072","role":"authenticated","is_anonymous":false}';
insert into checks select 23,'other account unaffected by reset and expiry',count(*)=1 and bool_and(kind='general' and revision=0) from public.jalees_sessions;
reset role;
select count(*) as tests,count(*) filter(where passed) as passed,jsonb_agg(jsonb_build_object('n',n,'test',test,'passed',passed) order by n) as results from checks;
rollback;