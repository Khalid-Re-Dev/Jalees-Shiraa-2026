'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useSyncExternalStore } from 'react'
import { Icon } from './icons'

import { Logo } from './logo'

function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

export function Header() {
  const pathname = usePathname()
  return <Navigation key={pathname} pathname={pathname} />
}

function Navigation({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false)
  const dark = useSyncExternalStore(
    subscribeToTheme,
    () => document.documentElement.dataset.theme === 'dark',
    () => false,
  )
  function toggle() {
    const next = !dark
    document.documentElement.dataset.theme = next ? 'dark' : 'light'
    try {
      localStorage.setItem('jalees-theme', next ? 'dark' : 'light')
    } catch {}
  }
  const links = [
    ['/', 'الرئيسية'],
    ['/#how', 'كيف يعمل جليس؟'],
    ['/mentors', 'محاوروك'],
    ['/library', 'مكتبة النصوص'],
    ['/debates', 'المناظرات'],
  ]
  return (
    <header className="relative z-40 border-b border-[var(--line)] bg-[var(--paper)]">
      <div className="mx-auto flex h-[92px] max-w-[1280px] items-center justify-between gap-5 px-5 md:px-10">
        <Logo />
        <nav aria-label="التنقل الرئيسي" className="hidden items-center gap-8 text-[14px] xl:flex">
          {links.map(([href, label]) => (
            <Link prefetch={false}
              key={href}
              href={href}
              className={`relative py-3 transition-colors hover:text-[var(--accent-text)] ${pathname?.replace(/\/$/, '') === href.replace(/\/$/, '') ? 'font-semibold text-[var(--accent-text)] after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:bg-[var(--primary)]' : 'text-[var(--muted)]'}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 md:gap-5">
          <button
            onClick={toggle}
            aria-label={dark ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
            className="flex size-10 items-center justify-center rounded-full border border-[var(--line)] hover:bg-[var(--surface)]"
          >
            <Icon name={dark ? 'sun' : 'moon'} className="size-[18px]" />
          </button>
          <Link prefetch={false} href="/account" className="hidden max-w-32 truncate text-sm font-medium sm:block">
            تسجيل الدخول
          </Link>
          <Link prefetch={false} href="/majlis" className="primary-button hidden sm:inline-flex">
            ابدأ مجلسك <Icon name="arrow" className="size-4" />
          </Link>
          <button
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label="قائمة التنقل"
            className="p-2 xl:hidden"
          >
            <Icon name={open ? 'close' : 'menu'} />
          </button>
        </div>
      </div>
      {open && (
        <nav
          aria-label="قائمة الهاتف"
          className="absolute inset-x-0 top-full grid gap-1 border-b border-[var(--line)] bg-[var(--paper)] p-5 shadow-xl xl:hidden"
        >
          {[
            ...links,
            ['/history', 'جلساتي السابقة'],
            ['/account', 'حسابي'],
            ['/majlis', 'ابدأ مجلسك'],
          ].map(([href, label]) => (
            <Link prefetch={false}
              onClick={() => setOpen(false)}
              key={href}
              href={href}
              className="rounded-xl p-3 hover:bg-[var(--surface)]"
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  )
}
