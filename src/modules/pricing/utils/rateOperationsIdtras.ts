import type { RateDto } from '@/core/interfaces/pricing'
import type { GroupQuoteSnapshot } from '@/core/services/pricingService'
import type { OperationsCaseRow, OperationsCaseFilters, Paged } from '@/modules/operations/services/operationsApi'

export type RateIdtraLookup =
  | { state: 'found'; idtras: string[] }
  | { state: 'missing' }
  | { state: 'error'; reason?: string }

export function historicalIdtra(value: string | null | undefined): string {
  const trimmed = String(value ?? '').trim()
  return /^(pendiente(?: de asignar)?|sin idtra|sin asignar|no asignado|n\/a)$/i.test(trimmed) ? '' : trimmed
}

// Normalize only the explicit, supported IDTRA numeric formats. Unknown legacy labels remain distinct.
export function idtraIdentity(value: string): string {
  const raw = value.trim().toUpperCase()
  const numeric = /^(?:IDTRA(?:\s*[:.\-]?\s*)?)?(?:999\.)?([0-9]+(?:-[0-9]+)*)$/.exec(raw)
  return numeric ? `IDTRA999.${numeric[1]}` : raw
}

export function distinctIdtras(values: readonly string[]): string[] {
  return unverifiedHistoricalIdtras(values.join(', '), [])
}

type RateIdtraFields = { confirmedOperationsIdtras?: string | null; idtraNumber?: string | null; operationalIdtraOverride?: boolean; operationalIdtraNumber?: string | null }

// An explicit unlink is authoritative; never fall back to the historical field.
export function registeredRateIdtras(rate: RateIdtraFields): string {
  return distinctIdtras([historicalIdtra(rate.operationalIdtraOverride ? rate.operationalIdtraNumber : rate.idtraNumber)]).join(', ')
}
export function unverifiedHistoricalIdtras(value: string | null | undefined, confirmed: readonly string[]): string[] {
  const seen = new Set(confirmed.map(idtraIdentity))
  return String(value ?? '').split(',').map(historicalIdtra).filter(id => {
    const key = idtraIdentity(id)
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// Pricing keeps historical references; Operations is authoritative for new openings.
export async function resolveRateOperationsIdtras(
  rate: Pick<RateDto, 'id' | 'groupAlternativeCount' | 'groupQuoteNumber'>,
  getGroup: (id: string) => Promise<GroupQuoteSnapshot | null>,
  getCases: (page: number, filters: OperationsCaseFilters, pageSize: number) => Promise<Paged<OperationsCaseRow>>,
): Promise<RateIdtraLookup> {
  try {
    const group = (Number(rate.groupAlternativeCount || 0) > 1 || rate.groupQuoteNumber)
      ? await getGroup(rate.id) : null
    const belongs = group?.alternatives.some(option => option.rateId === rate.id)
    if (group && !belongs) return { state: 'error' }
    const parent = group?.parentRateId || rate.id
    const option = group?.selectedRateId || rate.id
    const identifiers = new Map<string, string>()
    const pageSize = 25
    for (let page = 1; ; page++) {
      const result = await getCases(page, { q: parent }, pageSize)
      for (const row of result.items) {
        if (row.sourceQuoteId !== parent || row.sourceQuoteOptionId !== option) continue
        const idtra = historicalIdtra(row.idtra)
        if (idtra && !identifiers.has(idtraIdentity(idtra))) identifiers.set(idtraIdentity(idtra), idtra)
      }
      if (page * pageSize >= result.total || result.items.length === 0) break
    }
    return identifiers.size ? { state: 'found', idtras: [...identifiers.values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) } : { state: 'missing' }
  } catch (error) {
    return { state: 'error', reason: operationsLookupFailureLabel(error) }
  }
}

// Report the observed verification failure, without exposing internal exception details
// or implying that a lookup failure proves the opening itself failed.
export function operationsLookupFailureLabel(error: unknown): string {
  const value = typeof error === 'object' && error !== null
    ? error as { status?: unknown; code?: unknown } : {}
  const status = typeof value.status === 'number' && Number.isInteger(value.status)
    && value.status >= 400 && value.status <= 599 ? value.status : undefined
  const code = typeof value.code === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/.test(value.code)
    ? value.code : ''
  const reason = status === 401 ? 'Sesión no autorizada'
    : status === 403 ? 'Permiso insuficiente'
    : status === 503 ? 'Servicio temporalmente no disponible'
    : status ? 'Error de consulta' : 'No se obtuvo respuesta verificable'
  return [reason, status ? 'HTTP ' + status : '', code].filter(Boolean).join(' · ')
}

// The server's confirmed projection is visible under the existing Pricing ACL.
// A historical/typed IDTRA is not evidence that Operations actually opened a case.
export function confirmedRateIdtra(rate: RateIdtraFields): string {
  return confirmedIdentities(rate, distinctIdtras([historicalIdtra(rate.confirmedOperationsIdtras)])).join(', ')
}

export function confirmedIdentities(rate: RateIdtraFields, candidates: readonly string[]): string[] {
  const ids = distinctIdtras(candidates)
  if (!rate.operationalIdtraOverride) return ids
  const active = new Set(distinctIdtras([registeredRateIdtras(rate)]).map(idtraIdentity))
  return ids.filter(id => active.has(idtraIdentity(id)))
}

export function acceptedOpeningLabel(rate: { confirmedOperationsIdtras?: string | null }, lookup?: RateIdtraLookup): string {
  if (confirmedRateIdtra(rate) || lookup?.state === 'found') return 'Apertura confirmada'
  if (lookup?.state === 'error') return 'No se pudo verificar la apertura' + (lookup.reason ? ': ' + lookup.reason : '')
  return lookup?.state === 'missing'
    ? 'Apertura no confirmada: no se encontró un expediente visible'
    : 'Apertura sin confirmación de Operations'
}
