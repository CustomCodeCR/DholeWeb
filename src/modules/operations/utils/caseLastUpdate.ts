const costaRicaClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Costa_Rica',
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23',
})

/** Format the backend UTC clock without relying on the device time zone. */
export function formatCaseLastUpdate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return '—'
  const parts = Object.fromEntries(costaRicaClock.formatToParts(date).map(p => [p.type, p.value]))
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`
}
