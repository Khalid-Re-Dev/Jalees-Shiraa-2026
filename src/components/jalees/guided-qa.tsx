'use client'
import { useEffect, useRef, useState } from 'react'
import styles from './assistant-preview.module.css'
import Link from 'next/link'
import { mascotFor } from '@/lib/jalees/mascot-state'
import { mentorReference } from '@/lib/jalees/reference-library'
import { mentors } from '@/lib/jalees/catalog'
import { localOrigin, isStagingOrigin, qaEnabled } from '@/lib/jalees/local-assistant'
import { MentorPortrait } from './mentor-portrait'
import { Mascot } from './mascot'
import { LivePreviewExit } from './live-preview-exit'
import { syntheticGuidedExample, syntheticMockGuidedExample } from '@/lib/jalees/synthetic-demo'
import type { guidedSession, Action } from '../../../server/ai/guided-majlis'

type View=ReturnType<ReturnType<typeof guidedSession>['snapshot']>
type Status={epoch:string;current:View|null;objectives:Record<string,string>;openUncertain?:boolean;fixtureMode?:true;openEducation?:true;liveBudget?:{remaining:number;stopped:boolean}}
const labels={rapport:'التعارف',prior:'المعرفة السابقة',observation:'الملاحظة',analysis:'التحليل',scaffold:'المساندة',inference:'الاستنتاج',feedback:'المراجعة',reflection:'التأمل'}
async function request<T>(path:string,body?:object,signal?:AbortSignal):Promise<T>{
  if(location.origin!==localOrigin && !isStagingOrigin(location.origin))throw Error('QA transport disabled')
  const r=await fetch('/__jalees/majlis'+path,{method:body?'POST':'GET',credentials:'same-origin',redirect:'error',cache:'no-store',
    signal,...(body?{headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})})
  if(!r.ok)throw Error('Request rejected')
  return r.json()
}
export function GuidedQa({mentor,onMode,jurjaniPortrait=false}:{mentor?:string;jurjaniPortrait?:boolean;onMode:(mode:'public'|'setup'|'session')=>void}){
  const [status,setStatus]=useState<Status|null>(null)
  const [loadFailed,setLoadFailed]=useState(false)
  const [level,setLevel]=useState<View['level']>('foundation')
  const [text,setText]=useState(''),[quote,setQuote]=useState('')
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const controller=useRef<AbortController|null>(null)
  const [retry,setRetry]=useState<object|null>(null)
  useEffect(()=>{
    if(!qaEnabled(location.origin,location.search))return
    const c=new AbortController()
    void request<Status>('',undefined,c.signal).then(value=>{if(!c.signal.aborted)setStatus(value)}).catch(()=>{
      if(!c.signal.aborted && isStagingOrigin(location.origin))setLoadFailed(true)
    })
    return ()=>{c.abort();controller.current?.abort()}
  },[])
  useEffect(()=>{onMode(!status?(loadFailed?'setup':'public'):status.current?'session':'setup')},[status,loadFailed,onMode])
  if(!status)return loadFailed?<div role="alert" className={styles.notice}>
    تعذّر تحميل المجلس المحمي. تحقق من اتصالك أو سجّل الدخول مجددًا إذا انتهت الجلسة.
    <button className="secondary-button" onClick={()=>location.reload()}>إعادة المحاولة</button>
    <button className="secondary-button" onClick={()=>location.assign('/__jalees/login')}>صفحة الدخول</button>
  </div>:null
  const staging=isStagingOrigin(location.origin)
  const live=!!status.liveBudget
  const current=status.current
  const sample=current?(status.fixtureMode?syntheticGuidedExample(current.mentor,current.stage):staging&&!status.openEducation&&current.level==='foundation'?syntheticMockGuidedExample(current.mentor,current.stage):null):null
  const readingReference=current?mentorReference(current.mentor):undefined
  async function run(path:string,body:object){
    if(!status||controller.current)return
    const c=new AbortController();controller.current=c
    setBusy(true);setError('')
    if(path==='/turn')setRetry(body)
    try{
      if(path==='/reset'){
        const reset=await request<Pick<Status,'epoch'|'current'>>(path,body,c.signal)
        setStatus({...status,...reset})
      }
      else {
        const current=await request<View>(path,body,c.signal)
        if(status.openEducation){
          const fresh=await request<Status>('',undefined,c.signal)
          setStatus({...fresh,current})
        }else setStatus({...status,current})
      }
      setRetry(null);setText('');setQuote('')
    }catch{setError(live?'توقفت التجربة أو تعذّر تأكيد الطلب. لا تكرر المحاولة؛ راجع المشرف.':path==='/start'?'تعذّر تأكيد إنشاء المجلس. حدّث الحالة قبل البدء مجددًا.':'تعذّر تأكيد الطلب. أعد المحاولة أو حدّث حالة المجلس.')
      if(path==='/start'&&!c.signal.aborted){try{const fresh=await request<Status>('',undefined,c.signal);if(!c.signal.aborted)setStatus(fresh)}catch{/* user can reload */}}
    }
    finally{setBusy(false);controller.current=null}
  }
  function turn(action:Action){
    if(current && status)void run('/turn',{epoch:status.epoch,session:current.session,revision:current.revision,id:crypto.randomUUID(),action,text:action==='respond'?text:'',evidence:action==='respond'?quote:''})
  }
  const name=mentors.find(m=>m.id===(current?.mentor??mentor))?.name
  const last=current?.transcript.at(-1)
  const expression=mascotFor(error?'provider_error':busy?'sending':last?.event??'ready')
  const field='block w-full rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3 text-[var(--ink)]'
  return <section aria-label="مجلس تدريبي اصطناعي" className="mx-auto my-8 max-w-5xl leading-8">
    <p className={styles.notice}>{live?(staging?'تقييم حي محمي عبر الإنترنت · Groq':'تقييم حي محمي عبر Groq'):staging?'محاكاة تعليمية محمية عبر الإنترنت':'محاكاة تعليمية محلية'} للبالغين · النصوص والتمارين اصطناعية. استخدم أمثلة تدريبية فقط.</p>
    {status.openEducation&&status.liveBudget&&<p role="status" className={styles.notice}>الاستدعاءات المتبقية: {status.liveBudget.remaining}{status.liveBudget.stopped?(status.liveBudget.remaining===0?' · انتهت ميزانية التجربة.':' · توقفت الاستدعاءات الحية بعد فشل أو انتهاء التفويض.'):''}</p>}
    {status.openEducation&&<p className={styles.notice}>اكتب قراءتك الخاصة للنص التدريبي. التقييم من Groq تجريبي وليس حكمًا علميًا على الطالب؛ لا تدخل بيانات شخصية.</p>}
    {status.fixtureMode && <p className={styles.notice}>{live?'اختبار حي بأسئلة ثابتة، والتقييم تجريبي لا يمثل حكمًا علميًا على الطالب. استخدم المثال المحدد فقط.':'بروفة اصطناعية محددة · استخدم المثال التدريبي في كل مرحلة. التقييم محاكى ولا يمثل حكمًا علميًا على الطالب.'}</p>}
    {live?<LivePreviewExit/>:staging&&<form action="/__jalees/logout" method="post"><button className="secondary-button" type="submit">إنهاء الاختبار وتسجيل الخروج</button></form>}
    {status.openUncertain && <div role="alert" className={styles.notice}>تعذّر تأكيد إنشاء سجل المجلس. لن نكرر الإنشاء تلقائيًا. راجع التقدم المحفوظ في المساعد وابدأ محادثة جديدة.<Link href="/assistant/" className="secondary-button">العودة إلى المساعد</Link></div>}
    {!current?<div className={styles.sidebar}>
      <h2 className="text-xl font-semibold">{name?'إعداد مجلس '+name:'اختر جليسك لبدء التمرين'}</h2>
      {mentor && <><p className="my-3">{status.objectives[mentor]}</p>
        {!status.fixtureMode && <label>مستوى التمرين<select className={field} value={level} onChange={e=>setLevel(e.target.value==='advanced'?'advanced':'foundation')}>
          <option value="foundation">تأسيسي · اقتراح قراءة</option><option value="advanced">متقدم · تعليل قراءة بديلة</option></select></label>}
        <button className="primary-button mt-4" disabled={busy||status.openUncertain||status.liveBudget?.stopped} onClick={()=>run('/start',{epoch:status.epoch,mentor,level:status.fixtureMode?'foundation':level})}>ابدأ التمرين المحدد</button></>}
    </div>:<>
      <div className={styles.intro}><div className="flex min-w-0 items-center gap-3">{jurjaniPortrait && current.mentor==='al-jurjani' && <span className="mentor-orange flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl"><MentorPortrait /></span>}<div className="min-w-0"><h1>مجلس {name}</h1><p>{current.objective}</p></div></div>
        <Link href={staging?"/assistant/":"/assistant/?local=1"} className="secondary-button">العودة إلى المساعد</Link></div>
      <div className={styles.workspace}><aside className={styles.sidebar}>
        <h2 className="font-semibold">مسار المجلس</h2>
        <ol className="my-3 grid gap-1">{Object.entries(labels).map(([id,label])=><li key={id} aria-current={current.stage===id?'step':undefined}
          className={current.stage===id?'font-semibold text-[var(--accent-text)]':'text-[var(--muted)]'}>{label}{id==='scaffold'?' (عند الحاجة)':''}</li>)}</ol>
        <p>{current.level==='advanced'?'المستوى المتقدم':'المستوى التأسيسي'}</p>{readingReference && <div className="mt-4 border-t border-[var(--line)] pt-3 text-sm leading-7"><p>قراءة إضافية مستقلة عن النص الاصطناعي</p><Link href={"/library/#"+readingReference.id} className="text-[var(--accent-text)] underline">{readingReference.title}</Link></div>}
      </aside><div className={styles.chat}>
        <header className={styles.chatHeader}><div className={styles.chatIdentity}><Mascot expression={expression} className={styles.avatar}/>
          <h2>{current.complete?'تمت الجلسة':labels[current.stage]}</h2></div><span role="status">{busy?'جارٍ معالجة المشاركة…':''}</span></header>
        <div className="grid min-w-0 gap-4 p-5 [overflow-wrap:anywhere]">
        {current.passage && <div><h3 className="text-sm text-[var(--muted)]">النص موضع القراءة</h3><blockquote className="rounded-xl border-s-2 border-[var(--primary)] bg-[var(--paper)] p-4 text-lg">{current.passage}</blockquote></div>}
        {current.transcript.length>0 && <details><summary className="cursor-pointer font-semibold">سجل الحوار ({current.transcript.length})</summary>
          <ol className="max-h-72 overflow-y-auto">{current.transcript.map((line,i)=><li key={i} className="border-b border-[var(--line)] py-3">
            <p><b>الجليس · </b>{line.question}</p><p><b>مشاركتي · </b>{line.response}</p>{line.evidence && <p>شاهدك: {line.evidence}</p>}
            {line.feedback && <p>{line.feedback}</p>}</li>)}</ol></details>}
        <p aria-live="polite" className="font-semibold">{current.message} {current.prompt}</p>
        {current.summary?<div><h3 className="text-xl font-semibold">ملخص المجلس</h3>
          <p>المراحل المنجزة: {current.summary.completed.map(s=>labels[s]).join('، ')}</p>
          <p>الشواهد: {current.summary.evidence.join(' · ')}</p><p>تلميحات مستخدمة: {current.summary.hintsUsed}</p>
          {Object.entries(current.summary.observations).map(([stage,value])=><p key={stage}><b>{labels[stage as View['stage']]} · </b>{value}</p>)}
          <p>{current.summary.practice}</p></div>:current.stage==='rapport'?
          <button disabled={busy||!!retry} className="primary-button" onClick={()=>turn('ready')}>أنا مستعد</button>:<fieldset disabled={busy||!!retry||status.liveBudget?.stopped} className="grid gap-3">
          {sample && <button className="secondary-button justify-self-start" type="button" onClick={()=>{setText(sample.text);setQuote(sample.evidence)}}>استخدام المثال الاصطناعي</button>}
          <label>مشاركتي<textarea className={field} rows={3} maxLength={1000} readOnly={status.fixtureMode} value={text} onChange={e=>setText(e.target.value)}/></label>
          {current.passage && current.stage!=='reflection' && <label>شاهد من النص<input className={field} maxLength={500} readOnly={status.fixtureMode} value={quote} onChange={e=>setQuote(e.target.value)}/></label>}
          <div className="flex flex-wrap gap-2"><button className="primary-button" disabled={!text.trim()&&!quote.trim()} onClick={()=>turn('respond')}>أرسل المشاركة</button>
          <button disabled={current.hintLevel>=2} className="secondary-button" onClick={()=>turn('hint')}>تلميح</button></div></fieldset>}
        <button disabled={busy} className="secondary-button justify-self-start" onClick={()=>run('/reset',{epoch:status.epoch,session:current.session,revision:current.revision})}>إعادة ضبط المجلس</button>
        </div></div></div>
    </>}
    {busy && <button className="secondary-button" onClick={()=>controller.current?.abort()}>إلغاء الانتظار</button>}
    {error && <div role="alert">{error} {retry && !live && <button onClick={()=>retry && run('/turn',retry)}>إعادة المحاولة</button>} <button onClick={()=>location.reload()}>تحديث الحالة</button></div>}
  </section>
}
