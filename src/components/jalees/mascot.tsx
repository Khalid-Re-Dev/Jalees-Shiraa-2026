'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import type { MascotExpression } from '@/lib/jalees/mascot-state'
import styles from './mascot.module.css'

type Props = { expression: MascotExpression; className?: string }
const src = (expression: MascotExpression) => `/mascot/${expression}.webp`
const motionQuery = '(prefers-reduced-motion: reduce)'

/** Single-frame fade-through; never overlap two faces. Status text belongs to the parent. */
export function Mascot({ expression, className = '' }: Props) {
  const [frame, setFrame] = useState<{ expression: MascotExpression; animate: boolean }>({ expression: 'idle', animate: false })
  const element = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (expression === frame.expression) return
    let active = true
    let outgoing: Animation | undefined
    const preference = window.matchMedia(motionQuery)
    const reduce = () => { if (preference.matches && outgoing?.playState === 'running') outgoing.finish() }
    preference.addEventListener('change', reduce)
    const image = new window.Image()
    image.src = src(expression)
    void (async () => {
      try {
        await image.decode()
        if (!active) return
        const current = element.current
        const animate = !preference.matches && !!current && typeof current.animate === 'function'
        if (animate) {
          outgoing = current.animate([{ opacity: getComputedStyle(current).opacity }, { opacity: 0.35 }], {
            duration: 80, easing: 'ease-in', fill: 'forwards',
          })
          await outgoing.finished
        }
        if (active) setFrame({ expression, animate: animate && !preference.matches })
      } catch { /* Decode failure or superseded animation: keep the previous frame. */ }
    })()
    return () => {
      active = false
      preference.removeEventListener('change', reduce)
      outgoing?.cancel()
    }
  }, [expression, frame.expression])
  return (
    <span className={`${styles.mascot} ${className}`} aria-hidden="true">
      <Image ref={element} key={frame.expression} className={`${styles.frame} ${frame.animate ? styles.enter : ''}`} src={src(frame.expression)} alt="" width={512} height={512} unoptimized />
    </span>
  )
}
