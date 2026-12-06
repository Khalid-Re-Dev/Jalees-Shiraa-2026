import { productHelp } from '../../src/lib/jalees/product-help.ts'
import { normalize } from '../../src/lib/jalees/education.ts'
import { isDomain,routeGeneral } from './context.ts'
import type { Domain } from './context.ts'
import { isFollowup } from './dialogue.ts'
import type { Provider,State,Reply } from './dialogue.ts'

type LocalPlan={kind:'local';reply:Pick<Reply,'kind'|'text'>;preserveHistory:boolean;pending?:'grammar-sentence'}
type SearchPlan={kind:'search';domain?:Domain;query?:string}
export type ConversationPlan=LocalPlan|SearchPlan
const greeting=/^(?:السلام عليكم(?: ورحمه الله(?: وبركاته)?)?|مرحبا(?: بك| يا جليس)?|اهلا(?: وسهلا| بك| يا جليس)?|هلا|صباح الخير|مساء الخير)$/
const thanks=/^(?:شكرا(?: لك| جزيلا)?|جزاك الله خيرا|يعطيك العافيه)$/
const bareParse=/^(?:(?:ما )?اعراب|اعرب)(?: (?:لي )?(?:كلمه|جمله|الفاعل|المفعول به|المبتدا|الخبر|هذه الكلمه|هذه الجمله))?$/
const sentence=/^(?:(?:اعرب|اعراب|اعرب الفاعل في|الجمله|هي) )?حضر الطالب$/
const local=(kind:string,text:string,preserveHistory=false,pending?:'grammar-sentence'):LocalPlan=>({kind:'local',reply:{kind,text},preserveHistory,pending})
const unavailable=()=>local('insufficient_knowledge','المحتوى التجريبي الحالي لا يكفي للإجابة عن هذا السؤال. جرّب سؤالًا عن أحد الأمثلة المعروضة.')
// Deliberately bounded fixture intents, not a general Arabic semantic classifier.
const supported:ReadonlyArray<{domain:Domain;pattern:RegExp}>=[
  {domain:'literature',pattern:/^(?:ما معني النهر في المشهد|ما الذي توحي به حركه النهر في هذا المشهد|ما معني ضوء الصباح في النص|ماذا توحي حركه النهر)$/},
  {domain:'grammar',pattern:/^(?:هل الفاعل مرفوع|ما علامه رفع الفاعل في جمله حضر الطالب)$/},
  {domain:'morphology',pattern:/^(?:ما جذر كلمه مكتوب|ما وزن كلمه مكتوب)$/},
  {domain:'rhetoric',pattern:/^(?:ما الفرق بين التشبيه والاستعاره|ما الفرق بين الاستعاره والتشبيه|ما التشبيه|ما الاستعاره)$/},
  {domain:'poetry',pattern:/^(?:ما معني القافيه والروي|ما الفرق بين القافيه والروي|ما الروي في القافيه|كيف اعرف القافيه)$/},
  {domain:'literary-criticism',pattern:/^(?:ما المقصود بالتاويل في النقد الادبي|ما معني التاويل|كيف ادعم التاويل بدليل)$/},
  {domain:'arabic-expression',pattern:/^(?:كيف احسن الصياغه والترابط|كيف احسن الصياغه|كيف اتجنب التكرار)$/}
]
const normalized=(text:string)=>normalize(text).replace(/ة/g,'ه').replace(/ى/g,'ي')
export function localSocialReply(text:string):string|null{
  const n=normalized(text)
  if(greeting.test(n))return 'أهلًا بك في جليس! ما السؤال الأدبي أو اللغوي الذي تود مناقشته؟'
  if(thanks.test(n))return 'على الرحب والسعة. يمكننا مواصلة القراءة متى شئت.'
  return null
}
export function planGeneralConversation(state:State,text:string):ConversationPlan{
  const n=normalized(text)
  const social=localSocialReply(text)
  if(social)return local('social',social,true,state.pendingClarification)
  const help=productHelp(text)
  if(help)return local('social',help,true,state.pendingClarification)
  if(bareParse.test(n))return local('clarification','في هذه النسخة التجريبية يمكننا مناقشة المثال «حضر الطالب». هل ترغب في إعراب الفاعل في هذا المثال؟ اكتب الجملة نفسها.',false,'grammar-sentence')
  if(isFollowup(text)){
    if(state.pendingClarification==='grammar-sentence')return local('clarification','هل ترغب في مناقشة الفاعل في الجملة التجريبية «حضر الطالب»؟ اكتب الجملة نفسها.',false,'grammar-sentence')
    const prior=state.history.at(-1)
    if(!prior?.quote||!prior.domain||!isDomain(prior.domain))return local('clarification','أي مفهوم أو عبارة تريد توضيحها؟')
    if(prior.followup)return local('clarification','أي جانب من الشرح السابق تريد أن نتوسع فيه؟',true)
    return {kind:'search',domain:prior.domain,query:prior.quote}
  }
  if((state.pendingClarification==='grammar-sentence'||/^(?:اعرب|اعراب)/.test(n))&&sentence.test(n))
    return {kind:'search',domain:'grammar',query:'الفاعل'}
  const match=supported.find(s=>s.pattern.test(n))
  if(match)return {kind:'search',domain:match.domain}
  if(state.pendingClarification==='grammar-sentence' || /^(?:اعرب|اعراب)(?: |$)/.test(n))
    return local('insufficient_knowledge','وصلت الجملة، لكن هذه النسخة التجريبية لا تدعم إعراب جمل جديدة. لن أعطيك إعرابًا غير متحقق منه. لاستئناف المثال المتاح، اكتب «أعرب الفاعل»، ثم «حضر الطالب».',false)
  if(routeGeneral(text)===null)return local('clarification','هل تقصد جانبًا نحويًا أم بلاغيًا؟ حدد المفهوم الذي تريد مناقشته.')
  return unavailable()
}

