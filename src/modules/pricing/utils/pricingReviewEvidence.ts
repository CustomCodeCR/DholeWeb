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
  catalogChange?: { originalId: string; requestedId: string }
  additionalCost?: { sourceCostId: string; description: string; unitCost: number; area: string }
  confirmedCostIds?: string[]
  confirmedPickupAddress?: string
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
  const catalog = record(raw.CatalogChange)
  const originalId = text(catalog.OriginalId), requestedId = text(catalog.RequestedId)
  const sourceCostId = text(raw.SourceCostId), description = text(cost.Description)
  const confirmedCostIds = Array.isArray(raw.ConfirmedCostIds) ? raw.ConfirmedCostIds.map(text).filter(isUuid) : []
  return { ...(isUuid(originalId) && isUuid(requestedId) ? { catalogChange: { originalId, requestedId } } : {}),
    ...(raw.AdditionalCost && isUuid(sourceCostId) && description && typeof cost.UnitCost === 'number'
      ? { additionalCost: { sourceCostId, description, unitCost: cost.UnitCost, area: text(cost.Area) } } : {}),
    ...(confirmedCostIds.length ? { confirmedCostIds } : {}),
    ...(field === 'incoterm' && text(raw.ConfirmedPickupAddress) ? { confirmedPickupAddress: text(raw.ConfirmedPickupAddress) } : {}),
    field, label, action: empty(original) ? 'Agregar' : empty(current) ? 'Eliminar' : 'Modificar',
    original, requested: detail?.[1] ?? current, difference: detail?.[2] ?? (field === 'weightValue' && Number.isFinite(weightKg(original)) && Number.isFinite(weightKg(current)) ? `${weightKg(current) >= weightKg(original) ? '+' : ''}${Number((weightKg(current) - weightKg(original)).toFixed(4))} kg` : ''), reason: detail?.[3] ?? '',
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
      rows: rows.map(row => makeRow(row, row.AdditionalCost && text(row.Field).startsWith('cost:')
        ? record(row.AdditionalCost) : costMap.get(text(row.Field).slice(5)) || {})) }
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
    const shipmentMode = (modes[String(snapshot.ShipmentMode)] || text(snapshot.ShipmentMode)).toUpperCase()
    const parseArray = (value: unknown): unknown[] => {
      try {
        const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value
        return Array.isArray(parsed) ? parsed : []
      } catch { return [] }
    }
    const pick = (key: string) => snapshot[key] ?? undefined
    const containers = parseArray(snapshot.Containers).map(record).map(row => ({
      containerTypeId: row.ContainerTypeId, containerTypeCode: row.ContainerTypeCode,
      containerTypeName: row.ContainerTypeName, quantity: row.Quantity, unitWeightsKg: row.UnitWeightsKg,
    }))
    const cargo = parseArray(snapshot.CargoLinesJson).map(record)
    const first = cargo.length === 1 ? cargo[0]! : {}
    const value = (row: Record<string, unknown>, key: string) => row[key] ?? row[key[0]!.toUpperCase() + key.slice(1)]
    const cargoLines = cargo.flatMap(row => {
      const quantity = Number(value(row, 'packages') ?? value(row, 'pallets'))
      if (!Number.isSafeInteger(quantity) || quantity <= 0) return []
      return [{ quantity, description: value(row, 'description'), weightKg: value(row, 'weightKg'),
        length: value(row, 'lengthCm'), width: value(row, 'widthCm'), height: value(row, 'heightCm'),
        isStackable: value(row, 'isStackable') }]
    })
    const inland = (() => { try { return record(typeof snapshot.InlandServiceLocationsJson === 'string'
      ? JSON.parse(snapshot.InlandServiceLocationsJson) : snapshot.InlandServiceLocationsJson) } catch { return {} } })()
    const locations = (kind: 'pickup' | 'delivery') => {
      const plural = value(inland, kind === 'pickup' ? 'pickups' : 'deliveries')
      const single = value(inland, kind)
      return (Array.isArray(plural) ? plural : single ? [single] : []).map(record).map(row => ({
        address: value(row, 'address'), latitude: value(row, 'latitude'), longitude: value(row, 'longitude'),
        cargoCondition: value(row, 'cargoCondition'), billingParty: value(row, 'billingParty'),
      })).filter(row => text(row.address))
    }
    const pickup = locations('pickup'), delivery = locations('delivery')
    return {
      snapshot: {
        form: {
          shipmentMode, modality: ['FTL', 'LTL'].includes(shipmentMode) ? 'Land' : ['AIR', 'AIRCONSOL'].includes(shipmentMode) ? 'Air' : ['FCL', 'LCL'].includes(shipmentMode) ? 'Maritime' : undefined,
          equipmentType: pick('ContainerTypeName'), equipmentQuantity: pick('ContainerQuantity'),
          incotermCode: text(snapshot.IncotermName) || pick('IncotermCode'), pickupAddress: text(snapshot.PickupAddress) || (pickup.length === 1 ? pickup[0]?.address : undefined), warehouseId: pick('WarehouseId'),
          cargoPackages: pick('TotalPackages'), cargoPallets: pick('TotalPallets'), cargoWeightKg: pick('TotalWeightKg'),
          cargoValue: pick('CargoValue'), storageDays: pick('StorageDays'),
          cargoLengthCm: value(first, 'lengthCm'), cargoWidthCm: value(first, 'widthCm'), cargoHeightCm: value(first, 'heightCm'),
          inlandPickupLocation: pickup[0], inlandPickupLocations: pickup,
          inlandDeliveryLocation: delivery[0], inlandDeliveryLocations: delivery,
          loadDate: text(snapshot.ValidFrom).slice(0, 10),
          overweight: value(first, 'overweight'), dangerousCargo: value(first, 'dangerousCargo'),
          cargoDescription: parseArray(snapshot.CargoLinesJson).map(item => text(record(item).description) || text(record(item).Description)).filter(Boolean).join(' · '),
          serviceIds: parseArray(snapshot.Services).map(item => text(record(item).ServiceId)).filter(isUuid),
          serviceNames: parseArray(snapshot.Services).map(item => text(record(item).ServiceName)).filter(Boolean),
        } as Record<string, unknown>,
        context: { containers } as Record<string, unknown>,
        sellerContext: { cargoDimensionStorageUnit: 'cm', cargoVolumeUnit: 'CBM',
          physicalVolumeCbm: pick('TotalVolumeCbm'), consolidatedCargoLines: cargoLines.length === cargo.length ? cargoLines : [] } as Record<string, unknown>,
        pickupLocations: parseArray(snapshot.PickupLocationsJson),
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

// Read-only projection of the requested values, shared with the Sales handoff.
// Never persist these display values or infer catalog IDs from their labels.
export function projectOperationsHandoff(reference: NonNullable<ReturnType<typeof operationsHandoffReference>>, rows: ReviewChange[]) {
  const source = reference.snapshot
  const form = { ...source.form }, context = { ...source.context }, sellerContext = { ...source.sellerContext }
  const changes = new Map(rows.map(row => [row.field, row]))
  const requested = (field: string) => changes.get(field)?.requested
  const shipment = requested('shipmentType')?.trim().toUpperCase()
  if (shipment) {
    form.shipmentMode = shipment
    form.modality = ['FCL', 'LCL'].includes(shipment) ? 'Maritime' : ['FTL', 'LTL'].includes(shipment) ? 'Land' : ['AIR', 'AIRCONSOL'].includes(shipment) ? 'Air' : undefined
  }
  const transport = requested('transportType')?.toUpperCase()
  if (transport) form.modality = /^(MARITIME|OCEAN|SEA|MARITIMO|MARÍTIMO)$/.test(transport) ? 'Maritime'
    : /^(LAND|ROAD|GROUND|TERRESTRE)$/.test(transport) ? 'Land' : /^(AIR|AEREO|AÉREO)$/.test(transport) ? 'Air'
      : form.modality
  const equipmentLabel = requested('equipment') ?? reference.equipmentLabel
  if (changes.has('equipment') || shipment && shipment !== source.form.shipmentMode) {
    context.containers = []
    form.fclContainers = []
    form.equipmentType = changes.has('equipment') ? equipmentLabel : undefined
    const parts = equipmentLabel.split(',').map(part => /^(\d+)\s*×\s*\S/.exec(part.trim()))
    form.equipmentQuantity = changes.has('equipment') && parts.length && parts.every(Boolean)
      ? parts.reduce((sum, part) => sum + Number(part![1]), 0) : undefined
  }
  const measures: Record<string, [string, string]> = {
    packageCount: ['cargoPackages', 'bultos'], weightValue: ['cargoWeightKg', 'kg'],
    volumeValue: ['physicalVolumeCbm', 'CBM'], cargoLengthCm: ['cargoLengthCm', 'cm'],
    cargoWidthCm: ['cargoWidthCm', 'cm'], cargoHeightCm: ['cargoHeightCm', 'cm'],
  }
  for (const [key, [target, unit]] of Object.entries(measures)) {
    if (!changes.has(key)) continue
    const match = new RegExp('^([0-9]+(?:[.][0-9]+)?) ' + unit + '
  detailId: string; currencyId: string; quantity: number; originalUnitCost: number; requestedUnitCost: number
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

// Each existing line can be verified independently in a mixed request. Do not
// discard a valid amendment just because a different line is a new charge.
// Ambiguous duplicate IDs are never applied. Unresolved rows remain in the
// original request and still require commercial reconciliation.
export function buildVerifiedOperationsCostDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined, labels: Record<string, string>,
): OperationsCostDraftChange[] {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const key = row.field.toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return rows.flatMap(row => counts.get(row.field.toLowerCase()) === 1 && row.action === 'Modificar'
    ? buildOperationsCostDraft([row], revisions, revision, rateId, labels) : [])
}

export type OperationsFieldDraftChange = {
  field: 'pol' | 'poe' | 'pod' | 'warehouseId' | 'carrierReference' | 'agentReference' | 'incoterm' | 'cargoDescription' | 'packageCount' | 'overweight' | 'destinationAddress' | 'cargoLengthCm' | 'cargoWidthCm' | 'cargoHeightCm' | 'volumeValue' | `service:${string}`
  original: string; requested: string; catalogChange?: { originalId: string; requestedId: string }
}
export function buildOperationsFieldDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined,
): OperationsFieldDraftChange[] {
  if (!operationsHandoffReference(revisions, revision, rateId)) return []
  const catalogFields = new Set(['pol','poe','pod','warehouseId','carrierReference','agentReference'])
  const simpleFields = new Set(['incoterm','cargoDescription','packageCount','overweight'])
  const originalSnapshot = record(JSON.parse(revisions.find(item => item.revisionNumber === revision)!.snapshotJson))
  const parseStored = (value: unknown): unknown => {
    try { return typeof value === 'string' ? JSON.parse(value) : value } catch { return null }
  }
  const cargoRows = parseStored(originalSnapshot.CargoLinesJson)
  const dimensions: Record<string, string> = { cargoLengthCm: 'LengthCm', cargoWidthCm: 'WidthCm', cargoHeightCm: 'HeightCm' }
  const measurement = (value: string, unit: 'cm' | 'CBM') => {
    const match = new RegExp('^([0-9]+(?:[.][0-9]+)?) ' + unit + '$', 'i').exec(value)
    return match ? Number(match[1]) : NaN
  }
  const snapshotKeys: Record<string, string> = { pol:'PolId', poe:'PoeId', pod:'PodId', warehouseId:'WarehouseId', carrierReference:'CarrierId', agentReference:'AgentId' }
  return rows.flatMap(row => {
    if (row.field.startsWith('service:')) {
      const id = row.field.slice(8)
      if (row.action !== 'Agregar' || !isUuid(id) || !row.requested.trim() ||
          rows.filter(other => other.field.toLowerCase() === row.field.toLowerCase()).length !== 1 ||
          !Array.isArray(originalSnapshot.Services)) return []
      const existing = originalSnapshot.Services.map(record)
      if (existing.some(item => !isUuid(text(item.ServiceId)) || text(item.ServiceId).toLowerCase() === id.toLowerCase())) return []
      return [{ field: row.field as OperationsFieldDraftChange['field'], original: row.original, requested: row.requested }]
    }
    if (row.action !== 'Modificar' || rows.filter(other => other.field === row.field).length !== 1) return []
    if (catalogFields.has(row.field)) {
      if (!row.catalogChange || text(originalSnapshot[snapshotKeys[row.field]!]).toLowerCase() !== row.catalogChange.originalId.toLowerCase()) return []
    } else if (row.field in dimensions) {
      if (!Array.isArray(cargoRows) || cargoRows.length !== 1) return []
      const line = record(cargoRows[0])
      const key = dimensions[row.field]!
      const original = Number(line[key] ?? line[key[0]!.toLowerCase() + key.slice(1)])
      const requested = measurement(row.requested, 'cm'), before = measurement(row.original, 'cm')
      if (!(requested > 0) || !Number.isFinite(requested) || !Number.isFinite(original) ||
          !Number.isFinite(before) || Math.abs(original - before) > 0.00005) return []
    } else if (row.field === 'volumeValue') {
      const before = measurement(row.original, 'CBM'), after = measurement(row.requested, 'CBM')
      if (!Number.isFinite(before) || !Number.isFinite(after) || !Number.isFinite(Number(originalSnapshot.TotalVolumeCbm)) ||
          Math.abs(Number(originalSnapshot.TotalVolumeCbm) - before) > 0.00005) return []
    } else if (row.field === 'destinationAddress') {
      const inland = record(parseStored(originalSnapshot.InlandServiceLocationsJson))
      const deliveries = inland.deliveries ?? inland.Deliveries
      const point = Array.isArray(deliveries) ? (deliveries.length === 1 ? record(deliveries[0]) : {}) : record(inland.delivery ?? inland.Delivery)
      if (text(point.address ?? point.Address) !== row.original.trim() || !row.requested.trim()) return []
    } else if (!simpleFields.has(row.field) || (row.field === 'incoterm' && row.requested === 'EXW')) return []
    return [{ field: row.field as OperationsFieldDraftChange['field'], original: row.original, requested: row.requested,
      ...(row.catalogChange ? { catalogChange: row.catalogChange } : {}) }]
  })
}
export type OperationsAdditionalCostDraft = {
  lineId: string; sourceCostId: string; name: string; supplier: string; category: string; basis: string;
  currencyCode: string; quantity: number; unitCost: number; area: string; reason: string
}
export function buildOperationsAdditionalCostDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined,
): OperationsAdditionalCostDraft[] {
  if (!operationsHandoffReference(revisions, revision, rateId)) return []
  return rows.flatMap(row => {
    const extra = row.additionalCost, lineId = row.field.slice(5)
    const total = /(?:^|\s)(\d+(?:\.\d+)?)$/.exec(row.requested)?.[1]
    if (!row.field.startsWith('cost:') || row.action !== 'Agregar' || !isUuid(lineId) || !extra ||
        rows.filter(other => other.field === row.field || other.additionalCost?.sourceCostId === extra.sourceCostId).length !== 1 ||
        !row.quantity || !Number.isFinite(row.quantity) || row.quantity <= 0 || !Number.isFinite(extra.unitCost) || extra.unitCost <= 0 ||
        !/^[A-Z]{3}$/.test(row.currencyCode) || !row.supplier || !row.category || !row.unit || !row.reason ||
        !['ORIGIN','TRANSIT','DESTINATION'].includes(extra.area) || !total ||
        Math.abs(Number(total) - row.quantity * extra.unitCost) > 0.0001 || Math.abs(Number(row.difference) - Number(total)) > 0.0001) return []
    return [{ lineId, sourceCostId: extra.sourceCostId, name: extra.description, supplier: row.supplier, category: row.category,
      basis: row.unit, currencyCode: row.currencyCode, quantity: row.quantity, unitCost: extra.unitCost, area: extra.area, reason: row.reason }]
  })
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

export type OperationsExwDraftChange = { originalIncoterm: string; originalAddress: string; requestedAddress: string }
export function buildOperationsExwDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined,
): OperationsExwDraftChange | null {
  const reference = operationsHandoffReference(revisions, revision, rateId)
  if (!reference) return null
  const terms = rows.filter(row => row.field === 'incoterm')
  const pickups = rows.filter(row => row.field === 'pickupAddress')
  if (terms.length !== 1 || pickups.length > 1) return null
  const term = terms[0]!, pickup = pickups[0]
  const code = (value: string) => value.toUpperCase().match(/\b(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)\b/)?.[1] || ''
  const originalIncoterm = code(reference.incotermLabel)
  const originalAddress = text(reference.snapshot.form.pickupAddress)
  const requestedAddress = pickup ? pickup.requested.trim() : text(term.confirmedPickupAddress)
  if (!originalIncoterm || originalIncoterm === 'EXW' || code(term.original) !== originalIncoterm ||
      code(term.requested) !== 'EXW' || !requestedAddress || requestedAddress === '—' ||
      (pickup ? (!empty(pickup.original) ? pickup.original.trim() !== originalAddress : Boolean(originalAddress)) :
        !originalAddress || requestedAddress.toLowerCase() !== originalAddress.toLowerCase())) return null
  return { originalIncoterm, originalAddress, requestedAddress }
}
, 'i').exec(requested(key) ?? '')
    const amount = match ? Number(match[1]) : undefined
    if (target === 'physicalVolumeCbm') sellerContext[target] = amount
    else form[target] = amount
  }
  // An aggregate change does not identify a particular package. Do not show
  // the old line breakdown as if it were the requested distribution.
  if (Object.keys(measures).some(key => changes.has(key))) {
    sellerContext.consolidatedCargoLines = []
    sellerContext.billableVolumeCbm = undefined
    sellerContext.chargeableVolumeCbm = undefined
    if (!changes.has('volumeValue') && ['cargoLengthCm','cargoWidthCm','cargoHeightCm','packageCount'].some(key => changes.has(key)))
      sellerContext.physicalVolumeCbm = undefined
  }
  if (changes.has('cargoDescription')) form.cargoDescription = requested('cargoDescription')
  if (changes.has('incoterm')) form.incotermCode = requested('incoterm')
  if (changes.has('overweight')) form.overweight = requested('overweight') === 'Sí' ? true : requested('overweight') === 'No' ? false : undefined
  if (changes.has('warehouseId')) { form.warehouseId = undefined; form.warehouseName = requested('warehouseId') }
  const services = Array.isArray(form.serviceIds) ? [...form.serviceIds] : []
  const labels = Array.isArray(form.serviceNames) ? form.serviceNames.map(String) : []
  for (const row of rows.filter(row => row.field.startsWith('service:'))) {
    const id = row.field.slice(8)
    if (row.action === 'Agregar') { if (!services.includes(id)) services.push(id); if (!labels.includes(row.requested)) labels.push(row.requested) }
    if (row.action === 'Eliminar') { const i = services.indexOf(id); if (i >= 0) services.splice(i, 1); const j = labels.indexOf(row.original); if (j >= 0) labels.splice(j, 1) }
  }
  form.serviceIds = services; form.serviceNames = labels
  for (const [field, kind] of [['pickupAddress','Pickup'], ['destinationAddress','Delivery']] as const) {
    if (!changes.has(field)) continue
    const address = requested(field)
    const point = address ? { address } : undefined
    form['inland' + kind + 'Location'] = point
    form['inland' + kind + 'Locations'] = point ? [point] : []
    if (kind === 'Pickup') form.pickupAddress = address
  }
  return { equipmentLabel: changes.has('equipment') || !shipment || shipment === source.form.shipmentMode ? equipmentLabel : '',
    serviceLabels: labels.join(', '), incotermLabel: requested('incoterm') ?? reference.incotermLabel,
    isLand: form.modality === 'Land',
    snapshot: { ...source, form, context, sellerContext,
      originName: requested('pol') ?? source.originName, destinationName: requested('poe') ?? source.destinationName,
      poeName: requested('poe') ?? source.poeName, podName: requested('pod') ?? source.podName,
      pickupLocations: changes.has('pickupAddress') ? [] : source.pickupLocations } }
}

