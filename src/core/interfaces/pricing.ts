import type { CargoMeasurementOverrides, CargoMeasurements } from '@/shared/types/cargoMeasurements'
import type { PagedResponse } from '@/core/api/apiResponse'

export type CostType = 'Optional' | 'Fixed' | 'Variable'
export type CostDetailType =
  | 'Freight'
  | 'OriginCharge'
  | 'DestinationCharge'
  | 'PortCharge'
  | 'CustomsCharge'
  | 'InlandTransport'
  | 'AgentCharge'
  | 'Documentation'
  | 'Insurance'
  | 'Other'
export type CostPortRole = 'Any' | 'Pol' | 'Poe' | 'Pod'
export type CostOperationalCondition =
  | 'DangerousCargo'
  | 'Overweight'
  | 'MerchantHaulage'
  | 'CarrierHaulage'
  | 'EmptyReturn'
  | 'ElectronicSeal'
  | 'Anticipado'
  | 'Redestino'
  | 'FiscalCargo'
  | 'NationalizedCargo'
export type ShipmentMode = 'Fcl' | 'Lcl' | 'Ftl' | 'Ltl' | 'Air' | 'AirConsol'
export type ImportedShipmentMode = 'Fcl' | 'LclColoader' | 'AirLclColoader' | 'Ltl' | 'Unknown'
export type RateType = 'Spot' | 'Tariff'
export type ChargeBasis =
  | 'PerShipment'
  | 'PerService'
  | 'PerContainer'
  | 'PerTruck'
  | 'PerTeu'
  | 'PerPickup'
  | 'PerCbm'
  | 'PerChargeableCbm'
  | 'PerCft'
  | 'PerChargeableCft'
  | 'PerKg'
  | 'PerLb'
  | 'Per100Kg'
  | 'PerTon'
  | 'PerPallet'
  | 'PerPackage'
  | 'PerDocument'
export type ImportSourceType = 'Email' | 'Pdf' | 'Excel' | 'Csv' | 'Image' | 'Manual' | 'AgentExtraction'
export type ImportStatus = 'Pending' | 'PreAuthorized' | 'Approved' | 'Rejected' | 'Created' | 'Expired'
export type RateStatus =
  | 'Draft'
  | 'PendingApproval'
  | 'ApprovedByManagement'
  | 'RejectedByManagement'
  | 'Open'
  | 'Sent'
  | 'AcceptedByClient'
  | 'RejectedByClient'
  | 'RequestedByClient'
  | 'Closed'
  | 'Cancelled'
  | 'Expired'
  | 'QUOVinculada'

export interface CostIncotermDto {
  id: string
  name: string
  code: string
}

export interface CostServiceDto {
  id: string
  name: string
  code: string
}

export interface CostRelationDto {
  id: string
  name: string
  code: string
}

export interface RateServiceDto {
  id: string
  name: string
  code: string
}

export type PickupCargoCondition = 'FiscalCargo' | 'NationalizedCargo'

export interface RatePickupLocationDto {
  address: string
  latitude?: number | null
  longitude?: number | null
  cargoCondition?: PickupCargoCondition | null
}

export type RateOperationType = 'Import' | 'Export' | 'TransitDomestic'

export type CompetitorTariffImportStatus =
  | 'Processing'
  | 'Processed'
  | 'ReviewRequired'
  | 'Failed'
  | 'Legacy'

export interface CompetitorTariffDto extends Record<string, unknown> {
  id: string
  polIds: string[]
  poeIds: string[]
  podIds: string[]
  carrierIds: string[]
  validFrom: string
  validTo: string
  shipmentMode: ShipmentMode
  storageId: string
  competitorCompanyName: string
  incotermId?: string | null
  originalFileName?: string | null
  extractionExecutionId?: string | null
  observationCount: number
  reviewCount: number
  importStatus: CompetitorTariffImportStatus | string
  importErrorCode?: string | null
  importErrorMessage?: string | null
  importedAtUtc: string
}

export interface CompetitorRateObservationDto extends Record<string, unknown> {
  id: string
  competitorTariffId: string
  competitorCompanyName: string
  incotermId?: string | null
  incotermCode?: string | null
  polId?: string | null
  polName?: string | null
  polCode?: string | null
  poeId?: string | null
  poeName?: string | null
  poeCode?: string | null
  podId?: string | null
  podName?: string | null
  podCode?: string | null
  carrierId?: string | null
  carrierName?: string | null
  carrierCode?: string | null
  containerTypeId?: string | null
  containerTypeCode?: string | null
  shipmentMode: ShipmentMode
  currency: string
  originalAmount?: number | null
  normalizedCurrency?: string | null
  normalizedAmount?: number | null
  validFrom: string
  validTo: string
  extractionConfidence: number
  normalizationConfidence: number
  isUsable: boolean
  needsReview: boolean
  sourcePol?: string | null
  sourcePoe?: string | null
}

