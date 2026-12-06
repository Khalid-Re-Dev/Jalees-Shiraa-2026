import { randomUUID } from 'node:crypto'
import { normalize } from '../../src/lib/jalees/education.ts'
import { policyAllows } from './dialogue.ts'
import { mockProvider } from './providers.ts'
import { cost, digest, terms } from './retrieval.ts'
import { Failure } from './pipeline.ts'
import type { Projection } from './checkpoint-repository.ts'
import { createGuidedEvaluator,assessmentFeedback } from './guided-evaluation.ts'
import type { GuidedEvaluator,AssessmentStage } from './guided-evaluation.ts'
import type { CompletionTransport } from './provider-adapter.ts'

export const exercises = {
  'al-jurjani': {synthetic:true,mode:'majlis',hint:'قارن موضع عبارة المكان في الجملتين، ثم سمّ ما لفت انتباهك.',id:'qa-order',lesson:'arrangement',objective:'بيان أثر تقديم المكان في النظم',opening:'سنقارن ترتيب عبارتين.',observation:'أي عبارة مكانية تغيّر موضعها؟',analysis:'كيف يؤثر تقديم المكان في قراءتك؟',text:'وقف الطفل عند النافذة. عند النافذة وقف الطفل.'},
  'al-jahiz': {synthetic:true,mode:'majlis',hint:'تخيّل مسار الزائر وابحث عن وصف يمكنه رؤيته.',id:'qa-audience',lesson:'audience',objective:'ربط وضوح البيان بحاجة المخاطب',opening:'سنتأمل إرشادًا موجّهًا إلى زائر.',observation:'أي عبارة تعطي الزائر علامة يستدل بها؟',analysis:'كيف تخدم العلامة حاجة المخاطب؟',text:'قال الدليل للزائر: اتجه إلى الباب الأزرق ثم انعطف عند الساحة.'},
  'ibn-tabataba': {synthetic:true,mode:'majlis',hint:'تتبّع لفظًا بصريًا بين أول المشهد وآخره.',id:'qa-image',lesson:'imagery',objective:'ربط صورة نثرية بمعنى المشهد',opening:'سنقرأ صورة في نثر تدريبي.',observation:'أي عبارة ترسم صورة في المشهد؟',analysis:'كيف تربط الصورة بين جزأي المشهد؟',text:'هدأت الساحة وبقي ضوء النافذة على الماء. ارتجف الضوء حين عبر القارب.'},
} as const
export type Mentor=keyof typeof exercises
type Stage='rapport'|'prior'|'observation'|'analysis'|'scaffold'|'inference'|'feedback'|'reflection'
export type Action='ready'|'respond'|'hint'
export type Input={session:string;revision:number;id:string;action:Action;text:string;evidence:string}
type Level='foundation'|'advanced'
type SessionConfig=Readonly<{session:string;owner:string;mentor:Mentor;exercise:string;lesson:string;objective:string;level:Level}>
type Exchange={stage:Stage;question:string;response:string;evidence:string;feedback:string;event:'accepted'|'clarification'|'hint'|'feedback'}
type State=SessionConfig & {stage:Stage;
  revision:number;attempts:number;stageAttempts:number;hintLevel:number;hintsUsed:number;complete:boolean;completed:Stage[];
  transcript:Exchange[];evidence:string[];notes:Partial<Record<Stage,string>>;message:string}
