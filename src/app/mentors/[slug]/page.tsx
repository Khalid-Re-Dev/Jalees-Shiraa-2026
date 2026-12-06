import { notFound } from 'next/navigation'
import Link from 'next/link'
import { mentorReference } from '@/lib/jalees/reference-library'
import { mentors } from '@/lib/jalees/catalog'
import { MentorPortrait } from '@/components/jalees/mentor-portrait'
import { hasJurjaniPortrait } from '@/lib/jalees/mentor-portrait.server'
import { PageHeading } from '@/components/jalees/shell'
export function generateStaticParams() { return mentors.map(m => ({ slug: m.id })) }
export const dynamicParams = false
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; const mentor = mentors.find(m => m.id === slug); if (!mentor) notFound(); const reference=mentorReference(mentor.id); return <main id="main-content" className="mx-auto min-h-[60vh] max-w-3xl px-6 py-14 text-center"><PageHeading eyebrow={mentor.specialty} title={mentor.name} description={mentor.bio} />{mentor.id==='al-jurjani' && hasJurjaniPortrait() && <figure className="mx-auto my-6 max-w-xs"><div className="mentor-orange flex h-64 items-center justify-center overflow-hidden rounded-2xl"><MentorPortrait /></div><figcaption className="mt-2 text-xs text-[var(--muted)]">تصوّر فني تعليمي، وليس صورة تاريخية للشخصية.</figcaption></figure>}<p className="text-sm text-[var(--muted)]">السيرة التفصيلية قيد المراجعة العلمية.</p>{reference && <section className="mx-auto mt-6 max-w-lg rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5 text-start"><h2 className="font-semibold">مرجع للقراءة</h2><p className="mt-2">{reference.title} · {reference.author}</p><p className="mt-2 text-sm leading-7 text-[var(--muted)]">{reference.edition}</p><Link href={"/library/#"+reference.id} className="secondary-button mt-3">عرض المرجع في المكتبة</Link></section>}<Link href="/majlis" className="primary-button mt-8">اختر جليسك</Link></main> }
