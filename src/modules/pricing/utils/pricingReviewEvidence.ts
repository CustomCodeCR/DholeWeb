import type { CargoMeasurementOverrides } from '@/shared/types/cargoMeasurements'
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
  additionalCost?: { sourceCostId: string | null; description: string; unitCost: number; area: string }
  costValue?: { quoted: number; actual: number }
  confirmedCostIds?: string[]
  confirmedPickupAddress?: string
  cargoDraft?: OperationsCargoDraftLine[]
  equipmentWeightDraft?: OperationsEquipmentWeightGroup[]
  equipmentBefore?: OperationsEquipment
  equipmentAfter?: OperationsEquipment
  change?: ReviewChangeSource
  measurementManual?: boolean
  measurementValue?: number
  cargoVolumes?: { physicalCbm: number; chargeableCbm: number; reservedExtraCbm?: number }
}
export type ReviewChangeSource = {
  actorId: string; actorName: string; team: string; stage: string; atUtc: string; previous: string; country: string; segment: string; service: string; reason: string
}
export type ReviewFieldDecision = {
  field: string; label: string; quoted: string; current: string; outcome: string
  decidedBy: string; decidedAtUtc: string; reason: string; change?: ReviewChangeSource; revision?: number
}
function readChangeSource(value: unknown): ReviewChangeSource | undefined {
  const row = record(value)
  const actorId = text(row.ActorId)
  return actorId ? { actorId, actorName: text(row.ActorName), team: text(row.Team), stage: text(row.Stage),
    atUtc: text(row.AtUtc), previous: text(row.Previous), country: text(row.Country),
    segment: text(row.Segment), service: text(row.Service), reason: text(row.Reason) } : undefined
}

export function commercialDecisionValue(row: Record<string, unknown>): string {
  const normalize = (value: unknown) => text(value).trim().toUpperCase()
  const values = (obj: unknown, strings: string[], numbers: string[] = []) => {
    const item = record(obj)
    return obj ? [...strings.map(key => normalize(item[key])), ...numbers.map(key => Number(item[key]))] : null
  }
  const quantity = (value: unknown) => {
    const label = normalize(value)
    const match = /^([0-9]+(?:[.,][0-9]+)?)\s+(BULTOS?|CBM|M³|M3|KG|LBS?)$/.exec(label)
    const amount = match?.[1]
    const unit = match?.[2]
    if (!amount || !unit) return label
    const factor = unit.startsWith('LB') ? 0.45359237 : 1
    return [Number((Number(amount.replace(',', '.')) * factor).toFixed(6)),
      unit.startsWith('LB') ? 'KG' : unit.startsWith('M') ? 'CBM' : unit === 'BULTO' ? 'BULTOS' : unit]
  }
  const field = text(row.Field)
  if (row.CatalogChange) return JSON.stringify(values(row.CatalogChange, ['OriginalId', 'RequestedId']))
  if (row.ReferenceFingerprint) return text(row.ReferenceFingerprint)
  if (['packageCount', 'volumeValue', 'weightValue', 'cargoChargeableKg', 'cargoChargeableCbm'].includes(field))
    return JSON.stringify([quantity(row.Quoted), quantity(row.Current)])
  if (field.startsWith('service:')) return JSON.stringify([Boolean(row.Quoted), Boolean(row.Current)])
  return JSON.stringify([
    values(row.CostValue, ['CurrencyCode'], ['Quoted', 'Actual']) ??
      [normalize(row.Quoted), normalize(row.Current).split('; MOTIVO:', 1)[0]],
    values(row.AdditionalCost, ['Description', 'SupplierName', 'Area', 'CurrencyCode', 'CostDetailType', 'ChargeBasis'],
      ['Quantity', 'UnitCost']),
    normalize(row.SourceCostId),
  ])
}

export function parsePricingFieldDecisions(json?: string | null): ReviewFieldDecision[] {
  try {
    const rows = record(JSON.parse(json || 'null')).pricingDecisions
    if (!Array.isArray(rows)) return []
    return rows.map(record).sort((left, right) =>
      Number(left.pricingDecisionVersion ?? 0) - Number(right.pricingDecisionVersion ?? 0)).map(row => ({
      field: text(row.Field), label: text(row.Label), quoted: text(row.Quoted), current: text(row.Current),
      outcome: text(row.outcome), decidedBy: text(row.DecidedBy), decidedAtUtc: text(row.DecidedAtUtc),
      reason: text(row.reason), change: readChangeSource(row.Change),
      revision: typeof row.savedRevision === 'number' ? row.savedRevision :
        typeof row.commercialRevision === 'number' ? row.commercialRevision : undefined,
    }))
  } catch { return [] }
}

type OperationsGoods = {
  id: string; description?: string; cabysCode?: string; packageTypeId?: string
  packageCode?: string; packageName?: string; quantity: number; grossKg: number; volumeCbm?: number
  dimensions?: { length?: number; width?: number; height?: number; unit?: string }; stackable?: boolean
}
type OperationsEquipment = {
  equipmentTypeId?: string; size?: string; weightUnit?: string; operationsCaseId?: string
  id: string; type?: string; number?: string; seal?: string; imo?: boolean; overweight?: boolean
  grossKg?: number | null; volumeCbm?: number; goods: OperationsGoods[]
}
export type OperationsEquipmentWeightGroup = { equipmentTypeId: string; unitWeightsKg: number[]; units?: OperationsEquipment[]; individual?: boolean }