const scope=(mentor:Mentor)=>({mode:'majlis' as const,mentor,domain:'literature'})
const readStages=new Set<Stage>(['observation','analysis','scaffold','inference','feedback','reflection'])
function passage(s:State){
  const e=exercises[s.mentor]
  if(!e.synthetic||e.mode!=='majlis'||!readStages.has(s.stage)||s.exercise!==e.id||s.lesson!==e.lesson||cost(JSON.stringify({id:e.id,text:e.text}))+1>1400)return ''
  return e.text
}
function question(s:State){
  const e=exercises[s.mentor]
  return {rapport:e.opening+' هل أنت مستعد؟',prior:'ماذا تعرف عن موضوع التمرين؟',observation:e.observation,analysis:e.analysis,
    scaffold:'ما الصلة بين العبارة التي اخترتها والفكرة التي تشرحها؟',inference:s.level==='advanced'?'أي قراءة بديلة يمكنك تعليلها بشاهد من النص؟':'ما القراءة التي تقترحها بنفسك مستندًا إلى عبارة من النص؟',
    feedback:'ما الذي ستوضحه في حجتك بعد مراجعة شاهدك؟',reflection:'ما الخطوة التي ستكررها عند قراءة نص آخر؟'}[s.stage]
}
function view(s:State){
  return {session:s.session,revision:s.revision,mentor:s.mentor,exercise:s.exercise,lesson:s.lesson,level:s.level,objective:s.objective,
    transcript:s.transcript,stage:s.stage,complete:s.complete,prompt:s.complete?'اكتمل المجلس التدريبي.':question(s),message:s.message,passage:passage(s),
    attempts:s.attempts,hintLevel:s.hintLevel,summary:s.complete?{completed:s.completed,evidence:s.evidence,observations:s.notes,
      hintsUsed:s.hintsUsed,practice:s.hintsUsed?'تدرّب على ربط العبارة بدلالتها دون تلميح.':''}:null}
}
function advance(s:State,next:Stage){
  s.completed.push(s.stage)
  s.stage=next
  s.stageAttempts=0
  s.hintLevel=0
}
const uncertain=(t:string)=>/^(?:لا اعرف|لست متاكدا|لا ادري|لم افهم)$/.test(normalize(t))
const connects=(t:string)=>/(?:لان|يدل|يوحي|يبرز|يبين|يساعد|يربط|يجعل|يظهر|يوضح|يشير|يلفت)/u.test(normalize(t))
async function assessReading(s:State,text:string,quote:string,publicText:string,signal:AbortSignal,evaluate:GuidedEvaluator){
  const stage=s.stage as AssessmentStage
  const n=normalize(text)
  const readingStages=['analysis','scaffold','inference','feedback'] as const
  if(stage!=='observation'&&(!n||readingStages.some(k=>s.notes[k]!==undefined&&normalize(s.notes[k]!)===n)||
    (stage!=='reflection'&&normalize(publicText).includes(n)))){
    s.message='عبّر عن فكرتك بصياغة جديدة تتجاوز نقل الشاهد أو تكرار الإجابة السابقة.'
    if(stage==='analysis'&&s.stageAttempts>1)s.stage='scaffold'
    return false
  }
  const verdict=await evaluate({mentor:s.mentor,exercise:s.exercise,stage,level:s.level,
    passage:publicText,objective:s.objective,question:question(s),response:text,evidence:stage==='reflection'?'':quote,
    previousReading:s.notes.scaffold??s.notes.analysis??'',previousInference:s.notes.inference??''},signal)
  if(verdict==='accept')return true
  s.message=stage==='reflection'?'اذكر خطوة عملية يمكنك تطبيقها عند قراءة نص جديد.':assessmentFeedback(verdict)
  if(stage==='analysis'&&s.stageAttempts>1)s.stage='scaffold'
  return false
}
async function apply(s:State,i:Input,signal:AbortSignal,evaluate?:GuidedEvaluator,openEducation=false){
  const text=i.text.trim(), quote=i.evidence.trim()
  s.message=''
  if(s.complete)throw new Failure(409)
  if(i.action==='ready'){
    if(s.stage!=='rapport')throw new Failure(409)
    advance(s,'prior');return
  }
  if(s.stage==='rapport')throw new Failure(409)
  if(!policyAllows(scope(s.mentor),text+' '+quote)){
    s.message='لنعد إلى سؤال المجلس. يمكنك طلب تلميح.';return
  }
  if(i.action==='hint'||uncertain(text)){
    if(s.stage==='prior' && uncertain(text)){s.notes.prior=text;advance(s,'observation');return}
    if(s.hintLevel>=2){s.message='استعمل التلميحين السابقين واختر جزءًا أقصر من العبارة.';return}
    if(s.stage==='analysis'){s.stage='scaffold';s.stageAttempts=0}
    s.hintLevel++;s.hintsUsed++
    const source={id:s.exercise,text:passage(s)}
    if(evaluate){
      const first={
        'al-jurjani':'ابدأ بمقارنة موضع العبارة المشتركة في الجملتين.',
        'al-jahiz':'تأمل التفاصيل التي يمكن للزائر استخدامها عند اتباع الإرشاد.',
        'ibn-tabataba':'قارن حالة المشهد قبل عبور القارب وبعده.'
      }
      s.message=!source.text?'ابدأ بذكر ما تعرفه عن موضوع التمرين.':s.hintLevel===1?first[s.mentor]:exercises[s.mentor].hint
    }else if(source.text && s.hintLevel===1){
      const result=await mockProvider([{role:'user',content:JSON.stringify({})},{role:'user',content:JSON.stringify({sources:[source],kind:'hint',hintLevel:1})}],128,signal)
      const draft=JSON.parse(result.content)
      if(draft.source!==source.id||draft.quote!==source.text||typeof draft.hint!=='string'||!policyAllows(scope(s.mentor),draft.hint))throw new Failure(502)
      s.message=draft.hint
    }else s.message=!source.text?'ابدأ بذكر ما تعرفه أو قل لا أعرف.':'الشاهد عبارة من النص. '+exercises[s.mentor].hint
    return
  }
  s.attempts++;s.stageAttempts++
  const words=normalize(text).split(' ')
  if(s.stage==='prior'){
    if(words.length<2 || (!openEducation && !/(?:اعرف|اظن|اتذكر|اعتقد|ترتيب|صوره|صورة|بيان|مكان|مخاطب|عبارة|نص)/u.test(normalize(text)))){s.message='اذكر فكرة أولية أو قل لا أعرف.';return}
    s.notes.prior=text;advance(s,'observation');return
  }
  const publicText=passage(s)
  if(!publicText){s.message='لا يوجد نص متاح لهذه المرحلة.';return}
  if(s.stage==='reflection'){
    if(evaluate){
      if(!await assessReading(s,text,'',publicText,signal,evaluate))return
    }else if(words.length<3 || !/شاهد|دليل|عبار|نص|اقارن|اربط/.test(normalize(text))){s.message='سمّ خطوة قراءة محددة.';return}
    s.notes.reflection=text;s.completed.push(s.stage);s.complete=true;return
  }
  if(!quote || !(' '+normalize(publicText)+' ').includes(' '+normalize(quote)+' ') || !publicText.includes(quote) || normalize(quote).length<3){
    s.message=quote?'لم أجد هذا الشاهد بصيغته في النص.':'اختر شاهدًا حرفيًا من النص.';return
  }
  if(evaluate){
    if(!await assessReading(s,text,quote,publicText,signal,evaluate))return
  }else{
  const cited=new Set(terms(quote))
  const response=terms(text)
  const anchor=response.some(word=>cited.has(word))
  // Look for a second, exercise-related idea beyond the copied words.
  const lens=terms([publicText,exercises[s.mentor].objective,exercises[s.mentor].hint,exercises[s.mentor].analysis].join(' '))
  const concepts={
    'al-jurjani': /^(?:[وبل])?(?:تقديم|تاخير|تكرار|انتظار|ترقب|ترتيب|موضع|صداره)$/,
    'al-jahiz': /^(?:[وبل])?(?:وضوح|تمييز|توجيه|ارشاد|دقه)$/,
    'ibn-tabataba': /^(?:[وبل])?(?:حركه|سكون|استمرار|انعكاس|تباين|ضوء)$/,
  }
  const related=response.some(word=>word.length>=3 && !cited.has(word) && (lens.includes(word) || concepts[s.mentor].test(word)))
  const deniesMention=/(?:لم (?:يرد|ترد|يذكر|تذكر)|لا (?:يرد|ترد|يذكر|تذكر))/u.test(normalize(text))
  const repeated=Object.values(s.notes).some(note=>normalize(note)===normalize(text))
  const supported=anchor && related && !deniesMention && words.length>=3 && (connects(text) || words.length<=4) && !normalize(publicText).includes(normalize(text)) && !repeated
  if(s.stage!=='observation' && !supported){
    s.message='ورد الشاهد في النص. فسّر علاقته بفكرتك بصياغة جديدة.'
    if(s.stage==='analysis' && s.stageAttempts>1)s.stage='scaffold'
    return
  }
  }
  if(!s.evidence.includes(quote))s.evidence.push(quote)
  s.notes[s.stage]=text || quote
  if(s.stage==='observation')advance(s,'analysis')
  else if(s.stage==='analysis'||s.stage==='scaffold'){
    if(s.stage==='scaffold')s.completed.push('analysis')
    advance(s,'inference')
  }
  else if(s.stage==='inference'){advance(s,'feedback');s.message='قدّمت قراءة وشاهدًا. راجع الصلة بينهما.'}
  else if(s.stage==='feedback')advance(s,'reflection')
}

