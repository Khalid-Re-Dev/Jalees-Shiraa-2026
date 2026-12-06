import type { Provider } from './dialogue.ts'
import type { CompletionTransport } from './provider-adapter.ts'
import type { Input, Mentor } from './guided-majlis.ts'
import { createGroqTrialProvider } from './groq-trial.ts'
import { allowedDeliveryPrompt } from '../../src/lib/jalees/local-assistant.ts'
import { syntheticGuidedExample } from '../../src/lib/jalees/synthetic-demo.ts'
import { syntheticConversationProvider } from './conversation.ts'

// Fixed demonstrations, not student-authored inputs. Exact matching is intentional.
export const allowsSyntheticGeneral=allowedDeliveryPrompt
export function allowsSyntheticGuided(mentor:Mentor,stage:string,input:Pick<Input,'action'|'text'|'evidence'>){
  if(input.action==='ready')return stage==='rapport'&&input.text===''&&input.evidence===''
  if(input.action==='hint')return input.text===''&&input.evidence===''
  if(mentor==='al-jahiz'&&stage==='analysis'&&input.action==='respond'&&input.text==='اللون يخبرنا أن الساحة بعيدة'&&input.evidence==='الباب الأزرق')return true
  const sample=syntheticGuidedExample(mentor,stage)
  return input.action==='respond'&&!!sample&&input.text===sample.text&&input.evidence===sample.evidence
}

/** Scripted rehearsal only; never calls fetch or a provider service. No semantic claims. */
export const deliveryPreviewProvider:Provider=async(messages,maxTokens,signal)=>{
  signal.throwIfAborted()
  const data=JSON.parse(messages[1].content)
  const result=data.binding?{content:JSON.stringify({binding:data.binding,exercise:data.exercise,stage:data.stage,level:data.level,evidence:data.evidence,verdict:data.response==='اللون يخبرنا أن الساحة بعيدة'?'misconception':'accept'})}:await syntheticConversationProvider(messages,maxTokens,signal)
  // Scripted usage counters satisfy the same adapter contract; not billed usage.
  return {...result,usage:{prompt_tokens:0,completion_tokens:0}}
}

/** Shared per-instance budget for isolated injection tests only. No credentials or network selection. */
export function createProtectedSyntheticIntegration(transport:Provider,maxRequests=10){
  const provider=createGroqTrialProvider(transport,maxRequests)
  const assessment:CompletionTransport=request=>provider(request.messages.map(m=>({...m})),request.maxTokens,request.signal)
  return {provider,assessment}
}