const equipmentFields = (input: unknown) => Object.fromEntries(Object.entries(record(input))
  .map(([key, value]) => [key[0]!.toLowerCase() + key.slice(1), value]))

function readEquipmentUnit(input: unknown): OperationsEquipment | undefined {
  const unit = equipmentFields(input)
  if (!isUuid(text(unit.id)) || !isUuid(text(unit.equipmentTypeId)) ||
      (unit.grossKg != null && (typeof unit.grossKg !== 'number' || !Number.isFinite(unit.grossKg) || unit.grossKg <= 0)) ||
      (unit.weightUnit != null && unit.weightUnit !== 'KG')) return undefined
  return { ...unit, goods: Array.isArray(unit.goods) ? unit.goods : [] } as OperationsEquipment
}

export function verifiedEquipmentWeights(raw: unknown): OperationsEquipmentWeightGroup[] | undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length > 100) return undefined
  const fields = equipmentFields
  const data = raw.map(fields)
  const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0
  const ids = new Set<string>()
  for (const group of data) {
    if (!isUuid(text(group.equipmentTypeId)) || !Array.isArray(group.unitWeightsKg) ||
        !group.unitWeightsKg.length || group.unitWeightsKg.some(value => typeof value !== "number" || !Number.isFinite(value) || value < 0)) return undefined
    if (group.units == null) continue
    if (!Array.isArray(group.units) || group.units.length !== group.unitWeightsKg.length) return undefined
    const units = group.units.map(fields)
    for (const [index, unit] of units.entries()) {
      const id = text(unit.id)
      if (!isUuid(id) || ids.has(id) || (unit.grossKg ?? 0) !== group.unitWeightsKg[index] || !Array.isArray(unit.goods)) return undefined
      ids.add(id)
      const goods = unit.goods.map(fields)
      if (goods.some(line => !isUuid(text(line.id)) || !Number.isSafeInteger(line.quantity) ||
          Number(line.quantity) <= 0 || !positive(line.grossKg)) ||
          goods.length && Math.abs(goods.reduce((sum, line) => sum + Number(line.grossKg), 0) - Number(unit.grossKg)) > 0.00005) return undefined
      if (!readEquipmentUnit({ ...unit, equipmentTypeId: group.equipmentTypeId })) return undefined
      unit.equipmentTypeId = group.equipmentTypeId
      unit.goods = goods.map(line => ({ ...line, dimensions: line.dimensions == null ? undefined : fields(line.dimensions) }))
    }
    group.units = units
  }
  if (new Set(data.map(group => text(group.equipmentTypeId).toLowerCase())).size !== data.length ||
      data.reduce((sum, group) => sum + (group.unitWeightsKg as number[]).length, 0) > 100) return undefined
  return data as OperationsEquipmentWeightGroup[]
}