export interface ReviewCompetitorRateObservationRequest extends Record<string, unknown> {
  incotermId: string
  polId: string
  poeId?: string | null
  podId?: string | null
  carrierId?: string | null
  containerTypeId?: string | null
  currency: string
  originalAmount: number
  validFrom: string
  validTo: string
}

export interface SetCompetitorTariffRoutesRequest extends Record<string, unknown> {
  polIds: string[]
  poeIds: string[]
}

export interface ImportCompetitorTariffRequest {
  id: string
  competitorCompanyName: string
  incotermId: string
  shipmentMode: ShipmentMode
  storageId: string
  validFrom?: string
  validTo?: string
  file: File
}

export interface UpsertCompetitorTariffRequest extends Record<string, unknown> {
  id?: string
  polIds: string[]
  poeIds: string[]
  podIds: string[]
  carrierIds: string[]
  validFrom: string
  validTo: string
  shipmentMode: ShipmentMode
  storageId: string
}

export interface BrowseCompetitorTariffsQuery extends Record<string, unknown> {
  pageNumber?: number
  pageSize?: number
  search?: string
  importStatus?: string[]
  polId?: string[]
  poeId?: string[]
  podId?: string[]
  carrierId?: string[]
  shipmentMode?: ShipmentMode[]
  validOn?: string
}

export interface MatchCompetitorTariffsQuery extends Record<string, unknown> {
  polId: string
  poeId: string
  podId: string
  carrierId: string
  shipmentMode: ShipmentMode
  validOn?: string
}

export interface CostDto extends Record<string, unknown> {
  id: string
  name: string
  costType: CostType
  costDetailType: CostDetailType
  carrierId?: string | null
  carrierName?: string | null
  carrierCode?: string | null
  agentId?: string | null
  agentName?: string | null
  agentCode?: string | null
  portId?: string | null
  portName?: string | null
  portCode?: string | null
  portRole?: CostPortRole | null
  polId?: string | null
  polName?: string | null
  polCode?: string | null
  poeId?: string | null
  poeName?: string | null
  poeCode?: string | null
  podId?: string | null
  podName?: string | null
  podCode?: string | null
  currencyId: string
  currencyName: string
  currencyCode: string
  costAmount: number
  saleAmount: number
  utilityAmount: number
  notes?: string | null
  isAccountant: boolean
  isActive: boolean
  incoterms: CostIncotermDto[]
  services?: CostServiceDto[]
  pols?: CostRelationDto[] | null
  poes?: CostRelationDto[] | null
  pods?: CostRelationDto[] | null
  carriers?: CostRelationDto[] | null
  agents?: CostRelationDto[] | null
  operationalConditions?: CostOperationalCondition[] | null
  shipmentMode?: ShipmentMode | null
  shipmentModes?: ShipmentMode[] | null
  chargeBasis: ChargeBasis
  minimumCostAmount?: number | null
  minimumSaleAmount?: number | null
  kgPerCbm?: number | null
  pricingRulesJson?: string | null
}

// Select responses expose the same commercial fields; IsActive is omitted by
// the API but keeping the DTO shape avoids losing named keys through the
// Record<string, unknown> index signature used by table components.
export type CostSelectDto = CostDto & { tierUnitResolved?: boolean }
export interface WizardCostRuleGap {
  costId: string
  name: string
  costType: CostType
  code: string
  serviceIds: string[]
}

export interface CreateCostRequest extends Record<string, unknown> {
  name: string
  costType: CostType
  costDetailType: CostDetailType
  carrierId?: string | null
  carrierName?: string | null
  carrierCode?: string | null
  agentId?: string | null
  agentName?: string | null
  agentCode?: string | null
  portId?: string | null
  portName?: string | null
  portCode?: string | null
  portRole?: CostPortRole | null
  polId?: string | null
  polName?: string | null
  polCode?: string | null
  poeId?: string | null
  poeName?: string | null
  poeCode?: string | null
  podId?: string | null
  podName?: string | null
  podCode?: string | null
  currencyId: string
  currencyName: string
  currencyCode: string
  costAmount: number
  saleAmount: number
  notes?: string | null
  isAccountant?: boolean
  incoterms?: CostIncotermDto[]
  services?: CostServiceDto[]
  operationalConditions?: CostOperationalCondition[]
  shipmentMode?: ShipmentMode | null
  shipmentModes?: ShipmentMode[] | null
  chargeBasis?: ChargeBasis
  minimumCostAmount?: number | null
  minimumSaleAmount?: number | null
  kgPerCbm?: number | null
  pricingRulesJson?: string | null
}

