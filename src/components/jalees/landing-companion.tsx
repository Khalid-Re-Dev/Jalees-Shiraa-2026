'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Mascot } from './mascot'
import { Icon } from './icons'

/** Small, opt-in interaction: no autoplay, no external service, no layout shift. */
export function LandingCompanion(){
  const [focused,setFocused]=useState(false)
  const [hovered,setHovered]=useState(false)
  return <Link prefetch={false} href="/assistant/" onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
    onPointerEnter={()=>setHovered(true)} onPointerLeave={()=>setHovered(false)}
    className="mt-5 inline-flex max-w-full items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)]/60 px-3 py-2 text-start hover:border-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--primary)]">
    <Mascot expression={focused||hovered?'curious':'idle'} className="!w-11 !max-w-11 shrink-0"/>
    <span className="min-w-0"><span className="block text-sm font-medium">لديك سؤال أدبي؟</span><span className="block text-xs leading-6 text-[var(--muted)]">تعرّف إلى مساعد جليس · معاينة</span></span>
    <Icon name="arrow" className="ms-2 size-4 shrink-0 text-[var(--accent-text)]"/>
  </Link>
}