export type OperationsCostDraftChange = {
  detailId: string; currencyId: string; quantity: number; originalUnitCost: number; requestedUnitCost: number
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

// Each existing line can be verified independently in a mixed request. Do not
// discard a valid amendment just because a different line is a new charge.
// Ambiguous duplicate IDs are never applied. Unresolved rows remain in the
// original request and still require commercial reconciliation.
export function buildVerifiedOperationsCostDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined, labels: Record<string, string>,
): OperationsCostDraftChange[] {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const key = row.field.toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return rows.flatMap(row => counts.get(row.field.toLowerCase()) === 1 && row.action === 'Modificar'
    ? buildOperationsCostDraft([row], revisions, revision, rateId, labels) : [])
}

export type OperationsFieldDraftChange = {
  field: 'pol' | 'poe' | 'pod' | 'warehouseId' | 'carrierReference' | 'agentReference' | 'incoterm' | 'cargoDescription' | 'packageCount' | 'overweight' | 'destinationAddress' | 'cargoLengthCm' | 'cargoWidthCm' | 'cargoHeightCm' | 'volumeValue' | `service:${string}`
  original: string; requested: string; catalogChange?: { originalId: string; requestedId: string }
}
export function buildOperationsFieldDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined,
): OperationsFieldDraftChange[] {
  if (!operationsHandoffReference(revisions, revision, rateId)) return []
  const catalogFields = new Set(['pol','poe','pod','warehouseId','carrierReference','agentReference'])
  const simpleFields = new Set(['incoterm','cargoDescription','packageCount','overweight'])
  const originalSnapshot = record(JSON.parse(revisions.find(item => item.revisionNumber === revision)!.snapshotJson))
  const parseStored = (value: unknown): unknown => {
    try { return typeof value === 'string' ? JSON.parse(value) : value } catch { return null }
  }
  const cargoRows = parseStored(originalSnapshot.CargoLinesJson)
  const dimensions: Record<string, string> = { cargoLengthCm: 'LengthCm', cargoWidthCm: 'WidthCm', cargoHeightCm: 'HeightCm' }
  const measurement = (value: string, unit: 'cm' | 'CBM') => {
    const match = new RegExp('^([0-9]+(?:[.][0-9]+)?) ' + unit + '$', 'i').exec(value)
    return match ? Number(match[1]) : NaN
  }
  const snapshotKeys: Record<string, string> = { pol:'PolId', poe:'PoeId', pod:'PodId', warehouseId:'WarehouseId', carrierReference:'CarrierId', agentReference:'AgentId' }
  return rows.flatMap(row => {
    if (row.field.startsWith('service:')) {
      const id = row.field.slice(8)
      if (row.action !== 'Agregar' || !isUuid(id) || !row.requested.trim() ||
          rows.filter(other => other.field.toLowerCase() === row.field.toLowerCase()).length !== 1 ||
          !Array.isArray(originalSnapshot.Services)) return []
      const existing = originalSnapshot.Services.map(record)
      if (existing.some(item => !isUuid(text(item.ServiceId)) || text(item.ServiceId).toLowerCase() === id.toLowerCase())) return []
      return [{ field: row.field as OperationsFieldDraftChange['field'], original: row.original, requested: row.requested }]
    }
    if (row.action !== 'Modificar' || rows.filter(other => other.field === row.field).length !== 1) return []
    if (catalogFields.has(row.field)) {
      if (!row.catalogChange || text(originalSnapshot[snapshotKeys[row.field]!]).toLowerCase() !== row.catalogChange.originalId.toLowerCase()) return []
    } else if (row.field in dimensions) {
      if (!Array.isArray(cargoRows) || cargoRows.length !== 1) return []
      const line = record(cargoRows[0])
      const key = dimensions[row.field]!
      const original = Number(line[key] ?? line[key[0]!.toLowerCase() + key.slice(1)])
      const requested = measurement(row.requested, 'cm'), before = measurement(row.original, 'cm')
      if (!(requested > 0) || !Number.isFinite(requested) || !Number.isFinite(original) ||
          !Number.isFinite(before) || Math.abs(original - before) > 0.00005) return []
    } else if (row.field === 'volumeValue') {
      const before = measurement(row.original, 'CBM'), after = measurement(row.requested, 'CBM')
      if (!Number.isFinite(before) || !Number.isFinite(after) || !Number.isFinite(Number(originalSnapshot.TotalVolumeCbm)) ||
          Math.abs(Number(originalSnapshot.TotalVolumeCbm) - before) > 0.00005) return []
    } else if (row.field === 'destinationAddress') {
      const inland = record(parseStored(originalSnapshot.InlandServiceLocationsJson))
      const deliveries = inland.deliveries ?? inland.Deliveries
      const point = Array.isArray(deliveries) ? (deliveries.length === 1 ? record(deliveries[0]) : {}) : record(inland.delivery ?? inland.Delivery)
      if (text(point.address ?? point.Address) !== row.original.trim() || !row.requested.trim()) return []
    } else if (!simpleFields.has(row.field) || (row.field === 'incoterm' && row.requested === 'EXW')) return []
    return [{ field: row.field as OperationsFieldDraftChange['field'], original: row.original, requested: row.requested,
      ...(row.catalogChange ? { catalogChange: row.catalogChange } : {}) }]
  })
}
export type OperationsAdditionalCostDraft = {
  lineId: string; sourceCostId: string; name: string; supplier: string; category: string; basis: string;
  currencyCode: string; quantity: number; unitCost: number; area: string; reason: string
}
export function buildOperationsAdditionalCostDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined,
): OperationsAdditionalCostDraft[] {
  if (!operationsHandoffReference(revisions, revision, rateId)) return []
  return rows.flatMap(row => {
    const extra = row.additionalCost, lineId = row.field.slice(5)
    const total = /(?:^|\s)(\d+(?:\.\d+)?)$/.exec(row.requested)?.[1]
    if (!row.field.startsWith('cost:') || row.action !== 'Agregar' || !isUuid(lineId) || !extra ||
        rows.filter(other => other.field === row.field || other.additionalCost?.sourceCostId === extra.sourceCostId).length !== 1 ||
        !row.quantity || !Number.isFinite(row.quantity) || row.quantity <= 0 || !Number.isFinite(extra.unitCost) || extra.unitCost <= 0 ||
        !/^[A-Z]{3}$/.test(row.currencyCode) || !row.supplier || !row.category || !row.unit || !row.reason ||
        !['ORIGIN','TRANSIT','DESTINATION'].includes(extra.area) || !total ||
        Math.abs(Number(total) - row.quantity * extra.unitCost) > 0.0001 || Math.abs(Number(row.difference) - Number(total)) > 0.0001) return []
    return [{ lineId, sourceCostId: extra.sourceCostId, name: extra.description, supplier: row.supplier, category: row.category,
      basis: row.unit, currencyCode: row.currencyCode, quantity: row.quantity, unitCost: extra.unitCost, area: extra.area, reason: row.reason }]
  })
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

export type OperationsExwDraftChange = { originalIncoterm: string; originalAddress: string; requestedAddress: string }
export function buildOperationsExwDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined,
): OperationsExwDraftChange | null {
  const reference = operationsHandoffReference(revisions, revision, rateId)
  if (!reference) return null
  const terms = rows.filter(row => row.field === 'incoterm')
  const pickups = rows.filter(row => row.field === 'pickupAddress')
  if (terms.length !== 1 || pickups.length > 1) return null
  const term = terms[0]!, pickup = pickups[0]
  const code = (value: string) => value.toUpperCase().match(/\b(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)\b/)?.[1] || ''
  const originalIncoterm = code(reference.incotermLabel)
  const originalAddress = text(reference.snapshot.form.pickupAddress)
  const requestedAddress = pickup ? pickup.requested.trim() : text(term.confirmedPickupAddress)
  if (!originalIncoterm || originalIncoterm === 'EXW' || code(term.original) !== originalIncoterm ||
      code(term.requested) !== 'EXW' || !requestedAddress || requestedAddress === '—' ||
      (pickup ? (!empty(pickup.original) ? pickup.original.trim() !== originalAddress : Boolean(originalAddress)) :
        !originalAddress || requestedAddress.toLowerCase() !== originalAddress.toLowerCase())) return null
  return { originalIncoterm, originalAddress, requestedAddress }
}
