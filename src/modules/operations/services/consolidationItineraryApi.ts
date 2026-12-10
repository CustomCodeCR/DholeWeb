import { fetchClient } from '@/core/api/fetchConfig'

export type ScheduleRow = {
  id: string; name: string; modality: string; origin: string | null; destination: string | null
  cutoff: string | null; etd: string | null; version: number; source: 'PRICING' | 'OPERATIONS'; gcfMaster?: string | null
}
export type SchedulePage = { items: ScheduleRow[]; total: number; page: number; pageSize: number; canManage: boolean }
export type LinkedCase = { caseId: string; idtra: string; destinationCountryCode: string | null; modalityCode: string; status: string; gcf?: string | null; gcfMasterCountry?: string | null }
export type LinkedCasesPage = {
  countries: { countryCode: string | null; count: number }[]
  groups: { countryCode: string; cases: LinkedCase[] }[]
  total: number; page: number; pageSize: number
}
export type SaveSchedule = { name: string; modality: string; origin: string; destination: string; cutoff: string | null; etd: string | null; expectedVersion?: number }
const root = '/api/operations/consolidation-itineraries'
const pricing = '/api/pricing/own-lcl-consolidations/schedules'
export const consolidationItineraryApi = {
  list: (page: number, pageSize: number, search: string, modality?: string) =>
    fetchClient<SchedulePage>(root + '?' + new URLSearchParams({ page: String(page), pageSize: String(pageSize), search, ...(modality ? { modality } : {}) }), { method: 'GET' }),
  cases: (id: string, page: number, pageSize: number, countryCode: string) =>
    fetchClient<LinkedCasesPage>(root + '/' + encodeURIComponent(id) + '/cases?' + new URLSearchParams({
      page: String(page), pageSize: String(pageSize), countryCode,
    }), { method: 'GET' }),
  create: (body: SaveSchedule) => fetchClient<{ id: string; version: number }>(root, { method: 'POST', body }),
  update: (id: string, body: SaveSchedule) =>
    fetchClient<{ id: string; version: number }>(root + '/' + encodeURIComponent(id), { method: 'PUT', body }),
  updatePricingDates: (id: string, body: { expectedVersion: number; cutoff: string | null; etd: string | null }) =>
    fetchClient<{ id: string; version: number; cutoff: string | null; etd: string | null }>(
      pricing + '/' + encodeURIComponent(id), { method: 'PATCH', body }),
  link: (id: string, idtra: string) =>
    fetchClient<{ caseId: string }>(root + '/' + encodeURIComponent(id) + '/cases', { method: 'POST', body: { idtra } }),
}

/** Same paginated catalog as Operations → Itinerarios, never a second consolidation directory. */
export async function consolidationItinerariesForModality(modality: string): Promise<ScheduleRow[]> {
  if (!['LCL', 'LTL'].includes(modality)) return []
  const items = new Map<string, ScheduleRow>()
  for (let page = 1; page <= 1000; page++) {
    const result = await consolidationItineraryApi.list(page, 100, '', modality)
    for (const row of result.items) if (row.modality === modality) items.set(row.id, row)
    if (!result.items.length || page * 100 >= result.total) return [...items.values()]
  }
  throw new Error('El catálogo de itinerarios excede el límite de consulta.')
}
export function itineraryOptionLabel(row: ScheduleRow): string {
  return [row.name, [row.origin, row.destination].filter(Boolean).join(' → '), row.etd ? 'ETD ' + row.etd.slice(0, 10) : ''].filter(Boolean).join(' · ')
}