export function operationsEquipmentCargoLines(groups: OperationsEquipmentWeightGroup[]) {
  if (!groups.length || groups.some(group => !group.units?.length)) return []
  const factor: Record<string, number> = { M: 100, CM: 1, MM: 0.1, IN: 2.54, FT: 30.48 }
  type EquipmentCargoLine = {
    description: string | null; packages: number; pallets: number; weightKg: number
    lengthCm: number; widthCm: number; heightCm: number; isStackable: boolean | null
    recordedVolumeCbm?: number; operationsCargo: Omit<OperationsEquipment, 'goods'> & {
      goodsId: string; equipmentOnly: boolean; cabysCode?: string; packageTypeId?: string; packageCode?: string; packageName?: string
    }
  }
  return groups.flatMap(group => group.units!.flatMap<EquipmentCargoLine>(({ goods, ...unit }) => {
    const identity = { ...unit, equipmentTypeId: group.equipmentTypeId, weightUnit: 'KG' }
    if (!goods.length || goods.some(line => line.grossKg <= 0) ||
        Math.abs(goods.reduce((sum, line) => sum + line.grossKg, 0) - (unit.grossKg ?? 0)) > 0.00005) return [{
      description: null, packages: 0, pallets: 0, weightKg: unit.grossKg ?? 0,
      lengthCm: 0, widthCm: 0, heightCm: 0, isStackable: null,
      recordedVolumeCbm: unit.volumeCbm,
      operationsCargo: { ...identity, goodsId: unit.id, equipmentOnly: true },
    }]
    return goods.map(line => {
      const dimensionFactor = factor[line.dimensions?.unit ?? ''] ?? 0
      return {
        description: line.description || null, packages: line.quantity, pallets: 0, weightKg: line.grossKg,
        lengthCm: (line.dimensions?.length ?? 0) * dimensionFactor,
        widthCm: (line.dimensions?.width ?? 0) * dimensionFactor,
        heightCm: (line.dimensions?.height ?? 0) * dimensionFactor,
        isStackable: line.stackable ?? null, recordedVolumeCbm: line.volumeCbm,
        operationsCargo: { ...identity, goodsId: line.id, cabysCode: line.cabysCode, packageTypeId: line.packageTypeId,
          packageCode: line.packageCode, packageName: line.packageName, equipmentOnly: false },
      }
    })
  }))

}
export type OperationsCargoDraftLine = {
  quantity: number; grossKg: number; lengthCm: number; widthCm: number; heightCm: number
  isStackable: boolean; unitType: 'Pallet' | 'Loose' | 'Box' | 'Other'; airFactor?: number; volumeCbm?: number; goods?: OperationsGoods
}
function verifiedCargoDraft(raw: unknown): OperationsCargoDraftLine[] | undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length > 500) return undefined
  const result = raw.map(item => {
    const r = record(item)
    return { quantity:r.Quantity, grossKg:r.GrossKg, lengthCm:r.LengthCm, widthCm:r.WidthCm,
      heightCm:r.HeightCm, isStackable:r.IsStackable, unitType:r.UnitType,
      volumeCbm: r.VolumeCbm ?? undefined,
      goods: r.Goods ? Object.fromEntries(Object.entries(record(r.Goods)).map(([key, value]) =>
        [key[0]!.toLowerCase() + key.slice(1), value])) : undefined,
      ...(r.AirFactor == null ? {} : {airFactor:r.AirFactor}) }
  })
  if (result.some(r => !Number.isSafeInteger(r.quantity) || Number(r.quantity)<=0 ||
    typeof r.grossKg !== 'number' || !(r.grossKg > 0) || !Number.isFinite(r.grossKg) ||
    ![r.lengthCm,r.widthCm,r.heightCm].every(x=>typeof x==='number' && Number.isFinite(x) && x>=0) ||
    (r.volumeCbm == null ? [r.lengthCm, r.widthCm, r.heightCm].some(x => x === 0)
      : typeof r.volumeCbm !== 'number' || !Number.isFinite(r.volumeCbm) || r.volumeCbm <= 0)
    || (r.airFactor != null && (typeof r.airFactor !== 'number' || !Number.isFinite(r.airFactor) || r.airFactor<=0 || r.airFactor>1000000))
    || typeof r.isStackable!=='boolean' || !['Pallet','Loose','Box','Other'].includes(String(r.unitType)))) return undefined
  return result as OperationsCargoDraftLine[]
}
export const operationsCargoDraftFields = ['weightValue','packageCount','volumeValue','cargoDimensions','cargoStackability','cargoChargeableKg']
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
  const detail = field.startsWith('cost:') ? /^(.*) \((?:diferencia ([+-]?[\d.]+)|cambio de moneda); motivo: ([\s\S]*)\)$/.exec(current) : null
  const value = record(raw.CostValue)
  const catalog = record(raw.CatalogChange)
  const originalId = text(catalog.OriginalId), requestedId = text(catalog.RequestedId)
  const sourceCostId = text(raw.SourceCostId), description = text(cost.Description)
  const confirmedCostIds = Array.isArray(raw.ConfirmedCostIds) ? raw.ConfirmedCostIds.map(text).filter(isUuid) : []
  const cargoDraft = verifiedCargoDraft(raw.CargoDraft)
  const volumes = record(raw.CargoVolumes)
  const equipmentWeightDraft=verifiedEquipmentWeights(raw.EquipmentWeightDraft)
  const equipmentBefore = readEquipmentUnit(raw.EquipmentBefore)
  const equipmentAfter = readEquipmentUnit(raw.EquipmentAfter)
  return { ...(equipmentBefore ? { equipmentBefore } : {}), ...(equipmentAfter ? { equipmentAfter } : {}),
    ...(equipmentWeightDraft ? {equipmentWeightDraft} : {}), ...(cargoDraft ? { cargoDraft } : {}), ...(isUuid(originalId) && isUuid(requestedId) ? { catalogChange: { originalId, requestedId } } : {}),
    ...(raw.AdditionalCost && (!sourceCostId || isUuid(sourceCostId)) && description && typeof cost.UnitCost === 'number'
      ? { additionalCost: { sourceCostId: sourceCostId || null, description, unitCost: cost.UnitCost, area: text(cost.Area) } } : {}),
    ...(typeof value.Quoted === 'number' && typeof value.Actual === 'number'
      ? { costValue: { quoted: value.Quoted, actual: value.Actual } } : {}),
    ...(confirmedCostIds.length ? { confirmedCostIds } : {}),
    ...(field === 'incoterm' && text(raw.ConfirmedPickupAddress) ? { confirmedPickupAddress: text(raw.ConfirmedPickupAddress) } : {}),
    ...(typeof volumes.PhysicalCbm === 'number' && typeof volumes.ChargeableCbm === 'number'
      ? { cargoVolumes: { physicalCbm: volumes.PhysicalCbm, chargeableCbm: volumes.ChargeableCbm,
        ...(typeof volumes.ReservedExtraCbm === 'number' && volumes.ReservedExtraCbm >= 0
          ? { reservedExtraCbm: volumes.ReservedExtraCbm } : {}) } } : {}),
    ...(typeof raw.MeasurementManual === 'boolean' ? { measurementManual: raw.MeasurementManual } : {}),
    ...(typeof raw.MeasurementValue === 'number' ? { measurementValue: raw.MeasurementValue } : {}),
    change: readChangeSource(raw.Change), field, label, action: empty(original) ? 'Agregar' : empty(current) ? 'Eliminar' : 'Modificar',
    original, requested: detail?.[1] ?? current, difference: detail?.[2] ?? (field === 'weightValue' && Number.isFinite(weightKg(original)) && Number.isFinite(weightKg(current)) ? `${weightKg(current) >= weightKg(original) ? '+' : ''}${Number((weightKg(current) - weightKg(original)).toFixed(4))} kg` : ''), reason: detail?.[3] ?? text(record(raw.Change).Reason),
    currencyCode: text(value.CurrencyCode) || text(cost.CurrencyCode) || text(cost.CurrencyName), category: text(cost.CostDetailType),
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
    const active = new Map(value.rows.map(item => {
      const row = record(item)
      return [text(row.Field), row] as const
    }))
    const rows = [...active.values()].filter(row => row.Status === 'CHANGED')
    if (rows.some(row => !text(row.Field) || !text(row.Label)))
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
  revisions: { revisionNumber: number; snapshotJson: string; resolvedIncotermCode?: string | null }[],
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
    // The backend resolves this separate catalog field only for the exact
    // accepted reference. Never replace the original snapshot or trust another revision.
    const resolvedTerm = text(matching[0]!.resolvedIncotermCode)
    const incotermLabel = /^(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)$/.test(resolvedTerm)
      ? resolvedTerm : [text(snapshot.IncotermCode), text(snapshot.IncotermName)].find(value =>
        /(?:^|[^A-Z])(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)(?=$|[^A-Z])/i.test(value)) || text(snapshot.IncotermName)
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
          incotermCode: incotermLabel, pickupAddress: text(snapshot.PickupAddress) || (pickup.length === 1 ? pickup[0]?.address : undefined), warehouseId: pick('WarehouseId'),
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
      equipmentLabel: text(snapshot.ContainerTypeName), incotermLabel,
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
    const match = new RegExp('^([0-9]+(?:[.][0-9]+)?) ' + unit + '$', 'i').exec(requested(key) ?? '')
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
  detailId: string; currencyId: string; quantity: number; originalUnitCost: number; requestedUnitCost: number; requestedTotal: number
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
      const currencies = new Set([labels[currencyId.toLowerCase()] || iso(text(d.CurrencyCode)) || iso(text(d.CurrencyName))].filter(Boolean))
      const currency = iso(row.currencyCode)
      if (!isUuid(currencyId) || !currency || currencies.size !== 1 || !currencies.has(currency)) return []
      const quantity = d.Quantity, originalUnitCost = d.CostAmount
      const before = row.costValue?.quoted ?? amount(row.original)
      const after = row.costValue?.actual ?? amount(row.requested)
      const delta = row.costValue ? after - before : Number(row.difference)
      if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0 ||
          typeof originalUnitCost !== 'number' || !Number.isFinite(originalUnitCost) || originalUnitCost < 0 ||
          !Number.isFinite(before) || !Number.isFinite(after) || !Number.isFinite(delta) ||
          (row.quantity !== null && row.quantity !== quantity) ||
          Math.abs(originalUnitCost * quantity - before) > 0.000001 ||
          (!row.costValue && !row.difference) || Math.abs(after - before - delta) > 0.000001) return []
      const requestedUnitCost = Math.round(after / quantity * 10000) / 10000
      result.push({ detailId, currencyId, quantity, originalUnitCost, requestedUnitCost, requestedTotal: after })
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

