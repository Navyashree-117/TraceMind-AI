import type { Metadata } from 'next'
import { Suspense } from 'react'
import { EvidenceView } from '@/components/evidence/evidence-view'

export const metadata: Metadata = { title: 'Evidence' }

export default function EvidencePage() {
  return (
    <Suspense>
      <EvidenceView />
    </Suspense>
  )
}
