import type { Metadata } from 'next'
import { AssistantPreview } from '@/components/jalees/assistant-preview'

export const metadata: Metadata = {
  title: 'مساعد جليس — معاينة المحادثة',
  description: 'معاينة محلية لتجربة المساعد الأدبي وتعابير الشخصية.',
  robots: { index: false, follow: false },
}

export default function AssistantPage() {
  return <AssistantPreview />
}
