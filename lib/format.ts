export function formatDateTime(iso: string, mode: 'UTC' | 'Local' = 'UTC') {
  const d = new Date(iso)
  if (mode === 'UTC') return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' })
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export function formatTime(iso: string) {
  return new Date(iso).toISOString().slice(11, 19)
}

export function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const abs = Math.abs(diff)
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60_000, 'second'],
    [3_600_000, 'minute'],
    [86_400_000, 'hour'],
    [2_592_000_000, 'day'],
    [31_536_000_000, 'month'],
    [Infinity, 'year'],
  ]
  const div: Record<string, number> = { second: 1000, minute: 60_000, hour: 3_600_000, day: 86_400_000, month: 2_592_000_000, year: 31_536_000_000 }
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  for (const [limit, unit] of units) {
    if (abs < limit) return rtf.format(-Math.round(diff / div[unit]), unit)
  }
  return formatDate(iso)
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}