export type UpdateCostRequest = CreateCostRequest
export interface SetCostActiveRequest extends Record<string, unknown> {
  isActive: boolean
}

export interface ImportRateDto extends Record<string, unknown> {
  id: string
  importBatchId: string
  extractionRecordId: string
  sourceType: ImportSourceType
  shipmentMode?: ImportedShipmentMode
  importProfileId: string
  importProfileName: string
  importProfileCode: string
  importProfileSlug: string
  polId: string
  pol: string
  polCode: string
  polSlug: string
  poeId: string
  poe: string
  poeCode: string
  poeSlug: string
  podId: string
  pod: string
  podCode: string
  podSlug: string
  carrierId: string
  carrier: string
  carrierCode: string
  carrierSlug: string
  agentId: string
  agent: string
  agentCode: string
  agentSlug: string
  containerTypeId: string
  containerType: string
  containerTypeCode: string
  containerTypeSlug: string
  currencyId: string
  currency: string
  currencyCode: string
  currencySlug: string
  commodity?: string | null
  spaceComment?: string | null
  freight: number
  oceanFreight?: number | null
  originCharges?: number | null
  destinationCharges?: number | null
  surcharges?: number | null
  totalCost?: number | null
  totalSale?: number | null
  profit?: number | null
  margin?: number | null
  freeDays: number
  transitDays?: number | null
  validFrom: string
  validTo: string
  rawDataJson: string
  status: ImportStatus
  usedAsRateCount: number
  createdAsRateHeaderId?: string | null
}

export type ImportRateSelectDto = ImportRateDto

export interface PricingDecisionRateDto extends Record<string, unknown> {
  importRateId: string
  importBatchId: string
  carrier: string
  internationalOceanFreight: number
  internationalLandFreight?: number | null
  currency: string
  containerType: string
  pol: string
  poe: string
  validFrom: string
  validTo: string
  status: ImportStatus
  totalSale?: number | null
  margin?: number | null
  spaceComment: string
  spaceScore: number
  spaceRisk: 'Bajo' | 'Medio' | 'Alto' | string
  priorityScore: number
  priorityReason: string
}

export interface PricingDecisionLaneDto extends Record<string, unknown> {
  key: 'limon-moin' | 'puerto-caldera' | 'multimodal'
  name: string
  description: string
  totalOptions: number
  rates: PricingDecisionRateDto[]
}

export interface PricingDecisionDashboardDto extends Record<string, unknown> {
  dateFrom?: string | null
  dateTo?: string | null
  multimodalInternationalLandFreight: number
  totalOptions: number
  lanes: PricingDecisionLaneDto[]
}

export interface PricingDecisionDashboardQuery extends Record<string, unknown> {
  dateFrom?: string | null
  dateTo?: string | null
  containerType?: string | null
}

export interface PricingRateDashboardQuery extends Record<string, unknown> {
  createdFrom?: string | null
  createdTo?: string | null
  modifiedFrom?: string | null
  modifiedTo?: string | null
  validityFrom?: string | null
  validityTo?: string | null
}

export interface PricingRateStatusSummaryDto extends Record<string, unknown> {
  status: RateStatus
  count: number
  percentage: number
}

export interface PricingRateCurrencySummaryDto extends Record<string, unknown> {
  currencyId: string
  currencyName: string
  currencyCode: string
  rateCount: number
  totalCostAmount: number
  totalSaleAmount: number
  totalUtilityAmount: number
  averageMarginPercentage: number
}

export interface PricingAcceptedModeSummaryDto extends Record<string, unknown> {
  shipmentMode: 'Fcl' | 'Lcl' | 'Ftl' | 'Ltl' | 'Air'
  currencyCode: string
  currencyName: string
  rateCount: number
  totalCostAmount: number
  totalSaleAmount: number
  totalUtilityAmount: number
}

