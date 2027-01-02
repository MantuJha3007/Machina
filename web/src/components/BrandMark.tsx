'use client'

import Link from 'next/link'
import React from 'react'

export default function BrandMark({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="brand" aria-label="Machina home">
      <svg className="brand-svg" width="26" height="18" viewBox="0 0 26 18" aria-hidden="true">
        <circle cx="7" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
        <circle cx="19" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
        <circle cx="7" cy="9" r="1.6" fill="currentColor" />
        <circle cx="19" cy="9" r="1.6" fill="currentColor" />
      </svg>
      <span className="brand-wordmark">machina</span>
    </Link>
  )
}
