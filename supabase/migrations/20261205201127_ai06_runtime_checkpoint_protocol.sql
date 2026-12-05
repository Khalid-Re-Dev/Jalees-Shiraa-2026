-- AI-06C2: isolated synthetic progress protocol; no learner text or response bodies.
create role jalees_checkpoint_executor nologin noinherit nocreatedb nocreaterole nobypassrls;
grant usage on schema jalees_private to jalees_checkpoint_executor;

create table jalees_private.turn_leases (
  checkpoint_id uuid primary key references public.jalees_sessions(id) on delete cascade,
  epoch uuid not null,
  revision integer not null check(revision between 0 and 159),
  auth_session uuid not null,
  lease_id uuid not null unique default gen_random_uuid(),
  request_id text not null check(request_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  request_digest text not null check(request_digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);
create table jalees_private.turn_receipts (
  checkpoint_id uuid not null references public.jalees_sessions(id) on delete cascade,
  epoch uuid not null,
  request_id text not null check(request_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  request_digest text not null check(request_digest ~ '^[0-9a-f]{64}$'),
  revision integer not null check(revision between 1 and 160),
  primary key(checkpoint_id,epoch,request_id)
);
alter table jalees_private.turn_leases enable row level security;
alter table jalees_private.turn_receipts enable row level security;
revoke all on jalees_private.turn_leases,jalees_private.turn_receipts from public,anon,authenticated,service_role,jalees_checkpoint_executor;

-- Private server-only command surface. Actor comes from verified JWT, never browser input.
-- Role has NOLOGIN until a separate transport/credential review.
create function jalees_private.runtime_checkpoint(p_owner uuid,p_auth_session uuid,p_token_exp timestamptz,p_command jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare r public.jalees_sessions; l jalees_private.turn_leases; receipt jalees_private.turn_receipts;
  op text:=p_command->>'op'; rid text:=p_command->>'request'; dg text:=p_command->>'digest';
  expected integer; n integer; cid uuid; ep uuid; lid uuid;
begin
  perform jalees_private.assert_actor(p_owner,p_auth_session,p_token_exp);
  if jsonb_typeof(p_command) is distinct from 'object' then raise exception 'invalid command' using errcode='22023'; end if;
  if op='list' then
    return coalesce((select jsonb_agg(to_jsonb(s) order by s.updated_at desc,s.id) from public.jalees_sessions s
      where s.owner_id=p_owner and s.lifecycle in ('active','completed') and s.expires_at>clock_timestamp()),'[]'::jsonb);
  elsif op='open' then
    r:=jalees_private.open_checkpoint(p_owner,p_auth_session,p_token_exp,p_command->>'kind',p_command->>'mentor',p_command->>'exercise',p_command->>'level');
    return to_jsonb(r);
  elsif op='sweep' then
    -- Owner-only expiry cleanup; no access to other accounts and no global cron.
    delete from public.jalees_sessions where owner_id=p_owner and expires_at<=clock_timestamp();
    get diagnostics n=row_count; return jsonb_build_object('deleted',n);
  end if;
  cid:=(p_command->>'id')::uuid; ep:=(p_command->>'epoch')::uuid; expected:=(p_command->>'revision')::integer;
  select * into r from public.jalees_sessions where id=cid and owner_id=p_owner for update;
  if not found or r.epoch is distinct from ep or r.lifecycle='revoked'
     or p_token_exp<=clock_timestamp() or r.expires_at<=clock_timestamp() then
    raise exception 'checkpoint conflict' using errcode='40001';
  end if;
  if op='begin' then
    if rid is null or rid !~ '^[A-Za-z0-9_-]{1,80}$' or dg is null or dg !~ '^[0-9a-f]{64}$' or expected is null then
      raise exception 'invalid request' using errcode='22023';
    end if;
    select * into receipt from jalees_private.turn_receipts where checkpoint_id=cid and epoch=ep and request_id=rid;
    if found then
      if receipt.request_digest is distinct from dg or receipt.revision<>expected+1 or receipt.revision<>r.revision then
        raise exception 'checkpoint conflict' using errcode='40001';
      end if;
      return jsonb_build_object('kind','replay','revision',receipt.revision);
    end if;
    if r.revision is distinct from expected or r.lifecycle<>'active' or r.revision>=160 then raise exception 'checkpoint conflict' using errcode='40001'; end if;
    delete from jalees_private.turn_leases where checkpoint_id=cid and expires_at<=clock_timestamp();
    if exists(select 1 from jalees_private.turn_leases where checkpoint_id=cid) then raise exception 'checkpoint busy' using errcode='40001'; end if;
    insert into jalees_private.turn_leases(checkpoint_id,epoch,revision,auth_session,request_id,request_digest,expires_at)
      values(cid,ep,expected,p_auth_session,rid,dg,least(clock_timestamp()+interval '20 seconds',p_token_exp,r.expires_at))
      returning * into l;
    return jsonb_build_object('kind','acquired','lease',l.lease_id);
  end if;
  if r.revision is distinct from expected then raise exception 'checkpoint conflict' using errcode='40001'; end if;
  if op in ('commit','cancel') then
    lid:=(p_command->>'lease')::uuid;
    select * into l from jalees_private.turn_leases where checkpoint_id=cid;
    if not found or l.lease_id is distinct from lid or l.auth_session is distinct from p_auth_session or l.epoch is distinct from ep or l.revision is distinct from expected then
      raise exception 'checkpoint conflict' using errcode='40001';
    end if;
    if op='cancel' then
      delete from jalees_private.turn_leases where checkpoint_id=cid; return jsonb_build_object('cancelled',true);
    end if;
    if l.expires_at<=clock_timestamp() or r.lifecycle<>'active' then raise exception 'checkpoint conflict' using errcode='40001'; end if;
    r:=jalees_private.save_checkpoint(p_owner,p_auth_session,p_token_exp,cid,ep,expected,p_command->>'stage',
      (p_command->>'attempts')::integer,(p_command->>'hints')::integer,(p_command->>'complete')::boolean);
    insert into jalees_private.turn_receipts(checkpoint_id,epoch,request_id,request_digest,revision)
      values(cid,ep,l.request_id,l.request_digest,r.revision);
    delete from jalees_private.turn_leases where checkpoint_id=cid;
    return to_jsonb(r);
  elsif op='reset' then
    r:=jalees_private.reset_checkpoint(p_owner,p_auth_session,p_token_exp,cid,ep,expected);
    delete from jalees_private.turn_leases where checkpoint_id=cid;
    delete from jalees_private.turn_receipts where checkpoint_id=cid;
    return to_jsonb(r);
  elsif op='delete' then
    delete from public.jalees_sessions where id=cid and owner_id=p_owner;
    return jsonb_build_object('deleted',true);
  end if;
  raise exception 'invalid command' using errcode='22023';
end $$;
revoke all on function jalees_private.runtime_checkpoint(uuid,uuid,timestamptz,jsonb) from public,anon,authenticated,service_role,jalees_checkpoint_executor;
grant execute on function jalees_private.runtime_checkpoint(uuid,uuid,timestamptz,jsonb) to jalees_checkpoint_executor;
