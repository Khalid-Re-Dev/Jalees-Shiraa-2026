// Public synthetic prompt labels only; never import a provider or server credential here.
import type { PreviewReply } from './assistant-preview.ts'
export const localOrigin = 'http://127.0.0.1:3102'
// Public build-time origin only; this is not an access credential.
export function isStagingOrigin(origin:string):boolean {
  return origin===process.env.NEXT_PUBLIC_JALEES_STAGING_ORIGIN &&
    /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.onrender\.com$/.test(origin) &&
    origin!=='https://jalees-shiraa-2026.onrender.com' &&
    origin!=='https://jalees-shiraa-2026-preview.onrender.com'
}
export function qaEnabled(origin:string,search:string):boolean {
  return isStagingOrigin(origin) || (origin===localOrigin && new URLSearchParams(search).get('local')==='1')
}
export const localPrompts = [
  "ما معنى النهر في المشهد؟",
  "أعرب الفاعل",
  "ما جذر كلمة مكتوب؟",
  "ما الفرق بين التشبيه والاستعارة؟",
  "ما معنى القافية والروي؟",
  "ما المقصود بالتأويل في النقد الأدبي؟",
  "كيف أحسن الصياغة والترابط؟"
] as const
export const localFollowup = 'وضح أكثر'
export const allowedLocalPrompt = (text:string) => [...localPrompts,localFollowup].some(p=>p===text)
export const deliveryPrompts = [...localPrompts,localFollowup,'حضر الطالب','مرحبا','شكرا'] as const
export const allowedDeliveryPrompt = (text:string) => deliveryPrompts.some(p=>p===text)
export type LocalSession = { epoch:string; revision:number; mode:'mock'|'dynamic-mock'|'groq'|'staging-mock'|'delivery-mock'|'protected-groq'|'staging-groq'|'staging-education'; liveBudget?:{remaining:number;stopped:boolean}; progressAvailable?:true; openUncertain?:true }
const object=(value:unknown):value is Record<string,unknown>=>!!value && typeof value==='object' && !Array.isArray(value)
export function decodeSession(value:unknown):LocalSession {
  if(!object(value) || typeof value.epoch!=='string' || !/^[a-f0-9]{32}$/.test(value.epoch) ||
     typeof value.revision!=='number' || !Number.isSafeInteger(value.revision) || value.revision<0 ||
     (value.mode!=='mock' && value.mode!=='dynamic-mock' && value.mode!=='groq' && value.mode!=='staging-mock' && value.mode!=='delivery-mock' && value.mode!=='protected-groq' && value.mode!=='staging-groq' && value.mode!=='staging-education')) throw Error('Invalid local session')
  const budget=value.liveBudget
  if((value.mode==='protected-groq'||value.mode==='staging-groq'||value.mode==='staging-education')&&(!object(budget)||typeof budget.remaining!=='number'||!Number.isInteger(budget.remaining)||budget.remaining<0||budget.remaining>10||typeof budget.stopped!=='boolean'))throw Error('Invalid live preview budget')
  return {epoch:value.epoch,revision:value.revision,mode:value.mode,...((value.mode==='protected-groq'||value.mode==='staging-groq'||value.mode==='staging-education')?{liveBudget:budget as {remaining:number;stopped:boolean}}:{}),...(value.mode==='staging-mock'&&value.progressAvailable===true?{progressAvailable:true as const}:{}),...(value.mode==='staging-mock'&&value.openUncertain===true?{openUncertain:true as const}:{})}
}
export function decodeLocalReply(value:unknown,revision:number):PreviewReply {
  if(!object(value) || value.revision!==revision+1 || value.stage!==0 || typeof value.text!=='string' ||
     !value.text.trim() || value.text.length>1200) throw Error('Invalid local reply')
  if(value.kind==='explanation'){
    if(typeof value.source!=='string' || !/^[a-z0-9-]{1,64}$/.test(value.source) ||
       typeof value.quote!=='string' || !value.quote.trim() || value.quote.length>8192) throw Error('Invalid local evidence')
    return {kind:'explanation',text:value.text,source:{id:value.source,label:'شاهد اصطناعي للاختبار فقط',quote:value.quote}}
  }
  if((value.kind==='insufficient_knowledge'||value.kind==='clarification'||value.kind==='social'||value.kind==='model_explanation') && value.source===undefined && value.quote===undefined)
    return {kind:value.kind,text:value.text}
  throw Error('Unexpected local reply')
}
export async function localRequest(path:'status'|'message'|'reset'|'logout',payload?:object,signal?:AbortSignal):Promise<unknown>{
  if(typeof window==='undefined'||(window.location.origin!==localOrigin && !isStagingOrigin(window.location.origin))) throw Error('Local transport disabled')
  if(path==='logout'&&!payload)throw Error('Local logout disabled')
  const response=await fetch('/__jalees/'+path,{method:payload?'POST':'GET',credentials:'same-origin',
    redirect:'error',cache:'no-store',signal, ...(payload?{headers:{'content-type':'application/json'},body:JSON.stringify(payload)}:{})})
  if(!response.ok) throw Error('Local request rejected')
  return response.json()
}
