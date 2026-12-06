'use client'
import { useState } from 'react'
import { localOrigin, localRequest, isStagingOrigin } from '@/lib/jalees/local-assistant'

/** The loopback API requires an explicit same-origin POST, not a navigation form. */
export function LivePreviewExit(){
  const [state,setState]=useState<'ready'|'closing'|'failed'>('ready')
  async function close(){
    const origin=window.location.origin
    if(state!=='ready'||(origin!==localOrigin&&!isStagingOrigin(origin)))return
    setState('closing')
    try{
      const result=await localRequest('logout',{})
      if(!result||typeof result!=='object'||!('closed' in result)||result.closed!==true)throw Error('Logout unconfirmed')
      window.location.replace(new URL(origin===localOrigin?'/':'/__jalees/login',origin).href)
    }catch{setState('failed')}
  }
  return <div>
    <button type="button" className="secondary-button" disabled={state!=='ready'} onClick={()=>void close()}>إنهاء الاختبار وتسجيل الخروج</button>
    {state==='closing'&&<p role="status">جارٍ إنهاء الاختبار…</p>}
    {state==='failed'&&<p role="alert">تعذّر تأكيد إنهاء الاختبار. راجع المشرف ولا تعد تشغيل التجربة دون اعتماد جديد.</p>}
  </div>
}
