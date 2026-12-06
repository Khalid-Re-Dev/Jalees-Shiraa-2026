'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import type { Mentor } from '@/lib/jalees/types'
import { Icon } from './icons'
import { stageNames } from '@/lib/jalees/types'
import type { MentorProfile } from '@/lib/jalees/types'
import { idOf } from '@/lib/jalees/learning'
import Link from 'next/link'
import { MentorPortrait } from './mentor-portrait'

// Adapted from DesignBookmark Motion Studies: original component spring presets.
export const springs = {
  fan: { stiffness: 220, damping: 18 },
  lift: { stiffness: 420, damping: 20 },
  scale: { stiffness: 420, damping: 22 },
  progress: { stiffness: 160, damping: 22 },
  pop: { stiffness: 500, damping: 14 },
  press: { stiffness: 520, damping: 34, mass: 0.6 },
  open: { stiffness: 300, damping: 28 },
  file: { stiffness: 380, damping: 16 },
}
export function SpringButton({
  children,
  onClick,
  disabled,
  type = 'button',
  className = '',
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
}) {
  const reduce = useReducedMotion()
  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled}
      whileTap={reduce ? undefined : { scale: 0.97 }}
      transition={springs.press}
      className={`primary-button ${className}`}
    >
      {children}
    </motion.button>
  )
}
export function StepProgress({ current }: { current: number }) {
  const reduce = useReducedMotion()
  return (
    <ol
      className="relative mx-auto mb-10 flex max-w-2xl justify-between gap-1"
      aria-label="مراحل التحليل"
    >
      <div aria-hidden="true" className="absolute inset-x-7 top-5 h-[2px] bg-[var(--line)]">
        <motion.div
          className="h-full origin-right bg-[var(--primary)]"
          animate={{ scaleX: Math.min(current / 3, 1) }}
          transition={reduce ? { duration: 0 } : { type: 'spring', ...springs.progress }}
        />
      </div>
      {stageNames.map((name, i) => (
        <li
          key={name}
          aria-current={current === i ? 'step' : undefined}
          className="z-10 flex w-1/4 flex-col items-center gap-3"
        >
          <motion.span
            animate={{ scale: i === current ? 1.08 : 1 }}
            transition={reduce ? { duration: 0 } : springs.pop}
            className={`flex size-10 items-center justify-center rounded-full border text-sm ${i <= current ? 'border-[var(--primary)] bg-[var(--primary)] text-white' : 'border-[var(--line)] bg-[var(--paper)] text-[var(--muted)]'}`}
          >
            {i < current ? <Icon name="check" className="size-4" /> : (i + 1).toLocaleString('ar')}
          </motion.span>
          <span
            className={`text-center text-[10px] sm:text-xs ${i === current ? 'font-semibold' : 'text-[var(--muted)]'}`}
          >
            {name}
          </span>
        </li>
      ))}
    </ol>
  )
}
export function MentorCards({
  mentors,
  selected,
  onSelect,
  profiles = [],
  jurjaniPortrait = false,
}: {
  mentors: Mentor[]
  selected?: string
  onSelect: (mentor: Mentor) => void
  profiles?: MentorProfile[]
  jurjaniPortrait?: boolean
}) {
  const reduce = useReducedMotion()
  return (
    <div className="mx-auto grid max-w-4xl gap-6 pt-4 md:grid-cols-3 md:gap-4">
      {mentors.map((mentor, i) => (
        <div key={mentor.id}>
          <motion.button
            onClick={() => onSelect(mentor)}
            aria-pressed={selected === mentor.id}
            initial={false}
            animate={{ rotate: reduce ? 0 : (i - 1) * 2 }}
            whileHover={reduce ? undefined : { y: -22, scale: 1.04, rotate: 0 }}
            whileFocus={reduce ? undefined : { y: -12, rotate: 0 }}
            transition={{ type: 'spring', ...springs.fan, y: springs.lift, scale: springs.scale }}
            className={`group relative h-[calc(100%-44px)] w-full rounded-[24px] border p-5 text-right transition-colors ${selected === mentor.id ? 'border-[var(--primary)] bg-[var(--primary-soft)] ring-2 ring-[var(--primary)]/15' : 'border-[var(--line)] bg-[var(--panel)]'}`}
          >
            <div
              className={`mentor-art mentor-${mentor.tone} relative mb-5 flex h-44 items-center justify-center overflow-hidden rounded-2xl`}
            >
              <span
                aria-hidden="true"
                className="absolute size-32 rotate-45 border border-current opacity-15"
              />
              <span
                aria-hidden="true"
                className="absolute size-44 rounded-full border border-current opacity-15"
              />
              {jurjaniPortrait && mentor.id==='al-jurjani' ? <MentorPortrait /> : <span aria-hidden="true" className="font-serif text-[112px] leading-none opacity-85">
                {mentor.symbol}
              </span>}
              <span className="absolute right-3 bottom-3 text-[10px] opacity-65">
                من وحي التراث
              </span>
            </div>
            <span className="text-[11px] font-medium text-[var(--accent-text)]">
              {mentor.specialty}
            </span>
            <h2 className="mt-2 text-xl font-semibold">{mentor.name}</h2>
            <p className="mt-3 min-h-20 text-sm leading-7 text-[var(--muted)]">{mentor.bio}</p>
            <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-4 text-sm font-medium">
              <span>{selected === mentor.id ? 'جليسك المختار' : 'اختر هذا الجليس'}</span>
              <span
                className={`flex size-7 items-center justify-center rounded-full ${selected === mentor.id ? 'bg-[var(--primary)] text-white' : 'bg-[var(--surface)]'}`}
              >
                <Icon name={selected === mentor.id ? 'check' : 'arrow'} className="size-4" />
              </span>
            </div>
          </motion.button>
          <Link
            className="mt-3 block py-3 text-center text-xs font-medium text-[var(--accent-text)] underline underline-offset-4"
            href={
              profiles.find((p) => idOf(p.mentor) === mentor.id)?.slug
                ? `/mentors/${profiles.find((p) => idOf(p.mentor) === mentor.id)!.slug}`
                : '/mentors'
            }
          >
            السيرة والمنهج والمصادر
          </Link>
        </div>
      ))}
    </div>
  )
}
export function FileDrop({
  onText,
  onError,
}: {
  onText: (text: string) => void
  onError: (text: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const reduce = useReducedMotion()
  const [over, setOver] = useState(false)
  const [state, setState] = useState<'idle' | 'reading' | 'done'>('idle')
  async function read(file?: File) {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.txt') || file.size > 64000) {
      onError('اختر ملفًا نصيًا بصيغة .txt بحجم لا يتجاوز ٦٤ كيلوبايت.')
      return
    }
    setState('reading')
    try {
      const content = await file.text()
      if (content.includes('\uFFFD') || content.includes('\0')) throw new Error('encoding')
      if (content.trim().length < 20 || content.length > 3000) {
        onError('يجب أن يتراوح النص بين ٢٠ و٣٠٠٠ حرف. اختر مقطعًا أقصر من الملف.')
        setState('idle')
        return
      }
      onText(content.trim())
      onError('')
      setState('done')
    } catch {
      setState('idle')
      onError('تعذرت قراءة الملف. احفظه بترميز UTF-8 ثم حاول مجددًا.')
    }
  }
  return (
    <motion.div
      animate={{ scale: over && !reduce ? 1.025 : 1 }}
      transition={springs.file}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        void read(e.dataTransfer.files[0])
      }}
      className={`rounded-2xl border border-dashed p-5 text-center ${over ? 'border-[var(--primary)] bg-[var(--primary-soft)]' : 'border-[var(--line)] bg-[var(--surface)]'}`}
    >
      <input
        ref={input}
        type="file"
        accept=".txt,text/plain"
        className="sr-only"
        aria-label="اختر ملفًا نصيًا"
        onChange={(e) => {
          void read(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <button
        type="button"
        disabled={state === 'reading'}
        onClick={() => input.current?.click()}
        className="flex w-full flex-col items-center gap-2"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--accent-text)]">
          <Icon name={state === 'done' ? 'check' : 'upload'} />
        </span>
        <b className="text-sm">
          {state === 'reading'
            ? 'جارٍ قراءة الملف…'
            : state === 'done'
              ? 'تمت قراءة النص'
              : 'اسحب نصّك إلى هنا، أو اختر ملفًا'}
        </b>
        <span className="text-xs text-[var(--muted)]">
          ملف نصي .txt فقط · حتى ٦٤ كيلوبايت · يُقرأ محليًا
        </span>
      </button>
    </motion.div>
  )
}
export function CommandSearch({
  query,
  onChange,
}: {
  query: string
  onChange: (query: string) => void
}) {
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault()
        setOpen(true)
        requestAnimationFrame(() => input.current?.focus())
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return (
    <motion.div
      layout
      transition={reduce ? { duration: 0 } : { type: 'spring', ...springs.open }}
      className={`flex min-h-12 items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 ${open ? 'w-full sm:w-96' : 'w-full sm:w-60'}`}
    >
      <Icon name="search" className="size-[18px] shrink-0 text-[var(--muted)]" />
      {open ? (
        <input
          autoFocus
          ref={input}
          type="search"
          value={query}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onChange('')
              setOpen(false)
            }
          }}
          aria-label="ابحث عن نص أو شاعر"
          placeholder="ابحث عن نص أو شاعر…"
          className="w-full min-w-0 bg-transparent py-3 text-sm outline-none"
        />
      ) : (
        <motion.button
          whileTap={reduce ? undefined : { scale: 0.97 }}
          transition={springs.press}
          onClick={() => setOpen(true)}
          className="flex w-full items-center justify-between gap-4 py-3 text-sm text-[var(--muted)]"
        >
          ابحث في المكتبة{' '}
          <kbd dir="ltr" className="rounded bg-[var(--surface)] px-1.5 text-[10px]">
            Ctrl K
          </kbd>
        </motion.button>
      )}
    </motion.div>
  )
}
export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking'
export function ThinkingSphere({ state }: { state: VoiceState }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const reduce = useReducedMotion()
  useEffect(() => {
    if (state === 'idle') return
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    let frame = 0,
      tick = 0
    const points = Array.from({ length: 600 }, (_, i) => {
      const y = 1 - (i / 599) * 2,
        r = Math.sqrt(1 - y * y),
        theta = Math.PI * (3 - Math.sqrt(5)) * i
      return { x: Math.cos(theta) * r, y, z: Math.sin(theta) * r }
    })
    // Fibonacci sphere from the reference. The original pitch spring is 90/14.
    let pitch = 0.32,
      velocity = 0,
      previous = 0
    const draw = (now: number) => {
      const dt = Math.min((now - previous) / 1000, 1 / 30)
      previous = now
      velocity += (-90 * (pitch - (state === 'listening' ? 0.7 : 0.32)) - 14 * velocity) * dt
      pitch += velocity * dt
      tick += reduce ? 0 : dt
      ctx.clearRect(0, 0, 240, 200)
      const yaw = tick * (state === 'thinking' ? 0.8 : 0.38),
        c = Math.cos(yaw),
        s = Math.sin(yaw)
      for (const p of points) {
        const radius =
          65 *
          (1 +
            (reduce
              ? 0
              : 0.025 * Math.sin(tick * 1.7) +
                0.1 * Math.sin(p.x * 2.3 + tick * 0.9) * Math.sin(p.y * 2.9 - tick * 0.7 + 1.3)))
        const x = (p.x * c - p.z * s) * radius,
          z = (p.x * s + p.z * c) * radius
        const y = p.y * radius * Math.cos(pitch) - z * Math.sin(pitch),
          front = (z / radius + 1) / 2
        ctx.fillStyle = `rgba(${state === 'listening' ? '90,204,212' : '241,102,31'},${0.16 + 0.84 * front})`
        ctx.beginPath()
        ctx.arc(120 + x, 100 + y, 1 + front, 0, Math.PI * 2)
        ctx.fill()
      }
      if (!reduce) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [state, reduce])
  if (state === 'idle') return null
  return (
    <div role="status" className="text-center">
      <canvas
        ref={canvas}
        width={240}
        height={200}
        className="mx-auto h-40 w-48"
        aria-hidden="true"
      />
      <p className="text-xs text-[var(--muted)]">
        {
          {
            listening: 'يستمع إلى صوتك…',
            thinking: 'يتأمل إجابتك…',
            speaking: 'يقرأ السؤال بصوت مسموع…',
          }[state]
        }
      </p>
    </div>
  )
}

export function DustRow({
  children,
  deleting,
  onDone,
}: {
  children: ReactNode
  deleting: boolean
  onDone: () => void
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      animate={
        deleting
          ? { opacity: 0, x: reduce ? 0 : -50, filter: reduce ? 'blur(0px)' : 'blur(7px)' }
          : { opacity: 1, x: 0, filter: 'blur(0px)' }
      }
      transition={{ duration: reduce ? 0 : 0.68 }}
      onAnimationComplete={() => {
        if (deleting) onDone()
      }}
      className="relative"
    >
      {children}
      {deleting && !reduce && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 36 }, (_, i) => (
            <motion.i
              key={i}
              className="absolute size-[3px] rounded-full bg-[var(--primary)]"
              style={{ top: `${(i * 17) % 100}%`, right: `${(i * 13) % 100}%` }}
              initial={{ x: 0, y: 0, opacity: 1 }}
              animate={{ x: -(50 + i * 4), y: -(25 + i * 2), opacity: 0 }}
              transition={{ duration: 0.68, delay: (i % 5) * 0.035 }}
            />
          ))}
        </div>
      )}
    </motion.div>
  )
}