// One authenticated local operator. Reset discards the object, including replay data.
export function guidedSession(owner:string,mentor:Mentor,level:Level='foundation',syntheticAssessmentTransport?:CompletionTransport,inputGuard?:(mentor:Mentor,stage:string,input:Input)=>boolean,profile:'standard'|'local-trial'='standard',openEducation=false){
  if(!owner || !Object.hasOwn(exercises,mentor) || !['foundation','advanced'].includes(level))throw new Failure(403)
  const e=exercises[mentor]
  const evaluate=syntheticAssessmentTransport?createGuidedEvaluator(syntheticAssessmentTransport,profile):undefined
  let state:State={owner,mentor,session:randomUUID(),exercise:e.id,lesson:e.lesson,level,objective:e.objective,
    stage:'rapport',revision:0,attempts:0,stageAttempts:0,hintLevel:0,hintsUsed:0,complete:false,transcript:[],completed:[],evidence:[],notes:{},message:''}
  let last:{id:string;hash:string}|undefined
  const seen=new Set<string>()
  let busy=false
  return {isBusy:()=>busy,snapshot:()=>view(structuredClone(state)),async turn(actor:string,input:Input,signal:AbortSignal,beforeCommit?:(projection:Projection)=>Promise<void>){
    if(actor!==owner)throw new Failure(403)
    if(input.session!==state.session||busy)throw new Failure(409)
    signal.throwIfAborted()
    const hash=digest(input)
    if(last?.id===input.id){if(last.hash!==hash)throw new Failure(409);return view(structuredClone(state))}
    if(seen.has(input.id)||input.revision!==state.revision)throw new Failure(409)
    if(inputGuard && !inputGuard(state.mentor,state.stage,input))throw new Failure(403)
    if(state.revision>=160)throw new Failure(429)
    busy=true
    try{
      const next=structuredClone(state)
      await apply(next,input,signal,evaluate,openEducation)
      signal.throwIfAborted()
      const event=next.hintsUsed>state.hintsUsed?'hint':next.stage==='feedback' && state.stage!==next.stage?'feedback':
        next.complete || next.completed.length>state.completed.length?'accepted':'clarification'
      next.transcript.push({stage:state.stage,question:question(state),response:input.action==='ready'?'أنا مستعد':input.action==='hint'?'طلب تلميح':input.text,
        evidence:input.action==='respond'?input.evidence:'',feedback:next.message,event})
      next.revision++
      if(beforeCommit)await beforeCommit({stage:next.stage,attempts:next.attempts,hints:next.hintsUsed,complete:next.complete})
      state=next;seen.add(input.id);last={id:input.id,hash}
      return view(structuredClone(state))
    }finally{busy=false}
  }}
}