export interface PricingRateDashboardItemDto extends Record<string, unknown> {
  id: string
  rateCode: string
  quoNumber?: string | null
  rateName: string
  status: RateStatus
  createdByUserId?: string | null
  createdByUserName?: string | null
  createdByDisplayName?: string | null
  reviewedByUserId?: string | null
  reviewedByUserName?: string | null
  reviewedByDisplayName?: string | null
  lastModifiedByUserId?: string | null
  lastModifiedByUserName?: string | null
  lastModifiedByDisplayName?: string | null
  clientName?: string | null
  clientAccountId?: string | null
  clientLeadId?: string | null
  executiveName?: string | null
  carrierName?: string | null
  polName: string
  poeName: string
  podName: string
  containerTypeName: string
  currencyCode: string
  totalUtilityAmount: number
  marginPercentage: number
  createdAtUtc: string
  updatedAtUtc?: string | null
  validFrom: string
  validTo: string
}

export interface PricingRateDashboardDto extends Record<string, unknown> {
  totalRates: number
  pendingApprovalCount: number
  approvedCount: number
  rejectedCount: number
  openCount: number
  sentCount: number
  requestedByClientCount: number
  acceptedByClientCount: number
  closedCount: number
  expiredCount: number
  lastCreatedAtUtc?: string | null
  lastModifiedAtUtc?: string | null
  statuses: PricingRateStatusSummaryDto[]
  financials: PricingRateCurrencySummaryDto[]
  recentRates: PricingRateDashboardItemDto[]
  acceptedByMode: PricingAcceptedModeSummaryDto[]
}

export interface CatalogSnapshotRequest extends Record<string, unknown> {
  id: string
  name: string
  code: string
  slug: string
}

export interface CreateImportRateRequest extends Record<string, unknown> {
  importBatchId: string
  extractionRecordId: string
  sourceType: ImportSourceType
  profile: CatalogSnapshotRequest
  pol: CatalogSnapshotRequest
  poe: CatalogSnapshotRequest
  pod: CatalogSnapshotRequest
  carrier: CatalogSnapshotRequest
  agent: CatalogSnapshotRequest
  containerType: CatalogSnapshotRequest
  currency: CatalogSnapshotRequest
  commodity?: string | null
  spaceComment?: string | null
  oceanFreight: number
  originCharges: number
  destinationCharges: number
  surcharges: number
  totalCost: number
  totalSale: number
  profit: number
  margin: number
  freeDays: number
  transitDays?: number | null
  validFrom: string
  validTo: string
  rawDataJson?: string | null
}

export interface ImportRateBatchRequest extends Record<string, unknown> {
  ids: string[]
}

export interface AssignImportRatePoeRequest extends Record<string, unknown> {
  poeId: string
}

export interface ReviewImportRateRequest extends Record<string, unknown> {
  importProfileId: string
  shipmentMode?: Exclude<ImportedShipmentMode, 'Unknown'>
  polId: string
  poeId: string
  podId: string
  carrierId: string | null
  agentId: string
  containerTypeId: string | null
  currencyId: string
  commodity?: string | null
  spaceComment?: string | null
  oceanFreight: number
  originCharges: number
  destinationCharges: number
  surcharges: number
  totalSale?: number | null
  freeDays: number
  transitDays?: number | null
  validFrom: string
  validTo: string
  reviewNotes?: string | null
}

export interface RejectImportRateRequest extends Record<string, unknown> {
  reason: string
}

export interface RejectImportRateBatchRequest extends RejectImportRateRequest {
  ids: string[]
}

export interface ExtractImportRatesIssueDto extends Record<string, unknown> {
  code: string
  message: string
  isBlocking: boolean
  sourceSheetName?: string | null
  sourceRowNumber?: number | null
  columnName?: string | null
  rawValue?: string | null
}

export interface ManualImportExtractionJobDto extends Record<string, unknown> {
  jobId: string
  status: 'Pending' | 'Processing' | 'Completed' | 'Failed'
  errorMessage?: string | null
  extractionResult?: {
    success: boolean
    extractionExecutionId?: string | null
    persistedRows: number
    skippedRows: number
    issues?: ExtractImportRatesIssueDto[]
    errorCode?: string | null
    errorMessage?: string | null
  } | null
}

// Backward compatibility for older pricing views still using the FCL DTO alias.
export type ExtractImportFclRatesResultDto = ExtractImportRatesResultDto

export interface ExtractImportRatesResultDto extends Record<string, unknown> {
  success: boolean
  pricingImportId: string
  correlationId: string
  totalRows: number
  validRows: number
  warningRows: number
  invalidRows: number
  createdRows: number
  skippedRows: number
  hasIssues: boolean
  importFclRateIds: string[]
  issues: ExtractImportRatesIssueDto[]
  errorCode?: string | null
  errorMessage?: string | null
}

export interface RateTermItemDto extends Record<string, unknown> {
  id: string
  text: string
  sortOrder: number
  isActive: boolean
}

