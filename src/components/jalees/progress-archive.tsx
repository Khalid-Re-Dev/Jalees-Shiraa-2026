'use client'

import { useEffect, useRef, useState } from 'react'
import { isStagingOrigin } from '@/lib/jalees/local-assistant'
import styles from './assistant-preview.module.css'

const labels={rapport:'التعارف',prior:'المعرفة السابقة',observation:'الملاحظة',analysis:'التحليل',scaffold:'المساندة',inference:'الاستنتاج',feedback:'المراجعة',reflection:'التأمل'} as const
const mentors={'al-jurjani':'عبد القاهر الجرجاني','al-jahiz':'الجاحظ','ibn-tabataba':'ابن طباطبا'} as const
type Entry={id:string;epoch:string;revision:number;kind:'general'|'majlis';mentor:keyof typeof mentors|null;stage:keyof typeof labels|null;attempts:number;hints:number;complete:boolean;expiresAt:string}
type Archive={checkpoints:Entry[];attachedIds:string[]}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=160
function decode(value:unknown):Archive{
  if(!object(value)||value.resumeMode!=='progress-only'||!Array.isArray(value.checkpoints)||value.checkpoints.length>16||
    !Array.isArray(value.attachedIds)||value.attachedIds.length>2||!value.attachedIds.every(v=>typeof v==='string'&&uuid.test(v)))throw Error('Invalid archive')
  const checkpoints=value.checkpoints.map((v:unknown):Entry=>{
    if(!object(v)||typeof v.id!=='string'||!uuid.test(v.id)||typeof v.epoch!=='string'||!uuid.test(v.epoch)||
      !integer(v.revision)||!integer(v.attempts)||!integer(v.hints)||v.attempts>v.revision||v.hints>v.revision||
      typeof v.complete!=='boolean'||typeof v.expiresAt!=='string'||!Number.isFinite(Date.parse(v.expiresAt)))throw Error('Invalid checkpoint')
    const common={id:v.id,epoch:v.epoch,revision:v.revision,attempts:v.attempts,hints:v.hints,complete:v.complete,expiresAt:v.expiresAt}
    if(v.kind==='general'&&v.mentor===null&&v.stage===null)return {...common,kind:'general',mentor:null,stage:null}
    if(v.kind==='majlis'&&typeof v.mentor==='string'&&Object.hasOwn(mentors,v.mentor)&&typeof v.stage==='string'&&Object.hasOwn(labels,v.stage))
      return {...common,kind:'majlis',mentor:v.mentor as keyof typeof mentors,stage:v.stage as keyof typeof labels}
    throw Error('Invalid checkpoint kind')
  })
  return {checkpoints,attachedIds:value.attachedIds}
}
async function request(path:string,signal:AbortSignal,payload?:object):Promise<unknown>{
  if(!isStagingOrigin(location.origin))throw Error('Archive disabled')
  const r=await fetch('/__jalees/progress'+path,{method:payload?'POST':'GET',cache:'no-store',credentials:'same-origin',redirect:'error',signal,
    ...(payload?{headers:{'content-type':'application/json'},body:JSON.stringify(payload)}:{})})
  if(!r.ok)throw Error('Archive request rejected')
  return r.json()
}

