import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { stagingApp } from '../server/ai/staging.ts'
import { readStagingConfig } from '../server/ai/staging-config.ts'

const secret='0123456789abcdef'.repeat(4) // synthetic only
const origin='https://jalees-example-staging.onrender.com'
const host=new URL(origin).host
async function setup(t){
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
  const app=await stagingApp({config,root,index:loadIndex(path),clock:()=>now})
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
