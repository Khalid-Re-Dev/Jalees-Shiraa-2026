'use client'
import { useState } from 'react'
import type { Mentor } from '@/lib/jalees/types'
import { mentors, profiles } from '@/lib/jalees/catalog'
import { PageHeading } from './shell'
import { MentorCards, SpringButton } from './motion'
import { GuidedQa } from './guided-qa'
import { Icon } from './icons'
export function CharacterSelection({jurjaniPortrait=false}:{jurjaniPortrait?:boolean}) {
  const [mentor, setMentor] = useState<Mentor>()
  const [local,setLocal]=useState<'public'|'setup'|'session'>('public')
  const [notice, setNotice] = useState(false)
  return (
    <main id="main-content" className="mx-auto min-h-[70vh] max-w-[1180px] px-5 py-10 md:px-10 md:py-14">
{local!=='session' && <>
            <PageHeading
              eyebrow="المجلس يبدأ باختيارك"
              title="مَن يرافقك إلى المعنى؟"
              description="لكل جليس طريقته في النظر إلى النص. اختر من يشبه فضولك، ولا تقلق؛ لا توجد إجابات جاهزة تنتظرك."
            />
            <MentorCards
              mentors={mentors}
              jurjaniPortrait={jurjaniPortrait}
              selected={mentor?.id}
              onSelect={(value) => { setMentor(value); setNotice(false) }}
              profiles={profiles}
            />
            </>}
            <GuidedQa mentor={mentor?.id} onMode={setLocal} jurjaniPortrait={jurjaniPortrait} />
            {local==='public' && <div className="mx-auto mt-10 max-w-2xl text-center">
              {mentor && (
                <div className="mb-6 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 text-right text-sm leading-8">
                  <b>{mentor.name}: زاوية المجلس</b>
                  <p className="text-[var(--muted)]">{mentor.approach}</p>
                  <p className="mt-2 text-[11px] text-[var(--muted)]">{mentor.source}</p>
                </div>
              )}
              <SpringButton
                disabled={!mentor}
                onClick={() => {
                  setNotice(true)
                }}
              >
                لنكمل إلى النص <Icon name="arrow" />
              </SpringButton>
              {notice && <p role="status" className="mt-4 text-sm text-[var(--muted)]">تم اختيار الجليس. إعداد النص والمجلس الكامل قيد التطوير.</p>}
              <p className="mt-5 text-[11px] leading-7 text-[var(--muted)]">
                محاكاة تعليمية مستوحاة من المنهج، وليست تمثيلًا تاريخيًا للشخصية.
                <br />
                هذه النسخة تتيح اختيار الجليس؛ المحاورة الكاملة قيد التطوير.
              </p>
            </div>}
    </main>
  )
}
