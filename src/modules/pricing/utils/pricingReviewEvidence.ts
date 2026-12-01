// Presentation only. The original evidence and IDs remain unchanged in storage.
export type ReviewChange = {
  field: string
  label: string
  action: 'Agregar' | 'Modificar' | 'Eliminar'
  original: string
  requested: string
  difference: string
  reason: string
  currencyCode: string
  category: string
  unit: string
  quantity: number | null
  supplier: string
}
export interface ReviewEvidence { revision: number | null; rows: ReviewChange[]; structured: boolean }
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const empty = (value: string) => !value || value === '—'
export const isUuid = (value: string) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.trim())
export const isWarehouseField = (field: string) => /^(bodega|almac[eé]n(?: de origen)?|whs(?: global)?|warehouse(?:id)?)$/i.test(field.trim())
export function warehouseLabel(value: string | null | undefined, labels: Record<string, string>) {
  const raw = value?.trim() || ''
  return !raw || raw === '—' ? '—' : isUuid(raw) ? labels[raw.toLowerCase()] || 'WHS no identificado' : raw
}
function makeRow(raw: Record<string, unknown>, cost: Record<string, unknown>): ReviewChange {
  const field = text(raw.Field), label = text(raw.Label)
  const original = text(raw.Quoted), current = text(raw.Current)
  const detail = field.startsWith('cost:') ? /^(.*) \(diferencia ([+-]?[\d.]+); motivo: ([\s\S]*)\)$/.exec(current) : null
  return { field, label, action: empty(original) ? 'Agregar' : empty(current) ? 'Eliminar' : 'Modificar',
    original, requested: detail?.[1] ?? current, difference: detail?.[2] ?? '', reason: detail?.[3] ?? '',
    currencyCode: text(cost.CurrencyCode) || text(cost.CurrencyName), category: text(cost.CostDetailType),
    unit: text(cost.ChargeBasis), quantity: typeof cost.Quantity === 'number' ? cost.Quantity : null, supplier: text(cost.SupplierName) }
}
export function parseReviewEvidence(json: string | null | undefined): ReviewEvidence {
  try {
    const value = record(JSON.parse(json || 'null'))
    if (value.schemaVersion !== 1 || typeof value.commercialRevision !== 'number' ||
        !Number.isInteger(value.commercialRevision) || value.commercialRevision < 1 || !Array.isArray(value.rows))
      return { revision: null, rows: [], structured: false }
    const costMap = new Map<string, Record<string, unknown>>()
    if (Array.isArray(value.costs)) for (const item of value.costs) {
      const cost = record(item)
      if (text(cost.lineId)) costMap.set(text(cost.lineId), cost)
    }
    const rows = value.rows.map(record)
    if (rows.some(row => row.Status !== 'CHANGED' || !text(row.Field) || !text(row.Label)))
      return { revision: null, rows: [], structured: false }
    return { revision: value.commercialRevision, structured: true,
      rows: rows.map(row => makeRow(row, costMap.get(text(row.Field).slice(5)) || {})) }
  } catch { return { revision: null, rows: [], structured: false } }
}
export function costDisplay(value: string, currencyCode: string, labels: Record<string, string>) {
  const code = currencyCode.trim()
  const currency = labels[code.toLowerCase()] || (/^[A-Z]{3}$/.test(code) ? code : '')
  if (!currency) return value.replace(/^Moneda registrada(?=\s)/, 'Moneda no identificada')
  const amount = /(?:^|\s)([+-]?\d+(?:\.\d+)?)$/.exec(value)?.[1]
  return amount === undefined ? value : currency + ' ' + amount
}


// Read-only fallback for the exact legacy cost summary format. Do not guess
// values from arbitrary comments or treat this as structured historical evidence.
export function parseLegacyReviewCosts(summary: string | null | undefined): ReviewChange[] {
  const prefix = 'Diferencias entre QUO aceptada y trámite: '
  if (!summary?.startsWith(prefix)) return []
  const body = summary.slice(prefix.length).split('. Observación:', 1)[0] ?? ''
  const chunks = body.split(/;\s*(?=Costo · )/)
  const rows: ReviewChange[] = []
  for (const [index, chunk] of chunks.entries()) {
    const match = /^Costo · ([^:;\r\n]+): (Moneda registrada [+-]?\d+(?:\.\d+)?) → (Moneda registrada [+-]?\d+(?:\.\d+)?) \(diferencia ([+-]?\d+(?:\.\d+)?); motivo: ([^()\r\n;]*)\)\.?$/.exec(chunk.trim())
    if (!match) return []
    const [, label = '', original = '', requested = '', difference = '', reason = ''] = match
    const before = Number(original.slice('Moneda registrada '.length))
    const after = Number(requested.slice('Moneda registrada '.length))
    if (!Number.isFinite(before) || !Number.isFinite(after) || Math.abs(after - before - Number(difference)) > 0.000001) return []
    rows.push({ field: 'cost:legacy:' + index, label: 'Costo · ' + label, action: 'Modificar',
      original, requested, difference, reason, currencyCode: '', category: '', unit: '', quantity: null, supplier: '' })
  }
  return rows
}


// Restore currency/revision from the uniquely matching immutable accepted quote
// history. Never use the current rate's currency or an assumed default.
export function recoverLegacyCostEvidence(rows: ReviewChange[], revisions: { revisionNumber: number; status: string; snapshotJson: string }[], labels: Record<string, string>): ReviewEvidence {
  const unknown = { revision: null, rows, structured: false }
  if (!rows.length) return unknown
  const matches: ReviewEvidence[] = []
  for (const revision of revisions) {
    if (revision.status.toLowerCase() !== 'acceptedbyclient') continue
    try {
      const snapshot = record(JSON.parse(revision.snapshotJson))
      if (!Array.isArray(snapshot.Details)) continue
      const details = snapshot.Details.map(record)
      const resolved = rows.map(row => {
        const name = row.label.replace(/^Costo · /, '')
        const before = Number(row.original.replace(/^Moneda registrada /, ''))
        const candidates = details.filter(d => text(d.Name) === name && typeof d.CostAmount === 'number' &&
          typeof d.Quantity === 'number' && d.CostAmount * d.Quantity === before)
        if (candidates.length !== 1) return null
        const d = candidates[0]!
        const currencies = new Set([d.CurrencyCode, d.CurrencyId, d.CurrencyName].map(text).filter(Boolean)
          .map(value => labels[value.toLowerCase()] || (/^[A-Z]{3}$/.test(value) ? value : '')).filter(Boolean))
        if (currencies.size !== 1 || !isUuid(text(d.Id))) return null
        return { ...row, field: 'cost:' + text(d.Id), currencyCode: [...currencies][0]! }
      })
      if (resolved.some(row => row === null)) continue
      const recovered = resolved.filter((row): row is ReviewChange => row !== null)
      if (new Set(recovered.map(row => row.field)).size !== rows.length) continue
      matches.push({ revision: revision.revisionNumber, rows: recovered, structured: false })
    } catch { /* malformed history is not evidence */ }
  }
  return matches.length === 1 ? matches[0]! : unknown
}
