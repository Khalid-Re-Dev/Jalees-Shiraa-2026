import assert from 'node:assert/strict'
import { createIdentityProvider, readIdentityConfig } from '../server/ai/identity.ts'
import { connectCheckpointRepository, readCheckpointConfig } from '../server/ai/checkpoint-postgres.ts'
import { checkpointRef } from '../server/ai/checkpoint-repository.ts'

// Manual isolated synthetic DB smoke. No credentials, raw messages or result bodies printed.
let phase='IDENTITY_CONFIG'
async function main(){
  const settings=readIdentityConfig(process.env)
  assert.ok(settings)
  phase='CHECKPOINT_CONFIG'
  const config=readCheckpointConfig(process.env,settings.origin)
  assert.ok(config)
  phase='ACCOUNT_CONFIG'
  const accounts=['A','B'].map(s=>({email:process.env['JALEES_TEST_EMAIL_'+s],
    password:process.env['JALEES_TEST_PASSWORD_'+s],subject:process.env['JALEES_TEST_SUBJECT_'+s]}))
  assert.ok(accounts.every(a=>a.email&&a.password&&settings.allowedSubjects.has(a.subject)))
  assert.notEqual(accounts[0].subject,accounts[1].subject)
  const provider=createIdentityProvider(settings)
  phase='RESTRICTED_DB_CONNECTION'
  const transport=await connectCheckpointRepository(config)
  console.log('LIVE_CHECKPOINT_DB_CONNECTION_PASS')
  const repo=transport.repository, grants=[], owned=[new Set(),new Set()]
  const login=async i=>{
    const g=await provider.login(accounts[i].email,accounts[i].password)
    grants[i]=g
    assert.equal(g.identity.subject,accounts[i].subject)
    return g.identity
  }
  const deny=status=>e=>e?.status===status
  try{
    phase='AUTH_A'
    let a=await login(0)
    phase='AUTH_B'
    const b=await login(1)
    phase='EMPTY_START'
    // Never modify existing progress or run alongside other testers using these accounts.
    assert.deepEqual(await repo.list(a),[])
    assert.deepEqual(await repo.list(b),[])
    phase='OPEN_GENERAL'
    const general=await repo.open(a,{kind:'general'})
    owned[0].add(general.id)
    phase='OPEN_MAJLIS'
    const majlis=await repo.open(b,{kind:'majlis',mentor:'al-jahiz',exercise:'qa-audience-v1',level:'foundation'})
    owned[1].add(majlis.id)
    const ref=checkpointRef(general)
    phase='CONCURRENT_LEASE'
    const claims=await Promise.allSettled(['race-a','race-b'].map(id=>repo.begin(a,ref,id,['synthetic-smoke'])))
    assert.equal(claims.filter(x=>x.status==='fulfilled').length,1)
    const winner=claims.findIndex(x=>x.status==='fulfilled')
    const won=claims[winner].value
    assert.equal(won.kind,'acquired')
    assert.equal(claims[1-winner].reason?.status,409)
    phase='COMMIT_GENERAL'
    const saved=await repo.commit(a,ref,won.lease,{stage:null,attempts:0,hints:0,complete:false})
    phase='REPLAY_ISOLATION'
    const request=['race-a','race-b'][winner]
    assert.deepEqual(await repo.begin(a,ref,request,['synthetic-smoke']),{kind:'replay',revision:1})
    await assert.rejects(repo.begin(a,ref,request,['different']),deny(409))
    await assert.rejects(repo.remove(b,checkpointRef(saved)),deny(409))
    assert.deepEqual((await repo.list(b)).map(x=>x.id),[majlis.id])
    phase='GUIDED_RESET'
    const reservation=await repo.begin(b,checkpointRef(majlis),'guided',['ready'])
    assert.equal(reservation.kind,'acquired')
    const advanced=await repo.commit(b,checkpointRef(majlis),reservation.lease,{stage:'prior',attempts:0,hints:0,complete:false})
    const reset=await repo.reset(b,checkpointRef(advanced))
    assert.equal(reset.stage,'rapport')
    assert.notEqual(reset.epoch,advanced.epoch)
    await assert.rejects(repo.begin(b,checkpointRef(advanced),'stale',['ready']),deny(409))
    console.log('LIVE_CHECKPOINT_CONCURRENCY_RECEIPT_ISOLATION_PASS')
    phase='REVOKE_RELOGIN'
    const old=a
    await provider.logout(grants[0].token)
    grants[0]=undefined
    await assert.rejects(repo.list(old),deny(403))
    a=await login(0)
    assert.notEqual(a.sessionId,old.sessionId)
    const restored=await repo.list(a)
    assert.equal(restored.length,1)
    assert.deepEqual(restored[0],saved)
    console.log('LIVE_CHECKPOINT_RELOGIN_PROGRESS_REVOCATION_PASS')
  }finally{
    const cleanup=await Promise.allSettled(accounts.map(async(_,i)=>{
      try{
        if(owned[i].size){
          const actor=grants[i]?grants[i].identity:await login(i)
          const rows=await repo.list(actor)
          for(const row of rows)if(owned[i].has(row.id))await repo.remove(actor,checkpointRef(row))
          assert.ok(!(await repo.list(actor)).some(row=>owned[i].has(row.id)))
        }
      }finally{
        if(grants[i])await provider.logout(grants[i].token)
      }
    }))
    await transport.close()
    if(cleanup.some(r=>r.status==='rejected')){
      console.error('LIVE_CHECKPOINT_CLEANUP_UNCONFIRMED')
      throw Error('Synthetic cleanup unconfirmed')
    }
  }
  console.log('LIVE_CHECKPOINT_CLEANUP_PASS')
}
try{await main()}catch(e){
  // Print only fixed phase and allowlisted error codes, never arbitrary errors or result bodies.
  const safeCode=['CHECKPOINT_DB_AUTH','CHECKPOINT_DB_TLS','CHECKPOINT_DB_TIMEOUT','CHECKPOINT_DB_ROLE','CHECKPOINT_DB_OTHER'].includes(e?.message)?e.message:''
  const status=[400,403,409,429,503].includes(e?.status)?' STATUS='+e.status:''
  console.error('LIVE_CHECKPOINT_SMOKE_FAILED PHASE='+phase+(safeCode?' CODE='+safeCode:'')+status)
  process.exitCode=1
}
