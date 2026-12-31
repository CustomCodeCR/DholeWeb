import { AUTH_SCOPES, OPERATIONS_SCOPES, OPERATIONS_CONFIG_SCOPES } from '@/core/auth/scopes'
import { ApiError } from '@/core/api/apiErrorHandler'
import type { RoutingPlan, RoutingProposal, RoutingPreparationReceipt, RoutingExecution, RoutingCommand, RoutingReceipt } from '../utils/routingContract'
import { useAuthStore } from '@/core/stores/authStore'
import { fetchClient, fetchProtectedBlob } from '@/core/api/fetchConfig'
import type { CargoSnapshot, CargoEdit, CargoLine } from '../utils/cargoDetail'

export interface OperationsStatusDefinition {
  code: string
  label: string
  stage: string
  order: number
}
export type OperationsDepartment = 'APERTURAS' | 'COORDINACION_ORIGEN'
export interface OperationsMember {
  userId: string
  capacityPoints: number
  isSupervisor: boolean
  roleCode?: string | null
  isAvailable: boolean
}
export interface OperationsAssignmentTeam {
  id: string
  name: string
  departmentCode: string
  availableReviewers: number
  canAssign: boolean
}
export interface OperationsTeam {
  id: string
  companyId: string
  departmentCode: string
  organizationKey?: string | null
  name: string
  isActive: boolean
  members: OperationsMember[]
  operatorScopes?: string[]
  supervisorScopes?: string[]
  roleProfiles?: Record<string, string[]>
}
export interface OperationsCaseEditContext {
  caseId: string; version: number; canEditGeneral: boolean; canManageTeams: boolean
  itinerary: {departed: boolean; canReplanDraft: boolean; legs: Array<{id:string;sequence:number;status:string;transportCode:string;actualDepartureAtUtc?:string|null;actualArrivalAtUtc?:string|null}>}
}
export interface OperationsAssociatedTeam { teamId: string; userId: string; teamName: string; departmentCode: string }
export interface OperationsAssociatedTeams { caseId: string; version: number; canManage: boolean; teams: OperationsAssociatedTeam[] }
export interface OperationsUser { id: string; displayName: string; userName: string }
export interface OperationsAudit {
  eventId: string
  actionCode: string
  actorUserId: string
  beforeJson: string | null
  afterJson: string | null
  occurredAtUtc: string
}
export interface OperationsValidator {
  canReview?: boolean
  supervisoryReview?: boolean
  id: string
  slot: number
  userId: string
  status: string
  comment?: string | null
  reviewedAtUtc?: string | null
}
export type OperationsGcfRow = {
  id: string; code: string; kind: string; parentCode: string | null
  issuedAtUtc: string; retiredAtUtc: string | null; issuedBy: string | null; retiredBy: string | null
  case: { id: string; idtra: string; accountId: string; modalityCode: string; destinationCountryCode: string | null } | null
  schedule: { id: string; name: string; modality: string } | null
  country: string | null
}
export type OperationsGcfFilters = { q?: string; year?: string; kind?: string; state?: string; country?: string; modality?: string }
export type OperationsGcfMatch = { current: string | null; matched: string | null }
export type PricingIdtraCandidate = {
  id: string; idtra: string; modalityCode: string; version: number; linkPending?: boolean
  confirmed?: boolean; detached?: boolean; apertureType?: 'MANUAL' | 'AUTOMATIC'; status?: string; departmentCode?: string | null
}
export type OperationsCaseRow = {
  id: string
  idtra: string
  accountId: string
  modalityCode: string
  apertureType: 'MANUAL' | 'AUTOMATIC'
  sourceQuoteId: string | null
  sourceQuoteOptionId: string | null
  quoteNumber?: string | null
  currentQuotes?: { id: string; quoteId: string; quoteOptionId: string | null; quoteNumber: string | null }[]
  currentQuoteId?: string | null
  currentQuoteOptionId?: string | null
  currentQuoteNumber?: string | null
  executiveUserId: string
  originCountryCode?: string | null
  destinationCountryCode?: string | null
  currentStageId?: string | null
  departmentCode?: string | null
  departmentStatus?: string | null
  originStatusCode?: string | null
  teamName?: string | null
  assignedUserId?: string | null
  pendingValidatorIds?: string[]
  canReview?: boolean
  unassignedDepartments?: string[]
  status: string
  priority: number
  createdAtUtc: string
  updatedAtUtc: string
  etd?: string | null
  eta?: string | null
  cargoReady?: string | null
  openEta?: string | null
  isUrgent?: boolean
  statusCode?: string
  financialStatusCode?: string | null
  managementValidationStatusCode?: string | null
}
export interface ManagementValidationStage {stageId:string;departmentCode:string;stageVersion:number;pending:boolean;canRequest:boolean;canResolve:boolean}
export interface OperationsCaseDetail {
  pricingLinkMode?: string | null
  operationalStatusCode?: string | null
  operationalStatusLabel?: string | null
  financialStatusCode?: string | null
  financialStatusLabel?: string | null
  financialStatusOptions?: OperationsStatusDefinition[]
  managementValidationLabel?: string | null
  managementValidationStages?: ManagementValidationStage[]
  isUrgent?: boolean
  canManageUrgency?: boolean
  cancellationReason?: string | null
  cancelledBy?: string | null
  cancelledByName?: string | null
  cancelledAtUtc?: string | null
  openingDataJson?: string
  id: string
  idtra: string
  accountId: string
  modalityCode: string
  apertureType: 'MANUAL' | 'AUTOMATIC'
  sourceQuoteId: string | null
  sourceQuoteOptionId: string | null
  executiveUserId: string
  originCountryCode: string | null
  destinationCountryCode: string | null
  companyId: string
  version: number
  complexityPoints: number
  status: string
  priority: number
  createdBy?: string
  createdAtUtc: string
  updatedAtUtc: string
  stages: Array<{ id: string; departmentCode: string; status: string; teamId: string | null; version: number }>
}
export interface ApertureRow {
  id: string
  idtra: string
  companyId: string
  accountId: string
  modalityCode: string
  apertureType: 'MANUAL' | 'AUTOMATIC'
  sourceQuoteId: string | null
  sourceQuoteOptionId: string | null
  status: string
  priority: number
  isUrgent?: boolean
  createdAtUtc: string
  validators: OperationsValidator[]
}
export interface ValidationPair {
  canEditOpening?: boolean
  caseVersion?: number
  canAssign?: boolean
  reviewBlockedReason?: string | null
  approval?: {
    canApprove: boolean
    canTransfer: boolean
    canRequestChanges?: boolean
    receiver: { id: string; kind: string; department: string; teamId: string | null; teamName: string | null } | null
    missingFields: string[]
    pendingCodes: string[]
    blocker: string | null
    reviewReasons: string[]
    warnings?: string[]
  } | null
  stage: { id: string; status: string; teamId: string | null }
  requiredReviewers: number
  validators: OperationsValidator[]
}
export interface OperationsDashboard {
  teams: Array<{ id: string; name: string; departmentCode: string; isActive: boolean; isSupervisor: boolean }>
  stats: { total: number; manual: number; automatic: number; awaitingAssignment: number; inReview: number; approved: number }
  documentStats?: { pendingCases: number; masterPending: number; childPending: number; generalPending: number; received: number; pendingReview: number; approved: number; rejected: number; pendingGeneration: number; overdue: number; completedCases: number } | null
  items: Array<{
    id: string; idtra: string; modalityCode: string; status: string; priority: number; isUrgent?: boolean
    apertureType: 'MANUAL' | 'AUTOMATIC'; sourceQuoteId: string | null
    createdAtUtc: string; teamId: string | null; approvedReviews: number; pendingReviews: number
    currentStageId?: string | null; departmentCode?: string | null; canReview?: boolean
  }>
}

export type OperationsTabCode = 'RESUMEN' | 'QUO' | 'APERTURAS' | 'COORDINACION_ORIGEN' | 'DOCUMENTACION' | 'TRANSITO' | 'PANAMA' | 'COSTA_RICA' | 'FINANZAS'
export type OperationsTabLevel = 'EDITABLE' | 'READ_ONLY' | 'LOCKED' | 'NOT_APPLICABLE'
export interface OperationsCaseTab { code: OperationsTabCode; accessLevel: OperationsTabLevel; ownerDepartment?: OperationsTabCode; stageId?: string | null }
/** Additive navigation contract; existing workspace keeps using caseTabs until
 * destination, documentation and resource-scoped costs are ready. */
export type OperationsTabCodeV2 = 'RESUMEN' | 'QUO' | 'DOCUMENTACION' | 'COORDINACION_ORIGEN' | 'TRANSITO' | 'DESTINO'
export interface OperationsCaseTabsV2 {
  caseId: string
  contractVersion: 2
  canEditGeneral?: boolean
  transitOwnerDepartment?: 'COORDINACION_ORIGEN' | 'TRANSITO'
  tabs: Array<{ code: OperationsTabCodeV2; accessLevel: OperationsTabLevel }>
  destinationStages?: Array<{ stageId: string; countryCode: string; stageStatus: string }>
}
export interface OperationsCaseWorkspace {
  summaryStages?: { id: string; kind: string; department: string; location: string; teamName: string | null;
    status: string; startedAtUtc: string | null; completedAtUtc: string | null }[] | null
  summaryLegs?: Array<Pick<OperationsRouteOverviewLeg, 'id' | 'sequence' | 'fromLabel' | 'toLabel' | 'status' | 'transportCode' | 'consolidationReference' | 'estimatedDepartureAtUtc' | 'estimatedDepartureOffsetMinutes' | 'estimatedArrivalAtUtc' | 'estimatedArrivalOffsetMinutes' | 'actualDepartureAtUtc' | 'actualArrivalAtUtc'>>
  caseId: string
  caseVersion?: number
  currentStageId?: string | null
  assignmentTeams?: Record<string, { id: string; name: string }[]>
  relatedCases?: Array<{ id: string; idtra: string; status: string; modalityCode: string }>
  commercialData?: Record<string, unknown> | null
  cargoHasLines?: boolean
  cargoTotals?: { grossKg: number | null; volumeCbm: number | null; packages: number | null } | null
  quoteDocumentStorageIds?: string[]
  people?: Record<string, string>
  stages: Array<{
    id: string; departmentCode: string; status: string; teamId: string | null
    teamName: string | null; assignedUserId: string | null
    assignedAtUtc?: string | null; supervisorUserIds?: string[]
    startedAtUtc: string | null; completedAtUtc: string | null
  }>
  validators: Array<{
    caseStageId: string; userId: string; slot: number; status: string
    assignedAtUtc: string; reviewedAtUtc: string | null
  }>
  quotes: Array<{
    id: string; quoteId: string; quoteOptionId: string | null; quoteNumber: string | null
    status: string; isPrimary: boolean; snapshotVersion: number; linkedAtUtc: string
  }>
  milestones: Array<{
    id: string; caseStageId: string | null; milestoneCode: string
    title: string; status: string; plannedAtUtc: string | null; actualAtUtc: string | null
  }>
  tasks: Array<{
    id: string; caseStageId: string | null; title: string; details: string | null
    status: string; priority: number; assignedUserId: string | null
    dueAtUtc: string | null; completedAtUtc: string | null
  }>
}
export interface OperationsCaseCost {
  id: string; costCode: string; description: string; supplierName: string | null
  currencyCode: string; costAmount: number; saleAmount: number | null; capturedAtUtc: string
}
export interface OperationsSnapshotCost {
  id: string; description: string | null; costCode: string | null; supplierName: string | null
  currencyCode: string | null; currencyName: string | null; quantity: number | null
  unitCost: number | null; costAmount: number | null; saleAmount: number | null
  costDetailType?: string | null; commercialCategory?: string | null; chargeBasis?: string | null
  sourceCostId?: string | null; supplierId?: string | null
  taxAmount?: number | null; saleTotal?: number | null; utility?: number | null; margin?: number | null
}
export interface OperationsCostCheck {
  allocated?: boolean; canAssign?: boolean
  lineId: string; area: 'ORIGIN' | 'DESTINATION' | null; canValidate: boolean
  ambiguous?: boolean
  stageKind?: 'ORIGIN' | 'DESTINATION' | 'TRANSIT' | 'REGIONAL' | 'HUB' | null
  supplierName?: string | null
  stageId?: string | null; segmentId?: string | null; segment?: string | null
  country?: string | null; team?: string | null; service?: string | null
  status: 'PENDING' | 'MATCH' | 'CHANGED' | 'SENT_TO_PRICING' | 'IN_REVIEW' | 'UPDATED'
  actualAmount: number | null; difference: number | null
  confirmedAmount?: number | null; requestedAmount?: number | null; requestedCurrency?: string | null
  reason: string | null; checkedAtUtc: string | null; checkedBy?: string | null; actorName?: string | null
}
export interface OperationsAdditionalCost {
  lineId: string; description: string; supplierName: string; area: 'ORIGIN' | 'TRANSIT' | 'DESTINATION'
  chargeBasis: string; quantity: number; unitCost: number; amount: number; currencyCode: string
  reason: string; checkedAtUtc: string; canEdit: boolean
  sourceCostId?: string | null; costDetailType?: string | null
}
export interface OperationsAdditionalCostInput {
  description: string; supplierName: string; area: string; chargeBasis: string
  quantity: number; unitCost: number; currencyCode: string
  sourceCostId?: string | null; costDetailType?: string | null
}
export interface OperationsCostChecks {
  caseId: string; version: number; snapshotId?: string; commercialRevision?: number
  state: 'NO_SNAPSHOT' | 'ALLOCATION_REVIEW_REQUIRED' | 'AVAILABLE'; items: OperationsCostCheck[]
  additionalAreas?: ('ORIGIN' | 'TRANSIT' | 'DESTINATION')[]
  additionalCosts?: OperationsAdditionalCost[]
  canAddPickup?: boolean
  pickup?: { amount: number; currencyCode: string; reason: string | null } | null
}
/** Provisional cost-only projection; never use the legacy snapshot DTO here. */
export interface OperationsOriginCostV2 {
  id: string; description: string | null; supplierName: string | null
  currencyCode: string; chargeBasis: string; quantity: number; quotedAmount: number
  costDetailType: 'OriginCharge' | 'Freight' | 'AgentCharge' | 'InlandTransport'
  status: 'PENDING'
}
export type OperationsOriginCostsV2 =
  | { caseId: string; state: 'NO_SNAPSHOT' | 'ALLOCATION_REVIEW_REQUIRED'; items: OperationsOriginCostV2[] }
  | { caseId: string; state: 'OWNERSHIP_REVIEW_REQUIRED' | 'READ_ONLY'; quoteId: string; acceptedOptionId: string;
      commercialRevision: number; items: OperationsOriginCostV2[] }