export function normalizeOperationsShipment(value: unknown): string | null {
  const modes: Record<string, string> = { '1': 'FCL', '2': 'LCL', '3': 'FTL', '4': 'LTL', '5': 'AIR', '6': 'AIRCONSOL' }
  const normalized = String(value ?? '').trim().toUpperCase()
  return modes[normalized] ?? (Object.values(modes).includes(normalized) ? normalized : null)
}
export function operationsTransportForShipment(value: unknown): 'MARITIME' | 'ROAD' | 'AIR' | null {
  const mode = normalizeOperationsShipment(value)
  if (mode === 'FCL' || mode === 'LCL') return 'MARITIME'
  if (mode === 'FTL' || mode === 'LTL') return 'ROAD'
  if (mode === 'AIR' || mode === 'AIRCONSOL') return 'AIR'
  return null
}
// Only a complete, single authoritative projection with the exact accepted
// revision may populate the existing consolidated cargo draft. Never infer
// unit weights from header totals or insert a price.
export function buildVerifiedOperationsCargoDraft(rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number|null, rateId: string|null|undefined): OperationsCargoDraftLine[] {
  if (!operationsHandoffReference(revisions,revision,rateId)) return []
  const original = record(JSON.parse(revisions.find(r=>r.revisionNumber===revision)!.snapshotJson))
  const mode = normalizeOperationsShipment(original.ShipmentMode) || ''
  const air = ['AIR','AIRCONSOL'].includes(mode)
  if (!['LCL','LTL','AIR','AIRCONSOL'].includes(mode)) return []
  const source = rows.filter(row=>row.cargoDraft?.length)
  if (source.length!==1 || !operationsCargoDraftFields.includes(source[0]!.field)) return []
  const lines=source[0]!.cargoDraft!
  const factor=lines[0]?.airFactor
  if (air ? !(typeof factor==='number' && Number.isFinite(factor) && factor>0 && factor<=1000000 && lines.every(l=>l.airFactor===factor)) : lines.some(l=>l.airFactor != null)) return []
  const n=(v:number)=>Number(v.toFixed(6)).toString()
  const sizes=(profile: OperationsCargoDraftLine[],stack:boolean)=>{
    if (profile.some(line => !line.lengthCm || !line.widthCm || !line.heightCm)) return ''
    const groups=new Map<string,number>()
    for(const l of profile){
      const k=n(l.lengthCm)+'×'+n(l.widthCm)+'×'+n(l.heightCm)+' cm'+(stack?(l.isStackable?' estibable':' no estibable'):'')
      groups.set(k,(groups.get(k)||0)+l.quantity)
    }
    return [...groups].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,q])=>q+' × '+k).join('; ')
  }
  const volume = lines.reduce((sum, line) => sum +
    (line.volumeCbm ?? line.lengthCm * line.widthCm * line.heightCm * line.quantity / 1e6), 0)
  const values:Record<string,string>={
    packageCount:lines.reduce((s,l)=>s+l.quantity,0)+' bultos',
    weightValue:Number(lines.reduce((s,l)=>s+l.grossKg,0).toFixed(4))+' kg',
    volumeValue:Number(volume.toFixed(4))+' CBM',
    cargoDimensions:sizes(lines,false),cargoStackability:sizes(lines,true),
  }
  if (air) values.cargoChargeableKg=Number(Math.max(lines.reduce((s,l)=>s+l.grossKg,0),
    volume * 1e6 / factor!).toFixed(4))+' kg'
  let previous: OperationsCargoDraftLine[]
  try {
    const stored = JSON.parse(String(original.CargoLinesJson ?? '[]'))
    if(!Array.isArray(stored)) return []
    previous = stored.map(item=>{
      const r=record(item), v=(k:string)=>r[k]??r[k[0]!.toUpperCase()+k.slice(1)]
      return {quantity:Math.max(Number(v('packages')??0),Number(v('pallets')??0)),grossKg:Number(v('weightKg')),
        lengthCm:Number(v('lengthCm')),widthCm:Number(v('widthCm')),heightCm:Number(v('heightCm')),
        isStackable:typeof v('isStackable')==='boolean'?v('isStackable') as boolean:(()=>{throw new Error('Unknown stackability')})(),unitType:'Other'}
    })
    if(previous.some(r=>!Number.isSafeInteger(r.quantity)||r.quantity<=0||
      ![r.lengthCm,r.widthCm,r.heightCm].every(v=>Number.isFinite(v)&&v>=0)||typeof r.isStackable!=='boolean')) return []
  } catch { return [] }
  const before:Record<string,string>={
    packageCount:Number(original.TotalPackages)+' bultos',
    weightValue:Number(Number(original.TotalWeightKg).toFixed(4))+' kg',
    volumeValue:Number(Number(original.TotalVolumeCbm).toFixed(4))+' CBM',
    cargoDimensions:sizes(previous,false),cargoStackability:sizes(previous,true),
  }
  if (air) {
    const details=Array.isArray(original.Details)?original.Details.map(record):[]
    const factors:Record<string,number>={'20':1,'PerKg':1,'23':.45359237,'PerLb':.45359237,'21':100,'Per100Kg':100,'22':1000,'PerTon':1000}
    const charges=details.filter(r=>['1','Freight'].includes(String(r.CostDetailType))).map(r=>Number(r.Quantity)*Number(factors[String(r.ChargeBasis)]))
    if (!charges.length || charges.some(v=>!Number.isFinite(v)||v<=0) || new Set(charges.map(v=>Number(v.toFixed(4)))).size!==1) return []
    before.cargoChargeableKg=Number(charges[0]!.toFixed(4))+' kg'
  }
  if(rows.some(row=>operationsCargoDraftFields.includes(row.field) && row.measurementManual === undefined &&
    (row.requested!==values[row.field]||row.original!==before[row.field]))) return []
  return lines
}

