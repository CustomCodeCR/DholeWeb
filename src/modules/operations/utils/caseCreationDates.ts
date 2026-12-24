export type CreationPeriod = '' | 'today' | 'yesterday' | 'week' | 'previousWeek' | 'month' | 'previousMonth' | 'last7' | 'last30' | 'specific' | 'range'

/** Calendar dates, not elapsed hours; Monday starts the Costa Rican business week. */
export function creationDateRange(period: CreationPeriod, from: string, to: string, now = new Date()): { createdFrom?: string; createdTo?: string } | null {
  const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit' })
  const parts = Object.fromEntries(businessDate.formatToParts(now).map(p => [p.type, p.value]))
  const day = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)))
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const offset = (days: number) => new Date(day.getTime() + days * 86400000)
  const monday = -(day.getUTCDay() + 6) % 7
  const month = (delta: number, date = 1) => new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + delta, date))
  const pair = (a: Date, b: Date) => ({ createdFrom: iso(a), createdTo: iso(b) })
  switch (period) {
    case 'today': return pair(day, day)
    case 'yesterday': return pair(offset(-1), offset(-1))
    case 'week': return pair(offset(monday), offset(monday + 6))
    case 'previousWeek': return pair(offset(monday - 7), offset(monday - 1))
    case 'month': return pair(month(0), month(1, 0))
    case 'previousMonth': return pair(month(-1), month(0, 0))
    case 'last7': return pair(offset(-6), day)
    case 'last30': return pair(offset(-29), day)
    case 'specific': return from ? { createdFrom: from, createdTo: from } : null
    case 'range': return from && to && from <= to ? { createdFrom: from, createdTo: to } : null
    default: return {}
  }
}


/** Send local calendar dates independently; Operations converts them to half-open UTC ranges. */
export function caseDateRanges(createdFrom: string, createdTo: string, updatedFrom: string, updatedTo: string) {
  if ((createdFrom && createdTo && createdFrom > createdTo) || (updatedFrom && updatedTo && updatedFrom > updatedTo)) return null
  return { createdFrom: createdFrom || undefined, createdTo: createdTo || undefined,
    updatedFrom: updatedFrom || undefined, updatedTo: updatedTo || undefined }
}


/** Operational estimates are calendar dates, without local-time conversion. */
export function scheduleDateRanges(etdFrom: string, etdTo: string, etaFrom: string, etaTo: string) {
  if ((etdFrom && etdTo && etdFrom > etdTo) || (etaFrom && etaTo && etaFrom > etaTo)) return null
  return { etdFrom: etdFrom || undefined, etdTo: etdTo || undefined, etaFrom: etaFrom || undefined, etaTo: etaTo || undefined }
}
export function formatScheduleDate(value?: string | null) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('/') : 'Por definir'
}
