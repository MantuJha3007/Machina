import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: 'Machina — Lightweight design workspace',
  description: '2.5D topology optimization workspace with independent CalculiX verification.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <body>
        <div id="root">{children}</div>
      </body>
    </html>
  )
}
