import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import type { ReportDocument } from '@/lib/report'

const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN = 40
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2

const INK = rgb(0.14, 0.14, 0.2)
const MUTED = rgb(0.5, 0.5, 0.57)
const VIOLET = rgb(0.46, 0.17, 1)
const WHITE = rgb(1, 1, 1)
const HEADER_BG = rgb(0.043, 0.063, 0.125)
const ROW_ALT = rgb(0.96, 0.95, 1)

/** Maps characters that the standard PDF fonts cannot encode. */
function safe(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/\t/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = []
  for (const raw of safe(text).split(/\r?\n/)) {
    if (!raw) {
      lines.push('')
      continue
    }
    let current = ''
    for (const word of raw.split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate
        continue
      }
      if (current) lines.push(current)
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word
        continue
      }
      let chunk = ''
      for (const char of word) {
        if (font.widthOfTextAtSize(chunk + char, size) > maxWidth) {
          if (chunk) lines.push(chunk)
          chunk = char
        } else {
          chunk += char
        }
      }
      current = chunk
    }
    if (current) lines.push(current)
  }
  return lines.length ? lines : ['']
}

export async function renderReportPdf(doc: ReportDocument): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const body = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)

  pdf.setTitle(doc.title)
  pdf.setSubject(doc.subtitle)
  pdf.setAuthor('TraceMind AI')
  pdf.setCreator('TraceMind AI')
  pdf.setProducer('TraceMind AI')
  pdf.setCreationDate(new Date(doc.generatedAt))

  const pages: PDFPage[] = []
  let page!: PDFPage
  let y = 0

  const addPage = () => {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT])
    pages.push(page)
    y = PAGE_HEIGHT - MARGIN
  }

  const ensure = (space: number) => {
    if (y - space < MARGIN + 24) addPage()
  }

  const text = (
    value: string,
    font: PDFFont,
    size: number,
    color = INK,
    lineHeight = size * 1.35,
    x = MARGIN,
    maxWidth = CONTENT_WIDTH,
  ) => {
    for (const line of wrap(value, font, size, maxWidth)) {
      ensure(lineHeight)
      if (line) page.drawText(line, { x, y: y - size, size, font, color })
      y -= lineHeight
    }
  }

  const drawHeaderRow = (head: string[]) => {
    const fontSize = 7.5
    const lineHeight = 9
    const pad = 4
    const colWidth = CONTENT_WIDTH / head.length
    const cells = head.map((cell) => wrap(cell, bold, fontSize, colWidth - pad * 2))
    const height = Math.max(...cells.map((lines) => lines.length)) * lineHeight + pad * 2
    ensure(height + 20)
    page.drawRectangle({ x: MARGIN, y: y - height, width: CONTENT_WIDTH, height, color: VIOLET })
    cells.forEach((lines, index) => {
      const x = MARGIN + index * colWidth + pad
      lines.forEach((line, lineIndex) => {
        page.drawText(line, {
          x,
          y: y - pad - fontSize - lineIndex * lineHeight,
          size: fontSize,
          font: bold,
          color: WHITE,
        })
      })
    })
    y -= height
  }

  const drawTable = (head: string[], rows: string[][]) => {
    if (!head.length) return
    const fontSize = 7.5
    const lineHeight = 9
    const pad = 4
    const colWidth = CONTENT_WIDTH / head.length
    const cellLines = (value: string) =>
      wrap(value, body, fontSize, colWidth - pad * 2).slice(0, 30)

    drawHeaderRow(head)
    rows.forEach((row, rowIndex) => {
      const cells = row.map(cellLines)
      const height = Math.max(1, ...cells.map((lines) => lines.length)) * lineHeight + pad * 2
      if (height > y - MARGIN - 24) {
        addPage()
        drawHeaderRow(head)
      }
      if (rowIndex % 2 === 1) {
        page.drawRectangle({ x: MARGIN, y: y - height, width: CONTENT_WIDTH, height, color: ROW_ALT })
      }
      cells.forEach((lines, index) => {
        const x = MARGIN + index * colWidth + pad
        lines.forEach((line, lineIndex) => {
          page.drawText(line, {
            x,
            y: y - pad - fontSize - lineIndex * lineHeight,
            size: fontSize,
            font: body,
            color: INK,
          })
        })
      })
      y -= height
      page.drawLine({
        start: { x: MARGIN, y },
        end: { x: MARGIN + CONTENT_WIDTH, y },
        thickness: 0.4,
        color: rgb(0.85, 0.85, 0.9),
      })
    })
    y -= 12
  }

  // First page header band.
  addPage()
  page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 92, width: PAGE_WIDTH, height: 92, color: HEADER_BG })
  page.drawText('TraceMind AI', { x: MARGIN, y: PAGE_HEIGHT - 52, size: 20, font: bold, color: rgb(0.96, 0.95, 1) })
  page.drawText(safe(doc.title), { x: MARGIN, y: PAGE_HEIGHT - 70, size: 11, font: body, color: rgb(0.9, 0.89, 0.96) })
  page.drawText(safe(`${doc.subtitle}  -  Generated ${doc.generatedAt}`), {
    x: MARGIN,
    y: PAGE_HEIGHT - 84,
    size: 8.5,
    font: body,
    color: rgb(0.65, 0.68, 0.77),
  })
  y = PAGE_HEIGHT - 118

  if (doc.isDemo) {
    text('SYNTHETIC DEMONSTRATION DATA - not derived from a real incident.', body, 8.5, rgb(0.71, 0.47, 0.08), 14)
    y -= 4
  }

  for (const section of doc.sections) {
    ensure(40)
    y -= 6
    text(section.title, bold, 12, VIOLET, 16)
    y -= 2
    for (const paragraph of section.paragraphs ?? []) {
      text(paragraph, body, 9, INK, 12.5)
      y -= 3
    }
    if (section.table) drawTable(section.table.head, section.table.rows)
    y -= 8
  }

  const total = pages.length
  pages.forEach((p, index) => {
    const label = safe(`TraceMind AI  -  ${doc.subtitle}  -  Page ${index + 1} of ${total}`)
    p.drawText(label, {
      x: MARGIN,
      y: 20,
      size: 7,
      font: body,
      color: MUTED,
    })
  })

  return pdf.save()
}
