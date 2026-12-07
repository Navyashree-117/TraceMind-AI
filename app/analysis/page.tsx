import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AnalysisView } from '@/components/analysis/analysis-view'

export const metadata: Metadata = { title: 'Analysis' }

export default async function AnalysisPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams
  return (
    <Suspense>
      <AnalysisView view={view === 'connections' ? 'connections' : 'findings'} />
    </Suspense>
  )
}
