import { callEndpoint } from '@/core/api/callEndpoint'
import { fetchBlobClient } from '@/core/api/fetchBlobClient'
import { unwrapApiResponse, unwrapListResponse, unwrapPagedResponse } from '@/core/api/apiResponse'
import type { PagedResponse } from '@/core/api/apiResponse'
import { Endpoints } from '@/core/composables/endpoints'
import { toQueryString } from '@/core/api/queryString'
import { appendRateMultiFilters } from '@/modules/pricing/utils/rateSellerQuery'
import { withoutMaritimeCarrier } from '@/modules/pricing/utils/airCarrierPayload'
import type {
  BrowseCostsQuery,
  BrowseCompetitorTariffsQuery,
  MatchCompetitorTariffsQuery,
  CompetitorTariffDto,
  CompetitorRateObservationDto,
  ImportCompetitorTariffRequest,
  ReviewCompetitorRateObservationRequest,
  SetCompetitorTariffRoutesRequest,
  UpsertCompetitorTariffRequest,
  AssignImportRatePoeRequest,
  BrowseImportRatesQuery,
  BrowseRatesQuery,
  CostDto,
  CostSelectDto,
  CreateCostRequest,
  CreateImportRateRequest,
  CreateRateRequest,
  DeleteBatchRequest,
  DuplicateRateRequest,
  ExtractImportRatesResultDto,
  GenerateRateDocumentRequest,
  ImportRateBatchRequest,
  ImportRateDto,
  ManualImportExtractionJobDto,
  ImportRateSelectDto,
  ImportStatus,
  PricingDecisionDashboardDto,
  PricingDecisionDashboardQuery,
  PricingRateDashboardDto,
  PricingRateDashboardQuery,
  PricingExchangeRateDto,
  PricingEuroExchangeRateDto,
  RateDto,
  RateRevisionDto,
  RateTermItemDto,
  CreateRateTermItemRequest,
  UpdateRateTermItemRequest,
  SetRateTermItemActiveRequest,
  CarrierFreeDayRuleDto,
  UpsertCarrierFreeDayRuleRequest,
  RateTermBlockDto,
  UpsertRateTermBlockRequest,
  RejectImportRateBatchRequest,
  RejectImportRateRequest,
  ReviewImportRateRequest,
  RejectRateMarginRequest,
  SetCostActiveRequest,
  SetRateStatusRequest,
  UpdateCostRequest,
  UpdateRateRequest,
} from '@/core/interfaces/pricing'

export interface GroupQuoteAlternativeRequest {
  rate: CreateRateRequest
  haulageMode: 'Merchant' | 'Carrier'
  routeKey?: string | null
}
export interface GroupQuoteResponse {
  parentRateId: string
  parentQuoteNumber: string
  alternatives: Array<{
    rateId: string
    quoteNumber: string
    suffix: string
    poeId: string
    podId: string | null
    carrierId: string
    haulageMode: 'Merchant' | 'Carrier'
  }>
}
export interface GroupQuoteSnapshot extends GroupQuoteResponse {
  /** Selected commercial principal; parentRateId remains the immutable group anchor. */
  selectedRateId?: string | null
  alternatives: Array<GroupQuoteResponse['alternatives'][number] & {
    status: 'Draft' | 'Selected' | 'NotSelected'
    poeName: string
    podName: string | null
    carrierName: string
  }>
}

type NoContent = Record<string, never>

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function withQuery(path: string, query?: Record<string, unknown>) {
  return path + (query ? toQueryString(query) : '')
}

const IMPORT_STATUSES = new Set<ImportStatus>([
  'Pending',
  'Approved',
  'Rejected',
  'Created',
  'Expired',
])

/**
 * The first release of the new Pricing contract inverted Status and RawDataJson
 * while mapping the browse DTO. Keeping this small normalizer makes Web work
 * with that release and with the corrected contract.
 */
