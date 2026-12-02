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
  additional?: { name: string; section: string; chargeBasis: string; pendingCost: boolean; currencyCode: string; totalCost: number | null; reason: string; catalogItemId?: string; detailType?: string }
}
export interface ReviewEvidence { revision: number | null; rows: ReviewChange[]; structured: boolean }
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const empty = (value: string) => !value || value === '—'
const weightKg = (value: string) => { const match = /^(\d+(?:\.\d+)?)\s+kg$/i.exec(value.trim()); return match ? Number(match[1]) : NaN }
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
  const extra = record(raw.Additional)
  const additional = text(extra.Name) && text(extra.Section) && text(extra.ChargeBasis) && typeof extra.PendingCost === 'boolean' ? {
    name: text(extra.Name), section: text(extra.Section), chargeBasis: text(extra.ChargeBasis), pendingCost: extra.PendingCost,
    currencyCode: text(extra.CurrencyCode), totalCost: typeof extra.TotalCost === 'number' ? extra.TotalCost : null, reason: text(extra.Reason),
    catalogItemId: text(extra.CatalogItemId) || undefined, detailType: text(extra.DetailType) || undefined
  } : undefined
  return { field, label, additional, action: empty(original) ? 'Agregar' : empty(current) ? 'Eliminar' : 'Modificar',
    original, requested: detail?.[1] ?? current, difference: detail?.[2] ?? (field === 'weightValue' && Number.isFinite(weightKg(original)) && Number.isFinite(weightKg(current)) ? `${weightKg(current) >= weightKg(original) ? '+' : ''}${Number((weightKg(current) - weightKg(original)).toFixed(4))} kg` : ''), reason: additional?.reason || detail?.[3] || '',
    currencyCode: additional?.currencyCode || text(cost.CurrencyCode) || text(cost.CurrencyName), category: additional?.section || text(cost.CostDetailType),
    unit: additional?.chargeBasis || text(cost.ChargeBasis), quantity: typeof cost.Quantity === 'number' ? cost.Quantity : null, supplier: text(cost.SupplierName) }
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


// Read the exact original quote, never the current one or an ambiguous revision.
export function operationsHandoffReference(
  revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined,
) {
  if (!revision || !rateId) return null
  const matching = revisions.filter(item => item.revisionNumber === revision)
  if (matching.length !== 1) return null
  try {
    const snapshot = record(JSON.parse(matching[0]!.snapshotJson))
    if (text(snapshot.Id).toLowerCase() !== rateId.toLowerCase() || snapshot.RevisionNumber !== revision) return null
    const modes: Record<string, string> = { '1': 'FCL', '2': 'LCL', '3': 'FTL', '4': 'LTL', '5': 'Air', '6': 'AirConsol' }
    const shipmentMode = modes[String(snapshot.ShipmentMode)] || text(snapshot.ShipmentMode).toUpperCase()
    const parseArray = (value: unknown): unknown[] => {
      try {
        const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value
        return Array.isArray(parsed) ? parsed : []
      } catch { return [] }
    }
    const pick = (key: string) => snapshot[key] ?? undefined
    return {
      snapshot: {
        form: {
          shipmentMode, equipmentType: pick('ContainerTypeName'), equipmentQuantity: pick('ContainerQuantity'),
          incotermCode: text(snapshot.IncotermName) || pick('IncotermCode'), pickupAddress: pick('PickupAddress'), warehouseId: pick('WarehouseId'),
          cargoPackages: pick('TotalPackages'), cargoPallets: pick('TotalPallets'), cargoWeightKg: pick('TotalWeightKg'),
          cargoValue: pick('CargoValue'), storageDays: pick('StorageDays'),
        } as Record<string, unknown>,
        context: {}, sellerContext: {}, pickupLocations: parseArray(snapshot.PickupLocationsJson),
        documents: [] as { id: string; categoryLabel: string; fileName: string; sizeInBytes: number }[],
        clientName: text(snapshot.ClientName), executiveName: text(snapshot.ExecutiveName),
        originName: text(snapshot.PolName), destinationName: text(snapshot.PoeName),
        poeName: text(snapshot.PoeName), podName: text(snapshot.PodName), priority: '',
      },
      equipmentLabel: text(snapshot.ContainerTypeName), incotermLabel: text(snapshot.IncotermName) || text(snapshot.IncotermCode),
      serviceLabels: parseArray(snapshot.Services).map(item => text(record(item).ServiceName)).filter(Boolean).join(', '),
      isLand: ['FTL', 'LTL'].includes(shipmentMode),
    }
  } catch { return null }
}

