import { fetchClient } from '@/core/api/fetchConfig'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'
import { quotedCatalogId, uniqueCatalogIdentity, validCatalogId } from './operationalCostIdentity'

interface CatalogCharge {
  id: string
  name: string
  costDetailType: string
  chargeBasis: string
  currencyCode: string
  supplierId: string | null
  supplierName: string | null
  portRole: string | null
  equipmentSpecific: boolean
}
interface EquipmentContext { id: string; label: string; quantity: number }
export interface OperationalCostOption extends CatalogCharge {
  value: string
  label: string
  quantity: number | null
  area: string
}
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}
function text(value: unknown): string { return typeof value === 'string' ? value.trim() : '' }
function positive(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}
function firstPositive(...values: unknown[]): number | null {
  return values.map(positive).find(value => value !== null) ?? null
}
function weightKg(data: Record<string, unknown>): number | null {
  const measured = firstPositive(data.actualWeightKg)
  if (measured !== null) return measured
  const actual = positive(data.actualWeightValue)
  if (actual !== null && ['KG', 'LB', 'LBS'].includes(text(data.actualWeightUnit).toUpperCase()))
    return /^LB/i.test(text(data.actualWeightUnit)) ? actual / 2.2046226218 : actual
  const estimated = firstPositive(data.estimatedWeightKg, data.quotedWeightKg, data.weightKg)
  if (estimated !== null) return estimated
  const raw = firstPositive(data.estimatedWeightValue, data.weightValue)
  const unit = text(data.estimatedWeightUnit || data.weightUnit).toUpperCase()
  return raw !== null && ['KG', 'LB', 'LBS'].includes(unit) ? (unit.startsWith('LB') ? raw / 2.2046226218 : raw) : null
}
function volumeCbm(data: Record<string, unknown>): number | null {
  const raw = positive(data.volumeValue), unit = text(data.volumeUnit).toUpperCase()
  if (raw !== null && ['CBM', 'CFT'].includes(unit)) return unit === 'CFT' ? raw / 35.31466672 : raw
  return positive(data.volumeCbm)
}
export function operationalCostQuantity(basis: string, data: Record<string, unknown>, equipment: EquipmentContext[]): number | null {
  const count = equipment.reduce((sum, item) => sum + item.quantity, 0)
  const weight = weightKg(data), volume = volumeCbm(data)
  const chargeable = firstPositive(data.chargeableCbm, data.chargeableQuantity)
  const convert = (value: number | null, multiplier: number) => value === null ? null : value * multiplier
  let amount: number | null
  switch (basis) {
    case 'PerShipment': case 'PerService': case 'PerDocument': case 'PerTrip': amount = 1; break
    case 'PerContainer': case 'PerTruck': amount = count || null; break
    case 'PerTeu': {
      const sizes = equipment.map(item => {
        const size = item.label.match(/(?:^|\D)(20|40|45)(?=\D|$)/)?.[1]
        return size ? (size === '20' ? 1 : 2) * item.quantity : null
      })
      amount = sizes.length && sizes.every(x => x !== null) ? sizes.reduce<number>((sum, item) => sum + (item ?? 0), 0) : null
      break
    }
    case 'PerPickup': {
      const locations = Array.isArray(data.pickupLocations) ? data.pickupLocations.filter(x => !!text(object(x).address)) : []
      amount = locations.length || 1
      break
    }
    case 'PerKg': amount = weight; break
    case 'PerLb': amount = convert(weight, 2.2046226218); break
    case 'Per100Kg': amount = convert(weight, 0.01); break
    case 'PerTon': amount = convert(weight, 0.001); break
    case 'PerCbm': amount = volume; break
    case 'PerCft': amount = convert(volume, 35.31466672); break
    case 'PerChargeableCbm': amount = chargeable; break
    case 'PerChargeableCft': amount = convert(chargeable, 35.31466672); break
    case 'PerPackage': amount = firstPositive(data.packageCount, data.totalPackages); break
    case 'PerPallet': amount = firstPositive(data.palletCount, data.totalPallets); break
    case 'PerUnit': amount = count || firstPositive(data.packageCount, data.totalPackages); break
    default: amount = null
  }
  return amount !== null && amount > 0 ? Math.round(amount * 10000) / 10000 || null : null
}
function inferredArea(row: CatalogCharge) {
  if (/recolec|pick[ -]?up/i.test(row.name) || row.portRole === 'Pol' || row.costDetailType === 'OriginCharge') return 'ORIGIN'
  if (row.portRole === 'Pod' || row.costDetailType === 'DestinationCharge') return 'DESTINATION'
  if (row.costDetailType === 'Freight') return 'TRANSIT'
  return ''
}
export async function loadOperationalCostCatalog(data: Record<string, unknown>, modality: string, current: Record<string, unknown> = data, quoted: unknown = data.quotedCatalogContext): Promise<OperationalCostOption[]> {
  const quote = object(quoted)
  const catalogs = new Map<string, Promise<CatalogItemSelectDto[]>>()
  function catalog(group: string) {
    let pending = catalogs.get(group)
    if (!pending) { pending = CatalogItemsService.select({ catalogGroupSlug: group }); catalogs.set(group, pending) }
    return pending
  }
  async function resolve(group: string, label: string, candidates: unknown[], accepted?: unknown): Promise<string> {
    const values = candidates.map(text).filter(value => value && !/^saved:/i.test(value))
    const direct = values.map(validCatalogId).find(Boolean)
    if (direct) return direct
    const historical = quotedCatalogId(values, object(accepted))
    if (historical) return historical
    if (!values.length) return ''
    const match = uniqueCatalogIdentity(await catalog(group), values)
    if (!match) throw new Error('No se pudo verificar ' + label + ' en el catálogo del trámite.')
    return match
  }
  // Never mix stale quoted codes with a route that Origin has actually changed.
  function fields(keys: string[]): unknown[] {
    const operational = keys.map(key => current[key]).filter(value => text(value) && !/^saved:/i.test(text(value)))
    return operational.length ? operational : keys.map(key => data[key])
  }
  const shipment = text(data.shipmentType || modality).toUpperCase()
  const transport = text(data.transportType).toUpperCase()
  const shipmentMode = transport === 'AIR' || transport === 'AÉREO' || shipment.startsWith('AIR')
    ? shipment === 'LCL' || shipment === 'AIRCONSOL' ? 'AirConsol' : 'Air'
    : ({ FCL: 'Fcl', LCL: 'Lcl', FTL: 'Ftl', LTL: 'Ltl' } as Record<string, string>)[shipment]
  if (!shipmentMode) throw new Error('La modalidad del trámite no está confirmada.')
  const [polId, poeId, podId, carrierId, agentId, incotermId] = await Promise.all([
    resolve('pol', 'POL', fields(['polCatalogId', 'polId', 'polCatalogCode', 'polCode', 'pol']), quote.pol),
    resolve('poe', 'POE', fields(['poeCatalogId', 'poeId', 'poeCatalogCode', 'poeCode', 'poe']), quote.poe),
    resolve('pod', 'POD', fields(['podCatalogId', 'podId', 'podCatalogCode', 'podCode', 'pod']), quote.pod),
    resolve('carriers', 'naviera', fields(['carrierId', 'carrierCode', 'carrierReference', 'carrierName']), quote.carrier),
    resolve('agents', 'agente', fields(['agentId', 'agentCode', 'agentReference', 'agentName']), quote.agent),
    resolve('incoterms', 'Incoterm', fields(['incotermId', 'incoterm', 'incotermName'])),
  ])
  if (!polId || !poeId) throw new Error('Confirme el POL y POE del trámite antes de seleccionar un cargo.')
  const rawEquipment = Array.isArray(data.equipment) ? data.equipment.map(object) : []
  const equipment = new Map<string, EquipmentContext>()
  if (shipmentMode === 'Fcl' || shipmentMode === 'Ftl') {
    const resolved = await Promise.all(rawEquipment.map(async item => {
      const candidates = [item.equipmentCatalogId, item.equipmentId, item.containerTypeId, item.equipmentCatalogCode, item.equipmentType, item.equipmentName]
      const quotedEquipment = Array.isArray(quote.equipment) ? quote.equipment.map(object) : []
      const matching = quotedEquipment.filter(accepted => quotedCatalogId(candidates, accepted))
      const id = await resolve(shipmentMode === 'Ftl' ? 'land-equipment-sizes' : 'container-types', 'tipo de equipo',
        candidates, matching.length === 1 ? matching[0] : undefined)
      const quantity = positive(item.quantity)
      if (!id || quantity === null || !Number.isInteger(quantity)) throw new Error('Confirme los tipos y cantidades de contenedores o furgones del trámite.')
      return { id, label: text(item.equipmentName || item.equipmentType || item.equipmentCatalogCode) || id, quantity }
    }))
    if (!resolved.length) throw new Error('Confirme los contenedores o furgones del trámite.')
    for (const item of resolved) {
      const current = equipment.get(item.id)
      equipment.set(item.id, { ...item, quantity: item.quantity + (current?.quantity ?? 0) })
    }
  }
  const groups: (EquipmentContext | null)[] = equipment.size ? [...equipment.values()] : [null]
  const weight = weightKg(data), packages = firstPositive(data.packageCount, data.totalPackages)
  const lists = await Promise.all(groups.map(async group => {
    const query = new URLSearchParams({ polId, poeId, shipmentMode })
    for (const [key, value] of Object.entries({ podId, carrierId, agentId, incotermId, containerTypeId: group?.id, weightKg: weight, packages: packages !== null ? Math.trunc(packages) : null })) {
      if (value !== null && value !== undefined && value !== '') query.set(key, String(value))
    }
    return { group, rows: await fetchClient<CatalogCharge[]>('/api/pricing/costs/operations-select?' + query, { method: 'GET' }) }
  }))
  const merged = new Map<string, { row: CatalogCharge; equipment: EquipmentContext[] }>()
  for (const { group, rows } of lists) {
    if (!Array.isArray(rows)) throw new Error('Pricing no devolvió el catálogo de cargos esperado.')
    for (const row of rows) {
      const key = row.id + (row.equipmentSpecific && group ? ':' + group.id : '')
      const existing = merged.get(key) ?? { row, equipment: [] }
      if (group && !existing.equipment.some(item => item.id === group.id)) existing.equipment.push(group)
      merged.set(key, existing)
    }
  }
  return [...merged.entries()].map(([value, { row, equipment }]) => ({
    ...row, value,
    label: [row.name, row.equipmentSpecific ? equipment.map(item => item.label).join(', ') : '', row.supplierName].filter(Boolean).join(' · '),
    quantity: operationalCostQuantity(row.chargeBasis, data, equipment),
    area: inferredArea(row),
  })).sort((left, right) => left.label.localeCompare(right.label, 'es'))
}
