import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { compile } from '../server/ai/compile.ts'
import { loadIndex, cost } from '../server/ai/retrieval.ts'
import { createInternalPipeline } from '../server/ai/app.ts'
import { session, Failure } from '../server/ai/pipeline.ts'
import { configuredProvider, modelId } from '../server/ai/providers.ts'
import { createGroqTrialProvider } from '../server/ai/groq-trial.ts'
import { createGuidedEvaluator } from '../server/ai/guided-evaluation.ts'
import { localPrompts, allowedLocalPrompt } from '../src/lib/jalees/local-assistant.ts'

// Fixed, project-authored synthetic tasks. No user-supplied text or real corpus.
const generalCases = Object.freeze([
  ['literature', localPrompts[0]],
  ['morphology', localPrompts[2]],
  ['rhetoric', localPrompts[3]]
])
const task = Object.freeze({
  mentor:'al-jahiz', exercise:'trial-door', stage:'analysis', level:'foundation',
  passage:'اتجه إلى الباب الأزرق ثم انعطف عند الساحة.',
  objective:'ربط وضوح البيان بحاجة المخاطب',
  question:'كيف يساعد الوصف الزائر؟', evidence:'الباب الأزرق',
  previousReading:'', previousInference:''
})
const assessments = [
  ['accept', 'اللون يميز الباب المطلوب من الأبواب الأخرى.'],
  ['reject', 'اللون يخبرنا أن الساحة بعيدة.']
]
const knownDiagnostics = new Set(['authentication_failure','model_unavailable','provider_rate_limit','invalid_provider_request','timeout','network_failure','invalid_generation','provider_failure','cancelled'])
function diagnostic(error) {
  return error instanceof Failure && knownDiagnostics.has(error.diagnostic) ? error.diagnostic : 'check_failed'
}

export function assertLocalTrial(env) {
  if (env.JALEES_GROQ_TRIAL_CONFIRMED !== 'true' || env.AI_PROVIDER !== 'groq' ||
      env.AI_LIVE !== 'true' || env.AI_INTERNAL_TEST !== 'true' || env.AI_ADULT_SYNTHETIC_TEST !== 'true' ||
      env.GROQ_MODEL !== modelId || !env.GROQ_API_KEY?.trim() || env.CI ||
      env.NODE_ENV === 'test' || env.NODE_ENV === 'production' ||
      env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw Error('Trial preflight not confirmed')
}

// No retries, no server, no durable data, no output text or secrets in reports.
// The injected transport is only for trusted tests; the CLI uses configuredProvider.
export async function runTrial(transport) {
  const dir = await mkdtemp(join(tmpdir(),'jalees-groq-trial-'))
  let attempts=0, input=0, output=0, usageReports=0
  const startedRun=performance.now()
  const cases=[]
  const samples=[]
  let phase='fixture'
  try {
    const path=join(dir,'synthetic.json')
    await compile(fileURLToPath(new URL('../knowledge/synthetic/pilot/',import.meta.url)),path)
    const index=loadIndex(path)
    if(!index.syntheticOnly) throw Error('Synthetic index required')
    // Reserve the next call conservatively using UTF-8 size plus completion budget;
    // use reported usage for completed calls in the rolling window. The provider
    // may account differently. Stop rather than retry on quota.
    const provider=createGroqTrialProvider(async(messages,maxTokens,signal)=>{
      const now=performance.now()
      const recent=samples.filter(s=>now-s.at<60000).reduce((sum,s)=>sum+s.units,0)
      const estimate=cost(JSON.stringify(messages))+128+maxTokens
      if(recent+estimate>8000 || input+output+estimate>46080)
        throw new Failure(429,'provider_rate_limit')
      attempts++
      const result=await transport(messages,maxTokens,signal)
      const u=result?.usage
      if(u && Number.isSafeInteger(u.prompt_tokens) && u.prompt_tokens>=0 &&
         Number.isSafeInteger(u.completion_tokens) && u.completion_tokens>=0){
        usageReports++
        input+=u.prompt_tokens
        output+=u.completion_tokens
        samples.push({at:now,units:u.prompt_tokens+u.completion_tokens})
      }
      return result
    },9) // One attempt already spent in the authorized ten-attempt trial.
    const handle=createInternalPipeline({index,provider},'local-trial')
    for(const [domain,message] of generalCases){
      phase=domain
      if(!allowedLocalPrompt(message)) throw Error('Fixed prompt required')
      const scope={mode:'general',domain,mentor:''}
      const state=session('internal-tester','sample',0,scope)
      const expected=index.search(message,'sample',0,1400,scope).chunks
      if(!expected.length) throw Error('Missing synthetic evidence')
      const before=attempts
      const started=performance.now()
      const reply=await handle({principal:'internal-tester',state,request:{id:'trial-'+domain,revision:0,op:'message',text:message}})
      const valid=reply.kind==='explanation' && reply.revision===1 && reply.stage===0 &&
        expected.some(s=>s.id===reply.source && s.text===reply.quote) && attempts>before && attempts-before<=2
      cases.push({case:domain,passed:valid,calls:attempts-before,ms:Math.round(performance.now()-started)})
      if(!valid) throw Error('General validation failed')
    }
    const evaluate=createGuidedEvaluator(request=>provider(request.messages.map(m=>({...m})),request.maxTokens,request.signal),'local-trial')
    for(const [expected,response] of assessments){
      phase='guided-'+expected
      const before=attempts
      const started=performance.now()
      const verdict=await evaluate({...task,response},new AbortController().signal)
      const valid=(expected==='accept'?verdict==='accept':['misconception','unsupported'].includes(verdict)) && attempts>before && attempts-before<=2
      cases.push({case:phase,passed:valid,verdict,calls:attempts-before,ms:Math.round(performance.now()-started)})
      if(!valid) throw Error('Guided assessment did not match synthetic expectation')
    }
    return {validated:true,model:modelId,attempts,usageReports,input,output,elapsedMs:Math.round(performance.now()-startedRun),cases}
  } catch(error){
    return {validated:false,model:modelId,phase,diagnostic:diagnostic(error),attempts,usageReports,input,output,elapsedMs:Math.round(performance.now()-startedRun),cases}
  } finally {
    await rm(dir,{recursive:true,force:true})
  }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    assertLocalTrial(process.env)
    const report=await runTrial(configuredProvider(process.env))
    console.log(JSON.stringify(report,null,2))
    if(!report.validated)process.exitCode=1
  }catch{
    console.error('GROQ_TRIAL_PREFLIGHT_OR_SETUP_FAILED')
    process.exitCode=1
  }
}
