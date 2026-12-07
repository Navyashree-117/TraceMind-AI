import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Cormorant_Garamond, Inter } from 'next/font/google'
import { AppProviders } from '@/components/app/app-providers'
import { Backdrop } from '@/components/app/backdrop'
import { FloatingAssistant } from '@/components/app/floating-assistant'
import { TopNav } from '@/components/app/top-nav'
import { Toaster } from '@/components/ui/sonner'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-cormorant',
})

export const metadata: Metadata = {
  title: {
    default: 'TraceMind AI — Cyber Investigation & Digital Forensics',
    template: '%s · TraceMind AI',
  },
  description:
    'An AI-powered platform to analyse cyber evidence, detect anomalies and uncover connections across investigations.',
  generator: 'v0.app',
  icons: {
    icon: [
      { url: '/icon-light-32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#03050D',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${cormorant.variable} bg-background`}>
      <body className="min-h-dvh font-sans antialiased">
        <AppProviders>
          <Backdrop />
          <div className="relative z-10 flex min-h-dvh flex-col">
            <TopNav />
            <main className="flex-1">{children}</main>
          </div>
          <FloatingAssistant />
          <Toaster theme="dark" position="bottom-left" richColors />
        </AppProviders>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