export interface CreateRateTermItemRequest extends Record<string, unknown> {
  text: string
  sortOrder?: number
}

export interface UpdateRateTermItemRequest extends Record<string, unknown> {
  text: string
  sortOrder: number
  isActive: boolean
}

export interface SetRateTermItemActiveRequest extends Record<string, unknown> {
  isActive: boolean
}

export interface CarrierFreeDayRuleDto extends Record<string, unknown> {
  id: string
  carrierId: string
  carrierName: string
  carrierCode: string
  freeDays: number
  isActive: boolean
}

export interface UpsertCarrierFreeDayRuleRequest extends Record<string, unknown> {
  carrierId: string
  carrierName: string
  carrierCode: string
  freeDays: number
  isActive: boolean
}

export type RateTermCategory = 'Includes' | 'SubjectTo' | 'Excludes'

export interface RateTermBlockItemDto extends Record<string, unknown> {
  rateTermItemId: string
  text: string
  category: RateTermCategory
  sortOrder: number
}

export interface RateTermBlockDto extends Record<string, unknown> {
  id: string
  name: string
  rateType?: RateType | null
  shipmentMode?: ShipmentMode | null
  poeId?: string | null
  poeName?: string | null
  poeCode?: string | null
  incotermId?: string | null
  incotermName?: string | null
  incotermCode?: string | null
  sortOrder: number
  isActive: boolean
  items: RateTermBlockItemDto[]
}

export interface UpsertRateTermBlockRequest extends Record<string, unknown> {
  name: string
  rateType?: RateType | null
  shipmentMode?: ShipmentMode | null
  poeId?: string | null
  poeName?: string | null
  poeCode?: string | null
  incotermId?: string | null
  incotermName?: string | null
  incotermCode?: string | null
  sortOrder: number
  isActive: boolean
  items: Array<{ rateTermItemId: string; category: RateTermCategory; sortOrder: number }>
}

export interface RateDetailDto extends Record<string, unknown> {
  catalogStatus?: 'Active' | 'Inactive' | 'Deleted' | 'Missing' | null
  id: string
  rateHeaderId: string
  costId?: string | null
  name: string
  costDetailType: CostDetailType
  costType: CostType
  chargeBasis: ChargeBasis
  currencyId: string
  currencyName: string
  currencyCode: string
  costAmount: number
  saleAmount: number
  utilityAmount: number
  quantity: number
  notes?: string | null
  billToClient?: string | null
  applyDestinationTax: boolean
  destinationTaxRate: number
  destinationTaxAmount: number
  // Server-resolved quote amounts: same immutable commercial projection as PDF.
  commercialQuantity?: number
  commercialUnitCost?: number
  commercialUnitSale?: number
  commercialCostSubtotal?: number
  commercialSaleSubtotal?: number
  commercialTaxAmount?: number
  commercialSaleTotal?: number
  commercialUtilitySubtotal?: number
  showOnClientPdf?: boolean
}

export interface RateContainerDto extends Record<string, unknown> {
  id: string
  rateHeaderId: string
  containerTypeId: string
  containerTypeName: string
  containerTypeCode: string
  quantity: number
  unitWeightsKg?: number[]
  overweightUnitCount?: number
}

export interface RateCargoLineDto extends Record<string, unknown> {
  recordedVolumeCbm?: number | null
  operationsCargo?: Record<string, unknown> | null
  description?: string | null
  packages: number
  pallets: number
  weightKg: number
  lengthCm: number
  widthCm: number
  heightCm: number
  volumeCbm: number
  isStackable?: boolean | null
  billableVolumeCbm: number
  deadSpaceCbm: number
}

export interface RateCargoLineRequest extends Record<string, unknown> {
  recordedVolumeCbm?: number | null
  operationsCargo?: Record<string, unknown> | null
  description?: string | null
  packages: number
  pallets: number
  weightKg: number
  lengthCm: number
  widthCm: number
  heightCm: number
  isStackable?: boolean | null
}

export interface PricingEuroExchangeRateDto extends Record<string, unknown> {
  dollars: number // USD por 1 EUR; campo "dolares" de Hacienda
  colones: number
  rateDate: string
  capturedAtUtc: string
  source: string
}

export interface PricingExchangeRateDto extends Record<string, unknown> {
  purchase: number
  sale: number
  rateDate: string
  capturedAtUtc: string
  source: string
}