export interface OperationsCommercialConditions {
  includes: string | null; excludes: string | null; subjectTo: string | null
}
export interface OperationsInternalNote {
  id: string; body: string; createdBy: string; createdByName?: string | null
  createdAtUtc: string; updatedAtUtc: string; version: number
}
export interface OperationsDocumentVersionV2 {
  id: string; versionNumber: number; sequenceNumber?: number | null; sequenceActive?: boolean | null; storageFileId: string; storageArtifactVersionId?: string | null; cargoSnapshotId?: string | null; fileName: string; mimeType: string
  removedAtUtc?: string | null; sizeInBytes?: number | null; uploadedBy: string | null; uploadedByName?: string | null; storageOwnerStageId?: string; departmentCode?: string; canRemove?: boolean; uploadedAtUtc: string; reviewStatus: string; comment?: string | null
}
interface RegisteredOperationsDocument { documentId: string; versionId: string; versionNumber?: number; caseVersion?: number; duplicate: boolean }
export interface OperationsDocumentAudit { versionId?: string | null; actorId?: string | null; actorName?: string | null; action: string; occurredAtUtc: string; reason?: string | null; decision?: string | null; comment?: string | null }
export interface OperationsDocumentV2 {
  id: string; documentTypeCode: string; ownerStageId: string; departmentCode: string; planStageId?: string | null; effectiveOwnerStageId?: string
  status: string; version: number; createdAtUtc: string; currentVersionId?: string | null; nextVersionNumber?: number; documentNumber?: string | null; masterDocumentId?: string | null; sourceCaseId?: string; linkedCaseIds?: string[]; history?: OperationsDocumentAudit[]; canRemove?: boolean; canReplace?: boolean; canReview?: boolean; canComment?: boolean; versions: OperationsDocumentVersionV2[]
}
export interface OperationsDocumentCatalogEntry {
  code: string; label: string; category: string; versioned: boolean; generatedBySystem: boolean; classification: 'MASTER' | 'CHILD' | 'GENERAL'; legacy?: boolean
}
export type OperationsDocumentDecision = 'APPROVED' | 'REJECTED' | 'CHANGES_REQUIRED' | 'ANNULLED' | 'REMOVED'
export interface OperationsDocumentsV2 {
  caseId: string; enabled: boolean; items: OperationsDocumentV2[]
  uploadOwners?: Array<{ stageId: string; departmentCode: string; planStageId?: string | null }>
  nextVersions?: Array<{ documentTypeCode: string; departmentCode: string; planStageId: string | null; scopeStageId?: string; nextVersionNumber: number }>
  documentTypes?: string[]
  documentDepartments?: string[]
  documentCatalog?: OperationsDocumentCatalogEntry[]
  registeredStorageIds?: string[]
  invoiceReferences?: string[]
  removableOpeningStorageIds?: string[]
  caseVersion?: number
}
export interface OperationsTransitionCheck {
  code: string; requirement: 'REQUIRED' | 'BLOCKING' | 'PENDING_ALLOWED' | 'NOT_APPLICABLE'
  state: 'CONFIRMED' | 'PENDING' | 'UNVERIFIED' | 'NOT_APPLICABLE'
  source: string; reason: string; blocks: boolean
}
export interface OperationsOriginTransitionChecklist {
  caseId: string; caseVersion: number; stageVersion: number
  executionEnabled: boolean; canExecute: boolean; commercialReady?: boolean; commercialBlockingEnabled?: boolean; transferBlocker?: string | null
  evaluation: {
    state: 'READY' | 'BLOCKED' | 'NO_APPROVED_RULE' | 'RULE_CONFLICT' | 'INVALID_CONFIGURATION' | 'CONFIG_UNAVAILABLE' | 'LEG_UNRESOLVED'
    ruleId: string | null; ruleVersion: number | null; ruleFingerprint: string | null
    mode: 'MANUAL' | 'AUTOMATIC' | null; canTransfer: boolean; checks: OperationsTransitionCheck[]
  }
}
export interface OperationsOriginTransferRequest {
  requestId: string; expectedCaseVersion: number; expectedStageVersion: number
  ruleId: string; ruleVersion: number; ruleFingerprint: string
}
/** Candidate carrier state; no provider is connected by this release slice. */
export interface OperationsCarrierSyncStatus {
  caseId: string
  caseVersion: number
  state: 'NOT_CONFIGURED' | 'REVIEW_REQUIRED' | 'CAPABILITY_NOT_AVAILABLE'
  enabled: false
  lastSuccessfulSyncAt: null
  manualWorkflowUnchanged: true
}
export interface TransitObservation {
  requestId: string; status: string; location: string; occurredAt: string; nextUpdateAt: string | null;
  kind: string; detail: string; reference: string | null
}
export interface OperationsTransitTracking {
  caseId: string; caseVersion: number; stageId: string; ownerDepartment?: string; transport: string; canEdit: boolean; hasLegs: boolean;
  departureAt: string | null; arrivalAt: string | null; legacyEta: string | null;
  canConfirmArrival: boolean; canHandoff: boolean; panamaHandoffPending?: boolean; stageStatus?: string; handoffTarget?: string | null; handoffCompleted?: boolean; receiverStatus?: string | null; observations: TransitObservation[]
  canReviewOrigin?: boolean; originReview?: { isCurrent: boolean; reviewedAt: string | null; reviewerId: string | null; reason: string | null }
}
export interface TransitTrackingInput {
  requestId: string; expectedCaseVersion: number; status: string; location: string; occurredAt: string;
  nextUpdateAt: string | null; kind: string; detail: string; reference: string | null; legacyEta: string | null
}
export interface SharedConsolidationTransport {
  scheduleId: string; scheduleVersion: number; transportVersion: number
  modality: 'LCL' | 'LTL'; etd: string | null; eta: string | null
  vessel: string | null; voyage: string | null; booking: string | null
  equipmentResolved: boolean; equipment: { id: string; number: string; seal: string | null }[]
}
export interface OperationsItineraryAirline {
  airlineId?: string | null
  airline?: string | null
}
export interface OperationsItineraryLeg {
  flight?: string | null
  airConnectionAirportName?: string | null
  airline?: OperationsItineraryAirline | null
  canEditAirline?: boolean
  sharedTransport?: SharedConsolidationTransport | null
  id: string; sequence: number; transportCode: 'MARITIME' | 'ROAD' | 'AIR'
  fromLocationId: string; toLocationId: string; fromLabel: string; toLabel: string
  fromCountryCode: string; toCountryCode: string; status: string; version: number
  plannedDepartureAtUtc: string | null; plannedArrivalAtUtc: string | null
  estimatedDepartureAtUtc: string | null; estimatedArrivalAtUtc: string | null
  actualDepartureAtUtc: string | null; actualArrivalAtUtc: string | null
  estimatedDepartureOffsetMinutes: number | null; estimatedArrivalOffsetMinutes: number | null
  estimatedDepartureSource: string | null; estimatedArrivalSource: string | null
  canEditEstimates: boolean
  consolidationScheduleId?: string | null; consolidationReference?: string | null; canLinkConsolidation?: boolean
  canConfirmActuals?: boolean
  actualConfirmationBlockCode?: string | null
  transitStageId?: string; ownerStageId?: string; ownerDepartment?: string; checklistHandoffRequired?: boolean
  actualTransit?: { state: 'PENDING' | 'INVALID' | 'CALCULATED'; days: number | null; precision: 'DATE' | 'INSTANT' | null }
  arrivalDeviationDays?: number | null
  estimatedTransit: { state: 'PENDING' | 'INVALID' | 'CALCULATED'; days: number | null; precision: 'DATE' | 'INSTANT' | null }
}
export interface OperationsDestinationSection {
  flight?: string | null
  airConnectionAirportName?: string | null
  airline?: OperationsItineraryAirline | null
  canEditAirline?: boolean
  sharedTransport?: SharedConsolidationTransport | null
  legId: string; sequence: number; countryCode: string; locationId: string; locationLabel: string
  kind: 'FINAL' | 'ENTRY_TRANSFER'; stageId: string; stageStatus: string; configurationState: 'PENDING_APPROVAL' | 'APPROVED_METADATA' | 'CONFIGURATION_CONFLICT' | 'CONFIG_UNAVAILABLE'
  profileId: string | null; profileVersion: number | null; fields: string[]; completedFields?: Record<string,string>; draftFields?: Record<string,string>
  legStatus?: string; legVersion?: number; estimatedDepartureAtUtc?: string | null; estimatedDepartureOffsetMinutes?: number | null; estimatedArrivalOffsetMinutes?: number | null; estimatedArrivalAtUtc?: string | null; actualArrivalAtUtc?: string | null; transportCode?: 'MARITIME' | 'ROAD' | 'AIR'; destinationCompleted?: boolean; canComplete?: boolean
}
export interface DestinationOption { value: string; label: string }
export interface DestinationCommonUnit {
  number: string; start: string | null; counting: 'CALENDAR_INCLUSIVE' | 'CALENDAR_EXCLUSIVE' | null
  authorizedDays: number | null; conditionDocumentId: string | null; plannedReturn: string | null; actualReturn: string | null
  returnLocationId: string | null; proofId: string | null
}
export interface DestinationDayStatus { days: number | null; expiry: string | null; remaining: number | null; alert: string }
export interface DestinationCommonField { code: string; label: string; kind: string; phase: number }
export interface RegionalTaxPayment {reference:string;amount:number;currency:string;requestedAt:string;paidAt:string;paymentReference:string;documentId:string;confirmedBy:string;confirmedAtUtc:string}
export interface RegionalTaxRow {caseId:string;idtra:string;caseVersion:number;stageId:string;stageVersion:number;scopeKey:string;country:string;reference:string;amount:number;currency:string;requestedAt:string;tax:RegionalTaxPayment|null;canConfirm:boolean;documents:(DestinationOption&{fileId:string|null})[]}
export interface DestinationCommonSection {
  scope: { key: string; stageId: string; legId: string | null; country: string; kind: 'FINAL' | 'ENTRY_TRANSFER' | 'LOCAL_EXPORT'; transport: string;
    terminalId: string | null; terminalLabel: string | null; eta: string | null; arrival: string | null;
    noticeUnambiguous: boolean; warehouse: boolean; deconsolidation: boolean; discharge: boolean; customs: boolean; delivery: boolean;
    equipment: boolean; explicitEquipmentAssociation: boolean; equipmentNumbers: string[]; quotedDays: number | null;
    addresses: string[]; contactIds: string[]; expectedPackages?: number | null; panamaRequired?: string[] | null; localServices?: DestinationOption[] | null; regionalFromCountry?: string | null; regionalPickup?: boolean; regionalPickupAddresses?: string[] | null; regionalMultimodal?: boolean; regionalTax?: boolean; regionalCrPartial?: boolean }
  stageVersion: number; stageStatus: string; operationalStatusCode?: string | null; operationalStatusLabel?: string | null; canEdit: boolean; fields: DestinationCommonField[]
  progress: { fields: Record<string,string>; units: DestinationCommonUnit[]; savedAt: string; validated: boolean; labels?: Record<string,string>; tax?: RegionalTaxPayment|null }
  checks: { code: string; title: string; complete: boolean }[]
  documents: Record<string,DestinationOption[]>; freeDays: { number: string; details: DestinationDayStatus }[]
  documentaryRelease: { confirmed: boolean; date: string | null; evidence: {id:string; label:string}[] }
  today: string
}
export interface DestinationCommonWorkspace {caseId:string; caseVersion:number; sections:DestinationCommonSection[]; costs:DestinationOption[]}
export interface DestinationCommonOptions {caseId:string; stageId:string; scopeKey:string; options:Record<string,DestinationOption[]>; unavailable:string[]}
export interface OperationsRouteOverviewLeg {
  flight?: string | null
  airConnectionAirportName?: string | null
  sharedTransport?: SharedConsolidationTransport | null
  id: string; sequence: number; transportCode: string; fromLabel: string; toLabel: string
  fromCountryCode: string; toCountryCode: string; status: string
  estimatedDepartureAtUtc?: string | null; estimatedArrivalAtUtc?: string | null
  estimatedDepartureOffsetMinutes?: number | null; estimatedArrivalOffsetMinutes?: number | null
  actualDepartureAtUtc?: string | null; actualArrivalAtUtc?: string | null
  consolidationReference?: string | null; mblReference?: string | null
  fromLocationId?: string | null; toLocationId?: string | null; destinationServiceLineId?: string | null
}
export interface OperationsItinerary {
  caseId: string; caseVersion: number; enabled: boolean
  workflowEnabled?: boolean; canPrepare?: boolean; canCompleteDocumentation?: boolean; documentationStageVersion?: number | null; panamaHandoff?: boolean
  transit: OperationsItineraryLeg[]; destinations: OperationsDestinationSection[]
  routeOverview?: OperationsRouteOverviewLeg[]
  sharedPlanningLegs?: OperationsItineraryLeg[]
  planningServices?: { id: string; serviceName: string; serviceCode: string }[] | null
  expectedHubRoute?: string[] | null; regionalHub?: boolean; canRevisePlan?: boolean
}
export interface OperationsLegEstimatePatch {
  expectedCaseVersion: number; expectedLegVersion: number; etd?: string; eta?: string
}
export interface OperationsOriginProfile {
  caseId: string
  version: number
  profile: {
    code: 'FCL' | 'LCL' | 'FTL' | 'LTL' | 'AIR' | 'UNRESOLVED'
    isUnitedStates: boolean
    isProvisional: boolean
    fields: Array<{ code: string; group: string; kind: string; externalCandidate: boolean }>
  }
  estimatedTransit: { state: 'PENDING' | 'INVALID' | 'CALCULATED'; days: number | null; precision: 'DATE' | 'INSTANT' | null }
}
export interface OperationsOriginProgress {
  caseId: string
  canConfirmDeparture?: boolean
  commercialBlockingEnabled?: boolean
  stage: { id: string; status: string; version: number }
  progress: {
    statusCode: string; actualDepartureAtUtc: string | null
    departureSource: string | null; version: number
  } | null
}
export interface OperationsServiceReviewDashboard {
  services: Array<{
    id: string; serviceCode: string; serviceName: string; source: 'QUOTED' | 'OPERATIONS_ADDED' | 'QUOTE_PROPOSAL'
    requiresPricingReview: boolean; reviewStatus: string; pricingServiceId?: string | null
  }>
  alerts: Array<{
    id: string; serviceLineId: string; code: string; severity: 'YELLOW' | 'RED' | 'GREEN'
    status: string; createdAtUtc: string; resolvedAtUtc: string | null
  }>
  reviews: Array<{
    id: string; serviceLineId: string; quoteId: string | null; acceptedOptionId: string | null
    reason: string; status: string; requestedAtUtc: string; resolvedAtUtc: string | null
  }>
}

