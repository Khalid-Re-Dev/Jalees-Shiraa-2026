import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parsePolicy,internalPolicy,policyInstruction } from '../server/ai/policy.ts'
import { internalApp } from '../server/ai/app.ts'
import { mockProvider } from '../server/ai/providers.ts'
import { compile } from '../server/ai/compile.ts'
import { fixtureIndex,message } from './ai-support.mjs'
import { mkdtemp,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const raw = readFileSync(new URL('../server/ai/policies/internal/v1/policy.json',import.meta.url),'utf8')
const general={mode:'general',domain:'literature',mentor:''}
const majlis={mode:'majlis',domain:'literature',mentor:'al-jurjani'}
test('internal policy pack rejects changed version, public activation, unknown fields, altered limits and oversized text',()=>{
  const p=JSON.parse(raw)
  for(const altered of [{...p,version:'unknown'},{...p,status:'approved'},{...p,extra:true},
    {...p,limits:{...p.limits,publicEnabled:true}},{...p,limits:{...p.limits,maxCalls:3}},
    {...p,mentors:{...p.mentors,unrecognized:'x'}},{...p,shared:'س'.repeat(1000)}])
    assert.throws(()=>parsePolicy(JSON.stringify(altered)))
  assert.throws(()=>parsePolicy('x'.repeat(8193)))
  assert.ok(Object.isFrozen(internalPolicy.mentors))
})
test('prompt subsets separate general, mentor and response kind and reject unknown scope',()=>{
  const g=policyInstruction(general,'explanation')
  const m=policyInstruction(majlis,'question')
  assert.ok(g.includes(internalPolicy.general))
  assert.ok(!g.includes(internalPolicy.majlis))
  assert.ok(!g.includes(internalPolicy.mentors['al-jurjani']))
  assert.ok(m.includes(internalPolicy.majlis))
  assert.ok(m.includes(internalPolicy.mentors['al-jurjani']))
  assert.ok(!m.includes(internalPolicy.mentors['al-jahiz']))
  assert.throws(()=>policyInstruction(general,'question'))
  assert.throws(()=>policyInstruction(majlis,'explanation'))
  assert.throws(()=>policyInstruction({...majlis,mentor:'unknown'},'question'))
  assert.throws(()=>policyInstruction({...general,domain:'unknown'},'explanation'))
})
test('Fastify delivers only the selected trusted policy subset and keeps the existing response contract',async t=>{
  const prompts=[]
  const token='fixture'.repeat(5)
  const app=internalApp({index:await fixtureIndex(),token,lesson:'sample',mentor:'al-jurjani',
    provider:async (messages,...rest)=>{prompts.push(messages[0].content);return mockProvider(messages,...rest)}})
  t.after(()=>app.close())
  for(const mode of ['general','majlis']){
    const result=await app.inject({method:'POST',url:'/internal/ai/'+mode,headers:{authorization:'Bearer '+token},payload:message()})
    assert.equal(result.statusCode,200)
    assert.equal(result.json().kind,mode==='general'?'explanation':'question')
  }
  assert.equal(prompts.length,2)
  assert.ok(prompts[0].includes(internalPolicy.general))
  assert.ok(!prompts[0].includes(internalPolicy.majlis))
  assert.ok(prompts[1].includes(internalPolicy.mentors['al-jurjani']))
  assert.ok(!prompts[1].includes(internalPolicy.mentors['ibn-tabataba']))
})
test('multiple mentor questions are rejected without advancing revision',async t=>{
  const token='fixture'.repeat(5)
  const app=internalApp({index:await fixtureIndex(),token,lesson:'sample',mentor:'al-jurjani',
    provider:async (messages,...rest)=>{
      const r=await mockProvider(messages,...rest)
      return {content:JSON.stringify({...JSON.parse(r.content),question:'ما معنى النهر؟ وكيف تصف النهر؟'})}
    }})
  t.after(()=>app.close())
  const send=payload=>app.inject({method:'POST',url:'/internal/ai/majlis',headers:{authorization:'Bearer '+token},payload})
  assert.equal((await send(message())).statusCode,502)
  assert.equal((await send({...message(),op:'status',text:''})).json().revision,1)
})
test('unreviewed knowledge drafts cannot enter the runtime index',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'jalees-draft-'))
  try {
    // README is not a valid source either; compiler must fail closed.
    await assert.rejects(compile(fileURLToPath(new URL('../knowledge/drafts/',import.meta.url)),join(dir,'index.json')))
    const {copyFile}=await import('node:fs/promises')
    await copyFile(new URL('../knowledge/drafts/rhetoric-simile.md',import.meta.url),join(dir,'draft.md'))
    await assert.rejects(compile(dir,join(dir,'index.json')),/Invalid reviewed chunk/)
  } finally {await rm(dir,{recursive:true,force:true})}
})
