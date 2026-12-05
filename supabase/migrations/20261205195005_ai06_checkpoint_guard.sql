-- AI-06C1: synthetic checkpoint storage and live Auth-session guard.
-- No learner text, tokens, evidence, or generated responses are persisted.
create schema jalees_private;
revoke all on schema jalees_private from public, anon, authenticated, service_role;
grant usage on schema jalees_private to authenticated, service_role;

create function jalees_private.current_auth_session_active()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select auth.jwt()->>'role') = 'authenticated'
    and (select auth.jwt()->>'is_anonymous') = 'false'
    and exists (
      select 1 from auth.sessions s join auth.users u on u.id=s.user_id
      where s.user_id=(select auth.uid())
        and s.id::text=(select auth.jwt()->>'session_id')
        and (s.not_after is null or s.not_after>statement_timestamp())
        and u.is_anonymous is false
        and (u.banned_until is null or u.banned_until<=statement_timestamp())
    ),false)
$$;
revoke all on function jalees_private.current_auth_session_active() from public, anon, authenticated, service_role;
grant execute on function jalees_private.current_auth_session_active() to authenticated;

-- Exposed wrapper is invoker, takes no subject/session arguments.
create function public.jalees_auth_session_active()
returns boolean language sql stable security invoker set search_path = ''
as $$ select jalees_private.current_auth_session_active() $$;
revoke all on function public.jalees_auth_session_active() from public, anon, authenticated, service_role;
grant execute on function public.jalees_auth_session_active() to authenticated;

alter table public.jalees_sessions
  add column mentor text,
  add column exercise_version text,
  add column level text,
  add column stage text,
  add column attempts integer not null default 0 check (attempts between 0 and 160),
  add column hints_used integer not null default 0 check (hints_used between 0 and 160),
  add column updated_at timestamptz not null default now(),
  add constraint jalees_checkpoint_shape check (
    (kind='general' and mentor is null and exercise_version is null and level is null and stage is null and attempts=0 and hints_used=0)
    or (kind='majlis' and mentor is not null and exercise_version is not null and level is not null and stage is not null
      and ((mentor='al-jurjani' and exercise_version='qa-order-v1') or (mentor='al-jahiz' and exercise_version='qa-audience-v1') or (mentor='ibn-tabataba' and exercise_version='qa-image-v1'))
      and level in ('foundation','advanced')
      and stage in ('rapport','prior','observation','analysis','scaffold','inference','feedback','reflection'))
  ),
  add constraint jalees_checkpoint_bounds check (revision between 0 and 160 and attempts<=revision and hints_used<=revision);
create index jalees_sessions_expiry_idx on public.jalees_sessions(expires_at);

alter policy jalees_session_owner_read on public.jalees_sessions using (
  owner_id=(select auth.uid()) and (select jalees_private.current_auth_session_active())
  and lifecycle in ('active','completed') and expires_at>statement_timestamp()
);
-- Existing broad write grants removed. Only trusted private commands can write.
revoke insert, update, delete on public.jalees_sessions from service_role;

-- Callers must first verify JWT via Auth; this additionally checks the live Auth
-- session and locks it for the duration of the transaction. No browser grants.
create function jalees_private.assert_actor(p_owner uuid,p_auth_session uuid,p_token_exp timestamptz)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_owner is null or p_auth_session is null or p_token_exp is null or p_token_exp<=clock_timestamp() then
    raise exception 'unauthorized' using errcode='42501';
  end if;
  perform 1 from auth.sessions s join auth.users u on u.id=s.user_id
    where s.id=p_auth_session and s.user_id=p_owner and (s.not_after is null or s.not_after>clock_timestamp())
      and u.is_anonymous is false and (u.banned_until is null or u.banned_until<=clock_timestamp())
    for share of s,u;
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
end $$;
revoke all on function jalees_private.assert_actor(uuid,uuid,timestamptz) from public,anon,authenticated,service_role;

