import Link from 'next/link'
import { mentors } from '@/lib/jalees/catalog'
import { PageHeading } from '@/components/jalees/shell'
export default function Page() { return <main id="main-content" className="mx-auto min-h-[60vh] max-w-3xl px-6 py-14"><PageHeading eyebrow="محاوروك" title="محاورون من وحي التراث" description="محاكاة تعليمية؛ السير والمصادر التفصيلية قيد الاعتماد." /><div className="grid gap-4">{mentors.map(m => <Link key={m.id} href={`/mentors/${m.id}`} className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5"><h2 className="font-semibold">{m.name}</h2><p className="mt-2 text-sm text-[var(--muted)]">{m.bio}</p></Link>)}</div></main> }