export interface RateDto extends Record<string, unknown> {
  lclGroupAgentId?: string | null
  lclGroupAgentName?: string | null
  lclGroupAgentCode?: string | null
  operationalIdtraOverride?: boolean
  confirmedOperationsIdtras?: string | null
  operationsLinkAccountId?: string | null
  operationsLinkModality?: string | null
  operationsLinkReason?: string | null
  operationsBindingVersion?: number
  operationalIdtraCaseId?: string | null
  operationalIdtraNumber?: string | null
  id: string
  rateCode: string
  rateName: string
  revisionNumber: number
  sourceImportFclRateId?: string | null
  agentId?: string | null
  agentName?: string | null
  agentCode?: string | null
  carrierId?: string | null
  carrierName?: string | null
  carrierCode?: string | null
  polId: string
  polName: string
  polCode: string
  poeId: string
  poeName: string
  poeCode: string
  podId?: string | null
  podName?: string | null
  podCode?: string | null
  containerTypeId: string
  containerTypeName: string
  containerTypeCode: string
  incotermId?: string | null
  incotermName?: string | null
  incotermCode?: string | null
  warehouseId?: string | null
  pickupAddress?: string | null
  pickupLatitude?: number | null
  pickupLongitude?: number | null
  pickupLocations?: RatePickupLocationDto[]
  inlandPickupLocation?: RateInlandServiceLocation | null
  inlandDeliveryLocation?: RateInlandServiceLocation | null
  inlandPickupLocations?: RateInlandServiceLocation[]
  inlandDeliveryLocations?: RateInlandServiceLocation[]
  containerQuantity: number
  currencyId: string
  currencyName: string
  currencyCode: string
  exchangeRatePurchase?: number | null
  exchangeRateSale?: number | null
  exchangeRateApplied?: number | null
  exchangeRateDate?: string | null
  exchangeRateCapturedAtUtc?: string | null
  exchangeRateSource?: string | null
  exchangeRateManualOverride: boolean
  freeDays: number
  validFrom: string
  validTo: string
  clientAccountId?: string | null
  clientLeadId?: string | null
  clientName?: string | null
  executiveName?: string | null
  idtraNumber?: string | null
  otherReferences?: string | null
  quoNumber?: string | null
  groupQuoteNumber?: string | null
  commercialGroupId?: string | null
  createdAtUtc?: string | null
  groupAlternativeCount?: number
  sellerReceivedAtUtc?: string | null
  sellerReceivedBy?: string | null
  revisionPending?: boolean
  pricingModificationActive?: boolean
  currentRateStatus?: RateStatus
  acceptedAtUtc?: string | null
  commercialStatusChangedAtUtc?: string | null
  sentAtUtc?: string | null
  reapprovalRequestedAtUtc?: string | null
  pendingReapproval?: boolean
  reapprovalReason?: string | null
  includes?: string | null
  subjectTo?: string | null
  excludes?: string | null
  transitTime?: string | null
  carrierRoute?: string | null
  carrierComments?: string | null
  transitDays?: number | null
  cargoValue?: number
  useAllInPresentation: boolean
  manualAllInPresentation?: boolean | null
  rateType: RateType
  shipmentMode: ShipmentMode
  operationType: RateOperationType
  totalPackages: number
  storageDays?: number | null
  totalPallets: number
  totalWeightKg: number
  totalVolumeCbm: number
  kgPerCbm: number
  chargeableQuantity: number
  cargoLines: RateCargoLineDto[]
  cargoMeasurements?: CargoMeasurements | null
  totalCostAmount: number
  totalSaleAmount: number
  totalUtilityAmount: number
  totalCostUsd: number
  totalSaleUsd: number
  totalUtilityUsd: number
  totalCostCrc: number
  totalSaleCrc: number
  totalUtilityCrc: number
  totalTaxUsd?: number
  totalTaxCrc?: number
  totalSaleWithTaxUsd?: number
  totalSaleWithTaxCrc?: number
  marginPercentage: number
  requiredApproval: boolean
  status: RateStatus
  linkedAcceptedRateId?: string | null
  createdByUserId?: string | null
  createdByUserName?: string | null
  createdByDisplayName?: string | null
  reviewedByUserId?: string | null
  reviewedByUserName?: string | null
  reviewedByDisplayName?: string | null
  lastModifiedByUserId?: string | null
  lastModifiedByUserName?: string | null
  lastModifiedByDisplayName?: string | null
  closedReason?: string | null
  closedAtUtc?: string | null
  closedBy?: string | null
  closedByUserId?: string | null
  closedByUserName?: string | null
  closedByDisplayName?: string | null
  containers?: RateContainerDto[]
  rateDetails: RateDetailDto[]
  services?: RateServiceDto[]
  finalBackupStorageIds?: string[]
}

