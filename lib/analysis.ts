import type { EvidenceEvent, Finding, Severity } from './types'

const SEVERITY_RANK: Record<Severity, number> = { Low: 1, Medium: 2, High: 3, Critical: 4 }
export const severityRank = (s?: Severity) => (s ? SEVERITY_RANK[s] : 0)

const SENSITIVE_EVENTS = new Set(['data_export', 'file_download', 'privilege_change', 'privilege_escalation', 'delete', 'bulk_delete'])
const FAILED_WINDOW_MS = 10 * 60 * 1000
const FAILED_THRESHOLD = 3
const SUSPICIOUS_FOLLOWUP_MS = 2 * 60 * 60 * 1000

export function isPrivateIp(ip: string) {
  return /^(10\.|192\.168\.|127\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
}

const t = (e: EvidenceEvent) => new Date(e.timestamp).getTime()
const byTime = (a: EvidenceEvent, b: EvidenceEvent) => t(a) - t(b)
const isLogin = (e: EvidenceEvent) => /^(login|logon|sign_?in|authentication|auth)$/.test(e.eventType)

function makeFinding(
  investigationId: string,
  partial: Omit<Finding, 'id' | 'investigationId' | 'evidenceIds'>,
  events: EvidenceEvent[],
): Finding {
  return {
    ...partial,
    id: `${partial.rule}:${partial.entity}:${partial.eventIds[0]}`,
    investigationId,
    evidenceIds: Array.from(new Set(events.filter((e) => partial.eventIds.includes(e.id)).map((e) => e.evidenceId))),
  }
}

function fmtTime(iso: string) {
  return new Date(iso).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
}

export function detectAnomalies(investigationId: string, input: EvidenceEvent[]): Finding[] {
  const events = [...input].sort(byTime)
  const findings: Finding[] = []

  // A. Repeated failed logins per account, grouped into bursts
  const byAccount = new Map<string, EvidenceEvent[]>()
  for (const e of events) {
    if (!e.username) continue
    if (!byAccount.has(e.username)) byAccount.set(e.username, [])
    byAccount.get(e.username)!.push(e)
  }
  for (const [account, list] of byAccount) {
    const failures = list.filter((e) => isLogin(e) && e.status === 'failure')
    let i = 0
    while (i < failures.length) {
      let j = i
      while (j + 1 < failures.length && t(failures[j + 1]) - t(failures[i]) <= FAILED_WINDOW_MS) j++
      const burst = failures.slice(i, j + 1)
      if (burst.length >= FAILED_THRESHOLD) {
        const last = burst[burst.length - 1]
        const ips = new Set(burst.map((e) => e.sourceIp).filter(Boolean))
        const success = list.find(
          (e) => isLogin(e) && e.status === 'success' && t(e) > t(last) && t(e) - t(last) <= 30 * 60 * 1000 && (!e.sourceIp || ips.has(e.sourceIp)),
        )
        const ids = [...burst.map((e) => e.id), ...(success ? [success.id] : [])]
        findings.push(
          makeFinding(
            investigationId,
            {
              rule: 'failed-logins',
              title: `${burst.length} failed sign-ins for ${account}`,
              entity: account,
              entityType: 'account',
              timestamp: burst[0].timestamp,
              severity: success || burst.length >= 5 ? 'High' : 'Medium',
              reason: `${burst.length} failed authentication attempts within ${Math.round((t(last) - t(burst[0])) / 60000) || 1} minute(s) from ${[...ips].join(', ') || 'unknown source'}.${
                success ? ` A successful sign-in from the same source followed at ${fmtTime(success.timestamp)} (${success.id}).` : ''
              }`,
              eventIds: ids,
            },
            events,
          ),
        )
        i = j + 1
      } else i++
    }
  }

  // B. Unfamiliar IP: successful activity from an address with no prior successful history for an established account
  const unfamiliar = new Map<string, Finding>()
  for (const [account, list] of byAccount) {
    for (let k = 0; k < list.length; k++) {
      const e = list[k]
      if (!e.sourceIp || e.status === 'failure' || !isLogin(e)) continue
      const prior = list.slice(0, k).filter((p) => p.status !== 'failure')
      if (prior.length < 3) continue
      const known = prior.filter((p) => p.sourceIp === e.sourceIp).length
      if (known > 0) continue
      const key = `${account}|${e.sourceIp}`
      if (unfamiliar.has(key)) continue
      const external = !isPrivateIp(e.sourceIp)
      unfamiliar.set(
        key,
        makeFinding(
          investigationId,
          {
            rule: 'unfamiliar-ip',
            title: `${account} signed in from unfamiliar address`,
            entity: e.sourceIp,
            entityType: 'ip',
            timestamp: e.timestamp,
            severity: external ? 'High' : 'Medium',
            reason: `${e.sourceIp} has no prior successful activity for ${account}, which had ${prior.length} earlier successful events from ${[...new Set(prior.map((p) => p.sourceIp).filter(Boolean))].join(', ')}.${
              external ? ' The address is outside private (RFC 1918) ranges.' : ''
            }`,
            eventIds: [e.id],
          },
          events,
        ),
      )
    }
  }
  findings.push(...unfamiliar.values())

  // C. Unusual login times (00:00–05:00 UTC)
  for (const [account, list] of byAccount) {
    const logins = list.filter((e) => isLogin(e) && e.status !== 'failure')
    const offHours = logins.filter((e) => new Date(e.timestamp).getUTCHours() < 5)
    for (const e of offHours) {
      const pattern = offHours.length - 1
      findings.push(
        makeFinding(
          investigationId,
          {
            rule: 'unusual-time',
            title: `Off-hours sign-in by ${account}`,
            entity: account,
            entityType: 'account',
            timestamp: e.timestamp,
            severity: pattern >= 2 ? 'Low' : 'Medium',
            reason: `Successful sign-in at ${fmtTime(e.timestamp)}, outside the 05:00–24:00 UTC window.${
              pattern >= 2
                ? ` The account has ${pattern} other off-hours sign-ins, consistent with a scheduled pattern.`
                : ` ${logins.length - offHours.length} of this account's ${logins.length} successful sign-ins occurred during regular hours.`
            }`,
            eventIds: [e.id],
          },
          events,
        ),
      )
    }
  }

  // D. Shared IP usage across accounts
  const byIp = new Map<string, EvidenceEvent[]>()
  for (const e of events) {
    if (!e.sourceIp || !e.username) continue
    if (!byIp.has(e.sourceIp)) byIp.set(e.sourceIp, [])
    byIp.get(e.sourceIp)!.push(e)
  }
  for (const [ip, list] of byIp) {
    const accounts = [...new Set(list.map((e) => e.username!))]
    if (accounts.length < 2) continue
    findings.push(
      makeFinding(
        investigationId,
        {
          rule: 'shared-ip',
          title: `${accounts.length} accounts used ${ip}`,
          entity: ip,
          entityType: 'ip',
          timestamp: list[0].timestamp,
          severity: accounts.length >= 3 || !isPrivateIp(ip) ? 'High' : 'Medium',
          reason: `Accounts ${accounts.join(', ')} generated ${list.length} events from the same source address.`,
          eventIds: list.map((e) => e.id),
        },
        events,
      ),
    )
  }

  // E. Network spikes: transfer volume far above the case median
  const transfers = events.filter((e) => typeof e.bytes === 'number' && e.bytes > 0)
  if (transfers.length >= 3) {
    const sorted = transfers.map((e) => e.bytes!).sort((a, b) => a - b)
    const median = sorted[Math.floor(sorted.length / 2)]
    for (const e of transfers) {
      if (e.bytes! > median * 5 && e.bytes! > 50 * 1024 * 1024) {
        findings.push(
          makeFinding(
            investigationId,
            {
              rule: 'network-spike',
              title: `Transfer spike of ${formatBytes(e.bytes!)}`,
              entity: e.sourceIp ?? e.username ?? 'unknown',
              entityType: e.sourceIp ? 'ip' : 'account',
              timestamp: e.timestamp,
              severity: e.bytes! > median * 100 ? 'High' : 'Medium',
              reason: `${formatBytes(e.bytes!)} transferred${e.destIp ? ` to ${e.destIp}` : ''}, ${Math.round(e.bytes! / median).toLocaleString()}× the median transfer (${formatBytes(median)}) across ${transfers.length} transfer events in this case.`,
              eventIds: [e.id],
            },
            events,
          ),
        )
      }
    }
  }

  // F. Abnormal user activity: sensitive actions soon after anomalous authentication
  const authAnomalies = findings.filter((f) => f.rule === 'failed-logins' || f.rule === 'unfamiliar-ip')
  for (const [account, list] of byAccount) {
    const anchors = authAnomalies
      .filter((f) => f.entity === account || list.some((e) => f.eventIds.includes(e.id)))
      .map((f) => new Date(f.timestamp).getTime())
    if (!anchors.length) continue
    const sensitive = list.filter(
      (e) => SENSITIVE_EVENTS.has(e.eventType) && anchors.some((a) => t(e) >= a && t(e) - a <= SUSPICIOUS_FOLLOWUP_MS),
    )
    if (!sensitive.length) continue
    findings.push(
      makeFinding(
        investigationId,
        {
          rule: 'abnormal-activity',
          title: `Sensitive actions by ${account} after anomalous sign-in`,
          entity: account,
          entityType: 'account',
          timestamp: sensitive[0].timestamp,
          severity: sensitive.length >= 2 ? 'High' : 'Medium',
          reason: `${sensitive.length} sensitive action(s) (${[...new Set(sensitive.map((e) => e.eventType))].join(', ')}) occurred within 2 hours of an authentication anomaly for this account.`,
          eventIds: sensitive.map((e) => e.id),
        },
        events,
      ),
    )
  }

  return findings.sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || a.timestamp.localeCompare(b.timestamp))
}

export function eventRisk(eventId: string, findings: Finding[]): Severity | undefined {
  let best: Severity | undefined
  for (const f of findings) {
    if (f.eventIds.includes(eventId) && severityRank(f.severity) > severityRank(best)) best = f.severity
  }
  return best
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = bytes / 1024
  let u = 0
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024
    u++
  }
  return `${v.toFixed(v >= 10 ? 0 : 1)} ${units[u]}`
}

export const RULE_LABELS: Record<Finding['rule'], string> = {
  'failed-logins': 'Repeated failed logins',
  'unfamiliar-ip': 'Unfamiliar IP address',
  'unusual-time': 'Unusual login time',
  'shared-ip': 'Shared IP usage',
  'network-spike': 'Network spike',
  'abnormal-activity': 'Abnormal user activity',
}
