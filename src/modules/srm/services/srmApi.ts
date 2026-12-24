import { SRM_CONFIG_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { fetchClient } from '@/core/api/fetchConfig'
import { unwrapApiResponse, unwrapListResponse, type ApiResponse } from '@/core/api/apiResponse'
import type { CatalogItemDto } from '@/core/interfaces/catalogs'
import { srmMutationFailure } from '../utils/srmSupplierSave'
import { retrySrmHaciendaNetwork } from '../utils/srmHacienda'

// Fixed SRM routes are hosted by Config but authorize only their dedicated srm.* scopes.
// Never expose generic catalog group/item administration to SRM-only users.
export type SrmCollection = 'suppliers' | 'evaluations' | 'contracts'
export interface SrmRecordInput {
  name: string
  description?: string | null
  value?: string | null
  metadataJson: string
  sortOrder: number
}
export interface SrmLegacyPartner {
  sourceGroup: 'carriers' | 'agents'
  id: string
  code: string
  name: string
  imported: boolean
}
export interface SrmBankAccount {
  id: string
  bankName: string
  accountHolder: string
  registration: 'LOCAL' | 'INTERNACIONAL'
  accountNumber: string
  swiftBic: string
  currency: string
  bankCountryId: string
  intermediaryBank: string
  isPrimary: boolean
}
export interface SrmSupplierFollowup {
  id: string
  supplierId: string
  kind: 'call' | 'email' | 'meeting' | 'visit' | 'note' | 'other'
  title: string
  details: string
  nextActionAtUtc: string | null
  createdAtUtc: string
  createdById: string
  createdByName: string
}
export interface SrmFollowupInput {
  kind: SrmSupplierFollowup['kind']
  title: string
  details: string
  nextActionAt: string | null
}
export type SrmTransportMode = 'maritime' | 'air' | 'land'
export interface SrmSupplierRoute {
  id: string
  supplierId: string
  transportMode: SrmTransportMode
  originIds: string[]
  destinationIds: string[]
  createdAtUtc: string
  updatedAtUtc: string
}
export interface SrmSupplierRouteInput {
  transportMode: SrmTransportMode
  originIds: string[]
  destinationIds: string[]
}
export interface SrmPricingSupplierOption {
  id: string
  name: string
  code: string
  isActive: boolean
  supplierType: string
}
export interface SrmPricingSupplierCoverage extends SrmSupplierRouteInput {
  supplierId: string
  supplierName: string
  routeId: string
}
export interface SrmOperationsRoadSupplierCoverage extends Omit<SrmPricingSupplierCoverage, 'routeId'> {
  routeId: string | null
  hasRouteCoverage?: boolean
}
export interface SrmHaciendaResult {
  identification: string
  name: string
  identificationType: string | null
  regime: string | null
  verifiedAt: string
  activities: { code: string; description: string; type: string }[]
}
const base = '/api/config/srm'

function requireSrmScope(scope: string): void {
  const auth = useAuthStore()
  if (!auth.isAuthenticated || !auth.hasScope(scope)) throw new Error('SRM action permission required')
}

/** Config can return a 200 response carrying an application-level failure. */
function verifySrmMutation(response: unknown): void {
  const message = srmMutationFailure(response)
  if (message) throw new Error(message)
}

export const SrmApi = {
  // Config-owned classification catalog, read via SRM-only permissions.
  async listTypes(): Promise<CatalogItemDto[]> {
    requireSrmScope(SRM_CONFIG_SCOPES.supplierTypesView)
    const response = await fetchClient<unknown>(base + '/supplier-types', { method: 'GET' })
    return unwrapListResponse<CatalogItemDto>(response)
  },
  async legacyPartners(): Promise<SrmLegacyPartner[]> {
    requireSrmScope(SRM_CONFIG_SCOPES.legacyPartnersView)
    return fetchClient<SrmLegacyPartner[]>(base + '/legacy-partners', { method: 'GET' })
  },
  async importLegacyPartner(source: 'carriers' | 'agents', id: string): Promise<unknown> {
    requireSrmScope(SRM_CONFIG_SCOPES.legacyPartnersImport)
    return fetchClient<unknown>(base + '/legacy-partners/' + source + '/' + encodeURIComponent(id) + '/import',
      { method: 'POST' })
  },
  async list(collection: SrmCollection): Promise<CatalogItemDto[]> {
    requireSrmScope({ suppliers: SRM_CONFIG_SCOPES.suppliersView, evaluations: SRM_CONFIG_SCOPES.evaluationsView, contracts: SRM_CONFIG_SCOPES.contractsView }[collection])
    const response = await fetchClient<unknown>(base + '/' + collection, { method: 'GET' })
    return unwrapListResponse<CatalogItemDto>(response)
  },
  async create(collection: SrmCollection, body: SrmRecordInput): Promise<string> {
    requireSrmScope({ suppliers: SRM_CONFIG_SCOPES.suppliersCreate, evaluations: SRM_CONFIG_SCOPES.evaluationsCreate, contracts: SRM_CONFIG_SCOPES.contractsCreate }[collection])
    const response = await fetchClient<string | ApiResponse<string>>(base + '/' + collection, { method: 'POST', body })
    verifySrmMutation(response)
    return unwrapApiResponse<string>(response)
  },
  async lookupHacienda(identificacion: string, countryId: string): Promise<SrmHaciendaResult> {
    requireSrmScope(SRM_CONFIG_SCOPES.haciendaLookup)
    const query = new URLSearchParams({ identificacion, countryId })
    return retrySrmHaciendaNetwork(() => {
      requireSrmScope(SRM_CONFIG_SCOPES.haciendaLookup)
      return fetchClient<SrmHaciendaResult>(base + '/hacienda/lookup?' + query, { method: 'GET' }, '')
    })
  },
  async listFollowups(supplierId: string): Promise<SrmSupplierFollowup[]> {
    requireSrmScope(SRM_CONFIG_SCOPES.followupsView)
    return fetchClient<SrmSupplierFollowup[]>(
      base + '/suppliers/' + encodeURIComponent(supplierId) + '/followups', { method: 'GET' })
  },
  async createFollowup(supplierId: string, input: SrmFollowupInput): Promise<SrmSupplierFollowup> {
    requireSrmScope(SRM_CONFIG_SCOPES.followupsCreate)
    return fetchClient<SrmSupplierFollowup>(
      base + '/suppliers/' + encodeURIComponent(supplierId) + '/followups',
      { method: 'POST', body: input })
  },
  async listSupplierRoutes(supplierId: string): Promise<SrmSupplierRoute[]> {
    requireSrmScope(SRM_CONFIG_SCOPES.routesView)
    return fetchClient<SrmSupplierRoute[]>(base + '/suppliers/' +
      encodeURIComponent(supplierId) + '/routes', { method: 'GET' })
  },
  async createSupplierRoute(supplierId: string, input: SrmSupplierRouteInput): Promise<SrmSupplierRoute> {
    requireSrmScope(SRM_CONFIG_SCOPES.routesCreate)
    return fetchClient<SrmSupplierRoute>(base + '/suppliers/' +
      encodeURIComponent(supplierId) + '/routes', { method: 'POST', body: input })
  },
  async updateSupplierRoute(supplierId: string, routeId: string, input: SrmSupplierRouteInput): Promise<SrmSupplierRoute> {
    requireSrmScope(SRM_CONFIG_SCOPES.routesEdit)
    return fetchClient<SrmSupplierRoute>(base + '/suppliers/' +
      encodeURIComponent(supplierId) + '/routes/' + encodeURIComponent(routeId),
      { method: 'PUT', body: input })
  },
  async deleteSupplierRoute(supplierId: string, routeId: string): Promise<void> {
    requireSrmScope(SRM_CONFIG_SCOPES.routesDelete)
    await fetchClient<unknown>(base + '/suppliers/' +
      encodeURIComponent(supplierId) + '/routes/' + encodeURIComponent(routeId), { method: 'DELETE' })
  },
  async pricingSuppliers(): Promise<SrmPricingSupplierOption[]> {
    requireSrmScope(SRM_CONFIG_SCOPES.pricingSuppliersView)
    return fetchClient<SrmPricingSupplierOption[]>(base + '/pricing-suppliers', { method: 'GET' })
  },
  operationsAirlines() {
    return fetchClient<Array<{ supplierId: string; supplierName: string }>>(base + '/operations-airlines', { method: 'GET' })
  },
  async operationsRoadSupplierCoverage(originId?: string, destinationId?: string): Promise<SrmOperationsRoadSupplierCoverage[]> {
    requireSrmScope(SRM_CONFIG_SCOPES.operationsRoadSupplierCoverageView)
    const query = new URLSearchParams()
    if (originId && destinationId) {
      query.set('originId', originId)
      query.set('destinationId', destinationId)
    }
    return fetchClient<SrmOperationsRoadSupplierCoverage[]>(base + '/operations-road-supplier-coverage?' + query, { method: 'GET' })
  },
  async pricingSupplierCoverage(mode: SrmTransportMode, originId: string, destinationId: string): Promise<SrmPricingSupplierCoverage[]> {
    requireSrmScope(SRM_CONFIG_SCOPES.pricingSupplierCoverageView)
    const query = new URLSearchParams({ transportMode: mode, originId, destinationId })
    return fetchClient<SrmPricingSupplierCoverage[]>(base + '/pricing-supplier-coverage?' + query, { method: 'GET' })
  },
  async listBankAccounts(supplierId: string): Promise<SrmBankAccount[]> {
    requireSrmScope(SRM_CONFIG_SCOPES.bankAccountsView)
    return fetchClient<SrmBankAccount[]>(base + '/suppliers/' +
      encodeURIComponent(supplierId) + '/bank-accounts', { method: 'GET' })
  },
  async saveBankAccounts(supplierId: string, accounts: SrmBankAccount[]): Promise<void> {
    requireSrmScope(SRM_CONFIG_SCOPES.bankAccountsEdit)
    await fetchClient<unknown>(base + '/suppliers/' +
      encodeURIComponent(supplierId) + '/bank-accounts', { method: 'PUT', body: accounts })
  },
  async updateSupplier(id: string, body: SrmRecordInput): Promise<void> {
    requireSrmScope(SRM_CONFIG_SCOPES.suppliersEdit)
    const response = await fetchClient<unknown>(base + '/suppliers/' + encodeURIComponent(id), { method: 'PUT', body })
    verifySrmMutation(response)
  },
  async deleteSupplier(id: string): Promise<void> {
    requireSrmScope(SRM_CONFIG_SCOPES.suppliersDelete)
    const response = await fetchClient<unknown>(base + '/suppliers/' + encodeURIComponent(id), { method: 'DELETE' })
    verifySrmMutation(response)
  },
}