export interface RateRevisionDto extends Record<string, unknown> {
  id: string
  rateHeaderId: string
  revisionNumber: number
  status: string
  rateName: string
  idtraNumber?: string | null
  otherReferences?: string | null
  quoNumber?: string | null
  totalCostUsd?: number
  totalCostCrc?: number
  totalSaleUsd: number
  totalSaleCrc: number
  marginPercentage: number
  createdAtUtc: string
  createdBy?: string | null
  snapshotJson: string
  resolvedIncotermCode?: string | null
}

export interface RateSelectDto extends Record<string, unknown> {
  id: string
  label: string
  status: RateStatus
  isActive: boolean
}

export interface CreateRateDetailRequest extends Record<string, unknown> {
  costId?: string | null
  name: string
  costDetailType: CostDetailType
  costType: CostType
  chargeBasis?: ChargeBasis
  currencyId: string
  currencyName: string
  currencyCode: string
  costAmount: number
  saleAmount: number
  notes?: string | null
  billToClient?: string | null
  quantity?: number | null
  applyDestinationTax?: boolean
  destinationTaxRate?: number
}

export interface CreateRateContainerRequest extends Record<string, unknown> {
  containerTypeId: string
  containerTypeName: string
  containerTypeCode: string
  quantity: number
  // One real weight per physical FCL/FTL unit; totalWeightKg is only an aggregate.
  unitWeightsKg?: number[]
  overweightUnitCount?: number
}

export interface RateInlandServiceLocation {
  address: string
  latitude?: number | null
  longitude?: number | null
  cargoCondition?: PickupCargoCondition | null
  billingParty?: 'Exporter' | 'Importer' | 'Both' | 'ByAgreement' | null
}

export interface CreateRateRequest extends Record<string, unknown> {
  operationalConditions?: string[]
  lclGroupAgentId?: string | null
  sourceImportFclRateId?: string | null
  agentId?: string | null
  agentName?: string | null
  agentCode?: string | null
  carrierId?: string | null
  carrierName?: string | null
  carrierCode?: string | null
  polId: string
  polName: string
  polCode: string
  poeId: string
  poeName: string
  poeCode: string
  podId?: string | null
  podName?: string | null
  podCode?: string | null
  containerTypeId: string
  containerTypeName: string
  containerTypeCode: string
  incotermId?: string | null
  incotermName?: string | null
  incotermCode?: string | null
  warehouseId?: string | null
  pickupAddress?: string | null
  pickupLatitude?: number | null
  pickupLongitude?: number | null
  pickupLocations?: RatePickupLocationDto[]
  inlandPickupLocation?: RateInlandServiceLocation | null
  inlandDeliveryLocation?: RateInlandServiceLocation | null
  inlandPickupLocations?: RateInlandServiceLocation[]
  inlandDeliveryLocations?: RateInlandServiceLocation[]
  exchangeRatePurchase?: number | null
  exchangeRateSale?: number | null
  exchangeRateApplied?: number | null
  currencyId: string
  currencyName: string
  currencyCode: string
  freeDays: number
  validFrom: string
  validTo: string
  containerQuantity: number
  clientAccountId?: string | null
  clientLeadId?: string | null
  clientName?: string | null
  executiveName?: string | null
  executiveUserId?: string | null
  idtraNumber?: string | null
  otherReferences?: string | null
  quoNumber?: string | null
  includes?: string | null
  subjectTo?: string | null
  excludes?: string | null
  transitTime?: string | null
  carrierRoute?: string | null
  carrierComments?: string | null
  transitDays?: number | null
  cargoValue?: number
  useAllInPresentation?: boolean
  manualAllInPresentation?: boolean | null
  rateType?: RateType
  operationType?: RateOperationType
  services?: RateServiceDto[]
  containers?: CreateRateContainerRequest[]
  shipmentMode?: ShipmentMode
  totalPackages?: number
  storageDays?: number | null
  totalPallets?: number
  totalWeightKg?: number
  totalVolumeCbm?: number
  kgPerCbm?: number
  cargoLines?: RateCargoLineRequest[]
  cargoMeasurements?: CargoMeasurementOverrides
  finalBackupStorageIds?: string[]
  details: CreateRateDetailRequest[]
}

export interface UpsertRateExtraDetailRequest extends CreateRateDetailRequest {
  id?: string | null
}

export interface UpdateRateRequest extends Omit<
  CreateRateRequest,
  'sourceImportFclRateId' | 'details'