/** Explicitly opened, private test progress. No localStorage or transcript. */
export function ProgressArchive(){
  const [archive,setArchive]=useState<Archive|null>(null)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [confirm,setConfirm]=useState<string|null>(null)
  const current=useRef<AbortController|null>(null)
  useEffect(()=>()=>current.current?.abort(),[])
  async function run(action:'list'|'delete'|'sweep',entry?:Entry){
    if(current.current)return
    const c=new AbortController();current.current=c
    setBusy(true);setNotice('');setConfirm(null)
    try{
      if(action==='delete'&&entry){
        const result=await request('/delete',c.signal,{id:entry.id,epoch:entry.epoch,revision:entry.revision})
        if(!object(result)||result.deleted!==true)throw Error('Unconfirmed deletion')
        if(!c.signal.aborted)setNotice('تم حذف سجل التقدم.')
      }else if(action==='sweep'){
        const result=await request('/sweep',c.signal,{})
        if(!object(result)||typeof result.deleted!=='number'||!Number.isSafeInteger(result.deleted)||result.deleted<0)throw Error('Unconfirmed cleanup')
        if(!c.signal.aborted)setNotice('تم تنظيف السجلات المنتهية لهذا الحساب: '+result.deleted)
      }
      const next=decode(await request('',c.signal))
      if(!c.signal.aborted)setArchive(next)
    }catch{
      if(!c.signal.aborted){setArchive(null);setNotice('تعذّر تأكيد العملية أو تحميل التقدم. أعد عرض التقدم للتحقق من حالته.')}
    }finally{
      if(!c.signal.aborted)setBusy(false)
      if(current.current===c)current.current=null
    }
  }
  return <section aria-label="التقدم المحفوظ" className={styles.sidebar+' mb-5 grid gap-3'}>
    <h2 className="text-lg font-semibold">التقدم المحفوظ</h2>
    <p className={styles.small}>يُحفظ تقدم الاختبار وعداداته فقط، وليس نص الحوار. تنتهي إتاحة السجل بعد 24 ساعة من إنشائه. الحذف الفعلي للسجلات المنتهية يتم عند طلب التنظيف، وليس تلقائيًا. بدء محادثة جديدة أو الخروج لا يحذف التقدم، ولا يمكن استئناف الحوار السابق من هذا السجل. حدّث العرض بعد أي مشاركة جديدة.</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="secondary-button" disabled={busy} onClick={()=>void run('list')}>{archive?'تحديث التقدم':'عرض التقدم'}</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={()=>void run('sweep')}>تنظيف السجلات المنتهية</button>
      {archive&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>{setArchive(null);setConfirm(null);setNotice('')}}>إخفاء التقدم</button>}
    </div>
    <p role="status" className={styles.small}>{busy?'جارٍ التحقق من التقدم…':notice}</p>
    {archive&&(!archive.checkpoints.length?<p>لا يوجد تقدم محفوظ متاح.</p>:<ul className="grid gap-3">
      {archive.checkpoints.map(entry=>{
        const attached=archive.attachedIds.includes(entry.id)
        return <li key={entry.id} className="rounded-xl border border-[var(--line)] p-3 grid gap-2">
          <h3 className="font-semibold">{entry.kind==='general'?'المساعد الأدبي':'مجلس '+mentors[entry.mentor!]}</h3>
          <p>الحالة: {entry.complete?'مكتمل':'غير مكتمل'}{entry.stage?' · '+labels[entry.stage]:''} · المشاركات المحفوظة: {entry.revision}</p>
          {entry.kind==='majlis'&&<p>المحاولات: {entry.attempts} · التلميحات: {entry.hints}</p>}
          <p className={styles.small}>تنتهي الإتاحة: <time dateTime={entry.expiresAt}>{new Date(entry.expiresAt).toLocaleString('ar')}</time></p>
          {attached?<p className={styles.small}>متصل بجلسة الاختبار الحالية. ابدأ محادثة جديدة أو أعد ضبط المجلس قبل الحذف.</p>:
          confirm===entry.id?<div className="flex flex-wrap gap-2"><p>حذف التقدم نهائيًا من قاعدة البيانات النشطة؟</p><button type="button" disabled={busy} className="secondary-button" onClick={()=>void run('delete',entry)}>تأكيد الحذف</button><button type="button" className="secondary-button" onClick={()=>setConfirm(null)}>إلغاء الحذف</button></div>:
          <button type="button" disabled={busy} className="secondary-button justify-self-start" onClick={()=>setConfirm(entry.id)}>حذف التقدم</button>}
        </li>
      })}
    </ul>)}
  </section>
}
