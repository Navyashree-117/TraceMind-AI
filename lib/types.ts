export const STATUSES = ['New', 'In Progress', 'Under Review', 'Completed', 'Archived'] as const
export type InvestigationStatus = (typeof STATUSES)[number]

export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const
export type Priority = (typeof PRIORITIES)[number]

export const CATEGORIES = [
  'Suspicious Login',
  'Network Intrusion',
  'Phishing',
  'Malware',
  'Data Breach',
  'Financial Fraud',
  'Other',
] as const
export type Category = (typeof CATEGORIES)[number]

export interface AuthUser {
  id: string
  name: string
  email: string
  isDemo?: boolean
}

export interface Investigation {
  id: string
  ownerId: string
  title: string
  description: string
  category: Category
  priority: Priority
  status: InvestigationStatus
  notes: string
  createdAt: string
  updatedAt: string
  isDemo?: boolean
}

export type EvidenceFileType = 'csv' | 'txt' | 'json' | 'log' | 'pdf'

export type EvidenceStatus =
  | 'processing'
  | 'processed'
  | 'no-events'
  | 'stored'
  | 'failed'

export interface EvidenceFile {
  id: string
  investigationId: string
  name: string
  type: EvidenceFileType
  size: number
  uploadedAt: string
  status: EvidenceStatus
  sha256: string
  eventCount: number
  statusMessage?: string
  isDemo?: boolean
}

export type LoginStatus = 'success' | 'failure'

export interface EvidenceEvent {
  id: string
  investigationId: string
  evidenceId: string
  lineNumber: number
  timestamp: string
  eventType: string
  username?: string
  sourceIp?: string
  destIp?: string
  device?: string
  status?: LoginStatus
  bytes?: number
  description: string
}

export type Severity = 'Low' | 'Medium' | 'High' | 'Critical'

export type AnomalyRule =
  | 'failed-logins'
  | 'unfamiliar-ip'
  | 'unusual-time'
  | 'shared-ip'
  | 'network-spike'
  | 'abnormal-activity'

export interface Finding {
  id: string
  investigationId: string
  rule: AnomalyRule
  title: string
  entity: string
  entityType: 'ip' | 'account' | 'device'
  timestamp: string
  severity: Severity
  reason: string
  eventIds: string[]
  evidenceIds: string[]
}

export type FindingClassification =
  | 'unreviewed'
  | 'confirmed-suspicious'
  | 'needs-follow-up'
  | 'benign'

export const REPORT_TYPES = [
  'Investigation Summary',
  'Evidence Analysis Report',
  'Anomaly Detection Report',
  'Connection Analysis Report',
  'Complete Investigation Report',
] as const
export type ReportType = (typeof REPORT_TYPES)[number]

export interface Report {
  id: string
  investigationId: string
  type: ReportType
  createdAt: string
  status: 'Generated'
}

export type ActivityKind =
  | 'created'
  | 'updated'
  | 'evidence'
  | 'analysis'
  | 'review'
  | 'report'

export interface ActivityEntry {
  id: string
  investigationId: string
  kind: ActivityKind
  message: string
  at: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: string
  answer?: import('./assistant').AssistantAnswer
}

export interface UserSettings {
  name: string
  email: string
  role: string
  organisation: string
  timezoneDisplay: 'UTC' | 'Local'
  notifyHighSeverity: boolean
  notifyEvidenceProcessed: boolean
  notifyReportReady: boolean
  reduceMotion: boolean
  backgroundIntensity: 'standard' | 'subtle'
}