export type OperationsContact = {
  id: string; accountId: string; name: string; firstName?: string | null; lastName?: string | null
  jobTitle?: string | null; email?: string | null; phone?: string | null
  isPrimary: boolean; isOperationsContact: boolean
  divisionIds?: string[]; divisions?: Array<{ id: string; name: string }>
}
export type OperationsContactDirectory = { divisions: Array<{ id: string; name: string }>; contacts: OperationsContact[] }
export type OperationsQuoteComparisonRow = {
  field: string; label: string; quoted: string | null; current: string | null
  equipmentWeightDraft?: unknown
  costValue?: { currencyCode: string; quoted: number; actual: number; quotedCurrencyCode?: string | null }
  change?: { actorId: string; actorName?: string | null; team?: string | null; stage?: string | null;
    atUtc: string; previous?: string | null; reason?: string | null }
  status: 'MATCH' | 'CHANGED' | 'UNCONFIRMED' | 'AUTHORIZED' | 'INFORMATIONAL'
}
export type OperationsQuoteDiscrepancyReview = {
  id: string; fingerprint: string; status: string; reason: string
  requestedAtUtc: string; resolvedAtUtc: string | null; decisionReason: string | null
  commercialRevision: number; differencesJson: string; reconciledRevision?: number | null
}
export interface OperationsQuoteComparison {
  hasSnapshot: boolean; fingerprint: string; rows: OperationsQuoteComparisonRow[]
  costOnlyFingerprint?: string
  version: number; severity: 'UNKNOWN' | 'GREEN' | 'YELLOW' | 'RED'
  requiresFullRequotation?: boolean
  pricingPending?: boolean
  pendingServiceReview?: boolean
  costPermissionRequired?: boolean
  canRetryDelivery?: boolean
  draft?: { idtra: string; quoteId: string; acceptedOptionId: string; commercialRevision: number; rows: OperationsQuoteComparisonRow[] } | null
  pendingServices?: number
  commercialReady?: boolean
  currentReview: OperationsQuoteDiscrepancyReview | null
  openReview?: { id: string; status: string; requestedAtUtc: string; commercialRevision: number; decisionReason?: string | null; matchesCurrentComparison: boolean; costOnly?: boolean; amendmentVersion?: number
    rows?: OperationsQuoteComparisonRow[]
    correction?: { fields: string[]; reason: string; decidedBy?: string | null; decidedAtUtc?: string | null } | null } | null
  history: OperationsQuoteDiscrepancyReview[]; canRequest: boolean
  costReferenceRevision?: number | null
  lastReconciledReview?: OperationsQuoteDiscrepancyReview | null
}
export interface OperationsManualDraftSnapshot {
  id: string
  version: number
  createdAtUtc: string
  updatedAtUtc: string
  draft: Record<string, unknown>
}

export interface OperationsOpeningEdit {
  cargo?: CargoEdit
  openingData?: Record<string, unknown>
  openingDataPartial?: boolean
  expectedVersion: number
  modalityCode: string
  priority: number
  complexityPoints: number
  originCountryCode: string | null
  destinationCountryCode: string | null
}

export interface CrmAccountOption { id: string; displayName: string; legalName?: string; taxId?: string | null }
export interface OperationsCaseFilters { urgency?: string; cargoReadyFrom?: string; cargoReadyTo?: string; stageStatuses?: string[]; operatorIds?: string[]; withoutOperator?: boolean; quotePresence?: string; includeFilterOptions?: boolean; includeOperationalReferences?: boolean; q?: string; status?: string; apertureType?: string; accountId?: string; accountIds?: string[]; unassigned?: boolean; teamId?: string; createdFrom?: string; createdTo?: string; createdSort?: "asc" | "desc"; updatedFrom?: string; updatedTo?: string; updatedSort?: "asc" | "desc"; etdFrom?: string; etdTo?: string; etdSort?: "asc" | "desc"; etaFrom?: string; etaTo?: string; etaSort?: "asc" | "desc" }
function caseQuery(page: number, pageSize: number, filters: OperationsCaseFilters = {}) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (filters.urgency) params.set('urgency', filters.urgency)
  if (filters.cargoReadyFrom) params.set('cargoReadyFrom', filters.cargoReadyFrom)
  if (filters.cargoReadyTo) params.set('cargoReadyTo', filters.cargoReadyTo)
  if (filters.q?.trim()) params.set('q', filters.q.trim())
  if (filters.status) params.set('status', filters.status)
  if (filters.stageStatuses?.length) params.set('stageStatuses', filters.stageStatuses.join(','))
  if (filters.operatorIds?.length) params.set('operatorIds', filters.operatorIds.join(','))
  if (filters.withoutOperator) params.set('withoutOperator', 'true')
  if (filters.quotePresence) params.set('quotePresence', filters.quotePresence)
  if (filters.includeFilterOptions) params.set('includeFilterOptions', 'true')
  if (filters.includeOperationalReferences) params.set('includeOperationalReferences', 'true')
  if (filters.apertureType) params.set('apertureType', filters.apertureType)
  if (filters.accountId) params.set('accountId', filters.accountId)
  if (filters.accountIds?.length) params.set('accountIds', filters.accountIds.join(','))
  if (filters.unassigned) params.set('unassigned', 'true')
  if (filters.teamId) params.set('teamId', filters.teamId)
  if (filters.createdFrom) params.set('createdFrom', filters.createdFrom)
  if (filters.createdTo) params.set('createdTo', filters.createdTo)
  if (filters.createdSort) params.set('createdSort', filters.createdSort)
  if (filters.updatedFrom) params.set('updatedFrom', filters.updatedFrom)
  if (filters.updatedTo) params.set('updatedTo', filters.updatedTo)
  if (filters.updatedSort) params.set('updatedSort', filters.updatedSort)
  if (filters.etdFrom) params.set('etdFrom', filters.etdFrom)
  if (filters.etdTo) params.set('etdTo', filters.etdTo)
  if (filters.etdSort) params.set('etdSort', filters.etdSort)
  if (filters.etaFrom) params.set('etaFrom', filters.etaFrom)
  if (filters.etaTo) params.set('etaTo', filters.etaTo)
  if (filters.etaSort) params.set('etaSort', filters.etaSort)
  return params.toString()
}
export interface Paged<T> { page: number; pageSize: number; total: number; items: T[] }

