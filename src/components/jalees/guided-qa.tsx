'use client'
import { useEffect, useRef, useState } from 'react'
import { mentors } from '@/lib/jalees/catalog'
import { localOrigin } from '@/lib/jalees/local-assistant'
import { Mascot } from './mascot'
import type { guidedSession, Action } from '../../../server/ai/guided-majlis'

type View=ReturnType<ReturnType<typeof guidedSession>['snapshot']>
type Status={epoch:string;current:View|null}
const labels={rapport:'التعارف',prior:'المعرفة السابقة',observation:'الملاحظة',analysis:'التحليل',scaffold:'المساندة',inference:'الاستنتاج',feedback:'المراجعة',reflection:'التأمل'}
async function request<T>(path:string,body?:object,signal?:AbortSignal):Promise<T>{
  if(location.origin!==localOrigin)throw Error('Local only')
  const r=await fetch('/__jalees/majlis'+path,{method:body?'POST':'GET',credentials:'same-origin',redirect:'error',cache:'no-store',
    signal,...(body?{headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})})
  if(!r.ok)throw Error('Request rejected')
  return r.json()
}
export function GuidedQa({mentor}:{mentor?:string}){
  const [status,setStatus]=useState<Status|null>(null)
  const [text,setText]=useState(''),[quote,setQuote]=useState('')
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const controller=useRef<AbortController|null>(null)
  const [retry,setRetry]=useState<object|null>(null)
  useEffect(()=>{
    if(location.origin!==localOrigin || new URLSearchParams(location.search).get('local')!=='1')return
    const c=new AbortController()
    void request<Status>('',undefined,c.signal).then(setStatus).catch(()=>{})
    return ()=>{c.abort();controller.current?.abort()}
  },[])
  if(!status)return null
  const current=status.current
  async function run(path:string,body:object){
    if(!status||controller.current)return
    const c=new AbortController();controller.current=c
    setBusy(true);setError('')
    if(path==='/turn')setRetry(body)
    try{
      if(path==='/reset')setStatus(await request<Status>(path,body,c.signal))
      else setStatus({...status,current:await request<View>(path,body,c.signal)})
      setRetry(null);setText('');setQuote('')
    }catch{setError('تعذّر تأكيد الطلب. أعد المحاولة أو حدّث حالة المجلس.')}
    finally{setBusy(false);controller.current=null}
  }
  function turn(action:Action){
    if(current && status)void run('/turn',{epoch:status.epoch,session:current.session,revision:current.revision,id:crypto.randomUUID(),action,text,evidence:quote})
  }
  return <section aria-label="مجلس تدريبي محلي" className="mx-auto my-8 max-w-2xl rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 leading-8">
    <h2 className="text-xl font-semibold">مجلس تدريبي محلي · محاكاة اصطناعية</h2>
    <p>اختبار داخلي للبالغين. استخدم أمثلة اصطناعية فقط.</p>
    {!current?<button className="primary-button" disabled={!mentor||busy} onClick={()=>run('/start',{epoch:status.epoch,mentor})}>ابدأ التمرين المحدد</button>:<>
      <Mascot expression={busy?'thinking':current.complete?'happy':'curious'} className="size-16"/>
      <p>{mentors.find(m=>m.id===current.mentor)?.name} · {labels[current.stage]} · {current.objective}</p>
      {current.passage && <blockquote className="my-3 border-s-2 ps-4">{current.passage}</blockquote>}
      <p role="status">{current.message} {current.prompt}</p>
      {current.summary?<div><h3>ملخص المجلس</h3><p>المراحل المنجزة: {current.summary.completed.map(s=>labels[s]).join('، ')}</p>
        <p>الشواهد: {current.summary.evidence.join(' · ')}</p><p>تلميحات مستخدمة: {current.summary.hintsUsed}</p>
        <p>ملاحظتك: {current.summary.observations.observation}</p><p>خطوتك القادمة: {current.summary.observations.reflection}</p><p>{current.summary.practice}</p></div>:
        current.stage==='rapport'?<button disabled={busy} className="primary-button" onClick={()=>turn('ready')}>أنا مستعد</button>:<fieldset disabled={busy||!!retry} className="grid gap-3">
        <label>مشاركتي<textarea className="block w-full rounded border p-2" maxLength={1000} value={text} onChange={e=>setText(e.target.value)}/></label>
        {current.passage && current.stage!=='reflection' && <label>شاهد من النص<input className="block w-full rounded border p-2" maxLength={500} value={quote} onChange={e=>setQuote(e.target.value)}/></label>}
        <button className="primary-button" disabled={!text.trim()&&!quote.trim()} onClick={()=>turn('respond')}>أرسل المشاركة</button>
        <button className="secondary-button" onClick={()=>turn('hint')}>تلميح</button></fieldset>}
      <button disabled={busy} className="secondary-button mt-3" onClick={()=>run('/reset',{epoch:status.epoch,session:current.session,revision:current.revision})}>إعادة ضبط المجلس</button>
    </>}
    {busy && <button className="secondary-button" onClick={()=>controller.current?.abort()}>إلغاء الانتظار</button>}
    {error && <div role="alert">{error} {retry && <button onClick={()=>retry && run('/turn',retry)}>إعادة المحاولة</button>} <button onClick={()=>location.reload()}>تحديث الحالة</button></div>}
  </section>
}
