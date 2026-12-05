import { terms } from './retrieval.ts'
import type { Scope } from './retrieval.ts'

export const generalDomains = ['literature','grammar','morphology','rhetoric','poetry','literary-criticism','arabic-expression'] as const
export type Domain = typeof generalDomains[number]
export const isDomain = (value: string): value is Domain => generalDomains.some(domain=>domain===value)

const signals: Record<Exclude<Domain,'literature'>,string[]> = {
  grammar: ['إعراب','أعرب','فاعل','مفعول','مبتدأ','خبر','نحو','مرفوع','منصوب','مجرور'],
  morphology: ['صرف','تصريف','اشتقاق','جذر','ميزان صرفي','صيغة صرفية','اسم الفاعل','اسم المفعول','أصل حروف','حروف أصلية','ميزان الكلمة','وزن الكلمة','اشتق'],
  rhetoric: ['بلاغة','تشبيه','استعارة','كناية','مجاز','طباق','جناس','مشبه','قرينة','بلاغية','تشبيهي','استعاري','كنائي'],
  poetry: ['عروض','تفعيلة','قافية','وزن شعري','بحر شعري','البحر الكامل','البحر الطويل','روي','عروضيا','عروضي','قوافي','تقطيع البيت','تقطيع عروضي','وزن البيت'],
  'literary-criticism': ['نقد أدبي','تأويل','حجة نقدية','دليل نقدي','قراءة نقدية','نقدي','نقدية','تماسك النص','انسجام النص','بناء القصيدة','جمال الشعر','تذوق الشعر'],
  'arabic-expression': ['تعبير كتابي','صياغة','إعادة صياغة','ترابط الجمل','علامات الترقيم','تحرير لغوي','غموض الضمير','مرجع الضمير','أداة ربط','أدوات الربط','تحرير نص','تحرير النص','تكرار الكلمات','تكرار النص','تكرار غير مقصود','وضوح التعبير'],
}
const matchers = Object.entries(signals).map(([domain,phrases])=>({
  domain:domain as Domain,
  phrases:phrases.map(phrase=>terms(phrase)).filter(tokens=>tokens.length),
}))
export function routeGeneral(text:string, previousDomain?:string, followup=false): Domain | null {
  if (followup && previousDomain && isDomain(previousDomain)) return previousDomain
  const tokens = terms(text)
  const matches = matchers.map(({domain,phrases})=>({
    domain,
    score:phrases.reduce((sum,phrase)=>sum+(tokens.some((_,i)=>phrase.every((word,j)=>tokens[i+j]===word))?phrase.length:0),0),
  }))
  const best = Math.max(0,...matches.map(m=>m.score))
  if (!best) return 'literature'
  const winners=matches.filter(m=>m.score===best)
  return winners.length===1 ? winners[0].domain : null
}

/** A general turn may select a domain. Majlis remains bound to its host scope. */
export function turnScope(scope:Scope|undefined,text:string,previousDomain?:string,followup=false):Scope|undefined|null {
  if (!scope || scope.mode==='majlis') return scope
  if (scope.mentor!=='' || !isDomain(scope.domain)) return null
  const domain=routeGeneral(text,previousDomain,followup)
  return domain ? {...scope,domain} : null
}
