import type { Metadata } from 'next'
import { Suspense } from 'react'
import { LoadingBlock, PageContainer } from '@/components/app/page-primitives'
import { WorkspaceView } from '@/components/workspace/workspace-view'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  return { title: decodeURIComponent(id) }
}

export default async function WorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Suspense fallback={<PageContainer><LoadingBlock /></PageContainer>}>
      <WorkspaceView id={decodeURIComponent(id)} />
    </Suspense>
  )
}
