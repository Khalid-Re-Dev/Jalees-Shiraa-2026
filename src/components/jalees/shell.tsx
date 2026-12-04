'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, useSyncExternalStore } from 'react'
import { Icon, Rosette } from './icons'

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
            <Link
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
          <Link href="/account" className="hidden max-w-32 truncate text-sm font-medium sm:block">
            تسجيل الدخول
          </Link>
          <Link href="/majlis" className="primary-button hidden sm:inline-flex">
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
            <Link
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
export function Footer() {
  return (
    <footer className="border-t border-[var(--line)] bg-[var(--paper)]">
      <div className="mx-auto flex max-w-[1200px] flex-col justify-between gap-8 px-6 py-12 md:flex-row">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-7 text-[var(--muted)]">
            من سؤال صغير، إلى معنى أعمق.
            <br />
            مساحتك لاكتشاف جمال الأدب العربي.
          </p>
        </div>
        <div className="flex flex-wrap gap-12 text-sm">
          <div className="grid content-start gap-4">
            <b>اكتشف جليس</b>
            <Link href="/majlis">ابدأ مجلسًا</Link>
            <Link href="/library">مكتبة النصوص</Link>
            <Link href="/history">جلساتي السابقة</Link>
            <Link href="/learn">تابع تعلّمك</Link>
            <Link href="/debates">المناظرات الأدبية</Link>
          </div>
          <div className="grid content-start gap-4">
            <b>نحن هنا لمساعدتك</b>
            <Link href="/help">عن التجربة والخصوصية</Link>
            <Link href="/account">حساب الطالب</Link>
            <Link href="/help#voice">الذكاء الاصطناعي والصوت</Link>
          </div>
        </div>
        <Rosette className="hidden size-24 text-[var(--accent-text)] opacity-50 lg:block" />
      </div>
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-3 border-t border-[var(--line)] px-6 py-5 text-xs text-[var(--muted)]">
        <span>جليس © ٢٠٢٦ — صُنع بحبّ للغة العربية</span>
        <span>الشخصيات محاكاة تعليمية مستوحاة من مناهجها.</span>
      </div>
    </footer>
  )
}
export function PageHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string
  title: string
  description: string
}) {
  return (
    <div className="mb-10 text-center">
      <span className="eyebrow">{eyebrow}</span>
      <h1 className="mt-3 text-3xl leading-normal font-semibold md:text-5xl">{title}</h1>
      <p className="mx-auto mt-4 max-w-2xl text-sm leading-8 text-[var(--muted)] md:text-base">
        {description}
      </p>
    </div>
  )
}
