import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/ibm-plex-sans-arabic/700.css'
import './styles.css'
import { Header, Footer } from '@/components/jalees/shell'

export const metadata: Metadata = {
  title: 'جليس — من سؤال صغير إلى معنى أعمق',
  description: 'اكتشف جمال النصوص العربية بحوار سقراطي مستوحى من أعلام الأدب.',
  icons: { icon: '/favicon.svg' },
}
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('jalees-theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}` }} /></head>
      <body className="min-h-screen bg-[var(--paper)] text-[var(--ink)] antialiased">
        <a className="skip-link" href="#main-content">انتقل إلى المحتوى</a>
        <Header />{children}<Footer />
      </body>
    </html>
  )
}
