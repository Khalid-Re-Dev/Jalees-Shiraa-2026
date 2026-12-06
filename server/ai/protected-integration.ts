import type { Provider } from './dialogue.ts'
import type { CompletionTransport } from './provider-adapter.ts'
import type { Input, Mentor } from './guided-majlis.ts'
import { createGroqTrialProvider } from './groq-trial.ts'
import { localPrompts, localFollowup } from '../../src/lib/jalees/local-assistant.ts'

// Fixed demonstrations, not student-authored inputs. Exact matching is intentional.
const general = new Set<string>([...localPrompts,localFollowup,'حضر الطالب','مرحبا','شكرا'])
const readings:Record<Mentor,readonly [string,string,string,string,string,string]> = {
  'al-jurjani':['عند النافذة','أعرف أن ترتيب الكلمات يؤثر في المعنى','تقديم المكان يلفت الانتباه إلى النافذة','يبدأ المشهد بالمكان قبل ذكر الطفل','سأوضح أن المكان جاء في أول الجملة الثانية','سأقارن ترتيب الكلمات في نص جديد'],
  'al-jahiz':['الباب الأزرق','أعرف أن البيان يساعد المخاطب','اللون يميز الباب المطلوب من الأبواب الأخرى','الوصف يجعل الإرشاد أوضح للزائر','سأوضح كيف يميز اللون الباب عن غيره','سأربط كل وصف بحاجة المخاطب'],
  'ibn-tabataba':['الضوء','أعرف أن الصورة تربط أجزاء النص','تغير الضوء يصور الحركة بعد السكون','انتقال المشهد من السكون إلى الحركة يربط الجزأين','سأوضح أثر عبور القارب في تغير الضوء','سأقارن الصورة في بداية النص ونهايته']
}
export function allowsSyntheticGeneral(text:string){return general.has(text)}
export function allowsSyntheticGuided(mentor:Mentor,stage:string,input:Pick<Input,'action'|'text'|'evidence'>){
  if(input.action==='ready')return stage==='rapport'&&input.text===''&&input.evidence===''
  if(input.action==='hint')return input.text===''&&input.evidence===''
  const [quote,prior,analysis,inference,feedback,reflection]=readings[mentor]
  const expected:Record<string,readonly [string,string]>={prior:[prior,''],observation:[quote,quote],analysis:[analysis,quote],
    scaffold:[analysis,quote],inference:[inference,quote],feedback:[feedback,quote],reflection:[reflection,'']}
  const pair=expected[stage]
  return input.action==='respond'&&!!pair&&input.text===pair[0]&&input.evidence===pair[1]
}

/** Shared per-instance budget for isolated injection tests only. No credentials or network selection. */
export function createProtectedSyntheticIntegration(transport:CompletionTransport,maxRequests=10){
  const provider:Provider=createGroqTrialProvider((messages,maxTokens,signal)=>transport({
    messages:messages.map(m=>({role:m.role as 'system'|'user',content:m.content})),maxTokens,signal
  }) as ReturnType<Provider>,maxRequests)
  const assessment:CompletionTransport=request=>provider(request.messages.map(m=>({...m})),request.maxTokens,request.signal)
  return {provider,assessment}
}
