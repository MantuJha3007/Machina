'use client'

import { useSearchParams } from 'next/navigation'
import React, { Suspense } from 'react'
import WorkspaceApp from '@/components/WorkspaceApp'

function WorkspaceRouteInner() {
  const params = useSearchParams()
  const runParam = params.get('run')
  const benchmark = params.get('benchmark')
  const initialRunId = runParam && /^\d+$/.test(runParam) ? Number(runParam) : null
  return <WorkspaceApp initialRunId={initialRunId} initialBenchmark={benchmark} />
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div className="empty">Loading workspace…</div>}>
      <WorkspaceRouteInner />
    </Suspense>
  )
}