export type OpeningFieldStatus = 'CONFIRMADO' | 'PENDIENTE_PERMITIDO' | 'PENDIENTE_BLOQUEANTE' | 'NO_APLICA'
export interface OpeningFieldValidation {
  fieldCode: string
  completionStatus: OpeningFieldStatus
  reason?: string | null
}
export interface ApertureChecklistItem {
  code: string
  title: string
  completionStatus: OpeningFieldStatus
  pendingFields: string[]
  step: number
  completionMode?: 'DATA' | 'AUTO' | 'VALIDATE'
  nextAction?: string | null
  deferredFields?: string[] | null
}
export interface OpeningCompleteness {
  routing?: {
    teamId: string | null
    teamName: string | null
    reviewReasons?: string[]
    notApplicable?: string[]
    services?: string[]
    stages?: Array<{ kind: string; teamName: string | null; country: string; checklist: Array<{ code: string; title: string }> }>
  }
  checklist?: ApertureChecklistItem[]
  fields: OpeningFieldValidation[]
  missingFields: string[]
  canPassFieldValidation: boolean
  version?: number
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
const granularOperationsRoutes: ReadonlyArray<readonly [Method, RegExp, string]> = [
  ['GET', /^\/api\/operations\/cases\/[^\/]+\/transit\/tracking\/?$/, OPERATIONS_SCOPES.granular.transitViewTracking],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/transit\/tracking\/?$/, OPERATIONS_SCOPES.granular.transitCreateObservation],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/transit\/origin-review\/?$/, OPERATIONS_SCOPES.granular.transitReviewOrigin],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/transit\/arrival\/?$/, OPERATIONS_SCOPES.granular.transitConfirmArrival],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/transit\/handoff\/?$/, OPERATIONS_SCOPES.granular.transitHandoff],
  ['GET', /^\/api\/operations\/cases\/[^\/]+\/itinerary\/?$/, OPERATIONS_SCOPES.granular.itineraryView],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/itinerary\/draft\/?$/, OPERATIONS_SCOPES.granular.itinerarySaveDraft],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/itinerary\/[^\/]+\/estimates\/?$/, OPERATIONS_SCOPES.granular.itineraryEditEstimates],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/origin\/transfers\/?$/, OPERATIONS_SCOPES.granular.originTransfer],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/workflow\/prepare\/?$/, OPERATIONS_SCOPES.granular.workflowPrepare],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/itinerary\/[^\/]+\/actuals\/?$/, OPERATIONS_SCOPES.granular.itineraryConfirmActuals],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/itinerary\/[^\/]+\/destination\/draft\/?$/, OPERATIONS_SCOPES.granular.itinerarySaveDestinationDraft],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/itinerary\/[^\/]+\/destination\/complete\/?$/, OPERATIONS_SCOPES.granular.itineraryCompleteDestination],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/workflow\/documentation\/complete\/?$/, OPERATIONS_SCOPES.granular.workflowCompleteDocumentation],
  ['GET', /^\/api\/operations\/apertures\/create-context\/?$/, OPERATIONS_SCOPES.granular.aperturesViewCreateContext],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/operations-contacts\/?$/, OPERATIONS_SCOPES.granular.casesViewContacts],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/?$/, OPERATIONS_SCOPES.granular.casesViewDetail],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/extraction-jobs\/?$/, OPERATIONS_SCOPES.granular.casesViewExtractionJobs],
  ['GET', /^\/api\/operations\/dashboard\/?$/, OPERATIONS_SCOPES.granular.dashboardView],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/tabs\/?$/, OPERATIONS_SCOPES.granular.casesViewTabs],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/tabs\/v2\/?$/, OPERATIONS_SCOPES.granular.casesViewTabsV2],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/workspace\/?$/, OPERATIONS_SCOPES.granular.casesViewWorkspace],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/commercial\/costs\/?$/, OPERATIONS_SCOPES.granular.costsView],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/commercial\/costs\/v2\/?$/, OPERATIONS_SCOPES.granular.costsViewOrigin],
  ['POST', /^\/api\/operations\/cases\/[^/]+\/origin\/actual-weight\/?$/, OPERATIONS_SCOPES.granular.originConfirmWeight],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/origin\/profile\/?$/, OPERATIONS_SCOPES.granular.originViewProfile],
  ['POST', /^\/api\/operations\/cases\/[^/]+\/origin\/planning\/?$/, OPERATIONS_SCOPES.granular.originEditPlanning],
  ['PUT', /^\/api\/operations\/cases\/[^/]+\/associated-teams\/?$/, OPERATIONS_SCOPES.assignments.manage],
  ['POST', /^\/api\/operations\/cases\/[^/]+\/origin\/progress\/?$/, OPERATIONS_SCOPES.granular.originEditProgress],
  ['GET', /^\/api\/operations\/apertures\/drafts\/current\/?$/, OPERATIONS_SCOPES.granular.apertureDraftsView],
  ['PUT', /^\/api\/operations\/apertures\/drafts\/current\/?$/, OPERATIONS_SCOPES.granular.apertureDraftsSave],
  ['DELETE', /^\/api\/operations\/apertures\/drafts\/current\/?$/, OPERATIONS_SCOPES.granular.apertureDraftsDelete],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/origin\/transition-checklist\/?$/, OPERATIONS_SCOPES.granular.originViewTransitionChecklist],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/aperture\/completeness\/?$/, OPERATIONS_SCOPES.granular.aperturesViewCompleteness],
  ['GET', /^\/api\/operations\/cases\/[^/]+\/aperture\/draft\/?$/, OPERATIONS_SCOPES.granular.aperturesViewDraft],
  ['GET', /^\/api\/operations\/cases\/[^\/]+\/collaboration\/?$/, OPERATIONS_SCOPES.granular.collaborationView],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/collaboration\/notes\/?$/, OPERATIONS_SCOPES.granular.collaborationCreateNote],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/collaboration\/notes\/[^\/]+\/attachments\/?$/, OPERATIONS_SCOPES.granular.collaborationCreateAttachment],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/collaboration\/instructions\/?$/, OPERATIONS_SCOPES.granular.collaborationCreateInstruction],
  ['PUT', /^\/api\/operations\/cases\/[^/]+\/collaboration\/instructions\/[^/]+\/?$/, OPERATIONS_SCOPES.granular.collaborationCreateInstruction],
  ['DELETE', /^\/api\/operations\/cases\/[^/]+\/collaboration\/instructions\/[^/]+\/[^/]+\/?$/, OPERATIONS_SCOPES.granular.collaborationCreateInstruction],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/collaboration\/instructions\/[^\/]+\/followups\/?$/, OPERATIONS_SCOPES.granular.collaborationCreateFollowup],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/collaboration\/tasks\/?$/, OPERATIONS_SCOPES.granular.collaborationCreateTask],
  ['PUT', /^\/api\/operations\/cases\/[^\/]+\/collaboration\/tasks\/[^\/]+\/?$/, OPERATIONS_SCOPES.granular.collaborationEditTask],
  ['DELETE', /^\/api\/operations\/cases\/[^\/]+\/collaboration\/tasks\/[^\/]+\/[^\/]+\/?$/, OPERATIONS_SCOPES.granular.collaborationDeleteTask],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/collaboration\/tasks\/[^\/]+\/completion\/?$/, OPERATIONS_SCOPES.granular.collaborationCompleteTask],
  ['GET', /^\/api\/operations\/cases\/[^\/]+\/documents\/v2\/?$/, OPERATIONS_SCOPES.granular.documentsView],
  ['GET', /^\/api\/operations\/cases\/[^\/]+\/documents\/v2\/cargo-snapshots\/?$/, OPERATIONS_SCOPES.granular.documentsView],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/documents\/v2\/cargo-snapshots\/?$/, OPERATIONS_SCOPES.granular.documentsCreate],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/documents\/v2\/?$/, OPERATIONS_SCOPES.granular.documentsCreate],
  ['PUT', /^\/api\/operations\/cases\/[^/]+\/house-bill-draft\/?$/, OPERATIONS_SCOPES.granular.documentsCreate],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/documents\/v2\/[^\/]+\/comments\/?$/, OPERATIONS_SCOPES.granular.documentsView],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/documents\/v2\/[^\/]+\/review\/?$/, OPERATIONS_SCOPES.granular.documentsReview],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/documents\/v2\/[^\/]+\/versions\/[^\/]+\/remove\/?$/, 'operations.document.delete'],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/documents\/v2\/[^\/]+\/links\/?$/, OPERATIONS_SCOPES.granular.documentsCreate],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/documents\/v2\/[^\/]+\/links\/remove\/?$/, 'operations.document.delete'],
  ['GET', /^\/api\/operations\/cases\/[^\/]+\/road-document-reference\/?$/, OPERATIONS_SCOPES.granular.roadDocumentsViewReference],
  ['GET', /^\/api\/operations\/cases\/[^\/]+\/road-document-draft\/?$/, OPERATIONS_SCOPES.granular.roadDocumentsViewDraft],
  ['GET', /^\/api\/operations\/cases\/[^\/]+\/road-document-preview\/[^\/]+\/?$/, OPERATIONS_SCOPES.granular.roadDocumentsViewPreview],
  ['PUT', /^\/api\/operations\/cases\/[^\/]+\/road-document-draft\/?$/, OPERATIONS_SCOPES.granular.roadDocumentsEditDraft],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/road-document-ocr\/?$/, OPERATIONS_SCOPES.granular.roadDocumentsAnalyze],
  ['GET', /^\/api\/operations\/consolidation-itineraries\/[^\/]+\/road-manifest-preparation\/?$/, OPERATIONS_SCOPES.granular.roadDocumentsViewManifest],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/documents\/?$/, OPERATIONS_SCOPES.granular.documentsCreateLegacy],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/document-versions\/[^\/]+\/extractions\/?$/, OPERATIONS_SCOPES.granular.documentsCreateExtraction],
  ['GET', /^\/api\/operations\/cases\/[^\/]+\/customer-notifications\/?$/, OPERATIONS_SCOPES.granular.customerNotificationsView],
  ['POST', /^\/api\/operations\/cases\/[^\/]+\/customer-notifications\/?$/, OPERATIONS_SCOPES.granular.customerNotificationsSend],
]

