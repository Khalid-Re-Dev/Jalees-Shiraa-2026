import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath,pathToFileURL } from 'node:url'
import { readCuration,auditCuration } from '../server/ai/curation.ts'
import { terms,cost } from '../server/ai/retrieval.ts'
import { routeGeneral } from '../server/ai/context.ts'
import { policyAllows } from '../server/ai/dialogue.ts'
import { evaluateRetrieval } from './evaluate-retrieval.mjs'

const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
const budgetLimit=1400
export async function loadTaskEvidence(directory=root){
  const {entries}=await readCuration(directory)
  const audit=await auditCuration(directory)
  const data=JSON.parse(await readFile(join(directory,'evaluation','task-evidence-draft.json'),'utf8'))
  if(audit.approved!==0||audit.index!==null||data.schemaVersion!==1||data.status!=='draft'||data.purpose!=='offline-comparison-evidence-only')throw Error('Offline draft only')
  const packs=new Map()
  for(const domain of ['grammar','rhetoric']){
    const expected=entries.filter(e=>e.domain===domain&&e.modes.length===1&&e.modes[0]==='general'&&e.status==='draft')
    const pack=data.packs[domain]
    if(!Array.isArray(pack)||pack.length!==expected.length||new Set(pack.map(p=>p.id)).size!==expected.length)throw Error('Incomplete comparison pack')
    for(const p of pack){
      const e=expected.find(e=>e.id===p.id)
      if(!e||!Array.isArray(p.spans)||!p.spans.length||new Set(p.spans).size!==p.spans.length||p.spans.some(x=>typeof x!=='string'||!x.trim()||!e.text.includes(x)))throw Error('Invalid literal draft span')
    }
    const bytes=cost(JSON.stringify(pack))
    if(bytes>budgetLimit)throw Error('Comparison pack exceeds budget')
    packs.set(domain,{pack,bytes})
  }
  return function selectTaskEvidence(prompt,{mode='general',budget=budgetLimit}={}){
    const empty=kind=>({kind,domain:null,spans:[],bytes:0})
    if(mode!=='general')return empty('not-applicable')
    if(typeof prompt!=='string'||!prompt.trim()||!Number.isSafeInteger(budget)||budget<0||budget>budgetLimit)return empty('invalid')
    const route=routeGeneral(prompt)
    if(!policyAllows({mode:'general',domain:route??'literature',mentor:''},prompt))return empty('policy-block')
    if(route===null)return empty('clarification')
    const t=terms(prompt),has=x=>t.includes(x),any=xs=>xs.some(has)
    const parse=any(['اعراب','اعرب'])&&!any(['فاعل','مفعول','مبتدا','خبر'])
    const figurative=t.some((x,i)=>x==='صوره'&&t[i+1]==='بلاغيه')||t.some((x,i)=>x==='تعبير'&&t[i+1]==='مجازي')
    const indirect=has('قولنا')&&has('معني')&&any(['يفيد','يدل','يوحي'])
    const comparison=['تشبيه','استعاره','كنايه'].filter(has).length>1
    const domain=route==='grammar'&&parse?'grammar':(route==='rhetoric'&&(figurative||comparison))||(route==='literature'&&indirect)?'rhetoric':null
    if(!domain)return empty('not-applicable')
    const p=packs.get(domain)
    if(p.bytes>budget)return empty('insufficient-budget')
    // A candidate comparison context, not a classification, ranked answer or runtime index.
    return {kind:'comparison-draft',domain,spans:structuredClone(p.pack),bytes:p.bytes}
  }
}
export async function evaluateTaskRetrieval(){
  const baseline=await evaluateRetrieval()
  const select=await loadTaskEvidence()
  const source=JSON.parse(await readFile(join(root,'evaluation','curated-draft-cases.json'),'utf8'))
  const misses=baseline.development.misses.map(m=>{
    const c=source.cases.find(c=>c.id===m.id)
    const r=select(c.prompt)
    return {id:m.id,kind:r.kind,domain:r.domain,bytes:r.bytes,containsExpected:r.spans.some(s=>s.id===m.expectedEntry)}
  })
  return {status:'offline-draft-comparison-diagnostic',baselineTop1:baseline.development.top1,baselineTotal:baseline.development.total,
    recoveredCandidateCoverage:misses.filter(m=>m.containsExpected).length,misses,providerCalls:0}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(await evaluateTaskRetrieval(),null,2))
}