create function jalees_private.open_checkpoint(p_owner uuid,p_auth_session uuid,p_token_exp timestamptz,p_kind text,p_mentor text,p_exercise text,p_level text)
returns public.jalees_sessions language plpgsql security definer set search_path=''
as $$
declare r public.jalees_sessions;
begin
  perform jalees_private.assert_actor(p_owner,p_auth_session,p_token_exp);
  -- Serialize the per-owner cap without holding a lock across AI generation.
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
  if p_token_exp<=clock_timestamp() then raise exception 'unauthorized' using errcode='42501'; end if;
  if (select count(*) from public.jalees_sessions where owner_id=p_owner and expires_at>clock_timestamp() and lifecycle<>'revoked')>=16 then
    raise exception 'checkpoint cap' using errcode='54000';
  end if;
  insert into public.jalees_sessions(owner_id,kind,mentor,exercise_version,level,stage,expires_at)
  values(p_owner,p_kind,p_mentor,p_exercise,p_level,case when p_kind='majlis' then 'rapport' end,clock_timestamp()+interval '24 hours')
  returning * into r;
  return r;
end $$;

create function jalees_private.save_checkpoint(p_owner uuid,p_auth_session uuid,p_token_exp timestamptz,p_id uuid,p_epoch uuid,p_revision integer,p_stage text,p_attempts integer,p_hints integer,p_complete boolean)
returns public.jalees_sessions language plpgsql security definer set search_path=''
as $$
declare r public.jalees_sessions;
begin
  perform jalees_private.assert_actor(p_owner,p_auth_session,p_token_exp);
  -- Lock target before checking token expiration again, including lock wait.
  select * into r from public.jalees_sessions where id=p_id and owner_id=p_owner for update;
  if not found or r.epoch is distinct from p_epoch or r.revision is distinct from p_revision or r.lifecycle<>'active'
      or r.expires_at<=clock_timestamp() or p_token_exp<=clock_timestamp() then
    raise exception 'checkpoint conflict' using errcode='40001';
  end if;
  if p_attempts is null or p_hints is null or p_complete is null or p_attempts<r.attempts or p_hints<r.hints_used
      or p_attempts>r.attempts+1 or p_hints>r.hints_used+1
      or (p_complete and r.kind='majlis' and p_stage is distinct from 'reflection') then
    raise exception 'invalid checkpoint' using errcode='22023';
  end if;
  -- Only the validated educational engine may supply a new projection.
  update public.jalees_sessions set revision=revision+1,stage=p_stage,attempts=p_attempts,hints_used=p_hints,
    lifecycle=case when p_complete then 'completed' else 'active' end,updated_at=clock_timestamp()
    where id=r.id returning * into r;
  return r;
end $$;

create function jalees_private.reset_checkpoint(p_owner uuid,p_auth_session uuid,p_token_exp timestamptz,p_id uuid,p_epoch uuid,p_revision integer)
returns public.jalees_sessions language plpgsql security definer set search_path=''
as $$
declare r public.jalees_sessions;
begin
  perform jalees_private.assert_actor(p_owner,p_auth_session,p_token_exp);
  select * into r from public.jalees_sessions where id=p_id and owner_id=p_owner for update;
  if not found or r.epoch is distinct from p_epoch or r.revision is distinct from p_revision or r.lifecycle='revoked'
      or r.expires_at<=clock_timestamp() or p_token_exp<=clock_timestamp() then
    raise exception 'checkpoint conflict' using errcode='40001';
  end if;
  update public.jalees_sessions set epoch=gen_random_uuid(),revision=0,stage=case when kind='majlis' then 'rapport' end,
    attempts=0,hints_used=0,lifecycle='active',updated_at=clock_timestamp() where id=r.id returning * into r;
  return r;
end $$;

revoke all on function jalees_private.open_checkpoint(uuid,uuid,timestamptz,text,text,text,text) from public,anon,authenticated,service_role;
revoke all on function jalees_private.save_checkpoint(uuid,uuid,timestamptz,uuid,uuid,integer,text,integer,integer,boolean) from public,anon,authenticated,service_role;
revoke all on function jalees_private.reset_checkpoint(uuid,uuid,timestamptz,uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function jalees_private.open_checkpoint(uuid,uuid,timestamptz,text,text,text,text) to service_role;
grant execute on function jalees_private.save_checkpoint(uuid,uuid,timestamptz,uuid,uuid,integer,text,integer,integer,boolean) to service_role;
grant execute on function jalees_private.reset_checkpoint(uuid,uuid,timestamptz,uuid,uuid,integer) to service_role;
