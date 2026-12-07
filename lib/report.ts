import { eventRisk, formatBytes, RULE_LABELS } from './analysis'
import { answer } from './assistant'
import { formatDateTime, formatSize } from './format'
import { ENTITY_LABELS } from './graph'
import type { InvestigationData } from './hooks'
import type { ReportType } from './types'

export interface ReportSection {
  title: string
  paragraphs?: string[]
  table?: { head: string[]; rows: string[][] }
}

export interface ReportDocument {
  title: string
  subtitle: string
  generatedAt: string
  isDemo: boolean
  sections: ReportSection[]
}

const DISCLAIMER =
  'Anomalies indicate unusual behaviour relative to the evidence in this case. They are not proof of malicious activity and require investigator validation.'

export function buildReport(data: InvestigationData, type: ReportType, generatedAt: string): ReportDocument {
  const inv = data.investigation!
  const s: ReportSection[] = []

  s.push({
    title: 'Investigation details',
    table: {
      head: ['Field', 'Value'],
      rows: [
        ['Case ID', inv.id],
        ['Title', inv.title],
        ['Category', inv.category],
        ['Priority', inv.priority],
        ['Status', inv.status],
        ['Created', formatDateTime(inv.createdAt)],
        ['Last modified', formatDateTime(inv.updatedAt)],
        ['Description', inv.description || '—'],
      ],
    },
  })

  const evidenceSection: ReportSection = {
    title: 'Evidence summary',
    paragraphs: data.evidence.length
      ? [`${data.evidence.length} evidence file(s) attached; ${data.events.length} timestamped events extracted. Original files are preserved unmodified and identified by SHA-256.`]
      : ['No evidence has been attached to this investigation.'],
    table: data.evidence.length
      ? {
          head: ['File', 'Type', 'Size', 'Uploaded', 'Status', 'Events', 'SHA-256'],
          rows: data.evidence.map((f) => [
            f.name,
            f.type.toUpperCase(),
            formatSize(f.size),
            formatDateTime(f.uploadedAt),
            f.status,
            String(f.eventCount),
            `${f.sha256.slice(0, 20)}…`,
          ]),
        }
      : undefined,
  }

  const findingsSection = (limit?: number): ReportSection => ({
    title: 'Analysis findings & anomalies',
    paragraphs: [DISCLAIMER, data.findings.length ? `${data.findings.length} finding(s) produced by rule-based detection.` : 'No anomalies were detected in the extracted evidence.'],
    table: data.findings.length
      ? {
          head: ['Severity', 'Rule', 'Finding', 'Entity', 'Timestamp', 'Review', 'Events'],
          rows: data.findings.slice(0, limit).map((f) => [
            f.severity,
            RULE_LABELS[f.rule],
            `${f.title}. ${f.reason}`,
            f.entity,
            formatDateTime(f.timestamp),
            (data.reviews[f.id] ?? 'unreviewed').replace(/-/g, ' '),
            f.eventIds.join(', '),
          ]),
        }
      : undefined,
  })

  const entitySection: ReportSection = (() => {
    const counts = new Map<string, number>()
    data.graph.entities.forEach((n) => counts.set(n.type, (counts.get(n.type) ?? 0) + 1))
    const key = data.graph.entities
      .filter((n) => ['ip', 'account', 'device'].includes(n.type))
      .sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.eventIds.length - a.eventIds.length)
      .slice(0, 15)
    return {
      title: 'Relevant entities',
      paragraphs: [[...counts].map(([t, c]) => `${ENTITY_LABELS[t as keyof typeof ENTITY_LABELS]}: ${c}`).join(' · ') || 'No entities extracted.'],
      table: key.length
        ? {
            head: ['Entity', 'Type', 'Events', 'Evidence files', 'Flagged'],
            rows: key.map((n) => [n.label, ENTITY_LABELS[n.type], String(n.eventIds.length), String(n.evidenceIds.length), n.flagged ? 'Yes' : 'No']),
          }
        : undefined,
    }
  })()

  const label = (id: string) => data.graph.entities.find((n) => n.id === id)?.label ?? id
  const connectionSection: ReportSection = {
    title: 'Connection summary',
    paragraphs: [
      `${data.graph.entities.length} nodes and ${data.graph.links.length} relationships derived exclusively from values present in extracted events. No relationships are inferred.`,
    ],
    table: data.graph.links.length
      ? {
          head: ['From', 'Relationship', 'To', 'Supporting events'],
          rows: data.graph.links
            .filter((l) => !l.source.startsWith('evidence:'))
            .slice(0, 40)
            .map((l) => [label(l.source), l.label, label(l.target), l.eventIds.slice(0, 6).join(', ') || 'derived from finding']),
        }
      : undefined,
  }

  const timelineSection: ReportSection = {
    title: 'Chronological timeline',
    table: data.events.length
      ? {
          head: ['Timestamp', 'Event', 'Type', 'User', 'IP', 'Device', 'Description', 'Risk'],
          rows: data.events.map((e) => [
            formatDateTime(e.timestamp),
            e.id,
            `${e.eventType}${e.status ? ` (${e.status})` : ''}`,
            e.username ?? '—',
            e.sourceIp ?? '—',
            e.device ?? '—',
            `${e.description}${e.bytes ? ` [${formatBytes(e.bytes)}]` : ''}`,
            eventRisk(e.id, data.findings) ?? '—',
          ]),
        }
      : undefined,
    paragraphs: data.events.length ? undefined : ['No timestamped events available.'],
  }

  const ai = answer('Summarise this investigation.', data)
  const aiSection: ReportSection = {
    title: 'Assistant findings (rule-based demonstration)',
    paragraphs: [
      'Generated by the deterministic, evidence-scoped assistant. No large language model was used.',
      ai.intro,
      ...ai.blocks.flatMap((b) => [`${b.title}:`, ...b.items.map((i) => `• ${i.text}`)]),
    ],
  }

  const notesSection: ReportSection = { title: 'Investigator notes', paragraphs: [inv.notes || 'No notes recorded.'] }

  switch (type) {
    case 'Investigation Summary':
      s.push(evidenceSection, findingsSection(6), notesSection)
      break
    case 'Evidence Analysis Report':
      s.push(evidenceSection, entitySection, timelineSection, notesSection)
      break
    case 'Anomaly Detection Report':
      s.push(findingsSection(), entitySection, notesSection)
      break
    case 'Connection Analysis Report':
      s.push(entitySection, connectionSection, notesSection)
      break
    case 'Complete Investigation Report':
      s.push(evidenceSection, findingsSection(), entitySection, connectionSection, timelineSection, aiSection, notesSection)
      break
  }

  return {
    title: type,
    subtitle: `${inv.id} · ${inv.title}`,
    generatedAt,
    isDemo: !!inv.isDemo,
    sections: s,
  }
}

