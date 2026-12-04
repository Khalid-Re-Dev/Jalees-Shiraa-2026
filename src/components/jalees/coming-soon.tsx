import Link from 'next/link'
import { PageHeading } from './shell'
export function ComingSoon({ title }: { title: string }) {
  return <main id="main-content" className="mx-auto min-h-[60vh] max-w-3xl px-6 py-14 text-center">
    <PageHeading eyebrow="جليس · المرحلة الأولى" title={title} description="هذه الخاصية قيد التطوير وليست متاحة في النسخة الحالية." />
    <Link className="primary-button" href="/majlis">اختر جليسك</Link>
  </main>
}
