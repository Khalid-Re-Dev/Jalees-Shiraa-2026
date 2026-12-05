import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,mkdir,writeFile,rm,readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { localAssistantApp,launchLocalAssistant } from '../server/ai/local-assistant.ts'
import { mockProvider } from '../server/ai/providers.ts'
import { decodeLocalReply,decodeSession,localPrompts,localOrigin } from '../src/lib/jalees/local-assistant.ts'

const host=new URL(localOrigin).host
async function setup(t,provider=mockProvider){
  const dir=await mkdtemp(join(tmpdir(),'jalees-local-test-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const path=join(dir,'index.json'),root=join(dir,'out')
  await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
  await mkdir(join(root,'assistant'),{recursive:true})
  await writeFile(join(root,'assistant','index.html'),'<html>assistant</html>')
  await writeFile(join(dir,'private.txt'),'not public')
  const {app,launchUrl}=await localAssistantApp({root,index:loadIndex(path),provider,mode:'mock'})
  t.after(()=>app.close())
  const entry=new URL(launchUrl).pathname
  const request=(method,url,body,headers={})=>app.inject({method,url,headers:{host,...headers},...(body?{payload:body}:{})})
  async function claim(){
    const r=await request('GET',entry)
    assert.equal(r.statusCode,303)
    assert.equal(r.headers.location,'/assistant/?local=1')
    assert.match(r.headers['set-cookie'],/HttpOnly; SameSite=Strict/)
    return r.headers['set-cookie'].split(';')[0]
  }
  return {request,claim,entry}
}
test('local assistant rejects unauthenticated, foreign-origin and non-loopback host requests; one-time launch',async t=>{
  const {request,claim,entry}=await setup(t)
  assert.equal((await request('GET','/__jalees/status')).statusCode,403)
  assert.equal((await request('GET',entry,undefined,{host:'example.com'})).statusCode,403)
  const cookie=await claim()
  assert.equal((await request('GET',entry)).statusCode,403)
  const status=await request('GET','/__jalees/status',undefined,{cookie})
  assert.equal(status.statusCode,200)
  const session=decodeSession(status.json())
  const body={epoch:session.epoch,id:'first',revision:0,text:localPrompts[0]}
  assert.equal((await request('POST','/__jalees/message',body,{cookie})).statusCode,403)
  assert.equal((await request('POST','/__jalees/message',body,{cookie,origin:'https://example.com'})).statusCode,403)
  assert.equal((await request('POST','/__jalees/message',body,{origin:localOrigin})).statusCode,403)
  assert.equal((await request('GET','/assistant/')).statusCode,200)
  assert.equal((await request('GET','/../private.txt')).statusCode,404)
  assert.equal((await request('GET','/__jalees/unknown')).statusCode,404)
})
test('local assistant uses approved synthetic prompts, preserves replay and resets epoch without accepting stale requests',async t=>{
  let calls=0
  const {request,claim}=await setup(t,async(...args)=>{calls++;return mockProvider(...args)})
  const cookie=await claim(),headers={cookie,origin:localOrigin}
  const initial=decodeSession((await request('GET','/__jalees/status',undefined,{cookie})).json())
  const send=(body)=>request('POST','/__jalees/message',body,headers)
  const body={epoch:initial.epoch,id:'first',revision:0,text:localPrompts[0]}
  assert.equal((await send({...body,text:'unapproved personal text'})).statusCode,403)
  assert.equal(calls,0)
  const first=await send(body)
  assert.equal(first.statusCode,200)
  assert.equal(decodeLocalReply(first.json(),0).kind,'explanation')
  const spent=calls
  assert.ok(spent>0)
  assert.deepEqual((await send(body)).json(),first.json())
  assert.equal(calls,spent)
  assert.equal((await send({...body,id:'different'})).statusCode,409)
  const reset=await request('POST','/__jalees/reset',{epoch:initial.epoch},headers)
  assert.equal(reset.statusCode,200)
  const next=decodeSession(reset.json())
  assert.notEqual(next.epoch,initial.epoch)
  assert.equal(next.revision,0)
  assert.equal((await send(body)).statusCode,409)
  assert.equal((await send({...body,epoch:next.epoch})).statusCode,200)
})
test('local browser reply decoder rejects invalid revisions, evidence and response kinds; prompts match the fixed manifest',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../knowledge/evaluation/pilot-routing.json',import.meta.url),'utf8'))
  assert.deepEqual([...localPrompts],manifest.cases.map(c=>c.prompt))
  const body={kind:'explanation',text:'شرح',source:'river',quote:'شاهد',stage:0,revision:1}
  assert.equal(decodeLocalReply(body,0).source.id,'river')
  for(const change of [{revision:2},{kind:'question'},{source:undefined},{quote:''},{stage:1}]){
    assert.throws(()=>decodeLocalReply({...body,...change},0))
  }
  assert.equal(decodeLocalReply({kind:'insufficient_knowledge',text:'لا يوجد شاهد',stage:0,revision:1},0).kind,'insufficient_knowledge')
  assert.throws(()=>decodeSession({epoch:'wrong',mode:'groq',revision:0}))
})
test('local assistant startup is fail-closed outside explicit adult internal synthetic testing',async()=>{
  await assert.rejects(launchLocalAssistant({}),/disabled/)
  await assert.rejects(launchLocalAssistant({AI_LOCAL_ASSISTANT:'true',AI_INTERNAL_TEST:'true',AI_ADULT_SYNTHETIC_TEST:'true',CI:'true'}),/disabled/)
  await assert.rejects(launchLocalAssistant({AI_LOCAL_ASSISTANT:'true',AI_INTERNAL_TEST:'true',AI_ADULT_SYNTHETIC_TEST:'true',NODE_ENV:'production'}),/disabled/)
})