export type OperationsCostDraftChange = {
  detailId: string; currencyId: string; quantity: number; originalUnitCost: number; requestedUnitCost: number
  additionalKind?: 'pickup' | 'redestino' | 'anticipado' | 'overweight'; currencyIso?: string
  additional?: NonNullable<ReviewChange['additional']>
}
// Only apply an entire cost-only proposal verified against its exact original revision.
export function buildOperationsCostDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined, labels: Record<string, string>,
): OperationsCostDraftChange[] {
  if (!rows.length || !operationsHandoffReference(revisions, revision, rateId)) return []
  try {
    const source = revisions.find(item => item.revisionNumber === revision)!
    const snapshot = record(JSON.parse(source.snapshotJson))
    if (!Array.isArray(snapshot.Details)) return []
    const details = snapshot.Details.map(record)
    const iso = (value: string) => labels[value.toLowerCase()] || (/^[A-Z]{3}$/.test(value) ? value : '')
    const amount = (value: string) => {
      const match = /(?:^|\s)(\d+(?:\.\d+)?)$/.exec(value)
      return match ? Number(match[1]) : NaN
    }
    const result: OperationsCostDraftChange[] = []
    for (const row of rows) {
      const detailId = row.field.startsWith('cost:') ? row.field.slice(5) : ''
      if (row.additional) {
        const extra = row.additional
        if ((extra.catalogItemId && (!isUuid(extra.catalogItemId) || !extra.detailType)) || !isUuid(detailId) || row.action !== 'Agregar' || details.some(d => text(d.Id).toLowerCase() === detailId.toLowerCase()) ||
          result.some(x => x.detailId === detailId) || !['pickup_origin','origin_charges','international_freight','destination_charges','delivery_destination'].includes(extra.section) ||
          !['PerShipment','PerService','PerContainer','PerTruck','PerTeu','PerPickup','PerCbm','PerChargeableCbm','PerCft','PerChargeableCft','PerKg','PerLb','Per100Kg','PerTon','PerPallet','PerPackage','PerDocument'].includes(extra.chargeBasis)) return []
        const currencies = Object.entries(labels).filter(([id, value]) => isUuid(id) && value === extra.currencyCode)
        if (extra.pendingCost ? (extra.totalCost !== null || !!extra.currencyCode) :
          (currencies.length !== 1 || extra.totalCost === null || !Number.isFinite(extra.totalCost) || extra.totalCost <= 0 || Number(row.difference) !== extra.totalCost)) return []
        result.push({ detailId, currencyId: extra.pendingCost ? '' : currencies[0]![0], currencyIso: extra.currencyCode,
          quantity: 1, originalUnitCost: 0, requestedUnitCost: extra.totalCost ?? 0, additional: extra })
        continue
      }
      const extraKind = /^(pickup|redestino|anticipado|overweight):unquoted$/.exec(detailId)?.[1] as OperationsCostDraftChange['additionalKind']
      if (extraKind && row.action === 'Agregar') {
        const match = /^([A-Z]{3})\s+(\d+(?:\.\d+)?)$/.exec(row.requested)
        const requested = match ? Number(match[2]) : NaN
        const currencies = Object.entries(labels).filter(([id, value]) => isUuid(id) && value === match?.[1])
        if (currencies.length !== 1 || !Number.isFinite(requested) || requested <= 0 ||
          Number(row.difference) !== requested || result.some(x => x.detailId === detailId)) return []
        result.push({ detailId, currencyId: currencies[0]![0], currencyIso: match![1], quantity: 1,
          originalUnitCost: 0, requestedUnitCost: requested, additionalKind: extraKind })
        continue
      }
      if (!isUuid(detailId) || row.action !== 'Modificar' || result.some(x => x.detailId.toLowerCase() === detailId.toLowerCase())) return []
      const matching = details.filter(d => text(d.Id).toLowerCase() === detailId.toLowerCase())
      if (matching.length !== 1) return []
      const d = matching[0]!
      const currencyId = text(d.CurrencyId)
      const currencies = new Set([d.CurrencyCode, d.CurrencyId, d.CurrencyName].map(text).map(iso).filter(Boolean))
      const currency = iso(row.currencyCode)
      if (!isUuid(currencyId) || !currency || currencies.size !== 1 || !currencies.has(currency)) return []
      const quantity = d.Quantity, originalUnitCost = d.CostAmount
      const before = amount(row.original), after = amount(row.requested), delta = Number(row.difference)
      if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0 ||
          typeof originalUnitCost !== 'number' || !Number.isFinite(originalUnitCost) || originalUnitCost < 0 ||
          !Number.isFinite(before) || !Number.isFinite(after) || !Number.isFinite(delta) ||
          (row.quantity !== null && row.quantity !== quantity) ||
          Math.abs(originalUnitCost * quantity - before) > 0.000001 ||
          !row.difference || Math.abs(after - before - delta) > 0.000001) return []
      const requestedUnitCost = Math.round(after / quantity * 10000) / 10000
      if (Math.abs(requestedUnitCost * quantity - after) > 0.000001) return []
      result.push({ detailId, currencyId, quantity, originalUnitCost, requestedUnitCost })
    }
    return result
  } catch { return [] }
}

export type OperationsWeightDraftChange = { originalWeightKg: number; requestedWeightKg: number }
export function buildOperationsWeightDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined,
): OperationsWeightDraftChange | null {
  const changes = rows.filter(row => row.field === 'weightValue')
  if (changes.length !== 1 || changes[0]!.action !== 'Modificar') return null
  const original = operationsHandoffReference(revisions, revision, rateId)
  const before = weightKg(changes[0]!.original)
  const after = weightKg(changes[0]!.requested)
  const stored = original?.snapshot.form.cargoWeightKg
  if (typeof stored !== 'number' || !Number.isFinite(before) || !Number.isFinite(after) ||
      after <= 0 || Math.abs(stored - before) > 0.0001) return null
  return { originalWeightKg: before, requestedWeightKg: after }
}
