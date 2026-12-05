import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { routeGeneral,turnScope } from '../server/ai/context.ts'
import { compile } from '../server/ai/compile.ts'
import { loadIndex,terms } from '../server/ai/retrieval.ts'
import { internalApp } from '../server/ai/app.ts'
import { mockProvider } from '../server/ai/providers.ts'
import { message } from './ai-support.mjs'
import { smokeDomains } from '../scripts/smoke-domains.mjs'

const cases=JSON.parse(readFileSync(new URL('../knowledge/evaluation/pilot-routing.json',import.meta.url),'utf8')).cases
const general={mode:'general',domain:'literature',mentor:''}
const majlis={mode:'majlis',domain:'literature',mentor:'al-jurjani'}
async function pilot(t){
  const dir=await mkdtemp(join(tmpdir(),'jalees-pilot-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const path=join(dir,'index.json')
  await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
  return loadIndex(path)
}
test('seven synthetic Arabic domains route locally, ambiguous ties clarify and Majlis scope never changes',()=>{
  for(const c of cases) assert.equal(routeGeneral(c.prompt),c.domain,c.prompt)
  assert.equal(routeGeneral('فاعل تشبيه'),null)
  assert.equal(routeGeneral('وضح أكثر','rhetoric',true),'rhetoric')
  assert.equal(routeGeneral('النهر','rhetoric',false),'literature')
  assert.deepEqual(turnScope(majlis,'ما التشبيه؟'),majlis)
})
test('pilot corpus stays synthetic and retrieval respects exact domain, mode and mentor visibility',async t=>{
  const index=await pilot(t)
  assert.equal(index.syntheticOnly,true)
  for(const c of cases){
    const scope={...general,domain:c.domain}
    const r=index.search(c.prompt,'sample',0,1400,scope)
    assert.equal(r.chunks[0]?.id,c.source,c.prompt)
    assert.equal(index.search(c.prompt,'sample',0,1400,scope).hit,true)
    assert.equal(index.search(c.prompt,'pilot',0,1400,majlis).chunks.length,0)
  }
  assert.equal(index.search('الفاعل','sample',0,1400,general).chunks.length,0)
})
test('Fastify routes seven domains, keeps the last supported context for followups, clears unsupported new topics and avoids model calls for ties',async t=>{
  const token='fixture'.repeat(5)
  const events=[]
  const domains=[]
  const app=internalApp({index:await pilot(t),token,lesson:'sample',mentor:'al-jurjani',metrics:m=>events.push(m),
    provider:async (messages,...rest)=>{const d=JSON.parse(messages[1].content);domains.push(d.domain);return mockProvider(messages,...rest)}})
  t.after(()=>app.close())
  const post=(mode,revision,text)=>app.inject({method:'POST',url:'/internal/ai/'+mode,headers:{authorization:'Bearer '+token},payload:message(revision,text)})
  for(const [i,c] of cases.entries()){
    const r=await post('general',i,c.prompt)
    assert.equal(r.statusCode,200,c.prompt)
    assert.equal(r.json().source,c.source,c.prompt)
  }
  assert.deepEqual(domains,cases.map(c=>c.domain))
  let revision=cases.length
  assert.equal((await post('general',revision++,'وضح أكثر')).json().source,cases.at(-1).source)
  assert.equal((await post('general',revision++,'فاعل تشبيه')).json().kind,'clarification')
  assert.equal(events.at(-1).calls,0)
  assert.equal((await post('general',revision++,'وضح أكثر')).json().kind,'insufficient_knowledge')
  assert.equal(events.at(-1).calls,0)
  assert.equal((await post('majlis',0,'ما الفرق بين التشبيه والاستعارة؟')).json().kind,'insufficient_knowledge')
  assert.equal(events.at(-1).calls,0)
})

test('Arabic attached prepositions and conjunctions normalize without changing the source quote',async t=>{
  for(const [word,base] of [['بالتأويل','التأويل'],['والاستعارة','الاستعارة'],['للنقد','النقد'],['فبالبلاغة','البلاغة']])
    assert.deepEqual(terms(word),terms(base))
  const index=await pilot(t)
  const r=index.search('بالتأويل','pilot',0,1400,{...general,domain:'literary-criticism'})
  assert.equal(r.chunks[0]?.id,'criticism-evidence')
  assert.match(r.chunks[0].text,/التأويل/)
})
test('fixed live domain smoke traverses Fastify with a provider double and reports no raw contents',async t=>{
  const localFetch=globalThis.fetch
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(new URL(url).hostname==='127.0.0.1') return localFetch(url,init)
    assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
    const data=JSON.parse(init.body)
    const {content}=await mockProvider(data.messages)
    return Response.json({choices:[{finish_reason:'stop',message:{content}}],usage:{prompt_tokens:20,completion_tokens:30}})
  })
  const result=await smokeDomains({AI_PROVIDER:'groq',AI_LIVE:'true',AI_INTERNAL_TEST:'true',
    AI_ADULT_SYNTHETIC_TEST:'true',GROQ_MODEL:'qwen/qwen3.8-27b',GROQ_API_KEY:'fixture-secret'})
  assert.equal(result.validated,true)
  assert.equal(result.passed,7)
  assert.equal(result.total,7)
  assert.ok(result.results.every(r=>r.completionsAttempted===1 && r.reportedInput===20 && r.reportedOutput===30))
  assert.doesNotMatch(JSON.stringify(result),/fixture-secret|النهر|Bearer/)
})

test('domain cues recognize derived forms and compositional phrases while preserving ambiguity and the host mentor boundary',()=>{
  const cases=[
    ['اذكر الحروف الأصلية لهذا اللفظ','morphology'],
    ['ما نوع هذه الصورة البلاغية؟','rhetoric'],
    ['حلل التقطيع العروضي','poetry'],
    ['كيف أقارن القوافي؟','poetry'],
    ['هل يؤثر تماسك النص في جماله؟','literary-criticism'],
    ['كيف أختار أدوات الربط المناسبة؟','arabic-expression'],
    ['كيف أحدد مرجع الضمير في هذه العبارة؟','arabic-expression'],
    ['أعرب المبتدأ والخبر','grammar'],
    ['ماذا توحي صورة الشجرة؟','literature'],
  ]
  for(const [q,domain] of cases)assert.equal(routeGeneral(q),domain,q)
  assert.equal(routeGeneral('فاعل تشبيه'),null)
  assert.equal(routeGeneral('وضح أكثر','grammar',true),'grammar')
  assert.deepEqual(turnScope(majlis,'كيف أختار أدوات الربط المناسبة؟'),majlis)
})
