'use client'

import Link from 'next/link'
import { useEffect, useReducer, useRef, useState } from 'react'
import { Mascot } from './mascot'
import { Icon } from './icons'
import { mascotFor } from '@/lib/jalees/mascot-state'
import { previewFailurePrompt, previewLimit, previewMaxTurns, previewPrompts, previewReducer, previewResponse } from '@/lib/jalees/assistant-preview'
import styles from './assistant-preview.module.css'

export function AssistantPreview() {
  const [turns, dispatch] = useReducer(previewReducer, [])
  const [draft, setDraft] = useState('')
  const sequence = useRef(0)
  const scrollArea = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const last = turns.at(-1)
  const pending = last?.status === 'pending' ? last : undefined
  const full = turns.length >= previewMaxTurns
  const expression = mascotFor(pending ? 'sending' : last?.status === 'failed' ? 'provider_error' :
    last?.status === 'accepted' && last.reply?.kind === 'explanation' ? 'accepted' : 'ready')
  const status = pending ? 'يُحضّر الرد التجريبي…' : last?.status === 'failed' ? 'تعذّر الطلب التجريبي.' :
    last?.status === 'cancelled' ? 'أُلغي الطلب.' : 'جاهز للتجربة.'

  useEffect(() => {
    if (!pending) return
    const timer = window.setTimeout(() => {
      dispatch({ type: 'complete', id: pending.id, attempt: pending.attempt,
        reply: previewResponse(pending.prompt, pending.attempt) })
    }, 650)
    return () => window.clearTimeout(timer)
  }, [pending])
  useEffect(() => {
    const area = scrollArea.current
    if (area) area.scrollTop = area.scrollHeight
  }, [turns])

  function send(text: string) {
    const prompt = text.trim()
    if (!prompt || pending || full || prompt.length > previewLimit) return
    dispatch({ type: 'send', id: String(++sequence.current), prompt })
    setDraft('')
    composer.current?.focus()
  }

  return (
    <main id="main-content" className={styles.page}>
      <div className={styles.intro}>
        <div>
          <span className="eyebrow">جليس · مساحة الاكتشاف</span>
          <h1>مساعد جليس</h1>
          <p>رفيقك في اللغة العربية والأدب.</p>
        </div>
        <Link href="/majlis" prefetch={false} className="secondary-button">
          <Icon name="book" /> اختر جليسك
        </Link>
      </div>
      <p className={styles.notice}><Icon name="shield" /> معاينة محلية ببيانات اصطناعية وردود معدّة للاختبار. لا يوجد اتصال حي بالنموذج، ولا تُحفظ رسائلك أو تُرسل إلى خادم.</p>
      <div className={styles.workspace}>
        <aside className={styles.sidebar} aria-label="خيارات المعاينة">
          <div className={styles.identity}>
            <Mascot expression={expression} className={styles.heroMascot} />
            <h2>من سؤال صغير<br />إلى معنى أعمق.</h2>
            <p>جرّب الشواهد، وتأمل المعنى، واكتشف كيف تتغير تعابير رفيقك.</p>
          </div>
          <div className={styles.suggestions}>
            <h3>بدايات للتجربة</h3>
            {previewPrompts.map(prompt => (
              <button key={prompt} type="button" disabled={!!pending || full} onClick={() => send(prompt)}>
                <Icon name="sparkle" /><span>{prompt}</span><Icon name="arrow" />
              </button>
            ))}
            <button type="button" disabled={!!pending || full} onClick={() => send(previewFailurePrompt)}>
              <Icon name="shield" /><span>اختبار تعذّر الخدمة</span><Icon name="arrow" />
            </button>
          </div>
          <p className={styles.small}>هذه المساحة للمراجعة البصرية فقط. المعرفة العلمية والسياسات الجديدة ما زالت قيد الاعتماد.</p>
        </aside>
        <section className={styles.chat} aria-label="المحادثة التجريبية">
          <header className={styles.chatHeader}>
            <div className={styles.chatIdentity}>
              <Mascot expression={expression} className={styles.avatar} />
              <div><h2>رفيقك الأدبي</h2><p role="status">{status}</p></div>
            </div>
            <button className="secondary-button" type="button" disabled={!turns.length}
              onClick={() => { dispatch({ type: 'reset' }); setDraft(''); composer.current?.focus() }}>
              <Icon name="trash" className="size-4" /> <span>محادثة جديدة</span>
            </button>
          </header>
          <div ref={scrollArea} className={styles.transcript} role="log" aria-label="رسائل المحادثة" aria-live="polite" aria-relevant="additions text">
            {!turns.length && (
              <div className={styles.welcome}>
                <span className={styles.welcomeIcon}><Icon name="sparkle" className="size-8" /></span>
                <h2>أهلًا بك في جليس</h2>
                <p>اختر سؤالًا تجريبيًا أو اكتب رسالة لتستكشف تجربة المحادثة.</p>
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
                    <span className={styles.messageLabel}>مساعد جليس · تجريبي</span>
                    {turn.status === 'pending' && <p className={styles.pending}>جارٍ تحضير الرد<span aria-hidden="true">…</span></p>}
                    {turn.status === 'accepted' && turn.reply && <>
                      <p>{turn.reply.text}</p>
                      {turn.reply.source && <details className={styles.source}>
                        <summary><Icon name="book" className="size-4" /> الشاهد التجريبي</summary>
                        <blockquote>{turn.reply.source.quote}</blockquote>
                        <p className={styles.small}>{turn.reply.source.label}</p>
                      </details>}
                    </>}
                    {(turn.status === 'failed' || turn.status === 'cancelled') && <>
                      <p>{turn.status === 'failed' ? 'تعذّر إكمال الطلب في هذه المحاكاة. يمكنك إعادة المحاولة.' : 'أوقفت الطلب قبل اكتماله.'}</p>
                      {turn.id === last?.id && <button type="button" className="secondary-button" onClick={() => dispatch({ type: 'retry' })}>إعادة المحاولة</button>}
                    </>}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <form className={styles.composer} onSubmit={event => { event.preventDefault(); send(draft) }}>
            <label htmlFor="assistant-message">سؤالك الأدبي</label>
            <textarea id="assistant-message" ref={composer} value={draft} rows={3} maxLength={previewLimit}
              onChange={event => setDraft(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault(); event.currentTarget.form?.requestSubmit()
                }
              }}
              placeholder="اكتب سؤالك هنا…" aria-describedby="assistant-composer-note" />
            <div className={styles.composerActions}>
              <span className={styles.small}>{draft.length} / {previewLimit}</span>
              {pending ? <button type="button" className="secondary-button" onClick={() => dispatch({ type: 'cancel' })}><Icon name="close" className="size-4" /> إيقاف</button>
                : <button type="submit" className="primary-button" disabled={!draft.trim() || full}>إرسال <Icon name="arrow" className="size-4" /></button>}
            </div>
            <p id="assistant-composer-note" className={styles.small}>{full ? 'ابدأ محادثة جديدة لمتابعة التجربة.' : 'معاينة غير متصلة بالذكاء الاصطناعي · لا تدخل بيانات شخصية.'}</p>
          </form>
        </section>
      </div>
    </main>
  )
}
