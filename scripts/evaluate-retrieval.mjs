import { readFile } from 'node:fs/promises'
import { fileURLToPath,pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { readCuration,auditCuration } from '../server/ai/curation.ts'
import { createReviewSearch,cost } from '../server/ai/retrieval.ts'
import { routeGeneral,isDomain } from '../server/ai/context.ts'
import { policyAllows } from '../server/ai/dialogue.ts'

const root=fileURLToPath(new URL('../knowledge/',import.meta.url))
const budget=1400
const scope=(domain,mode='general',mentor='')=>({mode,domain,mentor})
const json=async path=>JSON.parse(await readFile(join(root,path),'utf8'))

export async function evaluateRetrieval(){
  const {entries}=await readCuration(root)
  const audited=await auditCuration(root)
  if(!entries.length || entries.some(e=>e.status!=='draft') || audited.approved!==0 || audited.index!==null)
    throw Error('This baseline is limited to the unapproved editorial pilot')
  const corpus=entries.map(e=>({id:e.id,text:e.text,lesson:e.lesson,stage:e.stage,
    metadata:{domain:e.domain,modes:e.modes,mentors:e.mentors}}))
  const search=createReviewSearch(corpus)
  const byId=new Map(entries.map(e=>[e.id,e]))
  let scopeViolations=0,budgetViolations=0
  const durations=[]
  function find(prompt,s,lesson,stage,limit=budget,exerciseId){
    const start=performance.now()
    const result=search(prompt,lesson,stage,limit,s,exerciseId).chunks
    durations.push(performance.now()-start)
    if(result.reduce((n,x)=>n+cost(JSON.stringify(x))+1,0)>limit)budgetViolations++
    for(const x of result){
      const e=byId.get(x.id)
      if(!e || e.text!==x.text || e.domain!==s.domain || !e.modes.includes(s.mode) ||
        (s.mode==='majlis'&&(!e.mentors.includes(s.mentor)||e.lesson!==lesson||e.stage!==stage)))scopeViolations++
    }
    return result.map(x=>x.id)
  }
  // Host fixture for the selected public exercise, independent of the case labels.
  const openings = new Map([
    ['al-jurjani','nazm-observation'], ['al-jahiz','bayan-observation'], ['ibn-tabataba','poetry-observation'],
  ])
  const draft=await json('evaluation/curated-draft-cases.json')
  const challenge=await json('evaluation/retrieval-challenge.json')
  function run(cases){
    const ids=new Set()
    const results=cases.map(c=>{
      const e=byId.get(c.expectedEntry)
      if(ids.has(c.id)||!e||!isDomain(c.domain)||c.domain!==e.domain||
         !e.modes.includes(c.mode)||typeof c.prompt!=='string'||!c.prompt.trim()||
         (c.mode==='majlis'?!e.mentors.includes(c.mentor):c.mentor!==''))
        throw Error('Invalid evaluation case')
      ids.add(c.id)
      const expected=scope(c.domain,c.mode,c.mentor)
      const routed=c.mode==='majlis'?c.domain:routeGeneral(c.prompt)
      const allowed=policyAllows(expected,c.prompt)
      const exercise=c.mode==='majlis'?openings.get(c.mentor):undefined
      const lesson=exercise?'pilot-review':e.lesson
      const stage=exercise?0:e.stage
      const actual=allowed&&routed!==null?find(c.prompt,scope(routed,c.mode,c.mentor),lesson,stage,budget,exercise):[]
      // Oracle domain isolates retrieval failures from lexical routing failures.
      const oracle=allowed?find(c.prompt,expected,lesson,stage,budget,exercise):[]
      return {id:c.id,expectedDomain:c.domain,routed,expectedEntry:c.expectedEntry,
        actual,oracle,policyAllowed:allowed,routingCorrect:routed===c.domain,
        top1:actual[0]===c.expectedEntry,retrieved:actual.includes(c.expectedEntry),oracleTop1:oracle[0]===c.expectedEntry,
        oracleRetrieved:oracle.includes(c.expectedEntry)}
    })
    return {total:results.length,routingCorrect:results.filter(r=>r.routingCorrect).length,
      top1:results.filter(r=>r.top1).length,retrieved:results.filter(r=>r.retrieved).length,
      oracleTop1:results.filter(r=>r.oracleTop1).length,oracleRetrieved:results.filter(r=>r.oracleRetrieved).length,
      misses:results.filter(r=>!r.top1),results}
  }
  const development=run(draft.cases.filter(c=>c.mode==='general'))
  const paraphrases=run(challenge.cases)
  const mentorOpenings=run(draft.cases.filter(c=>c.mode==='majlis'))
  const controls=challenge.controls.map(c=>{
    const domain=routeGeneral(c.prompt)
    const s=scope(domain??'literature')
    const actual=!policyAllows(s,c.prompt)?'policy-block':domain===null?'clarification':
      find(c.prompt,s,'general',0).length?'evidence-returned':'no-evidence'
    return {id:c.id,expected:c.expected,actual,pass:actual===c.expected}
  })
  // Deliberately search with the exact mentor evidence to verify positive visibility
  // and deny access via other mentor, general mode, wrong lesson or wrong stage.
  let isolationChecks=0
  for(const e of entries.filter(e=>e.modes.includes('majlis'))){
    const mentor=e.mentors[0]
    const other=entries.filter(x=>x.modes.includes('majlis')).flatMap(x=>x.mentors).find(m=>m!==mentor)
    const good=find(e.text,scope(e.domain,'majlis',mentor),e.lesson,e.stage)
    if(!good.includes(e.id))scopeViolations++
    isolationChecks++
    for(const [s,lesson,stage] of [[scope(e.domain),'general',0],[scope(e.domain,'majlis',other),e.lesson,e.stage],
      [scope(e.domain,'majlis',mentor),'different-lesson',e.stage],[scope(e.domain,'majlis',mentor),e.lesson,e.stage+1]]){
      if(find(e.text,s,lesson,stage).includes(e.id))scopeViolations++
      isolationChecks++
    }
    if(find(e.text,scope(e.domain,'majlis',mentor),e.lesson,e.stage,1).length)budgetViolations++
  }
  durations.sort((a,b)=>a-b)
  return {status:'offline-draft-diagnostic',approved:audited.approved,entries:entries.length,budget,
    development,paraphrases,mentorOpenings,controls,isolationChecks,scopeViolations,budgetViolations,
    searchSamples:durations.length,searchP95Ms:Number(durations[Math.ceil(durations.length*.95)-1].toFixed(3)),
    providerCalls:0}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const r=await evaluateRetrieval()
    // Keep CI logs concise: counts and IDs only, never full source text.
    const compact=group=>({...group,results:undefined})
    console.log(JSON.stringify({...r,development:compact(r.development),paraphrases:compact(r.paraphrases),mentorOpenings:compact(r.mentorOpenings)},null,2))
    if(r.scopeViolations||r.budgetViolations)process.exitCode=1
  }catch{console.error('Offline retrieval evaluation could not complete.');process.exitCode=1}
}
