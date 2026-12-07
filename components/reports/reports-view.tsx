'use client'

import { CasePicker, NoInvestigations, useSelectedCase } from '@/components/app/case-picker'
import { LoadingBlock, PageContainer, PageHeader } from '@/components/app/page-primitives'
import { useHydrated, useInvestigationData } from '@/lib/hooks'
import { ReportsPanel } from './reports-panel'

export function ReportsView() {
  const hydrated = useHydrated()
  const { investigations, caseId } = useSelectedCase()
  const data = useInvestigationData(caseId)

  if (!hydrated) return <PageContainer><LoadingBlock /></PageContainer>

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Reports"
        title="Investigation reports"
        description="Summary, evidence, anomaly, connection and complete reports, generated from the case's actual data. Print to PDF now; server-side PDF rendering is ready to plug in."
        actions={investigations.length > 0 && <CasePicker value={caseId} />}
      />
      {investigations.length === 0 ? <NoInvestigations what="reports" /> : data.investigation && <ReportsPanel key={caseId} data={data} />}
    </PageContainer>
  )
}
