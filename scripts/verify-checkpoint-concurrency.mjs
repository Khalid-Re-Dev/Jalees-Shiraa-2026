import assert from 'node:assert/strict'
import postgres from 'postgres'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { executeCheckpointCommand } from '../server/ai/checkpoint-postgres.ts'
import { createCheckpointRepository,checkpointRef } from '../server/ai/checkpoint-repository.ts'

// Only the disposable service container in the branch-scoped workflow.
// Minimal Auth table/functions fixture; NOT a live Supabase or signed JWT test.
assert.equal(process.env.CI,'true','CI-only disposable PostgreSQL test')
const config={host:'127.0.0.1',port:5432,database:'postgres',ssl:false,prepare:false,fetch_types:false,connect_timeout:5}
const admin=postgres({...config,username:'postgres',password:'local-ci-fixture-only',max:3})
const key=Buffer.alloc(32,7)
const actor={subject:'00000000-0000-4000-8000-0000000000a1',sessionId:'00000000-0000-4000-8000-0000000000b1',expiresAt:Date.now()+120000}
const other={subject:'00000000-0000-4000-8000-0000000000a2',sessionId:'00000000-0000-4000-8000-0000000000b2',expiresAt:actor.expiresAt}
let first,second
const repo=sql=>createCheckpointRepository(async(query,values)=>{
  assert.equal(query,'select jalees_private.runtime_checkpoint($1::uuid,$2::uuid,$3::timestamptz,$4::jsonb) as result')
  return sql.begin(async tx=>{
    await tx`set local statement_timeout='8s'`
    await tx`set local lock_timeout='5s'`
    const rows=await executeCheckpointCommand(tx,...values)
    return {rows}
  })
},key)
async function waitForBlocked(n){
  const deadline=Date.now()+3000
  do{
    const [{count}]=await admin`select count(*)::int as count from pg_stat_activity
      where usename='jalees_checkpoint_executor' and wait_event_type='Lock'`
    if(count>=n)return
    await delay(25)
  }while(Date.now()<deadline)
  assert.fail('Expected actual overlapping PostgreSQL lock waits')
}
const denied=status=>e=>e?.status===status
try{
  await admin.unsafe(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth;
    create table auth.users(id uuid primary key,is_anonymous boolean not null default false,banned_until timestamptz);
    create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,not_after timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;`)
  for(const name of ['20261205190449_ai06_session_metadata.sql','20261205195005_ai06_checkpoint_guard.sql','20261205201127_ai06_runtime_checkpoint_protocol.sql']){
    await admin.unsafe(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'))
  }
  await admin`alter role jalees_checkpoint_executor login password 'disposable-ci-executor-fixture-only'`
  for(const a of [actor,other]){
    await admin`insert into auth.users(id) values (${a.subject}::uuid)`
    await admin`insert into auth.sessions(id,user_id,not_after) values (${a.sessionId}::uuid,${a.subject}::uuid,now()+interval '5 minutes')`
  }
  first=postgres({...config,username:'jalees_checkpoint_executor',password:'disposable-ci-executor-fixture-only',max:1})
  second=postgres({...config,username:'jalees_checkpoint_executor',password:'disposable-ci-executor-fixture-only',max:1})
  const a=repo(first),b=repo(second)
  const c=await a.open(actor,{kind:'general'}),ref=checkpointRef(c)
  await assert.rejects(b.remove(other,ref),denied(409))
  let pending
  await admin.begin(async tx=>{
    await tx`select id from public.jalees_sessions where id=${c.id}::uuid for update`
    pending=Promise.allSettled([a.begin(actor,ref,'r1',['synthetic']),b.begin(actor,ref,'r2',['synthetic'])])
    await waitForBlocked(2)
  })
  const outcomes=await pending
  assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1)
  const winner=outcomes.findIndex(x=>x.status==='fulfilled'),won=outcomes[winner].value
  assert.equal(won.kind,'acquired');assert.equal(outcomes[1-winner].reason.status,409)
  const saved=await a.commit(actor,ref,won.lease,{stage:null,attempts:0,hints:0,complete:false})
  assert.equal(saved.revision,1)
  assert.deepEqual(await b.begin(actor,ref,['r1','r2'][winner],['synthetic']),{kind:'replay',revision:1})
  console.log('CHECKPOINT_POSTGRES_OVERLAP_PASS')
  const next=checkpointRef(saved),lease=await a.begin(actor,next,'revocation',['synthetic'])
  let commitPending
  await admin.begin(async tx=>{
    await tx`delete from auth.sessions where id=${actor.sessionId}::uuid`
    commitPending=Promise.allSettled([a.commit(actor,next,lease.lease,{stage:null,attempts:0,hints:0,complete:false})])
    await waitForBlocked(1)
  })
  const [revoked]=await commitPending
  assert.equal(revoked.status,'rejected');assert.equal(revoked.reason.status,403)
  const fresh={...actor,sessionId:'00000000-0000-4000-8000-0000000000b3'}
  await admin`insert into auth.sessions(id,user_id,not_after) values (${fresh.sessionId}::uuid,${fresh.subject}::uuid,now()+interval '5 minutes')`
  const rows=await b.list(fresh);assert.equal(rows.length,1);assert.equal(rows[0].revision,1)
  await b.remove(fresh,checkpointRef(rows[0]))
  const [counts]=await admin`select (select count(*)::int from public.jalees_sessions) as checkpoints,
    (select count(*)::int from jalees_private.turn_leases) as leases,(select count(*)::int from jalees_private.turn_receipts) as receipts`
  assert.deepEqual({...counts},{checkpoints:0,leases:0,receipts:0})
  console.log('CHECKPOINT_POSTGRES_REVOCATION_RACE_PASS')
}finally{
  await Promise.allSettled([first?.end({timeout:2}),second?.end({timeout:2}),admin.end({timeout:2})])
}
