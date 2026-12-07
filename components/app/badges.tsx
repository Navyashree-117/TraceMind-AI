import { cn } from '@/lib/utils'
import type { EvidenceStatus, FindingClassification, InvestigationStatus, Priority, Severity } from '@/lib/types'

const base = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium'

const STATUS_STYLES: Record<InvestigationStatus, string> = {
  New: 'border-signal-blue/40 bg-signal-blue/10 text-[#8fb0ff]',
  'In Progress': 'border-violet-bright/40 bg-violet/15 text-lavender',
  'Under Review': 'border-warning/40 bg-warning/10 text-warning',
  Completed: 'border-success/40 bg-success/10 text-success',
  Archived: 'border-border bg-muted text-muted-foreground',
}

export function StatusBadge({ status, className }: { status: InvestigationStatus; className?: string }) {
  return (
    <span className={cn(base, STATUS_STYLES[status], className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {status}
    </span>
  )
}

const PRIORITY_STYLES: Record<Priority, string> = {
  Low: 'border-border text-muted-foreground',
  Medium: 'border-signal-blue/40 text-[#8fb0ff]',
  High: 'border-warning/40 text-warning',
  Critical: 'border-alert/50 bg-alert/10 text-alert',
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={cn(base, PRIORITY_STYLES[priority])}>{priority}</span>
}

const SEVERITY_STYLES: Record<Severity, string> = {
  Low: 'border-border bg-muted text-muted-foreground',
  Medium: 'border-warning/40 bg-warning/10 text-warning',
  High: 'border-alert/40 bg-alert/10 text-alert',
  Critical: 'border-alert bg-alert/20 text-alert',
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={cn(base, SEVERITY_STYLES[severity])}>{severity}</span>
}

const EVIDENCE_STYLES: Record<EvidenceStatus, [string, string]> = {
  processing: ['border-violet-bright/40 text-lavender', 'Processing'],
  processed: ['border-success/40 text-success', 'Processed'],
  'no-events': ['border-warning/40 text-warning', 'No events extracted'],
  stored: ['border-border text-muted-foreground', 'Stored · not parsed'],
  failed: ['border-alert/40 text-alert', 'Failed'],
}

export function EvidenceStatusBadge({ status }: { status: EvidenceStatus }) {
  const [style, label] = EVIDENCE_STYLES[status]
  return <span className={cn(base, style)}>{label}</span>
}

const REVIEW_STYLES: Record<FindingClassification, [string, string]> = {
  unreviewed: ['border-border text-muted-foreground', 'Unreviewed'],
  'confirmed-suspicious': ['border-alert/40 text-alert', 'Confirmed suspicious'],
  'needs-follow-up': ['border-warning/40 text-warning', 'Needs follow-up'],
  benign: ['border-success/40 text-success', 'Benign'],
}

export function ReviewBadge({ value }: { value: FindingClassification }) {
  const [style, label] = REVIEW_STYLES[value]
  return <span className={cn(base, style)}>{label}</span>
}

export function DemoBadge() {
  return (
    <span className={cn(base, 'border-warning/40 bg-warning/10 text-warning')} title="Synthetic demonstration data">
      Synthetic demo
    </span>
  )
}