export function assertOperationsScope(scope: string, path: string) {
  if (!useAuthStore().hasScope(scope) && !useAuthStore().hasRole('SuperAdmin')) throw new ApiError('No tiene permiso para esta acción de Operaciones.', path, 'GET', 403, 'OPERATIONS_SCOPE_REQUIRED')
}
const pendingCaseWrites = new Map<string, Promise<void>>()
function request<T>(path: string, method: Method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const mappedScope = granularOperationsRoutes.find(([verb, pattern]) => verb === method && pattern.test(path.split('?')[0] ?? ''))?.[2]
  const scope = mappedScope === OPERATIONS_SCOPES.granular.documentsReview && typeof body === 'object' && body !== null && 'decision' in body && body.decision === 'REMOVED'
    ? 'operations.document.delete' : mappedScope
  if (scope) {
    const auth = useAuthStore()
    const isGeneralEdit = scope === OPERATIONS_SCOPES.granular.originEditPlanning
      && typeof body === 'object' && body !== null && 'generalEdit' in body && body.generalEdit === true
    // Global read is a case-navigation permission, not a grant of departmental or write scopes.
    // Operations still enforces the signed user and company/resource ACL for every request.
    const globalCaseNavigation = method === 'GET' &&
      ([OPERATIONS_SCOPES.granular.casesViewDetail, OPERATIONS_SCOPES.granular.casesViewTabs,
        OPERATIONS_SCOPES.granular.casesViewTabsV2, OPERATIONS_SCOPES.granular.casesViewWorkspace] as readonly string[]).includes(scope) &&
      auth.hasScope(OPERATIONS_SCOPES.cases.read) && auth.hasScope(OPERATIONS_SCOPES.cases.readAll)
    const authorized = isGeneralEdit
      ? auth.hasScope(OPERATIONS_SCOPES.cases.editGeneral) || auth.hasScope(OPERATIONS_SCOPES.cases.update)
      : globalCaseNavigation || auth.hasScope(scope) || (scope === OPERATIONS_SCOPES.granular.collaborationCreateInstruction && auth.hasScope(OPERATIONS_SCOPES.cases.editAll) && ['Jefe Operaciones', 'Jefe de Operaciones', 'Supervisor Operaciones', 'Supervisor Operativo'].some(role => auth.hasRole(role)))
    if (!authorized && !auth.hasRole('SuperAdmin'))
      return Promise.reject(new ApiError('No tenés permiso para realizar esta acción operativa.', path, method, 403, 'OPERATIONS_SCOPE_REQUIRED'))
  }
  const send = () => fetchClient<T>(path, { method, signal, ...(body === undefined ? {} : { body }) })
  const casePath = method === 'GET' ? undefined : /^\/api\/operations\/cases\/([^/?]+)/.exec(path)?.[1]
  if (!casePath) return send()

  const auth = useAuthStore()
  const actor = auth.userId, session = auth.sessionId
  const key = JSON.stringify([actor, session, casePath])
  const previous = pendingCaseWrites.get(key)
  const result = previous ? previous.then(() => {
    if (auth.userId !== actor || auth.sessionId !== session)
      throw new ApiError('La sesión cambió antes de enviar la operación.', path, method, 401)
    return send()
  }) : send()
  const settled = result.then(() => {}, () => {})
  pendingCaseWrites.set(key, settled)
  void settled.then(() => { if (pendingCaseWrites.get(key) === settled) pendingCaseWrites.delete(key) })
  return result
}
export interface CollaborationTeam { id: string; name: string; departmentCode: string; canNote: boolean; canCreateNote?: boolean; canManage: boolean; canFollow: boolean; stageIds: string[] }
export interface CollaborationAttachment { id: string; storageFileId: string; fileName: string; uploadedBy: string; uploadedAtUtc: string }
export interface CollaborationNote { id: string; caseStageId?: string | null; ownerTeamId: string | null; ownerTeamName?: string | null; canAccessAttachments?: boolean; canAttach?: boolean; body: string; createdBy: string; createdAtUtc: string; attachments: CollaborationAttachment[] }
export interface CollaborationFollowup { id: string; body: string; status: string; createdBy: string; createdAtUtc: string }
export interface CollaborationInstruction extends CollaborationFollowup { groupId: string; teamId: string; teamName?: string; canManage?: boolean; updatedBy?: string | null; updatedAtUtc?: string | null; version: number; followups: CollaborationFollowup[] }
export interface CollaborationTask { canComplete?: boolean | null; assignedUserId?: string | null; dueAtUtc?: string | null; isBlocking?: boolean; id: string; caseStageId: string | null; ownerTeamId?: string | null; title: string; details: string | null; status: string; completedAtUtc: string | null; completedBy: string | null; completionSource: string | null; automaticTrigger: string | null; ruleCode: string | null; version: number }
export interface DepartmentChecklistPlan { departmentCode: string; state: string; rules: { code: string; title: string; trigger: string | null }[] }
export interface OperationsSummaryDepartment { departmentCode: string; state: string; total: number; completed: number; pending: number; planned: number; percent: number | null }
export interface OperationsSummaryChecklist { total: number; completed: number; pending: number; planned: number; percent: number | null; departments: OperationsSummaryDepartment[]; teams?: {teamId: string; total: number; completed: number; pending: number; planned: number; percent: number | null}[]; plannedActivities?: {departmentCode: string; code: string; title: string; count: number}[] }
export interface CustomerStatusSnapshot { body: string; version: number; canEdit: boolean; history: { id: string; actorUserId: string | null; occurredAtUtc: string; afterJson: string | null }[] }
export interface TrackingNumberSnapshot { value: string | null; version: number; canEdit: boolean }
export interface OperationsCollaboration { openingReviewStageId?: string | null; stageNoteAccess?: { stageId: string; teamId: string; departmentCode: string; teamName: string; canCreate: boolean }[]; trackingNumber?: TrackingNumberSnapshot | null; canManageInstructions?: boolean; canReadInternalLog?: boolean; customerStatus?: CustomerStatusSnapshot; taskMembers?: { teamId: string; userId: string }[]; stageChecklistGates?: { stageId: string; pendingCount: number; pendingCodes?: string[]; canAdvance: boolean }[]; teamChecklistPlans?: { teamId: string; stageId: string; code: string; title: string }[]; checklistTaskDepartments?: Record<string,string>; checklistSummary?: OperationsSummaryChecklist; checklistPlans?: DepartmentChecklistPlan[]; caseId: string; teams: CollaborationTeam[]; editableStages: string[]; openingStages?: string[]; notes: CollaborationNote[]; instructions: CollaborationInstruction[]; tasks: CollaborationTask[]; people: Record<string,string>; attachmentsEnabled: boolean; writable: boolean }
export interface CustomerNotificationSnapshot { id: string; notificationId: string; statusCode: string; statusLabel: string; createdAtUtc: string; createdBy: string; recipients: {id:string; address:string; displayName:string}[]; attachments: {fileName:string; size:number; sha256:string}[] }
export interface CustomerNotificationHistory { caseId:string; canSend:boolean; state:{code:string;label:string}|null; items:CustomerNotificationSnapshot[] }
const customerNotificationPath = (id:string) => '/api/operations/cases/' + id + '/customer-notifications'
const collaborationPath = (id: string) => `/api/operations/cases/${id}/collaboration`
export type OperationsClosureKind = 'OPERATIONAL' | 'FINANCIAL'
export interface OperationsClosure {
  caseId: string; caseVersion: number; enabled: boolean; closed: boolean; blockers: string[];
  operationalApproved: boolean; financialApproved: boolean;
  canApproveOperational: boolean; canApproveFinancial: boolean
}
export type RoadDocumentCargoLine = { packages: number; description: string; grossWeightKg: number }
export type RoadDocumentDraftPayload = {
  issuer: 'Own' | 'Panama'; externalOrManualCp: string | null; payment: 'Collect' | 'Prepaid' | null
  currency: string; internationalFreight: number | null; insurance: number | null; lines: RoadDocumentCargoLine[]
  reviewedFields?: Record<string, string> | null; ocrSourceVersionIds?: string[] | null
}
export type RoadOcrField = { key: string; value: string; evidence: string; line: number; page?: number | null }
export type RoadOcrRow = RoadDocumentCargoLine & { evidence: string; line: number }
export interface RoadOcrResult {
  caseId: string; caseVersion: number; documentId: string; versionId: string; documentType: string; fileName: string
  fields: RoadOcrField[]; rows: RoadOcrRow[]; warnings: string[]; requiresHumanReview: boolean
}
export interface RoadDocumentDraftSnapshot {
  caseId: string; caseVersion: number; draftVersion: number; canEdit: boolean; gcf: string; cpNumber: string
  draft: RoadDocumentDraftPayload
  operationalCargoLines?: { id: string; packages: number; description: string | null; grossWeightKg: number | null }[] | null
  inheritedFields?: Record<string, { value: string; source: string }>
  commercialSuggestion?: { currency: string; internationalFreight: number; insurance: number | null; commercialRevision: number } | null
  documents: { commercialInvoiceVerified: boolean; packingListVerified: boolean; loadingOrderVerified: boolean; complete: boolean }
  totalPackages: number; totalGrossWeightKg: number; totalFreightAndInsurance: number; inputBlockers: string[]; issuanceEnabled: boolean
}
export interface InventoryItem {id:string;accountId:string;warehouseId:string;country:string;reference:string;warehouseLabel:string;version:number}
export interface InventoryCount {id:string;countVersion:number;registered:number;physical:number;documentId:string;documentName:string;countedBy:string;countedAtUtc:string;reconciledAtUtc:string|null;reconciledBy:string|null;resolution:string|null}
export interface InventoryMovement {id:string;kind:'IN'|'OUT'|'ADJUSTMENT';delta:number;occurredAtUtc:string;documentId:string;documentName:string;reason:string;caseId:string|null;idtra:string|null}
export interface InventoryRow {item:InventoryItem;balance:number;count:InventoryCount|null;accuracy:number|null}
export interface InventoryDetail {item:InventoryItem;balance:number;movements:InventoryMovement[];counts:InventoryCount[];checklist:{code:string;title:string;complete:boolean}[];total:number;page:number;pageSize:number}
export const operationsApi = {
  routingPlan: (id: string) => request<RoutingPlan>(`/api/operations/cases/${id}/routing-plan`),
  previewRoutingPlan: (id: string, input: RoutingProposal) => request<RoutingPlan>(`/api/operations/cases/${id}/routing-plan/preview`, 'POST', input),
  prepareRoutingPlan: (id: string, input: RoutingProposal) => request<RoutingPreparationReceipt | RoutingPlan>(`/api/operations/cases/${id}/routing-plan/prepare`, 'POST', input),
  routingExecution: (id: string) => request<RoutingExecution>(`/api/operations/cases/${id}/routing-execution`),
  routingStageCommand: (id: string, stageId: string, input: RoutingCommand) => request<RoutingReceipt>(`/api/operations/cases/${id}/routing-execution/stages/${stageId}/command`, 'POST', input),
  cargoDetail: (id: string, stage?: string, stageId?: string) => {
    const query = new URLSearchParams()
    if (stage) query.set('stage', stage)
    if (stageId) query.set('stageId', stageId)
    return request<CargoSnapshot>(`/api/operations/cases/${encodeURIComponent(id)}/cargo-detail/${query.size ? '?' + query : ''}`)
  },
  saveCargoDetail: (id: string, body: CargoEdit) => request<CargoSnapshot>('/api/operations/cases/'+encodeURIComponent(id)+'/cargo-detail/','PUT',body),
  cargoCabys: (q: string, top = 20) => request<{ cabys: Array<{ codigo: string; descripcion: string }> }>('/api/operations/cargo/cabys?'+new URLSearchParams({q,top:String(top)})),
  regionalTaxes: (idtra:string,page=1) => request<Paged<RegionalTaxRow>>('/api/operations/regional-tax?'+new URLSearchParams({idtra,page:String(page)})),
  regionalTaxConfirm: (row:RegionalTaxRow,body:{paidAt:string;paymentReference:string;documentId:string}) => request<{caseId:string;caseVersion:number;stageVersion:number}>('/api/operations/regional-tax/'+row.caseId+'/'+row.stageId+'/'+encodeURIComponent(row.scopeKey),'POST',{...body,expectedCaseVersion:row.caseVersion,expectedStageVersion:row.stageVersion}),
  inventory: (country:string,page=1,pageSize=25) => request<Paged<InventoryRow>>('/api/operations/inventory?'+new URLSearchParams({country,page:String(page),pageSize:String(pageSize)})),
  inventoryOptions: (country:string) => request<DestinationOption[]>('/api/operations/inventory/options/'+encodeURIComponent(country)),
  inventoryCreate: (body:{accountId:string;warehouseId:string;country:string;reference:string}) => request<InventoryItem>('/api/operations/inventory','POST',body),
  inventoryDetail: (id:string,page=1,pageSize=25) => request<InventoryDetail>('/api/operations/inventory/'+id+'?'+new URLSearchParams({page:String(page),pageSize:String(pageSize)})),
  inventoryMove: (id:string,body:{requestId:string;expectedVersion:number;kind:string;quantity:number;caseId:string|null;documentId:string;occurredAt:string;reason:string}) => request<{version:number;duplicate:boolean}>('/api/operations/inventory/'+id+'/movements','POST',body),
  inventoryCount: (id:string,body:{requestId:string;expectedVersion:number;physical:number;documentId:string}) => request<{version:number;duplicate:boolean}>('/api/operations/inventory/'+id+'/counts','POST',body),
  inventoryReconcile: (id:string,countId:string,body:{expectedVersion:number;documentId:string;resolution:string}) => request<{version:number}>('/api/operations/inventory/'+id+'/counts/'+countId+'/reconcile','POST',body),
  downloadRoadPreview: (id: string, kind: 'carta-porte' | 'manifest-cargo', caseVersion: number, draftVersion: number, format: 'docx' | 'pdf' = 'docx') =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.roadDocumentsViewPreview, '/api/operations/cases/' + id + '/road-document-preview/' + kind), fetchProtectedBlob(`/api/operations/cases/${encodeURIComponent(id)}/road-document-preview/${kind}?caseVersion=${caseVersion}&draftVersion=${draftVersion}&format=${format}`)),
  analyzeRoadDocument: (id: string, input: { documentId: string; versionId: string; expectedCaseVersion: number }) => request<RoadOcrResult>(`/api/operations/cases/${id}/road-document-ocr`, 'POST', input),
  roadDocumentReference: (id: string) => request<{ caseId: string; caseVersion: number; draftVersion: number; gcf: string; cpNumber: string | null; state: 'NOT_PREPARED' | 'DRAFT_ONLY' }>(`/api/operations/cases/${id}/road-document-reference`),
  roadDocumentDraft: (id: string) => request<RoadDocumentDraftSnapshot>(`/api/operations/cases/${id}/road-document-draft`),
  saveRoadDocumentDraft: (id: string, body: { expectedCaseVersion: number; expectedDraftVersion: number; draft: RoadDocumentDraftPayload }) => request<RoadDocumentDraftSnapshot>(`/api/operations/cases/${id}/road-document-draft`, 'PUT', body),
  recordManagementValidation: (id:string, stageId:string, input:{pending:boolean;expectedCaseVersion:number;expectedStageVersion:number;reason:string}) =>
    request<{caseId:string;stageId:string;caseVersion:number;stageVersion:number;pending:boolean;duplicate:boolean}>(`/api/operations/cases/${encodeURIComponent(id)}/stages/${encodeURIComponent(stageId)}/management-validation`, 'POST', input),
  recordFinancialStatus: (id: string, input: {expectedCaseVersion:number;statusCode:string;evidence:string}) => request<{caseId:string;caseVersion:number;financialStatusCode:string;duplicate:boolean}>(`/api/operations/cases/${id}/financial-status`, 'POST', input),
  caseClosure: (id: string) => request<OperationsClosure>(`/api/operations/cases/${id}/closure`),
  approveClosure: (id: string, input: { requestId: string; expectedCaseVersion: number; kind: OperationsClosureKind; checks: string[]; evidence: string }) =>
    request<{ caseId: string; caseVersion: number; closed: boolean; duplicate: boolean }>(`/api/operations/cases/${id}/closure/approvals`, 'POST', input),
  customerNotifications: (id:string) => request<CustomerNotificationHistory>(customerNotificationPath(id)),
  sendCustomerNotification: (id:string, body:{requestId:string;expectedVersion:number;statusCode:string;contactIds:string[];attachments:{fileName:string;contentBase64:string}[]}) => request<unknown>(customerNotificationPath(id),'POST',body),
  saveTrackingNumber: (id: string, body: { expectedVersion: number; trackingNumber: string | null }) => request<{value:string|null; version:number}>(collaborationPath(id) + '/tracking-number', 'PUT', body),
  customerStatus: (id: string) => request<Omit<CustomerStatusSnapshot, 'canEdit'> & { caseId: string; people: Record<string, string> }>(collaborationPath(id) + '/customer-status'),
  saveCustomerStatus: (id: string, body: { expectedVersion: number; body: string }) => request<{version:number}>(collaborationPath(id) + '/customer-status', 'PUT', body),
  collaboration: (id: string) => request<OperationsCollaboration>(collaborationPath(id)),
  collaborationNote: (id: string, body: { requestId: string; teamId: string; stageId?: string; body: string }) => request<unknown>(collaborationPath(id) + '/notes', 'POST', body),
  registerCollaborationAttachment: (id: string, noteId: string, storageFileId: string) => request<unknown>(collaborationPath(id) + '/notes/' + noteId + '/attachments', 'POST', { storageFileId }),
  collaborationInstruction: (id: string, body: { requestId: string; teamIds: string[]; body: string }) => request<unknown>(collaborationPath(id) + '/instructions', 'POST', body),
  editCollaborationInstruction: (id: string, instructionId: string, body: { expectedVersion: number; body: string }) => request<unknown>(collaborationPath(id) + '/instructions/' + instructionId, 'PUT', body),
  deleteCollaborationInstruction: (id: string, instructionId: string, version: number) => request<unknown>(collaborationPath(id) + '/instructions/' + instructionId + '/' + version, 'DELETE'),
  collaborationFollowup: (id: string, instructionId: string, body: { requestId: string; expectedVersion: number; body: string; status: string }) => request<unknown>(collaborationPath(id) + '/instructions/' + instructionId + '/followups', 'POST', body),
  collaborationTask: (id: string, body: { requestId: string; teamId?: string; stageId?: string; title: string; details: string; automaticTrigger?:string|null; assignedUserId?:string; dueAtUtc?:string|null; isBlocking?:boolean }) => request<unknown>(collaborationPath(id) + '/tasks', 'POST', body),
  editCollaborationTask: (id: string, taskId: string, body: { expectedVersion: number; title: string; details: string; automaticTrigger?:string|null; assignedUserId?:string; dueAtUtc?:string|null; isBlocking?:boolean }) => request<unknown>(collaborationPath(id) + '/tasks/' + taskId, 'PUT', body),
  cancelCollaborationTask: (id: string, taskId: string, version: number) => request<unknown>(collaborationPath(id) + '/tasks/' + taskId + '/' + version, 'DELETE'),
  completeCollaborationTask: (id: string, taskId: string, body: { expectedVersion: number; completed: boolean; evidence?: string; eventDate?: string }) => request<unknown>(collaborationPath(id) + '/tasks/' + taskId + '/completion', 'POST', body),
  gcfHistory: (page = 1, pageSize = 25, filters: OperationsGcfFilters = {}) => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    for (const [key, value] of Object.entries(filters)) if (value?.trim()) params.set(key, value.trim())
    return request<Paged<OperationsGcfRow> & { people: Record<string, string> }>('/api/operations/gcf-references?' + params.toString())
  },
  gcfSequence: (year: number) => request<{ year: number; nextNumber: number }>('/api/operations/gcf-sequence?year=' + encodeURIComponent(year)),
  configureGcfSequence: (year: number, nextNumber: number, expectedNextNumber: number, reason: string) =>
    request<{ year: number; nextNumber: number }>('/api/operations/gcf-sequence', 'PUT', { year, nextNumber, expectedNextNumber, reason }),
  idtraSequence: () => request<{ nextNumber: number }>('/api/operations/idtra-sequence'),
  configureIdtraSequence: (nextNumber: number, expectedNextNumber: number, reason: string) =>
    request<{ nextNumber: number }>('/api/operations/idtra-sequence', 'PUT', { nextNumber, expectedNextNumber, reason }),
  dashboard: (teamId?: string) => request<OperationsDashboard>(
    '/api/operations/dashboard' + (teamId ? '?teamId=' + encodeURIComponent(teamId) : '')),
  cases: (page = 1, filters: OperationsCaseFilters = {}, pageSize = 25, signal?: AbortSignal) => request<Paged<OperationsCaseRow> & { clientNames?: Record<string, string | null>; people?: Record<string, string>; gcfByCase?: Record<string, OperationsGcfMatch>; availableStatuses?: string[] | null; operationalStatusCatalog?: OperationsStatusDefinition[] | null; availableOperators?: Record<string, string> | null }>(
    '/api/operations/cases?' + caseQuery(page, pageSize, filters), 'GET', undefined, signal),
  pricingIdtraCandidates: (accountId: string, modality: string, q: string, rateId?: string, currentOnly = false, manage = false) =>
    request<PricingIdtraCandidate[]>('/api/operations/pricing/idtra-candidates?' + new URLSearchParams({ accountId, modality, q, ...(rateId ? { rateId } : {}), ...(currentOnly ? { currentOnly: 'true' } : {}), ...(manage ? { manage: 'true' } : {}) })),
  verifyPricingIdtra: (accountId: string, modality: string, q: string, rateId: string) =>
    request<{ state: string; identityStatus?: string; candidate?: PricingIdtraCandidate }>('/api/operations/pricing/idtra-candidates?' + new URLSearchParams({ accountId, modality, q, rateId, verify: 'true' })),
  changeAcceptedQuoteLink: (caseId: string, rateId: string, expectedVersion: number, unlink = false, reconcile = false) =>
    request<{ requestId?: string; status: string; duplicate: boolean }>(`/api/operations/cases/${caseId}/quote-links`, 'POST',
      { rateId, expectedVersion, individual: true, unlink, reconcile }),
  pricingQuoteLinkStatus: (requestId: string, rateId: string) => request<{ id: string; status: string; reason?: string | null }>(`/api/operations/pricing/quote-links/${requestId}?rateId=${encodeURIComponent(rateId)}`),
  linkQuote: (caseId: string, rateId: string, expectedVersion: number, forAcceptance = false, expectedPreviousIdtra?: string, operationalChange?: { expectedPreviousCaseId?: string; unlink: boolean }) => request<{ requestId?: string; status: string; duplicate: boolean }>(`/api/operations/cases/${caseId}/quote-links`, 'POST', { rateId, expectedVersion, forAcceptance, expectedPreviousIdtra, ...(operationalChange ? { operationalChange: true, ...operationalChange } : {}) }),
  cancelCase: (id: string, reason: string) => request<{ id: string; status: string; version: number }>(`/api/operations/cases/${id}/cancel`, 'POST', { reason }),
  setCaseUrgency: (id: string, isUrgent: boolean, expectedVersion: number) =>
    request<{ isUrgent: boolean; version: number }>(`/api/operations/cases/${id}/urgency`, 'PATCH', { isUrgent, expectedVersion }),
  caseDetail: (id: string) => request<OperationsCaseDetail>('/api/operations/cases/' + id),
  caseContacts: (id: string) => request<OperationsContact[]>(`/api/operations/cases/${id}/operations-contacts`),
  caseContactDirectory: (id: string) => request<OperationsContactDirectory>(`/api/operations/cases/${id}/operations-contacts?directory=true`),
  retryQuoteReviewDelivery: (id: string, reviewId: string) =>
    request<{ reviewId: string; status: string; duplicate: boolean }>(`/api/operations/cases/${id}/commercial/comparison/review/${reviewId}/retry`, 'POST'),
  caseQuoteComparison: (id: string, costOnly = false) => request<OperationsQuoteComparison>(`/api/operations/cases/${id}/commercial/comparison${costOnly ? '?costOnly=true' : ''}`),
  requestQuoteReview: (id: string, input: { expectedVersion: number; fingerprint: string; comment: string; reviewId?: string; costOnly?: boolean; expectedAmendmentVersion?: number; respondToCorrection?: boolean }, rateId: string | null) => {
    if (!rateId) return Promise.reject(new ApiError('El trámite no tiene una opción de QUO aceptada vinculada.', '/api/pricing/seller-rates', 'POST', 409, 'OPERATIONS_REVIEW_QUOTE_MISMATCH'))
    const path = '/api/pricing/seller-rates/' + encodeURIComponent(rateId) + '/modification-requests'
    return request<{ reviewId: string; status: string; duplicate: boolean }>(path, 'POST', {
      priority: 'Green', payload: {}, operations: { caseId: id, ...input },
    })
  },
  caseServicesAndReviews: (id: string) =>
    request<OperationsServiceReviewDashboard>(`/api/operations/cases/${id}/services-and-reviews`),
  proposeQuoteServices: (id: string, input: { expectedQuoteOptionId: string; idempotencyKey: string; quoteProposalItems: Array<{ catalogServiceId: string; idempotencyKey: string; remove?: boolean }>; reason: string; expectedVersion: number }) =>
    request<{ serviceId: string; serviceIds: string[]; version: number; duplicate: boolean }>(
      `/api/operations/cases/${id}/services`, 'POST', { ...input, serviceCode: '', serviceName: '', quoteProposal: true }),
  proposeQuoteService: (id: string, input: { idempotencyKey: string; catalogServiceId: string; reason: string; expectedVersion: number }) =>
    request<{ serviceId: string; version: number; duplicate: boolean }>(
      `/api/operations/cases/${id}/services`, 'POST', { ...input, serviceCode: '', serviceName: '', quoteProposal: true }),
  addCaseService: (id: string, input: { idempotencyKey: string; serviceCode: string;
    serviceName: string; reason: string; catalogServiceId?: string; expectedVersion?: number }) =>
    request<{ serviceId: string; reviewId: string; alertId: string;
      severity: string; reviewStatus: string; duplicate: boolean; version?: number }>(
        `/api/operations/cases/${id}/services`, 'POST', input),
  caseTabs: (id: string) => request<{ caseId: string; tabs: OperationsCaseTab[]; canEditGeneral?: boolean }>(
    `/api/operations/cases/${id}/tabs`),
  caseTabsV2: (id: string) => request<OperationsCaseTabsV2>(
    `/api/operations/cases/${id}/tabs/v2`),
  caseWorkspace: (id: string) => request<OperationsCaseWorkspace>(
    `/api/operations/cases/${id}/workspace`),
  caseCosts: (id: string) => request<{ caseId: string; items: OperationsCaseCost[]; snapshotItems?: OperationsSnapshotCost[]; costReferenceRevision?: number | null; conditions?: OperationsCommercialConditions | null }>(
    `/api/operations/cases/${id}/commercial/costs`),
  caseCostChecks: (id: string, lineIds: string[] = []) => request<OperationsCostChecks>(
    `/api/operations/cases/${id}/commercial/cost-checks${lineIds.length ? `?lineIds=${encodeURIComponent(lineIds.join(','))}` : ''}`),
  saveCostCheck: (id: string, lineId: string, body: { expectedVersion: number; snapshotId: string; commercialRevision: number; status: 'MATCH' | 'CHANGED' | 'ASSIGN_IDTRA'; actualAmount: number | null; reason: string | null; supplierName?: string; requestedCurrency?: string }) =>
    request<{ version: number; duplicate: boolean }>(`/api/operations/cases/${id}/commercial/cost-checks/${lineId}`, 'PUT', body),
  saveAdditionalCost: (id: string, lineId: string, body: { expectedVersion: number; snapshotId: string; commercialRevision: number; reason: string; additional: OperationsAdditionalCostInput }) =>
    request<{ version: number; duplicate: boolean }>(`/api/operations/cases/${id}/commercial/cost-checks/${lineId}`, 'PUT', { ...body, status: 'ADDITIONAL', actualAmount: null }),
  savePickupCost: (id: string, body: { expectedVersion: number; snapshotId: string; commercialRevision: number; amount: number; currencyCode: string; reason: string }) =>
    request<{ version: number; duplicate: boolean }>(`/api/operations/cases/${id}/commercial/cost-checks/pickup`, 'PUT', body),
  caseOriginCostsV2: (id: string) => request<OperationsOriginCostsV2>(
    `/api/operations/cases/${id}/commercial/costs/v2`),
  ownHblPreparation: (id: string) => request<import('../utils/operationsHouseBillDraft').HouseBillSnapshot>(`/api/operations/cases/${encodeURIComponent(id)}/documents/v2?prepareOwnHbl=true`),
  saveOwnHblDraft: (id: string, input: import('../utils/operationsHouseBillDraft').SaveHouseBillDraft) => request<{ caseId: string; caseVersion: number; draftVersion: number; duplicate: boolean }>(`/api/operations/cases/${encodeURIComponent(id)}/house-bill-draft`, 'PUT', input),
  downloadOwnHblDraft: (id: string, caseVersion: number, draftVersion: number, format: 'docx' | 'pdf') =>
    (assertOperationsScope(OPERATIONS_SCOPES.granular.documentsView, '/api/operations/cases/' + id + '/documents/v2'), fetchProtectedBlob(`/api/operations/cases/${encodeURIComponent(id)}/documents/v2?prepareOwnHbl=true&caseVersion=${caseVersion}&draftVersion=${draftVersion}&format=${format}`)),
  caseDocumentsV2: (id: string) => request<OperationsDocumentsV2>(
    `/api/operations/cases/${id}/documents/v2`),
  cargoDocumentPreparation: (id: string, kind: string) => request<import('../utils/documentCargoSnapshots').CargoDocumentPreparation>(
    `/api/operations/cases/${encodeURIComponent(id)}/documents/v2/cargo-snapshots?kind=${encodeURIComponent(kind)}`),
  cargoDocumentSnapshot: (id: string, snapshotId: string) => request<import('../utils/documentCargoSnapshots').CargoDocumentEnvelope>(
    `/api/operations/cases/${encodeURIComponent(id)}/documents/v2/cargo-snapshots?snapshotId=${encodeURIComponent(snapshotId)}`),
  captureCargoDocument: (id: string, input: { kind: string; expectedFingerprint: string; expectedVersion: number; requestId: string }) =>
    request<{ snapshotId: string; versionNumber: number; duplicate: boolean }>(`/api/operations/cases/${encodeURIComponent(id)}/documents/v2/cargo-snapshots`, 'POST', input),
  registerCaseDocument: (id: string, input: { ownerStageId: string; storageFileId: string; documentTypeCode: string; expectedVersion: number; documentDepartmentCode?: string; comment?: string | null; documentId?: string; expectedLatestVersionId?: string; documentNumber?: string | null; masterDocumentId?: string | null; operation?: "NEW_DOCUMENT" | "NEW_VERSION"; additionalStorageFileIds?: string[] }) =>
    request<RegisteredOperationsDocument | RegisteredOperationsDocument[]>(`/api/operations/cases/${id}/documents/v2`, 'POST', input),
  reviewCaseDocument: (id: string, documentId: string, input: { expectedVersion: number; decision: OperationsDocumentDecision; reason: string }) =>
    request<{ documentId: string; status: string; version: number }>(`/api/operations/cases/${id}/documents/v2/${documentId}/review`, 'POST', input),
  commentCaseDocument: (id: string, documentId: string, input: { expectedVersion: number; comment: string; requestId: string }) =>
    request<{ documentId: string; version: number; duplicate: boolean }>(`/api/operations/cases/${id}/documents/v2/${documentId}/comments`, 'POST', input),
  removeCaseDocumentVersion: (id: string, documentId: string, versionId: string, input: { expectedVersion: number; reason: string }) =>
    request<{ documentId: string; status: string; version: number }>(`/api/operations/cases/${id}/documents/v2/${documentId}/versions/${versionId}/remove`, 'POST', input),
  changeDocumentMasterLink: (id: string, documentId: string, input: { expectedVersion: number; linkedCaseId: string }, remove = false) =>
    request<{ documentId: string; linkedCaseId: string; version: number; duplicate: boolean }>(`/api/operations/cases/${id}/documents/v2/${documentId}/links${remove ? '/remove' : ''}`, 'POST', input),
  originTransitionChecklist: (id: string) => request<OperationsOriginTransitionChecklist>(
    `/api/operations/cases/${id}/origin/transition-checklist`),
  transferOrigin: (id: string, input: OperationsOriginTransferRequest) =>
    request<{ transferId: string; caseVersion: number; duplicate: boolean }>(
      `/api/operations/cases/${id}/origin/transfers`, 'POST', input),
  originCarrierSyncStatus: (id: string) => request<OperationsCarrierSyncStatus>(
    `/api/operations/cases/${id}/origin/carrier-sync-status`),
  caseTransitTracking: (id: string, owner?: 'PANAMA', stageId?: string) => request<OperationsTransitTracking>(`/api/operations/cases/${id}/transit/tracking${stageId ? '?stageId=' + encodeURIComponent(stageId) : owner === 'PANAMA' ? '?owner=PANAMA' : ''}`),
  saveTransitTracking: (id: string, input: TransitTrackingInput, owner?: 'PANAMA', stageId?: string) => request<{caseId: string; caseVersion: number; duplicate: boolean}>(`/api/operations/cases/${id}/transit/tracking${stageId ? '?stageId=' + encodeURIComponent(stageId) : owner === 'PANAMA' ? '?owner=PANAMA' : ''}`, 'POST', input),
  reviewTransitOrigin: (id: string, input: {expectedCaseVersion: number; reason: string | null}) => request<unknown>(`/api/operations/cases/${id}/transit/origin-review`, 'POST', input),
  confirmTransitArrival: (id: string, input: {expectedCaseVersion: number; actualAt: string; evidence: string}) => request<unknown>(`/api/operations/cases/${id}/transit/arrival`, 'POST', input),
  transferTransitDestination: (id: string, input: {expectedCaseVersion: number}) => request<unknown>(`/api/operations/cases/${id}/transit/handoff`, 'POST', input),
  caseDestinationCommon: (id:string) => request<DestinationCommonWorkspace>(`/api/operations/cases/${id}/destination/common`),
  destinationCommonOptions: (id:string,stageId:string,scopeKey:string) => request<DestinationCommonOptions>(`/api/operations/cases/${id}/destination/common/${stageId}/${scopeKey}/options`),
  saveDestinationCommon: (id:string,stageId:string,scopeKey:string,input:{expectedCaseVersion:number;expectedStageVersion:number;fields:Record<string,string>;units?:DestinationCommonUnit[];validate:boolean;savePartialOnValidationFailure?:boolean;partial?:boolean}) =>
    request<{caseId:string;caseVersion:number;stageVersion:number;validated?:boolean;pending?:{code:string;title:string}[]}>(`/api/operations/cases/${id}/destination/common/${stageId}/${scopeKey}`,'POST',input),
  startDestinationCommon: (id:string,stageId:string,scopeKey:string,input:{expectedCaseVersion:number;expectedStageVersion:number}) =>
    request<{caseId:string;caseVersion:number;stageVersion:number}>(`/api/operations/cases/${id}/destination/common/${stageId}/${scopeKey}/start`,'POST',input),
  completeLegacyDestination: (id:string,stageId:string,input:{expectedCaseVersion:number;expectedStageVersion:number}) =>
    request<{caseId:string;caseVersion:number}>(`/api/operations/cases/${id}/destination/common/${stageId}/legacy/complete`,'POST',input),
  resolveItineraryLocations: (ids: string[], anchors: { id: string; role: string; label: string; countryCode?: string | null; terminalType?: string }[] = []) => {
    const path = '/api/config/operations/route-locations/resolve'
    assertOperationsScope(OPERATIONS_CONFIG_SCOPES.routeLocationsResolve, path)
    return request<{ id: string; label: string; countryCode: string; terminalType: string; canonicalId?: string | null; geographicCode?: string | null }[]>(path, 'POST', { ids, anchors })
  },
  caseItinerary: (id: string) => request<OperationsItinerary>(`/api/operations/cases/${id}/itinerary`),
  prepareWorkflow: (id: string, input: { expectedCaseVersion: number; transfers?: { countryCode: string; serviceLineId: string }[] }) =>
    request<{ caseId: string; caseVersion: number; duplicate: boolean; stages: { id: string; departmentCode: string; status: string }[] }>(`/api/operations/cases/${id}/workflow/prepare`, 'POST', input),
  createItineraryDraft: (id: string, input: { requestId: string; expectedCaseVersion: number; reviseExisting?: boolean; legs: {
    fromLocationId: string; toLocationId: string; transportCode: string; transitStageId: string;
    destinationKind: 'NONE' | 'FINAL' | 'ENTRY_TRANSFER'; destinationStageId: string | null; destinationServiceLineId: string | null
  }[] }) => request<unknown>(`/api/operations/cases/${id}/itinerary/draft`, 'POST', input),
  confirmLegActual: (id: string, legId: string, input: { expectedCaseVersion: number; expectedLegVersion: number; kind: 'DEPARTURE' | 'ARRIVAL'; actualAt: string; evidence: string }) =>
    request<unknown>(`/api/operations/cases/${id}/itinerary/${legId}/actuals`, 'POST', {
      ...input, actualAt: /(?:Z|[+-]\d{2}:\d{2})$/.test(input.actualAt) && Number.isFinite(Date.parse(input.actualAt))
        ? new Date(input.actualAt).toISOString() : input.actualAt,
    }),
  saveDestinationDraft: (id: string, legId: string, input: { expectedCaseVersion: number; expectedLegVersion: number; profileId: string; profileVersion: number; fields: Record<string, string>; partial?: boolean }) =>
    request<{caseId: string; caseVersion: number; legVersion: number; changed: boolean}>(`/api/operations/cases/${id}/itinerary/${legId}/destination/draft`, 'POST', input),
  completeDestination: (id: string, legId: string, input: { expectedCaseVersion: number; expectedLegVersion: number; profileId: string; profileVersion: number; fields: Record<string, string>; evidence: string }) =>
    request<unknown>(`/api/operations/cases/${id}/itinerary/${legId}/destination/complete`, 'POST', input),
  completeDocumentation: (id: string, input: { expectedCaseVersion: number; expectedStageVersion: number; evidence: string }) =>
    request<unknown>(`/api/operations/cases/${id}/workflow/documentation/complete`, 'POST', input),
  updateLegAirline: (id: string, legId: string, input: { expectedCaseVersion: number; expectedLegVersion: number; airlineId: string | null; stageId: string }) =>
    request<{ caseVersion: number; legVersion: number }>(`/api/operations/cases/${id}/itinerary/${legId}/airline`, 'PUT', input),
  updateLegEstimates: (id: string, legId: string, input: OperationsLegEstimatePatch) =>
    request<{ caseId: string; legId: string; caseVersion: number; legVersion: number; changed: boolean }>(
      `/api/operations/cases/${id}/itinerary/${legId}/estimates`, 'POST', input),
  caseOriginProfile: (id: string, stageId?: string) => request<OperationsOriginProfile>(
    `/api/operations/cases/${id}/origin/profile${stageId ? "?stageId=" + encodeURIComponent(stageId) : ""}`),
  caseOriginProgress: (id: string, stageId?: string) => request<OperationsOriginProgress>(
    `/api/operations/cases/${id}/origin/progress${stageId ? "?stageId=" + encodeURIComponent(stageId) : ""}`),
  confirmOriginDeparture: (id: string, input: { expectedVersion: number; eventId: string; actualDepartureAtUtc?: string; actualDepartureDate?: string; evidenceStorageFileId?: string | null }, stageId?: string) =>
    request<{ statusCode: string; version: number; duplicate: boolean }>(`/api/operations/cases/${id}/origin/departure-confirmations${stageId ? "?stageId=" + encodeURIComponent(stageId) : ""}`, 'POST', input),
  confirmOriginWeight: (id: string, input: { expectedVersion: number; value: number; unit: string }, stageId?: string) =>
    request<{ id: string; version: number; actualWeightKg: number }>(
      `/api/operations/cases/${id}/origin/actual-weight${stageId ? "?stageId=" + encodeURIComponent(stageId) : ""}`, 'POST', input),
  updateOriginPlanning: (id: string, input: { status?: { expectedVersion: number; statusCode: string }; cargo?: CargoEdit; expectedVersion: number; etd?: string; eta?: string; consolidationReference?: string; clientPoReference?: string; invoiceReference?: string; previousInvoiceReference?: string; consolidationId?: string; consolidationNumber?: number | null; itineraryId?: string; gcfMode?: 'AUTO' | 'MANUAL'; gcfValue?: string; pickupLocations?: Array<{address:string;latitude?:number|null;longitude?:number|null;cargoCondition?:'FiscalCargo'|'NationalizedCargo'|null}>; pickupServiceId?: string; bookingNumber?: string; bookingConfirmedDate?: string; shippingOrderDate?: string; originDetails?: Record<string, unknown>; route?: Record<string, { id: string; code: string; label: string }>; routeCorrectionReason?: string; incoterm?: string; actualWeightValue?: number; actualWeightUnit?: string; shipmentType?: string; transportType?: string; carrierId?: string; agentId?: string; airline?: string; generalEdit?: boolean; originTeamId?: string; originUserId?: string; assignmentStageId?: string; assignmentTeamId?: string; assignmentUserId?: string; equipment?: Array<{equipmentCatalogId: string; quantity: number}> }, stageId?: string) =>
    request<{ id: string; version: number; warnings?: string[] }>(`/api/operations/cases/${id}/origin/planning${stageId ? "?stageId=" + encodeURIComponent(stageId) : ""}`, 'POST', input),
  updateOriginStatus: (id: string, statusCode: string, expectedVersion: number, stageId?: string) =>
    request<{ statusCode: string; version: number }>(
      `/api/operations/cases/${id}/origin/progress${stageId ? "?stageId=" + encodeURIComponent(stageId) : ""}`,
      'POST', { statusCode, expectedVersion }),
  caseInternalNotes: (id: string) => request<OperationsInternalNote[]>(
    `/api/operations/cases/${id}/internal-notes`),
  addCaseInternalNote: (id: string, body: string) =>
    request<{ id: string }>(`/api/operations/cases/${id}/internal-notes`, 'POST', { body }),
  changeCaseCustomer: (id: string, body: {accountId: string; divisionId: string | null; reason: string; expectedVersion: number}) =>
    request<{ id: string; accountId: string; accountName: string; divisionId: string | null; divisionName: string | null; version: number; updatedAtUtc: string }>(
      `/api/operations/cases/${id}/customer`, 'PATCH', body),
  recoverAcceptedAir: (id: string, expectedVersion: number) =>
    request<{ id: string; version: number; updatedAtUtc: string; recovered: boolean }>(
      `/api/operations/cases/${id}/aperture/recover-accepted-air`, 'POST', { expectedVersion }),
  updateCase: (id: string, body: OperationsOpeningEdit) =>
    request<{ id: string; version: number; updatedAtUtc: string }>(
      `/api/operations/cases/${id}`, 'PATCH', body),
  caseEditContext: (id: string) => request<OperationsCaseEditContext>(
    `/api/operations/cases/${id}/edit-context`),
  associatedTeams: (id: string) => request<OperationsAssociatedTeams>(
    `/api/operations/cases/${id}/associated-teams`),
  updateAssociatedTeams: (id: string, body: {expectedVersion: number; teams: Array<{teamId:string; userId?:string}>}) => request<OperationsAssociatedTeams>(
    `/api/operations/cases/${id}/associated-teams`, 'PUT', body),
  assignmentTeams: (companyId: string) => request<OperationsAssignmentTeam[]>(
    '/api/operations/apertures/assignment-teams?companyId=' + encodeURIComponent(companyId)),
  teams: () => request<OperationsTeam[]>('/api/operations/teams'),
  initializeTeams: () => request<{ created: number; total: number }>('/api/operations/teams/initialize', 'POST'),
  createTeam: (body: { companyId: string; name: string; departmentCode: string }) =>
    request<{ id: string }>('/api/operations/teams', 'POST', body),
  users: async (search = ''): Promise<Paged<OperationsUser>> => {
    if (!useAuthStore().hasScope(AUTH_SCOPES.operationsDirectory.view))
      return { page: 1, pageSize: 0, total: 0, items: [] }
    // The Auth directory is paginated. Loading only its first page silently
    // hides operators while showing supervisors on larger installations.
    const size = 100
    const items: OperationsUser[] = []
    let page = 1
    let total = 0
    do {
      const response = await request<Paged<OperationsUser>>(
        '/api/auth/users/operations-directory?page=' + page + '&pageSize=' + size +
        '&search=' + encodeURIComponent(search))
      total = response.total
      items.push(...response.items)
      if (response.items.length === 0) break
      page += 1
    } while (items.length < total && page <= 50)
    return { page: 1, pageSize: items.length, total, items }
  },
  addOrganizationMembers: (body: { teamIds: string[]; userIds: string[]; capacityPoints: number; isAvailable: boolean }) =>
    request<{ assigned: number; skippedExisting: number; total: number }>('/api/operations/teams/organization/members/bulk', 'POST', body),
  addMembers: (teamId: string, body: {
    userIds: string[]; capacityPoints: number; isSupervisor: boolean; isAvailable: boolean; roleCode?: string
  }) => request<{ assigned: number; skippedExisting: number; total: number }>(
    `/api/operations/teams/${teamId}/members/bulk`, 'POST', body),
  saveMember: (teamId: string, body: OperationsMember) =>
    request<{ id: string }>(`/api/operations/teams/${teamId}/members`, 'POST', body),
  removeMember: (teamId: string, userId: string) =>
    request<unknown>(`/api/operations/teams/${teamId}/members/${userId}`, 'DELETE'),
  setTeamActive: (teamId: string, isActive: boolean) =>
    request<unknown>(`/api/operations/teams/${teamId}/active`, 'PATCH', { isActive }),
  teamAudit: (teamId: string) =>
    request<OperationsAudit[]>(`/api/operations/teams/${teamId}/audit`),
  auditActors: (ids: string[]) => ids.length && useAuthStore().hasScope(AUTH_SCOPES.operationsDirectory.auditActorsView)
    ? request<{ items: OperationsUser[] }>('/api/auth/users/operations-audit-actors?ids=' +
        encodeURIComponent([...new Set(ids)].join(',')))
    : Promise.resolve({ items: [] as OperationsUser[] }),
  apertures: (page = 1, filters: OperationsCaseFilters = {}) => request<Paged<ApertureRow>>(
    '/api/operations/apertures/validation-queue?' + caseQuery(page, 50, filters)),
  openingCompleteness: (id: string) => request<OpeningCompleteness>(`/api/operations/cases/${id}/aperture/completeness`),
  previewOpeningCompleteness: (modality: string, accountId: string, openingData: Record<string, unknown>, caseId?: string, companyId?: string) =>
    request<OpeningCompleteness>('/api/operations/apertures/drafts/completeness', 'POST', { modality, accountId, openingData, caseId, companyId }),
  createContext: () => request<{ companyId: string | null; airCargoFactor?: number }>('/api/operations/apertures/create-context'),
  getManualOpeningDraft: () =>
    request<OperationsManualDraftSnapshot | Record<string, never>>(
      '/api/operations/apertures/drafts/current'),
  saveManualOpeningDraft: (expectedVersion: number, draft: Record<string, unknown>) =>
    request<Pick<OperationsManualDraftSnapshot, 'id' | 'version' | 'updatedAtUtc'>>(
      '/api/operations/apertures/drafts/current', 'PUT', { expectedVersion, draft }),
  clearManualOpeningDraft: () =>
    request<unknown>('/api/operations/apertures/drafts/current', 'DELETE'),
  caseAccountLabels: (ids: string[]) => request<{items: CrmAccountOption[]}>(
    '/api/crm/accounts/labels?' + new URLSearchParams({ ids: ids.join(','), operations: 'true' }).toString()),
  caseCrmAccounts: (q: string, signal: AbortSignal) => fetchClient<Paged<CrmAccountOption>>(
    '/api/crm/pricing-client-options?' + new URLSearchParams({ mode: 'operations', caseFilter: 'true', page: '1', pageSize: '50', q: q.trim() }).toString(),
    { method: 'GET', signal }),
  crmAccounts: (q: string) => request<Paged<CrmAccountOption>>(
    '/api/crm/accounts?' + new URLSearchParams({ page: '1', pageSize: '50', q: q.trim() }).toString()),
  createAperture: (body: {
    companyId: string; accountId: string; modalityCode: string;
    priority: number; complexityPoints: number; originCountryCode?: string | null;
    destinationCountryCode?: string | null; openingData?: Record<string, unknown>; quoteRateId?: string; initialCargo?: { equipmentIds: string[]; lines: CargoLine[] }
  }) => request<{ id: string; idtra: string; status: string }>(
    '/api/operations/cases', 'POST', body),
  validations: (caseId: string) =>
    request<ValidationPair>(`/api/operations/cases/${caseId}/aperture-validations`),
  assign: (caseId: string, teamId?: string) =>
    request<unknown>(`/api/operations/cases/${caseId}/aperture-validations/assign`,
      'POST', { teamId: teamId || null }),
  decide: (caseId: string, validationId: string,
    decision: 'APPROVED' | 'REJECTED', comment?: string, expectedVersion?: number) =>
    request<{ id: string; status: string; approved?: boolean; assigned?: boolean; originAssigned?: boolean; duplicate?: boolean }>(
      `/api/operations/cases/${caseId}/aperture-validations/${validationId}/decision`,
      'POST', { decision, comment, expectedVersion }),
  caseAudit: (caseId: string) =>
    request<OperationsAudit[]>(`/api/operations/cases/${caseId}/audit`),
}


/** A transfer can commit between REST reads. Publish a matching detail and workspace. */
export async function readOperationsCaseSnapshot(id: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const [detail, workspace] = await Promise.all([operationsApi.caseDetail(id), operationsApi.caseWorkspace(id)])
    if (detail.id === id && workspace.caseId === id &&
        (workspace.caseVersion === undefined || workspace.caseVersion === detail.version)) return { detail, workspace }
  }
  throw new Error('El expediente cambió durante la consulta. Actualiza para obtener la versión vigente.')
}
