import { randomBytes } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { fromEnvironment } from '../server/ai/app.ts'
import { loadIndex } from '../server/ai/retrieval.ts'
import { modelId } from '../server/ai/providers.ts'

export async function smokeDomains(env) {
  if (env.AI_PROVIDER !== 'groq' || env.AI_LIVE !== 'true' || env.AI_INTERNAL_TEST !== 'true' ||
      env.AI_ADULT_SYNTHETIC_TEST !== 'true' || env.GROQ_MODEL !== modelId || env.CI ||
      env.NODE_ENV === 'test' || env.NODE_ENV === 'production') throw Error('Live domain smoke disabled')
  const {cases}=JSON.parse(await readFile(new URL('../knowledge/evaluation/pilot-routing.json',import.meta.url),'utf8'))
  if (!Array.isArray(cases) || cases.length !== 7) throw Error('Invalid fixed pilot manifest')
  const dir=await mkdtemp(join(tmpdir(),'jalees-domains-'))
  let app
  try {
    const path=join(dir,'pilot.json')
    await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
    const index=loadIndex(path)
    const token=randomBytes(32).toString('hex')
    const metrics=[]
    app=fromEnvironment({...env,AI_INTERNAL_TOKEN:token,AI_INDEX:path,AI_LESSON:'pilot'},event=>metrics.push(event))
    const url=await app.listen({host:'127.0.0.1',port:0})
    const results=[]
    let revision=0
    for(const [i,c] of cases.entries()){
      const expected=index.search(c.prompt,'pilot',0,1400,{mode:'general',domain:c.domain,mentor:''}).chunks
      if(!expected.some(s=>s.id===c.source)) throw Error('Invalid pilot evidence')
      const offset=metrics.length
      const start=performance.now()
      const response=await fetch(url+'/internal/ai/general',{method:'POST',redirect:'error',
        headers:{authorization:'Bearer '+token,'content-type':'application/json'},
        body:JSON.stringify({id:'domain-'+i,op:'message',revision,text:c.prompt}),
        signal:AbortSignal.timeout(8000)})
      const body=await response.json()
      const endToEndMs=Number((performance.now()-start).toFixed(3))
      const validated=response.status===200 && body.kind==='explanation' && body.revision===revision+1 &&
        typeof body.text==='string' && body.text.trim().length>0 && body.source===c.source &&
        expected.some(s=>s.id===body.source && s.text===body.quote)
      if(response.status===200){
        if(body.revision!==revision+1) throw Error('Unexpected revision')
        revision=body.revision
      }
      const sample=metrics.slice(offset).find(m=>Object.hasOwn(m,'completionsAttempted'))
      results.push({domain:c.domain,status:response.status,validated,endToEndMs,
        validationReason:sample?.validationReason??null,outcome:sample?.outcome??null,
        completionsAttempted:sample?.completionsAttempted??null,providerWaitMs:sample?.providerWaitMs??null,
        reportedInput:sample?.reportedInput??null,reportedOutput:sample?.reportedOutput??null})
    }
    const passed=results.filter(r=>r.validated).length
    return {validated:passed===cases.length,model:modelId,passed,total:cases.length,results}
  } finally {
    try {await app?.close()} finally {await rm(dir,{recursive:true,force:true})}
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result=await smokeDomains(process.env)
    console.log(JSON.stringify(result,null,2))
    if(!result.validated) process.exitCode=1
  } catch {
    console.error('Domain smoke did not complete. Check the internal synthetic configuration.')
    process.exitCode=1
  }
}
