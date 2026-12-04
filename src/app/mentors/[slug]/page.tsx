import { notFound } from 'next/navigation'
import Link from 'next/link'
import { mentors } from '@/lib/jalees/catalog'
import { PageHeading } from '@/components/jalees/shell'
export function generateStaticParams() { return mentors.map(m => ({ slug: m.id })) }
export const dynamicParams = false
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; const mentor = mentors.find(m => m.id === slug); if (!mentor) notFound(); return <main id="main-content" className="mx-auto min-h-[60vh] max-w-3xl px-6 py-14 text-center"><PageHeading eyebrow={mentor.specialty} title={mentor.name} description={mentor.bio} /><p className="text-sm text-[var(--muted)]">السيرة والمصادر المعتمدة قيد الإعداد.</p><Link href="/majlis" className="primary-button mt-8">اختر جليسك</Link></main> }
