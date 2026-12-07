import type { Metadata } from 'next'
import { InvestigationsView } from '@/components/investigations/investigations-view'

export const metadata: Metadata = { title: 'Investigations' }

export default function InvestigationsPage() {
  return <InvestigationsView />
}