const explanations:Record<string,readonly [string,string]> = {
  'literary-scene':['تصف العبارة حركة النهر بين الأشجار في ضوء الصباح. وقد توحي الحركة باستمرار المشهد.','يحدد ضوء الصباح زمن المشهد، وتضيف حركة النهر عنصرًا متحركًا إلى الصورة. هذه قراءة محتملة.'],
  'grammar-subject':['في المثال التدريبي حضر الطالب، الطالب هو الفاعل المرفوع بالضمة الظاهرة.','في هذه الجملة أسند الحضور إلى الطالب، ولذلك يصفه الشاهد بأنه الفاعل المرفوع بالضمة.'],
  'morphology-root':['في المثال التدريبي، جذر كلمة مكتوب هو كتب، ووزنها مفعول.','يميز الشاهد بين أصل الحروف كتب والصيغة التي جاءت عليها كلمة مكتوب، وهي مفعول.'],
  'rhetoric-simile':['التشبيه يبين المشابهة بين طرفين وقد تحذف أداته، أما الاستعارة ففيها استعمال لفظ لغير معناه الأصلي مع قرينة تمنع إرادة الأصل.','انتبه إلى أن غياب الأداة لا يكفي وحده للحكم على التعبير بأنه استعارة؛ فالشاهد يذكر أن أداة التشبيه قد تحذف أيضًا.'],
  'poetry-rhyme':['الروي هو الحرف الذي تبنى عليه القصيدة، بينما القافية أوسع منه.','يفرق المثال بين حرف الروي والقافية؛ فلا يصح مساواة القافية كلها بحرف الروي وحده.'],
  'criticism-evidence':['التأويل قراءة محتملة للنص، وتقوى حين يوضح القارئ علاقة الدليل النصي بقراءته.','لا يكفي اقتراح قراءة محتملة؛ يبين الشاهد أهمية توضيح الصلة بين الدليل النصي والتأويل.'],
  'expression-revision':['من خطوات تحسين الصياغة توضيح الفكرة وربط الجمل وتجنب التكرار غير المقصود.','راجع ترابط الجمل ووضوح الفكرة، وانتبه إلى التكرار غير المقصود عند مراجعة الصياغة.']
}
/** Scripted synthetic responses only. No general semantic understanding or human review. */
export const syntheticConversationProvider:Provider=async(messages,_maxTokens,signal)=>{
  signal.throwIfAborted()
  const data=JSON.parse(messages[1].content)
  if(data.candidate)return {content:JSON.stringify({approved:true})}
  const source=data.sources?.[0]
  if(data.mode!=='general'||data.kind!=='explanation'||!source||!Object.hasOwn(explanations,source.id))throw Error('Unsupported synthetic fixture')
  const variants=explanations[source.id]
  let explanation=variants[isFollowup(data.message)?1:0]
  if(source.id==='literary-scene'&&normalized(data.message)==='ما معني ضوء الصباح في النص')explanation='يساعد ضوء الصباح على تحديد زمن المشهد كما تصفه العبارة، ويظهر النهر بين الأشجار.'
  // Different wording is not evidence of semantic quality; application still validates source and review shape.
  return {content:JSON.stringify({source:source.id,quote:source.text,explanation})}
}
