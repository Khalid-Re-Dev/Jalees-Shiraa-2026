-- Development only; all rows and temporary SET ROLE grant rolled back.
begin;
grant jalees_checkpoint_executor to postgres with set true;
create temp table checks(n int primary key, test text, passed boolean) on commit drop;
create temp table fixture(label text primary key,data jsonb) on commit drop;
grant select,insert,update on checks,fixture to jalees_checkpoint_executor;
insert into auth.users(id,aud,role,email,is_anonymous) values
('00000000-0000-4000-8000-000000000081','authenticated','authenticated','ai06-c2a@example.invalid',false),
('00000000-0000-4000-8000-000000000082','authenticated','authenticated','ai06-c2b@example.invalid',false);
insert into auth.sessions(id,user_id,not_after) values
('00000000-0000-4000-8000-000000000091','00000000-0000-4000-8000-000000000081',now()+interval '1 hour'),
('00000000-0000-4000-8000-000000000092','00000000-0000-4000-8000-000000000082',now()+interval '1 hour');
insert into checks values
(1,'executor no login',(select not rolcanlogin and not rolbypassrls and not rolcreaterole from pg_roles where rolname='jalees_checkpoint_executor')),
(2,'browser cannot call commands',not has_function_privilege('authenticated','jalees_private.runtime_checkpoint(uuid,uuid,timestamptz,jsonb)','EXECUTE') and not has_function_privilege('anon','jalees_private.runtime_checkpoint(uuid,uuid,timestamptz,jsonb)','EXECUTE')),
(3,'executor no direct data access',not has_table_privilege('jalees_checkpoint_executor','public.jalees_sessions','SELECT,INSERT,UPDATE,DELETE') and not has_table_privilege('jalees_checkpoint_executor','jalees_private.turn_leases','SELECT,INSERT,UPDATE,DELETE') and not has_table_privilege('jalees_checkpoint_executor','jalees_private.turn_receipts','SELECT,INSERT,UPDATE,DELETE')),
(4,'executor cannot bypass protocol',not has_function_privilege('jalees_checkpoint_executor','jalees_private.save_checkpoint(uuid,uuid,timestamptz,uuid,uuid,integer,text,integer,integer,boolean)','EXECUTE'));
set local role jalees_checkpoint_executor;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000081'; b uuid:='00000000-0000-4000-8000-000000000082';
 sa uuid:='00000000-0000-4000-8000-000000000091'; sb uuid:='00000000-0000-4000-8000-000000000092';
 exp timestamptz:=now()+interval '1 hour'; x jsonb; y jsonb; base jsonb; cmd jsonb; l jsonb; z jsonb;
begin
 x:=jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"open","kind":"majlis","mentor":"al-jahiz","exercise":"qa-audience-v1","level":"foundation"}');
 y:=jalees_private.runtime_checkpoint(b,sb,exp,'{"op":"open","kind":"general"}');
 insert into fixture values('a',x),('b',y);
 insert into checks values(5,'independent checkpoints',x->>'id'<>y->>'id' and x->>'stage'='rapport');
 base:=jsonb_build_object('id',x->>'id','epoch',x->>'epoch','revision',0);
 cmd:=base||jsonb_build_object('op','begin','request','r1','digest',repeat('a',64));
 l:=jalees_private.runtime_checkpoint(a,sa,exp,cmd);
 insert into checks values(6,'lease acquired',l->>'kind'='acquired');
 begin perform jalees_private.runtime_checkpoint(a,sa,exp,cmd||'{"request":"r2"}');insert into checks values(7,'second lease denied',false);exception when serialization_failure then insert into checks values(7,'second lease denied',true);end;
 begin perform jalees_private.runtime_checkpoint(b,sb,exp,cmd);insert into checks values(8,'cross-owner denied',false);exception when serialization_failure then insert into checks values(8,'cross-owner denied',true);end;
 z:=jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','commit','lease',l->>'lease','stage','prior','attempts',0,'hints',0,'complete',false));
 insert into checks values(9,'atomic stage revision save',z->>'stage'='prior' and (z->>'revision')::int=1);
 z:=jalees_private.runtime_checkpoint(a,sa,exp,cmd);
 insert into checks values(10,'retry receipt only',z='{"kind":"replay","revision":1}'::jsonb);
 begin perform jalees_private.runtime_checkpoint(a,sa,exp,cmd||jsonb_build_object('digest',repeat('b',64)));insert into checks values(11,'changed replay denied',false);exception when serialization_failure then insert into checks values(11,'changed replay denied',true);end;
 begin perform jalees_private.runtime_checkpoint(a,sa,exp,cmd||'{"request":"r3"}');insert into checks values(12,'stale revision denied',false);exception when serialization_failure then insert into checks values(12,'stale revision denied',true);end;
 base:=base||'{"revision":1}';
 l:=jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','begin','request','r2','digest',repeat('b',64)));
 z:=jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','cancel','lease',l->>'lease'));
 insert into checks values(13,'cancel releases lease',z='{"cancelled":true}'::jsonb);
 begin perform jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','commit','lease',l->>'lease','stage','observation','attempts',1,'hints',0,'complete',false));insert into checks values(14,'cancelled completion denied',false);exception when serialization_failure then insert into checks values(14,'cancelled completion denied',true);end;
 l:=jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','begin','request','r2','digest',repeat('b',64)));
 z:=jalees_private.runtime_checkpoint(a,sa,exp,base||'{"op":"reset"}');
 insert into checks values(15,'reset rotates epoch',z->>'epoch'<>x->>'epoch' and (z->>'revision')::int=0);
 begin perform jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','commit','lease',l->>'lease','stage','observation','attempts',1,'hints',0,'complete',false));insert into checks values(16,'late reset completion denied',false);exception when serialization_failure then insert into checks values(16,'late reset completion denied',true);end;
 update fixture set data=z where label='a';
 base:=jsonb_build_object('id',z->>'id','epoch',z->>'epoch','revision',0);
 l:=jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','begin','request','r4','digest',repeat('c',64)));
 insert into fixture values('lease',l);
 z:=jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"list"}');
 insert into checks values(17,'own progress only',jsonb_array_length(z)=1 and z->0->>'id'=x->>'id');
 begin perform jalees_private.runtime_checkpoint(b,sb,exp,base||'{"op":"delete"}');insert into checks values(18,'cross-owner delete denied',false);exception when serialization_failure then insert into checks values(18,'cross-owner delete denied',true);end;
