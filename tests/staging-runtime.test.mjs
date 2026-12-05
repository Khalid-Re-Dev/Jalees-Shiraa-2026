import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createCheckpointRepository } from '../server/ai/checkpoint-repository.ts'
import { fileURLToPath } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { stagingApp } from '../server/ai/staging.ts'
import { readStagingConfig } from '../server/ai/staging-config.ts'
import { IdentityFailure } from '../server/ai/identity.ts'

const secret='0123456789abcdef'.repeat(4) // synthetic only
const origin='https://jalees-example-staging.onrender.com'
const host=new URL(origin).host
async function setup(t,identityProvider,checkpointRepository){
  const dir=await mkdtemp(join(tmpdir(),'jalees-stage-test-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const root=join(dir,'out')
  await mkdir(join(root,'assistant'),{recursive:true})
  await writeFile(join(root,'assistant','index.html'),'<p>synthetic</p>')
  await writeFile(join(root,'assistant','__next.test.txt'),'segment')
  await writeFile(join(dir,'private.txt'),'must not serve')
  const path=join(dir,'index.json')
  await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
  const config=readStagingConfig({JALEES_DEPLOYMENT_MODE:'staging',AI_PROVIDER:'mock',AI_LIVE:'false',
    AI_ADULT_SYNTHETIC_TEST:'true',JALEES_STAGING_ORIGIN:origin,NEXT_PUBLIC_JALEES_STAGING_ORIGIN:origin,
    PORT:'10000',JALEES_STAGING_ACCESS_SECRET:secret})
  let now=100000
  const app=await stagingApp({config,root,index:loadIndex(path),clock:()=>now,identityProvider,checkpointRepository})
  t.after(()=>app.close())
  const get=(url,cookie,headers={})=>app.inject({method:'GET',url,headers:{host,...(cookie?{cookie}:{}),...headers}})
  const post=(url,payload,cookie,headers={})=>app.inject({method:'POST',url,payload,headers:{host,origin,
    ...(cookie?{cookie}:{}),...headers}})
  async function login(cookie){
    const response=await post('/__jalees/login','secret='+secret+'&adult=yes',cookie,{'content-type':'application/x-www-form-urlencoded'})
    assert.equal(response.statusCode,303)
    assert.equal(response.headers.location,'/assistant/')
    const value=String(response.headers['set-cookie'])
    for(const attribute of ['Secure','HttpOnly','SameSite=Strict','Path=/','Max-Age=7200'])assert.ok(value.includes(attribute))
    assert.ok(!value.includes('Domain=')&&!value.includes(secret))
    return value.split(';')[0]
  }
  return {get,post,login,advance:ms=>{now+=ms}}
}
test('protected staging denies anonymous, foreign-origin and untrusted host access; serves only export assets',async t=>{
  const {get,post,login}=await setup(t)
  assert.deepEqual((await get('/healthz')).json(),{ok:true})
  assert.equal((await get('/__jalees/status')).statusCode,403)
  assert.equal((await get('/assistant/index.html')).statusCode,403)
  assert.equal((await get('/assistant/',undefined,{accept:'text/html'})).headers.location,'/__jalees/login')
  assert.equal((await get('/__jalees/login')).statusCode,200)
  assert.equal((await post('/__jalees/login','secret='+secret+'&adult=yes',undefined,{'content-type':'application/x-www-form-urlencoded',origin:'https://foreign.example'})).statusCode,403)
  const cookie=await login()
  assert.equal((await get('/assistant/',cookie)).statusCode,200)
  assert.equal((await get('/assistant/__next.test.txt',cookie)).body,'segment')
  assert.equal((await get('/assistant',cookie)).statusCode,308)
  assert.equal((await get('/private.txt',cookie)).statusCode,404)
  assert.equal((await get('/__jalees/unknown',cookie)).statusCode,404)
  assert.equal((await get('/__jalees/status',cookie,{host:'foreign.example'})).statusCode,403)
  assert.equal((await get('/__jalees/status',cookie,{origin:'https://foreign.example'})).statusCode,403)
  assert.equal((await get('/__jalees/status',cookie+'; '+cookie)).statusCode,403)
  assert.equal((await post('/__jalees/logout','',cookie,{origin:'https://foreign.example'})).statusCode,403)
  assert.equal((await post('/__jalees/logout','',cookie,{origin:''})).statusCode,403)
  assert.equal((await get('/assistant/%2e%2e/%2e%2e/private.txt',cookie)).statusCode,404)
})
test('staging general and guided sessions are isolated; stale epochs and revoked sessions are rejected',async t=>{
  const {get,post,login}=await setup(t)
  const a=await login(),b=await login()
  assert.notEqual(a,b)
  const sa=(await get('/__jalees/status',a)).json(),sb=(await get('/__jalees/status',b)).json()
  assert.equal(sa.mode,'staging-mock');assert.notEqual(sa.epoch,sb.epoch)
  const message={epoch:sa.epoch,id:'synthetic-1',revision:0,text:'ما الفرق بين التشبيه والاستعارة؟'}
  assert.equal((await post('/__jalees/message',message,b)).statusCode,409)
  assert.equal((await post('/__jalees/message',message,a)).statusCode,200)
  assert.equal((await get('/__jalees/status',b)).json().revision,0)
  assert.equal((await post('/__jalees/message',message,a)).statusCode,200)
  const ga=(await get('/__jalees/majlis',a)).json(),gb=(await get('/__jalees/majlis',b)).json()
  assert.notEqual(ga.epoch,gb.epoch)
  assert.equal((await post('/__jalees/majlis/start',{epoch:ga.epoch,mentor:'al-jurjani'},b)).statusCode,409)
  const start=await post('/__jalees/majlis/start',{epoch:ga.epoch,mentor:'al-jurjani'},a)
  assert.equal(start.statusCode,200)
  assert.equal((await get('/__jalees/majlis',b)).json().current,null)
  const view=start.json()
  assert.equal((await post('/__jalees/majlis/turn',{epoch:gb.epoch,session:view.session,revision:view.revision,id:'other',action:'ready',text:'',evidence:''},b)).statusCode,409)
  assert.equal((await post('/__jalees/majlis/reset',{epoch:ga.epoch,session:view.session,revision:view.revision},a)).statusCode,200)
  assert.equal((await post('/__jalees/majlis/start',{epoch:ga.epoch,mentor:'al-jurjani'},a)).statusCode,409)
  assert.equal((await post('/__jalees/reset',{epoch:sa.epoch},a)).statusCode,200)
  assert.equal((await post('/__jalees/message',message,a)).statusCode,409)
  const logout=await post('/__jalees/logout','',a,{'content-type':'application/x-www-form-urlencoded'})
  assert.equal(logout.statusCode,303);assert.ok(String(logout.headers['set-cookie']).includes('Max-Age=0'))
  assert.equal((await get('/__jalees/status',a)).statusCode,403)
  assert.equal((await get('/__jalees/status',b)).statusCode,200)
})
test('staging caps login attempts and active sessions; expired credentials cannot be reused',async t=>{
  const {get,post,login,advance}=await setup(t)
  const cookies=[]
  for(let i=0;i<8;i++)cookies.push(await login())
  const attempt=()=>post('/__jalees/login','secret='+secret+'&adult=yes',undefined,{'content-type':'application/x-www-form-urlencoded'})
  assert.equal((await attempt()).statusCode,429)
  assert.equal((await attempt()).statusCode,429)
  assert.equal((await attempt()).statusCode,429)
  advance(7200001)
  assert.equal((await get('/__jalees/status',cookies[0])).statusCode,403)
  const fresh=await login()
  assert.equal((await get('/__jalees/status',fresh)).statusCode,200)
})

test('authenticated logout is always available after session and global API quotas',async t=>{
  const {get,post,login}=await setup(t)
  const cookies=[]
  for(let i=0;i<5;i++)cookies.push(await login())
  for(let i=0;i<4;i++)for(let j=0;j<60;j++)
    assert.equal((await get('/__jalees/status',cookies[i])).statusCode,200)
  assert.equal((await get('/__jalees/status',cookies[4])).statusCode,429)
  for(const cookie of cookies){
    assert.equal((await post('/__jalees/logout','',cookie,{'content-type':'application/x-www-form-urlencoded'})).statusCode,303)
    assert.equal((await get('/__jalees/status',cookie)).statusCode,403)
  }
})

test('optional account gate requires operator and verified identity; switch revokes old scope and logout clears cookie',async t=>{
  const subjectA='00000000-0000-4000-8000-000000000061',subjectB='00000000-0000-4000-8000-000000000062'
  const active=new Map(), revocations=[]
  let calls=0
  const provider={
    async login(email,password){
      calls++
      if(password!=='synthetic-password' || !['a@example.invalid','b@example.invalid'].includes(email))throw new IdentityFailure(403)
      const subject=email.startsWith('a')?subjectA:subjectB
      const token='synthetic-token-'+calls
      const identity={subject,sessionId:subject,expiresAt:700000}
      active.set(token,identity)
      return {identity,token}
    },
    async verify(token){if(!active.has(token))throw new IdentityFailure(403);return active.get(token)},
    async logout(token){revocations.push(token);active.delete(token)}
  }
  const {get,post}=await setup(t,provider)
  const form={'content-type':'application/x-www-form-urlencoded'}
  const payload=(email,password='synthetic-password',operator=secret)=>new URLSearchParams({secret:operator,adult:'yes',email,password}).toString()
  assert.match((await get('/__jalees/login')).body,/name="email"/)
  assert.equal((await post('/__jalees/login','secret='+secret+'&adult=yes',undefined,form)).statusCode,403)
  assert.equal((await post('/__jalees/login',payload('a@example.invalid','synthetic-password','0'.repeat(64)),undefined,form)).statusCode,403)
  assert.equal(calls,0)
  assert.equal((await post('/__jalees/login',payload('a@example.invalid','wrong-password'),undefined,form)).statusCode,403)
  const a=await post('/__jalees/login',payload('a@example.invalid'),undefined,form)
  assert.equal(a.statusCode,303)
  const cookieA=String(a.headers['set-cookie']).split(';')[0]
  assert.ok(String(a.headers['set-cookie']).includes('Max-Age=600'))
  assert.ok(!String(a.headers['set-cookie']).includes('synthetic-token'))
  const statusA=(await get('/__jalees/status',cookieA)).json()
  const b=await post('/__jalees/login',payload('b@example.invalid'),cookieA,form)
  assert.equal(b.statusCode,303)
  const cookieB=String(b.headers['set-cookie']).split(';')[0]
  assert.equal((await get('/__jalees/status',cookieA)).statusCode,403)
  const statusB=(await get('/__jalees/status',cookieB)).json()
  assert.notEqual(statusA.epoch,statusB.epoch)
  assert.equal(statusB.revision,0)
  assert.deepEqual(revocations,['synthetic-token-2'])
  const out=await post('/__jalees/logout','',cookieB,form)
  assert.equal(out.statusCode,303)
  assert.match(String(out.headers['set-cookie']),/Max-Age=0/)
  assert.equal((await get('/__jalees/status',cookieB)).statusCode,403)
  assert.deepEqual(revocations,['synthetic-token-2','synthetic-token-3'])
})
test('identity denial and outage fail closed; local logout survives remote failure',async t=>{
  let mode='valid'
  const provider={
    async login(){return {identity:{subject:'synthetic-subject',sessionId:'synthetic-session',expiresAt:700000},token:'synthetic-token'}},
    async verify(){if(mode==='denied')throw new IdentityFailure(403);if(mode==='outage')throw new IdentityFailure(503);return {subject:'synthetic-subject',sessionId:'synthetic-session',expiresAt:700000}},
    async logout(){throw new IdentityFailure(503)}
  }
  const {get,post}=await setup(t,provider)
  const form={'content-type':'application/x-www-form-urlencoded'}
  const payload=new URLSearchParams({secret,adult:'yes',email:'a@example.invalid',password:'synthetic-password'}).toString()
  async function signIn(){const r=await post('/__jalees/login',payload,undefined,form);assert.equal(r.statusCode,303);return String(r.headers['set-cookie']).split(';')[0]}
  const a=await signIn()
  mode='outage'
  assert.equal((await get('/__jalees/status',a)).statusCode,503)
  mode='valid'
  assert.equal((await get('/__jalees/status',a)).statusCode,200)
  mode='denied'
  assert.equal((await get('/__jalees/status',a)).statusCode,403)
  mode='valid'
  assert.equal((await get('/__jalees/status',a)).statusCode,403)
  const b=await signIn()
  const out=await post('/__jalees/logout','',b,form)
  assert.equal(out.statusCode,503)
  assert.match(String(out.headers['set-cookie']),/Max-Age=0/)
  assert.equal((await get('/__jalees/status',b)).statusCode,403)
})


test('persistent gateway saves only progress; retries, isolates, lists after relogin and deletes archived checkpoints',async t=>{
  const actorA='00000000-0000-4000-8000-000000000061',actorB='00000000-0000-4000-8000-000000000062'
  const tokens=new Map(),rows=new Map(),leases=new Map(),receipts=new Map(),commands=[]
  let failCommit=false, loseOpenAck=false, loseCommitAck=false, pauseDelivery=false, deliveryReady=false
  let markDelivery, releaseDelivery
  const deliveryReached=new Promise(resolve=>{markDelivery=resolve})
  const deliveryGate=new Promise(resolve=>{releaseDelivery=resolve})
  const conflict=()=>{throw Object.assign(Error('synthetic database conflict'),{code:'40001'})}
  const provider={
    async login(email){
      const subject=email.startsWith('a')?actorA:actorB,token=randomUUID()
      const identity={subject,sessionId:randomUUID(),expiresAt:700000}
      tokens.set(token,identity);return {identity,token}
    },
    async verify(token){
      if(pauseDelivery&&deliveryReady){pauseDelivery=false;markDelivery();await deliveryGate}
      if(!tokens.has(token))throw new IdentityFailure(403)
      return tokens.get(token)
    },
    async logout(token){tokens.delete(token)}
  }
  const repository=createCheckpointRepository(async(sql,values)=>{
    assert.equal(sql,'select jalees_private.runtime_checkpoint($1::uuid,$2::uuid,$3::timestamptz,$4::jsonb) as result')
    const [owner,authSession,,serialized]=values
    assert.ok([...tokens.values()].some(a=>a.subject===owner&&a.sessionId===authSession))
    const c=JSON.parse(serialized);commands.push(c)
    const answer=result=>({rows:[{result:structuredClone(result)}]})
    if(c.op==='open'){
      const row={id:randomUUID(),epoch:randomUUID(),owner_id:owner,kind:c.kind,
        mentor:c.mentor??null,exercise_version:c.exercise??null,level:c.level??null,
        stage:c.kind==='majlis'?'rapport':null,revision:0,attempts:0,hints_used:0,
        lifecycle:'active',expires_at:new Date(86400000).toISOString()}
      rows.set(row.id,row)
      if(loseOpenAck){loseOpenAck=false;throw Error('synthetic lost open acknowledgement')}
      return answer(row)
    }
    if(c.op==='list')return answer([...rows.values()].filter(r=>r.owner_id===owner))
    if(c.op==='sweep')return answer({deleted:0})
    const row=rows.get(c.id)
    if(!row||row.owner_id!==owner||row.epoch!==c.epoch)conflict()
    if(c.op==='begin'){
      const previous=receipts.get(c.id+':'+c.request)
      if(previous){
        if(previous.digest!==c.digest||previous.revision!==row.revision||previous.revision!==c.revision+1)conflict()
        return answer({kind:'replay',revision:previous.revision})
      }
      if(row.revision!==c.revision||leases.has(c.id))conflict()
      const lease=randomUUID()
      leases.set(c.id,{...c,lease,authSession});return answer({kind:'acquired',lease})
    }
    if(row.revision!==c.revision)conflict()
    if(c.op==='delete'){rows.delete(c.id);leases.delete(c.id);return answer({deleted:true})}
    const l=leases.get(c.id)
    if(!l||l.lease!==c.lease||l.authSession!==authSession)conflict()
    if(c.op==='cancel'){leases.delete(c.id);return answer({cancelled:true})}
    if(c.op==='commit'){
      if(failCommit)throw Error('synthetic unavailable')
      row.revision++;row.stage=c.stage;row.attempts=c.attempts;row.hints_used=c.hints
      row.lifecycle=c.complete?'completed':'active'
      receipts.set(c.id+':'+l.request,{digest:l.digest,revision:row.revision})
      leases.delete(c.id)
      if(pauseDelivery&&row.kind==='majlis')deliveryReady=true
      if(loseCommitAck){loseCommitAck=false;throw Error('synthetic lost commit acknowledgement')}
      return answer(row)
    }
    assert.fail('unexpected command')
  },Buffer.alloc(32,3),()=>100000)
  const {get,post}=await setup(t,provider,repository)
  const form={'content-type':'application/x-www-form-urlencoded'}
  async function login(email){
    const r=await post('/__jalees/login',new URLSearchParams({secret,adult:'yes',email,password:'synthetic-password'}).toString(),undefined,form)
    assert.equal(r.statusCode,303)
    return String(r.headers['set-cookie']).split(';')[0]
  }
  const a=await login('a@example.invalid'),b=await login('b@example.invalid')
  assert.equal((await get('/__jalees/progress')).statusCode,403)
  assert.match((await get('/__jalees/login')).body,/لا نص المحادثة/)
  const s=(await get('/__jalees/status',a)).json()
  const input={epoch:s.epoch,id:'persist-general',revision:0,text:'ما معنى النهر في المشهد؟'}
  failCommit=true
  assert.equal((await post('/__jalees/message',input,a)).statusCode,503)
  assert.equal((await get('/__jalees/status',a)).json().revision,0)
  assert.equal(leases.size,0)
  failCommit=false
  loseCommitAck=true
  const first=await post('/__jalees/message',input,a)
  assert.equal(first.statusCode,200)
  assert.equal(rows.size,1)
  assert.equal([...rows.values()][0].revision,1)
  assert.deepEqual((await post('/__jalees/message',input,a)).json(),first.json())
  assert.equal((await post('/__jalees/message',{...input,text:'أعرب الفاعل'},a)).statusCode,409)
  const g=(await get('/__jalees/majlis',a)).json()
  const start=await post('/__jalees/majlis/start',{epoch:g.epoch,mentor:'al-jahiz'},a)
  assert.equal(start.statusCode,200)
  const ready={epoch:g.epoch,session:start.json().session,revision:0,id:'persist-ready',action:'ready',text:'',evidence:''}
  failCommit=true
  assert.equal((await post('/__jalees/majlis/turn',ready,a)).statusCode,503)
  assert.equal((await get('/__jalees/majlis',a)).json().current.stage,'rapport')
  failCommit=false
  pauseDelivery=true
  const pendingTurn=post('/__jalees/majlis/turn',ready,a)
  try{
    await Promise.race([deliveryReached,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('delivery barrier not reached')),2000);timer.unref()})])
    assert.equal((await post('/__jalees/majlis/reset',{epoch:g.epoch,session:start.json().session,revision:1},a)).statusCode,409)
    assert.equal((await post('/__jalees/reset',{epoch:s.epoch},a)).statusCode,409)
  }finally{releaseDelivery()}
  const turn=await pendingTurn
  assert.equal(turn.statusCode,200);assert.equal(turn.json().stage,'prior')
  assert.deepEqual((await post('/__jalees/majlis/turn',ready,a)).json(),turn.json())
  const archive=(await get('/__jalees/progress',a)).json()
  assert.equal(archive.resumeMode,'progress-only')
  assert.equal(archive.checkpoints.length,2)
  assert.equal(archive.checkpoints.find(c=>c.kind==='majlis').stage,'prior')
  assert.equal((await get('/__jalees/progress',b)).json().checkpoints.length,0)
  const checkpoint=archive.checkpoints.find(c=>c.kind==='general')
  const ref={id:checkpoint.id,epoch:checkpoint.epoch,revision:checkpoint.revision}
  assert.equal((await post('/__jalees/progress/delete',ref,b)).statusCode,409)
  assert.equal((await post('/__jalees/progress/delete',ref,a)).statusCode,409)
  assert.equal((await post('/__jalees/logout','',a,form)).statusCode,303)
  const fresh=await login('a@example.invalid')
  assert.equal((await get('/__jalees/status',fresh)).json().revision,0)
  assert.equal((await get('/__jalees/progress',fresh)).json().checkpoints.length,2)
  assert.equal((await post('/__jalees/progress/delete',ref,fresh)).statusCode,200)
  assert.equal((await get('/__jalees/progress',fresh)).json().checkpoints.length,1)
  assert.ok(commands.filter(c=>c.op==='begin').every(c=>/^[0-9a-f]{64}$/.test(c.digest)))
  assert.ok(!JSON.stringify(commands).includes(input.text))
  assert.ok(!JSON.stringify(commands).includes('synthetic-password'))
  assert.ok(!JSON.stringify(archive).includes('owner_id'))
  // Unknown open acknowledgement: persist exactly one row, never retry creation
  // in the same scope. An explicit reset detaches any record for archive cleanup.
  const bStatus=(await get('/__jalees/status',b)).json()
  const bInput={epoch:bStatus.epoch,id:'uncertain-general',revision:0,text:input.text}
  const countOp=()=>commands.filter(c=>c.op==='open').length
  let before=countOp()
  loseOpenAck=true
  assert.equal((await post('/__jalees/message',bInput,b)).statusCode,503)
  assert.equal((await get('/__jalees/status',b)).json().openUncertain,true)
  assert.equal((await post('/__jalees/message',bInput,b)).statusCode,409)
  assert.equal(countOp(),before+1)
  assert.equal((await get('/__jalees/progress',b)).json().checkpoints.length,1)
  assert.equal((await post('/__jalees/reset',{epoch:bStatus.epoch},b)).statusCode,200)
  assert.equal((await get('/__jalees/status',b)).json().openUncertain,undefined)
  const bg=(await get('/__jalees/majlis',b)).json()
  before=countOp();loseOpenAck=true
  const startBody={epoch:bg.epoch,mentor:'al-jahiz'}
  assert.equal((await post('/__jalees/majlis/start',startBody,b)).statusCode,503)
  assert.equal((await get('/__jalees/majlis',b)).json().openUncertain,true)
  assert.equal((await post('/__jalees/majlis/start',startBody,b)).statusCode,409)
  assert.equal(countOp(),before+1)
  const records=(await get('/__jalees/progress',b)).json().checkpoints
  assert.equal(records.length,2)
  const live=(await get('/__jalees/status',b)).json()
  assert.equal((await post('/__jalees/reset',{epoch:live.epoch},b)).statusCode,200)
  assert.equal((await get('/__jalees/majlis',b)).json().openUncertain,undefined)
  for(const c of records)assert.equal((await post('/__jalees/progress/delete',{id:c.id,epoch:c.epoch,revision:c.revision},b)).statusCode,200)
  assert.equal((await get('/__jalees/progress',b)).json().checkpoints.length,0)
})