function normalizeImportRate(value: ImportRateDto): ImportRateDto {
  const status = String(value.status ?? '')
  const rawDataJson = String(value.rawDataJson ?? '')

  if (
    !IMPORT_STATUSES.has(status as ImportStatus) &&
    IMPORT_STATUSES.has(rawDataJson as ImportStatus)
  ) {
    return { ...value, status: rawDataJson as ImportStatus, rawDataJson: status }
  }

  return value
}

export const PricingService = {
  async browseCosts(query?: BrowseCostsQuery): Promise<PagedResponse<CostDto>> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.browseCosts,
      path: withQuery(Endpoints.browseCosts.path, query),
    })

    return unwrapPagedResponse<CostDto>(response)
  },

  async selectCosts(query?: BrowseCostsQuery): Promise<CostSelectDto[]> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.selectCosts,
      path: withQuery(Endpoints.selectCosts.path, query),
    })

    return unwrapListResponse<CostSelectDto>(response)
  },

  /** One Pricing GET with both the complete active catalog and eligible charges. */
  async selectWizardCosts(query?: BrowseCostsQuery): Promise<{
    catalog: CostSelectDto[]; applicable: CostSelectDto[]; missingCostRules?: import('../interfaces/pricing').WizardCostRuleGap[]
  }> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.selectWizardCosts,
      path: withQuery(Endpoints.selectWizardCosts.path, query),
    })
    const value = unwrapApiResponse<unknown>(response) as { catalog: CostSelectDto[]; applicable: CostSelectDto[]; missingCostRules?: import('../interfaces/pricing').WizardCostRuleGap[] } | null
    if (!value || !Array.isArray(value.catalog) || !Array.isArray(value.applicable)) {
      throw new Error('Pricing devolvió un paquete de costos incompleto.')
    }
    return value
  },

  async exportActiveCostsExcel(): Promise<void> {
    const blob = await fetchBlobClient(Endpoints.exportActiveCostsExcel.path, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    })
    const date = new Date().toISOString().slice(0, 10).replaceAll('-', '')
    downloadBlob(blob, `costos-pricing-activos-${date}.xlsx`)
  },

  async getCost(costId: string): Promise<CostDto> {
    const response = await callEndpoint<unknown>(Endpoints.getCostById, { params: { costId } })
    return unwrapApiResponse<CostDto>(response as never)
  },

  async createCost(payload: CreateCostRequest): Promise<string> {
    const response = await callEndpoint<unknown, CreateCostRequest>(Endpoints.createCost, {
      body: payload,
    })

    return unwrapApiResponse<string>(response as never)
  },

  updateCost(costId: string, payload: UpdateCostRequest): Promise<NoContent> {
    return callEndpoint<NoContent, UpdateCostRequest>(Endpoints.updateCost, {
      params: { costId },
      body: payload,
    })
  },

  setCostActive(costId: string, payload: SetCostActiveRequest): Promise<NoContent> {
    return callEndpoint<NoContent, SetCostActiveRequest>(Endpoints.setCostActive, {
      params: { costId },
      body: payload,
    })
  },

  deleteCost(costId: string): Promise<NoContent> {
    return callEndpoint<NoContent>(Endpoints.deleteCost, { params: { costId } })
  },

  async browseCompetitorTariffs(
    query?: BrowseCompetitorTariffsQuery,
  ): Promise<PagedResponse<CompetitorTariffDto>> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.browseCompetitorTariffs,
      path: withQuery(Endpoints.browseCompetitorTariffs.path, query),
    })
    return unwrapPagedResponse<CompetitorTariffDto>(response)
  },

  async matchCompetitorTariffs(
    query: MatchCompetitorTariffsQuery,
  ): Promise<CompetitorTariffDto[]> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.matchCompetitorTariffs,
      path: withQuery(Endpoints.matchCompetitorTariffs.path, query),
    })
    return unwrapListResponse<CompetitorTariffDto>(response)
  },

  async getCompetitorTariff(competitorTariffId: string): Promise<CompetitorTariffDto> {
    const response = await callEndpoint<unknown>(Endpoints.getCompetitorTariff, {
      params: { competitorTariffId },
    })
    return unwrapApiResponse<CompetitorTariffDto>(response as never)
  },

  async createCompetitorTariff(payload: UpsertCompetitorTariffRequest): Promise<string> {
    const response = await callEndpoint<unknown, UpsertCompetitorTariffRequest>(
      Endpoints.createCompetitorTariff,
      { body: payload },
    )
    return unwrapApiResponse<string>(response as never)
  },

  updateCompetitorTariff(
    competitorTariffId: string,
    payload: UpsertCompetitorTariffRequest,
  ): Promise<NoContent> {
    return callEndpoint<NoContent, UpsertCompetitorTariffRequest>(
      Endpoints.updateCompetitorTariff,
      {
        params: { competitorTariffId },
        body: payload,
      },
    )
  },

  deleteCompetitorTariff(competitorTariffId: string): Promise<NoContent> {
    return callEndpoint<NoContent>(Endpoints.deleteCompetitorTariff, {
      params: { competitorTariffId },
    })
  },

  async importCompetitorTariff(
    payload: ImportCompetitorTariffRequest,
  ): Promise<CompetitorTariffDto> {
    const formData = new FormData()
    formData.append('id', payload.id)
    formData.append('competitorCompanyName', payload.competitorCompanyName)
    formData.append('incotermId', payload.incotermId)
    formData.append('shipmentMode', payload.shipmentMode)
    formData.append('storageId', payload.storageId)
    if (payload.validFrom) formData.append('validFrom', payload.validFrom)
    if (payload.validTo) formData.append('validTo', payload.validTo)
    formData.append('file', payload.file)

    const response = await callEndpoint<unknown, FormData>(
      Endpoints.importCompetitorTariff,
      {
        body: formData,
        isFormData: true,
      },
    )

    return unwrapApiResponse<CompetitorTariffDto>(response as never)
  },

  async setCompetitorTariffRoutes(
    competitorTariffId: string,
    payload: SetCompetitorTariffRoutesRequest,
  ): Promise<void> {
    const response = await callEndpoint<unknown, SetCompetitorTariffRoutesRequest>(
      Endpoints.setCompetitorTariffRoutes,
      { params: { competitorTariffId }, body: payload },
    )
    unwrapApiResponse(response as never)
  },

  async getCompetitorTariffObservations(
    competitorTariffId: string,
  ): Promise<CompetitorRateObservationDto[]> {
    const response = await callEndpoint<unknown>(
      Endpoints.getCompetitorTariffObservations,
      { params: { competitorTariffId } },
    )

    return unwrapListResponse<CompetitorRateObservationDto>(response)
  },

  async reviewCompetitorTariffObservation(
    competitorTariffId: string,
    observationId: string,
    payload: ReviewCompetitorRateObservationRequest,
  ): Promise<CompetitorRateObservationDto> {
    const response = await callEndpoint<unknown, ReviewCompetitorRateObservationRequest>(
      Endpoints.reviewCompetitorTariffObservation,
      {
        params: { competitorTariffId, observationId },
        body: payload,
      },
    )

    return unwrapApiResponse<CompetitorRateObservationDto>(response as never)
  },

  async browseRateTermItems(isActive?: boolean): Promise<RateTermItemDto[]> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.browseRateTermItems,
      path: withQuery(Endpoints.browseRateTermItems.path, { isActive }),
    })
    return unwrapListResponse<RateTermItemDto>(response)
  },

  async createRateTermItem(payload: CreateRateTermItemRequest): Promise<string> {
    const response = await callEndpoint<unknown, CreateRateTermItemRequest>(
      Endpoints.createRateTermItem,
      { body: payload },
    )
    return unwrapApiResponse<string>(response as never)
  },

  updateRateTermItem(
    rateTermItemId: string,
    payload: UpdateRateTermItemRequest,
  ): Promise<NoContent> {
    return callEndpoint<NoContent, UpdateRateTermItemRequest>(Endpoints.updateRateTermItem, {
      params: { rateTermItemId },
      body: payload,
    })
  },

  setRateTermItemActive(
    rateTermItemId: string,
    payload: SetRateTermItemActiveRequest,
  ): Promise<NoContent> {
    return callEndpoint<NoContent, SetRateTermItemActiveRequest>(Endpoints.setRateTermItemActive, {
      params: { rateTermItemId },
      body: payload,
    })
  },

  deleteRateTermItem(rateTermItemId: string): Promise<NoContent> {
    return callEndpoint<NoContent>(Endpoints.deleteRateTermItem, { params: { rateTermItemId } })
  },

  async selectRateTermItems(): Promise<RateTermItemDto[]> {
    const response = await callEndpoint<unknown>(Endpoints.selectRateTermItems)
    return unwrapListResponse<RateTermItemDto>(response)
  },

  async browseCarrierFreeDayRules(): Promise<CarrierFreeDayRuleDto[]> {
    const response = await callEndpoint<unknown>(Endpoints.browseCarrierFreeDayRules)
    return unwrapListResponse<CarrierFreeDayRuleDto>(response)
  },

  async resolveCarrierFreeDayRule(carrierId: string): Promise<CarrierFreeDayRuleDto | null> {
    try {
      const response = await callEndpoint<unknown>(Endpoints.resolveCarrierFreeDayRule, {
        params: { carrierId },
      })
      return unwrapApiResponse<CarrierFreeDayRuleDto>(response as never)
    } catch (error: unknown) {
      const status = Number((error as { status?: number })?.status ?? 0)
      if (status === 404) return null
      throw error
    }
  },

  async createCarrierFreeDayRule(payload: UpsertCarrierFreeDayRuleRequest): Promise<string> {
    const response = await callEndpoint<unknown, UpsertCarrierFreeDayRuleRequest>(
      Endpoints.createCarrierFreeDayRule,
      { body: payload },
    )
    return unwrapApiResponse<string>(response as never)
  },

  updateCarrierFreeDayRule(
    ruleId: string,
    payload: UpsertCarrierFreeDayRuleRequest,
  ): Promise<NoContent> {
    return callEndpoint<NoContent, UpsertCarrierFreeDayRuleRequest>(
      Endpoints.updateCarrierFreeDayRule,
      { params: { ruleId }, body: payload },
    )
  },

  deleteCarrierFreeDayRule(ruleId: string): Promise<NoContent> {
    return callEndpoint<NoContent>(Endpoints.deleteCarrierFreeDayRule, { params: { ruleId } })
  },

  async browseRateTermBlocks(): Promise<RateTermBlockDto[]> {
    const response = await callEndpoint<unknown>(Endpoints.browseRateTermBlocks)
    return unwrapListResponse<RateTermBlockDto>(response)
  },

  async resolveRateTermBlocks(query: {
    rateType?: string
    shipmentMode?: string
    poeId?: string
    incotermId?: string
  }): Promise<RateTermBlockDto[]> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.resolveRateTermBlocks,
      path: withQuery(Endpoints.resolveRateTermBlocks.path, query),
    })
    return unwrapListResponse<RateTermBlockDto>(response)
  },

  async createRateTermBlock(payload: UpsertRateTermBlockRequest): Promise<string> {
    const response = await callEndpoint<unknown, UpsertRateTermBlockRequest>(
      Endpoints.createRateTermBlock,
      { body: payload },
    )
    return unwrapApiResponse<string>(response as never)
  },

  updateRateTermBlock(blockId: string, payload: UpsertRateTermBlockRequest): Promise<NoContent> {
    return callEndpoint<NoContent, UpsertRateTermBlockRequest>(Endpoints.updateRateTermBlock, {
      params: { blockId },
      body: payload,
    })
  },

  deleteRateTermBlock(blockId: string): Promise<NoContent> {
    return callEndpoint<NoContent>(Endpoints.deleteRateTermBlock, { params: { blockId } })
  },

  async getDecisionDashboard(
    query?: PricingDecisionDashboardQuery,
  ): Promise<PricingDecisionDashboardDto> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.getPricingDecisionDashboard,
      path: withQuery(Endpoints.getPricingDecisionDashboard.path, query),
    })

    return unwrapApiResponse<PricingDecisionDashboardDto>(response as never)
  },

  async getRateDashboard(query?: PricingRateDashboardQuery): Promise<PricingRateDashboardDto> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.getRateDashboard,
      path: withQuery(Endpoints.getRateDashboard.path, query),
    })

    return unwrapApiResponse<PricingRateDashboardDto>(response as never)
  },

  async browseImportRates(query?: BrowseImportRatesQuery): Promise<PagedResponse<ImportRateDto>> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.browseImportRates,
      path: withQuery(Endpoints.browseImportRates.path, query),
    })
    const result = unwrapPagedResponse<ImportRateDto>(response)

    return { ...result, items: result.items.map(normalizeImportRate) }
  },

  async selectImportRates(query?: BrowseImportRatesQuery): Promise<ImportRateSelectDto[]> {
    const response = await callEndpoint<unknown>({
      ...Endpoints.selectImportRates,
      path: withQuery(Endpoints.selectImportRates.path, query),
    })

    return unwrapListResponse<ImportRateSelectDto>(response).map(normalizeImportRate)
  },

  async getImportRate(importRateId: string): Promise<ImportRateDto> {
    const response = await callEndpoint<unknown>(Endpoints.getImportRateById, {
      params: { importRateId },
    })

    return normalizeImportRate(unwrapApiResponse<ImportRateDto>(response as never))
  },

  async createImportRate(payload: CreateImportRateRequest): Promise<string> {
    const response = await callEndpoint<unknown, CreateImportRateRequest>(
      Endpoints.createImportRate,
      {
        body: payload,
      },
    )

    return unwrapApiResponse<string>(response as never)
  },

  async enqueueImportRateExtraction(
    file: File,
    correlationId?: string,
  ): Promise<{ jobId: string; status: string }> {
    const formData = new FormData()
    formData.append('file', file)
    if (correlationId) formData.append('correlationId', correlationId)
    const response = await callEndpoint<unknown, FormData>(Endpoints.extractImportRates, {
      body: formData,
      isFormData: true,
    })
    return unwrapApiResponse<{ jobId: string; status: string }>(response as never)
  },

  async getManualImportExtractionJob(jobId: string): Promise<ManualImportExtractionJobDto> {
    const response = await callEndpoint<unknown>({
      method: 'GET',
      path: `/api/pricing/import-rates/extract/jobs/${encodeURIComponent(jobId)}`,
    })
    return unwrapApiResponse<ManualImportExtractionJobDto>(response as never)
  },

  async awaitManualImportExtraction(
    jobId: string,
    onStatus?: (status: ManualImportExtractionJobDto['status']) => void,
    signal?: AbortSignal,
  ): Promise<ExtractImportRatesResultDto> {
    // The upload returns 202 Accepted. Only a terminal job response represents
    // an extraction result; Pending/Processing must never be shown as an error.
    for (let attempt = 0; attempt < 600; attempt += 1) {
      if (signal?.aborted) throw new Error('La consulta fue interrumpida; la extracción continúa en el servidor.')
      const job = await this.getManualImportExtractionJob(jobId)
      if (signal?.aborted) throw new Error('La consulta fue interrumpida; la extracción continúa en el servidor.')
      onStatus?.(job.status)

      if (job.status === 'Failed' || job.status === 'Completed') {
        localStorage.removeItem('dhole:pricing:import-extraction-job')
        const extracted = job.extractionResult
        const issues = extracted?.issues || []
        const succeeded = job.status === 'Completed' && extracted?.success === true
        const created = extracted?.persistedRows ?? 0
        const skipped = extracted?.skippedRows ?? 0
        return {
          success: succeeded,
          pricingImportId: jobId,
          correlationId: '',
          totalRows: created + skipped,
          validRows: created,
          warningRows: issues.filter((issue) => !issue.isBlocking).length,
          invalidRows: issues.filter((issue) => issue.isBlocking).length,
          createdRows: created,
          skippedRows: skipped,
          hasIssues: issues.length > 0,
          importFclRateIds: [],
          issues,
          errorCode: extracted?.errorCode,
          errorMessage: succeeded ? null
            : (job.errorMessage || extracted?.errorMessage || 'No se pudo completar la extracción.'),
        }
      }

      await new Promise<void>((resolve) => setTimeout(resolve, 3000))
    }

    // The job is still persisted on the server and can be resumed after reopening.
    throw new Error('La extracción continúa en segundo plano. Puede volver a esta pantalla para consultar su estado.')
  },

  async extractImportRates(
    file: File,
    correlationId?: string,
  ): Promise<ExtractImportRatesResultDto> {
    const storageKey = 'dhole:pricing:import-extraction-job'
    let jobId = localStorage.getItem(storageKey)
    if (!jobId) {
      const accepted = await this.enqueueImportRateExtraction(file, correlationId)
      jobId = accepted.jobId
      localStorage.setItem(storageKey, jobId)
    }
    return this.awaitManualImportExtraction(jobId)
  },

  approveImportRates(ids: string[]): Promise<NoContent> {
    return callEndpoint<NoContent, ImportRateBatchRequest>(Endpoints.approveImportRates, {
      body: { ids },
    })
  },

  approveImportRate(importRateId: string): Promise<NoContent> {
    return callEndpoint<NoContent>(Endpoints.approveImportRate, { params: { importRateId } })
  },

  assignImportRatePoe(
    importRateId: string,
    payload: AssignImportRatePoeRequest,
  ): Promise<NoContent> {
    return callEndpoint<NoContent, AssignImportRatePoeRequest>(Endpoints.assignImportRatePoe, {
      params: { importRateId },
      body: payload,
    })
  },

  reviewImportRate(importRateId: string, payload: ReviewImportRateRequest): Promise<NoContent> {
    return callEndpoint<NoContent, ReviewImportRateRequest>(Endpoints.reviewImportRate, {
      params: { importRateId },
      body: payload,
    })
  },

  rejectImportRates(ids: string[], payload: RejectImportRateRequest): Promise<NoContent> {
    return callEndpoint<NoContent, RejectImportRateBatchRequest>(Endpoints.rejectImportRates, {
      body: { ids, reason: payload.reason },
    })
  },

  rejectImportRate(importRateId: string, payload: RejectImportRateRequest): Promise<NoContent> {
    return callEndpoint<NoContent, RejectImportRateRequest>(Endpoints.rejectImportRate, {
      params: { importRateId },
      body: payload,
    })
  },

  deleteImportRates(ids: string[]): Promise<NoContent> {
    return callEndpoint<NoContent, DeleteBatchRequest>(Endpoints.deleteImportRates, {
      body: { ids },
    })
  },

  async getUsdCrcExchangeRate(): Promise<PricingExchangeRateDto> {
    const response = await callEndpoint<unknown>(Endpoints.getUsdCrcExchangeRate)
    return unwrapApiResponse<PricingExchangeRateDto>(response as never)
  },

  async getEurUsdExchangeRate(): Promise<PricingEuroExchangeRateDto> {
    const response = await callEndpoint<unknown>(Endpoints.getEurUsdExchangeRate)
    return unwrapApiResponse<PricingEuroExchangeRateDto>(response as never)
  },

  async browseRates(query?: BrowseRatesQuery): Promise<PagedResponse<RateDto>> {
    const multiKeys = [
      'executiveNames', 'statuses', 'agentIds', 'carrierIds', 'polIds', 'poeIds',
      'podIds', 'containerTypeIds', 'currencyIds',
    ] as const
    const simpleFilters = query ? { ...query } : undefined
    if (simpleFilters) {
      for (const key of multiKeys) delete simpleFilters[key]
    }
    const path = appendRateMultiFilters(
      withQuery(Endpoints.browseRates.path, simpleFilters),
      Object.fromEntries(multiKeys.map((key) => [key, query?.[key]])),
    )
    const response = await callEndpoint<unknown>({
      ...Endpoints.browseRates,
      path,
    })

    return unwrapPagedResponse<RateDto>(response)
  },

  async getRateRevisions(rateId: string, acceptedReferenceRevision?: number | null): Promise<RateRevisionDto[]> {
    const reference = acceptedReferenceRevision && acceptedReferenceRevision > 0
      ? '?acceptedReferenceRevision=' + encodeURIComponent(String(acceptedReferenceRevision)) : ''
    const response = await callEndpoint<unknown>({ method: 'GET', path: `/api/pricing/rates/${rateId}/revisions${reference}` })
    return unwrapApiResponse<RateRevisionDto[]>(response as never)
  },

  async getRate(rateId: string): Promise<RateDto> {
    const response = await callEndpoint<unknown>(Endpoints.getRateById, { params: { rateId } })
    return unwrapApiResponse<RateDto>(response as never)
  },

  async generateRateDocument(
    rateId: string,
    payload: GenerateRateDocumentRequest = {},
  ): Promise<Blob> {
    const path = Endpoints.generateRateDocument.path.replace('{{rateId}}', rateId)
    return fetchBlobClient(path, {
      method: 'POST',
      headers: { Accept: '*/*', 'Content-Type': 'application/json' },
      body: {
        templateCode: payload.templateCode?.trim() || 'pricing-fcl-client-quote',
        format: payload.format || 'pdf',
      },
    })
  },

  async downloadRateDocument(
    rateId: string,
    fileName: string,
    payload: GenerateRateDocumentRequest = {},
  ): Promise<void> {
    const format = payload.format || 'pdf'
    const blob = await this.generateRateDocument(rateId, { ...payload, format })
    const normalizedName = (fileName.trim() || 'cotizacion')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, ' ')
      .replace(/[. ]+$/g, '')
    const extension = `.${format}`
    downloadBlob(
      blob,
      normalizedName.toLowerCase().endsWith(extension)
        ? normalizedName
        : normalizedName + extension,
    )
  },

  async createRate(payload: CreateRateRequest, idempotencyKey?: string): Promise<string> {
    const response = await callEndpoint<unknown, CreateRateRequest>(Endpoints.createRate, {
      body: withoutMaritimeCarrier(payload),
      idempotencyKey,
    })

    return unwrapApiResponse<string>(response as never)
  },

  async createRateGroup(
    payload: { alternatives: GroupQuoteAlternativeRequest[] },
    idempotencyKey?: string,
  ): Promise<GroupQuoteResponse> {
    const response = await callEndpoint<unknown, typeof payload>({
      method: 'POST',
      path: '/api/pricing/rates/groups',
    }, { body: payload, idempotencyKey })
    return unwrapApiResponse<GroupQuoteResponse>(response as never)
  },

  async selectRateGroup(rateId: string, idempotencyKey = crypto.randomUUID()): Promise<{ parentRateId: string; selectedRateId: string }> {
    const response = await callEndpoint<unknown>({
      method: 'POST',
      path: `/api/pricing/rates/groups/${encodeURIComponent(rateId)}/select`,
    }, { idempotencyKey })
    return unwrapApiResponse<{ parentRateId: string; selectedRateId: string }>(response as never)
  },

  async getRateGroup(rateId: string): Promise<GroupQuoteSnapshot | null> {
    try {
      const response = await callEndpoint<unknown>({
        method: 'GET',
        path: `/api/pricing/rates/groups/${encodeURIComponent(rateId)}`,
      })
      return unwrapApiResponse<GroupQuoteSnapshot>(response as never)
    } catch (error) {
      // The 404 is expected for a historical single QUO, but other errors must
      // not be hidden as a non-group quotation.
      if (typeof error === 'object' && error !== null && 'status' in error && error.status === 404) return null
      throw error
    }
  },

  updateRate(rateId: string, payload: UpdateRateRequest & { operationsLease?: { reviewId: string; token: string } }): Promise<NoContent> {
    // The lease travels only as request headers, not as quotation data.
    const { operationsLease, ...body } = payload
    return callEndpoint<NoContent, UpdateRateRequest>(Endpoints.updateRate, {
      params: { rateId },
      body: withoutMaritimeCarrier(body),
      extraHeaders: operationsLease ? { 'X-Operations-Review-Id': operationsLease.reviewId, 'X-Rate-Request-Lease': operationsLease.token } : undefined,
    })
  },

  async duplicateRate(rateId: string, payload: DuplicateRateRequest): Promise<string> {
    const response = await callEndpoint<unknown, DuplicateRateRequest>(Endpoints.duplicateRate, {
      params: { rateId },
      body: payload,
    })

    return unwrapApiResponse<string>(response as never)
  },

  approveRateMargin(rateId: string, expectedRevisionNumber?: number): Promise<NoContent> {
    const endpoint = Endpoints.approveRateMargin
    return callEndpoint<NoContent>(expectedRevisionNumber == null ? endpoint : {
      ...endpoint, path: endpoint.path + '?expectedRevisionNumber=' + encodeURIComponent(expectedRevisionNumber),
    }, { params: { rateId } })
  },

  rejectRateMargin(rateId: string, payload: RejectRateMarginRequest): Promise<NoContent> {
    return callEndpoint<NoContent, RejectRateMarginRequest>(Endpoints.rejectRateMargin, {
      params: { rateId },
      body: payload,
    })
  },

  async assignRateIdtra(
    rateId: string,
    idtraNumber: string,
    otherReferences = '',
  ): Promise<{ idtraNumber: string; otherReferences?: string | null; dynamicsSync?: string }> {
    const response = await callEndpoint<unknown, { idtraNumber: string; otherReferences: string }>({
      method: 'PATCH',
      path: `/api/pricing/rates/${encodeURIComponent(rateId)}/idtra`,
    }, { body: { idtraNumber, otherReferences } })
    return unwrapApiResponse<{ idtraNumber: string; otherReferences?: string | null; dynamicsSync?: string }>(response as never)
  },

  setRateStatus(rateId: string, payload: SetRateStatusRequest): Promise<NoContent> {
    return callEndpoint<NoContent, SetRateStatusRequest>(Endpoints.setRateStatus, {
      params: { rateId },
      body: payload,
    })
  },

  resendRateRevision(rateId: string, revisionNumber: number): Promise<NoContent> {
    return callEndpoint<NoContent, { revisionNumber: number }>({
      method: 'POST',
      path: `/api/pricing/rates/${encodeURIComponent(rateId)}/resend`,
    }, {
      body: { revisionNumber },
      // Cada clic es un reenvío intencional; reintentar la misma petición
      // conserva la misma clave para no duplicar el correo.
      idempotencyKey: crypto.randomUUID(),
    })
  },

  resendAcceptedRateEmail(
    rateId: string, requestId: string, notificationType: string = 'opening',
  ): Promise<unknown> {
    return callEndpoint<unknown, { requestId: string; notificationType: string }>({
      method: 'POST',
      path: `/api/pricing/rates/${encodeURIComponent(rateId)}/acceptance-email/resend`,
    }, {
      body: { requestId, notificationType },
      idempotencyKey: requestId,
    })
  },

  deleteRates(ids: string[]): Promise<NoContent> {
    return callEndpoint<NoContent, DeleteBatchRequest>(Endpoints.deleteRates, { body: { ids } })
  },
}
