'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'

export default function HomePage() {
  const router = useRouter()

  useEffect(() => {
    let active = true
    api
      .me()
      .then(() => {
        if (active) router.replace('/dashboard/')
      })
      .catch(() => {
        if (active) router.replace('/login/')
      })
    return () => {
      active = false
    }
  }, [router])

  return (
    <div className="empty" style={{ minHeight: '100vh' }}>
      <div className="empty-card">
        <h3>Machina</h3>
        <p>Checking session…</p>
      </div>
    </div>
  )
}
