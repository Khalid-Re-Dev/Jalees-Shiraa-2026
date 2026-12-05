-- AI-06D: isolated rollback-only actor boundary checks. No real account mutations.
begin;
grant jalees_checkpoint_executor to postgres with set true;
create temp table ai06d_checks(n integer primary key, label text, passed boolean not null) on commit drop;
grant select,insert on ai06d_checks to jalees_checkpoint_executor;
insert into auth.users(id,aud,role,email,is_anonymous,banned_until) values
('00000000-0000-4000-8000-0000000000d1','authenticated','authenticated','ai06d-a@example.invalid',false,null),
('00000000-0000-4000-8000-0000000000d2','authenticated','authenticated','ai06d-b@example.invalid',false,null),
('00000000-0000-4000-8000-0000000000d3','authenticated','authenticated','ai06d-anon@example.invalid',true,null),
('00000000-0000-4000-8000-0000000000d4','authenticated','authenticated','ai06d-ban@example.invalid',false,clock_timestamp()+interval '1 hour');
insert into auth.sessions(id,user_id,not_after) values
('00000000-0000-4000-8000-0000000000e1','00000000-0000-4000-8000-0000000000d1',clock_timestamp()+interval '1 hour'),
('00000000-0000-4000-8000-0000000000e2','00000000-0000-4000-8000-0000000000d2',clock_timestamp()-interval '1 second'),
('00000000-0000-4000-8000-0000000000e3','00000000-0000-4000-8000-0000000000d3',clock_timestamp()+interval '1 hour'),
('00000000-0000-4000-8000-0000000000e4','00000000-0000-4000-8000-0000000000d4',clock_timestamp()+interval '1 hour');
set local role jalees_checkpoint_executor;
do $$
declare a uuid:='00000000-0000-4000-8000-0000000000d1'; b uuid:='00000000-0000-4000-8000-0000000000d2';
sa uuid:='00000000-0000-4000-8000-0000000000e1'; sb uuid:='00000000-0000-4000-8000-0000000000e2';
exp timestamptz:=clock_timestamp()+interval '1 hour'; short_exp timestamptz; x jsonb; l jsonb; ref jsonb;
begin
 insert into ai06d_checks values(1,'valid actor list',jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"list"}')='[]'::jsonb);
 begin perform jalees_private.runtime_checkpoint(b,sa,exp,'{"op":"list"}'); insert into ai06d_checks values(2,'mismatched subject',false); exception when insufficient_privilege then insert into ai06d_checks values(2,'mismatched subject',true); end;
 begin perform jalees_private.runtime_checkpoint(b,sb,exp,'{"op":"list"}'); insert into ai06d_checks values(3,'expired Auth session',false); exception when insufficient_privilege then insert into ai06d_checks values(3,'expired Auth session',true); end;
 begin perform jalees_private.runtime_checkpoint(a,sa,clock_timestamp()-interval '1 second','{"op":"list"}'); insert into ai06d_checks values(4,'expired actor token deadline',false); exception when insufficient_privilege then insert into ai06d_checks values(4,'expired actor token deadline',true); end;
 begin perform jalees_private.runtime_checkpoint('00000000-0000-4000-8000-0000000000d3','00000000-0000-4000-8000-0000000000e3',exp,'{"op":"list"}'); insert into ai06d_checks values(5,'anonymous actor denied',false); exception when insufficient_privilege then insert into ai06d_checks values(5,'anonymous actor denied',true); end;
 begin perform jalees_private.runtime_checkpoint('00000000-0000-4000-8000-0000000000d4','00000000-0000-4000-8000-0000000000e4',exp,'{"op":"list"}'); insert into ai06d_checks values(6,'banned actor denied',false); exception when insufficient_privilege then insert into ai06d_checks values(6,'banned actor denied',true); end;
 x:=jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"open","kind":"general"}');
 ref:=jsonb_build_object('id',x->>'id','epoch',x->>'epoch','revision',0);
 l:=jalees_private.runtime_checkpoint(a,sa,exp,ref||jsonb_build_object('op','begin','request','expiry-probe','digest',repeat('a',64)));
 short_exp:=clock_timestamp()+interval '250 milliseconds';
 perform pg_sleep(0.35);
 begin perform jalees_private.runtime_checkpoint(a,sa,short_exp,ref||jsonb_build_object('op','commit','lease',l->>'lease','stage',null,'attempts',0,'hints',0,'complete',false)); insert into ai06d_checks values(7,'elapsed deadline rejects pending commit',false); exception when insufficient_privilege then insert into ai06d_checks values(7,'elapsed deadline rejects pending commit',true); end;
 x:=jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"list"}');
 insert into ai06d_checks values(8,'denied commit leaves revision unchanged',(x->0->>'revision')::int=0);
 perform jalees_private.runtime_checkpoint(a,sa,exp,ref||jsonb_build_object('op','cancel','lease',l->>'lease'));
 perform jalees_private.runtime_checkpoint(a,sa,exp,ref||'{"op":"delete"}');
 insert into ai06d_checks values(9,'authorized cleanup',jalees_private.runtime_checkpoint(a,sa,exp,'{"op":"list"}')='[]'::jsonb);
end $$;
reset role;
select count(*) as total,count(*) filter(where passed) as passed,jsonb_agg(jsonb_build_object('check',label,'pass',passed) order by n) as checks from ai06d_checks;
rollback;