// Match the exact accepted quote equipment groups. Do not infer a distribution
// from aggregate weights or automatically add equipment.
export function buildVerifiedOperationsEquipmentWeightDraft(rows:ReviewChange[], revisions:{revisionNumber:number;snapshotJson:string}[],
  revision:number|null,rateId:string|null|undefined, allRows = rows):OperationsEquipmentWeightGroup[] {
  if(!operationsHandoffReference(revisions,revision,rateId)) return []
  const original=record(JSON.parse(revisions.find(r=>r.revisionNumber===revision)!.snapshotJson))
  if(!['FCL','FTL'].includes(normalizeOperationsShipment(original.ShipmentMode)||'')) return []
  const individual = allRows.filter(row => row.field.startsWith('equipment-unit:'))
  const selectedUnits = rows.filter(row => row.field.startsWith('equipment-unit:'))
  if (individual.length && selectedUnits.length) {
    const current = allRows.find(row => row.equipmentWeightDraft?.length)?.equipmentWeightDraft
    const actual = new Map(current?.flatMap(group => (group.units ?? []).map(unit => [unit.id, unit] as const)))
    const accepted = new Map<string, OperationsEquipment>()
    try {
      const lines: unknown = JSON.parse(text(original.CargoLinesJson) || '[]')
      if (Array.isArray(lines)) for (const line of lines) {
        const raw = equipmentFields(line)
        const cargo = equipmentFields(raw.operationsCargo)
        const unit = readEquipmentUnit(cargo)
        if (!unit) continue
        const previous = accepted.get(unit.id) ?? unit
        if (!cargo.equipmentOnly) previous.goods.push({
          id: text(cargo.goodsId), description: text(raw.description), cabysCode: text(cargo.cabysCode),
          packageTypeId: text(cargo.packageTypeId) || undefined, packageCode: text(cargo.packageCode), packageName: text(cargo.packageName),
          quantity: Number(raw.packages), grossKg: Number(raw.weightKg),
          volumeCbm: typeof raw.recordedVolumeCbm === 'number' ? raw.recordedVolumeCbm : undefined,
          dimensions: { length: Number(raw.lengthCm), width: Number(raw.widthCm), height: Number(raw.heightCm), unit: 'CM' },
          stackable: Boolean(raw.isStackable),
        })
        accepted.set(unit.id, previous)
      }
    } catch { return [] }
    const originalCount = Array.isArray(original.Containers)
      ? original.Containers.reduce((sum, group) => sum + Number(record(group).Quantity), 0) : 0
    const legacy = accepted.size !== originalCount
    if (legacy && individual.some(row => !row.equipmentBefore && !selectedUnits.some(selected => selected.field === row.field))) return []
    for (const row of selectedUnits) {
      const id = row.field.slice('equipment-unit:'.length)
      if (!isUuid(id) || (row.equipmentBefore && (!accepted.has(id) || accepted.get(id)?.grossKg !== row.equipmentBefore.grossKg ||
          accepted.get(id)?.equipmentTypeId !== row.equipmentBefore.equipmentTypeId))) return []
      if (row.equipmentAfter) {
        if (row.equipmentAfter.id !== id || !actual.has(id)) return []
        const before = accepted.get(id)
        accepted.set(id, { ...row.equipmentAfter,
          overweight: before ? before.overweight : row.equipmentAfter.overweight, goods: actual.get(id)!.goods })
      } else if (row.equipmentBefore) accepted.delete(id)
      else return []
    }
    const groups = new Map<string, OperationsEquipmentWeightGroup>()
    for (const unit of accepted.values()) {
      const id = unit.equipmentTypeId!
      const flag = rows.find(row => row.field === 'overweight:' + unit.id)?.requested
      const group = groups.get(id) ?? { equipmentTypeId: id, unitWeightsKg: [], units: [], individual: true }
      group.units!.push({ ...unit, overweight: flag === 'Sí' ? true : flag === 'No' ? false : unit.overweight })
      group.unitWeightsKg.push(unit.grossKg ?? 0)
      groups.set(id, group)
    }
    return [...groups.values()]
  }
  const equipmentSource = rows.find(row => row.field === 'equipment' && row.equipmentWeightDraft?.length)
  const sources = equipmentSource ? [equipmentSource] : rows.filter(row => row.equipmentWeightDraft?.length)
  if (sources.length !== 1 || !(['equipment', 'weightValue', 'cargoOverweightUnits'].includes(sources[0]!.field) || sources[0]!.field.startsWith('overweight:'))) return []
  const weights = sources[0]!.equipmentWeightDraft!
  const groups=Array.isArray(original.Containers)?original.Containers.map(record):[]
  const equipment = rows.some(row => row.field === 'equipment')
    ? buildOperationsFieldDraft(rows, revisions, revision, rateId).find(change => change.fclEquipmentChange)?.fclEquipmentChange
    : undefined
  if (equipment) {
    // The wizard validates each measured group against the applied catalog
    // IDs before writing. Here the request must cover the exact unit counts.
    const counts = (values: number[]) => values.sort((a, b) => a - b).join(',')
    if (counts(equipment.requested.map(row => row.quantity)) !== counts(weights.map(row => row.unitWeightsKg.length))) return []
  } else if(groups.length!==weights.length || groups.some(g=>!weights.some(w=>w.equipmentTypeId.toLowerCase()===text(g.ContainerTypeId).toLowerCase() &&
    w.unitWeightsKg.length===Number(g.Quantity)))) return []
  const before=groups.flatMap(g=>Array.isArray(g.UnitWeightsKg)?g.UnitWeightsKg:[])
  const after=weights.flatMap(w=>w.unitWeightsKg)
  const recordedWeightsValid = before.every(weight => typeof weight === 'number' && Number.isFinite(weight) && weight > 0)
  const equipmentOverweight = rows.filter(row => row.field.startsWith('overweight:'))
  if (!equipment && !equipmentOverweight.length && (before.length !== after.length || !recordedWeightsValid)) return []
  if (rows.some(row => row.field === 'cargoOverweightUnits') &&
      (!recordedWeightsValid || before.length !== groups.reduce((total, group) => total + Number(group.Quantity), 0))) return []
  const n=(v:number)=>Number(v.toFixed(4)).toString()
  const poe=text(original.PoeName).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
  const eligible=!poe.includes('panama')&&['costa rica','nicaragua','guatemala','honduras','el salvador','belice','belize'].some(x=>poe.includes(x))
  const units = weights.flatMap(group => group.units ?? [])
  for (const row of equipmentOverweight) {
    const unit = units.find(unit => unit.id === row.field.slice('overweight:'.length))
    if (!unit || !['Sí', 'No'].includes(row.requested ?? '')) return []
    const measured = typeof unit.overweight === 'boolean' ? unit.overweight : eligible && unit.grossKg != null ? unit.grossKg > 21500 : null
    if (measured === null || (measured ? 'Sí' : 'No') !== row.requested) return []
  }
  for(const row of rows) {
    if(row.field==='weightValue' && (row.original!==n(Number(original.TotalWeightKg))+' kg'||row.requested!==n(after.reduce((a,b)=>a+b,0))+' kg')) return []
    if(row.field==='cargoOverweightUnits' && (!eligible || row.original!==before.filter(w=>Number(w)>21500).length+' equipos'||row.requested!==after.filter(w=>w>21500).length+' equipos')) return []
  }
  return weights
}

