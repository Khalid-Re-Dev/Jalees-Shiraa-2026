import localFont from 'next/font/local'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/ibm-plex-sans-arabic/700.css'
import './styles.css'
import { Header } from '@/components/jalees/header'
import { Footer } from '@/components/jalees/shell'

const arabic = localFont({
  src: [
    { path: '../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2', weight: '400' },
    { path: '../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-500-normal.woff2', weight: '500' },
    { path: '../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-600-normal.woff2', weight: '600' },
    { path: '../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-700-normal.woff2', weight: '700' },
  ],
  variable: '--jalees-arabic',
  adjustFontFallback: false,
})

export const metadata: Metadata = {
  title: 'جليس — من سؤال صغير إلى معنى أعمق',
  description: 'اكتشف جمال النصوص العربية بحوار سقراطي مستوحى من أعلام الأدب.',
  icons: { icon: '/favicon.svg' },
}
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html className={arabic.variable} lang="ar" dir="rtl" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('jalees-theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}` }} /></head>
      <body className="min-h-screen bg-[var(--paper)] text-[var(--ink)] antialiased">
        <a className="skip-link" href="#main-content">انتقل إلى المحتوى</a>
        <Header />{children}<Footer />
      </body>
    </html>
  )
}
