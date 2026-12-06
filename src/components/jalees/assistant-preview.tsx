'use client'

import Link from 'next/link'
import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { productHelpPrompts } from '@/lib/jalees/product-help'
import { Mascot } from './mascot'
import { LivePreviewExit } from './live-preview-exit'
import { ProgressArchive } from './progress-archive'
import { Icon } from './icons'
import { mascotFor } from '@/lib/jalees/mascot-state'
import { previewFailurePrompt, previewLimit, previewMaxTurns, previewPrompts, previewReducer, previewResponse } from '@/lib/jalees/assistant-preview'
import { allowedLocalPrompt, allowedDeliveryPrompt, deliveryPrompts, decodeLocalReply, decodeSession, localFollowup, qaEnabled, localPrompts, localRequest } from '@/lib/jalees/local-assistant'
import type { LocalSession } from '@/lib/jalees/local-assistant'
import styles from './assistant-preview.module.css'

const subscribe = () => () => {}
const localSnapshot = () => qaEnabled(window.location.origin,window.location.search)
const serverSnapshot = () => false

export function AssistantPreview() {
  const [turns, dispatch] = useReducer(previewReducer, [])
  const [draft, setDraft] = useState('')
  const local = useSyncExternalStore(subscribe,localSnapshot,serverSnapshot)
  const [localSession,setLocalSession] = useState<LocalSession|null>(null)
  const [localError,setLocalError] = useState(false)
  const [resetting,setResetting] = useState(false)
  const [currentBudget,setCurrentBudget]=useState<LocalSession['liveBudget']>()
  const revision = turns.filter(t=>t.status==='accepted').length
  useEffect(()=>{
    if(!local) return
    const controller=new AbortController()
    void localRequest('status',undefined,controller.signal).then(decodeSession).then(value=>{
      if(!controller.signal.aborted) setLocalSession(value)
    }).catch(()=>{if(!controller.signal.aborted)setLocalError(true)})
    return ()=>controller.abort()
  },[local])
  const sequence = useRef(0)
  const scrollArea = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const last = turns.at(-1)
  const pending = last?.status === 'pending' ? last : undefined
  const full = turns.length >= previewMaxTurns
  const needsReset = local && !!localSession && localSession.revision!==0
  const unresolved = local && (last?.status==='failed' || last?.status==='cancelled')
  const blocked = local && ((currentBudget??localSession?.liveBudget)?.stopped || !localSession || localError || resetting || needsReset || unresolved || localSession.openUncertain)
  const staging=localSession?.mode==='staging-mock'
  const dynamicMock=localSession?.mode==='dynamic-mock'||staging
  const delivery=localSession?.mode==='delivery-mock'
  const openEducation=localSession?.mode==='staging-education'
  const hostedLive=localSession?.mode==='staging-groq'||openEducation
  const live=localSession?.mode==='protected-groq'||hostedLive
  const promptAllowed=delivery||live?allowedDeliveryPrompt:allowedLocalPrompt
  const restricted=local && !dynamicMock && !openEducation
  const localLabel=openEducation?'جليس · حوار أدبي حي تجريبي':hostedLive?'اختبار حي محمي عبر الإنترنت · Groq':live?'اختبار حي محمي · Groq':delivery?'عرض محلي محمي · محاكاة متكاملة':staging?'محاكاة محمية عبر الإنترنت':dynamicMock?'محاكاة محلية ديناميكية':localSession?.mode==='groq'?'اختبار حي · Groq':'اختبار محلي · مزود محاكى'
  const expression = mascotFor(pending ? 'sending' : last?.status === 'failed' ? 'provider_error' :
    last?.status === 'accepted' && (last.reply?.kind === 'explanation'||last.reply?.kind === 'model_explanation') ? 'accepted' :
    last?.reply?.kind==='clarification'?'clarification':'ready')
  const status = pending ? (local?'يسترجع المعرفة ويتحقق من الإجابة…':'يُحضّر الرد التجريبي…') : last?.status === 'failed' ? 'تعذّر إكمال الطلب.' :
    last?.status === 'cancelled' ? 'أُلغي الطلب.' : 'جاهز للتجربة.'

  useEffect(() => {
    if (!pending) return
    if(local){
      if(!localSession || localSession.revision!==0) return
      const controller=new AbortController()
      void localRequest('message',{epoch:localSession.epoch,id:pending.id,revision,text:pending.prompt},controller.signal)
        .then(value=>decodeLocalReply(value,revision))
        .then(async reply=>{
          if(localSession.mode==='staging-education'){
            const fresh=decodeSession(await localRequest('status',undefined,controller.signal))
            if(!controller.signal.aborted)setCurrentBudget(fresh.liveBudget)
          }
          if(!controller.signal.aborted)dispatch({type:'complete',id:pending.id,attempt:pending.attempt,reply})
        })
        .catch(async()=>{
          if(localSession.mode==='staging-education'&&!controller.signal.aborted){
            try{const fresh=decodeSession(await localRequest('status',undefined,controller.signal));if(!controller.signal.aborted)setCurrentBudget(fresh.liveBudget)}catch{/* original failure remains visible */}
          }
          if(!controller.signal.aborted)dispatch({type:'complete',id:pending.id,attempt:pending.attempt,reply:null})
        })
      return ()=>controller.abort()
    }
    const timer = window.setTimeout(() => {
      dispatch({ type: 'complete', id: pending.id, attempt: pending.attempt,
        reply: previewResponse(pending.prompt, pending.attempt) })
    }, 650)
    return () => window.clearTimeout(timer)
  }, [pending,local,localSession,revision])
  useEffect(() => {
    const area = scrollArea.current
    if (area) area.scrollTop = area.scrollHeight
  }, [turns])

  function send(text: string) {
    const prompt = text.trim()
    if (!prompt || pending || full || blocked || prompt.length > previewLimit || (restricted && !promptAllowed(prompt))) return
    dispatch({ type: 'send', id: local ? crypto.randomUUID() : String(++sequence.current), prompt })
    setDraft('')
    composer.current?.focus()
  }

  async function resetConversation(){
    if(!local){dispatch({type:'reset'});setDraft('');composer.current?.focus();return}
    if(!localSession || resetting || pending)return
    setResetting(true)
    try{
      const value=decodeSession(await localRequest('reset',{epoch:localSession.epoch}))
      setLocalSession(value);setCurrentBudget(value.liveBudget);setLocalError(false);dispatch({type:'reset'});setDraft('')
      composer.current?.focus()
    }catch{setLocalError(true)}
    finally{setResetting(false)}
  }

  return (
    <main id="main-content" className={styles.page}>
      <div className={styles.intro}>
        <div>
          <span className="eyebrow">جليس · مساحة الاكتشاف</span>
          <h1>مساعد جليس</h1>
          <p>رفيقك في اللغة العربية والأدب.</p>
        </div>
        <Link href={(dynamicMock&&!staging)||delivery||(live&&!hostedLive)?"/majlis/?local=1":"/majlis/"} prefetch={false} className="secondary-button">
          <Icon name="book" /> اختر جليسك
        </Link>
        <Link href="/library/" prefetch={false} className="secondary-button">مكتبة النصوص والمراجع</Link>
      </div>
      <p className={styles.notice}><Icon name="shield" /> {local ? (localSession ? localLabel+(openEducation?' — اكتب سؤالًا حرًا في اللغة والأدب. تُرسل الأمثلة غير الشخصية إلى Groq.':dynamicMock?' — المعرفة التجريبية محدودة بأمثلة معينة؛ ليست خدمة إعراب أو محادثة عامة.':' — تجربة بأسئلة اصطناعية محددة فقط.')+' للبالغين فقط. لا تدخل بيانات شخصية أو بيانات طلاب.' : 'جارٍ التحقق من جلسة الاختبار…') : 'معاينة محلية ببيانات اصطناعية وردود معدّة للاختبار. لا يوجد اتصال حي بالنموذج، ولا تُحفظ رسائلك أو تُرسل إلى خادم.'}</p>
      {openEducation&&(currentBudget??localSession?.liveBudget)&&<p role="status" className={styles.notice}>الاستدعاءات المتبقية: {(currentBudget??localSession?.liveBudget)?.remaining}{(currentBudget??localSession?.liveBudget)?.stopped?' · توقفت الاستدعاءات الحية؛ لا يعني ذلك نفاد الرصيد.':''}</p>}
      {openEducation && <p className={styles.notice}>الشرح العام مولّد وقد يخطئ؛ المراجع في المكتبة للقراءة والتحقق وليست إسنادًا تلقائيًا. لا تستخدم بيانات طلاب أو معلومات شخصية.</p>}
      {live && !openEducation && <p className={styles.notice}>تجربة حقيقية محدودة بأسئلة ثابتة ونصوص اصطناعية، دون حسابات أو حفظ دائم. قد تنتهي الميزانية قبل اكتمال المسارين. لا تُعد التشغيل أو المحاولة دون اعتماد جديد.</p>}
      {delivery && <p className={styles.notice}>هذه بروفة دون اتصال بخدمة Groq، بسقف 10 استدعاءات محاكية لكل تشغيل. أعد تشغيل البروفة من الطرفية قبل استعراض رحلة المجلس كاملة.</p>}
      {local && localError && <p role="alert" className={styles.notice}>تعذّر الوصول إلى جلسة الاختبار. أعد تحميل الصفحة، وسجّل الدخول مجددًا إذا انتهت صلاحية جلسة الاختبار عبر الإنترنت.</p>}
      {live?<LivePreviewExit/>:staging&&<form action="/__jalees/logout" method="post"><button className="secondary-button" type="submit">إنهاء الاختبار وتسجيل الخروج</button></form>}
      {staging && localSession?.progressAvailable && <ProgressArchive key={localSession.epoch}/>}
      {localSession?.openUncertain && <p role="alert" className={styles.notice}>تعذّر تأكيد إنشاء سجل التقدم. لن نكرر الإنشاء تلقائيًا. راجع التقدم المحفوظ ثم ابدأ محادثة جديدة أو سجّل الدخول مجددًا.</p>}
      {needsReset && <p className={styles.notice}>توجد جلسة سابقة على الخادم. ابدأ محادثة جديدة قبل إرسال الأسئلة.</p>}
      <div className={styles.workspace}>
        <aside className={styles.sidebar} aria-label="خيارات المعاينة">
          <div className={styles.identity}>
            <Mascot expression={expression} className={styles.heroMascot} />
            <h2>من سؤال صغير<br />إلى معنى أعمق.</h2>
            <p>جرّب الشواهد، وتأمل المعنى، واكتشف كيف تتغير تعابير رفيقك.</p>
          </div>
          <div className={styles.suggestions}>
            <h3>بدايات للتجربة</h3>
            {(openEducation?['ما هي البلاغة؟','أعرب جملة أحمد يلعب في الحديقة','ما الفرق بين الفصاحة والبلاغة؟','وضح أكثر',...productHelpPrompts]:delivery||live?deliveryPrompts:staging?[...productHelpPrompts,...localPrompts,localFollowup]:local?[...localPrompts,localFollowup]:[...productHelpPrompts,...previewPrompts]).map(prompt => (
              <button key={prompt} type="button" disabled={!!pending || full || blocked} onClick={() => send(prompt)}>
                <Icon name="sparkle" /><span>{prompt}</span><Icon name="arrow" />
              </button>
            ))}
            {!local && <button type="button" disabled={!!pending || full} onClick={() => send(previewFailurePrompt)}>
              <Icon name="shield" /><span>اختبار تعذّر الخدمة</span><Icon name="arrow" />
            </button>}
          </div>
          <p className={styles.small}>{dynamicMock?'اختر مثالًا أو اسأل عن المنصة. لا تدعم المحاكاة كل الأسئلة اللغوية الجديدة.':local?'المعرفة اصطناعية وليست موسوعة علمية معتمدة. اختر سؤالاً من القائمة.':'هذه المساحة للمراجعة البصرية فقط. المعرفة العلمية والسياسات الجديدة ما زالت قيد الاعتماد.'}</p>
        </aside>
        <section className={styles.chat} aria-label="المحادثة التجريبية">
          <header className={styles.chatHeader}>
            <div className={styles.chatIdentity}>
              <Mascot expression={expression} className={styles.avatar} />
              <div><h2>رفيقك الأدبي</h2><p role="status">{status}</p></div>
            </div>
            <button className="secondary-button" type="button" disabled={local?(!localSession || resetting || !!pending):!turns.length}
              onClick={()=>{void resetConversation()}}>
              <Icon name="trash" className="size-4" /> <span>محادثة جديدة</span>
            </button>
          </header>
          <div ref={scrollArea} className={styles.transcript} role="log" aria-label="رسائل المحادثة" aria-live="polite" aria-relevant="additions text">
            {!turns.length && (
              <div className={styles.welcome}>
                <span className={styles.welcomeIcon}><Icon name="sparkle" className="size-8" /></span>
                <h2>أهلًا بك في جليس</h2>
                <p>{openEducation?'اسأل بصياغتك عن اللغة العربية والأدب.':live?'اختر سؤالًا اصطناعيًا من القائمة لتجربة المحادثة.':'اختر سؤالًا تجريبيًا أو اكتب رسالة لتستكشف تجربة المحادثة.'}</p>
              </div>
            )}
            {turns.map(turn => (
              <div key={turn.id} className={styles.turn}>
                <div className={styles.userMessage}>
                  <span className={styles.messageLabel}>أنت</span>
                  <p dir="auto">{turn.prompt}</p>
                </div>
                <div className={styles.botMessage}>
                  <Icon name="chat" className={styles.messageIcon} />
                  <div className={styles.bubble}>
                    <span className={styles.messageLabel}>مساعد جليس · {local?localLabel:'تجريبي'}</span>
                    {turn.status === 'pending' && <p className={styles.pending}>جارٍ تحضير الرد<span aria-hidden="true">…</span></p>}
                    {turn.status === 'accepted' && turn.reply && <>
                      <p>{turn.reply.text}</p>
                      {turn.reply.kind==='model_explanation'&&<p className={styles.small}>شرح مولّد من النموذج · غير موثق بمصدر معتمد</p>}
                      {turn.reply.source && <details className={styles.source}>
                        <summary><Icon name="book" className="size-4" /> الشاهد التجريبي</summary>
                        <blockquote>{turn.reply.source.quote}</blockquote>
                        <p className={styles.small}>{turn.reply.source.label}</p>
                      </details>}
                    </>}
                    {(turn.status === 'failed' || turn.status === 'cancelled') && <>
                      <p>{turn.status === 'failed' ? (live?'تعذّر إكمال الطلب. أوقف التجربة وراجع المشرف.':'تعذّر إكمال الطلب. يمكنك إعادة المحاولة.') : (live?'أوقفت انتظار الرد. لا تكرر المحاولة دون اعتماد جديد.':local?'أوقفت انتظار الرد. يمكنك إعادة المحاولة أو بدء محادثة جديدة.':'أوقفت الطلب قبل اكتماله.')}</p>
                      {!live && turn.id === last?.id && <button type="button" className="secondary-button" disabled={local && (resetting || localError || !localSession || needsReset || localSession.openUncertain)} onClick={() => dispatch({ type: 'retry' })}>إعادة المحاولة</button>}
                    </>}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <form className={styles.composer} onSubmit={event => { event.preventDefault(); send(draft) }}>
            <label htmlFor="assistant-message">سؤالك الأدبي</label>
            <textarea id="assistant-message" ref={composer} value={draft} readOnly={live&&!openEducation} rows={3} maxLength={previewLimit}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault(); event.currentTarget.form?.requestSubmit()
                }
              }}
              placeholder={restricted?'اختر سؤالًا اصطناعيًا من القائمة…':'اكتب سؤالك هنا…'} aria-describedby="assistant-composer-note" />
            <div className={styles.composerActions}>
              <span className={styles.small}>{draft.length} / {previewLimit}</span>
              {pending ? <button type="button" className="secondary-button" onClick={() => dispatch({ type: 'cancel' })}><Icon name="close" className="size-4" /> إيقاف</button>
                : <button type="submit" className="primary-button" disabled={!draft.trim() || full || blocked || (restricted&&!promptAllowed(draft.trim()))}>إرسال <Icon name="arrow" className="size-4" /></button>}
            </div>
            <p id="assistant-composer-note" className={styles.small}>{full ? 'ابدأ محادثة جديدة لمتابعة التجربة.' : local ? (unresolved?(live?'توقف عن المحاولة وراجع المشرف.':'أعد المحاولة أو ابدأ محادثة جديدة قبل إرسال سؤال آخر.'):openEducation?'اكتب سؤالك بحرية ضمن اللغة والأدب، دون معلومات شخصية.':dynamicMock?'اكتب سؤالًا اصطناعيًا فقط.':'اختر أحد الأسئلة الاصطناعية المحددة. لا تدخل بيانات شخصية.') : 'معاينة غير متصلة بالذكاء الاصطناعي · لا تدخل بيانات شخصية.'}</p>
          </form>
        </section>
      </div>
    </main>
  )
}