const operationsMeasurementKeys = {
  weightValue: 'physicalWeightKg', volumeValue: 'physicalVolumeCbm',
  cargoChargeableKg: 'chargeableWeightKg', cargoChargeableCbm: 'chargeableVolumeCbm',
} as const
export type OperationsMeasurementChange = {
  field: keyof typeof operationsMeasurementKeys
  key: keyof CargoMeasurementOverrides
  value: number
  manual: boolean
  reservedExtraCbm?: number
}
export function buildOperationsMeasurementDraft(rows: ReviewChange[]): OperationsMeasurementChange[] {
  return rows.flatMap(row => {
    const field = row.field as keyof typeof operationsMeasurementKeys
    const volume = field === 'volumeValue' ? row.cargoVolumes : undefined
    if (!Object.hasOwn(operationsMeasurementKeys, field) || (row.measurementManual === undefined && !volume)) return []
    const match = /^(\d+(?:[.,]\d+)?) (?:CBM|M3|M³|kg)$/i.exec(row.requested)
    const value = row.measurementValue ?? Number(match?.[1]?.replace(',', '.'))
    return Number.isFinite(value) && value > 0 && value <= 1e9
      ? [{ field, key: operationsMeasurementKeys[field], value, manual: row.measurementManual ?? false,
          ...(volume?.physicalCbm === value ? { reservedExtraCbm: volume.reservedExtraCbm ?? 0 } : {}) }] : []
  })
}

