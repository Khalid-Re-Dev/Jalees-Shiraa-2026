import Link from 'next/link'
import { PageHeading } from '@/components/jalees/shell'
import { ReferenceReading } from '@/components/jalees/reference-reading'
import { referenceLibrary } from '@/lib/jalees/reference-library'

export default function Page(){
  return <main id="main-content" className="mx-auto min-h-[60vh] max-w-6xl px-6 py-14">
    <div className="mb-10 text-center"><PageHeading eyebrow="جليس · من النص إلى المعنى" title="مكتبة النصوص والمراجع" description="تعرّف إلى أصول القراءة الأدبية، وافتح المراجع مباشرة من مكتباتها وناشريها." /></div>
    <p className="mb-8 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 text-sm leading-7 text-[var(--muted)]">هذه مراجع للقراءة والتحقق من المصادر، وليست جميع نصوصها معتمدة داخل محرك الذكاء الاصطناعي. روابط الفهارس تعرّف بالطبعة ولا تعني إتاحة النص الكامل. يبقى اعتماد المادة التعليمية وحقوق إعادة استخدامها مرحلة مستقلة.</p>
    <ReferenceReading />
    <h2 className="mb-5 mt-10 text-2xl font-semibold">المراجع الأساسية</h2>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {referenceLibrary.map(ref=><article id={ref.id} key={ref.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 [overflow-wrap:anywhere]">
        <p className="text-xs font-medium text-[var(--accent-text)]">{ref.topic} · {ref.access==='digital'?'نسخة رقمية':'فهرس ببليوغرافي'}</p>
        <h3 className="text-xl font-semibold leading-8">{ref.title}</h3>
        <p className="text-sm">{ref.author}</p>
        <p className="text-sm leading-7 text-[var(--muted)]">{ref.edition}</p>
        <p className="text-xs leading-6 text-[var(--muted)]">{ref.provider}</p>
        {ref.reading && <div className="border-t border-[var(--line)] pt-3 text-sm leading-7"><p className="font-medium">سؤال للقراءة</p><p>{ref.reading.question}</p><a href={ref.reading.url} target="_blank" rel="noopener noreferrer" className="text-[var(--accent-text)] underline underline-offset-4">{ref.reading.label} (تبويب جديد)</a></div>}
        <a href={ref.url} target="_blank" rel="noopener noreferrer" className="secondary-button mt-auto justify-center">{ref.access==='catalog'?'عرض بيانات الكتاب':'افتح المرجع'} (تبويب جديد)</a>
      </article>)}
    </div>
    <div className="mt-10 flex flex-wrap justify-center gap-4"><Link href="/majlis/" className="primary-button">اختر جليسك</Link><Link href="/assistant/" className="secondary-button">اسأل مساعد جليس</Link></div>
  </main>
}
