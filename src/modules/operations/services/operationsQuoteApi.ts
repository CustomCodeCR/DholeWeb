import { fetchClient } from '@/core/api/fetchConfig'
import type { RateDto } from '@/core/interfaces/pricing'

// Explicit operational DTO, never the financial RateDto routes.
export type OperationsQuoteSummary = Pick<RateDto,
  'id' | 'rateCode' | 'quoNumber' | 'revisionNumber' | 'clientName' | 'clientAccountId' | 'idtraNumber' |
  'polName' | 'poeName' | 'podName' | 'shipmentMode' | 'status'>
export interface OperationsConsolidation { id: string; number: number; name: string; isActive: boolean; booking?: string | null; etd?: string | null; carrierId?: string | null; carrierName?: string | null; containerName?: string | null; polName?: string | null; poeName?: string | null }
export type OperationsQuoteDetail = OperationsQuoteSummary & { consolidationId?: string | null; consolidationNumber?: number | null; consolidationReference?: string | null } & Pick<RateDto,
  'operationType' | 'polId' | 'polCode' | 'poeId' | 'poeCode' | 'podId' | 'podCode' |
  'incotermCode' | 'incotermName' | 'carrierId' | 'carrierCode' | 'carrierName' |
  'agentId' | 'agentCode' | 'agentName' | 'warehouseId' | 'totalPackages' | 'totalWeightKg' |
  'totalVolumeCbm' | 'containerTypeId' | 'containerTypeName' | 'containerTypeCode' |
  'containerQuantity' | 'containers' | 'services' | 'cargoLines' |
  'inlandPickupLocations' | 'inlandPickupLocation' | 'pickupLocations' |
  'pickupAddress' | 'pickupLatitude' | 'pickupLongitude' |
  'inlandDeliveryLocations' | 'inlandDeliveryLocation'>
const base = '/api/pricing/operations-quotes'
export const operationsQuoteApi = {
  consolidations(modality: string) {
    return fetchClient<OperationsConsolidation[]>(base + '/consolidations?' + new URLSearchParams({ modality }), { method: 'GET' })
  },
  search(search: string, accountId?: string, modality?: string) {
    const query = new URLSearchParams({ search: search.trim(), ...(accountId ? { accountId } : {}), ...(modality ? { modality } : {}) })
    return fetchClient<{ items: OperationsQuoteSummary[]; reason?: string | null }>(base + '?' + query, { method: 'GET' })
  },
  detail(rateId: string) {
    return fetchClient<OperationsQuoteDetail>(base + '/' + encodeURIComponent(rateId), { method: 'GET' })
  },
}