end $$;
reset role;
update jalees_private.turn_leases set expires_at=clock_timestamp()-interval '1 second' where checkpoint_id=(select (data->>'id')::uuid from fixture where label='a');
set local role jalees_checkpoint_executor;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000081'; sa uuid:='00000000-0000-4000-8000-000000000091';
 exp timestamptz:=now()+interval '1 hour'; x jsonb; base jsonb; l jsonb; z jsonb;
begin
 select data into x from fixture where label='a';
 base:=jsonb_build_object('id',x->>'id','epoch',x->>'epoch','revision',0);
 select data into l from fixture where label='lease';
 begin perform jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','commit','lease',l->>'lease','stage','prior','attempts',0,'hints',0,'complete',false));insert into checks values(19,'expired lease cannot commit',false);exception when serialization_failure then insert into checks values(19,'expired lease cannot commit',true);end;
 z:=jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','begin','request','r4','digest',repeat('c',64)));
 insert into checks values(20,'expired lease recovered',z->>'kind'='acquired' and z->>'lease'<>l->>'lease');
 z:=jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','commit','lease',z->>'lease','stage','prior','attempts',0,'hints',0,'complete',false));
 base:=base||'{"revision":1}';
 l:=jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','begin','request','r5','digest',repeat('d',64)));
 z:=jalees_private.runtime_checkpoint(a,sa,exp,base||'{"op":"delete"}');
 insert into checks values(21,'owner deletion',z='{"deleted":true}'::jsonb);
 begin perform jalees_private.runtime_checkpoint(a,sa,exp,base||jsonb_build_object('op','commit','lease',l->>'lease','stage','observation','attempts',1,'hints',0,'complete',false));insert into checks values(22,'deleted session cannot commit',false);exception when serialization_failure then insert into checks values(22,'deleted session cannot commit',true);end;
end $$;
reset role;
insert into checks values(23,'delete cascades lease and receipt',not exists(select 1 from jalees_private.turn_leases where checkpoint_id=(select (data->>'id')::uuid from fixture where label='a')) and not exists(select 1 from jalees_private.turn_receipts where checkpoint_id=(select (data->>'id')::uuid from fixture where label='a')));
update public.jalees_sessions set created_at=now()-interval '2 days',expires_at=now()-interval '1 day' where id=(select (data->>'id')::uuid from fixture where label='b');
set local role jalees_checkpoint_executor;
insert into checks values(24,'owner scoped expiry sweep',jalees_private.runtime_checkpoint('00000000-0000-4000-8000-000000000081','00000000-0000-4000-8000-000000000091',now()+interval '1 hour','{"op":"sweep"}')='{"deleted":0}'::jsonb);
insert into checks values(25,'expired checkpoint physically deleted',jalees_private.runtime_checkpoint('00000000-0000-4000-8000-000000000082','00000000-0000-4000-8000-000000000092',now()+interval '1 hour','{"op":"sweep"}')='{"deleted":1}'::jsonb);
reset role;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000091';
set local role jalees_checkpoint_executor;
do $$begin
 perform jalees_private.runtime_checkpoint('00000000-0000-4000-8000-000000000081','00000000-0000-4000-8000-000000000091',now()+interval '1 hour','{"op":"list"}');
 insert into checks values(26,'revoked Auth session denied',false);
exception when insufficient_privilege then insert into checks values(26,'revoked Auth session denied',true);end$$;
reset role;
select count(*) tests,count(*) filter(where passed) passed,jsonb_agg(jsonb_build_object('n',n,'test',test,'passed',passed) order by n) results from checks;
rollback;