export async function downloadReportPdf(doc: ReportDocument, filename: string) {
  const { jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' })
  const width = pdf.internal.pageSize.getWidth()
  const margin = 40
  let y = 56

  pdf.setFillColor(11, 16, 32)
  pdf.rect(0, 0, width, 92, 'F')
  pdf.setTextColor(245, 243, 255)
  pdf.setFont('times', 'bold')
  pdf.setFontSize(20)
  pdf.text('TraceMind AI', margin, 40)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(11)
  pdf.text(doc.title, margin, 60)
  pdf.setFontSize(9)
  pdf.setTextColor(167, 174, 195)
  pdf.text(`${doc.subtitle}  ·  Generated ${formatDateTime(doc.generatedAt)}`, margin, 76)
  y = 118

  if (doc.isDemo) {
    pdf.setTextColor(180, 120, 20)
    pdf.setFontSize(9)
    pdf.text('SYNTHETIC DEMONSTRATION DATA — not derived from a real incident.', margin, y)
    y += 18
  }

  for (const section of doc.sections) {
    if (y > 760) {
      pdf.addPage()
      y = 56
    }
    pdf.setTextColor(40, 30, 90)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(12)
    pdf.text(section.title, margin, y)
    y += 16
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(9)
    pdf.setTextColor(40, 40, 50)
    for (const p of section.paragraphs ?? []) {
      const lines = pdf.splitTextToSize(p, width - margin * 2) as string[]
      for (const line of lines) {
        if (y > 800) {
          pdf.addPage()
          y = 56
        }
        pdf.text(line, margin, y)
        y += 12
      }
      y += 4
    }
    if (section.table) {
      autoTable(pdf, {
        head: [section.table.head],
        body: section.table.rows,
        startY: y,
        margin: { left: margin, right: margin },
        styles: { fontSize: 7.5, cellPadding: 4, overflow: 'linebreak' },
        headStyles: { fillColor: [118, 43, 255], textColor: 255 },
        alternateRowStyles: { fillColor: [245, 243, 255] },
      })
      y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22
    } else y += 8
  }

  const pages = pdf.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i)
    pdf.setFontSize(7.5)
    pdf.setTextColor(130, 130, 145)
    pdf.text(`TraceMind AI prototype · ${doc.subtitle} · Page ${i} of ${pages}`, margin, pdf.internal.pageSize.getHeight() - 20)
  }
  pdf.save(filename)
}