export type OperationsFieldDraftChange = {
  field: 'shipmentType' | 'transportType' | 'equipment' | 'pol' | 'poe' | 'pod' | 'warehouseId' | 'carrierReference' | 'agentReference' | 'incoterm' | 'cargoDescription' | 'packageCount' | 'overweight' | 'pickupAddress' | 'destinationAddress' | 'cargoLengthCm' | 'cargoWidthCm' | 'cargoHeightCm' | 'volumeValue' | `service:${string}`
  original: string; requested: string; catalogChange?: { originalId: string; requestedId: string }
  fclEquipmentChange?: { original: { id: string; quantity: number }[]; requested: { label: string; quantity: number }[] }
  equipmentChange?: { originalId: string; originalQuantity: number; requestedLabel: string; requestedQuantity: number }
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
  return rows.flatMap<OperationsFieldDraftChange>(row => {
    if (row.field.startsWith('service:')) {
      const id = row.field.slice(8)
      if (!['Agregar', 'Eliminar'].includes(row.action) || !isUuid(id) || !(row.requested || row.original).trim() ||
          rows.filter(other => other.field.toLowerCase() === row.field.toLowerCase()).length !== 1 ||
          !Array.isArray(originalSnapshot.Services)) return []
      const existing = originalSnapshot.Services.map(record)
      if (existing.some(item => !isUuid(text(item.ServiceId))) ||
          existing.some(item => text(item.ServiceId).toLowerCase() === id.toLowerCase()) !== (row.action === 'Eliminar')) return []
      return [{ field: row.field as OperationsFieldDraftChange['field'], original: row.original, requested: row.requested }]
    }
    if (row.field === 'pickupAddress' && !empty(row.requested) &&
        (empty(row.original) ? empty(text(originalSnapshot.PickupAddress)) : text(originalSnapshot.PickupAddress) === row.original) && rows.filter(other => other.field === row.field).length === 1)
      return [{ field: row.field, original: row.original, requested: row.requested }]
    if (row.action !== 'Modificar' || rows.filter(other => other.field === row.field).length !== 1) return []
    if (catalogFields.has(row.field)) {
      if (!row.catalogChange || text(originalSnapshot[snapshotKeys[row.field]!]).toLowerCase() !== row.catalogChange.originalId.toLowerCase()) return []
    } else if (row.field === 'shipmentType') {
      const before = normalizeOperationsShipment(row.original), after = normalizeOperationsShipment(row.requested)
      if (!before || !after || before !== normalizeOperationsShipment(originalSnapshot.ShipmentMode)) return []
      const transportRows = rows.filter(other => other.field === 'transportType')
      if (transportRows.length > 1 || (transportRows.length === 1 &&
          (transportRows[0]!.original !== operationsTransportForShipment(before) || transportRows[0]!.requested !== operationsTransportForShipment(after))) ||
          (!transportRows.length && operationsTransportForShipment(before) !== operationsTransportForShipment(after))) return []
    } else if (row.field === 'transportType') {
      const shipmentRows = rows.filter(other => other.field === 'shipmentType')
      const original = normalizeOperationsShipment(originalSnapshot.ShipmentMode)
      const requested = shipmentRows.length === 1 && normalizeOperationsShipment(shipmentRows[0]!.original) === original
        ? normalizeOperationsShipment(shipmentRows[0]!.requested) : null
      if (!original || !requested || row.original !== operationsTransportForShipment(original) ||
          row.requested !== operationsTransportForShipment(requested)) return []
    } else if (row.field === 'equipment') {
      const parse = (value: string) => {
        const match = /^([1-9][0-9]{0,2}) × ([^,]+)$/.exec(value.trim())
        return match ? { quantity: Number(match[1]), label: match[2]!.trim().toUpperCase() } : null
      }
      if (normalizeOperationsShipment(originalSnapshot.ShipmentMode) === 'FCL' && Array.isArray(originalSnapshot.Containers)) {
        const original = row.original.split(',').map(parse)
        const requested = row.requested.split(',').map(parse)
        const stored = originalSnapshot.Containers.map(record)
        if (original.length !== stored.length || original.some(item => !item) || requested.some(item => !item)) return []
        const matched = original.map(item => {
          const matches = stored.filter(container => container.Quantity === item!.quantity &&
            [container.ContainerTypeCode, container.ContainerTypeName].map(value => text(value).toUpperCase()).includes(item!.label))
          return matches.length === 1 ? { id: text(matches[0]!.ContainerTypeId), quantity: item!.quantity } : null
        })
        if (matched.some(item => !item || !isUuid(item.id)) ||
            new Set(matched.map(item => item?.id.toLowerCase())).size !== matched.length ||
            new Set(requested.map(item => item?.label)).size !== requested.length) return []
        return [{ field: 'equipment', original: row.original, requested: row.requested,
          fclEquipmentChange: { original: matched.filter(item => item !== null), requested: requested.filter(item => item !== null) } }]
      }
      const before = parse(row.original), after = parse(row.requested)
      if (!before || !after || !Array.isArray(originalSnapshot.Containers) || originalSnapshot.Containers.length !== 1) return []
      const stored = record(originalSnapshot.Containers[0]), originalId = text(stored.ContainerTypeId)
      if (!isUuid(originalId) || stored.Quantity !== before.quantity ||
          ![stored.ContainerTypeName, stored.ContainerTypeCode].map(text).map(value => value.toUpperCase()).includes(before.label)) return []
      return [{ field: 'equipment', original: row.original, requested: row.requested,
        equipmentChange: { originalId, originalQuantity: before.quantity, requestedLabel: after.label, requestedQuantity: after.quantity } }]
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
    } else if (!simpleFields.has(row.field)) return []
    return [{ field: row.field as OperationsFieldDraftChange['field'], original: row.original, requested: row.requested,
      ...(row.catalogChange ? { catalogChange: row.catalogChange } : {}) }]
  })
}
export type OperationsAdditionalCostDraft = {
  lineId: string; sourceCostId: string | null; name: string; supplier: string; category: string; basis: string;
  currencyCode: string; quantity: number; unitCost: number; area: string; reason: string
}
export function buildOperationsAdditionalCostDraft(
  rows: ReviewChange[], revisions: { revisionNumber: number; snapshotJson: string }[],
  revision: number | null, rateId: string | null | undefined,
): OperationsAdditionalCostDraft[] {
  if (!operationsHandoffReference(revisions, revision, rateId)) return []
  return rows.flatMap(row => {
    const extra = row.additionalCost, lineId = row.field.slice(5)
    if (row.field === 'cost:pickup:unquoted' && row.costValue?.quoted === 0 &&
        Number.isFinite(row.costValue.actual) && row.costValue.actual > 0 && /^[A-Z]{3}$/.test(row.currencyCode))
      return [{ lineId, sourceCostId: null, name: 'Recolecta de origen', supplier: '', category: 'InlandTransport',
        basis: 'PerShipment', currencyCode: row.currencyCode, quantity: 1, unitCost: row.costValue.actual,
        area: 'ORIGIN', reason: row.reason }]
    const total = row.costValue?.actual ?? Number(/(?:^|\s)(\d+(?:\.\d+)?)$/.exec(row.requested)?.[1])
    if (!row.field.startsWith('cost:') || row.action !== 'Agregar' || !isUuid(lineId) || !extra ||
        rows.filter(other => other.field === row.field || (extra.sourceCostId && other.additionalCost?.sourceCostId === extra.sourceCostId)).length !== 1 ||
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
  const originalAddress = text(record(reference.snapshot.form.inlandPickupLocation).address) ||
    text(reference.snapshot.form.pickupAddress)
  const requestedAddress = pickup ? pickup.requested.trim() : text(term.confirmedPickupAddress)
  if (!originalIncoterm || originalIncoterm === 'EXW' || code(term.original) !== originalIncoterm ||
      code(term.requested) !== 'EXW' || !requestedAddress || requestedAddress === '—' ||
      (pickup ? !empty(pickup.original) && originalAddress && pickup.original.toLowerCase() !== originalAddress.toLowerCase()
        : requestedAddress.toLowerCase() !== originalAddress.toLowerCase())) return null
  return { originalIncoterm, originalAddress, requestedAddress }
}
