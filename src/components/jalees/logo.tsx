import Link from 'next/link'
import { Icon } from './icons'

export function Logo() {
  return (
    <Link
      href="/"
      aria-label="جليس، الصفحة الرئيسية"
      className="flex items-center gap-2.5 text-[var(--ink)]"
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--primary)] text-white">
        <Icon name="book" className="size-6" />
      </span>
      <span className="text-[37px] leading-none font-bold tracking-[-2px]">
        جليس<span className="text-[var(--accent-text)]">.</span>
      </span>
    </Link>
  )
}
