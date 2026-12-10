import { fetchClient } from '@/core/api/fetchConfig'

export type ScheduleRow = {
  id: string; name: string; modality: string; origin: string | null; destination: string | null
  cutoff: string | null; etd: string | null; version: number; source: 'PRICING' | 'OPERATIONS'
}
export type SchedulePage = { items: ScheduleRow[]; total: number; page: number; pageSize: number; canManage: boolean }
export type LinkedCase = { caseId: string; idtra: string; destinationCountryCode: string | null; modalityCode: string; status: string }
export type LinkedCasesPage = {
  countries: { countryCode: string | null; count: number }[]
  groups: { countryCode: string; cases: LinkedCase[] }[]
  total: number; page: number; pageSize: number
}
export type SaveSchedule = { name: string; modality: string; origin: string; destination: string; cutoff: string | null; etd: string | null; expectedVersion?: number }
const root = '/api/operations/consolidation-itineraries'
const pricing = '/api/pricing/own-lcl-consolidations/schedules'
export const consolidationItineraryApi = {
  list: (page: number, pageSize: number, search: string) =>
    fetchClient<SchedulePage>(root + '?' + new URLSearchParams({ page: String(page), pageSize: String(pageSize), search }), { method: 'GET' }),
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
