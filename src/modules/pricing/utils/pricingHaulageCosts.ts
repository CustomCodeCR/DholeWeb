export type HaulageMode = 'merchant' | 'carrier'

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

/** Inland names are route specific: e.g. 'Inland Caldera a GAM (Naviera)'. */
export function haulageAssociation(name: string): HaulageMode | null {
  const value = normalize(name)
  const inland = /\b(inland|haulage|acarreo|transporte terrestre|transporte interno|gate)\b/.test(value)
  if (!inland) return null
  if (/\b(naviera|carrier)\b/.test(value)) return 'carrier'
  if (/\b(merchant|comerciante)\b/.test(value) || value === 'gate' || value.startsWith('gate ')) return 'merchant'
  return null
}

/**
 * A freshly retrieved configured inland price must not be overwritten by
 * a stale zero-priced draft line after switching POE/carrier or haulage mode.
 */
export function keepFreshInlandPrice(
  name: string,
  previousCost: number,
  previousSale: number,
  incomingCost: number,
  incomingSale: number,
): boolean {
  return haulageAssociation(name) !== null
    && previousCost === 0 && previousSale === 0
    && (incomingCost !== 0 || incomingSale !== 0)
}

type InlandUnitRate = {
  id: string
  name: string
  chargeBasis?: string | null
  operationalConditions?: readonly string[] | null
}

/** Full Inland rate variants, not standalone overweight surcharges.
 * Only pair exact normalized base names inside the already-scoped route/provider list.
 */
export function inlandFullRateUnits(
  cost: InlandUnitRate, eligible: readonly InlandUnitRate[], total: number, overweight: number,
): number | undefined {
  const name = normalize(cost.name)
  const suffix = / (?:con sobre ?peso|with overweight)$/
  const isInland = /\b(inland|haulage|acarreo|transporte interno|transporte terrestre)\b/.test(name)
  if (!isInland || cost.chargeBasis !== 'PerContainer') return undefined
  const heavy = cost.operationalConditions?.includes('Overweight') === true && suffix.test(name)
  const heavyCount = Math.max(0, Math.min(total, overweight))
  if (heavy) return heavyCount
  if (cost.operationalConditions?.includes('Overweight')) return undefined
  const hasFullHeavyRate = eligible.some(candidate =>
    candidate.id !== cost.id
    && candidate.chargeBasis === 'PerContainer'
    && candidate.operationalConditions?.includes('Overweight')
    && suffix.test(normalize(candidate.name))
    && normalize(candidate.name).replace(suffix, '') === name,
  )
  return hasFullHeavyRate ? total - heavyCount : undefined
}
