import type { Metadata } from 'next'
import { JetBrains_Mono, Jura, Plus_Jakarta_Sans } from 'next/font/google'
import type { ReactNode } from 'react'
import './globals.css'

const jura = Jura({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-jura',
  display: 'swap',
})

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
})

const jbmono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jbmono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Machina — Lightweight design workspace',
  description: '2.5D topology optimization workspace with independent CalculiX verification.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${jura.variable} ${jakarta.variable} ${jbmono.variable}`}
    >
      <body>
        <div id="root">{children}</div>
      </body>
    </html>
  )
}
