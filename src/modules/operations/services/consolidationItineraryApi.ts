import { fetchClient, fetchProtectedBlob } from '@/core/api/fetchConfig'
import { OPERATIONS_SCOPES } from '@/core/auth/scopes'
import { assertOperationsScope } from './operationsApi'

export type ScheduleRow = {
  id: string; name: string; modality: string; origin: string | null; destination: string | null
  cutoff: string | null; etd: string | null; version: number; source: 'PRICING' | 'OPERATIONS'; gcfMaster?: string | null; cargoCutoffAt?: string | null; documentCutoffAt?: string | null
  canEdit?: boolean; canLink?: boolean
}
export type SchedulePage = { items: ScheduleRow[]; total: number; page: number; pageSize: number; canManage: boolean; canCreate?: boolean; canViewCases?: boolean }
export type LinkedCase = { caseId: string; idtra: string; destinationCountryCode: string | null; modalityCode: string; status: string; gcf?: string | null; gcfMasterCountry?: string | null; allocationScopes?: { legId: string | null; label: string; equipmentIds: string[] }[] }
export type LinkedCasesPage = {
  countries: { countryCode: string | null; count: number }[]
  groups: { countryCode: string; cases: LinkedCase[] }[]
  total: number; page: number; pageSize: number
}
export type SaveSchedule = { name: string; modality: string; origin: string; destination: string; cutoff: string | null; etd: string | null; expectedVersion?: number; cargoCutoffAt?: string; documentCutoffAt?: string; transport?: Omit<SaveConsolidationTransport, 'expectedScheduleVersion'> }
export type ConsolidationEquipment = { id: string; number: string; seal: string | null }
export type ConsolidationTransport = {
  scheduleId: string; scheduleVersion: number; transportVersion: number; modality: 'LCL' | 'LTL'
  etd: string | null; eta: string | null; vessel: string | null; voyage: string | null
  booking: string | null; equipment: ConsolidationEquipment[]
}
export type SaveConsolidationTransport = Pick<ConsolidationTransport, 'eta' | 'vessel' | 'voyage' | 'booking' | 'equipment'> & {
  expectedScheduleVersion: number; expectedTransportVersion: number
}
const root = '/api/operations/consolidation-itineraries'
export type RoadManifestPreparationRow = { number: string; level: 'Master' | 'Country' | 'Cargo'; country: string | null; cargoCount: number; packages: number; grossWeightKg: number }
export type RoadManifestPreparation = {
  scheduleId: string; scheduleVersion: number; masterGcf: string
  cargos: { caseId: string; idtra: string; country: string; gcf: string; cpNumber: string; packages: number; grossWeightKg: number; blockers: string[] }[]
  manifests: RoadManifestPreparationRow[]; blockers: string[]; issuanceEnabled: boolean
  snapshotToken?: string; previewBlockers?: string[]; previewManifests?: RoadManifestPreparationRow[]
}
export const consolidationItineraryApi = {
  transport: (id: string) =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesView, root + '/' + encodeURIComponent(id) + '/transport'),
      fetchClient<ConsolidationTransport>(root + '/' + encodeURIComponent(id) + '/transport', { method: 'GET' })),
  saveTransport: (id: string, body: SaveConsolidationTransport) =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesEdit, root + '/' + encodeURIComponent(id) + '/transport'),
      fetchClient<ConsolidationTransport>(root + '/' + encodeURIComponent(id) + '/transport', { method: 'PUT', body })),

  assignEquipment: (id: string, body: { caseId: string; legId: string | null; expectedTransportVersion: number; equipmentIds: string[] }) =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesEdit, root + '/' + encodeURIComponent(id) + '/transport/assignments'),
      fetchClient<{ transportVersion: number }>(root + '/' + encodeURIComponent(id) + '/transport/assignments', { method: 'PUT', body })),
  downloadRoadManifestPreview: (id: string, number: string, snapshotToken: string, format: 'docx' | 'pdf' = 'docx') =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.roadDocumentsViewManifest, root + '/' + encodeURIComponent(id) + '/road-manifest-preparation'), fetchProtectedBlob(root + '/' + encodeURIComponent(id) + '/road-manifest-preparation?' + new URLSearchParams({ previewNumber: number, snapshotToken, format }))),
  roadManifestPreparation: (id: string) => (assertOperationsScope(OPERATIONS_SCOPES.granular.roadDocumentsViewManifest, root + '/' + encodeURIComponent(id) + '/road-manifest-preparation'), fetchClient<RoadManifestPreparation>(root + '/' + encodeURIComponent(id) + '/road-manifest-preparation', { method: 'GET' })),
  list: (page: number, pageSize: number, search: string, modality?: string, planning?: { planningCaseId: string; planningLegId: string }) =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesView, root), fetchClient<SchedulePage>(root + '?' + new URLSearchParams({ page: String(page), pageSize: String(pageSize), search, ...(modality ? { modality } : {}), ...planning }), { method: 'GET' })),
  cases: (id: string, page: number, pageSize: number, countryCode: string) =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesViewCases, root + '/' + encodeURIComponent(id) + '/cases'), fetchClient<LinkedCasesPage>(root + '/' + encodeURIComponent(id) + '/cases?' + new URLSearchParams({
      page: String(page), pageSize: String(pageSize), countryCode,
    }), { method: 'GET' })),
  create: (body: SaveSchedule) => (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesCreate, root), fetchClient<{ id: string; version: number }>(root, { method: 'POST', body })),
  update: (id: string, body: SaveSchedule) =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesEdit, root + '/' + encodeURIComponent(id)), fetchClient<{ id: string; version: number }>(root + '/' + encodeURIComponent(id), { method: 'PUT', body })),
  updatePricingDates: (id: string, body: { expectedVersion: number; cutoff: string | null; etd: string | null }) =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesEdit, root + '/' + encodeURIComponent(id) + '/dates'),
      fetchClient<{ id: string; version: number; cutoff: string | null; etd: string | null }>(
        root + '/' + encodeURIComponent(id) + '/dates', { method: 'PATCH', body })),
  linkLeg: (id: string, body: { idtra: string; legId: string; expectedCaseVersion: number; expectedLegVersion: number }) =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesLinkCase, root + '/' + encodeURIComponent(id) + '/cases'), fetchClient<{ caseId: string; legId: string }>(root + '/' + encodeURIComponent(id) + '/cases', { method: 'POST', body })),
  link: (id: string, idtra: string) =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.consolidationItinerariesLinkCase, root + '/' + encodeURIComponent(id) + '/cases'), fetchClient<{ caseId: string }>(root + '/' + encodeURIComponent(id) + '/cases', { method: 'POST', body: { idtra } })),
}

/** Same paginated catalog as Operations → Itinerarios, never a second consolidation directory. */
export async function consolidationItinerariesForModality(modality: string, planning?: { planningCaseId: string; planningLegId: string }): Promise<ScheduleRow[]> {
  if (!['LCL', 'LTL'].includes(modality)) return []
  const items = new Map<string, ScheduleRow>()
  for (let page = 1; page <= 1000; page++) {
    const result = await consolidationItineraryApi.list(page, 100, '', modality, planning)
    for (const row of result.items) if (row.modality === modality) items.set(row.id, row)
    if (!result.items.length || page * 100 >= result.total) return [...items.values()]
  }
  throw new Error('El catálogo de itinerarios excede el límite de consulta.')
}
export function itineraryOptionLabel(row: ScheduleRow): string {
  return [row.name, [row.origin, row.destination].filter(Boolean).join(' → '), row.etd ? 'ETD ' + row.etd.slice(0, 10) : ''].filter(Boolean).join(' · ')
}
