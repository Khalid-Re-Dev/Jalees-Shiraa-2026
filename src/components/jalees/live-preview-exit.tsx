'use client'
import { useState } from 'react'
import { localOrigin, localRequest } from '@/lib/jalees/local-assistant'

/** The loopback API requires an explicit same-origin POST, not a navigation form. */
export function LivePreviewExit(){
  const [state,setState]=useState<'ready'|'closing'|'failed'>('ready')
  async function close(){
    if(state!=='ready'||window.location.origin!==localOrigin)return
    setState('closing')
    try{
      const result=await localRequest('logout',{})
      if(!result||typeof result!=='object'||!('closed' in result)||result.closed!==true)throw Error('Logout unconfirmed')
      window.location.replace(new URL('/',localOrigin).href)
    }catch{setState('failed')}
  }
  return <div>
    <button type="button" className="secondary-button" disabled={state!=='ready'} onClick={()=>void close()}>إنهاء الاختبار وتسجيل الخروج</button>
    {state==='closing'&&<p role="status">جارٍ إنهاء الاختبار…</p>}
    {state==='failed'&&<p role="alert">تعذّر تأكيد إنهاء الاختبار. أوقف الخادم المحلي من الطرفية؛ لا تعد تشغيل التجربة دون اعتماد جديد.</p>}
  </div>
}