> {
  agentId: string
  agentName: string
  agentCode: string
  carrierId: string | null
  carrierName: string | null
  carrierCode: string | null
  extraDetails: UpsertRateExtraDetailRequest[]
  removedExtraDetailIds: string[]
  replaceExtraDetails?: boolean
  saveAsDraft?: boolean
  expectedRevisionNumber?: number
  expectedOperationsReviewVersion?: number
  modificationRequestId?: string | null
  updateReason?: string | null
}

export interface DuplicateRateRequest extends Record<string, unknown> {
  validFrom: string
  validTo: string
  applyTariff?: boolean
  identicalCopy?: boolean
  clientName?: string | null
  executiveName?: string | null
  clientAccountId?: string | null
  clientLeadId?: string | null
  idtraNumber?: string | null
}

export interface RejectRateMarginRequest extends Record<string, unknown> {
  reason: string
}

export interface GenerateRateDocumentRequest extends Record<string, unknown> {
  templateCode?: string | null
  format?: 'pdf' | 'xlsx' | 'csv'
}

export interface SetRateStatusRequest extends Record<string, unknown> {
  status: Extract<
    RateStatus,
    'Open' | 'Sent' | 'RequestedByClient' | 'AcceptedByClient' | 'RejectedByClient' | 'Closed' | 'Cancelled' | 'QUOVinculada'
  >
  reason?: string | null
  idtraNumber?: string | null
  expectedOperationalIdtraCaseId?: string | null
  expectedRevisionNumber?: number
  otherReferences?: string | null
  observations?: string | null
  deliveryTarget?: 'seller' | 'client' | null
  contactId?: string | null
  linkedAcceptedRateId?: string | null
}

export interface DeleteBatchRequest extends Record<string, unknown> {
  ids: string[]
}

export interface BrowseCostsQuery extends Record<string, unknown> {
  /** Read-only FCL wizard bundle comparison; not a persisted operational flag. */
  compareHaulageAlternatives?: boolean
  refreshCatalog?: boolean
  operationalConditions?: string
  pageNumber?: number
  pageSize?: number
  search?: string | null
  costType?: CostType | null
  costDetailType?: CostDetailType | null
  carrierId?: string | null
  agentId?: string | null
  portId?: string | null
  portRole?: CostPortRole | null
  currencyId?: string | null
  isActive?: boolean | null
  polId?: string | null
  poeId?: string | null
  podId?: string | null
  incotermId?: string | null
  shipmentMode?: ShipmentMode | null
  applicableToContext?: boolean | null
  serviceIds?: string | null
  containerTypeId?: string | null
  weightKg?: number | null
  volumeCbm?: number | null
  packages?: number | null
  storageDays?: number | null
}

export interface BrowseImportRatesQuery extends Record<string, unknown> {
  pageNumber?: number
  pageSize?: number
  search?: string | null
  importBatchId?: string | null
  sourceType?: ImportSourceType | null
  status?: ImportStatus | null
  agent?: string | null
  carrier?: string | null
  pol?: string | null
  poe?: string | null
  pod?: string | null
  containerType?: string | null
  currency?: string | null
  quoteDate?: string | null
  shipmentMode?: ImportedShipmentMode | null
  validFrom?: string | null
  validTo?: string | null
}

export interface BrowseRatesQuery extends Record<string, unknown> {
  sortBy?: string
  sortDirection?: "asc" | "desc"
  executiveNames?: string[]
  statuses?: string[]
  agentIds?: string[]
  carrierIds?: string[]
  polIds?: string[]
  poeIds?: string[]
  podIds?: string[]
  containerTypeIds?: string[]
  currencyIds?: string[]
  pageNumber?: number
  pageSize?: number
  search?: string | null
  idtraNumber?: string | null
  otherReferences?: string | null
  quoNumber?: string | null
  sourceImportFclRateId?: string | null
  sourceTariffRateId?: string | null
  rateType?: RateType | null
  tariffMasterOnly?: boolean | null
  excludeTariffMasters?: boolean | null
  groupQuotes?: boolean | null
  agentId?: string | null
  carrierId?: string | null
  polId?: string | null
  poeId?: string | null
  podId?: string | null
  containerTypeId?: string | null
  currencyId?: string | null
  status?: RateStatus | null
  requiredApproval?: boolean | null
  quoteDate?: string | null
  validFrom?: string | null
  validTo?: string | null
}

export type CostPagedResponse = PagedResponse<CostDto>
export type ImportRatePagedResponse = PagedResponse<ImportRateDto>
export type RatePagedResponse = PagedResponse<RateDto>
