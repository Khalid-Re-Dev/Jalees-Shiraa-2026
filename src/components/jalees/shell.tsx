import Link from 'next/link'
import { Rosette } from './icons'
import { Logo } from './logo'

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
            <Link prefetch={false} href="/majlis">ابدأ مجلسًا</Link>
            <Link prefetch={false} href="/library">مكتبة النصوص</Link>
            <Link prefetch={false} href="/history">جلساتي السابقة</Link>
            <Link prefetch={false} href="/learn">تابع تعلّمك</Link>
            <Link prefetch={false} href="/debates">المناظرات الأدبية</Link>
          </div>
          <div className="grid content-start gap-4">
            <b>نحن هنا لمساعدتك</b>
            <Link prefetch={false} href="/help">عن التجربة والخصوصية</Link>
            <Link prefetch={false} href="/account">حساب الطالب</Link>
            <Link prefetch={false} href="/help#voice">الذكاء الاصطناعي والصوت</Link>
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
