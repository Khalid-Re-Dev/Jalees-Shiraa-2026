'use client'
import { useState } from 'react'
import { bayanReading } from '@/lib/jalees/reference-library'

export function ReferenceReading(){
  const [choice,setChoice]=useState<number|null>(null)
  const [submitted,setSubmitted]=useState(false)
  return <section aria-labelledby="reading-title" className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-8">
    <p className="text-xs font-medium text-[var(--accent-text)]">قراءة تطبيقية · نشاط ذاتي</p>
    <h2 id="reading-title" className="mt-2 text-2xl font-semibold">كيف يكشف البيان المعنى؟</h2>
    <p className="mt-3 text-sm leading-7 text-[var(--muted)]">مقتطف قصير من المرجع الأصلي، يتبعه سؤال تدريبي من إعداد جليس. ليس تقييمًا آليًا للطالب.</p>
    <blockquote className="my-5 rounded-xl border-s-2 border-[var(--primary)] bg-[var(--paper)] p-4 text-lg leading-9">{bayanReading.quote} …</blockquote>
    <a href={bayanReading.url} target="_blank" rel="noopener noreferrer" className="text-sm text-[var(--accent-text)] underline underline-offset-4">{bayanReading.source} (يفتح في تبويب جديد)</a>
    <fieldset className="mt-6 grid gap-3" disabled={submitted}>
      <legend className="mb-3 font-semibold">{bayanReading.question}</legend>
      {bayanReading.options.map((option,i)=><label key={option} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-3"><input type="radio" name="bayan-reading" value={i} checked={choice===i} onChange={()=>setChoice(i)} className="mt-1.5 accent-[var(--primary)]"/><span>{option}</span></label>)}
    </fieldset>
    {!submitted?<button type="button" className="primary-button mt-4" disabled={choice===null} onClick={()=>setSubmitted(true)}>تحقق من قراءتك</button>:
      <div className="mt-4 grid gap-3"><p role="status" className="leading-8">{choice===bayanReading.correct?'قراءة موفقة. '+bayanReading.feedback:'راجع عبارة «كشفَ لك قناع المعنى»، ثم حاول مرة أخرى.'}</p><button type="button" className="secondary-button justify-self-start" onClick={()=>{setChoice(null);setSubmitted(false)}}>أعد النشاط</button></div>}
  </section>
}
