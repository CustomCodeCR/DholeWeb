<script setup lang="ts">
import DhCargoMeasurements from '@/shared/components/molecules/DhCargoMeasurements.vue'
import type { CargoMeasurementOverrides } from '@/shared/types/cargoMeasurements'

import DhDataTable from '@/shared/components/molecules/DhDataTable.vue'
import { historicalCostBadge, readCostValidationIssues, costIssuesForLine, type CostValidationIssue } from '@/modules/pricing/utils/pricingHistoricalCosts'

import { computed, nextTick as nextTickForPoe, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { operationsApi, type OperationsCaseRow } from '@/modules/operations/services/operationsApi'
import { DhCard } from '@/shared/components/molecules'
import { normalizeOperationsShipment, operationsTransportForShipment, operationsEquipmentCargoLines } from '@/modules/pricing/utils/pricingReviewEvidence'
import type { OperationsCostDraftChange, OperationsWeightDraftChange, OperationsExwDraftChange, OperationsFieldDraftChange, OperationsAdditionalCostDraft, OperationsMeasurementChange } from '@/modules/pricing/utils/pricingReviewEvidence'
import { unresolvedIdtraSearch, pricingIdtraMode } from '@/modules/pricing/utils/pricingIdtraSearchPolicy'
import { reservePricingIdtra, usePricingIdtraLookup, pricingIdtraLinkError } from '@/modules/pricing/utils/usePricingIdtraLookup'
import { historicalIdtra, unverifiedHistoricalIdtras, operationsLookupFailureLabel, confirmedRateIdtra, distinctIdtras, registeredRateIdtras, idtraIdentity } from '@/modules/pricing/utils/rateOperationsIdtras'
import { useOperationsDashboardRealtime } from '@/modules/operations/composables/useOperationsCaseRealtime'
import type { PricingIdtraCandidate } from '@/modules/operations/services/operationsApi'
import { departmentStatusLabel } from '@/modules/operations/utils/caseOverview'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { isGlobalCountryAgent } from '@/modules/catalogs/utils/globalAgentCountries'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CircleCheck,
  Anchor,
  Factory,
  Package,
  Warehouse,
  TriangleAlert,
  ExternalLink,
  Edit3,
  FileUp,
  FolderPlus,
  Paperclip,
  Plane,
  Plus,
  Search,
  Ship,
  Sparkles,
  Truck,
  Waypoints,
  X,
} from 'lucide-vue-next'
import { DhBadge, DhButton, DhCheckbox, DhInput, DhSelect, DhTextarea } from '@/shared/components/atoms'
import DhStorageImage from '@/shared/components/DhStorageImage.vue'
import { DhPageHeader } from '@/shared/components/organisms'
import { callEndpoint } from '@/core/api/callEndpoint'
import { unwrapApiResponse } from '@/core/api/apiResponse'
import { PRICING_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { usePricingWorkspaceStore } from '@/core/stores/pricingWorkspaceStore'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'
import type {
  BrowseImportRatesQuery,
  ChargeBasis,
  CostDetailType,
  CostPortRole,
  CostSelectDto,
  CostType,
  CreateRateDetailRequest,
  CreateRateRequest,
  ImportRateSelectDto,
  RateDto,
  RatePickupLocationDto,
  RateInlandServiceLocation,
  PickupCargoCondition,
  RateRevisionDto,
  UpdateRateRequest,
  RateOperationType,
  RateType,
  ShipmentMode,
} from '@/core/interfaces/pricing'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import { PricingService } from '@/core/services/pricingService'
import { crmPath as customerBenefitCrmPath, crmRequest as customerBenefitCrmRequest } from '@/modules/crm/services/crmApi'
import { customerPreferentialAmounts, customerManualPreferentialRates,
  customerPreferentialScopeIssues, customerPreferentialCatalogContext, type CustomerPreferentialRate
} from '@/modules/pricing/utils/pricingPreferentialBenefits'
import { uniqueDisplayRates, uniqueVisibleFclBundles } from '@/modules/pricing/utils/pricingRateDisplayDedup'
import type { GroupQuoteAlternativeRequest, GroupQuoteSnapshot } from '@/core/services/pricingService'
import { OwnLclConsolidationService } from '@/core/services/ownLclConsolidationService'
import { RateRequestLeaseService } from '@/modules/pricing/services/rateRequestLeaseService'
import { resolveCostPricing } from '@/modules/pricing/utils/pricingCostRules'
import { resolvePersistedCargoWeightKg } from '@/modules/pricing/utils/pricingPersistedCargoWeight'
import { resolvePickupChargeBasis, pickupUsesFlatQuantity } from '@/modules/pricing/utils/pricingPickupChargeBasis'
import { shouldIncludePricedLine } from '@/modules/pricing/utils/pricingLineInclusion'
import { incotermClientSections, incotermRouteNodeActive, incotermRouteVisualization, incotermSectionApplicability, isMaritimeOnlyIncoterm, normalizeIncotermCode } from '@/modules/pricing/utils/pricingIncotermPerspective'
import { costRelationMatches, costLegacyPortMatches } from '@/modules/pricing/utils/pricingCostMultiRelations'
import { reconcileActiveCostCatalog } from '@/modules/pricing/utils/pricingScreenSevenCostRecovery'
import { captureInlandRows, restoreInlandRows, type InlandRowMemory } from '@/modules/pricing/utils/pricingInlandDraftMemory'
import { applyFreightUnitAmount, singleIncludedFreightLine } from '@/modules/pricing/utils/pricingFreightUnitSync'
import { removeDuplicateFclFreight } from '@/modules/pricing/utils/pricingFclFreightDeduplication'
import { dedupeEquivalentReleaseLines } from '@/modules/pricing/utils/pricingReleaseLineDeduplication'
import { requiresMaritimeCarrier } from '@/modules/pricing/utils/pricingCarrierRequirement'
import { EmailExtractionService } from '@/core/services/emailExtractionService'
import { StorageService } from '@/core/services/storageService'
import { toastText, useToastStore } from '@/core/stores/toastStore'
import { normalizeToastError } from '@/core/api/toastError'
import { useRequiredFieldFeedback, type RequiredFieldIssue } from '@/core/composables/useRequiredFieldFeedback'
import { useModalStore } from '@/core/stores/modalStore'
import PricingCrystalMultiSelect from '@/modules/pricing/components/PricingCrystalMultiSelect.vue'
import PricingCrmClientSelect from '@/modules/pricing/components/PricingCrmClientSelect.vue'
import PricingInteractiveOsmMap from '@/modules/pricing/components/PricingInteractiveOsmMap.vue'
import PricingInlandServiceLocation from '@/modules/pricing/components/PricingInlandServiceLocation.vue'
import PricingLocationSearchSelect from '@/modules/pricing/components/PricingLocationSearchSelect.vue'
import PricingWizardStepper from '@/modules/pricing/components/PricingWizardStepper.vue'
import { normalizePoeSelection } from '@/modules/pricing/utils/pricingPoeSelection'
import { carrierRouteKey, normalizePoeCarrierIds, poeCarrierSelectionComplete, nextPoeInSelection, nextCarrierRoute, mergeOptionCostLines, pricingCostContextKey } from '@/modules/pricing/utils/pricingMultiCarrierOptions'
import { savedRateUsesAllIn, savedAllInSummary, shouldUseFclPanamaCostaRicaAllIn } from '@/modules/pricing/utils/pricingPanamaCostaRicaAllIn'
import PricingEmailSourceModal from '@/modules/pricing/components/PricingEmailSourceModal.vue'
import StorageFileViewer from '@/modules/storage/components/StorageFileViewer.vue'
import PricingRateRevisionViewer from '@/modules/pricing/components/PricingRateRevisionViewer.vue'
import PricingRateHistory from '@/modules/pricing/components/PricingRateHistory.vue'
import PricingRateAttachments from '@/modules/pricing/components/PricingRateAttachments.vue'
import PricingLinkedSellerRequest from '@/modules/pricing/components/PricingLinkedSellerRequest.vue'
import PricingMarketBenchmarkPanel from '@/modules/pricing/components/PricingMarketBenchmarkPanel.vue'
import PricingApplyTariffModal from '@/modules/pricing/components/PricingApplyTariffModal.vue'
import PricingCancelAcceptedRateModal from '@/modules/pricing/components/PricingCancelAcceptedRateModal.vue'
import PricingResendAcceptanceEmailModal from '@/modules/pricing/components/PricingResendAcceptanceEmailModal.vue'
import PricingLinkAcceptedQuoteModal from '@/modules/pricing/components/PricingLinkAcceptedQuoteModal.vue'
import { downloadExcelWorkbook } from '@/core/utils/excel'
import { formatDate, formatMoney, rateDisplayName } from '@/modules/pricing/utils/pricingFormat'
import { linkedAcceptedQuoteNumber } from '@/modules/pricing/utils/pricingLinkedAcceptedQuote'
import { pricingCurrencyValue } from '@/modules/pricing/utils/pricingCurrencyValue'
import { haulageAssociation as identifyHaulage } from '@/modules/pricing/utils/pricingHaulageCosts'
import { computePricingRevisionTotals } from '@/modules/pricing/utils/pricingRevisionTotals'
import { resolvePodCountryCode, resolvePricingLineVatContext, stripGeneratedPodVatNotes } from '@/modules/pricing/utils/pricingPodVat'
import { operationForClientCountry, resolveCrmCountryCode } from '@/modules/pricing/utils/pricingClientCountryOperation'
import { sourceTitle } from '@/modules/pricing/utils/pricingSourceTrace'
import {
  calculateCargoInsurance as calculateConfiguredCargoInsurance,
  canonicalServiceLine,
  cargoInsuranceNote as configuredCargoInsuranceNote,
  replaceCargoInsuranceNote,
  isGeneratedCargoInsurance,
  loadCargoInsuranceSettings,
  commercialTermKey,
  resolveCommercialTerms,
} from '@/modules/pricing/services/pricingCommercialRules'

// Shared configured calculation, also exposed to the existing wizard transforms.
function calculateCargoInsurance(cargoValue: number, freightAmount?: number) {
  return calculateConfiguredCargoInsurance(cargoValue, freightAmount)
}
function cargoInsuranceNote(cargoValue: number, freightAmount?: number) {
  return configuredCargoInsuranceNote(cargoValue, freightAmount)
}

type Modality = 'Maritime' | 'Air' | 'Land' | 'Multimodal'
type RateSection =
  | 'pickup_origin'
  | 'origin_charges'
  | 'international_freight'
  | 'destination_charges'
  | 'delivery_destination'

interface WarehouseContactDirectoryEntry {
  name?: string
  email?: string
  phone?: string
  role?: string
  shipmentModes?: string[]
  modalities?: string[]
  routes?: string[]
  isPrimary?: boolean
  isActive?: boolean
}

interface CatalogMetadata {
  modality?: string
  modalities?: string[]
  shipmentModes?: string[]
  rateSections?: RateSection[]
  optional?: boolean
  requiresCargoValue?: boolean
  saleFactor?: number
  saleMinimumUsd?: number
  costFactor?: number
  costMinimumUsd?: number
  countryCode?: string
  isGeneric?: boolean
  taxRate?: number | string
  vatRate?: number | string
  address?: string
  latitude?: number | string
  longitude?: number | string
  lat?: number | string
  lng?: number | string
  size?: string
  kind?: string
  schedule?: string
  contacts?: string
  email?: string
  phone?: string
  imageStorageId?: string
  imageFileName?: string
  contactDirectory?: WarehouseContactDirectoryEntry[]
  salesExecutiveId?: string
}

interface CabysItem {
  code: string
  description: string
}

interface NearestPortRecommendation {
  key: string
  name: string
  code: string | null
  reason: string
  distanceKm: number | null
  latitude: number | null
  longitude: number | null
  polId: string | null
}

interface NominatimResult {
  lat: string
  lon: string
  display_name?: string
}

interface SupportDocument {
  id: string
  category: string
  categoryLabel: string
  fileName: string
  sizeInBytes: number
}

interface RateLine {
  key: string
  section: RateSection
  name: string
  costDetailType: CostDetailType
  costType: CostType
  chargeBasis: ChargeBasis
  costId?: string | null
  contextLabel?: string | null
  notes?: string | null
  billToClient?: string | null
  currencyId: string
  currencyName: string
  currencyCode: string
  // Moneda real en la que están expresados costAmount/saleAmount. Puede diferir
  // temporalmente de currencyCode cuando una regla fuerza la divisa visual antes
  // de que se ejecute la conversión.
  amountCurrencyCode?: string
  costAmount: number
  saleAmount: number
  included: boolean
  optional: boolean
  manual: boolean
  serviceIds?: string[]
  applyDestinationTax?: boolean
  destinationTaxRate?: number
  detailId?: string | null
  quantityOverride?: number | null
}

const props = withDefaults(defineProps<{
  rateId?: string | null
  viewOnly?: boolean
  sellerRequestMode?: boolean
  rateRequestId?: string | null
  modificationRequestId?: string | null
  sellerEditRequestId?: string | null
  operationsReviewId?: string | null
  operationsChoiceFields?: string[]
  operationsReviewVersion?: number
  operationsPendingLabels?: string[]
  operationsCostOnly?: boolean
  operationsCostDraft?: OperationsCostDraftChange[]
  operationsFieldDraft?: OperationsFieldDraftChange[]
  operationsMeasurementDraft?: OperationsMeasurementChange[]
  operationsAdditionalCostDraft?: OperationsAdditionalCostDraft[]
  operationsConfirmedCostIds?: string[]
  operationsWeightDraft?: OperationsWeightDraftChange | null
  operationsExwDraft?: OperationsExwDraftChange | null
  operationsHasWeightChange?: boolean
  operationsExpectedCostChanges?: number
  operationsCargoDraft?: import('../utils/pricingReviewEvidence').OperationsCargoDraftLine[]
  operationsEquipmentWeightDraft?: import('../utils/pricingReviewEvidence').OperationsEquipmentWeightGroup[]
  operationsOtherChanges?: string[]
  operationsLeaseValid?: boolean
  operationsEvidenceReady?: boolean
  operationsLeaseToken?: string | null
}>(), {
  rateId: null,
  viewOnly: false,
  sellerRequestMode: false,
  rateRequestId: null,
  modificationRequestId: null,
  sellerEditRequestId: null,
  operationsReviewId: null,
  operationsChoiceFields: () => [],
  operationsPendingLabels: () => [],
  operationsCostOnly: false,
  operationsCostDraft: () => [],
  operationsFieldDraft: () => [],
  operationsMeasurementDraft: () => [],
  operationsAdditionalCostDraft: () => [],
  operationsConfirmedCostIds: () => [],
  operationsWeightDraft: null,
  operationsExwDraft: null,
  operationsHasWeightChange: false,
  operationsExpectedCostChanges: 0,
  operationsCargoDraft: () => [],
  operationsEquipmentWeightDraft: () => [],
  operationsOtherChanges: () => [],
  operationsLeaseValid: false,
  operationsEvidenceReady: false,
  operationsLeaseToken: null,
})

const operationsAirCargoFactor = ref<number | null>(null)
const cargoMeasurements = ref<CargoMeasurementOverrides>({})
const emit = defineEmits<{ 'operations-revision-saved': [result: { rateId: string; revisionNumber: number }]; 'operations-decisions-pending': [refresh: boolean] }>()

// Modification request props are added by a Vite transform; vue-tsc checks this source first.
const sellerModificationSourceActive = computed(() => Boolean((props as typeof props & { sellerModificationRateId?: string | null }).sellerModificationRateId))

const router = useRouter()
const toastStore = useToastStore()
const modalStore = useModalStore()
const authStore = useAuthStore()
const pricingWorkspace = usePricingWorkspaceStore()
// These state roots must be initialized before any Vite pricing plugins inject
// eager watch() registrations near step/support-document state. Otherwise the
// first client setup reads form while it is still in the temporal dead zone.
const catalogs = reactive({
  shipmentModes: [] as CatalogItemSelectDto[],
  services: [] as CatalogItemSelectDto[],
  incoterms: [] as CatalogItemSelectDto[],
  pol: [] as CatalogItemSelectDto[],
  pod: [] as CatalogItemSelectDto[],
  poe: [] as CatalogItemSelectDto[],
  landEquipmentTypes: [] as CatalogItemSelectDto[],
  landEquipmentSizes: [] as CatalogItemSelectDto[],
  landEquipmentKinds: [] as CatalogItemSelectDto[],
  containers: [] as CatalogItemSelectDto[],
  agents: [] as CatalogItemSelectDto[],
  carriers: [] as CatalogItemSelectDto[],
  currencies: [] as CatalogItemSelectDto[],
  warehouses: [] as CatalogItemSelectDto[],
  countries: [] as CatalogItemSelectDto[],
  clients: [] as CatalogItemSelectDto[],
  salesExecutives: [] as CatalogItemSelectDto[],
})

// Manual-ocean refs must exist in source for vue-tsc; the Vite plugin only
// injects the manual freight helper and template, not duplicate state.
const savingManualOceanFreight = ref(false)
const manualOceanFreightComment = ref('')
const manualOceanFreightSavedId = ref('')
const manualOceanFreightPoeId = ref('')
const savedManualOceanFreightFingerprint = ref('')

const form = reactive({
  manualAllInPresentation: null as boolean | null,
  rateType: 'Spot' as RateType,
  modality: '' as Modality | '',
  shipmentMode: '',
  originId: '',
  destinationId: '',
  podId: '',
  equipmentSize: '',
  equipmentType: '',
  equipmentId: '',
  equipmentQuantity: 1,
  incotermId: '',
  cargoCondition: '' as PickupCargoCondition | '',
  serviceIds: [] as string[],
  loadDate: todayIso(),
  validTo: addDaysIso(todayIso(), 30),
  selectedImportRateId: '',
  manualRate: false,
  clientId: '',
  crmClientKind: '' as 'account' | 'lead' | '',
  clientName: '',
  executiveId: '',
  executiveName: '',
  idtraNumber: '',
  otherReferences: '',
  pickupAddress: '',
  warehouseId: '',
  pickupLatitude: null as number | null,
  pickupLongitude: null as number | null,
  inlandPickupLocation: { address: '', latitude: null as number | null, longitude: null as number | null },
  inlandDeliveryLocation: { address: '', latitude: null as number | null, longitude: null as number | null },
  inlandPickupLocations: [] as RateInlandServiceLocation[],
  inlandDeliveryLocations: [] as RateInlandServiceLocation[],
  freeDays: 0,
  transitDays: 0,
  carrierRoute: '',
  carrierComments: '',
  agentId: '',
  carrierId: '',
  currencyId: '',
  freightCost: 0,
  freightSale: 0,
  cabysSearch: '',
  cabysCode: '',
  cargoDescription: '',
  cargoObservations: '',
  cargoValue: 0,
  cargoWeightKg: 0,
  cargoPackages: 0,
  storageDays: 0,
  cargoPallets: 1,
  cargoLengthCm: 0,
  cargoWidthCm: 0,
  cargoHeightCm: 0,
  dangerousCargo: false,
  nonStackable: false,
  overweight: false,
  merchantHaulage: false,
  carrierHaulage: false,
  manualName: '',
  manualSection: 'destination_charges' as RateSection,
  manualChargeBasis: '' as ChargeBasis | '',
})


// The selected CRM country is resolved from the account/lead, never inferred from CR.
// Keep it separate from draft state because CRM is rehydrated asynchronously.
const crmClientCountryId = ref('')
// Agreements belong to the selected CRM account. Existing quotations are immutable snapshots.
const customerPreferentialRates = ref<CustomerPreferentialRate[]>([])
const customerPreferentialAppliedCount = computed(() => rateLines.value.filter(line =>
  String(line.contextLabel ?? '').includes('Venta preferencial del CRM') ||
  line.key.startsWith('crm-preferential:')).length)
const customerPreferentialAccountId = ref('')
const customerPreferentialError = ref('')
let customerPreferentialRequest = 0
const pricingQuoteCountryOverrideId = ref('')
// Explicit quote-level choice takes precedence over automatic client-country detection.
const pricingQuoteOperationOverride = ref<RateOperationType | ''>('')
// Override remains usable, but does not occupy a full row on every quote.
const showCommercialOperationControls = ref(false)
// Only preserve edited P7 lines when the commercial cost context still matches.
const lastIncotermRateLinesContextKey = ref('')
// Tracks the cargo inputs used to price tiered catalog rows. Route-only cache keys
// must not preserve a previous 20DV/weight/parcel price after these inputs change.
const lastTierPricingInputKey = ref('')
const lastIncotermRateLinesRouteKey = ref('')
const resolvedCountryClientId = ref('')
const step = ref(1)
const loadingCatalogs = ref(false)
const loadingRates = ref(false)
const loadingCabys = ref(false)
const costValidationIssues = ref<CostValidationIssue[]>([])
const historicalCatalogVerified = ref(false)
function historyBadge(line: RateLine) {
  return historicalCostBadge(line, editingRate.value?.rateDetails ?? [],
    historicalCatalogVerified.value ? allCosts.value : null,
    historicalCatalogVerified.value ? applicableConfiguredCosts() : null)
}
const saving = ref(false)
const pendingModificationDelivery = ref(false)
const savedModificationRevision = ref<number | null>(null)
const exchangeRateLoading = ref(false)
const exchangeRatePurchase = ref<number | null>(null)
const exchangeRateSale = ref<number | null>(null)
const exchangeRateDate = ref('')
const exchangeRateSource = ref('Ministerio de Hacienda de Costa Rica')
const euroUsdRate = ref<number | null>(null)
const euroRateDate = ref('')
const euroRateError = ref('')
const euroRateLoading = ref(false)
const exchangeRateError = ref('')
const createdRateId = ref('')
const editingRate = ref<RateDto | null>(null)
const rateComments = ref('')
const rateCommentsError = ref('')
const rateRevisions = ref<RateRevisionDto[]>([])
const screen09AllIn = computed(() => savedRateUsesAllIn(editingRate.value))
const screen09AllInSummary = computed(() => savedAllInSummary(editingRate.value))
const showAllInInternalLines = ref(false)
watch(() => editingRate.value?.id, () => { showAllInInternalLines.value = false })
const linkedAcceptedQuote = ref<RateDto | null>(null)
const linkedAcceptedQuoteLoading = ref(false)

// Resolve the commercial number of the winning QUO by its internal ID.
// Re-fetch after status changes and discard stale responses when switching rates.
watch(
  [() => editingRate.value?.id, () => editingRate.value?.linkedAcceptedRateId],
  async ([, linkedRateId], _previous, onCleanup) => {
    linkedAcceptedQuote.value = null
    if (!linkedRateId) {
      linkedAcceptedQuoteLoading.value = false
      return
    }
    let current = true
    onCleanup(() => { current = false })
    linkedAcceptedQuoteLoading.value = true
    try {
      const accepted = await PricingService.getRate(linkedRateId)
      if (current && accepted.id === linkedRateId) linkedAcceptedQuote.value = accepted
    } catch {
      // Preserve navigation; never fall back to displaying the database UUID.
    } finally {
      if (current) linkedAcceptedQuoteLoading.value = false
    }
  },
)

const savedQuoteGroup = ref<GroupQuoteSnapshot | null>(null)
const savedGroupRates = ref<RateDto[]>([])
const linkedOperationsCases = ref<OperationsCaseRow[]>([])
const operationsIdtra = computed(() => linkedOperationsCases.value[0] ?? null)
const confirmedOperationsReferences = computed(() => editingRate.value ? distinctIdtras([confirmedRateIdtra(editingRate.value), ...linkedOperationsCases.value.map(item => item.idtra)])
  .filter(reference => !persistedIdtraCurrent.value.some(item => idtraIdentity(item.idtra) === idtraIdentity(reference) && item.linkPending && !item.confirmed)) : [])
const confirmedWithoutVisibleCase = computed(() => unverifiedHistoricalIdtras(confirmedOperationsReferences.value.join(', '), linkedOperationsCases.value.map(item => item.idtra)))
const historicalOperationsReferences = computed(() => editingRate.value ? unverifiedHistoricalIdtras(registeredRateIdtras(editingRate.value), confirmedOperationsReferences.value) : [])
const linkedOperationsCountLabel = computed(() => confirmedOperationsReferences.value.length === 1 ? '1 IDTRA vinculado' : confirmedOperationsReferences.value.length + ' IDTRAs vinculados')

const commercialAction = ref<'accept' | 'reject' | null>(null)
const groupedAcceptanceRateId = ref<string | null>(null)
const manualIdtraSearch = ref('')
const manualIdtraCandidates = ref<Array<{ id: string; idtra: string; modalityCode: string; version: number }>>([])
const manualIdtraSelection = ref('')
const manualLinkBusy = ref(false)
const manualLinkMessage = ref('')
const manualLinkError = ref('')
const operationsIdtraState = ref<'idle' | 'loading' | 'missing' | 'found' | 'error' | 'restricted'>('idle')
const operationsIdtraError = ref('')
const operationsIdentity = computed(() => {
  const rate = editingRate.value
  if (!rate || rate.id !== props.rateId || !rate.quoNumber) return null
  const group = savedQuoteGroup.value
  const belongs = group?.alternatives.some(option => option.rateId === rate.id)
  if (belongs && group?.selectedRateId && group.selectedRateId !== rate.id) return null
  return { parent: belongs ? group!.parentRateId : rate.id, option: rate.id }
})
let operationsLookupGeneration = 0
let operationsLookupBusy = false
let operationsLookupDeferred = false
async function refreshOperationsIdtra() {
  const identity = operationsIdentity.value
  if (!identity || !authStore.hasScope('operations.case.read')) return
  if (operationsLookupBusy) {
    operationsLookupDeferred = true
    return
  }
  const generation = operationsLookupGeneration
  operationsLookupBusy = true
  operationsIdtraError.value = ''
  if (!operationsIdtra.value) operationsIdtraState.value = 'loading'
  try {
    const matches: OperationsCaseRow[] = []
    for (let page = 1; ; page++) {
      const result = await operationsApi.cases(page, { q: identity.parent }, 50)
      if (generation !== operationsLookupGeneration) return
      matches.push(...result.items.filter(row => row.sourceQuoteId === identity.parent && row.sourceQuoteOptionId === identity.option))
      if (!result.items.length || page * 50 >= result.total) break
    }
    linkedOperationsCases.value = [...new Map(matches.map(row => [idtraIdentity(row.idtra), row])).values()]
      .sort((a, b) => a.idtra.localeCompare(b.idtra, undefined, { numeric: true }))
    operationsIdtraState.value = matches.length ? 'found' : 'missing'
  } catch (error) {
    if (generation !== operationsLookupGeneration) return
    linkedOperationsCases.value = []
    operationsIdtraError.value = operationsLookupFailureLabel(error)
    operationsIdtraState.value = 'error'
  } finally {
    if (generation === operationsLookupGeneration) {
      operationsLookupBusy = false
      // Reconcile an invalidation received while REST was in flight; no periodic reads.
      if (operationsLookupDeferred) {
        operationsLookupDeferred = false
        void refreshOperationsIdtra()
      }
    }
  }
}
watch(
  [() => operationsIdentity.value?.parent, () => operationsIdentity.value?.option, () => authStore.hasScope('operations.case.read')],
  ([parent, option, permitted], _previous, onCleanup) => {
    ++operationsLookupGeneration
    operationsLookupBusy = false
    operationsLookupDeferred = false
    operationsIdtraError.value = ''
    linkedOperationsCases.value = []
    operationsIdtraState.value = !parent || !option ? 'idle' : permitted ? 'loading' : 'restricted'
    onCleanup(() => {
      ++operationsLookupGeneration
      operationsLookupBusy = false
      operationsLookupDeferred = false
    })
    if (parent && option && permitted) void refreshOperationsIdtra()
  },
  { immediate: true },
)
useRealtimeListRefresh({
  prefixes: ['/api/operations'],
  refresh: refreshOperationsIdtra,
})
// Reconcile the authorized Operations snapshot on dashboard invalidations and reconnect.
useOperationsDashboardRealtime(refreshOperationsIdtra)

const manualLinkRate = computed(() => groupedAcceptanceRateId.value
  ? savedGroupRates.value.find(rate => rate.id === groupedAcceptanceRateId.value) ?? null
  : editingRate.value)
const manualReservedIdtra = ref('')
const manualReservedCaseId = ref<string>()
const manualSearchUnresolved = computed(() => unresolvedIdtraSearch(
  manualIdtraSearch.value, manualIdtraSelection.value, ''))
watch(manualIdtraSearch, () => {
  manualIdtraCandidates.value = []; manualIdtraSelection.value = ''
  manualLinkError.value = ''; manualLinkMessage.value = ''
}, { flush: 'sync' })
function clearManualIdtraSearch() {
  manualIdtraSearch.value = ''; manualIdtraCandidates.value = []; manualIdtraSelection.value = ''
  manualLinkError.value = ''; manualLinkMessage.value = ''
}
const manualLinkIdentity = computed(() => {
  const rate = manualLinkRate.value
  if (!rate || commercialAction.value !== 'accept' || !['Open', 'Sent', 'RequestedByClient', 'Expired'].includes(rate.status)) return null
  const group = savedQuoteGroup.value
  const belongs = group?.alternatives.some(option => option.rateId === rate.id)
  if (belongs && group?.selectedRateId && group.selectedRateId !== rate.id) return null
  return { parent: belongs ? group!.parentRateId : rate.id, option: rate.id }
})
const canLinkManualIdtra = computed(() => !!manualLinkIdentity.value && authStore.hasScope('pricing.idtra.search') && authStore.hasScope('pricing.idtra.link') && authStore.hasScope('operations.pricing.quote.link') && ['Pricing','SuperAdmin','SuperUsuario','SuperUser'].some(role => authStore.hasRole(role)))
watch(() => manualLinkRate.value?.id, () => {
  manualReservedIdtra.value = ''; manualReservedCaseId.value = undefined
  manualIdtraSearch.value = ''; manualIdtraSelection.value = ''; manualIdtraCandidates.value = []; manualLinkMessage.value = ''; manualLinkError.value = ''
})
watch(commercialAction, action => {
  if (action !== 'accept' && !manualReservedIdtra.value) {
    manualIdtraSelection.value = ''; manualIdtraCandidates.value = []; manualIdtraSearch.value = ''; manualLinkError.value = ''; manualLinkMessage.value = ''
  }
})
async function searchManualIdtras() {
  const rate = manualLinkRate.value
  if (!rate?.clientAccountId || !canLinkManualIdtra.value || !manualIdtraSearch.value.trim() || manualLinkBusy.value) return
  manualLinkBusy.value = true; manualLinkError.value = ''; manualLinkMessage.value = ''; manualIdtraCandidates.value = []; manualIdtraSelection.value = ''
  try {
    const result = await operationsApi.pricingIdtraCandidates(rate.clientAccountId, pricingIdtraMode(rate), manualIdtraSearch.value.trim(), rate.id)
    if (manualLinkRate.value?.id !== rate.id) return
    manualIdtraCandidates.value = result
    if (!manualIdtraCandidates.value.length) manualLinkMessage.value = 'No hay IDTRA elegibles. Verifique cuenta CRM, modalidad, estado y vínculos existentes; no se creará otro mientras la búsqueda esté pendiente.'
  } catch { manualLinkError.value = 'No se pudieron consultar los IDTRA autorizados.' }
  finally { manualLinkBusy.value = false }
}
async function linkExistingManualIdtra() {
  const identity = manualLinkIdentity.value
  if (!identity || !canLinkManualIdtra.value || !manualIdtraSelection.value || manualLinkBusy.value) throw new Error('Seleccione un expediente compatible.')
  manualLinkBusy.value = true; manualLinkError.value = ''; manualLinkMessage.value = ''
  try {
    const target = manualIdtraCandidates.value.find(row => row.id === manualIdtraSelection.value)
    if (!target || manualLinkIdentity.value?.option !== identity.option) throw new Error('La selección de IDTRA ya no es válida.')
    if (savedQuoteGroup.value && !savedQuoteGroup.value.selectedRateId) {
      const selected = await PricingService.selectRateGroup(identity.option)
      if (savedQuoteGroup.value) savedQuoteGroup.value = { ...savedQuoteGroup.value, selectedRateId: selected.selectedRateId }
    }
    const result = await reservePricingIdtra(identity.option, target, manualReservedIdtra.value || manualLinkRate.value?.idtraNumber)
    manualReservedIdtra.value = target.idtra
    manualReservedCaseId.value = target.id
    clearManualIdtraSearch()
    manualLinkMessage.value = result.status === 'ACCEPTED' ? 'Vínculo confirmado.' : 'IDTRA reservado para esta QUO. Confirme la aceptación para completar el vínculo.'
    manualIdtraCandidates.value = []; manualIdtraSelection.value = ''
    await refreshOperationsIdtra()
  } catch (error) { manualLinkError.value = pricingIdtraLinkError(error); throw error }
  finally { manualLinkBusy.value = false }
}
const expandedSavedQuotePanels = ref<Record<string, boolean>>({})
const primarySavedGroupAlternative = computed(() => {
  const group = savedQuoteGroup.value
  return group?.alternatives.find((option) => option.rateId === group.selectedRateId)
    ?? group?.alternatives.find((option) => option.status === 'Selected')
    ?? group?.alternatives[0] ?? null
})
const finalizedSavedGroup = computed(() => Boolean(savedQuoteGroup.value?.selectedRateId))
const groupedCommercialNumber = computed(() =>
  savedQuoteGroup.value?.parentQuoteNumber || editingRate.value?.quoNumber || editingRate.value?.rateCode || '')
function groupedRateDisplayName(rate: RateDto) {
  const fullName = rateDisplayName(rate)
  const original = rate.quoNumber?.trim() || rate.rateCode
  return savedQuoteGroup.value && fullName.startsWith(original)
    ? groupedCommercialNumber.value + fullName.slice(original.length)
    : fullName
}
function canAcceptSavedAlternative(rateId: string) {
  const group = savedQuoteGroup.value
  const option = savedGroupRates.value.find(rate => rate.id === rateId)
  if (!group || !option || isMasterTariff.value) return false
  if (group.selectedRateId && group.selectedRateId !== rateId) return false
  const status = option.status
  return ((authStore.hasScope(PRICING_SCOPES.granularConditionalLcl.rateStatus) || authStore.hasScope(PRICING_SCOPES.granularConditionalLcl.clientDecision)) && ['Sent', 'RequestedByClient', 'Expired'].includes(status))
    || (canApproveLowMargin.value && ['Open', 'Sent', 'RequestedByClient', 'Expired'].includes(status))
}
function startGroupedAcceptance(rateId: string) {
  if (!canAcceptSavedAlternative(rateId)) return
  groupedAcceptanceRateId.value = rateId
  commercialAction.value = 'accept'
  commercialActionError.value = ''
  const rate = savedGroupRates.value.find(item => item.id === rateId)
  commercialOtherReferences.value = rate?.otherReferences ?? ''
}
const isDiscardedSavedAlternative = computed(() => Boolean(
  savedQuoteGroup.value?.selectedRateId && editingRate.value
  && savedQuoteGroup.value.selectedRateId !== editingRate.value.id,
))
const orderedSavedGroupRates = computed(() => {
  const primaryId = primarySavedGroupAlternative.value?.rateId
  return [...savedGroupRates.value].sort((left, right) => Number(right.id === primaryId) - Number(left.id === primaryId))
})
function toggleSavedQuotePanel(rateId: string) {
  expandedSavedQuotePanels.value = {
    ...expandedSavedQuotePanels.value,
    [rateId]: !expandedSavedQuotePanels.value[rateId],
  }
}
const loadingExistingRate = ref(false)
const hydratingExistingRate = ref(false)
// Same CSV contract used by the acceptance and assignment modals.
const wizardIdtraIdentifiers = computed(() => {
  const seen = new Set<string>()
  return form.idtraNumber.split(',').map((value) => value.trim()).filter((value) => {
    const key = value.toLocaleUpperCase()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
})
const wizardNormalizedIdtra = computed(() => wizardIdtraIdentifiers.value.join(', '))
const wizardIdtraError = computed(() => {
  if (wizardIdtraIdentifiers.value.length > 30) return 'Se permiten como máximo 30 IDTRA.'
  if (wizardIdtraIdentifiers.value.some((idtra) => idtra.length > 100 || idtra.includes(';')))
    return 'Cada IDTRA admite hasta 100 caracteres y no puede contener punto y coma.'
  if (wizardNormalizedIdtra.value.length > 2000) return 'La lista de IDTRA no puede superar 2000 caracteres.'
  return ''
})
const wizardOtherReferencesError = computed(() =>
  form.otherReferences.length > 2000 ? 'Las otras referencias no pueden superar 2000 caracteres.' : ''
)
function validateWizardReferences() {
  const message = wizardIdtraError.value || wizardOtherReferencesError.value
  if (!message) return true
  step.value = 8
  toastStore.warning('Revise las referencias', message)
  return false
}
const commercialOtherReferences = ref('')
const commercialOtherReferencesError = computed(() =>
  commercialOtherReferences.value.length > 2000 ? 'Las otras referencias no pueden superar 2000 caracteres.' : ''
)
const commercialAcceptanceInvalid = computed(() => Boolean(commercialOtherReferencesError.value))
const commercialRejectionReason = ref('')
const commercialStatusSaving = ref(false)
const commercialActionError = ref('')
const downloadingQuote = ref(false)
const downloadingLinesExcel = ref(false)
const isEditing = computed(() => Boolean(props.rateId))
const pageTitle = computed(() => isEditing.value ? (props.viewOnly ? 'Visualizar tarifa' : 'Editar tarifa') : 'Crear tarifa')
const pageDescription = computed(() => isEditing.value
  ? 'Toda la tarifa se revisa en el mismo wizard. Las tarifas aceptadas crean una nueva revisión al guardar.'
  : 'Construya la alternativa paso a paso con catálogos filtrados por modalidad.')
// Core reactive refs must exist before plugins inject rate-filter/FCL setup logic.
// The previous ordering left `costs` in TDZ when an injected early effect ran.
const costs = ref<CostSelectDto[]>([])
const allCosts = ref<CostSelectDto[]>([])
const allowCatalogRefreshForSavedQuote = ref(false)
const rateLines = ref<RateLine[]>([])
const explicitlyRemovedPersistedDetailIds = ref(new Set<string>())
const availableRates = ref<ImportRateSelectDto[]>([])
const importSourceByBatch = ref<Record<string, Awaited<ReturnType<typeof EmailExtractionService.getPricingImportSource>>>>({})
const cabysResults = ref<CabysItem[]>([])
// Preserve the values visible when the quote was opened. Catalog refreshes must
// not overwrite a manual adjustment made by Pricing during the current edit.
const persistedRateLineBaselines = new Map<string, string>()
let persistedBillingContext = ''

function billingContext() {
  return JSON.stringify([shipmentModeForApi.value, form.equipmentId, form.equipmentQuantity,
    form.cargoWeightKg, form.cargoPackages, form.cargoPallets, form.cargoLengthCm,
    form.cargoWidthCm, form.cargoHeightCm, form.storageDays, cargoMeasurements.value])
}

function rateLineEditableSignature(line: RateLine) {
  return JSON.stringify([
    line.name, line.costId, line.costDetailType, line.costType, line.chargeBasis,
    line.currencyId, line.currencyCode, number(line.costAmount), number(line.saleAmount),
    Boolean(line.applyDestinationTax), number(line.destinationTaxRate),
    line.notes ?? null, line.billToClient ?? null,
  ])
}
const billToBatchByGroup = ref<Record<string, string>>({})
const locatingPickup = ref(false)
const recommendingPorts = ref(false)
const nearestPortRecommendations = ref<NearestPortRecommendation[]>([])
const nearestPortMapMarkers = computed(() => nearestPortRecommendations.value.flatMap((recommendation) => {
  if (recommendation.latitude == null || recommendation.longitude == null) return []
  if (!Number.isFinite(recommendation.latitude) || !Number.isFinite(recommendation.longitude)) return []
  const distanceLabel = recommendation.distanceKm == null ? '' : ` · ${recommendation.distanceKm.toFixed(1)} km`
  return [{
    id: `nearest-port:${recommendation.key}`,
    label: `${recommendation.name}${distanceLabel}`,
    latitude: recommendation.latitude,
    longitude: recommendation.longitude,
    selected: false,
  }]
}))
const supportEntityId = ref(crypto.randomUUID())
const supportDocuments = ref<SupportDocument[]>([])
const uploadingSupportKey = ref('')
const finalBackupEntityId = ref(crypto.randomUUID())
const finalBackupDocuments = ref<SupportDocument[]>([])
const uploadingFinalBackups = ref(false)
const supportCategories = [
  { key: 'purchase-order', label: 'OC / Detalle de la carga' },
  { key: 'packing-list', label: 'Packing List (PL)' },
  { key: 'invoice', label: 'Invoice' },
  { key: 'msds-tech-sheet', label: 'MSDS / Ficha técnica' },
  { key: 'booking-request-shipper', label: 'Booking Request Shipper' },
] as const
const supportAccept = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.xlsm,.xlsb'

// The legacy Pricing REST contract persists one POE per RateHeader. Keep the
// visible POE separate from the multi-selection to prevent lost alternatives.
const selectedPoeIds = ref<string[]>([])
const switchingPoeRoute = ref(false)
let approvedRatesSearchSequence = 0
const perPoeFieldNames = [
  'selectedImportRateId', 'manualRate', 'agentId', 'carrierId', 'currencyId',
  'freightCost', 'freightSale', 'freeDays', 'transitDays', 'carrierRoute',
  'carrierComments', 'validTo', 'merchantHaulage', 'carrierHaulage', 'manualAllInPresentation',
] as const
type PerPoeField = (typeof perPoeFieldNames)[number]
interface PoeRouteDraft {
  fields: Pick<typeof form, PerPoeField>
  rates: ImportRateSelectDto[]
  lines: RateLine[]
  costs?: CostSelectDto[]
  manualFreight?: { poeId: string; comment: string; savedId: string; fingerprint: string }
}
const poeRouteDrafts = ref<Record<string, PoeRouteDraft>>({})

function copyPoeLines(lines: RateLine[]): RateLine[] {
  return lines.map((line) => ({
    ...line,
    serviceIds: line.serviceIds ? [...line.serviceIds] : undefined,
  }))
}


/**
 * Selection is per destination, not a global "Navieras" filter.
 * Drafts remain independent for each [POE, naviera] until the Pricing group
 * transaction is available. The existing single-rate REST create is not used
 * for multiple options.
 */
const selectedCarriersByPoe = ref<Record<string, string[]>>({})
const activeCarrierByPoe = ref<Record<string, string>>({})
const optionDrafts = ref<Record<string, PoeRouteDraft>>({})
const selectedBundleByOption = ref<Record<string, string>>({})
let restoreFclBundleForOption: ((poeId: string, carrierId: string) => void) | null = null

const multiCarrierSelectionMode = computed(() =>
  !props.rateId && !props.sellerRequestMode && !props.modificationRequestId
  && form.modality === 'Maritime' && shipmentModeForApi.value === 'Fcl'
  && selectedPoeIds.value.length > 0,
)
const currentPoeCarrierIds = computed(() => selectedCarriersByPoe.value[form.destinationId] ?? [])
const manualCarrierSearch = ref('')
const currentPoeIndex = computed(() => selectedPoeIds.value.indexOf(form.destinationId))
const isLastPoeSelection = computed(() => currentPoeIndex.value >= selectedPoeIds.value.length - 1)
const alternativeCostsLoaded = ref<Record<string, string>>({})
const filteredManualCarrierOptions = computed(() => {
  const search = manualCarrierSearch.value.trim().toLocaleLowerCase()
  return search
    ? carrierOptions.value.filter((option) => option.label.toLocaleLowerCase().includes(search))
    : carrierOptions.value
})
const selectedCarrierRouteIndex = computed(() =>
  selectedCarrierRoutes.value.findIndex(
    (route) => route.poeId === form.destinationId
      && route.carrierId === activeCarrierByPoe.value[form.destinationId],
  ),
)
const activeCarrierRoutePosition = computed(() => Math.max(0, selectedCarrierRouteIndex.value) + 1)
const previousWizardAction = computed(() => {
  if (!multiCarrierSelectionMode.value || step.value < 5) return 'Atrás'
  if (step.value === 5) return currentPoeIndex.value > 0 ? 'POE anterior' : 'Volver a ruta'
  if (step.value === 8) return 'Volver a líneas'
  if (selectedCarrierRouteIndex.value > 0) return 'Alternativa anterior'
  return step.value === 7 ? 'Volver a proveedor' : 'Volver a POE'
})
const nextWizardAction = computed(() => {
  if (step.value === 5) return isLastPoeSelection.value ? 'Configurar navieras' : 'Siguiente POE'
  if (step.value === 6 || step.value === 7) {
    return selectedCarrierRouteIndex.value >= carrierRouteCount.value - 1
      ? (step.value === 6 ? 'Ir a líneas' : 'Ver borrador')
      : 'Siguiente alternativa'
  }
  return 'Continuar'
})
const currentRouteLabel = computed(() =>
  [displayValue(findById(catalogs.poe, form.destinationId)), displayValue(findById(catalogs.carriers, form.carrierId))]
    .filter(Boolean).join(' · '),
)
const configuredCarrierCount = computed(() => selectedCarrierRoutes.value.filter(({ poeId, carrierId }) => {
  const values = poeId === form.destinationId && carrierId === form.carrierId
    ? form
    : optionDrafts.value[carrierRouteKey(poeId, carrierId)]?.fields
  return Boolean(values?.agentId && values?.currencyId && values?.carrierId)
}).length)
function toggleManualCarrier(carrierId: string) {
  if (!multiCarrierSelectionMode.value) return
  const next = currentPoeCarrierIds.value.includes(carrierId)
    ? currentPoeCarrierIds.value.filter((id) => id !== carrierId)
    : [...currentPoeCarrierIds.value, carrierId]
  setCurrentPoeCarrierIds(next)
}
async function moveToManualCarrier(delta: number) {
  const target = selectedCarrierRoutes.value[selectedCarrierRouteIndex.value + delta]
  if (!target) return
  await activateCarrierRoute(target.poeId, target.carrierId)
  await loadCostsForSelectedAlternative()
}

const carrierRouteCount = computed(() =>
  selectedPoeIds.value.reduce((total, id) => total + (selectedCarriersByPoe.value[id]?.length ?? 0), 0),
)
const allPoeCarriersSelected = computed(() =>
  poeCarrierSelectionComplete(selectedPoeIds.value, selectedCarriersByPoe.value),
)
const selectedCarrierRoutes = computed(() =>
  selectedPoeIds.value.flatMap((poeId) =>
    (selectedCarriersByPoe.value[poeId] ?? []).map((carrierId) => ({ poeId, carrierId })),
  ),
)
const activeCarrierForCurrentPoe = computed(() =>
  activeCarrierByPoe.value[form.destinationId] ?? '',
)

function resolveConfiguredCarrierId(id: string, name: string): string {
  if (id && catalogs.carriers.some((carrier) => carrier.id === id)) return id
  const normalized = normalizeCatalogValue(name)
  return catalogs.carriers.find((carrier) =>
    normalizeCatalogValue(displayValue(carrier)) === normalized,
  )?.id ?? ''
}

type InlandRouteMemory = {
  carrierHaulage: boolean
  merchantHaulage: boolean
  lines: InlandRowMemory[]
}
// In-memory working copy belongs to the exact route/agent/services/customer,
// never to the carrier name alone. Keep it while navigating 6 ↔ 7 and POE tabs.
const inlandDraftMemory = ref<Record<string, InlandRouteMemory>>({})
let restoringInlandMemory = false
function rememberCurrentInland() {
  if (props.rateId || !multiCarrierSelectionMode.value || switchingPoeRoute.value || restoringInlandMemory) return
  const context = activeCostContextKey()
  const previous = inlandDraftMemory.value[context]
  inlandDraftMemory.value = {
    ...inlandDraftMemory.value,
    [context]: {
      carrierHaulage: form.carrierHaulage,
      merchantHaulage: form.merchantHaulage,
      lines: captureInlandRows(rateLines.value, line => haulageAssociation(line) !== null, previous?.lines),
    },
  }
}

function restoreCurrentInland() {
  if (props.rateId || !multiCarrierSelectionMode.value) return
  const saved = inlandDraftMemory.value[activeCostContextKey()]
  if (!saved) return
  restoringInlandMemory = true
  try {
    form.carrierHaulage = saved.carrierHaulage
    form.merchantHaulage = saved.merchantHaulage
    restoreInlandRows(
      rateLines.value, saved.lines,
      line => haulageAssociation(line) !== null,
      line => {
        const mode = haulageAssociation(line)
        return (mode === 'carrier' && form.carrierHaulage)
          || (mode === 'merchant' && form.merchantHaulage)
      },
    )
  } finally {
    restoringInlandMemory = false
  }
}

// Capture user-entered Inland price, currency, VAT and CostId even when the
// route tab is not changed immediately. A rebuild restores the saved values
// synchronously before these post-flush updates run.
watch(
  () => [
    form.carrierHaulage, form.merchantHaulage,
    rateLines.value
      .filter(line => haulageAssociation(line) !== null)
      .map(line => [
        line.costId ?? line.key, line.costAmount, line.saleAmount, line.included,
        line.currencyId, line.applyDestinationTax, line.destinationTaxRate, line.billToClient,
      ].join(':')).join('|'),
  ] as const,
  () => rememberCurrentInland(),
  { flush: 'post' },
)

function rememberCurrentCarrierDraft() {
  if (!multiCarrierSelectionMode.value) return
  rememberCurrentInland()
  const poeId = form.destinationId
  const carrierId = activeCarrierByPoe.value[poeId]
  if (!poeId || !carrierId || !(selectedCarriersByPoe.value[poeId] ?? []).includes(carrierId)) return
  const fields = Object.fromEntries(perPoeFieldNames.map((key) => [key, form[key]])) as PoeRouteDraft['fields']
  optionDrafts.value[carrierRouteKey(poeId, carrierId)] = {
    fields: { ...fields, carrierId },
    rates: [...availableRates.value],
    lines: copyPoeLines(rateLines.value),
    costs: [...costs.value],
    manualFreight: {
      poeId,
      comment: manualOceanFreightComment.value,
      savedId: manualOceanFreightSavedId.value,
      fingerprint: savedManualOceanFreightFingerprint.value,
    },
  }
}

function restoreManualOceanFreightOption(draft: PoeRouteDraft | undefined, poeId: string) {
  manualOceanFreightPoeId.value = draft?.manualFreight?.poeId || poeId
  manualOceanFreightComment.value = draft?.manualFreight?.comment ?? ''
  manualOceanFreightSavedId.value = draft?.manualFreight?.savedId ?? ''
  savedManualOceanFreightFingerprint.value = draft?.manualFreight?.fingerprint ?? ''
}

async function activateCarrierRoute(poeId: string, carrierId: string) {
  if (!multiCarrierSelectionMode.value || switchingPoeRoute.value || savingManualOceanFreight.value) return
  if (!(selectedCarriersByPoe.value[poeId] ?? []).includes(carrierId)) return
  if (poeId === form.destinationId && activeCarrierByPoe.value[poeId] === carrierId && form.carrierId === carrierId) return
  rememberCurrentCarrierDraft()
  if (poeId !== form.destinationId) await activatePoeRoute(poeId)
  switchingPoeRoute.value = true
  try {
    activeCarrierByPoe.value = { ...activeCarrierByPoe.value, [poeId]: carrierId }
    const draft = optionDrafts.value[carrierRouteKey(poeId, carrierId)]
    if (draft) {
      Object.assign(form, draft.fields, { manualAllInPresentation: draft.fields.manualAllInPresentation ?? null })
      rateLines.value = copyPoeLines(draft.lines)
      costs.value = reconcileActiveCostCatalog(draft.costs ?? [], allCosts.value)
      // A restored alternative has its own edited CostIds. Restore its context
      // marker as well; otherwise the next rebuild discards these user changes.
      if (draft.lines.length) {
        lastIncotermRateLinesContextKey.value = alternativeCostsLoaded.value[carrierRouteKey(poeId, carrierId)] ?? activeCostContextKey()
        lastIncotermRateLinesRouteKey.value = currentRateLineRouteKey()
      }
    } else {
      Object.assign(form, {
        carrierId, agentId: '', selectedImportRateId: '', manualRate: true,
        freightCost: 0, freightSale: 0, freeDays: 0, transitDays: 0,
        carrierRoute: '', carrierComments: '',
        merchantHaulage: false, carrierHaulage: false, manualAllInPresentation: null,
      })
      rateLines.value = []
      costs.value = []
      lastIncotermRateLinesContextKey.value = ''
      lastIncotermRateLinesRouteKey.value = ''
    }
    restoreManualOceanFreightOption(draft, poeId)
    // Restore the selected preapproved/preauthorized rate when available.
    // Only combinations without imported tariffs default to manual.
    form.carrierId = carrierId
    restoreFclBundleForOption?.(poeId, carrierId)
    await nextTickForPoe()
  } finally {
    switchingPoeRoute.value = false
  }
  // Switching tabs must hydrate the destination's catalog context, not reuse another POE's costs.
  restoreCurrentInland()
  await loadCostsForSelectedAlternative()
}

function setCurrentPoeCarrierIds(ids: string[]) {
  if (!multiCarrierSelectionMode.value || !form.destinationId) return
  const poeId = form.destinationId
  rememberCurrentCarrierDraft()
  const next = normalizePoeCarrierIds(ids, catalogs.carriers.map((item) => item.id))
  const previous = selectedCarriersByPoe.value[poeId] ?? []
  selectedCarriersByPoe.value = { ...selectedCarriersByPoe.value, [poeId]: next }
  for (const carrierId of previous.filter((id) => !next.includes(id))) {
    const key = carrierRouteKey(poeId, carrierId)
    delete optionDrafts.value[key]
    delete selectedBundleByOption.value[key]
  }
  const active = activeCarrierByPoe.value[poeId] ?? ''
  if (active && !next.includes(active)) {
    activeCarrierByPoe.value = { ...activeCarrierByPoe.value, [poeId]: '' }
    form.carrierId = ''
  }
  // Selecting navieras never navigates automatically or steals focus.
  // All selected carriers remain available when continuing to Screen 6.
}

function registerSelectedFclBundleOption(carrierId: string, bundleKey: string) {
  if (!multiCarrierSelectionMode.value || !carrierId || !form.destinationId) return
  const poeId = form.destinationId
  const previous = selectedCarriersByPoe.value[poeId] ?? []
  selectedCarriersByPoe.value = {
    ...selectedCarriersByPoe.value,
    [poeId]: previous.includes(carrierId) ? previous : [...previous, carrierId],
  }
  activeCarrierByPoe.value = { ...activeCarrierByPoe.value, [poeId]: carrierId }
  selectedBundleByOption.value = {
    ...selectedBundleByOption.value,
    [carrierRouteKey(poeId, carrierId)]: bundleKey,
  }
  form.carrierId = carrierId
  rememberCurrentCarrierDraft()
}

function isSelectedFclBundle(carrierId: string, carrierName: string, bundleKey: string): boolean {
  const configuredId = resolveConfiguredCarrierId(carrierId, carrierName)
  if (!configuredId) return false
  const route = carrierRouteKey(form.destinationId, configuredId)
  // Mark the exact chosen bundle, not every tariff belonging to a
  // preconfigured carrier. The carrier selection is not a freight selection.
  return selectedBundleByOption.value[route] === bundleKey
}

/** Select every available or manual carrier in one POE before moving on. */
async function advanceScreenFive() {
  if (!currentPoeCarrierIds.value.length) {
    toastStore.warning('Seleccione una naviera', 'Elija una o varias tarifas cargadas o navieras manuales para este POE.')
    return
  }
  if (loadingRates.value || switchingPoeRoute.value) return
  const nextPoeId = nextPoeInSelection(selectedPoeIds.value, form.destinationId)
  if (nextPoeId) {
    await activatePoeRoute(nextPoeId)
    return
  }
  await continueWithSelectedCarriers()
}

function currentRateLineRouteKey(): string {
  return JSON.stringify([
    form.originId, form.destinationId, form.podId, form.carrierId,
    form.agentId, shipmentModeForApi.value, form.clientId, form.crmClientKind,
  ])
}

// Quote flags, not catalog names, define the operational context for both reads and writes.
function quotationOperationalConditions(): string[] {
  const flags: string[] = []
  if (!ltlCargoMode.value && form.dangerousCargo) flags.push('DangerousCargo')
  if (!ltlCargoMode.value && form.overweight) flags.push('Overweight')
  if (form.merchantHaulage) flags.push('MerchantHaulage')
  if (form.carrierHaulage) flags.push('CarrierHaulage')
  const operational = form as typeof form & { emptyReturn?: boolean; electronicSeal?: boolean; portHandlingMode?: string }
  if (operational.emptyReturn) flags.push('EmptyReturn')
  if (operational.electronicSeal) flags.push('ElectronicSeal')
  if (form.modality !== 'Air' && operational.portHandlingMode) flags.push(operational.portHandlingMode)
  if (selectedIncotermCode.value === 'EXW') {
    for (const pickup of pickupLocations.value) {
      if (pickup.cargoCondition) flags.push(pickup.cargoCondition)
    }
  }
  return [...new Set(flags)].sort()
}

function activeCostContextKey(): string {
  // Sales belong to the CRM account, not merely the physical route. Never reuse
  // another customer's screen-7 quote lines from the alternative-cost cache.
  return [
    pricingCostContextKey({
      poeId: form.destinationId, podId: form.podId, carrierId: form.carrierId,
      agentId: form.agentId, polId: form.originId, incotermId: form.incotermId,
      shipmentMode: shipmentModeForApi.value, serviceIds: form.serviceIds,
    }),
    // Persisted quotation charges do not use live CRM preferential pricing.
    // Recovering/reselecting its CRM identity cannot invalidate a physical lookup.
    ...(props.rateId ? ['', ''] : [form.crmClientKind, form.clientId]),
    quotationOperationalConditions().join(','), lclDimensionalCbm.value,
    form.equipmentId, form.equipmentQuantity, form.cargoWeightKg, form.cargoPackages,
    form.cargoPallets, form.storageDays, JSON.stringify(cargoMeasurements.value),
  ].join('|')
}

async function loadCostsForSelectedAlternative(force = false) {
  if (props.rateId) return // Do not rehydrate an existing quote from its catalog.
  if (step.value !== 7 || !multiCarrierSelectionMode.value || switchingPoeRoute.value) return
  const key = carrierRouteKey(form.destinationId, form.carrierId)
  const context = activeCostContextKey()
  // A previous request can be marked loaded while another route/Incoterm watcher
  // has cleared the displayed lines. Never treat an empty P7 as a valid cache.
  const freightExpected = (number(form.freightCost) > 0 || number(form.freightSale) > 0)
    && !rateLines.value.some(line => line.costDetailType === 'Freight' && line.included)
  const missingCatalogLines = applicableConfiguredCosts().some(cost =>
    cost.costDetailType !== 'Freight'
    && visibleSections.value.includes(sectionForCost(cost))
    && !rateLines.value.some(line => line.costId === cost.id))
  if (!force && activeCatalogValidatedContexts.has(context)
    && alternativeCostsLoaded.value[key] === context
    && rateLines.value.length > 0 && !freightExpected && !missingCatalogLines) return
  loadingScreenSevenCosts.value = true
  const loaded = await loadApplicableCosts()
  // Do not cache failed requests or attach the response to another alternative.
  if (!loaded || key !== carrierRouteKey(form.destinationId, form.carrierId) || context !== activeCostContextKey()) {
    loadingScreenSevenCosts.value = false
    return
  }
  rebuildRateLines()
  syncHaulageOptionalLines()
  restoreCurrentInland()
  // A missing international freight must not silently pass as a complete P7.
  // In the normal wizard this row is produced from P6's actual cost/sale.
  ensureProviderFreightOnScreenSeven()
  alternativeCostsLoaded.value = { ...alternativeCostsLoaded.value, [key]: context }
  rememberCurrentCarrierDraft()
  loadingScreenSevenCosts.value = false
}

async function reloadCurrentAlternativeCosts() {
  // The explicit reload must also refresh Pricing's active catalog, not only
  // the narrower contextual endpoint.
  activeCatalogValidatedContexts.delete(activeCostContextKey())
  if (multiCarrierSelectionMode.value) {
    await loadCostsForSelectedAlternative(true)
  } else if (await loadApplicableCosts()) {
    rebuildRateLines()
  }
}

// Recover automatically if a carrier/POD draft watcher clears P7 after the
// costs request succeeded. Don't wait for a full page refresh, and don't
// overwrite already populated or persisted quotation lines.
let recoveringScreenSevenCosts = false
async function restoreMissingScreenSevenLines() {
  if (recoveringScreenSevenCosts || props.rateId || step.value !== 7
    || switchingPoeRoute.value || rateLines.value.length > 0) return
  recoveringScreenSevenCosts = true
  try {
    await reloadCurrentAlternativeCosts()
  } finally {
    recoveringScreenSevenCosts = false
  }
}
watch(
  () => [step.value, rateLines.value.length, switchingPoeRoute.value] as const,
  ([currentStep, lines, switching]) => {
    if (currentStep === 7 && !lines && !switching && !props.rateId) {
      void restoreMissingScreenSevenLines()
    }
  },
  { flush: 'post' },
)

// Use the exact, already-displayed P6 catalog when a late watcher/API response
// fails. Do not reprice and never use a different POE, carrier, CRM account or
// agent. A full active catalog and a saved per-route draft are required.
function screenSixHasValidCostSnapshot(context: string): boolean {
  if (step.value !== 6 || context !== activeCostContextKey()
    || customerPreferentialError.value || !allCosts.value.length) return false
  if (form.crmClientKind === 'account' && form.clientId
    && customerPreferentialAccountId.value !== form.clientId) return false
  const route = carrierRouteKey(form.destinationId, form.carrierId)
  const draft = optionDrafts.value[route]
  if (!draft || draft.fields.carrierId !== form.carrierId
    || draft.fields.agentId !== form.agentId || draft.fields.currencyId !== form.currencyId) return false
  const activeIds = new Set(allCosts.value.filter(cost => cost.isActive !== false).map(cost => cost.id))
  return (draft.costs ?? []).some(cost =>
    Boolean(cost.id) && activeIds.has(cost.id) && applicableCost(cost))
}

/** "Continue" means next carrier within the current screen, not skipping work. */
async function advanceSequentialWizard() {
  if (!multiCarrierSelectionMode.value) return next()
  if (switchingPoeRoute.value || loadingRates.value || loadingScreenSevenCosts.value) {
    toastStore.warning('Carga en curso', 'Termine de cargar la naviera y sus costos antes de avanzar.')
    return
  }
  if (step.value === 5) return advanceScreenFive()
  if (step.value !== 6 && step.value !== 7) return next()
  if (!validateRequiredFields() || !canNext.value) {
    toastStore.warning('Faltan datos para continuar',
      requiredStepIssues.value.map(issue => issue.label).join(', ') || 'Revise los campos de esta pantalla.')
    return
  }
  const screenSixContext = activeCostContextKey()
  rememberCurrentCarrierDraft()
  const nextRoute = nextCarrierRoute(selectedCarrierRoutes.value, form.destinationId, form.carrierId)
  if (nextRoute) {
    await activateCarrierRoute(nextRoute.poeId, nextRoute.carrierId)
    await loadCostsForSelectedAlternative()
    return
  }
  const first = selectedCarrierRoutes.value[0]
  if (!first) {
    toastStore.warning('Navieras sin configurar', 'Seleccione una alternativa POE–naviera válida.')
    return
  }
  await activateCarrierRoute(first.poeId, first.carrierId)
  if (step.value === 6) {
    loadingScreenSevenCosts.value = true
    // Do not show a partial P7 before Pricing has resolved BOTH the active
    // catalogue and route/carrier/agent matching charges.
    let ready = false
    try {
      // When Screen 6 already shows route-eligible and catalog-backed charges,
      // a second request must not block P7 or replace the user's inland draft.
      const sameRoute = screenSixContext === activeCostContextKey()
      const verifiedSnapshot = sameRoute && screenSixHasValidCostSnapshot(screenSixContext)
      ready = verifiedSnapshot || await loadApplicableCosts()
      // A newer watcher may supersede the request while P6 remains valid.
      // Fall back ONLY to the original, verified snapshot for this exact route.
      if (!ready && sameRoute) ready = screenSixHasValidCostSnapshot(screenSixContext)
    } finally {
      loadingScreenSevenCosts.value = false
    }
    if (!ready) {
      toastStore.warning('Costos no disponibles', 'No se puede abrir Pantalla 7 sin confirmar los costos. Reintente.')
      return
    }
    rebuildRateLines()
    syncHaulageOptionalLines()
    restoreCurrentInland()
    ensureProviderFreightOnScreenSeven()
    alternativeCostsLoaded.value = {
      ...alternativeCostsLoaded.value,
      [carrierRouteKey(form.destinationId, form.carrierId)]: activeCostContextKey(),
    }
    rememberCurrentCarrierDraft()
  }
  step.value += 1
  await loadCostsForSelectedAlternative()
}

async function previousSequentialWizard() {
  if (!multiCarrierSelectionMode.value) return previous()
  if (step.value === 5) {
    const previousPoe = selectedPoeIds.value[currentPoeIndex.value - 1]
    if (previousPoe) await activatePoeRoute(previousPoe)
    else goToStep(3)
    return
  }
  if (step.value === 6 || step.value === 7) {
    const route = selectedCarrierRoutes.value[selectedCarrierRouteIndex.value - 1]
    if (route) {
      await activateCarrierRoute(route.poeId, route.carrierId)
      await loadCostsForSelectedAlternative()
      return
    }
    const last = selectedCarrierRoutes.value[selectedCarrierRoutes.value.length - 1]
    step.value -= 1
    if (step.value === 5) {
      await activatePoeRoute(selectedPoeIds.value[selectedPoeIds.value.length - 1] ?? '')
    } else if (last) {
      await activateCarrierRoute(last.poeId, last.carrierId)
    }
    return
  }
  if (step.value === 8) {
    step.value = 7
    const last = selectedCarrierRoutes.value[selectedCarrierRoutes.value.length - 1]
    if (last) await activateCarrierRoute(last.poeId, last.carrierId)
    await loadCostsForSelectedAlternative()
    return
  }
  previous()
}

async function continueWithSelectedCarriers() {
  if (!multiCarrierSelectionMode.value || !allPoeCarriersSelected.value) {
    toastStore.warning('Faltan navieras', 'Seleccione al menos una naviera en cada POE antes de ir a Proveedor.')
    return
  }
  rememberCurrentCarrierDraft()
  const first = selectedCarrierRoutes.value[0]
  if (!first) return
  await activateCarrierRoute(first.poeId, first.carrierId)
  if (form.destinationId !== first.poeId || form.carrierId !== first.carrierId) {
    toastStore.warning('Ruta no activa', 'Seleccione nuevamente la primera opción POE–naviera.')
    return
  }
  step.value = 6
}

function rememberActivePoe() {
  rememberCurrentCarrierDraft()
  const id = form.destinationId
  if (!id || !selectedPoeIds.value.includes(id)) return
  const fields = Object.fromEntries(perPoeFieldNames.map((key) => [key, form[key]])) as PoeRouteDraft['fields']
  poeRouteDrafts.value[id] = {
    fields,
    rates: [...availableRates.value],
    lines: copyPoeLines(rateLines.value),
    costs: [...costs.value],
  }
}

async function activatePoeRoute(destinationId: string) {
  if (savingManualOceanFreight.value) return
  // A pending preapproved-rate lookup must finish before changing tabs: the
  // legacy Panama quotation resolver also shares availableRates state.
  if (loadingRates.value && !multiCarrierSelectionMode.value) return
  if (form.destinationId === destinationId
      || (destinationId && !selectedPoeIds.value.includes(destinationId))) return
  rememberActivePoe()
  ++approvedRatesSearchSequence
  const cached = poeRouteDrafts.value[destinationId]
  switchingPoeRoute.value = true
  form.destinationId = destinationId
  availableRates.value = cached ? [...cached.rates] : []
  rateLines.value = cached ? copyPoeLines(cached.lines) : []
  costs.value = cached ? reconcileActiveCostCatalog(cached.costs ?? [], allCosts.value) : []
  if (cached) {
    Object.assign(form, cached.fields, { manualAllInPresentation: cached.fields.manualAllInPresentation ?? null })
  } else {
    Object.assign(form, {
      selectedImportRateId: '', manualRate: false, carrierId: '',
      freightCost: 0, freightSale: 0, freeDays: 0, transitDays: 0,
      carrierRoute: '', carrierComments: '',
      merchantHaulage: false, carrierHaulage: false, manualAllInPresentation: null,
    })
  }
  // POE tabs restore their last active carrier without overwriting other navieras.
  if (multiCarrierSelectionMode.value && destinationId) {
    const selectedCarrier = activeCarrierByPoe.value[destinationId]
      || (selectedCarriersByPoe.value[destinationId] ?? [])[0] || ''
    const selectedDraft = optionDrafts.value[carrierRouteKey(destinationId, selectedCarrier)]
    if (selectedDraft) {
      Object.assign(form, selectedDraft.fields, { manualAllInPresentation: selectedDraft.fields.manualAllInPresentation ?? null })
      rateLines.value = copyPoeLines(selectedDraft.lines)
      costs.value = reconcileActiveCostCatalog(selectedDraft.costs ?? [], allCosts.value)
      if (selectedDraft.lines.length) {
        lastIncotermRateLinesContextKey.value = alternativeCostsLoaded.value[carrierRouteKey(destinationId, selectedCarrier)] ?? activeCostContextKey()
        lastIncotermRateLinesRouteKey.value = currentRateLineRouteKey()
      }
    } else if (selectedCarrier) form.carrierId = selectedCarrier
    restoreManualOceanFreightOption(selectedDraft, destinationId)
    restoreFclBundleForOption?.(destinationId, selectedCarrier)
  }
  await nextTickForPoe() // watchers must not recalculate another POE's edited lines
  restoreCurrentInland()
  switchingPoeRoute.value = false
  if (!cached && destinationId && step.value > 5 && !multiCarrierSelectionMode.value) step.value = 5
  if (!cached && destinationId && step.value === 5) await searchApprovedRates()
}

function setSelectedPoeIds(values: string[]) {
  const selection = normalizePoeSelection(
    values,
    form.destinationId,
    [...destinationOptions.value.map((item) => item.value), ...selectedPoeIds.value],
  )
  selectedPoeIds.value = selection.ids
  for (const id of Object.keys(selectedCarriersByPoe.value)) {
    if (selection.ids.includes(id)) continue
    for (const carrierId of selectedCarriersByPoe.value[id] ?? []) {
      delete optionDrafts.value[carrierRouteKey(id, carrierId)]
      delete selectedBundleByOption.value[carrierRouteKey(id, carrierId)]
    }
    delete selectedCarriersByPoe.value[id]
    delete activeCarrierByPoe.value[id]
  }
  for (const id of Object.keys(poeRouteDrafts.value)) {
    if (!selection.ids.includes(id)) delete poeRouteDrafts.value[id]
  }
  if (form.destinationId !== selection.activeId) void activatePoeRoute(selection.activeId)
}

const pickupLocations = ref<RatePickupLocationDto[]>([])
const pickupCargoCondition = ref<PickupCargoCondition | ''>('')
const editingPickupIndex = ref<number | null>(null)
const pickupCargoConditionOptions: Array<{ label: string; value: PickupCargoCondition }> = [
  { label: 'Carga fiscal', value: 'FiscalCargo' },
  { label: 'Carga nacionalizada', value: 'NationalizedCargo' },
]

const stepTitles = [
  'Modalidad',
  'Embarque',
  'Ruta y equipo',
  'Carga',
  'Tarifa',
  'Proveedor',
  'Líneas',
  'Borrador',
]
const visibleStepTitles = computed(() => props.viewOnly ? [...stepTitles, 'Vista completa'] : stepTitles)
const maxStep = computed(() => visibleStepTitles.value.length)
const currentCommercialStatus = computed(() => editingRate.value?.status ?? '')
const isSavedDraft = computed(() => currentCommercialStatus.value === 'Draft')
const canEditDraft = computed(() => isSavedDraft.value && !isDiscardedSavedAlternative.value
  && authStore.hasScope(PRICING_SCOPES.granularCoreRates.edit))
const pricingStepHints = [
  'Selecciona el transporte',
  'Tipo de carga',
  'Incoterm, ruta y equipo',
  'Mercancía y cantidades',
  'Tarifas disponibles',
  'Naviera, agente y flete',
  'Costos y precios',
  'Resumen de la cotización',
  'Consulta completa',
]
const pricingNavigationSteps = computed(() => visibleStepTitles.value.map((label, index) => ({
  id: index + 1,
  label,
  hint: pricingStepHints[index] ?? '',
})))

const currentRateType = computed<RateType>(() =>
  editingRate.value?.rateType === 'Tariff' || form.rateType === 'Tariff' ? 'Tariff' : 'Spot',
)
const isMasterTariff = computed(() =>
  currentRateType.value === 'Tariff'
    && String(editingRate.value?.clientName ?? form.clientName ?? '').toLocaleUpperCase().includes('TARIFARIO'),
)
const isClientTariff = computed(() =>
  currentRateType.value === 'Tariff' && !isMasterTariff.value,
)
const commercialRateTypeLabel = computed(() =>
  isMasterTariff.value
    ? 'TARIFARIO · MAESTRO'
    : isClientTariff.value
      ? 'TARIFA'
      : 'SPOT',
)
const canUpdateRateStatus = computed(() => authStore.hasScope(PRICING_SCOPES.rates.update))
const canApproveLowMargin = computed(() => authStore.hasScope(PRICING_SCOPES.rates.approveLowMargin))
// Pending legacy display labels are not actual IDTRA identifiers.
function isIdtraPending(value: string | null | undefined): boolean {
  const normalized = String(value ?? '').trim().toLowerCase()
  return !normalized || /^(pendiente(?: de asignar)?|sin idtra|sin asignar|no asignado|n\/a)$/.test(normalized)
}
const canApproveCurrentRate = computed(() =>
  canApproveLowMargin.value && (
    savedGroupRates.value.some(rate => rate.status === 'PendingApproval' && rate.requiredApproval)
    || (editingRate.value?.status === 'PendingApproval' && Boolean(editingRate.value?.requiredApproval))
  ),
)
const canOpenApprovedRate = computed(() =>
  canUpdateRateStatus.value && currentCommercialStatus.value === 'ApprovedByManagement',
)
const canDownloadCurrentQuote = computed(() => {
  const rate = editingRate.value
  return Boolean(
    rate
    && !rate.requiredApproval
    && !['Draft', 'PendingApproval', 'RejectedByManagement'].includes(rate.status)
    && !savedGroupRates.value.some(option => option.requiredApproval
      || ['Draft', 'PendingApproval', 'RejectedByManagement'].includes(option.status)),
  )
})
const canMarkSent = computed(() =>
  !isDiscardedSavedAlternative.value && canUpdateRateStatus.value
  && !isMasterTariff.value
  && editingRate.value?.requiredApproval !== true
  && ['Open', 'ApprovedByManagement'].includes(currentCommercialStatus.value),
)
const canResendPendingReapproval = computed(() =>
  canUpdateRateStatus.value
  && !isMasterTariff.value
  && editingRate.value?.pendingReapproval === true
  && editingRate.value.requiredApproval !== true
  && currentCommercialStatus.value === 'Sent',
)
const canAcceptOrReject = computed(() => {
  if (isMasterTariff.value || isDiscardedSavedAlternative.value) return false

  const status = currentCommercialStatus.value
  const regularDecision =
    (authStore.hasScope(PRICING_SCOPES.granularConditionalLcl.rateStatus) || authStore.hasScope(PRICING_SCOPES.granularConditionalLcl.clientDecision)) && ['Sent', 'RequestedByClient', 'Expired'].includes(status)
  const operationsReapproval = editingRate.value?.pendingReapproval &&
    (editingRate.value.reapprovalReason === 'Solicitado por operativo' || Boolean(router.currentRoute.value.query.operationsReview))
  const privilegedDecision = canApproveLowMargin.value &&
    (operationsReapproval ? ['Sent', 'RequestedByClient', 'Expired'] : ['Open', 'Sent', 'RequestedByClient', 'Expired']).includes(status)

  return regularDecision || privilegedDecision
})
const canLinkAnotherQuote = computed(() =>
  Boolean(editingRate.value && !isMasterTariff.value && !isDiscardedSavedAlternative.value)
  && (canUpdateRateStatus.value || canApproveLowMargin.value)
  && ['Open', 'Sent', 'RequestedByClient', 'Expired', 'RejectedByClient', 'Closed', 'QUOVinculada']
    .includes(currentCommercialStatus.value),
)
// Al duplicar una FCL la tarifa aún no existe. El botón actúa sobre la QUO original.
const linkedQuoteDuplicateSourceId = computed(() => {
  const query = router.currentRoute.value.query
  return !props.rateId && query.duplicateReview === '1' && typeof query.duplicateFrom === 'string'
    ? query.duplicateFrom : ''
})
const canLinkDuplicateSource = computed(() => Boolean(linkedQuoteDuplicateSourceId.value)
  && (canUpdateRateStatus.value || canApproveLowMargin.value))
const canCancelAccepted = computed(() =>
  canUpdateRateStatus.value
  && !isMasterTariff.value
  && currentCommercialStatus.value === 'AcceptedByClient',
)

const modalityOptions: Array<{ value: Modality; label: string; caption: string }> = [
  { value: 'Maritime', label: 'Marítimo', caption: 'FCL y LCL' },
  { value: 'Air', label: 'Aéreo', caption: 'Carga aérea LCL' },
  { value: 'Land', label: 'Terrestre', caption: 'FTL y LTL' },
  { value: 'Multimodal', label: 'Multimodal', caption: 'Marítimo + terrestre' },
]

const nearbyOriginCopy = computed(() => {
  if (form.modality === 'Air') {
    return {
      title: 'Aeropuertos más cercanos a la recolección',
      description: 'La IA busca aeropuertos reales aptos para carga aérea dentro de 500 km desde el pin EXW. El catálogo de orígenes solo se usa para ofrecer cambio rápido cuando existe una coincidencia.',
      action: 'Buscar aeropuertos cercanos',
      badge: 'Aeropuerto cercano',
      defaultReason: 'Aeropuerto recomendado por cercanía y viabilidad logística desde la recolección.',
      emptyTitle: 'Sin aeropuertos encontrados',
      emptyDescription: 'La búsqueda geográfica no encontró un aeropuerto verificable dentro de 500 km del punto marcado.',
      unavailableTitle: 'Búsqueda de aeropuertos no disponible',
      unavailableDescription: 'No fue posible consultar los aeropuertos cercanos en este momento. Inténtelo nuevamente.',
    }
  }

  if (form.modality === 'Land') {
    return {
      title: 'Puntos logísticos cercanos a la recolección',
      description: 'La IA busca terminales o nodos logísticos terrestres dentro de 500 km desde el pin EXW.',
      action: 'Buscar puntos cercanos',
      badge: 'Punto cercano',
      defaultReason: 'Punto logístico recomendado por cercanía desde la recolección.',
      emptyTitle: 'Sin puntos logísticos encontrados',
      emptyDescription: 'La búsqueda geográfica no encontró un nodo logístico terrestre verificable dentro de 500 km del punto marcado.',
      unavailableTitle: 'Búsqueda terrestre no disponible',
      unavailableDescription: 'No fue posible consultar puntos logísticos terrestres cercanos en este momento. Inténtelo nuevamente.',
    }
  }

  return {
    title: 'Puertos marítimos de carga internacional más cercanos',
    description: 'La IA busca exclusivamente puertos marítimos comerciales que operen carga internacional dentro de 500 km desde el pin EXW: contenedores, carga general, graneles, RoRo de carga o terminales tanker. No muestra marinas, pesca, ferris o terminales solo de pasajeros, cruceros ni muelles locales.',
    action: 'Buscar puertos de carga cercanos',
    badge: 'Puerto de carga internacional',
    defaultReason: 'Puerto marítimo de carga internacional recomendado por cercanía y viabilidad logística desde la recolección.',
    emptyTitle: 'Sin puertos de carga internacional encontrados',
    emptyDescription: 'La búsqueda no encontró un puerto marítimo de carga internacional verificable dentro de 500 km del punto marcado.',
    unavailableTitle: 'Búsqueda de puertos no disponible',
    unavailableDescription: 'No fue posible consultar los puertos marítimos de carga internacional cercanos en este momento. Inténtelo nuevamente.',
  }
})

const allowedShipmentModes: Record<Modality, string[]> = {
  Maritime: ['FCL', 'LCL'],
  Air: ['LCL'],
  Land: ['FTL', 'LTL'],
  Multimodal: ['FCL', 'LCL'],
}

const sectionOrder: RateSection[] = [
  'pickup_origin',
  'origin_charges',
  'international_freight',
  'destination_charges',
  'delivery_destination',
]

const kindLabels: Record<string, string> = {
  'dry-van': 'Dry Van',
  'high-cube': 'High Cube',
  'open-top': 'Open Top',
  'open-side': 'Open Side',
  tank: 'Tank',
  'flat-rack': 'Flat Rack',
  nor: 'NOR',
  reefer: 'Reefer',
}

function metadata(item?: CatalogItemSelectDto | null): CatalogMetadata | null {
  if (!item?.metadataJson) return null
  try {
    return JSON.parse(item.metadataJson) as CatalogMetadata
  } catch {
    return null
  }
}

function displayValue(item?: CatalogItemSelectDto | null) {
  return item ? String(item.value ?? '').trim() : ''
}

function detailCurrencyValue(detail: { currencyId: string; currencyName: string; currencyCode: string }) {
  return pricingCurrencyValue(
    displayValue(findById(catalogs.currencies, detail.currencyId)),
    detail.currencyName,
  )
}

// MultiQUO headers and saved lines display the same catalog Value as the selectors.
// CurrencyCode is an internal identifier, not a currency to pass into Intl.NumberFormat.
function savedRateCurrencyValue(rate: Pick<RateDto, 'currencyId' | 'currencyName'>) {
  return pricingCurrencyValue(
    displayValue(findById(catalogs.currencies, rate.currencyId)),
    rate.currencyName,
  )
}

function normalizeCatalogValue(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/\b(puerto|port|de|del|of|the)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function valueTokens(value: string) {
  return normalizeCatalogValue(value)
    .split(' ')
    .filter((token) => token.length > 1)
}

function valueMatchScore(leftValue: string, rightValue: string) {
  const left = new Set(valueTokens(leftValue))
  const right = new Set(valueTokens(rightValue))
  if (!left.size || !right.size) return 0

  let intersection = 0
  left.forEach((token) => {
    if (right.has(token)) intersection += 1
  })

  return intersection / Math.min(left.size, right.size)
}

function findById(items: CatalogItemSelectDto[], id: string) {
  return items.find((item) => item.id === id) ?? null
}

function findEquivalentValue(items: CatalogItemSelectDto[], sourceValue?: string | null) {
  const source = String(sourceValue ?? '').trim()
  const normalizedSource = normalizeCatalogValue(source)
  if (!normalizedSource) return null

  const exact = items.filter(
    (item) => normalizeCatalogValue(displayValue(item)) === normalizedSource,
  )
  if (exact.length === 1) return exact[0]

  const scored = items
    .map((item) => ({ item, score: valueMatchScore(displayValue(item), source) }))
    .filter((candidate) => candidate.score >= 0.75)
    .sort((a, b) => b.score - a.score)

  const best = scored[0]
  if (!best) return null
  const second = scored[1]
  if (second && best.score === second.score) return null
  return best.item
}

function findEquivalent(items: CatalogItemSelectDto[], source?: CatalogItemSelectDto | null) {
  return findEquivalentValue(items, displayValue(source))
}

function todayIso() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

function addDaysIso(value: string, days: number) {
  const date = new Date(`${value}T12:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function number(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function normalizeBillToClient(value?: string | null) {
  const normalized = String(value ?? '').trim()
  return normalized || null
}

function applyBillToBatch(group: { key: string; lines: RateLine[] }) {
  const billToClient = normalizeBillToClient(billToBatchByGroup.value[group.key])
  group.lines.forEach((line) => {
    line.billToClient = billToClient
  })
}

function distanceKm(fromLatitude: number, fromLongitude: number, toLatitude: number, toLongitude: number) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  const latitudeDelta = radians(toLatitude - fromLatitude)
  const longitudeDelta = radians(toLongitude - fromLongitude)
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(fromLatitude)) * Math.cos(radians(toLatitude)) * Math.sin(longitudeDelta / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function modalityIcon(value: Modality) {
  if (value === 'Maritime') return Ship
  if (value === 'Air') return Plane
  if (value === 'Land') return Truck
  return Waypoints
}

function shipmentLabel(value: string, modality: Modality) {
  const normalized = value.toUpperCase()
  if (modality === 'Maritime' && normalized === 'LCL') return 'LCL · Coloading / Propio'
  if (modality === 'Multimodal' && normalized === 'LCL') return 'LCL · Consolidado propio'
  return normalized
}

function sectionLabel(section: RateSection) {
  return ({
    pickup_origin: 'Recolecta',
    origin_charges: 'Cargos en Origen',
    international_freight: 'Flete Internacional',
    destination_charges: 'Cargos en Destino',
    delivery_destination: 'Entrega',
  } as Record<RateSection, string>)[section]
}

function isCostaRica(item?: CatalogItemSelectDto | null) {
  if (!item) return false
  const meta = metadata(item)
  if (meta?.countryCode?.toUpperCase() === 'CR') return true

  const code = String(item.code ?? '').trim().toUpperCase()
  if (code === 'CR' || /^CR[A-Z0-9]{3}$/.test(code)) return true

  const text = normalizeCatalogValue([displayValue(item), item.label, item.code, item.slug].filter(Boolean).join(' '))
  return text.includes('costa rica') || text.includes('costarica')
}

function catalogSearchText(item: CatalogItemSelectDto) {
  return displayValue(item)
}

const shipmentModeOptions = computed(() => {
  if (!form.modality) return []
  const allowed = allowedShipmentModes[form.modality]
  const configured = catalogs.shipmentModes
    .filter((item) => allowed.includes(displayValue(item).toUpperCase()))
    .map((item) => {
      const value = displayValue(item).toUpperCase()
      return {
        value,
        label: shipmentLabel(value, form.modality as Modality),
      }
    })
  return configured.length
    ? configured
    : allowed.map((value) => ({ value, label: shipmentLabel(value, form.modality as Modality) }))
})

const equipmentSource = computed(() => {
  const modality = String(form.modality)
  if (!modality) return []

  if (modality === 'Land') {
    return catalogs.landEquipmentSizes.filter((item) => {
      const meta = metadata(item)
      if (meta?.modality && meta.modality.toLocaleLowerCase() !== 'land') return false

      if (meta?.shipmentModes?.length && form.shipmentMode) {
        const currentMode = form.shipmentMode.toUpperCase()
        return meta.shipmentModes.some(
          (value) => String(value).trim().toUpperCase() === currentMode,
        )
      }

      return true
    })
  }

  return catalogs.containers.filter((item) => {
    const meta = metadata(item)
    const normalizedModality = modality.toLocaleLowerCase()

    if (modality === 'Air') {
      const modes = [...(meta?.modalities ?? []), ...(meta?.shipmentModes ?? [])]
      return modes.some(value => /^(air|airconsol|aereo|aereoconsol)$/.test(normalizeCatalogValue(value).replace(/[\s_-]+/g, '')))
        || (!modes.length && /\b(loose|pallet|uld|carga suelta|tarima aerea)\b/.test(
          normalizeCatalogValue([item.code, item.slug, item.label, displayValue(item)].join(' ')),
        ))
    }

    if (meta?.modalities?.length) {
      return meta.modalities.some(
        (value) => String(value).trim().toLocaleLowerCase() === normalizedModality,
      )
    }

    if (meta?.shipmentModes?.length && form.shipmentMode) {
      const currentMode = form.shipmentMode.toUpperCase()
      if (meta.shipmentModes.some((value) => String(value).trim().toUpperCase() === currentMode)) {
        return true
      }
    }

    return true
  })
})

// land-equipment-sizes already contains the selectable FTL furgones.
const equipmentHasSizes = computed(() =>
  form.modality !== 'Land' && form.modality !== 'Air' && equipmentSource.value.some((item) => Boolean(metadata(item)?.size)),
)

const equipmentSizeOptions = computed(() => {
  const availableSizes = new Set(
    equipmentSource.value
      .map((item) => metadata(item)?.size?.trim())
      .filter((value): value is string => Boolean(value)),
  )

  if (form.modality === 'Land' && catalogs.landEquipmentSizes.length) {
    return catalogs.landEquipmentSizes
      .filter((item) => availableSizes.has(displayValue(item)))
      .map((item) => ({ value: displayValue(item), label: item.label || `${displayValue(item)} pies` }))
  }

  return [...availableSizes]
    .sort((a, b) => number(a) - number(b))
    .map((size) => ({ value: size, label: size }))
})

const equipmentTypeOptions = computed(() => {
  if (!equipmentHasSizes.value) {
    return equipmentSource.value.map((item) => ({ value: item.id, label: item.label || displayValue(item) }))
  }

  if (!form.equipmentSize) return []

  const availableKinds = new Set(
    equipmentSource.value
      .filter((item) => metadata(item)?.size === form.equipmentSize)
      .map((item) => metadata(item)?.kind?.trim())
      .filter((value): value is string => Boolean(value)),
  )

  if (form.modality === 'Land' && catalogs.landEquipmentKinds.length) {
    const configured = catalogs.landEquipmentKinds
      .filter((item) => availableKinds.has(item.slug))
      .map((item) => ({ value: item.slug, label: item.label || displayValue(item) }))

    if (configured.length) return configured
  }

  return [...availableKinds].map((kind) => ({
    value: kind,
    label: kindLabels[kind] ?? kind.replaceAll('-', ' '),
  }))
})

const selectedOrigin = computed(() => findById(catalogs.pol, form.originId))
const isMiamiLcl = computed(() => {
  if (shipmentModeForApi.value !== 'Lcl') return false
  const origin = selectedOrigin.value
  return Boolean(origin && /\bmiami\b/i.test(
    [origin.value, origin.label, origin.slug, origin.code].filter(Boolean).join(' '),
  ))
})

const selectedDestination = computed(() => findById(catalogs.poe, form.destinationId))
const multimodalAllInPresentation = computed(() => form.manualAllInPresentation ?? shouldUseFclPanamaCostaRicaAllIn({
  modality: form.modality,
  shipmentMode: shipmentModeForApi.value,
  poe: selectedDestination.value,
  pod: findById(catalogs.pod, form.podId),
}))
const selectedPod = computed(() => findById(catalogs.pod, form.podId))
const selectedEquipment = computed(() => findById(equipmentSource.value, form.equipmentId))
const selectedIncoterm = computed(() => findById(catalogs.incoterms, form.incotermId))
const selectedIncotermCode = computed(() => normalizeIncotermCode(
  selectedIncoterm.value?.code,
  [displayValue(selectedIncoterm.value), selectedIncoterm.value?.label].filter(Boolean).join(' '),
))
const selectedWarehouse = computed(() => findById(catalogs.warehouses, form.warehouseId))
const maritimeIncotermIncompatible = computed(() =>
  (form.modality === 'Air' || form.modality === 'Land')
  && isMaritimeOnlyIncoterm(selectedIncotermCode.value))

function normalizedWarehouseContactModes(contact: WarehouseContactDirectoryEntry) {
  return [...new Set([...(contact.shipmentModes ?? []), ...(contact.modalities ?? [])]
    .map((value) => String(value ?? '').trim().toUpperCase())
    .filter(Boolean))]
}

const selectedWarehouseContacts = computed<WarehouseContactDirectoryEntry[] | null>(() => {
  const directory = metadata(selectedWarehouse.value)?.contactDirectory
  if (!Array.isArray(directory)) return null

  const active = directory.filter((contact) => contact && contact.isActive !== false)
  const currentMode = form.shipmentMode.trim().toUpperCase()
  if (!currentMode) {
    return [...active].sort((left, right) => Number(right.isPrimary === true) - Number(left.isPrimary === true))
  }

  const eligible = active.filter((contact) => {
    const modes = normalizedWarehouseContactModes(contact)
    return modes.length === 0 || modes.includes(currentMode)
  })

  // Cuando existen contactos específicos para la modalidad actual, no mezclar
  // contactos genéricos ni registros legacy configurados simultáneamente FCL/LCL.
  const specific = eligible.filter((contact) => {
    const modes = normalizedWarehouseContactModes(contact)
    return modes.length > 0 && modes.includes(currentMode) && modes.every((mode) => mode === currentMode)
  })

  const resolved = specific.length ? specific : eligible
  return [...resolved].sort((left, right) => Number(right.isPrimary === true) - Number(left.isPrimary === true))
})

function warehouseContactDisplay(
  field: 'name' | 'email' | 'phone',
  legacyField: 'contacts' | 'email' | 'phone',
) {
  const meta = metadata(selectedWarehouse.value)
  const directory = selectedWarehouseContacts.value

  if (directory === null) return String(meta?.[legacyField] ?? '').trim()

  return [...new Set(directory
    .map((contact) => String(contact[field] ?? '').trim())
    .filter(Boolean))].join(' / ')
}

const selectedWarehouseContactNames = computed(() => warehouseContactDisplay('name', 'contacts'))
const selectedWarehouseContactEmails = computed(() => warehouseContactDisplay('email', 'email'))
const selectedWarehouseContactPhones = computed(() => warehouseContactDisplay('phone', 'phone'))

function metadataNumber(item: CatalogItemSelectDto | null | undefined, ...keys: Array<keyof CatalogMetadata>) {
  const meta = metadata(item)
  for (const key of keys) {
    const raw = meta?.[key]
    if (raw === null || raw === undefined || raw === '') continue
    const parsed = Number(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function warehouseAddress(item: CatalogItemSelectDto | null | undefined) {
  const meta = metadata(item)
  const configuredAddress = String(meta?.address ?? '').trim()
  if (configuredAddress) return configuredAddress
  // A country-only WHS is valid for FCA, but its name is not a street address.
  if (meta?.countryCode || meta?.isGeneric === true) return ''
  return String(displayValue(item) ?? item?.label ?? '').trim()
}

function resolvePersistedWarehouseId(rate: RateDto) {
  const persistedId = String(rate.warehouseId ?? '').trim()
  if (persistedId && catalogs.warehouses.some((warehouse) => warehouse.id === persistedId)) {
    return persistedId
  }

  const persistedAddress = normalizeCatalogValue(String(rate.pickupAddress ?? ''))
  if (persistedAddress) {
    const byAddress = catalogs.warehouses.find(
      (warehouse) => normalizeCatalogValue(warehouseAddress(warehouse)) === persistedAddress,
    )
    if (byAddress) return byAddress.id
  }

  const latitude = Number(rate.pickupLatitude)
  const longitude = Number(rate.pickupLongitude)
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    const byCoordinates = catalogs.warehouses.find((warehouse) => {
      const warehouseLatitude = metadataNumber(warehouse, 'latitude', 'lat')
      const warehouseLongitude = metadataNumber(warehouse, 'longitude', 'lng')
      return warehouseLatitude != null
        && warehouseLongitude != null
        && Math.abs(warehouseLatitude - latitude) <= 0.0001
        && Math.abs(warehouseLongitude - longitude) <= 0.0001
    })
    if (byCoordinates) return byCoordinates.id
  }

  return ''
}

const pickupCoordinates = computed(() => {
  if (form.pickupLatitude == null || form.pickupLongitude == null) return null
  return { latitude: form.pickupLatitude, longitude: form.pickupLongitude }
})
const primaryExwPickup = computed(() => pickupLocations.value[0] ?? null)

function pickupCargoConditionLabel(value?: PickupCargoCondition | null) {
  if (value === 'FiscalCargo') return 'Carga fiscal'
  if (value === 'NationalizedCargo') return 'Carga nacionalizada'
  return 'Sin clasificar'
}

function pickupLocationsPayload() {
  return pickupLocations.value.map((location) => ({
    address: location.address.trim(),
    latitude: location.latitude ?? null,
    longitude: location.longitude ?? null,
    cargoCondition: location.cargoCondition ?? null,
  }))
}

function resetPickupEditor() {
  editingPickupIndex.value = null
  pickupCargoCondition.value = ''
  form.pickupAddress = ''
  form.pickupLatitude = null
  form.pickupLongitude = null
  nearestPortRecommendations.value = []
}

function savePickupLocation() {
  if (props.sellerRequestMode && !pickupCargoCondition.value) {
    toastStore.warning('Condición de carga obligatoria', 'Seleccione carga fiscal o nacionalizada en cada recolecta.')
    return
  }
  const address = form.pickupAddress.trim()
  if (!address) {
    toastStore.warning('Dirección requerida', 'Indique la dirección de esta recolecta.')
    return
  }
  const pickup: RatePickupLocationDto = {
    address,
    latitude: form.pickupLatitude,
    longitude: form.pickupLongitude,
    cargoCondition: pickupCargoCondition.value || null,
  }

  if (editingPickupIndex.value == null) pickupLocations.value.push(pickup)
  else pickupLocations.value.splice(editingPickupIndex.value, 1, pickup)
  if (props.sellerRequestMode) form.cargoCondition = pickupLocations.value[0]?.cargoCondition ?? ''
  resetPickupEditor()
}

function editPickupLocation(index: number) {
  const pickup = pickupLocations.value[index]
  if (!pickup) return
  editingPickupIndex.value = index
  form.pickupAddress = pickup.address
  form.pickupLatitude = pickup.latitude ?? null
  form.pickupLongitude = pickup.longitude ?? null
  pickupCargoCondition.value = pickup.cargoCondition ?? ''
  nearestPortRecommendations.value = []
}

function removePickupLocation(index: number) {
  pickupLocations.value.splice(index, 1)
  if (props.sellerRequestMode) form.cargoCondition = pickupLocations.value[0]?.cargoCondition ?? ''
  if (editingPickupIndex.value === index) resetPickupEditor()
  else if (editingPickupIndex.value != null && editingPickupIndex.value > index) editingPickupIndex.value -= 1
}
const warehouseMapMarkers = computed(() =>
  catalogs.warehouses.flatMap((warehouse) => {
    let latitude = metadataNumber(warehouse, 'latitude', 'lat')
    let longitude = metadataNumber(warehouse, 'longitude', 'lng')

    if (warehouse.id === form.warehouseId) {
      latitude ??= form.pickupLatitude
      longitude ??= form.pickupLongitude
    }

    if (latitude == null || longitude == null) return []
    return [{
      id: warehouse.id,
      label: `WHS · ${warehouse.label || displayValue(warehouse) || warehouse.code}`,
      latitude,
      longitude,
      selected: warehouse.id === form.warehouseId,
    }]
  }),
)
const exwLocationReady = computed(() =>
  selectedIncotermCode.value !== 'EXW' ||
  ((props.viewOnly || Boolean(requiredExwPickupService.value)) && pickupLocations.value.length > 0 && !form.pickupAddress.trim()),
)
const showFcaWarehouseEditor = computed(() => selectedIncotermCode.value === 'FCA')
const fcaLocationReady = computed(() =>
  selectedIncotermCode.value !== 'FCA' ||
  (catalogs.warehouses.length
    ? Boolean(selectedWarehouse.value)
    : Boolean(form.pickupAddress.trim())),
)
const selectedServices = computed(() => catalogs.services.filter((item) => form.serviceIds.includes(item.id)))
function isCrcCustomsService(service: CatalogItemSelectDto) {
  if (String(service.code ?? '').trim().toUpperCase() === 'CUSTOMS_CR') return true
  const name = normalizeCatalogValue(
    [displayValue(service), service.label, service.slug].filter(Boolean).join(' '),
  )
  return name.includes('agencia aduanas crc')
    || name.includes('agencia aduanal crc')
    || name.includes('servicio aduanas crc')
    || name.includes('aduanas costa rica')
}
const selectedCrcCustomsService = computed(
  () => selectedServices.value.find(isCrcCustomsService) ?? null,
)

// Keep customs line helpers outside loadApplicableCosts: the FTL Vite transform
// replaces that entire loader and would otherwise erase these definitions.
function isCrcCustomsLine(line: RateLine, serviceId: string) {
  if (line.section !== 'destination_charges' || line.costDetailType === 'Freight') return false
  if (line.serviceIds?.includes(serviceId)) return true

  const name = normalizeCatalogValue(line.name)
  // A manually entered "TRÁMITE DE ADUANAS" is the same selected CRC service,
  // even though manual charges use DestinationCharge rather than CustomsCharge.
  // Do not confuse it with the separate "CUSTOMS" origin charge.
  if (line.manual && /(?:tramite|agencia|servicio).*aduan|aduan.*(?:crc|costa rica)|nacionaliz/.test(name)) return true
  // Legacy agency charges can be priced in USD, CRC or another currency.
  // The caller scopes this to the selected CRC customs service and the
  // destination section; currency is not evidence of the service's country.
  // Never override an explicit link to a different service.
  if (['DestinationCharge', 'AgentCharge', 'CustomsCharge'].includes(line.costDetailType)
    && (name === 'servicio agencia' || name === 'servicio de agencia')
    && !line.serviceIds?.length
    && !/(?:^| )(?:exterior|extranjero|extranjera|foreign|origen|origin|exportacion|export)(?: |$)/.test(normalizeCatalogValue(String(line.notes ?? '')))) return true
  return line.costDetailType === 'CustomsCharge'
    && /aduan|nacionaliz/.test(name)
    && /crc|costa rica|nacionaliz/.test(name)
}

// Only discard the unpriced, unsaved automatic placeholder when an included
// agency charge already covers the requested service. Keep all saved/manual rows.
function removeEmptyCrcCustomsFallback(lines: RateLine[], serviceId: string) {
  if (!lines.some((line) => line.included && isCrcCustomsLine(line, serviceId)
    && number(line.saleAmount) > 0)) return
  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index]
    if (line && line.key === 'service:customs-cr' && !line.detailId && !line.costId
      && !line.manual && number(line.costAmount) === 0 && number(line.saleAmount) === 0) {
      lines.splice(index, 1)
    }
  }
}

function ensureCrcCustomsLine(lines: RateLine[], _currency: CatalogItemSelectDto) {
  const service = selectedCrcCustomsService.value
  if (!service || !crcImportContext.value || !visibleSections.value.includes('destination_charges')) return
  for (const cost of applicableConfiguredCosts().filter(item => item.costType === 'Fixed' &&
      item.services?.some(related => related.id === service.id))) {
    if (lines.some(line => line.costId === cost.id)) continue
    const price = resolvedConditionalCost(cost)
    if (!price) continue
    lines.push({
      key: 'cost:' + cost.id, section: sectionForCost(cost), name: cost.name, costId: cost.id,
      costDetailType: cost.costDetailType, costType: cost.costType, chargeBasis: cost.chargeBasis,
      currencyId: cost.currencyId, currencyName: cost.currencyName, currencyCode: cost.currencyCode,
      amountCurrencyCode: cost.currencyCode, costAmount: price.costAmount, saleAmount: price.saleAmount,
      contextLabel: costContextLabel(cost), notes: cost.notes, serviceIds: cost.services?.map(related => related.id),
      included: true, optional: false, manual: false,
    })
  }
  const fallback = lines.findIndex(line => line.key === 'service:customs-cr' && !line.detailId &&
    !line.costId && !line.manual && !line.costAmount && !line.saleAmount)
  if (fallback >= 0) lines.splice(fallback, 1)
}

// These services can be requested with any Incoterm; they are independent of EXW/FCA.
function inlandServiceName(service: CatalogItemSelectDto) {
  return normalizeCatalogValue([displayValue(service), service.label, service.code, service.slug].filter(Boolean).join(' '))
}
const requiredExwPickupService = computed(() =>
  catalogs.services.find(service => String(service.code ?? '').trim().toUpperCase() === 'PICKUP')
  ?? catalogs.services.find(service => /transporte.*recole|recole.*transporte|pickup/.test(inlandServiceName(service))),
)
const inlandPickupServiceSelected = computed(() => selectedIncotermCode.value === 'EXW' || selectedServices.value.some(service =>
  /transporte.*recole|recole.*transporte|pickup/.test(inlandServiceName(service)),
))

// EXW and the pickup transport service represent the same physical stops.
// Keep both existing API representations for historical quotes and cost rules.
function syncExwPickupFromService(points: RateInlandServiceLocation[]) {
  if (selectedIncotermCode.value !== 'EXW') return
  const inland = points.map(point => ({ ...point, address: point.address.trim(),
    latitude: point.latitude ?? null, longitude: point.longitude ?? null, cargoCondition: point.cargoCondition ?? null,
  })).filter(point => point.address)
  const legacy = inland.map(point => ({
    address: point.address, latitude: point.latitude ?? null, longitude: point.longitude ?? null,
    cargoCondition: point.cargoCondition ?? null,
  }))
  if (JSON.stringify(form.inlandPickupLocations) !== JSON.stringify(inland)) form.inlandPickupLocations = inland
  if (JSON.stringify(pickupLocations.value) !== JSON.stringify(legacy)) pickupLocations.value = legacy
  const first = inland[0] ?? { address: '', latitude: null, longitude: null }
  const primary = { address: first.address, latitude: first.latitude ?? null, longitude: first.longitude ?? null }
  if (JSON.stringify(form.inlandPickupLocation) !== JSON.stringify(primary)) form.inlandPickupLocation = primary
  if (props.sellerRequestMode) form.cargoCondition = inland[0]?.cargoCondition ?? ''
  if (form.pickupAddress.trim()) resetPickupEditor()
}

let autoExwPickupServiceId = ''
let reviewedLegacyExwPickupRateId = ''
// The mandatory EXW service is not an independent commercial choice. Preserve
// a pickup selected before entering EXW, and permit an explicit selection later.
watch(() => selectedIncotermCode.value, (code, previous) => {
  if (props.viewOnly || hydratingExistingRate.value || previous !== 'EXW' || !code || code === 'EXW') return
  const service = requiredExwPickupService.value
  const rate = editingRate.value
  const matrix = /LCL\s*PROPIO|Fuente LCL:\s*Propio|Consolidado(Id)?:|LCL ORIGEN SIN TARIFA/i
  // Old own-LCL quotes had no auto/manual service provenance. Only infer the
  // former EXW default when there is matrix evidence and no independent pickup.
  const legacyDefault = Boolean(rate && rate.id !== reviewedLegacyExwPickupRateId
    && rate.shipmentMode === 'Lcl' && normalizeIncotermCode(rate.incotermCode || rate.incotermName || '') === 'EXW'
    && rate.rateDetails.some(detail => matrix.test(String(detail.notes ?? '')))
    && !rate.rateDetails.some(detail => /recole|pick\s*up/i.test(normalizeCatalogValue(detail.name))
      && !matrix.test(String(detail.notes ?? ''))))
  if (rate) reviewedLegacyExwPickupRateId = rate.id
  const autoId = autoExwPickupServiceId || (legacyDefault ? service?.id : '')
  if (autoId) form.serviceIds = form.serviceIds.filter(id => id !== autoId)
  autoExwPickupServiceId = ''
})

function hydrateUnifiedExwPickup() {
  if (selectedIncotermCode.value !== 'EXW' || hydratingExistingRate.value) return
  const service = requiredExwPickupService.value
  if (!props.viewOnly && service && !form.serviceIds.includes(service.id)) {
    autoExwPickupServiceId = service.id
    form.serviceIds.push(service.id)
  }
  const points: RateInlandServiceLocation[] = form.inlandPickupLocations.map(point => ({ ...point }))
  if (!points.length && form.inlandPickupLocation.address.trim()) points.push({ ...form.inlandPickupLocation })
  for (const old of pickupLocations.value) {
    const existing = points.find(point => point.address.trim().toLocaleLowerCase() === old.address.trim().toLocaleLowerCase()
      && (!point.cargoCondition || !old.cargoCondition || point.cargoCondition === old.cargoCondition)
      && (point.latitude == null || old.latitude == null || point.latitude === old.latitude)
      && (point.longitude == null || old.longitude == null || point.longitude === old.longitude))
    if (existing) {
      existing.latitude ??= old.latitude ?? null
      existing.longitude ??= old.longitude ?? null
      existing.cargoCondition ??= old.cargoCondition ?? null
    } else points.push({ ...old })
  }
  syncExwPickupFromService(points)
}
watch(
  () => [selectedIncotermCode.value, requiredExwPickupService.value?.id, form.serviceIds.join('|'),
    hydratingExistingRate.value, pickupLocations.value, form.inlandPickupLocations, form.inlandPickupLocation] as const,
  hydrateUnifiedExwPickup,
  { deep: true },
)
const inlandDeliveryServiceSelected = computed(() => selectedServices.value.some(service =>
  /transporte.*entrega|entrega.*transporte|delivery/.test(inlandServiceName(service)),
))
const inlandStopListReady = (locations: RateInlandServiceLocation[]) =>
  locations.length > 0 && locations.every(point =>
    Boolean(point.address?.trim())
    && (point.cargoCondition === 'FiscalCargo' || point.cargoCondition === 'NationalizedCargo'),
  )
const inlandServiceLocationsReady = computed(() =>
  (!inlandPickupServiceSelected.value || (Boolean(form.inlandPickupLocation?.address?.trim())
    && (selectedIncotermCode.value === 'EXW' && !props.sellerRequestMode
      ? form.inlandPickupLocations.length > 0 && form.inlandPickupLocations.every(point => Boolean(point.address?.trim()))
      : inlandStopListReady(form.inlandPickupLocations))))
  && (!inlandDeliveryServiceSelected.value || (Boolean(form.inlandDeliveryLocation?.address?.trim()) && inlandStopListReady(form.inlandDeliveryLocations))),
)
function isStorageService(value: string) {
  const normalized = normalizeCatalogValue(value)
  return normalized.includes('almacen') || normalized.includes('deposito fiscal') || normalized.includes('bodega fiscal')
}
const storageServiceSelected = computed(() =>
  selectedServices.value.some((service) =>
    isStorageService([displayValue(service), service.label, service.code, service.slug].filter(Boolean).join(' ')),
  ),
)
const cargoInsuranceService = computed(() =>
  catalogs.services.find((item) => {
    const value = normalizeCatalogValue(displayValue(item))
    return value.includes('seguro') && value.includes('carga')
  }) ?? null,
)
const cargoInsuranceSelected = computed(() =>
  selectedServices.value.some((service) => {
    const label = normalizeCatalogValue(
      [displayValue(service), service.label, service.code, service.slug].filter(Boolean).join(' '),
    )
    return label.includes('seguro') && label.includes('carga')
  }),
)

const effectiveServices = computed(() => {
  const services = [...selectedServices.value]
  const insurance = cargoInsuranceService.value
  if (form.cargoValue > 0 && insurance && !services.some((item) => item.id === insurance.id)) {
    services.push(insurance)
  }
  return services
})
const selectedAgent = computed(() => findById(catalogs.agents, form.agentId))
const selectedCarrier = computed(() => findById(catalogs.carriers, form.carrierId))
const selectedCurrency = computed(() => findById(catalogs.currencies, form.currencyId))
// IVA follows each charge's physical POL/POE, not a global POD-based rate.
const selectedImportRate = computed(() => availableRates.value.find((rate) => rate.id === form.selectedImportRateId) ?? null)

function resolvedImportSource(rate: ImportRateSelectDto) {
  return importSourceByBatch.value[rate.importBatchId] ?? null
}

function importSourceTitle(rate: ImportRateSelectDto) {
  return sourceTitle(rate, resolvedImportSource(rate))
}

async function loadImportSources(_rates: ImportRateSelectDto[]) {
  // Source metadata is optional. Do not block Screen 5 with 36+ /source
  // requests from historical imports. The source modal loads on demand.
}

function rateCommentRank(comment?: string | null) {
  const value = normalizeCatalogValue(String(comment ?? ''))
  if (!value) return 1
  const negative = ['sin espacio', 'no disponible', 'no space', 'not available', 'full', 'cerrado', 'closed', 'negativo', 'rechazado']
  if (negative.some((term) => value.includes(normalizeCatalogValue(term)))) return 0
  const positive = ['espacio disponible', 'disponible', 'available', 'confirmado', 'confirmed', 'positivo', 'ok', 'aprobado']
  if (positive.some((term) => value.includes(normalizeCatalogValue(term)))) return 2
  return 1
}

const sortedAvailableRates = computed(() =>
  [...availableRates.value].sort((left, right) => {
    const price = number(left.freight) - number(right.freight)
    if (price !== 0) return price
    const comment = rateCommentRank(right.spaceComment) - rateCommentRank(left.spaceComment)
    if (comment !== 0) return comment
    return new Date(right.validTo).getTime() - new Date(left.validTo).getTime()
  }),
)

function remainingValidityDays(validTo: string) {
  const end = new Date(`${String(validTo).slice(0, 10)}T12:00:00`)
  const today = new Date(`${todayIso()}T12:00:00`)
  return Math.max(0, Math.ceil((end.getTime() - today.getTime()) / 86_400_000))
}

const originOptions = computed(() => catalogs.pol.map((item) => ({ value: item.id, label: displayValue(item) })))
const destinationOptions = computed(() => catalogs.poe.map((item) => ({ value: item.id, label: displayValue(item) })))
const podOptions = computed(() => catalogs.pod.map((item) => ({ value: item.id, label: displayValue(item) })))
// Multimodal intentionally includes the maritime rules for its ocean leg.
// Air/Land cannot select maritime-only terms on new quotations.
const incotermOptions = computed(() => catalogs.incoterms
  .filter((item) => {
    const code = normalizeIncotermCode(item.code,
      [displayValue(item), item.label].filter(Boolean).join(' '))
    return form.modality === 'Maritime' || form.modality === 'Multimodal'
      || !isMaritimeOnlyIncoterm(code)
      // Preserve a historical persisted selection when viewing/editing:
      // never rewrite or silently clear an existing quotation's Incoterm.
      || Boolean(props.rateId && form.incotermId === item.id)
  })
  .map((item) => ({ value: item.id, label: displayValue(item) })))
function countryPhraseContained(text: string, phrase: string) {
  const normalizedText = normalizeCatalogValue(text)
  const normalizedPhrase = normalizeCatalogValue(phrase)
  // Contains de palabras/frases completas para evitar China ~ Indochina o IN ~ Ningbo.
  return Boolean(normalizedPhrase) && (' ' + normalizedText + ' ').includes(' ' + normalizedPhrase + ' ')
}

function agentMatchesSelectedPol(agent: CatalogItemSelectDto) {
  // Worldwide coverage outranks stale finite legacy country lists.
  if (isGlobalCountryAgent(agent)) return true
  if (!form.originId) return true
  const origin = selectedOrigin.value
  if (!origin) return false

  const agentCountries = countryTokens(agent, false)
  // Los agentes sin país asignado son generales y deben estar disponibles
  // para cualquier POL. Los agentes con país conservan el filtro por origen.
  if (!agentCountries.size) return true

  const originCountries = countryTokens(origin)
  const originText = [origin.value, origin.label, origin.slug, origin.code].filter(Boolean).join(' ')

  return [...agentCountries].some((country) => {
    // Coincidencia por countryCode, countryName, countries o countryCodes.
    if (originCountries.has(country)) return true
    // El nombre del POL puede traer el país sin metadata: "Ningbo, China".
    if (countryPhraseContained(originText, country)) return true

    // También vincular alias de nombre/código cuando algún POL configura ambos.
    // Por ejemplo, origen countryCode=CN y agente countries=["China"].
    return catalogs.pol.some((port) => {
      const aliases = countryTokens(port)
      return aliases.has(country) && [...originCountries].some((originCountry) => aliases.has(originCountry))
    })
  })
}

const eligibleAgents = computed(() => catalogs.agents.filter(agentMatchesSelectedPol))
const agentOptions = computed(() => eligibleAgents.value.map((item) => ({ value: item.id, label: displayValue(item) })))

function countryTokens(item: CatalogItemSelectDto | null | undefined, includeLabelFallback = true) {
  const tokens = new Set<string>()
  if (!item) return tokens

  const meta = (metadata(item) ?? {}) as unknown as Record<string, unknown>
  const add = (raw: unknown) => {
    if (Array.isArray(raw)) {
      raw.forEach(add)
      return
    }
    if (raw == null || typeof raw === 'object') return
    const value = normalizeCatalogValue(String(raw))
    if (value.length >= 2) tokens.add(value)
  }

  for (const key of [
    'countryCode', 'country', 'countryName', 'countryIso2', 'countryIso3',
    'originCountryCode', 'originCountry', 'iso2', 'iso3', 'countries', 'countryCodes',
  ]) add(meta[key])

  if (includeLabelFallback) {
    for (const raw of [item.value, item.label]) {
      const text = String(raw ?? '').trim()
      if (!text.includes(',')) continue
      add(text.split(',').at(-1))
    }
  }

  return tokens
}

function resolveAgentForOrigin() {
  const origin = selectedOrigin.value
  if (!origin || !eligibleAgents.value.length) return null
  const originTokens = countryTokens(origin)
  // Primero los agentes asignados al país del POL (incluso si hacen
  // match por alias/contains); los agentes sin país son una alternativa general.
  return eligibleAgents.value.find((agent) =>
    !isGlobalCountryAgent(agent)
    && [...countryTokens(agent, false)].some((country) => originTokens.has(country)),
  ) ?? eligibleAgents.value.find((agent) =>
    !isGlobalCountryAgent(agent) && countryTokens(agent, false).size > 0,
  ) ?? eligibleAgents.value.find(isGlobalCountryAgent)
    ?? eligibleAgents.value[0] ?? null
}

function assignAgentForOrigin() {
  if (hydratingExistingRate.value || !form.originId) return
  // Si el agente anterior sigue siendo válido, no cambiar una selección manual.
  if (form.agentId && eligibleAgents.value.some((agent) => agent.id === form.agentId)) return
  const agent = resolveAgentForOrigin()
  // No arrastrar un agente de un país anterior cuando el POL cambia.
  form.agentId = agent?.id ?? ''
}
const carrierOptions = computed(() => catalogs.carriers.map((item) => ({ value: item.id, label: displayValue(item) })))
const currencyOptions = computed(() => catalogs.currencies.map((item) => ({ value: item.id, label: displayValue(item) })))
const serviceOptions = computed(() => catalogs.services.map((item) => ({ value: item.id, label: displayValue(item) })))
const warehouseOptions = computed(() => catalogs.warehouses.map((item) => {
  const meta = metadata(item)
  const name = item.label || displayValue(item) || item.code
  return {
    value: item.id,
    label: name,
    searchText: [
      name,
      displayValue(item),
      item.code,
      item.slug,
      meta?.countryCode,
      meta?.address,
    ].filter(Boolean).join(' '),
  }
}))
const clientOptions = computed(() => catalogs.clients.map((item) => ({ value: item.id, label: item.label || displayValue(item) })))
const salesExecutiveOptions = computed(() => catalogs.salesExecutives.map((item) => ({ value: item.id, label: item.label || displayValue(item) })))

const shipmentModeForApi = computed<ShipmentMode>(() => {
  const value = form.shipmentMode.toUpperCase().replace(/[\s_-]+/g, '')
  if (form.modality === 'Air') return ['AIR', 'AEREO', 'AÉREO'].includes(value) ? 'Air' : 'AirConsol'
  if (value === 'LCL') return 'Lcl'
  if (value === 'FTL') return 'Ftl'
  if (value === 'LTL') return 'Ltl'
  return 'Fcl'
})
const saveIdtra = usePricingIdtraLookup(() => ({
  accountId: form.crmClientKind === 'account' ? form.clientId : null,
  modality: shipmentModeForApi.value,
  previousIdtra: form.idtraNumber,
  rateId: editingRate.value?.id,
  allowed: !props.viewOnly && !props.sellerRequestMode && !props.sellerEditRequestId && !props.rateRequestId
    && !props.modificationRequestId && !props.operationsReviewId && !isMasterTariff.value
    && !savedQuoteGroup.value && (!editingRate.value || (['PendingApproval', 'ApprovedByManagement', 'Open', 'Sent', 'RequestedByClient', 'Expired'].includes(editingRate.value.status)))
    && !(multiCarrierSelectionMode.value && carrierRouteCount.value > 1),
}))
const { allowed: canSelectSaveIdtra, search: saveIdtraSearch, candidates: saveIdtraCandidates,
  selection: saveIdtraSelection, chosen: saveIdtraChosen, busy: saveIdtraBusy, error: saveIdtraError } = saveIdtra
const persistedIdtraContext = computed(() => !!editingRate.value && !props.sellerRequestMode && !props.sellerEditRequestId &&
  !props.rateRequestId && !props.modificationRequestId && !props.operationsReviewId && !isMasterTariff.value)
const persistedIdtra = usePricingIdtraLookup(() => ({
  accountId: editingRate.value?.operationsLinkAccountId,
  modality: editingRate.value?.operationsLinkModality,
  rateId: editingRate.value?.id,
  allowed: persistedIdtraContext.value && !editingRate.value?.operationsLinkReason,
}))
const { authorized: canSeePersistedIdtraActions, allowed: canManagePersistedIdtra, search: persistedIdtraSearch,
  candidates: persistedIdtraCandidates, selection: persistedIdtraSelection, chosen: persistedIdtraChosen,
  busy: persistedIdtraBusy, error: persistedIdtraError } = persistedIdtra
const persistedIdtraBlocked = computed(() => {
  if (!persistedIdtraContext.value || !canSeePersistedIdtraActions.value || canManagePersistedIdtra.value) return ''
  const code = editingRate.value?.operationsLinkReason
  return code ? pricingIdtraLinkError({ code }) : 'No se pudo verificar la elegibilidad operativa de la cotización.'
})
const persistedIdtraSaving = ref(false)
const persistedIdtraCurrent = ref<PricingIdtraCandidate[]>([])
const persistedIdtraMessage = ref('')
const persistedIdtraReadError = ref('')
const verifiedDetached = ref(new Set<string>())
const pendingIdtraReferences = computed(() => new Set([
  ...historicalOperationsReferences.value.map(idtraIdentity).filter(id => !verifiedDetached.value.has(id) &&
    !persistedIdtraCurrent.value.some(item => item.detached && idtraIdentity(item.idtra) === id)),
  ...persistedIdtraCurrent.value.filter(item => item.linkPending).map(item => idtraIdentity(item.idtra)),
]).size)
let persistedIdtraGeneration = 0
const verifiedReconciliation = ref<PricingIdtraCandidate | null>(null)
async function refreshPersistedIdtra() {
  const rate = editingRate.value
  const generation = ++persistedIdtraGeneration
  if (!rate?.operationsLinkAccountId || !rate.operationsLinkModality || !canManagePersistedIdtra.value) { persistedIdtraCurrent.value = []; return }
  try {
    const rows = await operationsApi.pricingIdtraCandidates(rate.operationsLinkAccountId, rate.operationsLinkModality, '', rate.id, true, true)
    if (generation === persistedIdtraGeneration) {
      persistedIdtraCurrent.value = rows
      persistedIdtraReadError.value = ''
    }
  } catch (error) {
    if (generation === persistedIdtraGeneration) persistedIdtraReadError.value = operationsLookupFailureLabel(error)
  }
}
watch([() => editingRate.value?.id, () => editingRate.value?.operationsLinkAccountId, canManagePersistedIdtra], () => {
  persistedIdtraCurrent.value = []
  verifiedDetached.value = new Set()
  verifiedReconciliation.value = null
  persistedIdtraMessage.value = ''
  persistedIdtraReadError.value = ''
  void refreshPersistedIdtra()
})
useRealtimeListRefresh({ prefixes: ['/api/operations', '/api/pricing'], refresh: refreshPersistedIdtra })

async function savePersistedIdtra(target: PricingIdtraCandidate, unlink = false, reconcile = false) {
  const rate = editingRate.value
  if (!rate || !canManagePersistedIdtra.value || persistedIdtraSaving.value) return
  if (unlink && !authStore.hasScope('operations.quo.unlink')) return
  persistedIdtraSaving.value = true
  persistedIdtraError.value = ''
  persistedIdtraMessage.value = ''
  const progress = toastStore.loading(unlink ? 'Solicitando desvinculación de IDTRA…' : 'Solicitando vínculo QUO–IDTRA…')
  let feedback = false
  let confirmed = false
  try {
    const result = await operationsApi.changeAcceptedQuoteLink(target.id, rate.id, target.version, unlink, reconcile)
    if (editingRate.value?.id !== rate.id) return
    verifiedReconciliation.value = null
    persistedIdtra.clear()
    persistedIdtraMessage.value = result.requestId
      ? 'Solicitud QUO–IDTRA registrada. Pendiente de confirmación.'
      : unlink ? 'IDTRA desvinculado.' : 'Vínculo verificado en Operations.'
    await refreshPersistedIdtra()
    for (let attempt = 0; result.requestId && attempt < 10; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 1500))
      if (editingRate.value?.id !== rate.id) return
      const request = await operationsApi.pricingQuoteLinkStatus(result.requestId, rate.id)
      if (request.status === 'LINK_REJECTED') {
        persistedIdtraMessage.value = ''
        persistedIdtraError.value = pricingIdtraLinkError({ code: request.reason })
        toastStore.update(progress, { type: 'error', title: 'Operations rechazó el cambio de vínculo QUO–IDTRA' })
        feedback = true
        break
      }
      if (request.status === 'ACCEPTED' || request.status === 'UNLINK_CONFIRMED') {
        confirmed = true
        if (unlink) verifiedDetached.value.add(idtraIdentity(target.idtra))
        persistedIdtraMessage.value = unlink ? 'IDTRA desvinculado.' : 'Vínculo confirmado en Operations.'
        break
      }
    }
    const updated = await PricingService.getRate(rate.id)
    if (editingRate.value?.id !== rate.id) return
    editingRate.value = updated
    await refreshPersistedIdtra()
    await refreshOperationsIdtra()
    if (!feedback) {
      const pending = result.requestId && !confirmed
      toastStore.update(progress, { type: pending ? 'info' : 'success', title: persistedIdtraMessage.value })
      feedback = true
    }
  } catch (error) {
    if (editingRate.value?.id === rate.id) {
      persistedIdtraError.value = pricingIdtraLinkError(error)
      if (!feedback) toastStore.backendError(error, unlink ? 'No se pudo confirmar la desvinculación de IDTRA' : 'No se pudo confirmar el vínculo QUO–IDTRA')
    }
  } finally {
    if (!feedback) toastStore.dismiss(progress)
    persistedIdtraSaving.value = false
  }
}

async function verifyPersistedIdtra(reference: string) {
  const rate = editingRate.value
  if (!rate?.operationsLinkAccountId || !rate.operationsLinkModality || !canManagePersistedIdtra.value || persistedIdtraSaving.value) return
  persistedIdtraError.value = ''
  persistedIdtraMessage.value = ''
  verifiedReconciliation.value = null
  try {
    const result = await operationsApi.verifyPricingIdtra(rate.clientAccountId || rate.clientLeadId || rate.operationsLinkAccountId, rate.operationsLinkModality, reference, rate.id)
    if (editingRate.value?.id !== rate.id) return
    if (result.candidate && ['ACCEPTED', 'IDTRA_UNLINKED', 'IDTRA_REPAIRABLE'].includes(result.state)) {
      if (result.state === 'ACCEPTED' && confirmedRateIdtra(rate).split(', ').some(id => idtraIdentity(id) === idtraIdentity(reference))) {
        persistedIdtraMessage.value = 'Vínculo verificado en Operations.'
        return
      }
      verifiedReconciliation.value = result.candidate
      persistedIdtraMessage.value = pricingIdtraLinkError({ code: result.identityStatus ?? result.state })
      return
    }
    if (result.state === 'IDTRA_PREVIOUSLY_UNLINKED') verifiedDetached.value.add(idtraIdentity(reference))
    persistedIdtraMessage.value = pricingIdtraLinkError({ code: result.state })
  } catch (error) {
    if (editingRate.value?.id === rate.id) persistedIdtraError.value = operationsLookupFailureLabel(error)
  }
}
// Use the same canonical shipment code as the actual P3 logistics UI.
const incotermRoute = computed(() => incotermRouteVisualization(
  selectedIncotermCode.value, form.modality, shipmentModeForApi.value,
))
const consolidatedCargoMode = computed(() =>
  shipmentModeForApi.value === 'Lcl' || shipmentModeForApi.value === 'Ltl' ||
  form.modality === 'Air',
)
const ltlCargoMode = computed(() => shipmentModeForApi.value === 'Ltl')


const canAccessMarketPricing = computed(() =>
  authStore.hasScope(PRICING_SCOPES.marketBenchmark.view)
  || authStore.hasScope(PRICING_SCOPES.marketBenchmark.calculate)
  || authStore.hasScope(PRICING_SCOPES.autoPricing.view)
  || authStore.hasScope(PRICING_SCOPES.autoPricing.calculate),
)

const marketPricingContext = computed(() => {
  const pod = resolvePodForDestination()
  return {
    incotermId: selectedIncoterm.value?.id ?? null,
    incotermLabel: selectedIncoterm.value ? displayValue(selectedIncoterm.value) : null,
    polId: selectedOrigin.value?.id ?? null,
    polLabel: selectedOrigin.value ? displayValue(selectedOrigin.value) : null,
    poeId: selectedDestination.value?.id ?? null,
    poeLabel: selectedDestination.value ? displayValue(selectedDestination.value) : null,
    podId: pod?.id ?? null,
    podLabel: pod ? displayValue(pod) : null,
    containerTypeId: selectedEquipment.value?.id ?? null,
    containerLabel: selectedEquipment.value ? displayValue(selectedEquipment.value) : null,
    mode: shipmentModeForApi.value,
    carrierId: selectedCarrier.value?.id ?? null,
    carrierLabel: selectedCarrier.value ? displayValue(selectedCarrier.value) : null,
    referenceDate: form.loadDate || null,
  }
})

const viewingOperationsLclRevision = computed(() => props.viewOnly && shipmentModeForApi.value === 'Lcl' &&
  form.modality !== 'Air' && Boolean(router.currentRoute.value.query.operationsReview))

// Keep this shared measurement outside the consolidated-cargo Vite replacement.
const operationsLclVolume = computed(() => shipmentModeForApi.value === 'Lcl' && form.modality !== 'Air'
  ? props.operationsMeasurementDraft.find(change => change.reservedExtraCbm != null) : undefined)

const lclDimensionalCbm = computed(() => {
  const pallets = Math.max(0, number(form.cargoPallets))
  const volume = number(form.cargoLengthCm) * number(form.cargoWidthCm) * number(form.cargoHeightCm) * pallets
  return Math.max(0, volume / 1_000_000)
})
const consolidatedKgPerCbm = computed(() => shipmentModeForApi.value === 'Ltl' ? 330
  : operationsLclVolume.value ? editingRate.value?.kgPerCbm || 500 : 500)
const lclWeightCbm = computed(() =>
  Math.max(0, number(form.cargoWeightKg)) / Math.max(1, consolidatedKgPerCbm.value),
)
const lclChargeableCbm = computed(() => {
  const calculated = Math.max(lclDimensionalCbm.value, lclWeightCbm.value)
  return calculated > 0 ? Math.max(1, calculated) : 0
})
const lclCargoLines = computed(() => consolidatedCargoMode.value && lclChargeableCbm.value > 0
  ? [{
      description: form.cargoDescription.trim() || `Carga ${form.shipmentMode.toUpperCase()}`,
      units: Math.max(1, Math.trunc(number(form.cargoPallets))),
      totalWeightKg: Math.max(0, number(form.cargoWeightKg)),
      lengthCm: Math.max(0, number(form.cargoLengthCm)),
      widthCm: Math.max(0, number(form.cargoWidthCm)),
      heightCm: Math.max(0, number(form.cargoHeightCm)),
    }]
  : [])

// Quote-country picker derives its choices from the always-reactive Config catalog.
// Do not bind template markup to an injected computed that may be absent after Vite transforms.
// Calculate the commercial perspective directly inside its consumers.
// A chain of legacy Vite source transforms can remove an intermediate computed
// binding while leaving its references, crashing the entire Pricing wizard.
const direction = computed(() => {
  const perspective = pricingQuoteOperationOverride.value || operationForClientCountry(
    resolveCrmCountryCode(crmClientCountryId.value, catalogs.countries)
      || resolveCrmCountryCode(pricingQuoteCountryOverrideId.value, catalogs.countries),
    resolvePodCountryCode(selectedOrigin.value, catalogs.countries),
    resolvePodCountryCode(selectedPod.value ?? selectedDestination.value, catalogs.countries),
  )
  if (perspective === 'Import') return 'Importación'
  if (perspective === 'Export') return 'Exportación'
  if (perspective === 'TransitDomestic') return 'Tránsito / doméstico'
  return ''
})
// A missing country is still visually unresolved; manual direction stays available.
// Keep the saved RateOperationType contract unchanged for legacy quotations.
const operationType = computed<RateOperationType>(() =>
  pricingQuoteOperationOverride.value || operationForClientCountry(
    resolveCrmCountryCode(crmClientCountryId.value, catalogs.countries)
      || resolveCrmCountryCode(pricingQuoteCountryOverrideId.value, catalogs.countries),
    resolvePodCountryCode(selectedOrigin.value, catalogs.countries),
    resolvePodCountryCode(selectedPod.value ?? selectedDestination.value, catalogs.countries),
  ) || 'TransitDomestic',
)
const crcImportContext = computed(
  // Physical destination governs Costa Rican customs/CRC handling, not the customer's trade perspective.
  () => isCostaRica(selectedPod.value ?? selectedDestination.value),
)
const crcCurrency = computed(() =>
  catalogs.currencies.find((item) => String(item.code ?? '').trim().toUpperCase() === 'CRC') ?? null,
)

const lineCurrencyOptions = computed(() => {
  const options = catalogs.currencies
    .filter((item) => ['USD', 'CRC'].includes(String(item.code || displayValue(item)).trim().toUpperCase()))
    .map((item) => ({ value: item.id, label: displayValue(item) }))
  return options.length ? options : currencyOptions.value
})

function setLineCurrency(line: RateLine, currencyId: string) {
  if (line.costDetailType === 'Insurance' && (isGeneratedCargoInsurance(line.notes) || line.key === 'cargo-insurance:auto')) return
  const currency = findById(catalogs.currencies, currencyId)
  if (!currency) return

  // amountCurrencyCode represents the currency in which the numeric amounts are
  // currently expressed. Never infer it again from the Cost master when the user
  // changes the selector: doing so can make the UI change USD/CRC without changing
  // the actual numeric amounts.
  const previousCode = String(
    line.amountCurrencyCode || canonicalCurrencyCode(line),
  ).trim().toUpperCase()
  const nextCode = String(canonicalCurrencyCode({
    currencyId: currency.id,
    currencyCode: String(currency.code ?? ''),
    currencyName: displayValue(currency) || currency.label || String(currency.code ?? ''),
  })).trim().toUpperCase()

  if (!['USD', 'CRC'].includes(nextCode)) return

  if (previousCode !== nextCode) {
    const exchangeRate = number(exchangeRateSale.value)
    if (exchangeRate <= 0) {
      toastStore.warning(
        'Tipo de cambio requerido',
        'No se puede convertir USD/CRC hasta tener un tipo de cambio de Venta válido.',
      )
      return
    }

    if (previousCode === 'USD' && nextCode === 'CRC') {
      line.costAmount = Math.round(number(line.costAmount) * exchangeRate * 100) / 100
      line.saleAmount = Math.round(number(line.saleAmount) * exchangeRate * 100) / 100
    } else if (previousCode === 'CRC' && nextCode === 'USD') {
      line.costAmount = Math.round((number(line.costAmount) / exchangeRate) * 100) / 100
      line.saleAmount = Math.round((number(line.saleAmount) / exchangeRate) * 100) / 100
    } else {
      return
    }
  }

  line.currencyId = currency.id
  line.currencyName = displayValue(currency) || currency.label || currency.code
  line.currencyCode = nextCode
  line.amountCurrencyCode = nextCode
}

function enforceLineCurrency(_line: RateLine) {
  // Preserva los montos/moneda elegidos sin forzar CRC por importar a Costa Rica.
}

const incotermResponsibilitySections = computed<RateSection[]>(() => {
  const configured = (metadata(selectedIncoterm.value)?.rateSections ?? ['international_freight']) as RateSection[]
  // Normalize all 11 ICC Incoterms, not only EXW/FCA: Config can use opaque IDs.
  return incotermClientSections(operationType.value, selectedIncotermCode.value, configured) as RateSection[]
})

const visibleSections = computed<RateSection[]>(() => {
  // ICC assigns default responsibility; an explicitly contracted international
  // transport service must remain quotable, including buyer-import CIF or DDP.
  // The Incoterm suggests who is commercially responsible, NOT which Dhole
  // services the customer may contract. Keep all five priced sections usable;
  // insurance is displayed as its own sixth block in P7.
  const allowed = new Set<RateSection>(sectionOrder)
  incotermResponsibilitySections.value.forEach((section) => allowed.add(section))
  const internationalTransportQuoted = selectedServices.value.some((service) => {
    const code = String(service.code ?? '').trim().toUpperCase()
    const label = normalizeCatalogValue([displayValue(service), service.label].filter(Boolean).join(' '))
    return code === 'INT_TRANSPORT'
      || label.includes('transporte internacional')
      || label.includes('international transport')
  })
  if (internationalTransportQuoted) allowed.add('international_freight')
  return sectionOrder.filter((section) => allowed.has(section))
})

// Saved quotation details remain authoritative even when new cargo conditions
// or configured master costs no longer match the original request.
function quotedConditionMatches(line: RateLine) {
  return Boolean(props.rateId && line.detailId) || lineMatchesPickupCargoCondition(line)
}

const includedLines = computed(() => rateLines.value.filter((line) =>
  props.rateId && line.detailId
    ? line.included
    : shouldIncludePricedLine(line, lineMatchesPickupCargoCondition(line)),
))
function isOwnLclMatrixContext() {
  const currentNotes = includedLines.value.map((line) => String(line.notes ?? ''))
  // Prefer the actively selected source over the historical rate when switching coloader/own.
  if (currentNotes.some((note) => /Fuente LCL:\s*Coloader|LCL\s+COLOADER/i.test(note))) return false
  if (currentNotes.some((note) => /Fuente LCL:\s*Propio|LCL\s*PROPIO|ConsolidadoId:/i.test(note))) return true
  return Boolean(editingRate.value?.rateDetails.some((detail) =>
    /Fuente LCL:\s*Propio|LCL\s*PROPIO|ConsolidadoId:/i.test(String(detail.notes ?? '')),
  ))
}

function haulageAssociation(line: { name: string }) {
  const value = normalizeCatalogValue(line.name)
  if (value.includes('inland gam naviera') || value.includes('carrier haulage')) return 'carrier'
  if (value.includes('inland gam merchant') || value.includes('merchant haulage') || value === 'gate') return 'merchant'
  return null
}

// An Incoterm excludes AUTOMATIC BILLING, not the supplier catalog or a
// separately contracted service. Approval is scoped to the active POE, carrier,
// client, services and Incoterm; switching context cannot reuse that approval.
const explicitlyQuotedOutsideIncoterm = ref(new Set<string>())
const expandedOutsideIncotermGroups = ref(new Set<string>())
const outsideIncotermScopeKey = (line: RateLine) =>
  [activeCostContextKey(), operationType.value, selectedIncotermCode.value, line.key].join('||')

function isAutomaticOutsideIncoterm(line: RateLine) {
  // An equipment freight allocation can be tagged manual by older FCL transforms
  // only because it lacks a CostId. It is still SYSTEM-GENERATED (not selected).
  const generatedEquipmentFreight = line.costDetailType === 'Freight'
    && (line.key === 'freight' || line.key.startsWith('freight:'))
  // Declared cargo value or an explicitly selected insurance service is a commercial request,
  // regardless of which party normally carries the Incoterm obligation.
  if (line.costDetailType === 'Insurance' && (number(form.cargoValue) > 0 || cargoInsuranceSelected.value)) return false
  if (props.rateId || editingRate.value || line.detailId
    || (line.manual && !generatedEquipmentFreight)) return false
  const section = line.costDetailType === 'Insurance' ? 'insurance'
    : line.costDetailType === 'AgentCharge' ? 'agent' : line.section
  return incotermSectionApplicability(
    operationType.value, selectedIncotermCode.value, section,
  ) === 'other-party'
}

function rememberExplicitOutsideIncoterm(line: RateLine, selected: boolean) {
  const updated = new Set(explicitlyQuotedOutsideIncoterm.value)
  const key = outsideIncotermScopeKey(line)
  if (selected) updated.add(key)
  else updated.delete(key)
  explicitlyQuotedOutsideIncoterm.value = updated
}

function applyIncotermAutomaticChargeGuard() {
  if (step.value !== 7 || props.rateId || editingRate.value) return
  for (const line of rateLines.value) {
    if (!line.included || !isAutomaticOutsideIncoterm(line)) continue
    if (!explicitlyQuotedOutsideIncoterm.value.has(outsideIncotermScopeKey(line))) {
      line.included = false
    }
  }
}

function outsideIncotermCandidateLines(groupKey: string) {
  const categories: Record<string, RateSection | 'insurance'> = {
    pickup: 'pickup_origin', origin: 'origin_charges',
    freight: 'international_freight', destination: 'destination_charges',
    insurance: 'insurance', delivery: 'delivery_destination',
  }
  const section = categories[groupKey]
  if (!section || categoryIncotermApplicability(groupKey) !== 'other-party'
    || props.rateId || editingRate.value) return [] as RateLine[]
  return rateLines.value.filter(line =>
    !line.included && isAutomaticOutsideIncoterm(line)
    && (line.costDetailType === 'Insurance' ? 'insurance' : line.section) === section)
}

function toggleOutsideIncotermGroup(groupKey: string) {
  const updated = new Set(expandedOutsideIncotermGroups.value)
  if (updated.has(groupKey)) updated.delete(groupKey)
  else updated.add(groupKey)
  expandedOutsideIncotermGroups.value = updated
}

function quoteOutsideIncotermByAgreement(line: RateLine) {
  if (!isAutomaticOutsideIncoterm(line)) return
  rememberExplicitOutsideIncoterm(line, true)
  line.included = true
}

// Previously accepted outside-Incoterm charges are never silently restored
// after switching the route, client, services, operation or Incoterm.
watch(
  () => [activeCostContextKey(), operationType.value, selectedIncotermCode.value].join('||'),
  (current, previous) => {
    if (previous && current !== previous) explicitlyQuotedOutsideIncoterm.value = new Set()
  },
)

const selectableOptionalLines = computed(() =>
  rateLines.value.filter((line) => {
    if (line.costDetailType === 'Insurance' && shipmentModeForApi.value !== 'Ltl') return false
    if (!line.optional || !lineMatchesPickupCargoCondition(line)) return false
    const association = haulageAssociation(line)
    if (!association) return true
    if (form.merchantHaulage) return association === 'merchant'
    if (form.carrierHaulage) return association === 'carrier'
    return false
  }),
)
const optionalChargeOptions = computed(() =>
  selectableOptionalLines.value
    .map((line) => ({
      value: line.key,
      label: `${line.name} · ${sectionLabel(line.section)}`,
    })),
)
// A chosen Inland from Costos y recargos is shown with its actual catalog price.
// When a route has no priced cost, explain that instead of displaying a fictitious
// zero-priced Inland as though it had been retrieved automatically.
const selectedHaulageMissingPrice = computed(() => {
  if (!multiCarrierSelectionMode.value || step.value !== 7) return false
  const mode = form.merchantHaulage ? 'merchant' : form.carrierHaulage ? 'carrier' : null
  if (!mode) return false
  return !rateLines.value.some(line =>
    haulageAssociation(line) === mode && line.included
    && (number(line.costAmount) > 0 || number(line.saleAmount) > 0))
})

const selectedOptionalChargeKeys = computed<string[]>({
  get: () =>
    selectableOptionalLines.value
      .filter((line) => line.optional && line.included)
      .map((line) => line.key),
  set: (keys) => {
    const selected = new Set(keys)
    for (const line of selectableOptionalLines.value) {
      const manuallyChosen = selected.has(line.key)
      if (isAutomaticOutsideIncoterm(line)) rememberExplicitOutsideIncoterm(line, manuallyChosen)
      setQuotedLineIncluded(line, manuallyChosen)
    }
  },
})
function setQuotedLineIncluded(line: RateLine, included: boolean) {
  line.included = included
  if (!line.detailId) return
  if (included) explicitlyRemovedPersistedDetailIds.value.delete(line.detailId)
  else explicitlyRemovedPersistedDetailIds.value.add(line.detailId)
}

const incompatiblePersistedCharges = computed(() => {
  const previous = editingRate.value
  if (!previous || previous.shipmentMode === shipmentModeForApi.value ||
    !['Lcl', 'Ltl', 'Air', 'AirConsol'].includes(shipmentModeForApi.value)) return []
  return includedLines.value.filter(line => line.detailId && line.chargeBasis === 'PerContainer')
})

function persistedLineInFullView(line: RateLine) {
  return props.viewOnly && step.value === 9 && Boolean(line.detailId)
}

function standardSectionLines(section: RateSection) {
  return rateLines.value.filter(
    (line) =>
      line.section === section
      && line.included
      && quotedConditionMatches(line)
      && (!line.manual || line.costDetailType === 'Freight')
      && line.costDetailType !== 'AgentCharge'
      && line.costDetailType !== 'Insurance',
  )
}

const agentLines = computed(() =>
  rateLines.value.filter(
    (line) =>
      line.included
      && quotedConditionMatches(line)
      && line.costDetailType === 'AgentCharge'
      && !line.manual,
  ),
)

const insuranceLines = computed(() =>
  // Legacy saved Insurance details without CostId have manual=true.
  // Show them in the insurance group, using the same lines as totals.
  includedLines.value.filter((line) => line.costDetailType === 'Insurance'),
)

const bottomRateLines = computed(() =>
  rateLines.value.filter(
    (line) =>
      line.included
      && quotedConditionMatches(line)
      && line.manual
      && line.costDetailType !== 'Insurance'
      && line.costDetailType !== 'Freight',
  ),
)


// Purely visual responsibility signal, never used by cost filtering or saving.
// Mixed areas (e.g. destination THC + customs) must not be marked "no aplica".
function categoryIncotermApplicability(groupKey: string) {
  const sections: Record<string, RateSection | 'agent' | 'insurance'> = {
    pickup: 'pickup_origin',
    origin: 'origin_charges',
    agent: 'agent',
    freight: 'international_freight',
    destination: 'destination_charges',
    insurance: 'insurance',
    delivery: 'delivery_destination',
  }
  const section = sections[groupKey]
  return section ? incotermSectionApplicability(operationType.value, selectedIncotermCode.value, section) : 'unknown'
}

const orderedRateGroups = computed(() => [
  { key: 'pickup', label: 'Recolecta', lines: standardSectionLines('pickup_origin') },
  { key: 'origin', label: 'Cargos de origen', lines: standardSectionLines('origin_charges') },
  { key: 'agent', label: 'Costos de agente', lines: agentLines.value },
  { key: 'freight', label: 'Flete internacional', lines: standardSectionLines('international_freight') },
  { key: 'destination', label: 'Cargos en destino', lines: standardSectionLines('destination_charges') },
  { key: 'insurance', label: 'Seguro de carga', lines: insuranceLines.value },
  { key: 'delivery', label: 'Entrega', lines: standardSectionLines('delivery_destination') },
].filter((group) => group.key !== 'agent' || group.lines.length > 0))

// Preserve screen 7's group order in screen 9 and in the saved RateDetails.
// Manual rows, shown after the standard groups, retain their original order.
const orderedCompleteRateLines = computed(() => {
  const groupKeys = orderedRateGroups.value.flatMap(group => group.lines.map(line => line.key))
  const position = new Map(groupKeys.map((key, index) => [key, index] as const))
  return includedLines.value
    .map((line, index) => ({ line, index }))
    .sort((a, b) => {
      const aOrder = position.get(a.line.key)
      const bOrder = position.get(b.line.key)
      if (aOrder !== undefined && bOrder !== undefined) return aOrder - bOrder
      if (aOrder !== undefined) return -1
      if (bOrder !== undefined) return 1
      return a.index - b.index
    })
    .map(entry => entry.line)
})

const providerAgentCosts = computed(() =>
  // A distinct CostId is a distinct configured supplier charge, even when
  // different suppliers use the same commercial label ("Manejos"/"Release").
  applicableConfiguredCosts().filter((cost) =>
    cost.costDetailType === 'AgentCharge' && cost.costType !== 'Optional',
  ),
)
// A tiered cost deliberately stores zero as the master/header amount. The
// selected cargo/container determines its effective price in pricingRulesJson.
const providerAgentCost = computed(() =>
  providerAgentCosts.value.reduce((sum, cost) => sum + number(resolvedConditionalCost(cost)?.costAmount), 0),
)
const providerAgentSale = computed(() =>
  providerAgentCosts.value.reduce((sum, cost) => sum + number(resolvedConditionalCost(cost)?.saleAmount), 0),
)
// Keep both screens synchronized without changing the input signatures
// that the existing LCL/FCL/LTL/customs Vite plugins patch at build time.
function singleEditableLclFreightLine() {
  return shipmentModeForApi.value === 'Lcl' ? singleIncludedFreightLine(rateLines.value) : null
}

const providerCost = computed(() => number(form.freightCost) + providerAgentCost.value)
const providerSale = computed(() => number(form.freightSale) + providerAgentSale.value)
const providerUtility = computed(() => providerSale.value - providerCost.value)
const providerMarginPercentage = computed(() =>
  providerSale.value > 0 ? (providerUtility.value / providerSale.value) * 100 : 0,
)
function lineVatContext(
  line: RateLine,
  poe: CatalogItemSelectDto | null | undefined = selectedDestination.value,
  operation: RateOperationType = operationType.value,
) {
  return resolvePricingLineVatContext(line.section, operation, selectedOrigin.value, poe, catalogs.countries)
}
function lineDestinationTaxRate(
  line: RateLine,
  poe: CatalogItemSelectDto | null | undefined = selectedDestination.value,
  operation: RateOperationType = operationType.value,
) {
  return lineVatContext(line, poe, operation).rate
}
function canApplyDestinationTax(line: RateLine) {
  return lineDestinationTaxRate(line) > 0
}
function lineVatLabel(line: RateLine) {
  const context = lineVatContext(line)
  const source = context.source ?? 'POL/POE'
  return context.rate > 0
    ? `IVA ${source} · ${context.countryCode} (${context.rate}%)`
    : `IVA ${source} (sin IVA configurado)`
}
function lineTaxAmount(line: RateLine) {
  const taxRate = lineDestinationTaxRate(line)
  return line.applyDestinationTax && canApplyDestinationTax(line) && taxRate > 0
    ? Math.round(number(line.saleAmount) * taxRate) / 100
    : 0
}
// View-only quotations read the exact Pricing snapshot printed by the PDF.
// Unsaved edits retain the wizard's interactive preview and are recalculated
// by Pricing when the revised quote is saved.
function savedCommercialDetail(line: RateLine) {
  if (!props.viewOnly || !line.detailId) return null
  const detail = editingRate.value?.rateDetails.find((item) => item.id === line.detailId)
  return detail?.commercialQuantity !== undefined ? detail : null
}
function quoteShownQuantity(line: RateLine) {
  return number(savedCommercialDetail(line)?.commercialQuantity ?? quantityForRateLine(line))
}
function quoteShownUnitCost(line: RateLine) {
  return number(savedCommercialDetail(line)?.commercialUnitCost ?? line.costAmount)
}
function quoteShownUnitSale(line: RateLine) {
  return number(savedCommercialDetail(line)?.commercialUnitSale ?? line.saleAmount)
}
function quoteShownSubtotal(line: RateLine) {
  return number(savedCommercialDetail(line)?.commercialSaleSubtotal ?? number(line.saleAmount) * quantityForRateLine(line))
}
function quoteShownTax(line: RateLine) {
  const detail = savedCommercialDetail(line)
  return detail ? number(detail.commercialTaxAmount) : lineTaxTotalAmount(line)
}
function quoteShownTotal(line: RateLine) {
  const detail = savedCommercialDetail(line)
  return detail ? number(detail.commercialSaleTotal) : lineSaleWithTax(line) * quantityForRateLine(line)
}
function quoteShownBasis(line: RateLine) {
  return savedCommercialDetail(line) && line.chargeBasis === 'PerLb'
    ? 'Por kg (tarifa LB convertida en Pricing)'
    : chargeBasisLabel(effectiveChargeBasisForLine(line))
}

function lineTaxTotalAmount(line: RateLine) {
  return lineTaxAmount(line) * quantityForRateLine(line)
}
function lineSaleWithTax(line: RateLine) {
  return number(line.saleAmount) + lineTaxAmount(line)
}
function setLineDestinationTax(line: RateLine, enabled: boolean) {
  const rate = lineDestinationTaxRate(line)
  const active = Boolean(enabled) && rate > 0
  line.applyDestinationTax = active
  line.destinationTaxRate = active ? rate : 0
}
function canonicalCurrencyCode(line: Pick<RateLine, 'currencyId' | 'currencyCode' | 'currencyName'>) {
  const catalogCurrency = findById(catalogs.currencies, line.currencyId)
  const candidates = [
    line.currencyCode,
    line.currencyName,
    catalogCurrency?.code,
    catalogCurrency?.slug,
    catalogCurrency?.label,
    displayValue(catalogCurrency),
  ]

  for (const candidate of candidates) {
    const raw = String(candidate ?? '').trim()
    const normalized = normalizeCatalogValue(raw)
    const upper = raw.toUpperCase()
    if (upper === 'USD' || normalized === 'usd' || normalized.includes('dolar') || normalized.includes('dollar')) {
      return 'USD' as const
    }
    if (
      upper === 'CRC' ||
      normalized === 'crc' ||
      normalized.includes('colon costarricense') ||
      normalized.includes('colones') ||
      normalized === 'colon'
    ) {
      return 'CRC' as const
    }
  }

  return String(line.currencyCode ?? '').trim().toUpperCase()
}

function convertUsdCrc(amount: number, sourceCode: string, targetCode: 'USD' | 'CRC') {
  const source = String(sourceCode || 'USD').trim().toUpperCase()
  if (source === targetCode) return number(amount)
  const rate = number(exchangeRateSale.value)
  if (rate <= 0) return 0
  if (source === 'USD' && targetCode === 'CRC') return number(amount) * rate
  if (source === 'CRC' && targetCode === 'USD') return number(amount) / rate
  return 0
}
function sumLinesInCurrency(amount: (line: RateLine) => number, target: 'USD' | 'CRC') {
  return includedLines.value.reduce((sum, line) => {
    const quantity = Math.max(0, number(quantityForRateLine(line)))
    const lineTotal = number(amount(line)) * quantity
    return sum + convertUsdCrc(lineTotal, canonicalCurrencyCode(line), target)
  }, 0)
}
const totalCostUsd = computed(() => sumLinesInCurrency((line) => number(line.costAmount), 'USD'))
const totalCostCrc = computed(() => sumLinesInCurrency((line) => number(line.costAmount), 'CRC'))
const totalSaleBeforeTaxUsd = computed(() => sumLinesInCurrency((line) => number(line.saleAmount), 'USD'))
const totalSaleBeforeTaxCrc = computed(() => sumLinesInCurrency((line) => number(line.saleAmount), 'CRC'))
const totalTaxUsd = computed(() => sumLinesInCurrency(lineTaxAmount, 'USD'))
const totalTaxCrc = computed(() => sumLinesInCurrency(lineTaxAmount, 'CRC'))
const totalSaleUsd = computed(() => totalSaleBeforeTaxUsd.value + totalTaxUsd.value)
const totalSaleCrc = computed(() => totalSaleBeforeTaxCrc.value + totalTaxCrc.value)
const totalUtilityUsd = computed(() => totalSaleBeforeTaxUsd.value - totalCostUsd.value)
const totalUtilityCrc = computed(() => totalSaleBeforeTaxCrc.value - totalCostCrc.value)
const totalMarginPercentage = computed(() =>
  totalSaleBeforeTaxUsd.value > 0 ? (totalUtilityUsd.value / totalSaleBeforeTaxUsd.value) * 100 : 0,
)

const marketSaleBaseline = ref<Record<string, number>>({})

function rateLineTotalUsd(line: RateLine, field: 'costAmount' | 'saleAmount') {
  const quantity = Math.max(0, number(quantityForRateLine(line)))
  const currency = canonicalCurrencyCode(line)
  if (!['USD', 'CRC'].includes(currency)) return 0
  return convertUsdCrc(number(line[field]) * quantity, currency, 'USD')
}

// A saved rate is not in the transient multiCarrierSelectionMode: props.rateId
// disables that creation-only mode. Screen 8 must read persisted group snapshots
// instead, so closing/reopening the quotation never hides its sub-QUO accordions.
const hasSavedMultiQuote = computed(() =>
  Boolean(props.rateId && savedQuoteGroup.value && savedQuoteGroup.value.alternatives.length > 1),
)
const showSingleRoutePreview = computed(() =>
  !hasSavedMultiQuote.value && (!multiCarrierSelectionMode.value || carrierRouteCount.value === 1),
)
const savedMultiQuotePreviewCards = computed(() => {
  const primaryId = primarySavedGroupAlternative.value?.rateId
  const alternatives = [...(savedQuoteGroup.value?.alternatives ?? [])]
    .sort((left, right) => Number(right.rateId === primaryId) - Number(left.rateId === primaryId))
  const byId = new Map(savedGroupRates.value.map((rate) => [rate.id, rate]))
  return alternatives.flatMap((alternative, index) => {
    const rate = byId.get(alternative.rateId)
    if (!rate) return []
    const cost = number(rate.totalCostAmount)
    const sale = number(rate.totalSaleAmount)
    const freight = rate.rateDetails
      .filter((line) => line.costDetailType === 'Freight')
      .reduce((total, line) => total + number(line.commercialSaleSubtotal
        ?? number(line.saleAmount) * number(line.commercialQuantity ?? line.quantity ?? 1)), 0)
    return [{
      key: alternative.rateId,
      index,
      rate,
      option: alternative,
      currency: savedRateCurrencyValue(rate),
      freight,
      cost,
      sale,
      utility: sale - cost,
      margin: sale > 0 ? ((sale - cost) / sale) * 100 : 0,
    }]
  })
})

/** Screens 6/7 have separate draft lines. Screen 8 must never present only the active route as the group. */
const alternativePreviewCards = computed(() => selectedCarrierRoutes.value.map((route, index) => {
  const key = carrierRouteKey(route.poeId, route.carrierId)
  const active = route.poeId === form.destinationId && route.carrierId === form.carrierId
  const draft = optionDrafts.value[key]
  const allLines = active ? rateLines.value : (draft?.lines ?? [])
  const lines = allLines.filter((line) =>
    shouldIncludePricedLine(line, lineMatchesPickupCargoCondition(line)),
  )
  const costUsd = lines.reduce((sum, line) => sum + rateLineTotalUsd(line, 'costAmount'), 0)
  const saleUsd = lines.reduce((sum, line) => sum + rateLineTotalUsd(line, 'saleAmount'), 0)
  return {
    key, index, poeId: route.poeId, carrierId: route.carrierId,
    agentId: active ? form.agentId : (draft?.fields.agentId ?? ''),
    allIn: (active ? form.manualAllInPresentation : draft?.fields.manualAllInPresentation) ?? shouldUseFclPanamaCostaRicaAllIn({
      modality: form.modality,
      shipmentMode: 'Fcl',
      poe: findById(catalogs.poe, route.poeId),
      pod: selectedPod.value,
    }),
    imported: Boolean(active ? form.selectedImportRateId : draft?.fields.selectedImportRateId),
    lines, costUsd, saleUsd, utilityUsd: saleUsd - costUsd,
    margin: saleUsd > 0 ? ((saleUsd - costUsd) / saleUsd) * 100 : 0,
    ready: lines.length > 0 && Boolean(active ? form.agentId : draft?.fields.agentId),
    canSelectAllIn: active || Boolean(draft),
  }
}))

function selectAlternativeAllIn(poeId: string, carrierId: string, enabled: boolean) {
  if (props.viewOnly) return
  const key = carrierRouteKey(poeId, carrierId)
  if (poeId === form.destinationId && carrierId === form.carrierId) {
    form.manualAllInPresentation = enabled
    rememberCurrentCarrierDraft()
  } else {
    const draft = optionDrafts.value[key]
    if (draft) draft.fields.manualAllInPresentation = enabled
  }
}

async function editAlternativeFromPreview(poeId: string, carrierId: string, targetStep: 6 | 7 = 7) {
  rememberCurrentCarrierDraft()
  await activateCarrierRoute(poeId, carrierId)
  step.value = targetStep
  if (targetStep === 7) await loadCostsForSelectedAlternative()
}

function applyDraftMarketSaleSuggestion(targetSaleUsd: number) {
  if (props.viewOnly || !Number.isFinite(targetSaleUsd) || targetSaleUsd <= 0) return

  const currentIncluded = includedLines.value
  if (!currentIncluded.length) return

  // Cost never changes. The market target may be below the normal 12% margin
  // threshold; in that case Pricing can require approval, but this draft
  // suggestion stays close to the competitor market and never recommends a loss.
  const requestedTarget = Math.max(targetSaleUsd, totalCostUsd.value)

  const adjustable = currentIncluded.filter((line) => {
    const currency = canonicalCurrencyCode(line)
    return line.costDetailType !== 'AgentCharge'
      && ['USD', 'CRC'].includes(currency)
      && quantityForRateLine(line) > 0
  })

  if (!adjustable.length) {
    toastStore.warning(
      'Sin ventas ajustables',
      'No hay rubros de venta editables donde distribuir la sugerencia de mercado.',
    )
    return
  }

  if (!Object.keys(marketSaleBaseline.value).length) {
    marketSaleBaseline.value = Object.fromEntries(
      currentIncluded.map((line) => [line.key, number(line.saleAmount)]),
    )
  }

  const adjustableKeys = new Set(adjustable.map((line) => line.key))
  const protectedSaleUsd = currentIncluded
    .filter((line) => !adjustableKeys.has(line.key))
    .reduce((sum, line) => sum + rateLineTotalUsd(line, 'saleAmount'), 0)

  const states = adjustable.map((line) => ({
    line,
    saleTotalUsd: rateLineTotalUsd(line, 'saleAmount'),
    costTotalUsd: rateLineTotalUsd(line, 'costAmount'),
  }))

  const currentAdjustableSaleUsd = states.reduce(
    (sum, state) => sum + state.saleTotalUsd,
    0,
  )
  const targetAdjustableSaleUsd = Math.max(0, requestedTarget - protectedSaleUsd)
  const deltaUsd = targetAdjustableSaleUsd - currentAdjustableSaleUsd

  const applyTotalUsd = (line: RateLine, totalUsd: number) => {
    const quantity = Math.max(1, number(quantityForRateLine(line)))
    const currency = canonicalCurrencyCode(line) as 'USD' | 'CRC'
    const nativeTotal = convertUsdCrc(Math.max(0, totalUsd), 'USD', currency)
    line.saleAmount = Math.max(
      0,
      Math.round((nativeTotal / quantity) * 100) / 100,
    )
  }

  if (deltaUsd < -0.01 && currentAdjustableSaleUsd > 0) {
    // If the market asks us to come down, preserve the exact commercial shape:
    // every editable sale is reduced by the same proportion.
    const factor = Math.max(0, targetAdjustableSaleUsd / currentAdjustableSaleUsd)
    for (const state of states) {
      applyTotalUsd(state.line, state.saleTotalUsd * factor)
    }
  } else if (deltaUsd > 0.01) {
    const saleWeightTotal = states.reduce(
      (sum, state) => sum + Math.max(0, state.saleTotalUsd),
      0,
    )
    const costWeightTotal = states.reduce(
      (sum, state) => sum + Math.max(0, state.costTotalUsd),
      0,
    )

    const weighted = states.map((state) => {
      const saleShare = saleWeightTotal > 0
        ? Math.max(0, state.saleTotalUsd) / saleWeightTotal
        : 0
      const costShare = costWeightTotal > 0
        ? Math.max(0, state.costTotalUsd) / costWeightTotal
        : 0

      // 80% follows the sale structure the user already built.
      // 20% follows cost structure so the extra sale does not fall entirely
      // into freight when other editable charges also carry real cost.
      const weight = saleWeightTotal > 0
        ? (saleShare * 0.80) + (costShare * 0.20)
        : costShare

      return { ...state, weight }
    })

    const totalWeight = weighted.reduce((sum, state) => sum + state.weight, 0)

    for (const state of weighted) {
      const fallbackWeight = weighted.length > 0 ? 1 / weighted.length : 0
      const share = totalWeight > 0 ? state.weight / totalWeight : fallbackWeight
      applyTotalUsd(
        state.line,
        state.saleTotalUsd + (deltaUsd * share),
      )
    }
  }

  // Correct only the rounding residue. This should be cents, not a commercial
  // redistribution, so it goes to the line with the largest existing sale.
  const adjustedTotalUsd = adjustable.reduce(
    (sum, line) => sum + rateLineTotalUsd(line, 'saleAmount'),
    0,
  )
  const roundingResidualUsd = targetAdjustableSaleUsd - adjustedTotalUsd

  if (Math.abs(roundingResidualUsd) >= 0.01) {
    const residualLine = [...adjustable].sort(
      (left, right) =>
        rateLineTotalUsd(right, 'saleAmount') - rateLineTotalUsd(left, 'saleAmount'),
    )[0]

    if (residualLine) {
      applyTotalUsd(
        residualLine,
        rateLineTotalUsd(residualLine, 'saleAmount') + roundingResidualUsd,
      )
    }
  }

  const freightLines = adjustable.filter((line) => line.costDetailType === 'Freight')
  if (freightLines.length === 1) {
    form.freightSale = number(freightLines[0]?.saleAmount)
  }
}

const includedCurrencyCodes = computed(() => new Set(includedLines.value.map((line) => canonicalCurrencyCode(line)).filter(Boolean)))
const hasMixedCurrencies = computed(() => includedCurrencyCodes.value.size > 1)
// Compatibility aliases used by existing visual helpers. Header currency is still preserved in the persisted rate.
const totalCost = computed(() => String(selectedCurrency.value?.code ?? '').toUpperCase() === 'CRC' ? totalCostCrc.value : totalCostUsd.value)
const totalSale = computed(() => String(selectedCurrency.value?.code ?? '').toUpperCase() === 'CRC' ? totalSaleCrc.value : totalSaleUsd.value)
const totalUtility = computed(() => String(selectedCurrency.value?.code ?? '').toUpperCase() === 'CRC' ? totalUtilityCrc.value : totalUtilityUsd.value)

function financialTone(value: number) {
  if (value < 0) return 'danger'
  if (value > 0) return 'success'
  return 'neutral'
}

function validityTone(validTo: string) {
  const days = remainingValidityDays(validTo)
  if (days <= 3) return 'danger'
  if (days <= 7) return 'warning'
  return 'success'
}

// Ventas debe indicar la condición aduanera antes de avanzar.
const sellerCargoConditionReady = computed(() => {
  if (!props.sellerRequestMode) return true
  const valid = (value: PickupCargoCondition | null | undefined | '') =>
    value === 'FiscalCargo' || value === 'NationalizedCargo'
  if (selectedIncotermCode.value === 'EXW') {
    return pickupLocations.value.length > 0 && pickupLocations.value.every((pickup) => valid(pickup.cargoCondition))
  }
  return valid(form.cargoCondition)
})

// FCL/LCL maritimos require the final destination (POD), in both
// seller requests and Pricing quotations. Other modalities are unchanged.
const maritimePodRequired = computed(() =>
  form.modality === 'Maritime' &&
  (shipmentModeForApi.value === 'Fcl' || shipmentModeForApi.value === 'Lcl'),
)

// Keep the rendered carrier field and its required-field feedback in sync.
const carrierRequiredForStepSix = computed(() =>
  requiresMaritimeCarrier(form.modality, shipmentModeForApi.value),
)

const canNext = computed(() => {
  if (step.value === 1) return Boolean(form.modality)
  if (step.value === 2) return Boolean(form.shipmentMode)
  if (step.value === 3) {
    return Boolean(
      form.originId &&
      form.destinationId &&
      selectedEquipment.value &&
      form.equipmentQuantity > 0 &&
      form.incotermId &&
      form.serviceIds.length &&
      form.loadDate &&
      (!props.sellerRequestMode || Boolean(form.clientId || form.clientName.trim())) &&
      (!form.clientId || Boolean(direction.value)) &&
      exwLocationReady.value &&
      fcaLocationReady.value &&
      inlandServiceLocationsReady.value &&
      sellerCargoConditionReady.value,
    )
  }
  if (step.value === 4) {
    if (!consolidatedCargoMode.value) return true
    return Boolean(
      form.cargoPallets > 0 &&
      form.cargoLengthCm > 0 &&
      form.cargoWidthCm > 0 &&
      form.cargoHeightCm > 0,
    )
  }
  if (step.value === 5) return multiCarrierSelectionMode.value
    ? currentPoeCarrierIds.value.length > 0
    : Boolean(form.selectedImportRateId || form.manualRate || availableRates.value.length === 0)
  if (step.value === 6) return Boolean(form.agentId && form.carrierId && form.currencyId && form.freightCost >= 0 && form.freightSale >= 0)
  return true
})

// Each requirement is derived from the same conditions that gate the wizard.
// Errors disappear immediately as the user fills the corresponding field.
const requiredStepIssues = computed<RequiredFieldIssue[]>(() => {
  const issues: RequiredFieldIssue[] = []
  const add = (missing: boolean, key: string, label: string) => {
    if (missing) issues.push({ key, label })
  }

  if (step.value === 1) add(!form.modality, 'modality', 'Modalidad')
  if (step.value === 2) add(!form.shipmentMode, 'shipmentMode', 'Tipo de embarque')
  if (step.value === 3) {
    add(props.sellerRequestMode && !form.clientId && !form.clientName.trim(), 'client', 'Cliente')
    add(Boolean(form.clientId && !direction.value), 'clientCountry', 'País del cliente y de POL/POD en CRM/Config')
    add(!form.originId, 'originId', 'Origen (POL)')
    add(!form.destinationId, 'destinationId', 'Entrada (POE)')
    add(maritimePodRequired.value && !String(form.podId ?? '').trim(), 'podId', 'POD (destino final)')
    // FCL uses the split container picker, which resolves size + kind into
    // form.equipmentId. The old form.equipmentSize control is hidden there.
    const standaloneEquipmentSelectorVisible =
      shipmentModeForApi.value !== 'Fcl'
      && shipmentModeForApi.value !== 'Lcl'
      && shipmentModeForApi.value !== 'Ltl'
    add(Boolean(standaloneEquipmentSelectorVisible && equipmentHasSizes.value && !form.equipmentSize), 'equipmentSize', 'Tamaño de equipo')
    add(form.modality !== 'Air' && !['Lcl', 'Ltl'].includes(shipmentModeForApi.value) && !selectedEquipment.value, 'equipmentType', 'Tipo de equipo')
    add(form.modality !== 'Air' && !['Lcl', 'Ltl'].includes(shipmentModeForApi.value) && !(form.equipmentQuantity > 0), 'equipmentQuantity', 'Cantidad de equipo')
    add(!form.incotermId, 'incotermId', 'Incoterm')
    add(!form.serviceIds.length, 'serviceIds', 'Servicios')
    add(!form.loadDate, 'loadDate', 'Fecha de carga lista')
    if (selectedIncotermCode.value === 'EXW') {
      add(!requiredExwPickupService.value, 'serviceIds', 'Servicio Transporte recolección no disponible en catálogo')
      add(!exwLocationReady.value, 'inlandPickupLocation', 'Transporte de recolección: guarde la dirección')
      add(!sellerCargoConditionReady.value, 'pickupCargoCondition', 'Condición aduanera de las recolectas')
    } else {
      if (selectedIncotermCode.value === 'FCA') {
        add(!fcaLocationReady.value, catalogs.warehouses.length ? 'warehouseId' : 'pickupAddress', 'Dirección o WHS (FCA)')
      }
      add(!sellerCargoConditionReady.value, 'cargoCondition', 'Condición de carga')
    }
    add(selectedIncotermCode.value !== 'EXW' && inlandPickupServiceSelected.value && !form.inlandPickupLocation?.address?.trim(), 'inlandPickupLocation', 'Dirección del transporte de recolección')
    add(inlandDeliveryServiceSelected.value && !form.inlandDeliveryLocation?.address?.trim(), 'inlandDeliveryLocation', 'Dirección del transporte de entrega')
  }
  if (step.value === 4) {
    // El peso es obligatorio en TODOS los embarques. Para LCL/LTL lo
    // calcula el formulario desde las líneas, sin multiplicarlo de nuevo.
    add(!(number(form.cargoWeightKg) > 0), 'cargoWeightKg', 'Peso total de la carga (kg)')
    // Pedir Seguro de carga sin valor declarado produce un seguro de USD 0.
    add(cargoInsuranceSelected.value && !(number(form.cargoValue) > 0),
      'cargoValue', 'Valor declarado para Seguro de carga')
    if (consolidatedCargoMode.value) {
      // Tarimas may legitimately be zero when every cargo line is a box or
      // loose package. The generated line validation checks each quantity.
      add(!(form.cargoLengthCm > 0), 'cargoLengthCm', 'Largo')
      add(!(form.cargoWidthCm > 0), 'cargoWidthCm', 'Ancho')
      add(!(form.cargoHeightCm > 0), 'cargoHeightCm', 'Alto')
    }
  }
  if (step.value === 5 && props.rateRequestId && form.clientId) {
    add(!direction.value, 'clientCountry', 'País del cliente y país de origen/destino')
  }
  if (step.value === 5 && !props.rateId) {
    if (multiCarrierSelectionMode.value) {
      add(!currentPoeCarrierIds.value.length, 'carrierIdsByPoe', 'Seleccione navieras para este POE')
    } else {
      add(!form.selectedImportRateId && !form.manualRate && availableRates.value.length > 0, 'selectedImportRateId', 'Tarifa preaprobada o captura manual')
    }
  }
  if (step.value === 6) {
    // LCL chooses its own source; land LTL/FTL and air have no naviera.
    // Only show this error when the maritime carrier selector is visible.
    add(!form.agentId, 'agentId', shipmentModeForApi.value === 'Lcl' ? 'Agente / coloader' : 'Agente')
    add(carrierRequiredForStepSix.value && !form.carrierId, 'carrierId', 'Naviera / proveedor')
    add(!form.currencyId, 'currencyId', 'Moneda')
    add(!(form.freightCost >= 0), 'freightCost', 'Flete: costo')
    add(!(form.freightSale >= 0), 'freightSale', 'Flete: venta')
    for (const equipment of operationsPendingFclFreight?.() ?? [])
      add(true, 'fclFreight:' + equipment, 'Flete: costo y venta de ' + equipment)
  }
  if (step.value === 7) {
    add(!(Number(exchangeRatePurchase.value) > 0), 'exchangeRatePurchase', 'Tipo de cambio: compra')
    add(!(Number(exchangeRateSale.value) > 0), 'exchangeRateSale', 'Tipo de cambio: venta')
  }
  if (step.value === 8) {
    add(includedLines.value.length === 0, 'rateLines', 'Líneas de costo y venta')
  }
  return issues
})

const { fieldError, isInvalid, missingFields, validationAttempted, resetValidation, validateRequiredFields } =
  useRequiredFieldFeedback(() => requiredStepIssues.value)

// Submission may happen from Pantalla 4 (Ventas) or Pantalla 8 (Pricing),
// where requiredStepIssues only evaluates the CURRENT screen. Revisit 3 and
// report the missing POD instead of submitting a quote/request with null POD.
// Save requests can be submitted from step 4; rate revisions from step 8.
// Never bypass cargo validation just because another screen is active.
function validateCargoBeforeSaving() {
  if (number(form.cargoWeightKg) > 0 &&
      (!cargoInsuranceSelected.value || number(form.cargoValue) > 0)) return true
  return reportSaveRequirement(4, number(form.cargoWeightKg) <= 0 ? 'Peso total de la carga (kg)' : 'Valor declarado para Seguro de carga')
}

function reportSaveRequirement(screen: number, fields: string) {
  if (!props.operationsReviewId) {
    step.value = screen
    void Promise.resolve().then(() => { validateRequiredFields() })
  }
  saveButtonFeedback.value = 'No se envió la tarifa al backend. Pantalla ' + screen + ': ' + fields + '.'
  toastStore.warning('Datos obligatorios', fields)
  return false
}

function validateMaritimePodBeforeSaving() {
  if (!maritimePodRequired.value || String(form.podId ?? '').trim()) return true
  return reportSaveRequirement(3, 'POD (destino final)')
}

function detailTypeForService(service: CatalogItemSelectDto): CostDetailType {
  const value = normalizeCatalogValue(displayValue(service))
  if (value.includes('transporte internacional')) return 'Freight'
  if (value.includes('seguro') && value.includes('carga')) return 'Insurance'
  if (value.includes('aduana')) return 'CustomsCharge'
  if (value.includes('transporte entrega') || value.includes('transporte recoleccion')) return 'InlandTransport'
  return 'Other'
}

function sectionFromPortRole(
  role: CostPortRole | null | undefined,
  detailType: CostDetailType,
): RateSection | null {
  if (!role || role === 'Any') return null
  if (role === 'Pol') {
    return detailType === 'InlandTransport' ? 'pickup_origin' : 'origin_charges'
  }
  return detailType === 'InlandTransport' ? 'delivery_destination' : 'destination_charges'
}

function explicitSectionFromName(name = ''): RateSection | null {
  const normalized = normalizeCatalogValue(name)
  const mentionsOrigin = /(^| )(origen|origin)( |$)/.test(normalized)
  const mentionsDestination = /(^| )(destino|destination)( |$)/.test(normalized)
  const mentionsPickup = /recole|pick\s*up/.test(normalized)
  const mentionsDelivery = /entrega|delivery/.test(normalized)

  if (mentionsPickup) return 'pickup_origin'
  if (mentionsDelivery) return 'delivery_destination'
  if (mentionsOrigin && !mentionsDestination) return 'origin_charges'
  if (mentionsDestination && !mentionsOrigin) return 'destination_charges'
  return null
}

function sectionForDetail(type: CostDetailType, name = ''): RateSection {
  const normalized = normalizeCatalogValue(name)
  const explicitSection = type === 'Freight' ? null : explicitSectionFromName(name)

  if (explicitSection) return explicitSection
  if (type === 'Freight') return 'international_freight'
  if (type === 'OriginCharge') return 'origin_charges'
  if (type === 'DestinationCharge' || type === 'Insurance') return 'destination_charges'
  if (type === 'PortCharge') return /(^| )(origen|origin)( |$)/.test(normalized) ? 'origin_charges' : 'destination_charges'
  if (type === 'InlandTransport') {
    return /recole|pick\s*up|(^| )(origen|origin)( |$)/.test(normalized)
      ? 'pickup_origin'
      : 'delivery_destination'
  }
  if (type === 'CustomsCharge') {
    return /(^| )(origen|origin)( |$)|exterior|export/.test(normalized)
      ? 'origin_charges'
      : 'destination_charges'
  }
  if (type === 'AgentCharge') {
    return normalizeCatalogValue(direction.value).includes('exportacion')
      ? 'origin_charges'
      : 'destination_charges'
  }
  if (type === 'Documentation') return 'international_freight'
  return 'destination_charges'
}

function sectionForCost(cost: CostSelectDto): RateSection {
  // A freight leg stays in the international freight block regardless of POE/POD.
  // Multimodal terrestrial freight is not a destination surcharge.
  if (cost.costDetailType === 'Freight') return 'international_freight'
  const explicitSection = explicitSectionFromName(cost.name)
  if (explicitSection) return explicitSection

  const byPortRole = sectionFromPortRole(cost.portRole, cost.costDetailType)
  if (byPortRole) return byPortRole

  if (cost.polId && !cost.poeId && !cost.podId) {
    return cost.costDetailType === 'InlandTransport' ? 'pickup_origin' : 'origin_charges'
  }
  if ((cost.poeId || cost.podId) && !cost.polId) {
    return cost.costDetailType === 'InlandTransport'
      ? 'delivery_destination'
      : 'destination_charges'
  }

  return sectionForDetail(cost.costDetailType, cost.name)
}

function sectionForManual(section: RateSection): CostDetailType {
  if (section === 'international_freight') return 'Freight'
  if (section === 'origin_charges') return 'OriginCharge'
  if (section === 'destination_charges') return 'DestinationCharge'
  if (section === 'pickup_origin' || section === 'delivery_destination') return 'InlandTransport'
  return 'Other'
}

function defaultChargeBasis(type: CostDetailType): ChargeBasis {
  // Air LCL freight is billed by weight (KG), never by maritime chargeable CBM.
  if (type === 'Freight' && form.modality === 'Air' && shipmentModeForApi.value === 'Lcl') return 'PerKg'
  if (type === 'Documentation') return 'PerDocument'
  if (type === 'Freight' || type === 'InlandTransport') {
    if (shipmentModeForApi.value === 'Fcl') return 'PerContainer'
    if (shipmentModeForApi.value === 'Ftl') return 'PerTruck'
    if (shipmentModeForApi.value === 'Lcl' || shipmentModeForApi.value === 'Ltl') {
      return 'PerChargeableCbm'
    }
  }
  return 'PerShipment'
}

function pickupCargoConditionsMatch(conditions: readonly string[] | null | undefined) {
  const selected = conditions ?? []
  const requiresFiscal = selected.includes('FiscalCargo')
  const requiresNationalized = selected.includes('NationalizedCargo')
  if (!requiresFiscal && !requiresNationalized) return true
  if (selectedIncotermCode.value !== 'EXW') return false
  return pickupLocations.value.some((pickup) =>
    (requiresFiscal && pickup.cargoCondition === 'FiscalCargo')
    || (requiresNationalized && pickup.cargoCondition === 'NationalizedCargo'),
  )
}

function pickupQuantityForConditions(conditions: readonly string[] | null | undefined) {
  if (selectedIncotermCode.value !== 'EXW') return 1
  const selected = conditions ?? []
  const requiresFiscal = selected.includes('FiscalCargo')
  const requiresNationalized = selected.includes('NationalizedCargo')
  if (!requiresFiscal && !requiresNationalized) return pickupLocations.value.length
  return pickupLocations.value.filter((pickup) =>
    (requiresFiscal && pickup.cargoCondition === 'FiscalCargo')
    || (requiresNationalized && pickup.cargoCondition === 'NationalizedCargo'),
  ).length
}

function quantityForChargeBasis(basis: ChargeBasis, conditions: readonly string[] | null | undefined = []) {
  if (basis === 'PerContainer' || basis === 'PerTruck') return Math.max(1, form.equipmentQuantity)
  if (basis === 'PerTeu') {
    const equipment = `${selectedEquipment.value?.code ?? ''} ${displayValue(selectedEquipment.value)}`
    const multiplier = /(^|\D)20(\D|$)/.test(equipment) ? 1 : 2
    return Math.max(1, form.equipmentQuantity) * multiplier
  }
  if (basis === 'PerPickup') return pickupQuantityForConditions(conditions)
  return 1
}

function operationalConditionsForLine(line: RateLine) {
  if (!line.costId) return [] as string[]
  return costs.value.find((cost) => cost.id === line.costId)?.operationalConditions ?? []
}

function lineMatchesPickupCargoCondition(line: RateLine) {
  return pickupCargoConditionsMatch(operationalConditionsForLine(line))
}

function isFlatPickupLine(line: Pick<RateLine, 'name'>) {
  const normalized = normalizeCatalogValue(line.name)
  return normalized.startsWith('recolecta')
    || normalized.startsWith('recoleccion')
    || normalized.startsWith('pickup')
    || normalized.startsWith('pick up')
}

function effectiveChargeBasisForLine(line: RateLine): ChargeBasis {
  if (line.key.startsWith('operations-extra:') || (props.operationsReviewId && line.detailId)) return line.chargeBasis
  // Own-LCL CFS is billable CBM, including legacy quotations stored as PerCbm.
  if (form.modality === 'Maritime' && shipmentModeForApi.value === 'Lcl'
    && !isMiamiLcl.value && normalizeCatalogValue(line.name) === 'cfs'
    && /LCL\s*PROPIO|ConsolidadoId:|Fuente LCL:\s*Propio/i.test(String(line.notes ?? ''))) {
    return 'PerChargeableCbm'
  }
  // An own maritime LCL consolidation bills its international freight by
  // chargeable CBM. Old air-to-maritime edits can retain PerKg on that row.
  // Preserve CFS (chargeable CBM), Miami (CFT), and other service bases.
  if (form.modality === 'Maritime' && shipmentModeForApi.value === 'Lcl'
    && line.costDetailType === 'Freight'
    && ['PerKg', 'PerLb', 'Per100Kg', 'PerTon'].includes(line.chargeBasis)
    && (/LCL\s*PROPIO|ConsolidadoId:|Fuente LCL:\s*Propio/i.test(String(line.notes ?? ''))
      || (editingRate.value !== null && isOwnMaritimeLclRate(editingRate.value)))) {
    return 'PerChargeableCbm'
  }
  return resolvePickupChargeBasis(
    shipmentModeForApi.value,
    isFlatPickupLine(line),
    Boolean(line.manual),
    Boolean(props.viewOnly),
    line.chargeBasis,
  )
}

// Keep manual selections and persisted catalog charges consistent when a
// historical FCL quote is opened for editing or the shipment mode changes.
watch(
  () => [shipmentModeForApi.value, ...rateLines.value.map((line) => `${line.name}:${line.chargeBasis}`)],
  () => {
    if (props.viewOnly || shipmentModeForApi.value !== 'Fcl') return
    rateLines.value.forEach((line) => {
      if (!line.key.startsWith('operations-extra:') && !(props.operationsReviewId && line.detailId) && isFlatPickupLine(line) && line.chargeBasis !== 'PerContainer') {
        line.chargeBasis = 'PerContainer'
      }
    })
  },
  { immediate: true },
)

function pricingOperationsEquipmentCargo(allocations?: { containerTypeId: string; quantity: number }[]) {
  if (!['Fcl', 'Ftl'].includes(shipmentModeForApi.value)) return
  if (props.operationsEquipmentWeightDraft.length) {
    const cargo = operationsEquipmentCargoLines(props.operationsEquipmentWeightDraft)
    return cargo.length ? cargo : undefined
  }
  const rate = editingRate.value
  if (!allocations || !rate || rate.shipmentMode !== shipmentModeForApi.value ||
      number(rate.totalWeightKg) !== number(form.cargoWeightKg)) return
  const containers = rate.containers ?? []
  if (allocations.length !== containers.length || allocations.some(group => !containers.some(row =>
    row.containerTypeId === group.containerTypeId && row.quantity === group.quantity))) return
  return rate.cargoLines.length && rate.cargoLines.every(line => line.operationsCargo)
    ? rate.cargoLines : undefined
}

function operationsFullVolumeCbm() {
  if (!props.operationsReviewId || !['Fcl', 'Ftl'].includes(shipmentModeForApi.value)) return null
  const units = props.operationsEquipmentWeightDraft.flatMap(group => group.units ?? [])
  const volume = units.length && units.every(unit => typeof unit.volumeCbm === 'number')
    ? units.reduce((sum, unit) => sum + unit.volumeCbm!, 0) : null
  return volume ?? cargoMeasurements.value.physicalVolumeCbm ?? editingRate.value?.totalVolumeCbm ?? null
}

function cargoPhysicalVolumeCbm() {
  return cargoMeasurements.value.physicalVolumeCbm ?? lclDimensionalCbm.value
}
function cargoPhysicalWeightKg() {
  return cargoMeasurements.value.physicalWeightKg ?? Math.max(0, number(form.cargoWeightKg))
}
function cargoBillingWeightKg() {
  if (cargoMeasurements.value.chargeableWeightKg != null) return cargoMeasurements.value.chargeableWeightKg
  const factor = operationsAirCargoFactor.value ?? cargoMeasurements.value.airFactor ?? 6000
  return form.modality === 'Air' ? Math.max(cargoPhysicalWeightKg(), cargoPhysicalVolumeCbm() * 1e6 / factor) : cargoPhysicalWeightKg()
}
function cargoBillingVolumeCbm() {
  if (cargoMeasurements.value.chargeableVolumeCbm != null) return cargoMeasurements.value.chargeableVolumeCbm
  if (form.modality === 'Air') return cargoPhysicalVolumeCbm()
  if (viewingOperationsLclRevision.value && editingRate.value?.cargoMeasurements)
    return editingRate.value.cargoMeasurements.chargeableVolumeCbm
  const reservedExtra = operationsLclVolume.value?.reservedExtraCbm
    ?? Math.max(0, lclDimensionalCbm.value - cargoPhysicalVolumeCbm())
  return Math.max(cargoPhysicalVolumeCbm() + reservedExtra,
    cargoBillingWeightKg() / Math.max(1, consolidatedKgPerCbm.value))
}
const effectiveCargoMeasurements = computed<CargoMeasurementOverrides>(() => ({
  physicalVolumeCbm: cargoPhysicalVolumeCbm(), physicalWeightKg: cargoPhysicalWeightKg(),
  chargeableVolumeCbm: cargoBillingVolumeCbm(), chargeableWeightKg: cargoBillingWeightKg(),
}))
function cargoMeasurementsPayload(): CargoMeasurementOverrides | undefined {
  if (!consolidatedCargoMode.value) return undefined
  return {
    physicalVolumeCbm: cargoMeasurements.value.physicalVolumeCbm ?? null,
    physicalWeightKg: cargoMeasurements.value.physicalWeightKg ?? null,
    chargeableVolumeCbm: cargoMeasurements.value.chargeableVolumeCbm ?? null,
    chargeableWeightKg: cargoMeasurements.value.chargeableWeightKg ?? null,
    airFactor: form.modality === 'Air' ? operationsAirCargoFactor.value ?? cargoMeasurements.value.airFactor ?? 6000 : null,
  }
}
function applyOperationsMeasurements(checkOnly: boolean) {
  const cargoChanged = props.operationsCargoDraft.length > 0 || props.operationsMeasurementDraft.some(
    change => change.key === 'physicalVolumeCbm' || change.key === 'physicalWeightKg',
  ) || props.operationsFieldDraft.some(change => ['cargoLengthCm', 'cargoWidthCm', 'cargoHeightCm'].includes(change.field))
  if (!props.operationsMeasurementDraft.length && !cargoChanged) return true
  if (!consolidatedCargoMode.value) return false
  if (!checkOnly) {
    const next = { ...cargoMeasurements.value }
    if (cargoChanged) {
      next.chargeableVolumeCbm = null
      next.chargeableWeightKg = null
    }
    for (const change of props.operationsMeasurementDraft) {
      const billable = change.key === 'chargeableVolumeCbm' || change.key === 'chargeableWeightKg'
      next[change.key] = change.manual || change === operationsLclVolume.value || (!billable &&
        Math.abs(Number(effectiveCargoMeasurements.value[change.key]) - change.value) > 0.00005) ? change.value : null
    }
    cargoMeasurements.value = next
  }
  return props.operationsMeasurementDraft.every(change =>
    Math.abs(Number(effectiveCargoMeasurements.value[change.key]) - change.value) <= 0.00005)
}
function quantityForRateLine(line: RateLine) {
  const operationsQuantity = props.operationsAdditionalCostDraft.find(change => line.key === 'operations-extra:' + change.lineId)?.quantity
  if (operationsQuantity != null) return operationsQuantity
  if (line.detailId && line.quantityOverride != null &&
    (props.operationsCostOnly || (persistedBillingContext === billingContext() &&
      editingRate.value?.rateDetails.find(detail => detail.id === line.detailId)?.chargeBasis === line.chargeBasis)))
    return line.quantityOverride
  // LCL/non-FCL catalog pickup remains flat; FCL uses container quantity.
  if (pickupUsesFlatQuantity(shipmentModeForApi.value, isFlatPickupLine(line), Boolean(line.manual))) return 1

  if (consolidatedCargoMode.value) {
    const basis = effectiveChargeBasisForLine(line)
    if (basis === 'PerKg') return cargoBillingWeightKg()
    if (basis === 'PerLb') return cargoBillingWeightKg() * 2.20462262
    if (basis === 'Per100Kg') return cargoBillingWeightKg() / 100
    if (basis === 'PerTon') return cargoBillingWeightKg() / 1000
    if (basis === 'PerCbm') return Math.max(0.001, cargoPhysicalVolumeCbm())
    if (basis === 'PerCft') return Math.max(0.001, cargoPhysicalVolumeCbm() * 35.31466672148859)
    if (basis === 'PerChargeableCbm') return Math.max(form.modality === 'Air' ? 0.001 : 1, cargoBillingVolumeCbm())
    if (basis === 'PerChargeableCft' && (cargoMeasurements.value.chargeableVolumeCbm != null ||
      operationsLclVolume.value && !isMiamiLcl.value)) {
      const cbm = cargoBillingVolumeCbm()
      const billableCbm = operationsLclVolume.value && cargoMeasurements.value.chargeableVolumeCbm == null
        ? Math.max(1, cbm) : cbm
      return Math.max(0.001, billableCbm * 35.31466672148859)
    }
  }

  const fullVolume = operationsFullVolumeCbm()
  if (fullVolume != null && fullVolume > 0) {
    const basis = effectiveChargeBasisForLine(line)
    if (basis === 'PerCbm' || basis === 'PerChargeableCbm') return fullVolume
    if (basis === 'PerCft' || basis === 'PerChargeableCft') return fullVolume * 35.31466672148859
  }
  const explicitQuantity = number((line as RateLine & { quantityOverride?: number | null }).quantityOverride)

  // Only synthetic mixed-FCL freight rows own an explicit quantity. Persisted details
  // use the current wizard quantity so editing 1 -> 3 containers updates Pantalla 7/8.
  const mixedFclFreightQuantity =
    shipmentModeForApi.value === 'Fcl'
    && line.costDetailType === 'Freight'
    && String(line.key ?? '').startsWith('freight:')
    && explicitQuantity > 0

  if (mixedFclFreightQuantity) return explicitQuantity
  return quantityForChargeBasis(effectiveChargeBasisForLine(line), operationalConditionsForLine(line))
}

function detailTypeLabel(type: CostDetailType) {
  return ({
    Freight: 'Flete internacional',
    AgentCharge: 'Costo de agente',
    OriginCharge: 'Cargo en origen',
    DestinationCharge: 'Cargo en destino',
    PortCharge: 'Cargo portuario',
    CustomsCharge: 'Aduana',
    InlandTransport: 'Transporte interno',
    Documentation: 'Documentación',
    Insurance: 'Seguro',
    Other: 'Otro',
  } as Record<CostDetailType, string>)[type]
}

function chargeBasisLabel(basis: ChargeBasis) {
  return ({
    PerShipment: 'Por embarque',
    PerService: 'Por Servicio',
    PerContainer: 'Por contenedor',
    PerTeu: 'Por TEU',
    PerPickup: 'Por recolecta',
    PerTruck: 'Por camión',
    PerCbm: 'Por CBM',
    PerChargeableCbm: 'Por CBM cobrable',
    PerCft: 'Por CFT',
    PerChargeableCft: 'Por CFT cobrable',
    PerKg: 'Por kg',
    PerLb: 'Por lb',
    Per100Kg: 'Por 100 kg',
    PerTon: 'Por tonelada',
    PerPallet: 'Por pallet',
    PerPackage: 'Por bulto',
    PerDocument: 'Por documento',
  } as Record<ChargeBasis, string>)[basis]
}

const manualChargeBasisOptions = computed(() => ([
  'PerShipment',
  'PerService',
  'PerContainer',
  'PerTruck',
  'PerTeu',
  'PerPickup',
  'PerCbm',
  'PerChargeableCbm',
  'PerCft',
  'PerChargeableCft',
  'PerKg',
  'PerLb',
  'Per100Kg',
  'PerTon',
  'PerPallet',
  'PerPackage',
  'PerDocument',
] as ChargeBasis[]).filter((value) => (value !== 'PerLb' || form.modality === 'Air') && !airIncompatibleChargeBasis(value))
  .map((value) => ({ value, label: chargeBasisLabel(value) })))


function costContextLabel(cost: CostSelectDto) {
  const parts: string[] = []
  if (cost.agentName) parts.push(`Agente: ${cost.agentName}`)
  if (cost.carrierName) parts.push(`Naviera: ${cost.carrierName}`)
  if (cost.polName) parts.push(`POL: ${cost.polName}`)
  if (cost.poeName) parts.push(`POE: ${cost.poeName}`)
  if (cost.podName) parts.push(`POD: ${cost.podName}`)
  if (cost.portName && !parts.some((part) => part.includes(cost.portName!))) {
    const role = cost.portRole && cost.portRole !== 'Any' ? cost.portRole.toUpperCase() : 'Puerto'
    parts.push(`${role}: ${cost.portName}`)
  }
  return parts.join(' · ') || null
}


function isOwnLclCarrierCatalogCost(cost: CostSelectDto) {
  return Boolean(cost.carrierId || (Array.isArray(cost.carriers) && cost.carriers.length))
}

function resolvedConditionalCost(cost: CostSelectDto) {
  const cargo = {
    weightKg: number(form.cargoWeightKg) > 0 ? number(form.cargoWeightKg) : null,
    storageDays: number(form.storageDays) > 0 ? Math.trunc(number(form.storageDays)) : null,
    volumeCbm: consolidatedCargoMode.value ? cargoPhysicalVolumeCbm() : operationsFullVolumeCbm() ?? lclDimensionalCbm.value,
    packages: number(form.cargoPackages) > 0
      ? Math.trunc(number(form.cargoPackages))
      : consolidatedCargoMode.value && number(form.cargoPallets) > 0
        ? Math.trunc(number(form.cargoPallets)) : null,
    containerTypeId: form.equipmentId || selectedEquipment.value?.id || null,
    containerQuantity: Math.max(1, number(form.equipmentQuantity)),
    teuQuantity: Math.max(1, number(form.equipmentQuantity)) *
      (/20/.test(String(selectedEquipment.value?.code ?? '')) ? 1 : 2),
  }
  const base = cost.tierUnitResolved ? { costAmount: cost.costAmount, saleAmount: cost.saleAmount } :
    resolveCostPricing(cost, cargo)
  if (!base || props.rateId || customerPreferentialAccountId.value !== form.clientId) return base
  // CRM's service qualifiers describe the quotation, not only the supplier's
  // Cost.services (a document surcharge may have no overlap with selected services).
  const quoteServices = selectedServices.value.map(service => String(service.code ?? '').trim()).filter(Boolean)
  const configured = { ...cost, chargeBasis: cost.chargeBasis ?? defaultChargeBasis(cost.costDetailType) }
  const selectedContext = currentPreferentialContext(quoteServices)
  const direct = customerPreferentialAmounts(configured, base, customerPreferentialRates.value,
    selectedContext, cargo, costs.value)
  if (direct.agreement) return direct
  // The CRM editor uses Pricing codes, whereas the wizard can receive Config
  // codes for the same selected catalog IDs. Retry only an ID-proven alias.
  return customerPreferentialAmounts(configured, base, customerPreferentialRates.value,
    customerPreferentialCatalogContext(selectedContext, costs.value, {
      polId: form.originId, poeId: form.destinationId,
      podId: form.podId, carrierId: form.carrierId,
    }), cargo, costs.value)
}

function airIncompatibleChargeBasis(basis?: string | null) {
  return form.modality === 'Air' && ['PerContainer', 'PerTeu', 'PerTruck'].includes(basis ?? '')
}

function isAirMaritimeCost(cost: { name: string; operationalConditions?: readonly string[] | null; chargeBasis?: string | null }) {
  return form.modality === 'Air' && (
    cost.operationalConditions?.some(condition => ['Anticipado', 'Redestino', 'CarrierHaulage', 'EmptyReturn', 'ElectronicSeal'].includes(condition))
    || /\b(muellaje|redestino|naviera)\b|^anticipado\b/.test(normalizeCatalogValue(cost.name))
    || airIncompatibleChargeBasis(cost.chargeBasis)
  )
}

function applicableCost(cost: CostSelectDto) {
  if (isAirMaritimeCost(cost)) return false
  // Fiscal storage days are not freight free days. Require the actual operator
  // measurement before showing any automatically priced warehouse line.
  if (cost.services?.some((service) =>
    isStorageService(`${service.name} ${service.code}`)
  ) && !(number(form.storageDays) > 0)) return false
  if (!resolvedConditionalCost(cost)) return false
  // Un coloader utiliza su propio tarifario, no los cargos de navieras LCL
  // configurados para consolidaciones propias.
  if ((shipmentModeForApi.value === 'Lcl' && (() => {
    const notes = editingRate.value?.rateDetails?.map((detail) => String(detail.notes ?? '')) ?? []
    const own = notes.some((note) => /Fuente LCL:\s*Propio|LCL\s*PROPIO|ConsolidadoId:/i.test(note))
    return notes.some((note) => /Fuente LCL:\s*Coloader/i.test(note))
      || (Boolean(editingRate.value) && !own)
  })()) && isOwnLclCarrierCatalogCost(cost)) return false
  // Los costos por contenedor/camión no pertenecen al LCL; para las otras
  // modalidades consolidadas tampoco aceptar costos sin modalidad definida.
  const mode = shipmentModeForApi.value
  const isFullUnitCost = cost.chargeBasis === 'PerContainer' || cost.chargeBasis === 'PerTruck'
  if (isFullUnitCost && (mode === 'Lcl'
      || ((mode === 'Ltl' || mode === 'AirConsol') && !cost.shipmentMode))) return false
  if (cost.services?.length && !cost.services.some((service) => form.serviceIds.includes(service.id))) return false
  if (cost.shipmentMode && String(cost.shipmentMode) !== 'Any' && cost.shipmentMode !== shipmentModeForApi.value) return false
  if (cost.incoterms?.length && !cost.incoterms.some((incoterm) => incoterm.id === form.incotermId)) return false
  if (!pickupCargoConditionsMatch(cost.operationalConditions)) return false
  if (!costRelationMatches(cost.carriers, cost.carrierId, form.carrierId)) return false
  if (!costRelationMatches(cost.agents, cost.agentId, form.agentId)) return false
  if (!costRelationMatches(cost.pols, cost.polId, form.originId)) return false
  if (!costRelationMatches(cost.poes, cost.poeId, form.destinationId)) return false
  if (!costRelationMatches(cost.pods, cost.podId, form.podId)) return false
  // Multiple selections returned by Pricing are authoritative; singular port IDs
  // are legacy snapshots, not exclusions for a second selected POE or POD.
  if (!costLegacyPortMatches(cost, {
    polId: form.originId, poeId: form.destinationId, podId: form.podId,
  })) return false

  return true
}

function costSpecificity(cost: CostSelectDto) {
  let score = 0
  if (cost.shipmentMode) score += 2
  if (cost.incoterms?.length) score += 2
  if (cost.services?.length) score += 2
  if (cost.carrierId) score += 3
  if (cost.agentId) score += 3
  if (cost.polId) score += 4
  if (cost.poeId) score += 4
  if (cost.podId) score += 4
  if (cost.portId) score += 4
  if (cost.portRole && cost.portRole !== 'Any') score += 1
  return score
}

function isDangerousCargoCost(cost: CostSelectDto) {
  const value = normalizeCatalogValue(`${cost.name} ${cost.notes ?? ''}`)
  return value.includes('carga peligrosa') || value.includes('dangerous') || value.includes('hazmat')
}

function isOverweightCost(cost: CostSelectDto) {
  const value = normalizeCatalogValue(`${cost.name} ${cost.notes ?? ''}`)
  return value.includes('sobrepeso') || value.includes('overweight') || value.includes('over weight')
}

function isCargoConditionLine(line: RateLine, kind: 'dangerous' | 'overweight') {
  const value = normalizeCatalogValue(line.name)
  return kind === 'dangerous'
    ? value.includes('carga peligrosa') || value.includes('dangerous') || value.includes('hazmat')
    : value.includes('sobrepeso') || value.includes('overweight') || value.includes('over weight')
}

function applicableConfiguredCosts() {
  return costs.value
    .filter(applicableCost)
    .sort((left, right) => costSpecificity(right) - costSpecificity(left))
}

const applicableConfiguredCostCount = computed(() => applicableConfiguredCosts().length)

function revisionSnapshotRecord(revision: RateRevisionDto) {
  try {
    return JSON.parse(revision.snapshotJson) as Record<string, unknown>
  } catch {
    return null
  }
}

function snapshotField<T = unknown>(record: Record<string, unknown>, pascal: string, camel: string): T | undefined {
  return (record[pascal] ?? record[camel]) as T | undefined
}

function revisionMatchesCurrentRate(snapshot: Record<string, unknown>, rate: RateDto) {
  const same = (pascal: string, camel: string, current: unknown) => {
    const value = snapshotField(snapshot, pascal, camel)
    return value == null || String(value) === String(current ?? '')
  }

  return same('PolId', 'polId', rate.polId)
    && same('PoeId', 'poeId', rate.poeId)
    && same('PodId', 'podId', rate.podId)
    && same('CarrierId', 'carrierId', rate.carrierId)
    && same('AgentId', 'agentId', rate.agentId)
    && same('IncotermId', 'incotermId', rate.incotermId)
}

function latestMatchingRevisionDetails(rate: RateDto) {
  const revisions = [...rateRevisions.value].sort((left, right) => right.revisionNumber - left.revisionNumber)

  for (const revision of revisions) {
    const snapshot = revisionSnapshotRecord(revision)
    if (!snapshot || !revisionMatchesCurrentRate(snapshot, rate)) continue
    const details = snapshotField<unknown[]>(snapshot, 'Details', 'details')
    if (!Array.isArray(details)) continue

    return details.filter((detail): detail is Record<string, unknown> =>
      Boolean(detail) && typeof detail === 'object',
    )
  }

  return [] as Record<string, unknown>[]
}

// Legacy Vite navigation hooks call this function. Existing quote rows are
// never silently repriced from the master catalog.
function syncPersistedLinesWithChangedConfiguredCosts() {
  if (props.rateId || !editingRate.value || props.viewOnly) return 0
  return 0
}

async function loadCustomerPreferentialRates(): Promise<void> {
  const accountId = !props.rateId && form.crmClientKind === 'account' ? form.clientId : ''
  if (accountId && accountId === customerPreferentialAccountId.value && !customerPreferentialError.value) return
  const request = ++customerPreferentialRequest
  customerPreferentialRates.value = []
  customerPreferentialAccountId.value = ''
  customerPreferentialError.value = ''
  if (!accountId) return
  try {
    const response = await customerBenefitCrmRequest<{ rates: CustomerPreferentialRate[] }>(
      customerBenefitCrmPath('accounts', accountId, 'commercial-benefits'),
    )
    if (request !== customerPreferentialRequest || accountId !== form.clientId) return
    // A malformed/partial response must never silently produce regular sales.
    if (!response || !Array.isArray(response.rates)) {
      throw new Error('CRM devolvió una respuesta sin tarifas verificables')
    }
    customerPreferentialRates.value = response.rates
    customerPreferentialAccountId.value = accountId
  } catch (error) {
    if (request !== customerPreferentialRequest || accountId !== form.clientId) return
    customerPreferentialError.value = 'No se pudieron consultar las tarifas preferenciales del CRM. Reintente antes de cotizar.'
    throw error
  }
}

async function retryCustomerPreferredRates() {
  if (await loadApplicableCosts()) rebuildRateLines()
}

const customerPreferentialDiagnostics = computed(() => customerPreferentialRates.value.map(rate => ({
  id: rate.id, name: rate.customChargeName || rate.chargeCode,
  issues: customerPreferentialScopeIssues(rate, currentPreferentialContext()),
})))

function currentPreferentialContext(serviceCodes = selectedServices.value.map(item => String(item.code ?? ''))) {
  const mode = String(shipmentModeForApi.value).toUpperCase()
  return {
    modality: mode.startsWith('AIR') ? 'AIR' : mode,
    laneCode: ['LCL', 'LTL'].includes(mode) ? 'OWN' : null,
    polCode: selectedOrigin.value?.code ?? '',
    poeCode: selectedDestination.value?.code ?? '',
    podCode: selectedPod.value?.code ?? '',
    equipmentCode: selectedEquipment.value?.code ?? '',
    carrierCode: selectedCarrier.value?.code ?? '',
    incotermCode: selectedIncotermCode.value,
    serviceCodes,
  }
}

const activeCatalogValidatedContexts = new Set<string>()
let applicableCostRequestSerial = 0
const loadingScreenSevenCosts = ref(false)

const wizardMissingCostRules = ref<import('@/core/interfaces/pricing').WizardCostRuleGap[]>([])
let verifySavedOperationsReview = false
async function loadApplicableCosts(): Promise<boolean> {
  const requestContext = activeCostContextKey()
  const serial = ++applicableCostRequestSerial
  try {
    // One Pricing response contains a complete active catalog and route context.
    if (!verifySavedOperationsReview) {
      if (props.rateId && !allowCatalogRefreshForSavedQuote.value) return true // Explicit P7 refresh only.
    }
    const bundle = await PricingService.selectWizardCosts({
      carrierId: form.carrierId || undefined,
      agentId: form.agentId || undefined,
      polId: form.originId || undefined,
      poeId: form.destinationId || undefined,
      podId: form.podId || undefined,
      incotermId: form.incotermId || undefined,
      shipmentMode: shipmentModeForApi.value,
      isActive: true,
      serviceIds: form.serviceIds.join(',') || undefined,
      // Resolve the actual tier server-side with the current cargo context.
      containerTypeId: form.equipmentId || undefined,
      weightKg: number(form.cargoWeightKg) > 0 ? number(form.cargoWeightKg) : undefined,
      packages: number(form.cargoPackages) > 0
        ? Math.trunc(number(form.cargoPackages))
        : consolidatedCargoMode.value && number(form.cargoPallets) > 0
          ? Math.trunc(number(form.cargoPallets)) : undefined,
      storageDays: number(form.storageDays) > 0 ? Math.trunc(number(form.storageDays)) : undefined,
    })
    if (serial !== applicableCostRequestSerial || requestContext !== activeCostContextKey()) return false
    if (!bundle.catalog.length && !allCosts.value.length) {
      throw new Error('Pricing no devolvió el catálogo activo completo de cargos.')
    }
    allCosts.value = bundle.catalog
    wizardMissingCostRules.value = bundle.missingCostRules ?? []
    activeCatalogValidatedContexts.add(requestContext)
    await loadCustomerPreferentialRates()
    if (serial !== applicableCostRequestSerial || requestContext !== activeCostContextKey()) return false
    // Recover missing fixed/variable candidates after backend filtering,
    // but NEVER reintroduce unselected optional costs from the full catalog.
    // Only contextual Pricing candidates may generate rows, never global catalog.
    costs.value = bundle.applicable
    historicalCatalogVerified.value = true
    return true
  } catch (error) {
    if (requestContext !== activeCostContextKey()) return false
    historicalCatalogVerified.value = false
    toastStore.backendError(error,
      'No se pudieron cargar los costos que coinciden con Naviera, Agente, POL, POE, POD e Incoterm.')
    return false
  }
}

function rebuildRateLines() {
  const currentContext = activeCostContextKey()
  const routeKey = currentRateLineRouteKey()
  // A cost-only review edits the accepted line identities in place; catalog
  // reconstruction would discard the operative's verified costs and sales.
  if (props.operationsReviewId && props.operationsCostOnly) return
  const sameContext = lastIncotermRateLinesContextKey.value === currentContext
  const tierPricingInputKey = JSON.stringify([
    form.equipmentId, form.equipmentQuantity, form.cargoWeightKg,
    form.cargoPackages, form.cargoPallets, form.storageDays,
  ])
  const sameTierInputs = lastTierPricingInputKey.value === tierPricingInputKey
  if (props.rateId && !allowCatalogRefreshForSavedQuote.value) return // Never regenerate saved quotes.
  if (editingRate.value && !allowCatalogRefreshForSavedQuote.value) return
  const previousOptionLines = !props.rateId
    && lastIncotermRateLinesRouteKey.value === routeKey
    // Screen 6 edits the source freight fields. Never let a stale P7 snapshot
    // overwrite the current 40HC cost/sale when returning with Continue.
    // Non-freight P7 edits are retained for the same commercial context.
    ? copyPoeLines(rateLines.value).filter(line =>
        line.costDetailType !== 'Freight' ? (sameContext || line.manual) && (
          sameTierInputs || line.manual || !costs.value.some(cost =>
            cost.id === line.costId && Boolean(cost.pricingRulesJson))
        ) : step.value !== 6 && sameContext)
    : []
  // Do not recreate standard-priced lines if a CRM commercial agreement could not be verified.
  if (customerPreferentialError.value && !props.rateId) return
  const currency = selectedCurrency.value ?? catalogs.currencies[0]
  if (!currency) return

  const visible = new Set(visibleSections.value)
  const lines: RateLine[] = []
  const hasEquivalent = (name: string, detailType: CostDetailType) =>
    lines.some((line) =>
      line.costDetailType === detailType &&
      normalizeCatalogValue(line.name) === normalizeCatalogValue(name),
    )

  // An Incoterm alone must not manufacture an unrequested freight line.
  const freightRequested = incotermResponsibilitySections.value.includes('international_freight')
    || number(form.freightCost) > 0 || number(form.freightSale) > 0
    || Boolean(form.selectedImportRateId)
    || selectedServices.value.some(service => {
      const label = normalizeCatalogValue([service.code, displayValue(service), service.label].filter(Boolean).join(' '))
      return label.includes('int transport') || label.includes('transporte internacional') || label.includes('international transport')
    })
  if (visible.has('international_freight') && freightRequested) {
    lines.push({
      key: 'freight',
      section: 'international_freight',
      name: 'Flete Internacional',
      costDetailType: 'Freight',
      costType: 'Variable',
      chargeBasis: defaultChargeBasis('Freight'),
      currencyId: currency.id,
      currencyName: displayValue(currency),
      currencyCode: currency.code,
      costAmount: number(form.freightCost),
      saleAmount: number(form.freightSale),
      included: true,
      optional: false,
      manual: false,
    })
  }

  const configuredCosts = applicableConfiguredCosts()
  configuredCosts.forEach((cost) => {
    const resolvedAmount = resolvedConditionalCost(cost)
    // Un costo por tramos sin peso/bultos/equipo coincidente no es cobrable.
    if (!resolvedAmount) return
    const section = sectionForCost(cost)
    if (!visible.has(section)) return
    if (cost.costDetailType === 'Freight' && lines.some((line) => line.costDetailType === 'Freight')) return
    // Two genuinely different CostIds can share a name; do not merge their
    // cost/sale amounts solely by commercial label.
    if (lines.some(line => line.costId === cost.id)) return
    lines.push({
      key: `cost:${cost.id}`,
      section,
      name: cost.name,
      costDetailType: cost.costDetailType,
      costType: cost.costType,
      chargeBasis: cost.chargeBasis ?? defaultChargeBasis(cost.costDetailType),
      costId: cost.id,
      contextLabel: 'agreement' in resolvedAmount && resolvedAmount.agreement
        ? [costContextLabel(cost), 'Venta preferencial del CRM'].filter(Boolean).join(' · ')
        : costContextLabel(cost),
      notes: cost.notes?.trim() || null,
      serviceIds: cost.services?.map((service) => service.id) ?? [],
      currencyId: cost.currencyId,
      currencyName: cost.currencyName,
      currencyCode: cost.currencyCode,
      costAmount: resolvedAmount.costAmount,
      saleAmount: resolvedAmount.saleAmount,
      included:
        cost.costType !== 'Optional' ||
        (!ltlCargoMode.value && form.dangerousCargo && isDangerousCargoCost(cost)) ||
        (!ltlCargoMode.value && form.overweight && isOverweightCost(cost)) ||
        (form.merchantHaulage && haulageAssociation(cost) === 'merchant') ||
        (form.carrierHaulage && haulageAssociation(cost) === 'carrier'),
      optional: cost.costType === 'Optional',
      manual: false,
    })
  })


  // No generar líneas monetarias vacías como sustituto de cargos reales.
  // Los servicios sin costo aplicable requieren selección o creación manual explícita.

  const cargoConditionSection: RateSection | null = visible.has('destination_charges')
    ? 'destination_charges'
    : visible.has('international_freight')
      ? 'international_freight'
      : visibleSections.value[0] ?? null

  const addCargoConditionFallback = (kind: 'dangerous' | 'overweight', name: string) => {
    if (!cargoConditionSection || lines.some((line) => isCargoConditionLine(line, kind))) return
    lines.push({
      key: `cargo-condition:${kind}`,
      section: cargoConditionSection,
      name,
      costDetailType: 'Other',
      costType: 'Variable',
      chargeBasis: 'PerShipment',
      contextLabel: 'Agregado automáticamente por condición de carga.',
      currencyId: currency.id,
      currencyName: displayValue(currency),
      currencyCode: currency.code,
      costAmount: 0,
      saleAmount: 0,
      included: true,
      optional: false,
      manual: false,
    })
  }

  if (!ltlCargoMode.value && form.dangerousCargo) addCargoConditionFallback('dangerous', 'Carga peligrosa')
  if (!ltlCargoMode.value && form.overweight) addCargoConditionFallback('overweight', 'Sobrepeso')

  const addHaulageOption = (key: string, name: string) => {
    if (!visible.has('destination_charges')) return
    const mode = identifyHaulage(name)
    // A genuine route-specific configured cost (e.g. Inland Caldera a GAM
    // Naviera) must win over the old generic, zero-priced placeholder.
    if (lines.some((line) => normalizeCatalogValue(line.name) === normalizeCatalogValue(name)
      || (mode && line.costId && haulageAssociation(line) === mode))) return
    lines.push({
      key,
      section: 'destination_charges',
      name,
      costDetailType: 'InlandTransport',
      costType: 'Optional',
      chargeBasis: 'PerShipment',
      contextLabel: 'Opción agregada automáticamente según la responsabilidad de transporte seleccionada.',
      currencyId: currency.id,
      currencyName: displayValue(currency),
      currencyCode: currency.code,
      costAmount: 0,
      saleAmount: 0,
      included: false,
      optional: true,
      manual: false,
    })
  }
  if (form.merchantHaulage) addHaulageOption('haulage:merchant', 'Gate + Inland GAM Merchant')
  if (form.carrierHaulage) addHaulageOption('haulage:carrier', 'Inland GAM Naviera')

  const insuranceServiceSelected = Boolean(
  cargoInsuranceService.value && form.serviceIds.includes(cargoInsuranceService.value.id),
)
const insuranceRequested = insuranceServiceSelected || form.cargoValue > 0
const existingInsurance = lines.find((line) => line.costDetailType === 'Insurance')

if (insuranceRequested && visible.has('destination_charges')) {
  const insuranceCurrency = catalogs.currencies.find(item => canonicalCurrencyCode({ currencyId: item.id, currencyCode: item.code, currencyName: displayValue(item) }) === 'USD') ?? currency
  const insurance = form.cargoValue > 0
    ? calculateCargoInsurance(form.cargoValue, form.freightCost)
    : null

  if (existingInsurance) {
    // A configured Insurance cost must not suppress the cargo-insurance line.
    // Selecting the service or entering cargo value means the user requested it.
    existingInsurance.included = true
    existingInsurance.optional = true
    existingInsurance.costType = 'Optional'
    existingInsurance.chargeBasis = 'PerShipment'
    existingInsurance.section = 'destination_charges'
    if (insurance) {
      const usd = catalogs.currencies.find(item => canonicalCurrencyCode({ currencyId: item.id, currencyCode: item.code, currencyName: displayValue(item) }) === 'USD')
      if (usd) {
        existingInsurance.currencyId = usd.id
        existingInsurance.currencyName = displayValue(usd)
        existingInsurance.currencyCode = 'USD'
        existingInsurance.amountCurrencyCode = 'USD'
      }
      existingInsurance.notes = replaceCargoInsuranceNote(existingInsurance.notes, form.cargoValue)
      existingInsurance.costAmount = insurance.cost
      existingInsurance.saleAmount = insurance.sale
    }
  } else {
    lines.push({
      key: 'cargo-insurance:auto',
      notes: form.cargoValue > 0 ? cargoInsuranceNote(form.cargoValue) : null,
      section: 'destination_charges',
      name: 'Seguro de carga',
      costDetailType: 'Insurance',
      costType: 'Optional',
      chargeBasis: 'PerShipment',
      contextLabel: form.cargoValue > 0
        ? 'Calculado automáticamente sobre el valor declarado de la carga.'
        : 'Ingrese el valor de la carga para calcular costo y venta del seguro.',
      currencyId: insuranceCurrency.id,
      currencyName: displayValue(insuranceCurrency),
      currencyCode: insuranceCurrency.code,
      amountCurrencyCode: insuranceCurrency.code,
      costAmount: insurance?.cost ?? 0,
      saleAmount: insurance?.sale ?? 0,
      included: true,
      optional: true,
      manual: false,
    })
  }
}

  ensureCrcCustomsLine(lines, currency)
  // CRM-only items cannot be sourced from Pricing. Keep the promised sale, mark cost for review.
  if (!props.rateId && customerPreferentialAccountId.value === form.clientId) {
    const basisByUnit: Record<string, ChargeBasis> = {
      CONTAINER: 'PerContainer', SHIPMENT: 'PerShipment', SERVICE: 'PerService',
      TRUCK: 'PerTruck', CBM: 'PerCbm', CFT: 'PerCft', KG: 'PerKg',
      DOCUMENT: 'PerDocument', PALLET: 'PerPallet', PACKAGE: 'PerPackage',
    }
    const manualDirect = customerManualPreferentialRates(
      customerPreferentialRates.value, currentPreferentialContext())
    const manualByCatalogId = customerManualPreferentialRates(customerPreferentialRates.value,
      customerPreferentialCatalogContext(currentPreferentialContext(), costs.value, {
        polId: form.originId, poeId: form.destinationId,
        podId: form.podId, carrierId: form.carrierId,
      }))
    // Direct matches win; do not invoice the same manual benefit twice.
    const manualAgreements = [...manualDirect, ...manualByCatalogId.filter(rate =>
      !manualDirect.some(existing => existing.chargeCode === rate.chargeCode &&
        normalizeCatalogValue(existing.customChargeName ?? '') ===
        normalizeCatalogValue(rate.customChargeName ?? '')))]
    for (const agreement of manualAgreements) {
      const name = agreement.customChargeName?.trim() ?? ''
      const kind = agreement.chargeCode as CostDetailType
      const section = sectionForDetail(kind, name)
      const currency = catalogs.currencies.find(item =>
        String(item.code ?? '').toUpperCase() === String(agreement.currencyCode ?? 'USD').toUpperCase())
      if (!name || !currency || !visible.has(section) || hasEquivalent(name, kind)) continue
      const basis = basisByUnit[String(agreement.unitCode ?? 'SHIPMENT').toUpperCase()] ?? 'PerShipment'
      lines.push({
        key: 'crm-preferential:' + agreement.id,
        section, name, costDetailType: kind, costType: 'Variable', chargeBasis: basis,
        contextLabel: 'Tarifa preferencial CRM · costo proveedor pendiente de validación',
        notes: agreement.notes ?? 'Acuerdo comercial registrado en CRM',
        currencyId: currency.id, currencyName: displayValue(currency), currencyCode: currency.code,
        costAmount: 0, saleAmount: Number(agreement.value), included: true,
        optional: false, manual: true,
      })
    }
  }
  lines.forEach((line) => {
    line.amountCurrencyCode = canonicalCurrencyCode(line)
    enforceLineCurrency(line)
  })
  if (previousOptionLines.length) {
    const preserved = mergeOptionCostLines(previousOptionLines, lines)
    lines.splice(0, lines.length, ...preserved)
  }
  lines.splice(0, lines.length, ...removeDuplicateFclFreight(lines, shipmentModeForApi.value))
  rateLines.value = lines
  restoreCurrentInland()
  lastIncotermRateLinesContextKey.value = currentContext
  lastIncotermRateLinesRouteKey.value = routeKey
  lastTierPricingInputKey.value = tierPricingInputKey
}

function ensureProviderFreightOnScreenSeven() {
  if (shipmentModeForApi.value !== 'Fcl' || props.rateId || (number(form.freightCost) <= 0 && number(form.freightSale) <= 0)) return
  if (rateLines.value.some(line => line.costDetailType === 'Freight' && line.included)) return
  const currency = selectedCurrency.value ?? catalogs.currencies[0]
  if (!currency) return
  // Never fabricate prices: copy ONLY the explicitly entered/provider-selected
  // amounts from P6. Existing per-container freight is reconciled by FCL plugins.
  rateLines.value.push({
    key: 'freight',
    section: 'international_freight',
    name: 'Flete internacional',
    costDetailType: 'Freight',
    costType: 'Variable',
    chargeBasis: defaultChargeBasis('Freight'),
    currencyId: currency.id,
    currencyName: displayValue(currency),
    currencyCode: currency.code,
    costAmount: number(form.freightCost),
    saleAmount: number(form.freightSale),
    included: true,
    optional: false,
    manual: false,
  })
}

function syncDeclaredCargoInsuranceOnEdit() {
  // Do not reconstruct persisted charge lines: their IDs and edited prices matter.
  if (props.viewOnly || hydratingExistingRate.value || !editingRate.value || ['AcceptedByClient', 'Closed'].includes(editingRate.value.status)) return
  const declaredValue = Math.max(0, number(form.cargoValue))
  const existing = rateLines.value.find((line) => line.costDetailType === 'Insurance')
  if (declaredValue <= 0) {
    if (existing && (existing.key === 'cargo-insurance:auto' || /valor (?:carga|FOB) USD/i.test(existing.notes ?? ''))) {
      existing.costAmount = 0
      existing.saleAmount = 0
      existing.included = false
    }
    return
  }
  if (!visibleSections.value.includes('destination_charges')) return
  const calculated = calculateCargoInsurance(declaredValue, number(form.freightCost))
  if (existing) {
    if (!existing.included || (!isGeneratedCargoInsurance(existing.notes) && existing.key !== 'cargo-insurance:auto')) return
    const usd = catalogs.currencies.find(item => canonicalCurrencyCode({ currencyId: item.id, currencyCode: item.code, currencyName: displayValue(item) }) === 'USD')
    if (!usd) return
    existing.currencyId = usd.id
    existing.currencyName = displayValue(usd)
    existing.currencyCode = 'USD'
    existing.amountCurrencyCode = 'USD'
    existing.notes = replaceCargoInsuranceNote(existing.notes, declaredValue)
    const duplicates = rateLines.value.filter(line => line !== existing && line.costDetailType === 'Insurance' && isGeneratedCargoInsurance(line.notes))
    for (const duplicate of duplicates) {
      existing.notes = replaceCargoInsuranceNote([existing.notes, duplicate.notes].filter(Boolean).join(' · '), declaredValue)
      if (duplicate.detailId) explicitlyRemovedPersistedDetailIds.value.add(duplicate.detailId)
    }
    if (duplicates.length) rateLines.value = rateLines.value.filter(line => !duplicates.includes(line))
    existing.section = 'destination_charges'
    existing.costType = 'Optional'
    existing.chargeBasis = 'PerShipment'
    existing.optional = true
    existing.included = true
    existing.costAmount = calculated.cost
    existing.saleAmount = calculated.sale
    return
  }
  if (props.rateId) return // existing-quote delta logic owns explicit additions/removals
  const currency = catalogs.currencies.find(item => canonicalCurrencyCode({ currencyId: item.id, currencyCode: item.code, currencyName: displayValue(item) }) === 'USD')
  if (!currency) return
  rateLines.value = [...rateLines.value, {
    key: 'cargo-insurance:auto',
    notes: cargoInsuranceNote(declaredValue),
    section: 'destination_charges',
    name: 'Seguro de carga',
    costDetailType: 'Insurance',
    costType: 'Optional',
    chargeBasis: 'PerShipment',
    contextLabel: 'Calculado automáticamente sobre el valor declarado de la carga.',
    currencyId: currency.id,
    currencyName: displayValue(currency),
    currencyCode: currency.code,
    costAmount: calculated.cost,
    saleAmount: calculated.sale,
    included: true,
    optional: true,
    manual: false,
  }]
}

function mergeConfiguredOptionalCostsIntoRateLines(includeFixed = false) {
  // Una tarifa persistida en modo vista es un snapshot autoritativo del response.
  // No mezclar aquí costos/opcionales del catálogo porque pueden no formar parte
  // de RateDetails y terminar apareciendo visualmente como si estuvieran guardados.
  // Never merge active catalog costs into an existing quotation snapshot.
  // New charges require explicit selection or a changed route/provider.
  if (props.rateId) return
  if (editingRate.value) return

  const visible = new Set(visibleSections.value)
  const existingCostIds = new Set(
    rateLines.value.map((line) => line.costId).filter((value): value is string => Boolean(value)),
  )
  applicableConfiguredCosts()
    .filter((cost) => includeFixed ? cost.costDetailType !== 'Freight' : cost.costType === 'Optional')
    .forEach((cost) => {
      const resolvedAmount = resolvedConditionalCost(cost)
      if (!resolvedAmount) return
      const section = sectionForCost(cost)
      // A distinct configured charge is identified by CostId, not display name.
      if (!visible.has(section) || existingCostIds.has(cost.id)) return

      rateLines.value.push({
        key: `cost:${cost.id}`,
        section,
        name: cost.name,
        costDetailType: cost.costDetailType,
        costType: cost.costType,
        chargeBasis: cost.chargeBasis ?? defaultChargeBasis(cost.costDetailType),
        costId: cost.id,
        contextLabel: costContextLabel(cost),
        notes: cost.notes?.trim() || null,
        serviceIds: cost.services?.map((service) => service.id) ?? [],
        currencyId: cost.currencyId,
        currencyName: cost.currencyName,
        currencyCode: cost.currencyCode,
        costAmount: resolvedAmount.costAmount,
        saleAmount: resolvedAmount.saleAmount,
        included: includeFixed && cost.costType !== 'Optional',
        optional: cost.costType === 'Optional',
        manual: false,
        applyDestinationTax: false,
        destinationTaxRate: 0,
      })
    })

  rateLines.value.forEach((line) => {
    line.amountCurrencyCode ||= canonicalCurrencyCode(line)
    enforceLineCurrency(line)
  })
}

function addManualCharge() {
  const name = form.manualName.trim()
  const currency = selectedCurrency.value
  const chargeBasis = shipmentModeForApi.value === 'Fcl' && isFlatPickupLine({ name })
    ? 'PerContainer'
    : form.manualChargeBasis
  if (!name || !currency || !chargeBasis) return
  const detailType = sectionForManual(form.manualSection)
  rateLines.value.push({
    key: `manual:${crypto.randomUUID()}`,
    section: form.manualSection,
    name,
    costDetailType: detailType,
    costType: 'Variable',
    chargeBasis,
    currencyId: currency.id,
    currencyName: displayValue(currency),
    currencyCode: currency.code,
    costAmount: 0,
    saleAmount: 0,
    included: true,
    optional: false,
    manual: true,
  })
  form.manualName = ''
  form.manualChargeBasis = ''
}

function selectDefaultService() {
  const internationalTransport = catalogs.services.find((item) =>
    normalizeCatalogValue(displayValue(item)).includes('transporte internacional'),
  )
  form.serviceIds = internationalTransport ? [internationalTransport.id] : []
}

function chooseModality(value: Modality) {
  if (form.modality !== value && (form.modality === 'Air' || value === 'Air')) {
    form.originId = ''
    form.destinationId = ''
    form.carrierId = ''
    form.carrierRoute = ''
    form.carrierComments = ''
    form.freeDays = 0
    form.selectedImportRateId = ''
    form.equipmentQuantity = 1
    form.carrierHaulage = false
    form.merchantHaulage = false
    form.freightCost = 0
    form.freightSale = 0
    rateLines.value = []
  }
  form.modality = value
  if (value === 'Land' || value === 'Air') form.podId = ''
  form.shipmentMode = ''
  form.equipmentSize = ''
  form.equipmentType = ''
  form.equipmentId = ''
  selectDefaultService()
  step.value = 2
}

function chooseShipmentMode(value: string) {
  form.shipmentMode = value
  form.equipmentSize = ''
  form.equipmentType = ''
  form.equipmentId = ''
  const mode = value.toUpperCase()
  if (mode === 'FCL') form.nonStackable = false
  if (mode === 'LTL') {
    form.dangerousCargo = false
    form.overweight = false
  }
  step.value = 3
}

function syncHaulageOptionalLines() {
  rateLines.value.forEach((line) => {
    if (!line.optional) return
    const association = haulageAssociation(line)
    if (!association) return

    line.included =
      (association === 'merchant' && form.merchantHaulage) ||
      (association === 'carrier' && form.carrierHaulage)

    if (!line.included) {
      line.applyDestinationTax = false
    }
  })
}

function toggleMerchantHaulage() {
  form.merchantHaulage = !form.merchantHaulage
  if (form.merchantHaulage) form.carrierHaulage = false
  syncHaulageOptionalLines()
  rememberCurrentInland()
  if (step.value === 7 && multiCarrierSelectionMode.value) {
    void reloadCurrentAlternativeCosts()
  }
}

function toggleCarrierHaulage() {
  form.carrierHaulage = !form.carrierHaulage
  if (form.carrierHaulage) form.merchantHaulage = false
  syncHaulageOptionalLines()
  rememberCurrentInland()
  if (step.value === 7 && multiCarrierSelectionMode.value) {
    void reloadCurrentAlternativeCosts()
  }
}

async function loadCatalogs() {
  try {
    loadingCatalogs.value = true
    await loadCargoInsuranceSettings()
    const select = (slug: string) => CatalogItemsService.select({ catalogGroupSlug: slug })
    const selectOptional = async (...slugs: string[]) => {
      for (const slug of slugs) {
        try {
          const items = await select(slug)
          if (items.length) return items
        } catch {
          // Compatibility with installations that use an older WHS catalog slug.
        }
      }
      return [] as CatalogItemSelectDto[]
    }
    const [
      shipmentModes,
      services,
      incoterms,
      pol,
      pod,
      poe,
      landEquipmentTypes,
      landEquipmentSizes,
      landEquipmentKinds,
      containers,
      agents,
      carriers,
      currencies,
      warehouses,
      countries,
      countryVatRates,
      clients,
      salesExecutives,
      selectedCosts,
    ] = await Promise.all([
      select('shipment-modes'),
      select('pricing-services'),
      select('incoterms'),
      select('pol'),
      select('pod'),
      select('poe'),
      select('land-equipment-types'),
      select('land-equipment-sizes'),
      select('land-equipment-kinds'),
      CatalogItemsService.selectMaritimeEquipment(),
      select('agents'),
      select('carriers'),
      select('currencies'),
      selectOptional('pricing-warehouses', 'warehouses', 'whs', 'fca-warehouses'),
      selectOptional('countries'),
      selectOptional('country-vat-rates', 'country-tax-rates'),
      selectOptional('pricing-clients'),
      selectOptional('pricing-sales-executives'),
      Promise.resolve([] as CostSelectDto[]),
    ])

    Object.assign(catalogs, {
      shipmentModes,
      services,
      incoterms,
      pol,
      pod,
      poe,
      landEquipmentTypes,
      landEquipmentSizes,
      landEquipmentKinds,
      containers,
      agents,
      carriers,
      currencies,
      // CRM countryId points at Config's canonical `countries` group, not
      // the separate VAT catalog. Keep both to preserve configured tax rates.
      countries: [...countries, ...countryVatRates.filter((vatCountry) =>
        !countries.some((country) => country.id === vatCountry.id))],
      warehouses,
      clients,
      salesExecutives,
    })
    allCosts.value = selectedCosts
    costs.value = selectedCosts
    const usd = currencies.find((item) => normalizeCatalogValue(displayValue(item)) === 'usd') ?? currencies[0]
    form.currencyId = usd?.id ?? ''
  } catch (error) {
    toastStore.backendError(error, 'No se pudieron cargar los catálogos de Pricing.')
  } finally {
    loadingCatalogs.value = false
  }
}

function resolvePodForDestination() {
  if (selectedPod.value) return selectedPod.value

  const fromRate = selectedImportRate.value?.podId
    ? findById(catalogs.pod, selectedImportRate.value.podId)
    : null
  if (fromRate) return fromRate

  return findEquivalentValue(catalogs.pod, selectedImportRate.value?.pod)
}

async function searchApprovedRates() {
  availableRates.value = []
  form.selectedImportRateId = ''
  form.manualRate = false

  if (shipmentModeForApi.value !== 'Fcl' || !selectedOrigin.value || !selectedDestination.value || !selectedEquipment.value) {
    form.manualRate = true
    return
  }

  try {
    loadingRates.value = true
    const query: BrowseImportRatesQuery = {
      pol: catalogSearchText(selectedOrigin.value),
      poe: catalogSearchText(selectedDestination.value),
      pod: selectedPod.value ? catalogSearchText(selectedPod.value) : undefined,
      containerType: catalogSearchText(selectedEquipment.value),
      quoteDate: form.loadDate,
    }
    availableRates.value = await PricingService.selectImportRates(query)
    await loadImportSources(availableRates.value)
  } catch (error) {
    toastStore.backendError(error, 'No se pudieron consultar las tarifas aprobadas.')
  } finally {
    loadingRates.value = false
  }

  if (!availableRates.value.length) form.manualRate = true
}

function chooseRate(rate: ImportRateSelectDto) {
  if (multiCarrierSelectionMode.value) rememberCurrentCarrierDraft()
  form.selectedImportRateId = rate.id
  form.manualRate = false
  form.freightCost = number(rate.freight)
  form.freightSale = number(rate.totalSale ?? rate.freight)
  form.freeDays = number(rate.freeDays)
  form.transitDays = number(rate.transitDays)
  // La selección del flete internacional define automáticamente la vigencia
  // comercial; no arrastramos los 30 días predeterminados ni fechas anteriores.
  const freightValidFrom = String(rate.validFrom ?? '').slice(0, 10)
  const freightValidTo = String(rate.validTo ?? '').slice(0, 10)
  if (freightValidFrom) form.loadDate = freightValidFrom
  if (freightValidTo) form.validTo = freightValidTo

  const ratePod = rate.podId
    ? findById(catalogs.pod, rate.podId)
    : findEquivalentValue(catalogs.pod, rate.pod)
  if (ratePod) form.podId = ratePod.id

  const rateCarrier = normalizeCatalogValue(String(rate.carrier ?? ''))
  const carrier = catalogs.carriers.find((item) =>
    normalizeCatalogValue(displayValue(item)).includes(rateCarrier),
  )
  if (carrier) form.carrierId = carrier.id

  const rateCurrency = normalizeCatalogValue(String(rate.currency ?? ''))
  const currency = catalogs.currencies.find((item) =>
    normalizeCatalogValue(displayValue(item)).includes(rateCurrency),
  )
  if (currency) form.currencyId = currency.id

  if (multiCarrierSelectionMode.value) {
    if (!carrier) {
      toastStore.warning('Naviera sin catálogo', 'La naviera de esta tarifa debe existir en el catálogo.')
      return
    }
    const current = selectedCarriersByPoe.value[form.destinationId] ?? []
    selectedCarriersByPoe.value = {
      ...selectedCarriersByPoe.value,
      [form.destinationId]: current.includes(carrier.id) ? current : [...current, carrier.id],
    }
    activeCarrierByPoe.value = { ...activeCarrierByPoe.value, [form.destinationId]: carrier.id }
    rememberCurrentCarrierDraft()
    return
  }
  step.value = 6
}

function continueManual() {
  form.selectedImportRateId = ''
  form.manualRate = true
  step.value = 6
}

async function reverseGeocodePickup(latitude: number, longitude: number) {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
    { headers: { Accept: 'application/json', 'Accept-Language': 'es' } },
  )
  if (!response.ok) throw new Error(`Nominatim ${response.status}`)
  const location = await response.json() as { display_name?: string }
  return location.display_name?.trim() || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
}

async function selectPickupFromMap(point: { latitude: number; longitude: number }) {
  form.pickupLatitude = point.latitude
  form.pickupLongitude = point.longitude
  nearestPortRecommendations.value = []

  try {
    locatingPickup.value = true
    form.pickupAddress = await reverseGeocodePickup(point.latitude, point.longitude)
  } catch {
    form.pickupAddress = `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}`
  } finally {
    locatingPickup.value = false
  }

  if (selectedIncotermCode.value === 'EXW') await recommendNearestPorts()
}

function selectWarehouseFromMap(warehouseId: string) {
  if (catalogs.warehouses.some((warehouse) => warehouse.id === warehouseId)) {
    form.warehouseId = warehouseId
  }
}

function parseNearestPortResponse(content: string) {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
  if (!cleaned) return []
  const parsed = JSON.parse(cleaned) as {
    recommendations?: Array<{
      name?: string
      code?: string | null
      latitude?: number
      longitude?: number
      distanceKm?: number
      reason?: string
    }>
  }
  return Array.isArray(parsed.recommendations) ? parsed.recommendations : []
}

function normalizePortMatch(value: string) {
  return normalizeCatalogValue(value)
    .replace(/\b(port of|port|puerto de|puerto|harbour|harbor|terminal)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function matchConfiguredPol(name: string, code: string | null) {
  const normalizedCode = normalizeCatalogValue(code ?? '')
  if (normalizedCode) {
    const byCode = catalogs.pol.find((port) => normalizeCatalogValue(port.code) === normalizedCode)
    if (byCode) return byCode.id
  }

  const target = normalizePortMatch(name)
  if (!target) return null
  const exact = catalogs.pol.find((port) => normalizePortMatch(displayValue(port) || port.label || port.code) === target)
  if (exact) return exact.id

  const fuzzy = catalogs.pol.find((port) => {
    const candidate = normalizePortMatch(displayValue(port) || port.label || port.code)
    return candidate.length >= 4 && (candidate.includes(target) || target.includes(candidate))
  })
  return fuzzy?.id ?? null
}

async function recommendNearestPorts() {
  if (selectedIncotermCode.value !== 'EXW') return
  const savedPickup = primaryExwPickup.value
  if (!form.pickupAddress.trim() && !savedPickup?.address?.trim()) return
  if (form.pickupAddress.trim() && !pickupCoordinates.value) await geocodePickupAddress(false)
  const address = form.pickupAddress.trim() || savedPickup?.address?.trim()
  const latitude = form.pickupAddress.trim() ? form.pickupLatitude : savedPickup?.latitude
  const longitude = form.pickupAddress.trim() ? form.pickupLongitude : savedPickup?.longitude
  if (latitude == null || longitude == null) return

  try {
    recommendingPorts.value = true
    nearestPortRecommendations.value = []

    const response = await callEndpoint<unknown, Record<string, unknown>>(
      { method: 'POST', path: '/api/ai/logistics/nearest-ports', headers: { Accept: 'application/json' } },
      {
        body: {
          pickupAddress: address,
          latitude,
          longitude,
          maxDistanceKm: 500,
          transportMode: form.modality,
        },
      },
    )

    const result = unwrapApiResponse<{ content?: string }>(response as never)
    const rawContent = String(result?.content ?? (response as { content?: unknown })?.content ?? '')
    const recommendations = parseNearestPortResponse(rawContent)
    const seen = new Set<string>()

    nearestPortRecommendations.value = recommendations
      .flatMap((item) => {
        const name = String(item.name ?? '').trim()
        if (!name) return []
        const distance = Number(item.distanceKm)
        if (!Number.isFinite(distance) || distance < 0 || distance > 500) return []
        const latitude = Number(item.latitude)
        const longitude = Number(item.longitude)
        const code = String(item.code ?? '').trim() || null
        const key = `${normalizeCatalogValue(name)}|${Number.isFinite(latitude) ? latitude.toFixed(4) : ''}|${Number.isFinite(longitude) ? longitude.toFixed(4) : ''}`
        if (seen.has(key)) return []
        seen.add(key)

        return [{
          key,
          name,
          code,
          reason: String(item.reason ?? nearbyOriginCopy.value.defaultReason),
          distanceKm: Math.round(distance * 10) / 10,
          latitude: Number.isFinite(latitude) ? latitude : null,
          longitude: Number.isFinite(longitude) ? longitude : null,
          polId: matchConfiguredPol(name, code),
        } satisfies NearestPortRecommendation]
      })
      .sort((left, right) => number(left.distanceKm ?? 999999) - number(right.distanceKm ?? 999999))
      .slice(0, 5)

    if (!nearestPortRecommendations.value.length) {
      toastStore.warning(
        nearbyOriginCopy.value.emptyTitle,
        nearbyOriginCopy.value.emptyDescription,
      )
    }
  } catch {
    toastStore.warning(
      nearbyOriginCopy.value.unavailableTitle,
      nearbyOriginCopy.value.unavailableDescription,
    )
  } finally {
    recommendingPorts.value = false
  }
}

function pickupGeocodeQueries(rawAddress: string) {
  const clean = (value: string) => value
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/[.;]+(?=\s*(?:,|$))/g, '')
    .replace(/^,\s*|,\s*$/g, '')
    .trim()

  const exact = clean(rawAddress)
  const queries: string[] = []
  const push = (value: string) => {
    const normalized = clean(value)
    if (
      normalized.length >= 2
      && !queries.some((item) => normalizeCatalogValue(item) === normalizeCatalogValue(normalized))
    ) {
      queries.push(normalized)
    }
  }

  const routeNodes = [selectedOrigin.value, selectedDestination.value, selectedPod.value]
    .filter(Boolean) as CatalogItemSelectDto[]

  const routeContexts = routeNodes
    .map((item) => clean(String(displayValue(item) || item.label || '')))
    .filter(Boolean)

  const countryHints: string[] = []
  const pushCountryHint = (value: string | null | undefined) => {
    const normalized = clean(String(value ?? ''))
    if (
      normalized.length >= 2
      && !countryHints.some((item) => normalizeCatalogValue(item) === normalizeCatalogValue(normalized))
    ) {
      countryHints.push(normalized)
    }
  }

  routeNodes.forEach((item) => {
    const label = clean(String(displayValue(item) || item.label || ''))
    const parts = label.split(',').map((part) => clean(part)).filter(Boolean)
    if (parts.length >= 2) pushCountryHint(parts.at(-1))
    pushCountryHint(metadata(item)?.countryCode)
  })

  // 1) Probar exactamente lo escrito.
  push(exact)

  // 2) Agregar contexto de ruta. En EXW el origen suele ser el contexto más útil,
  // pero también probamos destino/POD porque algunas rutas terrestres o de exportación
  // usan nodos internos de Costa Rica.
  routeContexts.forEach((context) => {
    if (!normalizeCatalogValue(exact).includes(normalizeCatalogValue(context))) {
      push(`${exact}, ${context}`)
    }
  })

  // 3) Separar el nombre comercial de la localidad. Direcciones como
  // "Comercial Capresso, Guadalupe" normalmente no existen como POI en OSM,
  // mientras que "Guadalupe, Costa Rica" sí es geocodificable.
  const parts = exact.split(',').map((part) => clean(part)).filter(Boolean)
  if (parts.length >= 2) {
    const locality = clean(parts.slice(1).join(', '))
    push(locality)
    countryHints.forEach((country) => {
      if (!normalizeCatalogValue(locality).includes(normalizeCatalogValue(country))) {
        push(`${locality}, ${country}`)
      }
    })
  }

  // 4) Quitar detalles de bodega/local/oficina que normalmente no existen en OSM.
  const relaxed = clean(
    exact
      .replace(/\b(?:bodega|warehouse|oficina|office|local|piso|floor|suite|unidad|unit|lote|lot|nave|edificio|building|planta)\b[\s:#.-]*[a-z0-9-]*/gi, ' ')
      .replace(/\b(?:km|kilometro|kilómetro)\s*\d+(?:[.,]\d+)?\b/gi, ' '),
  )
  push(relaxed)
  countryHints.forEach((country) => {
    if (relaxed && !normalizeCatalogValue(relaxed).includes(normalizeCatalogValue(country))) {
      push(`${relaxed}, ${country}`)
    }
  })

  // 5) Fallbacks progresivos de ciudad/provincia/país.
  if (parts.length >= 4) push(parts.slice(-4).join(', '))
  if (parts.length >= 3) push(parts.slice(-3).join(', '))
  if (parts.length >= 2) push(parts.slice(-2).join(', '))

  // 6) Como último recurso, usar los nodos de la ruta para al menos centrar el mapa
  // en la zona correcta sin sustituir la dirección comercial escrita.
  routeContexts.forEach(push)

  return queries.slice(0, 16)
}

const pickupGeocodeCache = new Map<string, NominatimResult | null>()
let lastPickupGeocodeAt = 0

function wait(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds))
}

async function searchPickupGeocode(query: string) {
  const cacheKey = normalizeCatalogValue(query)
  if (pickupGeocodeCache.has(cacheKey)) return pickupGeocodeCache.get(cacheKey) ?? null

  // Nominatim es un servicio público y puede limitar ráfagas. Serializar las
  // consultas evita que una dirección falle de forma intermitente solo porque
  // varios fallbacks se ejecutaron demasiado rápido.
  const elapsed = Date.now() - lastPickupGeocodeAt
  if (elapsed < 1100) await wait(1100 - elapsed)

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 8000)

  try {
    lastPickupGeocodeAt = Date.now()
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&dedupe=1&q=${encodeURIComponent(query)}`,
      {
        headers: { Accept: 'application/json', 'Accept-Language': 'es' },
        signal: controller.signal,
      },
    )

    if (response.status === 429 || response.status === 503) {
      await wait(1400)
      return null
    }
    if (!response.ok) return null

    const rows = await response.json() as NominatimResult[]
    const match = rows.find((row) => Number.isFinite(Number(row.lat)) && Number.isFinite(Number(row.lon))) ?? null
    pickupGeocodeCache.set(cacheKey, match)
    return match
  } catch {
    // Una consulta puntual no debe abortar todos los fallbacks. El caller seguirá
    // con la versión contextual/general de la misma dirección.
    return null
  } finally {
    window.clearTimeout(timeout)
  }
}

async function geocodePickupAddress(recommendAfter = true) {
  const address = form.pickupAddress.trim()
  if (!address) {
    toastStore.warning('Dirección requerida', 'Escriba la dirección que desea ubicar.')
    return
  }

  try {
    locatingPickup.value = true
    const queries = pickupGeocodeQueries(address)
    let match: NominatimResult | null = null
    let matchedQuery = ''

    for (const query of queries) {
      match = await searchPickupGeocode(query)
      if (match) {
        matchedQuery = query
        break
      }
    }

    if (!match) {
      toastStore.warning(
        'Ubicación no encontrada',
        'No se encontró ni la dirección exacta ni una ubicación general. Pruebe con ciudad, provincia/estado y país.',
      )
      return
    }

    form.pickupLatitude = Number(match.lat)
    form.pickupLongitude = Number(match.lon)

    // La dirección comercial exacta es autoritativa y debe guardarse tal como fue escrita.
    // Si OSM solo encuentra la ciudad/zona general, usamos esas coordenadas para el mapa
    // sin reemplazar la dirección específica de recolección.
    form.pickupAddress = address

    if (normalizeCatalogValue(matchedQuery) !== normalizeCatalogValue(address)) {
      toastStore.warning(
        'Ubicación aproximada',
        `La dirección exacta no aparece en el mapa. Se ubicó usando “${matchedQuery}” y se conservará la dirección específica escrita.`,
      )
    }

    if (recommendAfter && selectedIncotermCode.value === 'EXW') await recommendNearestPorts()
  } catch (error) {
    toastStore.backendError(error, 'No se pudo ubicar la dirección en OpenStreetMap.')
  } finally {
    locatingPickup.value = false
  }
}

async function useCurrentLocation() {
  if (!navigator.geolocation) {
    toastStore.warning('Ubicación no disponible', 'El navegador no permite obtener la ubicación actual.')
    return
  }

  try {
    locatingPickup.value = true
    const position = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 30000,
      }),
    )
    await selectPickupFromMap({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    })
  } catch (error) {
    toastStore.backendError(error, 'No se pudo obtener la ubicación actual.')
  } finally {
    locatingPickup.value = false
  }
}

function selectRecommendedPort(polId: string) {
  const port = catalogs.pol.find((candidate) => candidate.id === polId)
  if (!port) return
  form.originId = polId
  toastStore.success(`POL actualizado a ${displayValue(port) || port.label || port.code}.`)
}

async function refreshWarehouseCatalog() {
  try {
    // Pickers can stay open across a Config deploy; refresh just this catalog on focus.
    const updatedWarehouses = await CatalogItemsService.select({ catalogGroupSlug: 'pricing-warehouses' })
    if (updatedWarehouses.length) catalogs.warehouses = updatedWarehouses
  } catch (error) {
    toastStore.backendError(error, 'No se pudo actualizar el listado de WHS.')
  }
}

async function applySelectedWarehouse() {
  const warehouse = selectedWarehouse.value
  if (!warehouse) return
  form.pickupAddress = warehouseAddress(warehouse)
  form.pickupLatitude = metadataNumber(warehouse, 'latitude', 'lat')
  form.pickupLongitude = metadataNumber(warehouse, 'longitude', 'lng')
  nearestPortRecommendations.value = []
  if (form.pickupAddress && (form.pickupLatitude == null || form.pickupLongitude == null)) {
    await geocodePickupAddress(false)
  }
}

function isOwnMaritimeLclRate(rate: RateDto): boolean {
  return String(rate.shipmentMode).toLowerCase() === 'lcl'
    && (rate.rateDetails ?? []).some((detail) =>
      /LCL\s*PROPIO|ConsolidadoId:|Fuente LCL:\s*Propio/i.test(String(detail.notes ?? '')))
}

function modalityForRate(rate: RateDto): Modality {
  if (rate.shipmentMode === 'Air' || rate.shipmentMode === 'AirConsol') return 'Air'
  if (rate.shipmentMode === 'Ftl' || rate.shipmentMode === 'Ltl') return 'Land'
  if (rate.shipmentMode === 'Lcl') {
    // The source of the maritime consolidation is stronger evidence than an
    // inherited PerKg basis from a quotation previously edited as Air LCL.
    if (isOwnMaritimeLclRate(rate)) return 'Maritime'
    const airFreight = (rate.rateDetails ?? []).some((detail) =>
      detail.costDetailType === 'Freight'
      && ['PerKg', 'PerLb', 'Per100Kg'].includes(detail.chargeBasis))
    const cargoText = (rate.cargoLines ?? []).map((line) => line.description ?? '').join(' ')
    const hasFlightContext = /a[eé]re[ao]|aviaci[oó]n|aeropuerto|airport|vuelos?/i.test(cargoText)
    const airportRoute = /\([A-Z]{3}\)/.test(rate.polName ?? '') && /\([A-Z]{3}\)/.test(rate.poeName ?? '')
    if (airFreight || hasFlightContext || airportRoute) return 'Air'
  }
  if (rate.shipmentMode === 'Fcl' || rate.shipmentMode === 'Lcl') return 'Maritime'
  return 'Multimodal'
}

function transitDaysFrom(value?: string | null) {
  const match = String(value ?? '').match(/\\d+/)
  return match ? Number(match[0]) : 0
}

function sanitizeCargoDescriptionForField(rawDescription: string | null | undefined) {
  return String(rawDescription ?? '')
    .split(/\s+·\s+/)
    .map((segment) => segment.trim())
    .filter(Boolean)
    .filter((segment) => !/^CABYS\s+\d+/i.test(segment))
    .filter((segment) => !/^Observaciones\s*:/i.test(segment))
    .filter((segment) => !/^Recolecci[oó]n\s*:/i.test(segment))
    .filter((segment) => !/^WHS\s+(?:FCA|FOB)\s*:/i.test(segment))
    .join(' · ')
}

const cargoDescriptionModel = computed({
  get: () => sanitizeCargoDescriptionForField(form.cargoDescription),
  set: (value: string) => {
    form.cargoDescription = value
  },
})

function hydratePersistedCargoDescription(rawDescription: string | null | undefined) {
  const raw = String(rawDescription ?? '').trim()
  if (!raw) {
    form.cargoDescription = ''
    return
  }

  const segments = raw
    .split(/\s+·\s+/)
    .map((segment) => segment.trim())
    .filter(Boolean)

  const cabysSegment = segments.find((segment) => /^CABYS\s+\d+/i.test(segment))
  const cabysMatch = cabysSegment?.match(/^CABYS\s+(\d+)/i)
  if (cabysMatch?.[1]) form.cabysCode = cabysMatch[1]

  const observationSegment = segments.find((segment) => /^Observaciones\s*:/i.test(segment))
  if (observationSegment) {
    form.cargoObservations = observationSegment.replace(/^Observaciones\s*:\s*/i, '').trim()
  }

  form.cargoDescription = sanitizeCargoDescriptionForField(raw)
}

async function selectCommercialGroupAlternative(rateId: string) {
  if (!savedQuoteGroup.value) return
  try {
    if (savedQuoteGroup.value.selectedRateId && savedQuoteGroup.value.selectedRateId !== rateId) {
      toastStore.warning('Cotización finalizada', 'La sub-QUO definitiva ya fue elegida; no se puede reemplazar.')
      return
    }
    await PricingService.selectRateGroup(rateId)
    const refreshed = await PricingService.getRateGroup(rateId)
    if (!refreshed || refreshed.selectedRateId !== rateId || !refreshed.alternatives.some((option) =>
      option.rateId === rateId && option.status === 'Selected'
      && option.quoteNumber === `${refreshed.parentQuoteNumber}-${option.suffix}`)) {
      throw new Error('Pricing no confirmó la sub-QUO principal seleccionada.')
    }
    savedQuoteGroup.value = refreshed
    expandedSavedQuotePanels.value = { ...expandedSavedQuotePanels.value, [rateId]: true }
    toastStore.success('Opción seleccionada', 'La QUO conserva el número del grupo; la otra alternativa no es una cotización rechazada.')
    if (props.rateId !== rateId) {
      await router.push({
        name: 'pricing-rate-wizard',
        params: { rateId },
        query: { mode: props.viewOnly ? 'view' : 'edit' },
      })
    } else {
      await hydrateExistingRate()
    }
  } catch (error) {
    toastStore.backendError(error, 'No se pudo seleccionar la sub-QUO.')
  }
}

async function loadRateComments(rateId: string) {
  rateComments.value = ''
  rateCommentsError.value = ''
  try {
    const response = await callEndpoint<unknown>({
      method: 'GET',
      path: `/api/pricing/rates/${rateId}/comments`,
    })
    const value = unwrapApiResponse<{ comments?: string | null }>(response as never)
    rateComments.value = value?.comments?.trim() ?? ''
  } catch (error) {
    rateCommentsError.value = error instanceof Error
      ? error.message
      : 'No fue posible cargar los comentarios de la tarifa.'
  }
}

useRealtimeListRefresh({
  prefixes: ['/api/pricing/rates'],
  refresh: () => { if (viewingOperationsLclRevision.value) return hydrateExistingRate() },
  isEditing: () => loadingExistingRate.value,
})

async function hydrateExistingRate() {
  if (!props.rateId) return
  try {
    loadingExistingRate.value = true
    hydratingExistingRate.value = true
    const [rate, revisions] = await Promise.all([
      PricingService.getRate(props.rateId),
      PricingService.getRateRevisions(props.rateId).catch(() => [] as RateRevisionDto[]),
    ])
    editingRate.value = rate
    rateRevisions.value = revisions
    cargoMeasurements.value = { ...rate.cargoMeasurements?.overrides }
    await loadRateComments(props.rateId)
    // Preserve the persisted commercial perspective when reopening a quotation.
    pricingQuoteOperationOverride.value = rate.operationType || ''
    const groupedQuote = await PricingService.getRateGroup(rate.id)
    // Redirect old parent and discarded sub-QUO links to the definitive quote.
    if (groupedQuote?.selectedRateId && groupedQuote.selectedRateId !== rate.id) {
      await router.replace({
        name: 'pricing-rate-wizard',
        params: { rateId: groupedQuote.selectedRateId },
        query: { mode: props.viewOnly ? 'view' : 'edit' },
      })
      return
    }
    savedQuoteGroup.value = groupedQuote
    savedGroupRates.value = groupedQuote
      ? await Promise.all(groupedQuote.alternatives.map((option) => PricingService.getRate(option.rateId)))
      : []
    if (groupedQuote?.selectedRateId && !Object.keys(expandedSavedQuotePanels.value).length)
      expandedSavedQuotePanels.value = { [groupedQuote.selectedRateId]: true }
    await hydrateFinalBackupDocuments(rate.finalBackupStorageIds)
    form.manualAllInPresentation = rate.manualAllInPresentation ?? null
    const modality = modalityForRate(rate)
    const equipment = [...catalogs.containers, ...catalogs.landEquipmentSizes, ...catalogs.landEquipmentTypes]
      .find((item) => item.id === rate.containerTypeId) ?? null
    const equipmentMeta = metadata(equipment)
    form.rateType = rate.rateType
    form.modality = modality
    form.shipmentMode = modality === 'Air' ? 'LCL' : String(rate.shipmentMode).toUpperCase()
    form.originId = rate.polId
    form.destinationId = rate.poeId
    form.podId = rate.podId ?? ''
    form.equipmentId = rate.containerTypeId
    selectedPoeIds.value = savedQuoteGroup.value
      ? [...new Set(savedQuoteGroup.value.alternatives
          .filter((option) => !savedQuoteGroup.value?.selectedRateId || option.rateId === savedQuoteGroup.value.selectedRateId)
          .map((option) => option.poeId))]
      : form.destinationId ? [form.destinationId] : []
    if (savedQuoteGroup.value) {
      selectedCarriersByPoe.value = Object.fromEntries(selectedPoeIds.value.map((poeId) => [
        poeId,
        savedQuoteGroup.value!.alternatives.filter((option) => option.poeId === poeId)
          .map((option) => option.carrierId),
      ]))
      const current = savedQuoteGroup.value.alternatives.find((option) => option.rateId === rate.id)
      if (current) {
        activeCarrierByPoe.value = { ...activeCarrierByPoe.value, [current.poeId]: current.carrierId }
        form.merchantHaulage = current.haulageMode === 'Merchant'
        form.carrierHaulage = current.haulageMode === 'Carrier'
      }
    }
    form.equipmentQuantity = Math.max(1, Number(rate.containerQuantity || 1))
    form.equipmentSize = String(equipmentMeta?.size ?? '')
    form.equipmentType = equipmentHasSizes.value ? String(equipmentMeta?.kind ?? '') : rate.containerTypeId
    form.incotermId = rate.incotermId ?? ''
    form.serviceIds = (rate.services ?? []).map((service) => service.id)
    form.loadDate = String(rate.validFrom).slice(0,10)
    form.validTo = String(rate.validTo).slice(0,10)
    form.selectedImportRateId = rate.sourceImportFclRateId ?? ''
    form.manualRate = !rate.sourceImportFclRateId
    form.clientName = rate.clientName ?? ''
    form.executiveName = rate.executiveName ?? ''
    // Hydration must not clear the persisted operation in the client-change watcher.
    resolvedCountryClientId.value = rate.clientAccountId ?? rate.clientLeadId ?? ''
    form.clientId = rate.clientAccountId ?? rate.clientLeadId ?? ''
    form.crmClientKind = rate.clientLeadId ? 'lead' : rate.clientAccountId ? 'account' : ''
    form.idtraNumber = rate.idtraNumber ?? ''
    form.otherReferences = rate.otherReferences ?? ''
    commercialOtherReferences.value = rate.otherReferences ?? ''
    commercialRejectionReason.value = rate.status === 'RejectedByClient' ? rate.closedReason ?? '' : ''
    commercialAction.value = null
    commercialActionError.value = ''
    if (selectedIncotermCode.value === 'EXW') {
      pickupLocations.value = rate.pickupLocations?.length
        ? rate.pickupLocations.map((pickup) => ({ ...pickup }))
        : rate.pickupAddress
          ? [{ address: rate.pickupAddress, latitude: rate.pickupLatitude ?? null, longitude: rate.pickupLongitude ?? null, cargoCondition: null }]
          : []
      resetPickupEditor()
    } else {
      pickupLocations.value = []
      form.pickupAddress = rate.pickupAddress ?? ''
      form.pickupLatitude = rate.pickupLatitude ?? null
      form.pickupLongitude = rate.pickupLongitude ?? null
    }
    // Inland transport services are independent of Incoterm, including EXW.
      form.inlandPickupLocation = rate.inlandPickupLocation
        ? { address: rate.inlandPickupLocation.address ?? '', latitude: rate.inlandPickupLocation.latitude ?? null, longitude: rate.inlandPickupLocation.longitude ?? null }
        : { address: '', latitude: null, longitude: null }
      form.inlandDeliveryLocation = rate.inlandDeliveryLocation
        ? { address: rate.inlandDeliveryLocation.address ?? '', latitude: rate.inlandDeliveryLocation.latitude ?? null, longitude: rate.inlandDeliveryLocation.longitude ?? null }
        : { address: '', latitude: null, longitude: null }
      form.inlandPickupLocations = (rate.inlandPickupLocations?.length
        ? rate.inlandPickupLocations : rate.inlandPickupLocation ? [rate.inlandPickupLocation] : [])
        .map(point => ({ ...point }))
      form.inlandDeliveryLocations = (rate.inlandDeliveryLocations?.length
        ? rate.inlandDeliveryLocations : rate.inlandDeliveryLocation ? [rate.inlandDeliveryLocation] : [])
        .map(point => ({ ...point }))
    // Tarifas nuevas persisten WarehouseId. Para tarifas históricas, resolver por
    // dirección/coordenadas evita que una revisión FCA pierda el WHS seleccionado.
    form.warehouseId = selectedIncotermCode.value === 'FCA' ? resolvePersistedWarehouseId(rate) : ''
    form.freeDays = form.modality === 'Air' ? 0 : Number(rate.freeDays || 0)
    form.transitDays = Math.max(0, Math.trunc(number(rate.transitDays ?? transitDaysFrom(rate.transitTime))))
    form.carrierRoute = rate.carrierRoute ?? ''
    form.carrierComments = rate.carrierComments ?? ''
    form.agentId = rate.agentId ?? ''
    // Evitar rehidratar la naviera del anterior LCL propio cuando la tarifa
    // vigente ya es coloader, también para cotizaciones sin marcador antiguo.
    const sourceNotes = (rate.rateDetails ?? []).map((detail) => String(detail.notes ?? ''))
    const hasColoaderSource = sourceNotes.some((note) => /Fuente LCL:\s*Coloader|LCL\s+COLOADER/i.test(note))
    const hasOwnSource = sourceNotes.some((note) => /Fuente LCL:\s*Propio|LCL\s*PROPIO|ConsolidadoId:/i.test(note))
    const isColoaderRate = String(rate.shipmentMode).toLowerCase() === 'lcl'
      && (hasColoaderSource || !hasOwnSource)
    form.carrierId = isColoaderRate || ['Air', 'AirConsol'].includes(rate.shipmentMode) ? '' : (rate.carrierId ?? '')
    form.currencyId = rate.currencyId
    exchangeRatePurchase.value = Number(rate.exchangeRatePurchase || rate.exchangeRateApplied || 0) || null
    exchangeRateSale.value = Number(rate.exchangeRateSale || rate.exchangeRateApplied || 0) || null
    exchangeRateDate.value = String(rate.exchangeRateDate ?? '').slice(0,10)
    exchangeRateSource.value = rate.exchangeRateSource || exchangeRateSource.value
    const freight = rate.rateDetails.find((detail) => detail.costDetailType === 'Freight')
    form.freightCost = Number(freight?.costAmount || 0)
    form.freightSale = Number(freight?.saleAmount || 0)
    form.cargoValue = Math.max(0, number(rate.cargoValue))
    form.cargoDescription = rate.cargoLines?.[0]?.description ?? ''
    hydratePersistedCargoDescription(rate.cargoLines?.[0]?.description)
    form.cargoWeightKg = resolvePersistedCargoWeightKg(rate.shipmentMode, rate.totalWeightKg, rate.cargoLines)
    form.cargoPallets = Math.max(1, Number(rate.cargoLines?.[0]?.pallets ?? rate.totalPallets ?? 1))
    form.cargoPackages = Math.max(0, Number(props.operationsReviewId && rate.totalPackages != null
      ? rate.totalPackages : rate.cargoLines?.[0]?.packages ?? rate.totalPackages ?? 0))
    form.storageDays = Math.max(0, Number(rate.storageDays ?? 0))
    form.cargoLengthCm = Number(rate.cargoLines?.[0]?.lengthCm ?? 0)
    form.cargoWidthCm = Number(rate.cargoLines?.[0]?.widthCm ?? 0)
    form.cargoHeightCm = Number(rate.cargoLines?.[0]?.heightCm ?? 0)
    // Ensure Pricing sees the saved equipment, packages, weight and storage days.
    await loadApplicableCosts()

    // Existing rate details are an authoritative snapshot. Do not delete
    // the only saved coloader charges merely because their charge basis,
    // provider association or historical notes look like a container charge.
    // Switching sources replaces these lines in applyLclRateSource instead.
    // Hydrate all persisted details so a route/catalog/coloader change cannot
    // silently remove their historical CostIds before a saved QUO is revised.
    rateLines.value = rate.rateDetails.map((detail) => {
      const configuredCost = detail.costId ? costs.value.find((cost) => cost.id === detail.costId) : null
      return {
        key: `existing:${detail.id}`,
        detailId: detail.id,
        section: sectionForDetail(detail.costDetailType, detail.name),
        name: detail.name,
        costDetailType: detail.costDetailType,
        costType: detail.costType,
        chargeBasis: detail.chargeBasis,
        costId: detail.costId ?? null,
        notes: detail.notes ?? null,
        billToClient: detail.billToClient ?? null,
        serviceIds: configuredCost?.services?.map((service) => service.id) ?? [],
        currencyId: detail.currencyId,
        currencyName: detail.currencyName,
        currencyCode: detail.currencyCode,
        amountCurrencyCode: detail.currencyCode,
        costAmount: Number(detail.costAmount || 0),
        saleAmount: Number(detail.saleAmount || 0),
        included: true,
        optional: detail.costType === 'Optional',
        manual: !detail.costId,
        applyDestinationTax:
          detail.applyDestinationTax ?? /IVA\s+\d+/i.test(String(detail.notes ?? '')),
        destinationTaxRate: Number(detail.destinationTaxRate || 0),
      } as RateLine
    })
    // An existing RateDetail is authoritative: opening edit must never reprice it from Costos y recargos.
    persistedBillingContext = billingContext()
    explicitlyRemovedPersistedDetailIds.value.clear()
    persistedRateLineBaselines.clear()
    for (const line of rateLines.value) {
      if (line.detailId) persistedRateLineBaselines.set(line.detailId, rateLineEditableSignature(line))
    }
    // Two different catalog CostIds can represent the same Release.
    // Keep a single identical line; edit/save removes the extra persisted Id.
    const uniqueReleaseLines = props.rateId ? rateLines.value : dedupeEquivalentReleaseLines(rateLines.value)
    if (uniqueReleaseLines.length !== rateLines.value.length) {
      toastStore.warning(
        'Release duplicado en la tarifa',
        'Se muestra un solo Release. Edite y guarde la tarifa para corregir también los detalles y totales almacenados.',
      )
    }
    rateLines.value = uniqueReleaseLines
    mergeConfiguredOptionalCostsIntoRateLines()
    if (!props.rateId && !props.viewOnly) {
      const serviceCurrency = selectedCurrency.value ?? catalogs.currencies[0]
      if (serviceCurrency) ensureCrcCustomsLine(rateLines.value, serviceCurrency)
    }
    step.value = props.viewOnly ? 9 : 8
    if (props.viewOnly && router.currentRoute.value.query.step === '8') step.value = 8
  } catch (error) {
    toastStore.backendError(error, 'No se pudo cargar la tarifa en el wizard.')
    await router.push({ name: 'pricing-rates' })
  } finally {
    hydratingExistingRate.value = false
    loadingExistingRate.value = false
  }
}

const operationsDraftApplied = ref(false)
const operationsDraftApplying = ref(false)
let refreshOperationsDraftCatalog: (() => Promise<boolean>) | undefined
const operationsFieldPending = ref<string[]>([])
const operationsExtraPending = ref<string[]>([])
const operationsFieldKeys = {
  pol: ['originId', 'pol'], poe: ['destinationId', 'poe'], pod: ['podId', 'pod'],
  warehouseId: ['warehouseId', 'warehouses'], carrierReference: ['carrierId', 'carriers'], agentReference: ['agentId', 'agents'],
} as const
function applyOperationsConsolidatedMeasurement(change: OperationsFieldDraftChange, checkOnly: boolean): boolean {
  // The shared consolidated-cargo build plugin supplies the actual implementation.
  // An untransformed wizard must never accept an unverified measurement.
  void change
  void checkOnly
  return false
}
function applyVerifiedOperationsCargo(checkOnly: boolean): boolean {
  // Replaced by consolidated-cargo runtime. Fail closed if not transformed.
  void checkOnly
  return !props.operationsCargoDraft.length
}
function applyVerifiedOperationsEquipmentWeights(checkOnly: boolean): boolean {
  // Replaced by unit-weight runtime. Fail closed if not transformed.
  void checkOnly
  return !props.operationsEquipmentWeightDraft.length
}
function applyOperationsField(change: OperationsFieldDraftChange, checkOnly = false): boolean {
  const same = (a: unknown, b: unknown) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase()
  const modalityForTransport = (transport: ReturnType<typeof operationsTransportForShipment>) =>
    transport === 'MARITIME' ? 'Maritime' : transport === 'ROAD' ? 'Land' : transport === 'AIR' ? 'Air' : null
  if (change.field === 'shipmentType') {
    const requested = normalizeOperationsShipment(change.requested)
    const original = normalizeOperationsShipment(change.original)
    const modality = modalityForTransport(operationsTransportForShipment(requested))
    if (!requested || !original || !modality || savedQuoteGroup.value ||
        (editingRate.value?.sourceImportFclRateId && requested !== 'FCL')) return false
    if (normalizeOperationsShipment(shipmentModeForApi.value) === requested && form.modality === modality) return true
    if (checkOnly || normalizeOperationsShipment(shipmentModeForApi.value) !== original ||
        form.modality !== modalityForTransport(operationsTransportForShipment(original))) return false
    // Preserve the accepted costs for the commercial review; do not synthesize
    // cargo measurements, alternate provider rates or unrelated services.
    form.modality = modality
    form.shipmentMode = requested
    return normalizeOperationsShipment(shipmentModeForApi.value) === requested
  }
  if (change.field === 'transportType') {
    return change.requested === operationsTransportForShipment(shipmentModeForApi.value) &&
      form.modality === modalityForTransport(operationsTransportForShipment(shipmentModeForApi.value))
  }
  if (change.field === 'equipment') {
    if (change.fclEquipmentChange) return operationsApplyFclEquipment?.(change.fclEquipmentChange, checkOnly) ?? false
    const evidence = change.equipmentChange
    if (!evidence || savedQuoteGroup.value || consolidatedCargoMode.value) return false
    const options = equipmentSource.value.filter(item => item.isActive !== false &&
      [item.label, item.code, displayValue(item)].some(value => same(value, evidence.requestedLabel)))
    if (options.length !== 1) return false
    const item = options[0]!
    if (same(form.equipmentId, item.id) && form.equipmentQuantity === evidence.requestedQuantity) return true
    if (checkOnly || !same(form.equipmentId, evidence.originalId) || form.equipmentQuantity !== evidence.originalQuantity ||
        (editingRate.value?.sourceImportFclRateId && !same(item.id, evidence.originalId))) return false
    const meta = metadata(item)
    if (equipmentHasSizes.value && (!meta?.size || !meta.kind || equipmentSource.value.filter(other => {
      const otherMeta = metadata(other)
      return otherMeta?.size === meta.size && otherMeta?.kind === meta.kind
    }).length !== 1)) return false
    form.equipmentSize = meta?.size ?? ''
    form.equipmentType = equipmentHasSizes.value ? meta!.kind! : item.id
    form.equipmentId = item.id
    form.equipmentQuantity = evidence.requestedQuantity
    return true
  }
  if (change.field.startsWith('service:')) {
    const id = change.field.slice(8)
    const remove = !change.requested || change.requested === '—'
    const selected = form.serviceIds.some(value => same(value, id))
    if (selected === !remove) return true
    if (checkOnly) return false
    if (remove) {
      form.serviceIds = form.serviceIds.filter(value => !same(value, id))
      return true
    }
    const service = catalogs.services.find(item => same(item.id, id))
    if (!service) return false
    form.serviceIds = [...form.serviceIds, service.id]
    return true
  }
  if (change.field in operationsFieldKeys) {
    const [key, catalog] = operationsFieldKeys[change.field as keyof typeof operationsFieldKeys]
    const ids = change.catalogChange
    if (!ids || !catalogs[catalog].some(item => same(item.id, ids.requestedId))) return false
    if (same(form[key], ids.requestedId)) return true
    if (checkOnly || !same(form[key], ids.originalId)) return false
    // Multi-QUO route edits require its existing alternative selection flow.
    if (savedQuoteGroup.value && ['pol','poe','pod','carrierReference'].includes(change.field)) return false
    form[key] = ids.requestedId
    if (key === 'destinationId') selectedPoeIds.value = [ids.requestedId]
    return same(form[key], ids.requestedId)
  }
  if (change.field === 'incoterm') {
    const term = (value: string) => value.toUpperCase().match(/\b(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)\b/)?.[1] || ''
    const requested = term(change.requested)
    const options = catalogs.incoterms.filter(item => normalizeIncotermCode(item.code, displayValue(item)) === requested)
    if (!requested || options.length !== 1) return false
    if (selectedIncotermCode.value === requested) return true
    if (checkOnly || selectedIncotermCode.value !== term(change.original)) return false
    form.incotermId = options[0]!.id
    return true
  }
  if (change.field === 'pickupAddress') {
    if (!inlandPickupServiceSelected.value || !change.requested.trim()) return false
    const address = form.inlandPickupLocations[0]?.address || form.pickupAddress
    if (same(address, change.requested)) return true
    if (checkOnly || form.inlandPickupLocations.length > 1 || !same(address, change.original)) return false
    syncExwPickupFromService([{ address: change.requested.trim(), latitude: null, longitude: null, cargoCondition: null }])
    return true
  }
  if (change.field === 'destinationAddress') {
    if (!inlandDeliveryServiceSelected.value || form.inlandDeliveryLocations.length !== 1) return false
    const point = form.inlandDeliveryLocations[0]!
    if (same(point.address, change.requested) && same(form.inlandDeliveryLocation.address, change.requested)) return true
    if (checkOnly || !same(point.address, change.original)) return false
    const next = { ...point, address: change.requested.trim(), latitude: null, longitude: null }
    form.inlandDeliveryLocations = [next]
    form.inlandDeliveryLocation = { address: next.address, latitude: null, longitude: null }
    return true
  }
  if (change.field === 'volumeValue' && operationsFullVolumeCbm() !== null) {
    const amount = (value: string) => /^\d+(?:\.\d+)? CBM$/i.test(value) ? Number.parseFloat(value) : NaN
    const requested = amount(change.requested)
    if (!Number.isFinite(requested)) return false
    if (Math.abs(operationsFullVolumeCbm()! - requested) <= 0.00005) return true
    if (checkOnly || !(Math.abs(operationsFullVolumeCbm()! - amount(change.original)) <= 0.00005)) return false
    cargoMeasurements.value.physicalVolumeCbm = requested
    return true
  }
  if (['cargoLengthCm', 'cargoWidthCm', 'cargoHeightCm', 'volumeValue'].includes(change.field))
    return applyOperationsConsolidatedMeasurement(change, checkOnly)
  if (change.field === 'cargoDescription') {
    if (same(form.cargoDescription, change.requested)) return true
    if (checkOnly || consolidatedCargoMode.value || !same(form.cargoDescription, change.original)) return false
    form.cargoDescription = change.requested
    return true
  }
  if (change.field === 'packageCount') {
    const parse = (value: string) => /^\d+ bultos$/i.test(value) ? Number.parseInt(value, 10) : NaN
    const requested = parse(change.requested)
    if (!Number.isSafeInteger(requested)) return false
    if (number(form.cargoPackages) === requested) return true
    if (consolidatedCargoMode.value) return false
    if (checkOnly || number(form.cargoPackages) !== parse(change.original)) return false
    form.cargoPackages = requested
    return true
  }
  if (change.field === 'overweight') {
    const parse = (value: string) => same(value, 'Sí') ? true : same(value, 'No') ? false : null
    const requested = parse(change.requested)
    if (requested === null) return false
    if (form.overweight === requested) return true
    if (checkOnly || form.overweight !== parse(change.original)) return false
    // FCL/FTL overweight follows measured individual weights.
    if (['Fcl','Ftl'].includes(shipmentModeForApi.value)) return false
    form.overweight = requested
    return true
  }
  return false
}
function operationsExtraMatches(change: OperationsAdditionalCostDraft, line: RateLine) {
  const currency = findById(catalogs.currencies, line.currencyId)
  return line.included && !line.detailId && (!change.sourceCostId || line.costId === change.sourceCostId) &&
    line.name === change.name && line.costDetailType === change.category &&
    effectiveChargeBasisForLine(line) === change.basis &&
    canonicalCurrencyCode({ currencyId: line.currencyId, currencyCode: currency?.code ?? line.currencyCode, currencyName: displayValue(currency) }) === change.currencyCode &&
    Math.abs(quantityForRateLine(line) - change.quantity) <= 0.0001 &&
    Math.abs(line.costAmount - change.unitCost) <= 0.0001
}
async function applyOperationsExtra(change: OperationsAdditionalCostDraft, reviewId: string): Promise<boolean> {
  const key = 'operations-extra:' + change.lineId
  const current = rateLines.value.find(line => line.key === key)
  if (current) return operationsExtraMatches(change, current)
  const cost = allCosts.value.find(item => item.id === change.sourceCostId)
  if (props.operationsReviewId !== reviewId ||
      !props.operationsAdditionalCostDraft.some(item => JSON.stringify(item) === JSON.stringify(change))) return false
  if (!change.sourceCostId) return applyOperationsUnlistedCost(change, key)
  if (!cost || cost.isActive === false || cost.name !== change.name ||
      cost.costDetailType !== change.category || cost.chargeBasis !== change.basis || cost.costDetailType === 'Insurance') return false
  const currency = findById(catalogs.currencies, cost.currencyId)
  const amounts = resolvedConditionalCost(cost)
  if (!currency || canonicalCurrencyCode({ currencyId: currency.id, currencyCode: currency.code, currencyName: displayValue(currency) }) !== change.currencyCode) return false
  const sameCost = rateLines.value.filter(line => line.costId === cost.id)
  if (sameCost.length > 1 || sameCost.some(line => line.detailId)) return false
  const line: RateLine = {
    key, section: sectionForCost(cost), name: change.name, costDetailType: cost.costDetailType,
    costType: cost.costType, chargeBasis: cost.chargeBasis, costId: cost.id,
    currencyId: currency.id, currencyName: displayValue(currency), currencyCode: currency.code,
    amountCurrencyCode: change.currencyCode, costAmount: change.unitCost, saleAmount: sameCost[0]?.saleAmount ?? amounts?.saleAmount ?? 0,
    contextLabel: 'Costo informado por Operations · ' + change.supplier,
    notes: [cost.notes, 'Rubro Operations: ' + change.lineId, 'Proveedor Operations: ' + change.supplier, 'Operations: ' + change.reason].filter(Boolean).join(' · '),
    included: true, optional: false, manual: false, serviceIds: cost.services?.map(service => service.id) ?? [],
  }
  if (!operationsExtraMatches(change, line)) return false
  rateLines.value = [...rateLines.value.filter(item => !sameCost.includes(item)), line]
  return true
}
function applyOperationsUnlistedCost(change: OperationsAdditionalCostDraft, key: string): boolean {
  const pickup = change.lineId === 'pickup:unquoted'
  if (pickup && selectedIncotermCode.value !== 'EXW') return false
  const currency = catalogs.currencies.find(item => canonicalCurrencyCode({
    currencyId: item.id, currencyCode: item.code, currencyName: displayValue(item),
  }) === change.currencyCode)
  const basis = manualChargeBasisOptions.value.find(option => option.value === change.basis)?.value
  const category = (['OriginCharge', 'DestinationCharge', 'Freight', 'InlandTransport', 'PortCharge', 'AgentCharge',
    'CustomsCharge', 'Documentation', 'Other'] as const).find(value => value === change.category)
  if (!currency || !basis || !category) return false
  const candidates = rateLines.value.filter(line => !line.detailId && line.costDetailType === change.category &&
    (pickup ? line.section === 'pickup_origin' : normalizeCatalogValue(line.name) === normalizeCatalogValue(change.name)) &&
    line.currencyId === currency.id && (pickup || effectiveChargeBasisForLine(line) === change.basis))
  if (candidates.length > 1) return false
  const existing = candidates[0]
  const line: RateLine = {
    ...existing, key, costId: null, name: change.name, section: pickup ? 'pickup_origin' : sectionForDetail(category, change.name),
    costDetailType: category, costType: existing?.costType ?? 'Fixed', chargeBasis: basis,
    currencyId: currency.id, currencyName: displayValue(currency), currencyCode: currency.code,
    amountCurrencyCode: change.currencyCode, costAmount: change.unitCost,
    saleAmount: existing ? existing.saleAmount * quantityForRateLine(existing) / change.quantity : 0,
    included: true, optional: false, manual: true,
    notes: [existing?.notes, 'Operations', change.supplier, change.reason,
      'Rubro Operations: ' + change.lineId, change.supplier && 'Proveedor Operations: ' + change.supplier].filter(Boolean).join(' · '),
    serviceIds: pickup && requiredExwPickupService.value ? [requiredExwPickupService.value.id] : existing?.serviceIds,
  }
  if (!operationsExtraMatches(change, line)) return false
  rateLines.value = [...rateLines.value.filter(item => item !== existing), line]
  return true
}
function operationsCostStatus(line: RateLine): string {
  if (!props.operationsReviewId) return ''
  if (line.key.startsWith('operations-extra:')) return 'Cargo adicional de Operations'
  if (!line.detailId) return ''
  if (props.operationsCostDraft.some(change => change.detailId === line.detailId)) return 'Costo modificado por Operations'
  return props.operationsConfirmedCostIds.includes(line.detailId) ? 'Costo confirmado por Operations' : ''
}
function applyOperationsRequestedWeight(change: OperationsWeightDraftChange): boolean {
  if (Math.abs(number(form.cargoWeightKg) - change.requestedWeightKg) <= 0.0001) return true
  if (Math.abs(number(form.cargoWeightKg) - change.originalWeightKg) > 0.0001) return false
  // The existing unit-weight transform supplies the FCL/FTL implementation.
  if (shipmentModeForApi.value === 'Fcl' || shipmentModeForApi.value === 'Ftl') return false
  // Consolidated cargo weight is calculated from physical cargo lines; do not guess distribution.
  if (shipmentModeForApi.value === 'Lcl' || shipmentModeForApi.value === 'Ltl') return false
  form.cargoWeightKg = change.requestedWeightKg
  return true
}
function operationsExwMatches(change: OperationsExwDraftChange): boolean {
  const service = requiredExwPickupService.value
  return selectedIncotermCode.value === 'EXW' && !!service && form.serviceIds.includes(service.id) &&
    form.inlandPickupLocations.some(point => point.address.trim() === change.requestedAddress)
}
function applyOperationsExwDraft(change: OperationsExwDraftChange): boolean {
  if (operationsExwMatches(change)) return true
  if (![change.originalIncoterm, 'EXW'].includes(selectedIncotermCode.value)) return false
  const exw = catalogs.incoterms.filter(item => normalizeIncotermCode(item.code, displayValue(item)) === 'EXW')
  const service = requiredExwPickupService.value
  if (exw.length !== 1) return false
  form.incotermId = exw[0]!.id
  if (!service || form.inlandPickupLocations.length > 1) return false
  const existing = form.inlandPickupLocations.find(point => point.address.trim() === change.requestedAddress)
  // Historical evidence includes the verified address, not coordinates or cargo condition.
  // Keep metadata only when the physical address already matches; do not invent it.
  const point: RateInlandServiceLocation = existing ? { ...existing } : {
    address: change.requestedAddress, latitude: null, longitude: null, cargoCondition: pickupCargoCondition.value || null,
  }
  if (!form.serviceIds.includes(service.id)) form.serviceIds = [...form.serviceIds, service.id]
  syncExwPickupFromService([point])
  return operationsExwMatches(change)
}
let operationsApplyFclEquipment: ((change: NonNullable<OperationsFieldDraftChange['fclEquipmentChange']>, checkOnly: boolean) => boolean) | undefined
let operationsFclContext: (() => unknown) | undefined
let operationsRestoreFclContext: ((before: unknown, after: unknown) => void) | undefined
let operationsReconcileFclFreight: (() => void) | undefined
let operationsPendingFclFreight: (() => string[]) | undefined
let operationsRefreshFclFreight: (() => Promise<void>) | undefined
let operationsSyncFclLineCost: ((line: RateLine) => void) | undefined
let operationsCargoForDraft: (() => unknown[]) | undefined
let operationsRestoreCargoDraft: ((draft: unknown[]) => void) | undefined

function operationsDraftSnapshot() {
  return JSON.parse(JSON.stringify({
    form, measurements: cargoMeasurements.value, cargo: operationsCargoForDraft?.() ?? [], lines: rateLines.value,
    removed: [...explicitlyRemovedPersistedDetailIds.value], fcl: operationsFclContext?.(), pickups: pickupLocations.value,
  })) as {
    form: Record<string, unknown>; measurements: CargoMeasurementOverrides;
    cargo: unknown[]; lines: RateLine[]; removed?: string[]; fcl?: unknown; pickups?: RatePickupLocationDto[]
  }
}
type OperationsDraftSnapshot = ReturnType<typeof operationsDraftSnapshot>
const operationsGeneratedDraft = ref<{ fields: string[]; before: OperationsDraftSnapshot; after: OperationsDraftSnapshot } | null>(null)
const sameDraftValue = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right)

function undoRevokedOperationsChoices() {
  const generated = operationsGeneratedDraft.value
  if (!generated || generated.fields.every(field => props.operationsChoiceFields.includes(field))) return
  const { before, after } = generated
  for (const [key, value] of Object.entries(after.form)) {
    const current = form as unknown as Record<string, unknown>
    if (key === 'serviceIds' && Array.isArray(value) && Array.isArray(before.form[key])) {
      const prior = before.form[key] as string[]
      const added = new Set(value.filter(id => !prior.includes(id)))
      form.serviceIds = [...new Set([...form.serviceIds.filter(id => !added.has(id)), ...prior.filter(id => !value.includes(id))])]
    } else if (!sameDraftValue(before.form[key], value) && sameDraftValue(current[key], value)) current[key] = before.form[key]
  }
  if (before.pickups && sameDraftValue(pickupLocations.value, after.pickups)) pickupLocations.value = before.pickups
  for (const key of Object.keys(after.measurements) as Array<keyof CargoMeasurementOverrides>) {
    if (before.measurements[key] !== after.measurements[key] && cargoMeasurements.value[key] === after.measurements[key])
      cargoMeasurements.value[key] = before.measurements[key]
  }
  if (!sameDraftValue(before.cargo, after.cargo) && sameDraftValue(operationsCargoForDraft?.(), after.cargo))
    operationsRestoreCargoDraft?.(before.cargo)
  if (after.fcl !== undefined && !sameDraftValue(before.fcl, after.fcl))
    operationsRestoreFclContext?.(before.fcl, after.fcl)
  const originals = new Map(before.lines.map(line => [line.key, line]))
  const applied = new Map(after.lines.map(line => [line.key, line]))
  rateLines.value = rateLines.value.flatMap(line => {
    const updated = applied.get(line.key)
    const original = originals.get(line.key)
    if (!updated) return [line]
    if (!original) return sameDraftValue(line, updated) ? [] : [line]
    const restored = { ...line }
    for (const key of Object.keys(updated) as (keyof RateLine)[]) {
      if (!sameDraftValue(original[key], updated[key]) && sameDraftValue(line[key], updated[key]))
        Object.assign(restored, { [key]: original[key] })
    }
    return [restored]
  })
  for (const original of before.lines)
    if (!applied.has(original.key) && !rateLines.value.some(line => line.key === original.key))
      rateLines.value.push(original)
  for (const id of after.removed ?? [])
    if (!before.removed?.includes(id)) explicitlyRemovedPersistedDetailIds.value.delete(id)
  operationsGeneratedDraft.value = null
  return true
}

async function applyOperationsCostDraft() {
  if (!props.operationsReviewId || !editingRate.value || loadingExistingRate.value || hydratingExistingRate.value || operationsDraftApplying.value) return
  const reviewId = props.operationsReviewId
  const choiceFields = [...props.operationsChoiceFields]
  operationsDraftApplying.value = true
  const before = operationsGeneratedDraft.value?.before ?? operationsDraftSnapshot()
  try {
  const priority = (field: string) => field === 'shipmentType' ? -3 : field === 'transportType' ? -2 :
    field === 'incoterm' || field.startsWith('service:') ? -1 : Number(field === 'volumeValue' || field === 'pickupAddress')
  const fields = props.operationsFieldDraft.filter(change =>
    !props.operationsExwDraft || !['incoterm', 'pickupAddress'].includes(change.field))
    .sort((a, b) => priority(a.field) - priority(b.field))
  operationsFieldPending.value = fields.filter(change => !applyOperationsField(change)).map(change => change.field)
  const cargoApplied = applyVerifiedOperationsCargo(false) && applyVerifiedOperationsEquipmentWeights(false)
  if (!cargoApplied) toastStore.warning('Carga pendiente de verificar', 'No se pudo aplicar el detalle sin alterar datos comerciales no verificados.')
  let unresolved = !cargoApplied || !applyOperationsMeasurements(false) || props.operationsOtherChanges.length > 0 || operationsFieldPending.value.length > 0
  if (props.operationsExwDraft && !applyOperationsExwDraft(props.operationsExwDraft)) {
    toastStore.warning('Recolección pendiente de verificar', 'Revise el Incoterm y la dirección de recolección solicitados en Pantalla 3.')
    unresolved = true
  }
  if (props.operationsHasWeightChange && (!props.operationsWeightDraft || !applyOperationsRequestedWeight(props.operationsWeightDraft))) {
    toastStore.warning('Peso pendiente de verificar', 'Indique los pesos individuales reales de la solicitud. No se distribuirá automáticamente un peso total entre varias unidades.')
    unresolved = true
  }
  if (props.operationsExpectedCostChanges !== props.operationsCostDraft.length + props.operationsAdditionalCostDraft.length) {
    unresolved = true
  }
  // Let route, Incoterm and service dependencies settle before overlaying the requested costs.
  await nextTickForPoe()
  if (fields.some(change => change.fclEquipmentChange) && !operationsFieldPending.value.includes('equipment'))
    await operationsRefreshFclFreight?.()
  if (refreshOperationsDraftCatalog && !await refreshOperationsDraftCatalog()) unresolved = true
  if (props.operationsReviewId !== reviewId || JSON.stringify(choiceFields) !== JSON.stringify(props.operationsChoiceFields)) return
  const same = (a: number, b: number) => Math.abs(a - b) <= 0.000001
  const matches: { line: RateLine; requested: number }[] = []
  for (const change of props.operationsCostDraft) {
    const lines = rateLines.value.filter(line => line.detailId?.toLowerCase() === change.detailId.toLowerCase())
    const line = lines[0]
    const persisted = editingRate.value.rateDetails.find(detail => detail.id.toLowerCase() === change.detailId.toLowerCase())
    const quantity = line ? quantityForRateLine(line) : 0
    const requested = quantity > 0 ? Math.round(change.requestedTotal / quantity * 10000) / 10000 : NaN
    if (lines.length !== 1 || !line || !persisted || !line.included ||
        line.currencyId.toLowerCase() !== change.currencyId.toLowerCase() ||
        !Number.isFinite(requested) || Math.abs(requested * quantity - change.requestedTotal) >= 0.01 ||
        effectiveChargeBasisForLine(line) !== line.chargeBasis ||
        line.chargeBasis !== persisted.chargeBasis || line.costDetailType === 'Insurance' ||
        !same(persisted.commercialQuantity ?? persisted.quantity, change.quantity) ||
        !same(persisted.commercialUnitCost ?? persisted.costAmount, persisted.costAmount) ||
        (!same(line.costAmount, change.originalUnitCost) && !same(line.costAmount, requested))) {
      toastStore.warning('Costo pendiente de verificar', (persisted?.name || line?.name || change.detailId) +
        ': revise su identidad, cantidad y moneda en la comparación.')
      unresolved = true
      continue
    }
    matches.push({ line, requested })
  }
  // Only independently verified rows are applied. Preserve sale prices and IDs.
  for (const match of matches) {
    match.line.costAmount = match.requested
    if (match.line.costDetailType === 'Freight') operationsSyncFclLineCost?.(match.line)
  }
  const freight = rateLines.value.filter(line => line.included && line.costDetailType === 'Freight')
  if (freight.length === 1 && matches.some(match => match.line === freight[0])) form.freightCost = freight[0]!.costAmount
  operationsExtraPending.value = []
  for (const change of props.operationsAdditionalCostDraft) {
    if (!await applyOperationsExtra(change, reviewId)) operationsExtraPending.value.push(change.name)
  }
  if (operationsExtraPending.value.length)
    toastStore.warning('Cargos pendientes de verificar', operationsExtraPending.value.join(' · '))
  unresolved ||= operationsExtraPending.value.length > 0
  operationsDraftApplied.value = !unresolved
  } finally {
    operationsGeneratedDraft.value = { fields: choiceFields, before, after: operationsDraftSnapshot() }
    operationsDraftApplying.value = false
  }
}
watch(() => [props.operationsMeasurementDraft, props.operationsCargoDraft, props.operationsEquipmentWeightDraft, props.operationsCostDraft, props.operationsWeightDraft, props.operationsExwDraft, props.operationsFieldDraft, props.operationsAdditionalCostDraft], () => {
  operationsDraftApplied.value = false
})
function operationsKnownChangesMatch() {
  if (!props.operationsReviewId) return true
  // Pricing cannot edit screens 1–4. An unrepresented difference must not
  // disappear merely because the remaining cost lines happen to match.
  if (!applyOperationsMeasurements(true)) return false
  if (props.operationsOtherChanges.length || !applyVerifiedOperationsCargo(true) || !applyVerifiedOperationsEquipmentWeights(true) ||
      props.operationsExpectedCostChanges !== props.operationsCostDraft.length + props.operationsAdditionalCostDraft.length) return false
  if (props.operationsExwDraft && !operationsExwMatches(props.operationsExwDraft)) return false
  if (props.operationsHasWeightChange && (!props.operationsWeightDraft ||
      Math.abs(number(form.cargoWeightKg) - props.operationsWeightDraft.requestedWeightKg) > 0.0001)) return false
  if (!props.operationsFieldDraft.every(change => applyOperationsField(change, true))) return false
  if (props.operationsFieldDraft.some(change => ['shipmentType', 'transportType', 'equipment'].includes(change.field)) &&
      !consolidatedCargoMode.value && !selectedEquipment.value) return false
  if (!props.operationsAdditionalCostDraft.every(change => {
    const lines = rateLines.value.filter(line => line.key === 'operations-extra:' + change.lineId)
    return lines.length === 1 && operationsExtraMatches(change, lines[0]!)
  })) return false
  return props.operationsCostDraft.every(change => {
    const matches = rateLines.value.filter(line => line.detailId?.toLowerCase() === change.detailId.toLowerCase() && line.included)
    return matches.length === 1 && matches[0]!.currencyId.toLowerCase() === change.currencyId.toLowerCase() &&
      Math.abs(matches[0]!.costAmount * quantityForRateLine(matches[0]!) - change.requestedTotal) <= 0.01
  })
}

const nextSavedAlternativeId = ref<string | null>(null)

function canEditSavedAlternative(rateId: string) {
  const group = savedQuoteGroup.value
  const canEdit = savedGroupRates.value.some(rate => rate.id === rateId && rate.status === 'Draft')
    ? authStore.hasScope(PRICING_SCOPES.granularCoreRates.edit)
    : canUpdateRateStatus.value
  return Boolean(canEdit && group?.alternatives.some(option => option.rateId === rateId)
    && (!group.selectedRateId || group.selectedRateId === rateId)
    && !props.modificationRequestId && !props.rateRequestId && !props.sellerEditRequestId
    && !sellerModificationSourceActive.value && !props.operationsReviewId)
}

async function editSavedAlternative(rateId: string) {
  if (!canEditSavedAlternative(rateId) || saving.value || saveButtonWorking.value || uploadingFinalBackups.value) return
  if (props.viewOnly) {
    await router.push({ name: 'pricing-rate-wizard', params: { rateId }, query: { mode: 'edit' } })
    return
  }
  if (rateId === editingRate.value?.id || step.value !== 8 || pendingModificationDelivery.value) return
  // Never discard an unsaved draft when changing the active alternative.
  nextSavedAlternativeId.value = rateId
  try {
    await handleSaveRateClick(isSavedDraft.value)
  } finally {
    nextSavedAlternativeId.value = null
  }
}

function editCurrentRate() {
  if (!editingRate.value) return
  router.replace({ name: 'pricing-rate-wizard', params: { rateId: editingRate.value.id }, query: { mode: 'edit' } })
}

function goToStep(target: number) {
  if (target < 1 || target > maxStep.value) return
  // Crear mantiene el flujo guiado; Ver y Editar pueden recorrer libremente toda la tarifa.
  if (props.rateId || target <= step.value) step.value = target
}

function commercialStatusLabel(status: string) {
  return ({
    PendingApproval: 'Pendiente de aprobación',
    ApprovedByManagement: 'Aprobada por gerencia',
    RejectedByManagement: 'Rechazada por gerencia',
    Open: 'Abierta',
    Sent: 'Enviada',
    AcceptedByClient: 'Aceptada',
    RejectedByClient: 'Rechazada',
    RequestedByClient: 'Solicitada por cliente',
    Closed: 'Cerrada',
    Cancelled: 'Cancelada',
    Expired: 'Vencida',
    Draft: 'Borrador',
    QUOVinculada: 'Cliente aceptó otra QUO',
  } as Record<string, string>)[status] ?? status
}

async function markCurrentRateSent() {
  const rate = editingRate.value
  const resend = canResendPendingReapproval.value
  if (!rate || (!canMarkSent.value && !resend)) return
  try {
    commercialStatusSaving.value = true
    commercialActionError.value = ''
    if (resend) {
      await PricingService.resendRateRevision(rate.id, rate.revisionNumber || 1)
      toastStore.info('Reenvío de revisión solicitado', 'La solicitud quedó registrada para el vendedor.')
    } else {
      await PricingService.setRateStatus(rate.id, { status: 'Sent', expectedRevisionNumber: rate.revisionNumber })
      toastStore.success('Tarifa marcada como enviada.', 'Se preparó el correo con el PDF para el vendedor.')
    }
    await hydrateExistingRate()
  } catch (error) {
    commercialActionError.value = resend
      ? 'No se pudo reenviar la revisión al vendedor.'
      : 'No se pudo marcar la tarifa como enviada.'
    toastStore.backendError(error, commercialActionError.value)
  } finally {
    commercialStatusSaving.value = false
  }
}

function applyMasterTariff() {
  if (!editingRate.value || !isMasterTariff.value) return

  modalStore.open({
    title: 'Aplicar tarifario a cliente',
    component: PricingApplyTariffModal,
    size: 'lg',
    surface: 'solid',
    props: {
      rate: editingRate.value,
      onApplied: async (appliedRateId: string) => {
        await router.push({
          name: 'pricing-rate-wizard',
          params: { rateId: appliedRateId },
          query: { mode: 'view' },
        })
      },
    },
  })
}

function openLinkedQuoteModal(rateId: string) {
  if (!rateId || (!canUpdateRateStatus.value && !canApproveLowMargin.value)) return
  modalStore.open({
    title: 'Cliente aceptó otra QUO',
    component: PricingLinkAcceptedQuoteModal,
    size: 'lg',
    props: {
      rateId,
      onLinked: async () => {
        // Al duplicar FCL aún no existe la nueva QUO: mantener el borrador intacto.
        if (props.rateId) {
          await hydrateExistingRate()
        }
      },
    },
  })
}

function startCommercialDecision(action: 'accept' | 'reject') {
  if (!canAcceptOrReject.value) return
  groupedAcceptanceRateId.value = null
  commercialAction.value = action
  commercialActionError.value = ''
  if (action === 'accept') {
    commercialOtherReferences.value = editingRate.value?.otherReferences ?? ''
  }
  if (action === 'reject') commercialRejectionReason.value = ''
}

function openAcceptanceNotificationResendModal() {
  const rate = editingRate.value
  if (!rate || rate.status !== 'AcceptedByClient' || !canUpdateRateStatus.value) return
  modalStore.open({
    title: 'Reenviar notificación de aceptación',
    component: PricingResendAcceptanceEmailModal,
    size: 'md',
    props: {
      rateId: rate.id,
      quoteNumber: rate.quoNumber || rate.rateCode,
    },
  })
}

function startAcceptedRateCancellation() {
  if (!editingRate.value || !canCancelAccepted.value || commercialStatusSaving.value) return
  modalStore.open({
    title: 'Cancelar cotización',
    component: PricingCancelAcceptedRateModal,
    size: 'md',
    props: {
      rateId: editingRate.value.id,
      rateCode: editingRate.value.rateCode,
      onSaved: async () => {
        await hydrateExistingRate()
      },
    },
  })
}

async function submitCommercialDecision() {
  if (!editingRate.value || !commercialAction.value || commercialStatusSaving.value || manualLinkBusy.value) return
  if (commercialAction.value === 'accept' && manualSearchUnresolved.value) {
    commercialActionError.value = 'Seleccione un IDTRA elegible o cancele explícitamente la búsqueda.'
    return
  }
  const alternativeId = groupedAcceptanceRateId.value
  if (!canAcceptOrReject.value && !(commercialAction.value === 'accept' && alternativeId && canAcceptSavedAlternative(alternativeId))) return
  if (commercialAction.value === 'reject' && !commercialRejectionReason.value.trim()) {
    commercialActionError.value = 'El motivo de rechazo es obligatorio.'
    return
  }
  if (commercialAction.value === 'accept' && commercialAcceptanceInvalid.value) {
    commercialActionError.value = commercialOtherReferencesError.value
    return
  }

  try {
    commercialStatusSaving.value = true
    commercialActionError.value = ''
    if (commercialAction.value === 'accept') {
      const rateId = alternativeId ?? editingRate.value.id
      if (manualIdtraSelection.value) await linkExistingManualIdtra()
      if (alternativeId && savedQuoteGroup.value && !savedQuoteGroup.value.selectedRateId) {
        await PricingService.selectRateGroup(rateId)
      }
      await PricingService.setRateStatus(rateId, {
        status: 'AcceptedByClient',
        expectedRevisionNumber: rateId === editingRate.value.id ? editingRate.value.revisionNumber : undefined,
        otherReferences: commercialOtherReferences.value.trim(),
        expectedOperationalIdtraCaseId: manualReservedCaseId.value,
      })
      toastStore.success('Tarifa aceptada', manualReservedIdtra.value || historicalIdtra(manualLinkRate.value?.operationalIdtraOverride ? manualLinkRate.value.operationalIdtraNumber : manualLinkRate.value?.idtraNumber) ? 'Se reutilizará el IDTRA registrado.' : 'Operations creará el IDTRA automáticamente. Verifique la apertura en Trámites.')
    } else {
      await PricingService.setRateStatus(editingRate.value.id, {
        status: 'RejectedByClient',
        reason: commercialRejectionReason.value.trim(),
      })
      toastStore.success('Tarifa marcada como rechazada.')
    }
    const chosenRateId = commercialAction.value === 'accept' ? alternativeId : null
    groupedAcceptanceRateId.value = null
    commercialAction.value = null
    if (chosenRateId && chosenRateId !== props.rateId) {
      await router.push({ name: 'pricing-rate-wizard', params: { rateId: chosenRateId }, query: { mode: 'view' } })
    } else {
      await hydrateExistingRate()
    }
  } catch (error) {
    commercialActionError.value = commercialAction.value === 'accept'
      ? pricingIdtraLinkError(error)
      : 'No se pudo rechazar la tarifa.'
    toastStore.backendError(error, commercialActionError.value)
  } finally {
    commercialStatusSaving.value = false
  }
}

async function approveCurrentRate() {
  if (!editingRate.value || !canApproveCurrentRate.value || commercialStatusSaving.value) return
  try {
    commercialStatusSaving.value = true
    await PricingService.approveRateMargin(editingRate.value.id, editingRate.value.revisionNumber)
    await hydrateExistingRate()
    toastStore.success('Margen aprobado', savedQuoteGroup.value
      ? 'Se aprobaron todas las alternativas pendientes de esta QUO.'
      : 'La cotización quedó aprobada.')
  } catch (error) {
    toastStore.backendError(error, 'No se pudo aprobar el margen de la cotización.')
  } finally {
    commercialStatusSaving.value = false
  }
}

async function downloadCurrentQuote() {
  if (!editingRate.value || downloadingQuote.value) return
  try {
    downloadingQuote.value = true
    await PricingService.downloadRateDocument(
      editingRate.value.id,
      savedQuoteGroup.value && !savedQuoteGroup.value.selectedRateId
        ? savedQuoteGroup.value.parentQuoteNumber
        : rateDisplayName(editingRate.value),
      { format: 'pdf' },
    )
    toastStore.success(toastText('actions.pricingQuoteDownload'))
  } catch (error) {
    toastStore.backendError(error, undefined, toastText('actions.pricingQuoteDownloadFailed'))
  } finally {
    downloadingQuote.value = false
  }
}

async function downloadRateLinesExcel() {
  if (!editingRate.value || downloadingLinesExcel.value) return

  try {
    downloadingLinesExcel.value = true

    // Las líneas son las mismas de Pantalla 9; el archivo es un XLSX real
    // con importes numéricos y una columna de ubicación para cada cargo.
    const rows = includedLines.value.map((line) => {
      const quantity = quoteShownQuantity(line)
      const chargeType = line.costDetailType === 'Freight' || line.section === 'international_freight'
        ? 'Flete'
        : line.section === 'pickup_origin' || line.section === 'origin_charges'
          ? 'Origen'
          : 'Destino'

      return {
        chargeType,
        name: line.name,
        notes: line.notes ?? '',
        basis: quoteShownBasis(line),
        quantity,
        currency: detailCurrencyValue(line),
        billTo: line.billToClient || '',
        unitCost: quoteShownUnitCost(line),
        unitSale: quoteShownUnitSale(line),
        saleSubtotal: quoteShownSubtotal(line),
        tax: quoteShownTax(line),
        saleTotal: quoteShownTotal(line),
      }
    })

    const reference = editingRate.value.quoNumber || editingRate.value.rateCode || 'tarifa'
    const downloaded = downloadExcelWorkbook({
      fileName: `${reference} - lineas completas de tarifa.xlsx`,
      sheets: [{
        name: 'Líneas de tarifa',
        columns: [
          { key: 'chargeType', label: 'Tipo de cargo' },
          { key: 'name', label: 'Rubro' },
          { key: 'notes', label: 'Observaciones' },
          { key: 'basis', label: 'Base' },
          { key: 'quantity', label: 'Cant.' },
          { key: 'currency', label: 'Divisa' },
          { key: 'billTo', label: 'Facturar / cobrar a' },
          { key: 'unitCost', label: 'Costo unit.' },
          { key: 'unitSale', label: 'Venta unit.' },
          { key: 'saleSubtotal', label: 'Venta subtotal' },
          { key: 'tax', label: 'IVA' },
          { key: 'saleTotal', label: 'Venta total' },
        ],
        rows,
      }],
    })

    if (!downloaded) throw new Error('No se pudo generar el archivo Excel.')
    toastStore.success(toastText('actions.pricingLinesDownloaded'))
  } catch (error) {
    toastStore.backendError(error, undefined, toastText('actions.pricingLinesDownloadFailed'))
  } finally {
    downloadingLinesExcel.value = false
  }
}

async function next() {
  if (customerPreferentialError.value && !props.rateId && step.value >= 7) {
    toastStore.warning('Tarifas del CRM sin verificar', customerPreferentialError.value)
    return
  }
  if (step.value === 3 && selectedIncotermCode.value === 'EXW' && !props.viewOnly
    && (!pickupLocations.value.length || form.pickupAddress.trim())) {
    validateRequiredFields()
    return
  }

  if (props.rateId) {
    if (step.value < maxStep.value) step.value += 1
    return
  }

  if (!props.viewOnly && !validateRequiredFields()) return
  if (!canNext.value) return
  if (step.value === 4) await searchApprovedRates()
  if (step.value === 6) {
    // A failed or stale response must never advance P6 -> P7 using costs
    // belonging to a different POE, carrier, agent or customer.
    const costsReady = await loadApplicableCosts()
    if (!costsReady) return
    rebuildRateLines()
    ensureProviderFreightOnScreenSeven()
  }
  if (step.value < 8) step.value += 1
  // Preserve the LCL Vite transform's navigation anchor while staying on provider
  // when the commercial agreement lookup cannot be verified.
  if (customerPreferentialError.value && step.value === 7) step.value = 6
}

function previous() {
  if (step.value > 1) step.value -= 1
}

// Preserve the original next() function for legacy LCL/Panamá wizard transforms.
// When the generic bottom Next advances Screen 5, activate the first manual
// POE–naviera option rather than leaving the previous carrier selected.
watch(step, (newStep, previousStep) => {
  if (previousStep === 5 && newStep === 6 && multiCarrierSelectionMode.value) {
    void continueWithSelectedCarriers()
  }
})

async function searchCabys() {
  const query = form.cabysSearch.trim()
  if (query.length < 3) {
    toastStore.error('Digite al menos 3 caracteres para buscar CABYS.')
    return
  }

  try {
    loadingCabys.value = true
    const payload = await callEndpoint<unknown>({
      method: 'GET',
      path: `/api/pricing/cabys?q=${encodeURIComponent(query)}&top=20`,
      headers: { Accept: 'application/json' },
    })
    cabysResults.value = normalizeCabys(payload)
  } catch (error) {
    toastStore.backendError(error, 'No se pudo consultar CABYS en Hacienda.')
  } finally {
    loadingCabys.value = false
  }
}

function normalizeCabys(payload: unknown): CabysItem[] {
  const root = payload as Record<string, unknown> | null
  const candidates = Array.isArray(payload)
    ? payload
    : Array.isArray(root?.cabys)
      ? root.cabys
      : Array.isArray(root?.data)
        ? root.data
        : Array.isArray(root?.results)
          ? root.results
          : root && (root.codigo || root.code)
            ? [root]
            : []

  return candidates
    .map((entry) => {
      const item = entry as Record<string, unknown>
      return {
        code: String(item.codigo ?? item.code ?? item.cabys ?? ''),
        description: String(item.descripcion ?? item.description ?? item.detalle ?? ''),
      }
    })
    .filter((item) => item.code && item.description)
}

function chooseCabys(item: CabysItem) {
  form.cabysCode = item.code
  form.cargoDescription = item.description
}

function openImportSource(rate: ImportRateSelectDto) {
  modalStore.open({
    title: `Correo / fuente de la tarifa · ${importSourceTitle(rate)}`,
    component: PricingEmailSourceModal,
    size: 'xl',
    props: { batchId: rate.importBatchId },
  })
}

function openRateRevision(revision: RateRevisionDto) {
  modalStore.open({
    title: `Historial de tarifa · Revisión ${revision.revisionNumber}`,
    component: PricingRateRevisionViewer,
    size: 'xl',
    props: { revision },
  })
}

function revisionTotals(revision: RateRevisionDto) {
  return computePricingRevisionTotals(revision)
}

async function loadHaciendaEuroRate(force = false) {
  if (euroRateLoading.value || (!force && euroUsdRate.value !== null)) return
  try {
    euroRateLoading.value = true
    euroRateError.value = ''
    const snapshot = await PricingService.getEurUsdExchangeRate()
    const dollars = Number(snapshot.dollars)
    if (!Number.isFinite(dollars) || dollars <= 0) {
      throw new Error('Hacienda devolvió un tipo de cambio EUR/USD inválido')
    }
    euroUsdRate.value = dollars
    euroRateDate.value = snapshot.rateDate || ''
  } catch {
    // No utilizar un valor fijo ni sobrescribir la última tasa válida por un fallo de red.
    euroRateError.value = 'No se pudo actualizar el cambio EUR/USD de Hacienda.'
  } finally {
    euroRateLoading.value = false
  }
}

async function loadHaciendaExchangeRate(force = false) {
  // USD/CRC y EUR/USD son consultas independientes: una falla no bloquea la otra.
  void loadHaciendaEuroRate(force)
  if (exchangeRateLoading.value) return
  if (!force && exchangeRatePurchase.value && exchangeRateSale.value) return

  try {
    exchangeRateLoading.value = true
    exchangeRateError.value = ''
    const snapshot = await PricingService.getUsdCrcExchangeRate()
    const purchase = Number(snapshot.purchase)
    const sale = Number(snapshot.sale)

    if (!Number.isFinite(purchase) || purchase <= 0 || !Number.isFinite(sale) || sale <= 0) {
      throw new Error('Hacienda devolvió un tipo de cambio inválido')
    }

    exchangeRatePurchase.value = purchase
    exchangeRateSale.value = sale
    exchangeRateDate.value = snapshot.rateDate || ''
    exchangeRateSource.value = snapshot.source || 'Ministerio de Hacienda de Costa Rica'
  } catch {
    // No borrar valores escritos por el usuario si una actualización falla.
    exchangeRateError.value = 'No fue posible consultar Hacienda. Ingrese Compra y Venta manualmente o intente actualizar.'
  } finally {
    exchangeRateLoading.value = false
  }
}

async function uploadSupportDocument(category: string, categoryLabel: string, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  try {
    uploadingSupportKey.value = category
    const uploaded = await StorageService.uploadFile({
      file,
      sourceService: 'DholeWeb',
      entityType: 'PricingRequestSupport',
      entityId: supportEntityId.value,
      metadataJson: JSON.stringify({ category, categoryLabel, clientName: form.clientName || null }),
    })
    supportDocuments.value.push({
      id: uploaded.id,
      category,
      categoryLabel,
      fileName: uploaded.originalFileName,
      sizeInBytes: uploaded.sizeInBytes,
    })
    toastStore.success(`${categoryLabel}: archivo respaldado.`)
  } catch (error) {
    toastStore.backendError(error, `No se pudo subir ${categoryLabel}.`)
  } finally {
    uploadingSupportKey.value = ''
  }
}

async function removeSupportDocument(document: SupportDocument) {
  try {
    await StorageService.deleteFile(document.id)
    supportDocuments.value = supportDocuments.value.filter((item) => item.id !== document.id)
    toastStore.success(toastText('actions.pricingBackupRemoved'))
  } catch (error) {
    toastStore.backendError(error, undefined, toastText('actions.pricingBackupRemoveFailed'))
  }
}

async function uploadFinalBackups(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length) return

  uploadingFinalBackups.value = true
  const progress = toastStore.loading(toastText('actions.documentsUploading'))
  let uploadedCount = 0
  let firstError: ReturnType<typeof normalizeToastError> | undefined

  try {
    for (const file of files) {
      try {
        const uploaded = await StorageService.uploadFile({
          file,
          sourceService: 'DholeWeb',
          entityType: 'PricingRateFinalBackup',
          entityId: editingRate.value?.id ?? finalBackupEntityId.value,
          metadataJson: JSON.stringify({
            category: 'final-backup',
            categoryLabel: 'Respaldo final',
            rateId: editingRate.value?.id ?? null,
            clientName: form.clientName || null,
          }),
        })

        finalBackupDocuments.value.push({
          id: uploaded.id,
          category: 'final-backup',
          categoryLabel: 'Respaldo final',
          fileName: uploaded.originalFileName,
          sizeInBytes: uploaded.sizeInBytes,
        })
        uploadedCount += 1
      } catch (error) {
        firstError ??= normalizeToastError(error, toastText('actions.pricingBackupsFailed'))
      }
    }

    const failed = files.length - uploadedCount
    const summary = toastText('actions.pricingBackupsSummary', { uploaded: uploadedCount, failed })
    toastStore.update(progress, {
      type: !firstError ? 'success' : uploadedCount ? 'warning' : 'error',
      title: toastText(firstError ? 'actions.pricingBackupsFailed' : 'actions.pricingBackupsSaved'),
      message: firstError ? summary + ' ' + firstError.message : summary,
      traceId: firstError?.traceId,
    })
  } finally {
    uploadingFinalBackups.value = false
  }
}

function removeFinalBackup(document: SupportDocument) {
  // Solo se quita la relación de Pricing al guardar. No borramos el objeto de
  // Storage aquí porque una edición cancelada no debe romper una tarifa existente.
  finalBackupDocuments.value = finalBackupDocuments.value.filter((item) => item.id !== document.id)
}

function previewFinalBackup(document: SupportDocument) {
  if (document.fileName === 'Archivo no disponible en Storage') {
    toastStore.warning('Archivo no disponible', 'No se encontró este respaldo en Storage.')
    return
  }
  modalStore.open({
    title: document.fileName,
    component: StorageFileViewer,
    props: {
      id: document.id,
      fileName: document.fileName,
      sizeInBytes: document.sizeInBytes,
    },
    size: 'xl',
  })
}

function attachmentSizeLabel(sizeInBytes: number) {
  if (sizeInBytes <= 0) return 'Tamaño no disponible'
  if (sizeInBytes < 1024 * 1024) return `${(sizeInBytes / 1024).toFixed(1)} KB`
  return `${(sizeInBytes / (1024 * 1024)).toFixed(1)} MB`
}

async function downloadFinalBackup(document: SupportDocument) {
  try {
    await StorageService.downloadFile({
      id: document.id,
      fileName: document.fileName,
      sizeInBytes: document.sizeInBytes,
    })
    toastStore.success(toastText('actions.pricingBackupDownloaded'))
  } catch (error) {
    toastStore.backendError(error, undefined, toastText('actions.pricingBackupDownloadFailed'))
  }
}

async function hydrateFinalBackupDocuments(storageIds: string[] | null | undefined) {
  const ids = [...new Set((storageIds ?? []).filter(Boolean))]
  const loaded = await Promise.all(
    ids.map(async (id) => {
      try {
        const file = await StorageService.getFile(id)
        return {
          id: file.id,
          category: 'final-backup',
          categoryLabel: 'Respaldo final',
          fileName: file.originalFileName,
          sizeInBytes: file.sizeInBytes,
        } as SupportDocument
      } catch {
        return {
          id,
          category: 'final-backup',
          categoryLabel: 'Respaldo final',
          fileName: 'Archivo no disponible en Storage',
          sizeInBytes: 0,
        } as SupportDocument
      }
    }),
  )
  finalBackupDocuments.value = loaded
}

function supportSummaryText() {
  if (!supportDocuments.value.length) return ''
  return `Soportes Pricing ${supportEntityId.value}: ${supportDocuments.value.map((item) => `${item.categoryLabel}=${item.fileName}`).join(' | ')}`
}

async function saveOpenRequest() {
  if (form.clientId && !direction.value) {
    step.value = 3
    void Promise.resolve().then(() => { validateRequiredFields() })
    return
  }
  if (!editingRate.value && (selectedPoeIds.value.length > 1 || carrierRouteCount.value > 1)) {
    toastStore.warning('Guardado agrupado pendiente', 'Pricing todavía no puede crear todas las sub-QUO en una transacción. Los POE continúan seleccionados.')
    return
  }
  if (!validateWizardReferences()) return
  const origin = selectedOrigin.value
  const poe = selectedDestination.value
  const equipment = selectedEquipment.value
  const incoterm = selectedIncoterm.value
  const currency = selectedCurrency.value ?? catalogs.currencies[0]
  if (!origin || !poe || (!equipment && form.modality !== 'Air') || !incoterm || !currency) {
    step.value = 3
    void Promise.resolve().then(() => { validateRequiredFields() })
    return
  }

  try {
    saving.value = true
    const equipmentName = displayValue(equipment)
    const supportText = supportSummaryText()
    const rateId = await PricingService.createRate({
      sourceImportFclRateId: null,
      agentId: null,
      agentName: null,
      agentCode: null,
      carrierId: null,
      carrierName: null,
      carrierCode: null,
      polId: origin.id,
      polName: displayValue(origin),
      polCode: origin.code,
      poeId: poe.id,
      poeName: displayValue(poe),
      poeCode: poe.code,
      podId: selectedPod.value?.id ?? null,
      podName: selectedPod.value ? displayValue(selectedPod.value) : null,
      podCode: selectedPod.value?.code ?? null,
      containerTypeId: equipment?.id ?? '00000000-0000-0000-0000-000000000000',
      containerTypeName: equipmentName,
      containerTypeCode: equipment?.code ?? '',
      incotermId: incoterm.id,
      incotermName: displayValue(incoterm),
      incotermCode: incoterm.code,
      warehouseId: selectedIncotermCode.value === 'FCA' ? form.warehouseId || null : null,
      pickupAddress: selectedIncotermCode.value === 'EXW'
        ? primaryExwPickup.value?.address ?? null
        : selectedIncotermCode.value === 'FCA' ? form.pickupAddress.trim() || null : null,
      pickupLatitude: selectedIncotermCode.value === 'EXW'
        ? primaryExwPickup.value?.latitude ?? null
        : selectedIncotermCode.value === 'FCA' ? form.pickupLatitude : null,
      pickupLongitude: selectedIncotermCode.value === 'EXW'
        ? primaryExwPickup.value?.longitude ?? null
        : selectedIncotermCode.value === 'FCA' ? form.pickupLongitude : null,
      operationalConditions: quotationOperationalConditions(),
      pickupLocations: selectedIncotermCode.value === 'EXW' ? pickupLocationsPayload() : [],
      inlandPickupLocation: inlandPickupServiceSelected.value && form.inlandPickupLocation.address.trim()
        ? { ...form.inlandPickupLocation, address: form.inlandPickupLocation.address.trim() } : null,
      inlandDeliveryLocation: inlandDeliveryServiceSelected.value && form.inlandDeliveryLocation.address.trim()
        ? { ...form.inlandDeliveryLocation, address: form.inlandDeliveryLocation.address.trim() } : null,
      inlandPickupLocations: inlandPickupServiceSelected.value
        ? form.inlandPickupLocations.map(point => ({ ...point, address: point.address.trim() })) : [],
      inlandDeliveryLocations: inlandDeliveryServiceSelected.value
        ? form.inlandDeliveryLocations.map(point => ({ ...point, address: point.address.trim() })) : [],
      exchangeRatePurchase: exchangeRatePurchase.value,
      exchangeRateSale: exchangeRateSale.value,
      exchangeRateApplied: exchangeRateSale.value,
      currencyId: currency.id,
      currencyName: displayValue(currency),
      currencyCode: currency.code,
      clientAccountId: form.crmClientKind === 'account' ? form.clientId || null : null,
      clientLeadId: form.crmClientKind === 'lead' ? form.clientId || null : null,
      clientName: form.clientName.trim() || null,
      executiveName: form.executiveName.trim() || null,
      executiveUserId: form.executiveId || null,
      idtraNumber: wizardNormalizedIdtra.value || null,
      otherReferences: form.otherReferences.trim(),
      freeDays: 0,
      validFrom: form.loadDate,
      validTo: addDaysIso(form.loadDate, 30),
      containerQuantity: form.modality === 'Air' ? (equipment ? Math.max(1, number(form.equipmentQuantity)) : 0) : consolidatedCargoMode.value ? 0 : form.equipmentQuantity,
      rateType: form.rateType,
      operationType: operationType.value,
      services: effectiveServices.value.map((service) => ({ id: service.id, name: displayValue(service) || service.label, code: String(service.code ?? displayValue(service)).trim() })),
      shipmentMode: shipmentModeForApi.value,
      containers: consolidatedCargoMode.value || !equipment ? [] : [{ containerTypeId: equipment.id, containerTypeName: equipmentName, containerTypeCode: equipment.code, quantity: form.equipmentQuantity }],
      storageDays: Math.trunc(number(form.storageDays)) > 0 ? Math.trunc(number(form.storageDays)) : null,
      cargoValue: Math.max(0, number(form.cargoValue)),
      totalPackages: number(form.cargoPackages) > 0
        ? Math.trunc(number(form.cargoPackages))
        : consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,
      totalPallets: consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,
      totalWeightKg: Math.max(0, number(form.cargoWeightKg)),
      totalVolumeCbm: consolidatedCargoMode.value ? lclDimensionalCbm.value : 0,
      cargoMeasurements: cargoMeasurementsPayload(),
      kgPerCbm: consolidatedCargoMode.value ? consolidatedKgPerCbm.value : undefined,
      cargoLines: form.cargoDescription || form.cargoObservations || form.cabysCode || supportText || consolidatedCargoMode.value ? [{
        description: [
          form.cabysCode ? `CABYS ${form.cabysCode}` : '',
          form.cargoDescription || (consolidatedCargoMode.value ? `Carga ${form.shipmentMode.toUpperCase()}` : ''),
          form.cargoObservations ? `Observaciones: ${form.cargoObservations}` : '',
          supportText,
        ].filter(Boolean).join(' · '),
        packages: number(form.cargoPackages) > 0 ? Math.trunc(number(form.cargoPackages))
          : consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,
        pallets: consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,
        weightKg: Math.max(0, number(form.cargoWeightKg)),
        lengthCm: consolidatedCargoMode.value ? Math.max(0, number(form.cargoLengthCm)) : 0,
        widthCm: consolidatedCargoMode.value ? Math.max(0, number(form.cargoWidthCm)) : 0,
        heightCm: consolidatedCargoMode.value ? Math.max(0, number(form.cargoHeightCm)) : 0,
      }] : [],
      details: [{
        costId: null,
        name: 'Solicitud pendiente de Pricing',
        costDetailType: 'Freight',
        costType: 'Variable',
        chargeBasis: defaultChargeBasis('Freight'),
        currencyId: currency.id,
        currencyName: displayValue(currency),
        currencyCode: currency.code,
        costAmount: 0,
        saleAmount: 0,
        quantity: shipmentModeForApi.value === 'Fcl' || shipmentModeForApi.value === 'Ftl' ? form.equipmentQuantity : 1,
        notes: supportText || 'Solicitud abierta pendiente de completar costos y proveedor.',
      }],
    })
    if (props.rateRequestId) {
      // An unfinished draft may be associated with its request, but must NOT
      // be marked completed or emailed until Pricing saves the final quote.
      await RateRequestLeaseService.attachRate(props.rateRequestId, rateId)
    }
    // CreateRate puede devolver la solicitud ya Open cuando el usuario tiene
    // permiso de aprobación. No enviamos Open -> Open porque esa transición era la
    // causa del RateInvalidStatus al crear.
    let created = await PricingService.getRate(rateId)
    if (created.status !== 'Open') {
      await PricingService.setRateStatus(rateId, { status: 'Open' })
      created = await PricingService.getRate(rateId)
    }
    toastStore.success('Solicitud abierta guardada', `Seguimiento ${created.rateCode}. Pricing puede continuarla sin perder la solicitud.`)
    await router.push({ name: 'pricing-rates', query: { rateId } })
  } catch (error) {
    toastStore.backendError(error, 'No se pudo guardar la solicitud abierta.')
  } finally {
    saving.value = false
  }
}

async function retrySavedModificationDelivery() {
  const requestId = props.modificationRequestId
  const revision = savedModificationRevision.value
  if (!requestId || !editingRate.value || !revision || saving.value) return

  saving.value = true
  const rateId = editingRate.value.id
  try {
    const response = await callEndpoint<unknown>({
      method: 'GET',
      path: `/api/pricing/rate-requests/${encodeURIComponent(requestId)}`,
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    })
    const request = unwrapApiResponse<{ status: string; rateId?: string | null }>(response as never)
    if (request.status === 'Completed' && request.rateId?.toLowerCase() === rateId.toLowerCase()) {
      pendingModificationDelivery.value = false
      savedModificationRevision.value = null
      toastStore.success('Modificación completada', 'La solicitud ya no aparece en las pendientes; el envío continúa por separado.')
      window.dispatchEvent(new CustomEvent('dhole:pricing:rate-request-completed', { detail: { requestId, rateId } }))
      await router.replace({ name: 'pricing-rate-wizard', params: { rateId }, query: { mode: 'view' } })
      return
    }
    if (request.rateId?.toLowerCase() !== rateId.toLowerCase()
      || request.status !== 'Open') {
      throw new Error('La solicitud ya no está abierta o no pertenece a esta QUO.')
    }

    {
      // Do not attempt to complete a different revision edited by someone else.
      const persistedRate = await PricingService.getRate(rateId)
      if (persistedRate.revisionNumber !== revision) {
        throw new Error('La tarifa tiene una revisión posterior. Revise la solicitud antes de reenviar.')
      }
      await RateRequestLeaseService.claim(requestId, { recoverOwnLease: true })
      await RateRequestLeaseService.prepareModification(requestId, rateId, revision)
      const completion = await RateRequestLeaseService.completeRate(
        requestId, rateId, { confirmSellerModification: true },
      )
      if (completion?.status === 'CompletedDeliveryRetryPending') {
        toastStore.warning(
          'Revisión guardada; entrega pendiente',
          'La solicitud se completó. Pricing reintentará la entrega automáticamente.',
        )
      }
    }

    pendingModificationDelivery.value = false
    savedModificationRevision.value = null
    toastStore.success('Solicitud de modificación completada', 'La solicitud ya no aparecerá en las pendientes.')
    await router.replace({ name: 'pricing-rate-wizard', params: { rateId }, query: { mode: 'view' } })
  } catch (error) {
    toastStore.backendError(error, 'No se pudo cerrar la solicitud. La revisión ya está guardada; reintente el envío sin volver a modificarla.')
  } finally {
    saving.value = false
  }
}

async function saveRate() {
  if (props.operationsReviewId && !props.operationsEvidenceReady) {
    toastStore.warning('Comparación comercial pendiente', 'Puede editar el borrador. Para guardar la revisión vinculada al trámite, se necesita la comparación verificada de Operations.')
    return
  }
  const draftBeforeSave = isSavedDraft.value
  const saveAsDraft = saveDraftRequested
  const operationsReviewVersion = props.operationsReviewVersion
  costValidationIssues.value = []
  if (props.operationsReviewId && !props.operationsLeaseValid) {
    toastStore.warning('Reserva requerida', 'Recupere la reserva de Operations antes de guardar.')
    return
  }
  const missingFreight = operationsPendingFclFreight?.() ?? []
  if (missingFreight.length) {
    step.value = 6
    reportSaveRequirement(6, missingFreight.join(' · '))
    return
  }
  const allOperationsChangesMatch = operationsKnownChangesMatch()
  if (saveIdtraBusy.value) return
  const chosenIdtra = saveIdtraChosen.value
  if (saveIdtraSelection.value && (!canSelectSaveIdtra.value || !chosenIdtra)) {
    toastStore.warning('Selección de IDTRA inválida', 'Busque y seleccione nuevamente el expediente.')
    return
  }
  if (!props.rateId && customerPreferentialError.value) {
    step.value = 7
    toastStore.warning('Tarifas preferenciales no disponibles', customerPreferentialError.value)
    return
  }
  if (form.clientId && !direction.value) {
    if (props.operationsReviewId) {
      toastStore.warning('Ruta operativa incompleta', 'Operations debe verificar los países del cliente y de la ruta POL/POE/POD en el trámite y actualizar la misma solicitud. No se guardó la QUO.')
      return
    }
    if (props.rateRequestId) {
      step.value = 3
      toastStore.warning('País necesario para guardar',
        'La solicitud no tiene suficiente información de país para determinar la operación. Seleccione el país real del cliente en Pantalla 3 o revise los países de origen/destino.')
      void Promise.resolve().then(() => { validateRequiredFields() })
      return
    }
    step.value = 3
    void Promise.resolve().then(() => { validateRequiredFields() })
    return
  }
  if (pendingModificationDelivery.value) {
    // Guardar nunca envía una revisión persistida; el envío es una acción separada.
    toastStore.warning('Revisión ya guardada', 'Use Enviar revisión al vendedor sin volver a guardar la QUO.')
    return
  }
  if (!props.viewOnly && selectedIncotermCode.value === 'FCA' && shipmentModeForApi.value === 'Lcl') {
    // Drop only the erroneous automatic matrix pickup, not independent manual charges.
    rateLines.value = rateLines.value.filter(line => line.detailId || !String(line.notes ?? '').includes('LCL ORIGEN SIN TARIFA · RECOLECTA OBLIGATORIA'))
  }
  if (incompatiblePersistedCharges.value.length) {
    step.value = 7
    toastStore.warning('Revise la base de cobro', incompatiblePersistedCharges.value.map(line => line.name).join(' · '))
    return
  }
  if (!validateRequiredFields() || !validateWizardReferences()) return
  // Los POL sin matriz propia utilizan la tarifa Guangzhou más alta,
  // pero la recolecta Wuhan → Shanghai siempre debe ser real y editable en Pantalla 7.
  // Mantener el marcador en notes también protege revisiones de tarifas ya guardadas.
  const missingLclOriginPickup = rateLines.value.find((line) =>
    String(line.notes ?? '').includes('LCL ORIGEN SIN TARIFA · RECOLECTA OBLIGATORIA')
    && (!line.included || number(line.costAmount) <= 0 || number(line.saleAmount) <= 0),
  )
  if (shipmentModeForApi.value === 'Lcl' && selectedIncotermCode.value !== 'FCA' && missingLclOriginPickup) {
    step.value = 7
    toastStore.warning(
      'Recolecta de origen pendiente',
      'Complete el costo y la venta de la recolecta del POL comercial al consolidado físico en Pantalla 7.',
    )
    return
  }
  // Seller changes to screens 1-4 must not erase the pre-existing LCL
  // international freight when a catalog/source refresh drops the row.
  const persistedFreight = editingRate.value?.shipmentMode === 'Lcl'
    ? editingRate.value.rateDetails.find(detail => detail.costDetailType === 'Freight')
    : null
  if (persistedFreight && shipmentModeForApi.value === 'Lcl'
    && !includedLines.value.some(line => line.costDetailType === 'Freight')) {
    rateLines.value = [{
      key: `existing:${persistedFreight.id}`, detailId: persistedFreight.id,
      section: sectionForDetail(persistedFreight.costDetailType, persistedFreight.name),
      name: persistedFreight.name, costDetailType: 'Freight',
      costType: persistedFreight.costType, chargeBasis: persistedFreight.chargeBasis,
      costId: persistedFreight.costId ?? null, notes: persistedFreight.notes ?? null,
      billToClient: persistedFreight.billToClient ?? null,
      currencyId: persistedFreight.currencyId, currencyName: persistedFreight.currencyName,
      currencyCode: persistedFreight.currencyCode,
      amountCurrencyCode: persistedFreight.currencyCode,
      costAmount: Number(persistedFreight.costAmount || 0),
      saleAmount: Number(persistedFreight.saleAmount || 0),
      included: true, optional: false, manual: !persistedFreight.costId,
      applyDestinationTax: Boolean(persistedFreight.applyDestinationTax),
      destinationTaxRate: Number(persistedFreight.destinationTaxRate || 0),
    }, ...rateLines.value.filter(line => line.detailId !== persistedFreight.id)]
  }
  // Never persist the old air weight basis as maritime LCL freight. A new
  // maritime tariff source must be selected unless this is a known own-LCL
  // consolidation, which is normalized to billable CBM above.
  const staleAirFreight = form.modality === 'Maritime' && shipmentModeForApi.value === 'Lcl'
    && includedLines.value.some((line) => line.costDetailType === 'Freight'
      && ['PerKg', 'PerLb', 'Per100Kg', 'PerTon'].includes(effectiveChargeBasisForLine(line)))
  if (staleAirFreight) {
    step.value = 5
    toastStore.warning('Seleccione un flete LCL marítimo',
      'El flete conserva una base aérea por peso. Seleccione la fuente marítima para calcularlo por CBM cobrable antes de guardar.')
    return
  }
  if (editingRate.value && number(form.cargoValue) > 0) {
    syncDeclaredCargoInsuranceOnEdit()
  }
  // A historical LCL coloader may have been opened by an older build that
  // incorrectly removed every line. Never overwrite a persisted quote with
  // zero details; the user must select the correct coloader again.
  if (shipmentModeForApi.value === 'Lcl' && includedLines.value.length === 0) {
    step.value = 5
    toastStore.warning(
      'Faltan las líneas del coloader',
      'La tarifa no se guardó. Seleccione nuevamente Pier17 (u otro coloader) en Pantalla 5 para recuperar sus rubros.',
    )
    return
  }
  if (
    !exchangeRatePurchase.value ||
    exchangeRatePurchase.value <= 0 ||
    !exchangeRateSale.value ||
    exchangeRateSale.value <= 0
  ) {
    step.value = 7
    exchangeRateError.value = 'Ingrese los tipos de cambio de Compra y Venta antes de crear la tarifa.'
    void Promise.resolve().then(() => { validateRequiredFields() })
    return
  }

  const origin = selectedOrigin.value
  const poe = selectedDestination.value
  const pod = resolvePodForDestination()
  const equipment = selectedEquipment.value
  const incoterm = selectedIncoterm.value
  const agent = selectedAgent.value
  const carrier = selectedCarrier.value
  const currency = selectedCurrency.value
  const missing: string[] = []
  if (!origin) missing.push('origen')
  if (!poe) missing.push('destino/POE')
  if (!equipment && form.modality !== 'Air') missing.push(form.modality === 'Land' ? 'furgón / equipo terrestre' : 'equipo')
  if (!incoterm) missing.push('Incoterm')
  if (!agent) missing.push('agente')
  if (!carrier) missing.push('proveedor')
  if (!currency) missing.push('moneda')

  if (missing.length) {
    step.value = !origin || !poe || (!equipment && form.modality !== 'Air') || !incoterm ? 3 : 6
    toastStore.warning('No se puede guardar todavía',
      'Revise los datos de la tarifa: ' + missing.join(', ') + '.')
    void Promise.resolve().then(() => { validateRequiredFields() })
    return
  }

  // Repricing persisted details is not part of saving an edit. The P7 user selection
  // is the sole source of values unless a new commercial context is explicitly chosen.

  const customsService = selectedCrcCustomsService.value
  if (customsService && crcImportContext.value) {
    removeEmptyCrcCustomsFallback(rateLines.value, customsService.id)
    const hasPricedCustoms = includedLines.value.some((line) =>
      isCrcCustomsLine(line, customsService.id) && number(line.saleAmount) > 0)
    if (!hasPricedCustoms) {
      step.value = 7
      toastStore.error(
        'Servicio de aduanas sin precio',
        'Agencia de Aduanas CRC está seleccionada, pero falta un rubro de aduanas en destino con venta mayor a cero. Complete el precio antes de guardar.',
      )
      return
    }
  }

  // Todas las líneas que se muestran como incluidas deben viajar en el POST.
  // Las líneas generadas por matrices/reglas antiguas pueden no traer CurrencyId;
  // en ese caso heredan la moneda válida del encabezado. Costo/venta en cero son válidos.
  // One FCL freight per equipment/basis. The generic screen-6 freight cannot
  // coexist with the equipment-specific freight from the selected bundle.
  // Deduplication must not drop persisted RateDetail IDs in an edit.
  if (!editingRate.value) rateLines.value = removeDuplicateFclFreight(rateLines.value, shipmentModeForApi.value)
  const normalizedIncludedLines = orderedCompleteRateLines.value.map((line) => {
    if (line.currencyId) return line

    return {
      ...line,
      currencyId: currency!.id,
      currencyName: line.currencyName.trim() || displayValue(currency),
      currencyCode: line.currencyCode.trim() || currency!.code,
    }
  })

  const invalidLines = normalizedIncludedLines.filter(
    (line) => !line.name.trim() || !line.currencyId,
  )
  if (invalidLines.length) {
    step.value = 7
    toastStore.error(
      'Revise las líneas de la tarifa',
      `No se puede crear porque faltan datos estructurales en: ${invalidLines
        .map((line) => line.name.trim() || 'Rubro sin nombre')
        .join(', ')}. Los montos en cero sí son válidos.`,
    )
    return
  }

  const details: CreateRateDetailRequest[] = normalizedIncludedLines.map((line) => ({
    costId: line.costId ?? null,
    name: form.modality === 'Air' && line.costDetailType === 'Freight' ? 'Flete Internacional' : line.name,
    costDetailType: line.costDetailType,
    costType: line.costType,
    chargeBasis: effectiveChargeBasisForLine(line),
    currencyId: line.currencyId,
    currencyName: line.currencyName,
    currencyCode: line.currencyCode,
    costAmount: number(line.costAmount),
    saleAmount: number(line.saleAmount),
    billToClient: normalizeBillToClient(line.billToClient),
    quantity: quantityForRateLine(line),
    applyDestinationTax: Boolean(line.applyDestinationTax) && canApplyDestinationTax(line),
    destinationTaxRate:
      Boolean(line.applyDestinationTax) && canApplyDestinationTax(line)
        ? lineDestinationTaxRate(line)
        : 0,
    notes: line.costDetailType === 'Insurance' && form.cargoValue > 0 && (isGeneratedCargoInsurance(line.notes) || line.key === 'cargo-insurance:auto' || line.key === 'quote-edit:insurance')
      ? [
          replaceCargoInsuranceNote(stripGeneratedPodVatNotes(line.notes), form.cargoValue),
          line.applyDestinationTax ? `IVA ${lineDestinationTaxRate(line)}%: ${lineTaxAmount(line).toFixed(2)}; venta total: ${lineSaleWithTax(line).toFixed(2)}` : null,
        ].filter(Boolean).join(' · ')
      : line.applyDestinationTax
        ? [stripGeneratedPodVatNotes(line.notes), `IVA ${lineDestinationTaxRate(line)}%: ${lineTaxAmount(line).toFixed(2)}; venta total: ${lineSaleWithTax(line).toFixed(2)}`].filter(Boolean).join(' · ')
      : line.manual
        ? stripGeneratedPodVatNotes(line.notes) || 'Cargo manual agregado desde el wizard de Pricing.'
        : stripGeneratedPodVatNotes(line.notes) || null,
  }))

  const includedNameKeys = new Set(
    includedLines.value.map((line) => normalizeCatalogValue(line.name)),
  )

  // Un LCL propio de China no usa los planes comerciales de Miami.
  // Las revisiones antiguas pudieron guardar esa metadata en notes; limpiarla
  // al guardar corrige también las cotizaciones existentes sin modificar montos.
  if (shipmentModeForApi.value === 'Lcl' && !isMiamiLcl.value) {
    for (const detail of details) {
      const notes = String(detail.notes ?? '')
      if (!/LCL\s*PROPIO/i.test(notes)) continue
      const corrected = notes.replace(/\s*·\s*Plan Miami:[\s\S]*?(?=\s*·\s*Base:|$)/i, '').trim()
      detail.notes = corrected || null
    }
  }

  const serviceCodes = new Set<string>()
  selectedServices.value.forEach((service) => {
    const code = service.code?.trim().toUpperCase()
    if (!code) return
    const canonical = canonicalServiceLine(code, displayValue(service))
    if (
      Boolean(metadata(service)?.optional) &&
      !includedNameKeys.has(normalizeCatalogValue(canonical.name))
    ) return
    serviceCodes.add(code)
    if (isCrcCustomsService(service)) serviceCodes.add('CUSTOMS_CR')
  })
  // Preserve the International Transport service explicitly selected by the user.
  // Incoterms define the responsible party, not an automatic removal of Freight.
  if (includedLines.value.some((line) => line.costDetailType === 'Insurance'))
    serviceCodes.add('CARGO_INSURANCE')
  else
    serviceCodes.delete('CARGO_INSURANCE')
  if (!ltlCargoMode.value && form.dangerousCargo) serviceCodes.add('DANGEROUS_CARGO')
  if (!ltlCargoMode.value && form.overweight) serviceCodes.add('OVERWEIGHT')

  const commercialTerms = await resolveCommercialTerms({
    transportModality: form.modality as Modality,
    shipmentMode: shipmentModeForApi.value,
    direction: direction.value,
    incotermId: incoterm!.id,
    incotermCode: incoterm!.code,
    serviceCodes: [...serviceCodes],
    routeText: [displayValue(origin), displayValue(poe), displayValue(pod)]
      .filter(Boolean)
      .join(' '),
  })

  const uniqueTermLines = (values: Array<string | null | undefined>) => {
    const seen = new Set<string>()
    const result: string[] = []

    values.forEach((value) => {
      String(value ?? '')
        .split(/\r?\n/)
        .forEach((rawLine) => {
          const text = rawLine.trim()
          if (!text) return
          const key = commercialTermKey(text) || normalizeCatalogValue(text)
          if (!key || seen.has(key)) return
          seen.add(key)
          result.push(text)
        })
    })

    return result
  }

  const includeTerms = uniqueTermLines([
    ...commercialTerms.includes.map((item) => item.text),
    ...includedLines.value.map((line) => line.name),
  ])
  const includeKeys = new Set(includeTerms.map(commercialTermKey))
  const excludedOptionalTermKeys = new Set(
    rateLines.value
      .filter((line) => line.optional && !line.included)
      .map((line) => commercialTermKey(line.name))
      .filter(Boolean),
  )
  const subjectTerms = uniqueTermLines([
    ...commercialTerms.subjectTo.map((item) => item.text),
    !ltlCargoMode.value && form.dangerousCargo ? 'Carga peligrosa' : null,
    form.nonStackable ? 'Carga no estibable' : null,
    !ltlCargoMode.value && form.overweight ? 'Sobrepeso' : null,
  ]).filter((text) => !includeKeys.has(commercialTermKey(text)))
  const subjectKeys = new Set(subjectTerms.map(commercialTermKey))
  const excludeTerms = uniqueTermLines(
    commercialTerms.excludes.map((item) => item.text),
  ).filter((text) => {
    const key = commercialTermKey(text)
    return !includeKeys.has(key) && !subjectKeys.has(key)
  })

  try {
    saving.value = true
    const equipmentName = displayValue(equipment)
    const createPayload: CreateRateRequest = {
      sourceImportFclRateId: form.selectedImportRateId || null,
      agentId: agent!.id,
      agentName: displayValue(agent),
      agentCode: agent!.code,
      carrierId: carrier!.id,
      carrierName: displayValue(carrier),
      carrierCode: carrier!.code,
      polId: origin!.id,
      polName: displayValue(origin),
      polCode: origin!.code,
      poeId: poe!.id,
      poeName: displayValue(poe),
      poeCode: poe!.code,
      podId: pod?.id ?? null,
      podName: pod ? displayValue(pod) : null,
      podCode: pod?.code ?? null,
      containerTypeId: equipment?.id ?? '00000000-0000-0000-0000-000000000000',
      containerTypeName: equipmentName,
      containerTypeCode: equipment?.code ?? '',
      incotermId: incoterm!.id,
      incotermName: displayValue(incoterm),
      incotermCode: incoterm!.code,
      warehouseId: selectedIncotermCode.value === 'FCA' ? form.warehouseId || null : null,
      pickupAddress: selectedIncotermCode.value === 'EXW'
        ? primaryExwPickup.value?.address ?? null
        : selectedIncotermCode.value === 'FCA' ? form.pickupAddress.trim() || null : null,
      pickupLatitude: selectedIncotermCode.value === 'EXW'
        ? primaryExwPickup.value?.latitude ?? null
        : selectedIncotermCode.value === 'FCA' ? form.pickupLatitude : null,
      pickupLongitude: selectedIncotermCode.value === 'EXW'
        ? primaryExwPickup.value?.longitude ?? null
        : selectedIncotermCode.value === 'FCA' ? form.pickupLongitude : null,
      operationalConditions: quotationOperationalConditions(),
      pickupLocations: selectedIncotermCode.value === 'EXW' ? pickupLocationsPayload() : [],
      inlandPickupLocation: inlandPickupServiceSelected.value && form.inlandPickupLocation.address.trim()
        ? { ...form.inlandPickupLocation, address: form.inlandPickupLocation.address.trim() } : null,
      inlandDeliveryLocation: inlandDeliveryServiceSelected.value && form.inlandDeliveryLocation.address.trim()
        ? { ...form.inlandDeliveryLocation, address: form.inlandDeliveryLocation.address.trim() } : null,
      inlandPickupLocations: inlandPickupServiceSelected.value
        ? form.inlandPickupLocations.map(point => ({ ...point, address: point.address.trim() })) : [],
      inlandDeliveryLocations: inlandDeliveryServiceSelected.value
        ? form.inlandDeliveryLocations.map(point => ({ ...point, address: point.address.trim() })) : [],
      exchangeRatePurchase: exchangeRatePurchase.value,
      exchangeRateSale: exchangeRateSale.value,
      exchangeRateApplied: exchangeRateSale.value,
      currencyId: currency!.id,
      currencyName: displayValue(currency),
      currencyCode: currency!.code,
      clientAccountId: form.crmClientKind === 'account' ? form.clientId || null : null,
      clientLeadId: form.crmClientKind === 'lead' ? form.clientId || null : null,
      clientName: form.clientName.trim() || null,
      executiveName: form.executiveName.trim() || null,
      executiveUserId: form.executiveId || null,
      idtraNumber: wizardNormalizedIdtra.value || null,
      otherReferences: form.otherReferences.trim(),
      freeDays: (form.modality === 'Land' || shipmentModeForApi.value === 'Lcl') ? 0 : number(form.freeDays),
      validFrom: form.loadDate,
      validTo: form.validTo || selectedImportRate.value?.validTo?.slice(0, 10) || addDaysIso(form.loadDate, 30),
      containerQuantity: consolidatedCargoMode.value ? 0 : form.equipmentQuantity,
      rateType: form.rateType,
      operationType: operationType.value,
      services: effectiveServices.value.map((service) => ({ id: service.id, name: displayValue(service) || service.label, code: String(service.code ?? displayValue(service)).trim() })),
      shipmentMode: shipmentModeForApi.value,
      containers: consolidatedCargoMode.value
        ? []
        : [
            {
              containerTypeId: equipment!.id,
              containerTypeName: equipmentName,
              containerTypeCode: equipment!.code,
              quantity: form.equipmentQuantity,
            },
          ],
      transitDays: Math.max(0, Math.trunc(number(form.transitDays))),
      transitTime: number(form.transitDays) > 0 ? `${Math.trunc(number(form.transitDays))} días` : null,
      carrierRoute: form.carrierRoute.trim(),
      carrierComments: form.carrierComments.trim(),
      useAllInPresentation: multimodalAllInPresentation.value,
      manualAllInPresentation: form.manualAllInPresentation,
      finalBackupStorageIds: finalBackupDocuments.value.map((document) => document.id),
      includes: includeTerms.join('\n') || null,
      subjectTo: subjectTerms.join('\n') || null,
      excludes: excludeTerms.join('\n') || null,
      storageDays: Math.trunc(number(form.storageDays)) > 0 ? Math.trunc(number(form.storageDays)) : null,
      cargoValue: Math.max(0, number(form.cargoValue)),
      totalPackages: number(form.cargoPackages) > 0
        ? Math.trunc(number(form.cargoPackages))
        : consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,
      totalPallets: consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,
      totalWeightKg: Math.max(0, number(form.cargoWeightKg)),
      totalVolumeCbm: consolidatedCargoMode.value ? lclDimensionalCbm.value : 0,
      ...(operationsFullVolumeCbm() != null ? { totalVolumeCbm: operationsFullVolumeCbm()! } : {}),
      cargoMeasurements: cargoMeasurementsPayload(),
      kgPerCbm: consolidatedCargoMode.value ? consolidatedKgPerCbm.value : undefined,
      cargoLines: form.cargoDescription || form.cargoObservations || form.cabysCode || supportSummaryText() || consolidatedCargoMode.value
        ? [{
            description: [
              form.cabysCode ? `CABYS ${form.cabysCode}` : '',
              form.cargoDescription || (consolidatedCargoMode.value ? `Carga ${form.shipmentMode.toUpperCase()}` : ''),
              form.cargoObservations ? `Observaciones: ${form.cargoObservations}` : '',
              supportSummaryText(),
            ].filter(Boolean).join(' · '),
            packages: number(form.cargoPackages) > 0 ? Math.trunc(number(form.cargoPackages))
          : consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,
            pallets: consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,
            weightKg: Math.max(0, number(form.cargoWeightKg)),
            lengthCm: consolidatedCargoMode.value ? Math.max(0, number(form.cargoLengthCm)) : 0,
            widthCm: consolidatedCargoMode.value ? Math.max(0, number(form.cargoWidthCm)) : 0,
            heightCm: consolidatedCargoMode.value ? Math.max(0, number(form.cargoHeightCm)) : 0,
          }]
        : [],
      details,
    }

    let rateId: string
    if (editingRate.value) {
      const originalDetailIds = new Set(editingRate.value.rateDetails.map((detail) => detail.id))
      const currentDetailIds = new Set(includedLines.value.map((line) => line.detailId).filter((id): id is string => Boolean(id)))
      const missingPersistedDetailIds = [...originalDetailIds].filter((id) => !currentDetailIds.has(id))
      const missingPersistedDetails = editingRate.value.rateDetails.filter((detail) =>
        missingPersistedDetailIds.includes(detail.id))
      if (missingPersistedDetailIds.length > 0) {
        step.value = 7
        toastStore.warning('Revise cargos excluidos',
          'Estos cargos guardados no están incluidos: ' + missingPersistedDetails
            .map((detail) => detail.name).join(' · ') +
          '. Active sus líneas en Pantalla 7; no se eliminarán sin una acción explícita.')
        return
      }
      // Future explicit RemoveDetail commands will send IDs and reasons separately.
      const removedExtraDetailIds: string[] = []
      const extraDetails = createPayload.details.map((detail, index) => ({
        ...detail,
        id: orderedCompleteRateLines.value[index]?.detailId ?? null,
      }))
      const { sourceImportFclRateId: _sourceImportFclRateId, details: _details, ...baseUpdate } = createPayload
      const termKey = (name: string) => commercialTermKey(name) || normalizeCatalogValue(name)
      const quotedKeys = new Set(extraDetails.map(detail => termKey(detail.name)))
      const newlyQuoted = new Set(extraDetails.filter(detail => !detail.id).map(detail => termKey(detail.name)))
      const removedNames = editingRate.value.rateDetails
        .filter(detail => removedExtraDetailIds.includes(detail.id) && !quotedKeys.has(termKey(detail.name)))
        .map(detail => detail.name)
      const removedKeys = new Set(removedNames.map(termKey))
      const keepHistoricalExclusions = editingRate.value.incotermId === incoterm!.id &&
        editingRate.value.shipmentMode === shipmentModeForApi.value &&
        editingRate.value.polId === origin!.id && editingRate.value.poeId === poe!.id &&
        (editingRate.value.podId ?? null) === (pod?.id ?? null) &&
        (editingRate.value.services?.length ?? 0) === effectiveServices.value.length &&
        effectiveServices.value.every(service => editingRate.value?.services?.some(saved => saved.id === service.id))
      const historicalExclusions = uniqueTermLines(keepHistoricalExclusions ? [editingRate.value.excludes] : [])
        .filter(text => !newlyQuoted.has(termKey(text)))
      const historicalExcludeKeys = new Set(historicalExclusions.map(termKey))
      const retainTerm = (text: string) => !removedKeys.has(termKey(text)) && !historicalExcludeKeys.has(termKey(text))
      const updatePayload = {
        ...baseUpdate,
        includes: uniqueTermLines([baseUpdate.includes]).filter(retainTerm).join('\n') || null,
        subjectTo: uniqueTermLines([baseUpdate.subjectTo]).filter(retainTerm).join('\n') || null,
        excludes: uniqueTermLines([baseUpdate.excludes, ...historicalExclusions, ...removedNames])
          .filter(text => !newlyQuoted.has(termKey(text))).join('\n') || null,
        agentId: agent!.id,
        agentName: displayValue(agent),
        agentCode: agent!.code,
        carrierId: carrier!.id,
        carrierName: displayValue(carrier),
        carrierCode: carrier!.code,
        rateType: editingRate.value.rateType,
        quoNumber: editingRate.value.quoNumber ?? null,
        // Includes / SubjectTo / Excludes already come from baseUpdate, recalculated by
        // this same wizard from the edited Incoterm, services and tariff lines.
        extraDetails,
        removedExtraDetailIds,
        replaceExtraDetails: true,
        expectedRevisionNumber: editingRate.value.revisionNumber,
        ...(draftBeforeSave ? { saveAsDraft } : {}),
        modificationRequestId: props.modificationRequestId ?? null,
        expectedOperationsReviewVersion: operationsReviewVersion,
        operationsLease: props.operationsReviewId && props.operationsLeaseToken ? { reviewId: props.operationsReviewId, token: props.operationsLeaseToken } : undefined,
      } as UpdateRateRequest
      saveRequestSentToBackend.value = true
      await PricingService.updateRate(editingRate.value.id, updatePayload)
      // A successful HTTP status is not enough: edited prices must be readable
      // from the persisted quotation, otherwise don't show a false success toast.
      const persistedRate = await PricingService.getRate(editingRate.value.id)
      const requestedContainers = createPayload.containers ?? []
      if (props.operationsReviewId && shipmentModeForApi.value === 'Fcl' && requestedContainers.length > 1) {
        const savedContainers = persistedRate.containers ?? []
        const freight = updatePayload.extraDetails.filter(detail =>
          detail.costDetailType === 'Freight' && detail.chargeBasis === 'PerContainer')
        const missing = requestedContainers.filter(container =>
          !savedContainers.some(saved => saved.containerTypeId === container.containerTypeId && saved.quantity === container.quantity))
        const unmatchedFreight = freight.filter(detail => !persistedRate.rateDetails.some(saved =>
          (detail.id ? saved.id === detail.id : saved.name === detail.name && saved.notes === detail.notes) &&
          saved.costDetailType === 'Freight' && saved.chargeBasis === 'PerContainer' && saved.currencyId === detail.currencyId &&
          number(saved.quantity) === number(detail.quantity) &&
          Math.abs(number(saved.costAmount) - number(detail.costAmount)) < 0.0001 &&
          Math.abs(number(saved.saleAmount) - number(detail.saleAmount)) < 0.0001))
        if (savedContainers.length !== requestedContainers.length || missing.length || unmatchedFreight.length)
          throw new Error('Revise la revisión guardada antes de reintentar. Pricing no devolvió todo el equipo o los fletes enviados: ' +
            [...missing.map(container => container.containerTypeName), ...unmatchedFreight.map(detail => detail.name)].join(', '))
      }
      const savedDetailsById = new Map(persistedRate.rateDetails.map((detail) => [detail.id, detail] as const))
      // In an air LCL quotation, the price entered per KG must persist as the
      // actual freight detail unit cost/sale. Never report success just because
      // Pricing accepted the PUT while retaining the old provider freight.
      if (form.modality === 'Air' && consolidatedCargoMode.value) {
        const requestedAirFreight = updatePayload.extraDetails.find((detail) =>
          detail.costDetailType === 'Freight' && detail.chargeBasis === 'PerKg')
        if (requestedAirFreight) {
          const savedAirFreight = persistedRate.rateDetails.find((detail) =>
            detail.costDetailType === 'Freight'
            && (!requestedAirFreight.id || detail.id === requestedAirFreight.id))
          if (!savedAirFreight
            || Math.abs(number(savedAirFreight.costAmount) - number(requestedAirFreight.costAmount)) > 0.009
            || Math.abs(number(savedAirFreight.saleAmount) - number(requestedAirFreight.saleAmount)) > 0.009
            || savedAirFreight.chargeBasis !== 'PerKg') {
            throw new Error(
              'Pricing recibió la modificación, pero el flete por KG no quedó guardado'
              + ' con el costo y la venta indicados. Recargue la tarifa y verifique'
              + ' el detalle antes de reenviarla.',
            )
          }
        }
      }
      // A successful PUT previously only verified changed persisted IDs. New
      // LCL matrix charges have id=null (Manejos) and could be silently removed
      // by Pricing's post-update fixed-cost synchronization. Verify their actual
      // presence, names and amounts before reporting a successful quotation.
      if (shipmentModeForApi.value === 'Lcl' && isOwnLclMatrixContext()) {
        const unclaimedNewDetailIds = new Set(
          persistedRate.rateDetails
            .filter((detail) => !updatePayload.extraDetails.some((requested) => requested.id === detail.id))
            .map((detail) => detail.id),
        )
        const omittedNewLines = updatePayload.extraDetails.filter((requested) => !requested.id).filter((requested) => {
          const saved = persistedRate.rateDetails.find((detail) =>
            unclaimedNewDetailIds.has(detail.id)
            && normalizeCatalogValue(detail.name) === normalizeCatalogValue(requested.name)
            && detail.costDetailType === requested.costDetailType
            && Math.abs(number(detail.costAmount) - number(requested.costAmount)) < 0.011
            && Math.abs(number(detail.saleAmount) - number(requested.saleAmount)) < 0.011,
          )
          if (saved) unclaimedNewDetailIds.delete(saved.id)
          return !saved
        })
        if (omittedNewLines.length > 0) {
          throw new Error(
            'Pricing respondió al guardado, pero no persistió estos cargos del consolidado LCL propio: '
            + omittedNewLines.map((detail) => detail.name + ' (' + String(detail.currencyCode || 'sin divisa') + ' ' + number(detail.saleAmount).toFixed(2) + ')').join(', ')
            + '. La cotización debe corregirse antes de enviarla.',
          )
        }
      }
      const previousDetailsById = new Map(editingRate.value.rateDetails.map((detail) => [detail.id, detail] as const))
      // Do not report success when the API silently retains a saved charge
      // omitted by the complete final snapshot (e.g. a duplicate VGM).
      const requestedDetailIds = new Set(updatePayload.extraDetails.map((detail) => detail.id).filter(Boolean))
      const staleSavedDetails = persistedRate.rateDetails.filter((detail) =>
        removedExtraDetailIds.includes(detail.id) && !requestedDetailIds.has(detail.id),
      )
      if (staleSavedDetails.length > 0) {
        throw new Error(
          'El servidor conservó cargos eliminados de la tarifa: '
          + staleSavedDetails.map((detail) => detail.name).join(', '),
        )
      }
      const unchangedContext = (
        String(editingRate.value.agentId ?? '') === String(updatePayload.agentId ?? '')
        && ((['Air', 'AirConsol'].includes(shipmentModeForApi.value) && ['Air', 'AirConsol'].includes(editingRate.value.shipmentMode))
          || String(editingRate.value.carrierId ?? '') === String(updatePayload.carrierId ?? ''))
        && String(editingRate.value.polId ?? '') === String(updatePayload.polId ?? '')
        && String(editingRate.value.poeId ?? '') === String(updatePayload.poeId ?? '')
        && String(editingRate.value.podId ?? '') === String(updatePayload.podId ?? '')
        && String(editingRate.value.incotermId ?? '') === String(updatePayload.incotermId ?? '')
      )
      if (unchangedContext) {
        const missingChanges = updatePayload.extraDetails.filter((detail) => {
          if (!detail.id) return false
          const original = previousDetailsById.get(detail.id)
          if (!original) return false
          const edited = number(original.costAmount) !== number(detail.costAmount)
            || number(original.saleAmount) !== number(detail.saleAmount)
            || Boolean(original.applyDestinationTax) !== Boolean(detail.applyDestinationTax)
            || number(original.destinationTaxRate) !== number(detail.destinationTaxRate)
          if (!edited) return false
          const saved = savedDetailsById.get(detail.id)
          return !saved
            || Math.abs(number(saved.costAmount) - number(detail.costAmount)) > 0.009
            || Math.abs(number(saved.saleAmount) - number(detail.saleAmount)) > 0.009
            || Boolean(saved.applyDestinationTax) !== Boolean(detail.applyDestinationTax)
            || Math.abs(number(saved.destinationTaxRate) - number(detail.destinationTaxRate)) > 0.009
        })
        if (missingChanges.length > 0) {
          throw new Error(
            'El servidor respondió al guardado, pero los cambios en '
            + missingChanges.map((detail) => detail.name).join(', ')
            + ' no aparecen en la tarifa persistida. Revise los importes antes de reenviarla.',
          )
        }
      }
      rateId = editingRate.value.id
      if (props.operationsReviewId) {
        if (allOperationsChangesMatch && props.operationsCargoDraft.length) {
          const expected = props.operationsCargoDraft
          const actual = persistedRate.cargoLines ?? []
          const equal = (a: unknown,b:number) => Math.abs(Number(a)-b)<=0.00005
          if (actual.length!==expected.length || expected.some((row,index)=>{
            const saved=actual[index]!
            return !equal(Math.max(saved.packages,saved.pallets),row.quantity) || !equal(saved.weightKg,row.grossKg) ||
              !equal(saved.lengthCm,row.lengthCm) || !equal(saved.widthCm,row.widthCm) || !equal(saved.heightCm,row.heightCm) ||
              saved.isStackable!==row.isStackable || saved.unitType!==row.unitType
          })) throw new Error('La revisión guardada no coincide con las líneas solicitadas. Verifique la QUO antes de enviarla.')
        }
        if (allOperationsChangesMatch && props.operationsWeightDraft && Math.abs(resolvePersistedCargoWeightKg(persistedRate.shipmentMode, persistedRate.totalWeightKg, persistedRate.cargoLines) - props.operationsWeightDraft.requestedWeightKg) > 0.0001)
          throw new Error('La revisión guardada no contiene el peso solicitado. Verifique la QUO antes de enviarla.')
        const revisionNumber = Number(persistedRate.revisionNumber)
        if (!Number.isInteger(revisionNumber) || revisionNumber <= (editingRate.value.revisionNumber || 1))
          throw new Error('No se verificó una nueva revisión persistida. No vuelva a guardar sin consultar la QUO.')
        createdRateId.value = rateId
        emit('operations-revision-saved', { rateId, revisionNumber })
        return
      }
      if (props.modificationRequestId) {
        // Saving the quotation is not equivalent to finishing the seller request.
        // A prepared revision stays Open until the operator explicitly selects Send.
        savedModificationRevision.value = persistedRate.revisionNumber
        pendingModificationDelivery.value = true
        const updatedRequest = await callEndpoint<unknown>({
          method: 'GET',
          path: `/api/pricing/rate-requests/${encodeURIComponent(props.modificationRequestId)}`,
          headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
        })
        const savedRequest = unwrapApiResponse<{ status: string; rateId?: string | null }>(updatedRequest as never)
        if (savedRequest.status === 'Completed' && savedRequest.rateId?.toLowerCase() === rateId.toLowerCase()) {
          pendingModificationDelivery.value = false
          savedModificationRevision.value = null
          toastStore.success(
            'Modificación completada',
            'La QUO fue actualizada y la solicitud se retiró del dashboard. El envío se reintentará automáticamente si es necesario.',
          )
          window.dispatchEvent(new CustomEvent('dhole:pricing:rate-request-completed', {
            detail: { requestId: props.modificationRequestId, rateId },
          }))
          await router.replace({ name: 'pricing-rate-wizard', params: { rateId }, query: { mode: 'view' } })
          return
        }
        if (savedRequest.status !== 'Open' || savedRequest.rateId?.toLowerCase() !== rateId.toLowerCase()) {
          toastStore.warning(
            'Revisión guardada; solicitud cerrada externamente',
            'La QUO se guardó, pero esta solicitud ya no figura abierta. Revise el historial y no cree otra revisión.',
          )
          await hydrateExistingRate()
          step.value = 8
          return
        }
        try {
          await RateRequestLeaseService.prepareModification(
            props.modificationRequestId, rateId, persistedRate.revisionNumber,
          )
          window.dispatchEvent(new CustomEvent('dhole:pricing:modification-prepared', {
            detail: { requestId: props.modificationRequestId, preparedRevisionNumber: persistedRate.revisionNumber },
          }))
          toastStore.success(
            'Revisión guardada, solicitud abierta',
            'La solicitud sigue pendiente. Seleccione Enviar revisión al vendedor cuando haya terminado.',
          )
        } catch (preparationError) {
          console.error('La revisión está guardada, pero falta preparar su envío.', preparationError)
          toastStore.warning(
            'Revisión guardada; preparación pendiente',
            'No vuelva a guardar la QUO. Use Enviar revisión al vendedor para preparar y finalizar el envío.',
          )
        }
        await hydrateExistingRate()
        step.value = 8
        return
      }
      if (draftBeforeSave) {
        const expectedStatuses = saveAsDraft ? ['Draft'] : ['Open', 'PendingApproval']
        if (!expectedStatuses.includes(persistedRate.status))
          throw new Error('Pricing devolvió un estado inesperado. Recargue la revisión antes de reintentar.')
        const savedStep = step.value
        editingRate.value = persistedRate
        pricingWorkspace.selectRate(persistedRate.id)
        if (!saveAsDraft && !props.viewOnly) {
          await router.replace({
            name: 'pricing-rate-wizard',
            params: { rateId: persistedRate.id },
            query: { mode: 'view', step: String(savedStep) },
          })
        } else if (!nextSavedAlternativeId.value) {
          await hydrateExistingRate()
          step.value = savedStep
        }
        saveButtonFeedback.value = ''
        toastStore.success(saveAsDraft ? 'Borrador guardado' : 'Cotización finalizada',
          persistedRate.status === 'PendingApproval' ? 'Pendiente de aprobación de margen.' : undefined)
        if (!nextSavedAlternativeId.value) return
      } else {
        const nextRevision = editingRate.value.status === 'AcceptedByClient'
          ? (editingRate.value.revisionNumber || 1) + 1
          : (editingRate.value.revisionNumber || 1)
        toastStore.success(
          props.modificationRequestId
            ? 'Revisión de modificación guardada.'
            : editingRate.value.status === 'AcceptedByClient'
              ? `Revisión ${nextRevision} creada y versión aceptada anterior conservada.`
              : 'Tarifa actualizada correctamente.',
          props.modificationRequestId
            ? persistedRate.status === 'PendingApproval'
              ? 'La solicitud quedó completada. El PDF se enviará automáticamente al vendedor después de aprobar el margen.'
              : 'El PDF se enviará automáticamente al vendedor.'
            : persistedRate.status === 'PendingApproval'
              ? 'La nueva revisión requiere aprobación de margen antes de volver a enviarse.'
              : 'La nueva revisión está pendiente de envío. Revísela y márquela como Enviada desde su detalle.',
        )
      }
    } else {
      saveRequestSentToBackend.value = true
      if (multiCarrierSelectionMode.value && carrierRouteCount.value > 1) {
        // Freeze the visible option, then submit one complete rate per POE/carrier.
        // Nothing is persisted if the backend rejects one alternative.
        rememberCurrentCarrierDraft()
        const alternatives: GroupQuoteAlternativeRequest[] = []
        for (const route of selectedCarrierRoutes.value) {
          const draft = optionDrafts.value[carrierRouteKey(route.poeId, route.carrierId)]
          const targetPoe = findById(catalogs.poe, route.poeId)
          const targetCarrier = findById(catalogs.carriers, route.carrierId)
          const targetAgent = findById(catalogs.agents, draft?.fields.agentId ?? '')
          const targetCurrency = findById(catalogs.currencies, draft?.fields.currencyId ?? '')
          const routeLines = removeDuplicateFclFreight(draft?.lines ?? [], 'Fcl')
            .filter((line) => shouldIncludePricedLine(line, lineMatchesPickupCargoCondition(line)))
          if (!draft || !targetPoe || !targetCarrier || !targetAgent || !targetCurrency || !routeLines.length) {
            step.value = 7
            throw new Error('La alternativa ' + (displayValue(targetPoe) || route.poeId)
              + ' / ' + (displayValue(targetCarrier) || route.carrierId)
              + ' requiere agente, moneda y cargos completos. Revísela antes de guardar.')
          }
          const routeVatOperation = pricingQuoteOperationOverride.value || operationForClientCountry(
            resolveCrmCountryCode(crmClientCountryId.value, catalogs.countries)
              || resolveCrmCountryCode(pricingQuoteCountryOverrideId.value, catalogs.countries),
            resolvePodCountryCode(selectedOrigin.value, catalogs.countries),
            resolvePodCountryCode(selectedPod.value ?? targetPoe, catalogs.countries),
          ) || 'TransitDomestic'
          const routeDetails: CreateRateDetailRequest[] = routeLines.map((line) => ({
            costId: line.costId ?? null,
            name: line.name,
            costDetailType: line.costDetailType,
            costType: line.costType,
            chargeBasis: effectiveChargeBasisForLine(line),
            currencyId: line.currencyId || targetCurrency.id,
            currencyName: line.currencyName || displayValue(targetCurrency),
            currencyCode: line.currencyCode || targetCurrency.code,
            costAmount: number(line.costAmount),
            saleAmount: number(line.saleAmount),
            billToClient: normalizeBillToClient(line.billToClient),
            quantity: quantityForRateLine(line),
            applyDestinationTax: Boolean(line.applyDestinationTax)
              && lineDestinationTaxRate(line, targetPoe, routeVatOperation) > 0,
            destinationTaxRate: Boolean(line.applyDestinationTax)
              ? lineDestinationTaxRate(line, targetPoe, routeVatOperation) : 0,
            notes: stripGeneratedPodVatNotes(line.notes) || null,
          }))
          const routeIncludes = [...new Set([
            ...commercialTerms.includes.map((term) => term.text),
            ...routeLines.map((line) => line.name),
          ].map((term) => term.trim()).filter(Boolean))]
          alternatives.push({
            haulageMode: draft.fields.merchantHaulage ? 'Merchant' : 'Carrier',
            routeKey: draft.fields.carrierRoute || null,
            rate: {
              ...createPayload,
              sourceImportFclRateId: draft.fields.selectedImportRateId || null,
              // Each commercial presentation belongs to this POE/carrier, never the active form.
              manualAllInPresentation: draft.fields.manualAllInPresentation ?? null,
              useAllInPresentation: shouldUseFclPanamaCostaRicaAllIn({
                modality: form.modality,
                shipmentMode: 'Fcl',
                poe: targetPoe,
                pod,
              }),
              agentId: targetAgent.id,
              agentName: displayValue(targetAgent),
              agentCode: targetAgent.code,
              carrierId: targetCarrier.id,
              carrierName: displayValue(targetCarrier),
              carrierCode: targetCarrier.code,
              poeId: targetPoe.id,
              poeName: displayValue(targetPoe),
              poeCode: targetPoe.code,
              podId: pod?.id ?? null,
              podName: pod ? displayValue(pod) : null,
              podCode: pod?.code ?? null,
              currencyId: targetCurrency.id,
              currencyName: displayValue(targetCurrency),
              currencyCode: targetCurrency.code,
              freeDays: number(draft.fields.freeDays),
              transitDays: Math.max(0, Math.trunc(number(draft.fields.transitDays))),
              transitTime: number(draft.fields.transitDays) > 0
                ? `${Math.trunc(number(draft.fields.transitDays))} días` : null,
              carrierRoute: draft.fields.carrierRoute.trim(),
              carrierComments: draft.fields.carrierComments.trim(),
              validTo: draft.fields.validTo || createPayload.validTo,
              details: routeDetails,
              includes: routeIncludes.join('\n') || null,
            },
          })
        }
        saveRequestSentToBackend.value = true
        const group = await PricingService.createRateGroup({ alternatives }, saveRequestIdempotencyKey.value)
        rateId = group.parentRateId
      } else {
        rateId = await PricingService.createRate(createPayload)
      }
    }
    createdRateId.value = rateId
    if (chosenIdtra) {
      try {
        await saveIdtra.reserve(rateId, chosenIdtra)
        toastStore.success('Vínculo de IDTRA confirmado', 'El expediente seleccionado se guardó sin generar otra QUO.')
      } catch (linkError) {
        toastStore.backendError(linkError, 'La QUO ya fue guardada, pero el vínculo no se confirmó. Abra la QUO existente para reintentar; no cree otra.')
      }
    }
    if (props.rateRequestId) {
      // Pricing completes the seller request now and automatically dispatches
      // the PDF on approval, or immediately when no approval is required.
      await RateRequestLeaseService.completeRate(props.rateRequestId, rateId)
    }
    if (!editingRate.value) {
      toastStore.success('Tarifa creada correctamente.', props.rateRequestId
        ? 'La solicitud quedó completada. Si necesita aprobación de margen, el PDF se enviará al vendedor al autorizarla.'
        : undefined)
      // Al crear, reemplazar el wizard vacío por el detalle de la QUO guardada.
      await router.replace({
        name: 'pricing-rate-wizard',
        params: { rateId },
        query: { mode: 'view' },
      })
      return
    }
    // Only switch after the existing update and persisted-detail verification succeeded.
    const nextAlternative = nextSavedAlternativeId.value
    if (nextAlternative && nextAlternative !== rateId && canEditSavedAlternative(nextAlternative)) {
      await router.replace({ name: 'pricing-rate-wizard', params: { rateId: nextAlternative }, query: { mode: 'edit' } })
      return
    }
    // An edited quotation is a new revision awaiting explicit delivery; show it immediately.
    await router.replace({ name: 'pricing-rate-wizard', params: { rateId }, query: { mode: 'view' } })
    return
  } catch (error) {
    if (props.operationsReviewId && typeof error === 'object' && error && 'code' in error &&
        (error.code === 'PRICING_OPERATIONS_REVIEW_DECISIONS_PENDING' || error.code === 'PRICING_OPERATIONS_REVIEW_VERSION_CONFLICT')) {
      emit('operations-decisions-pending', true)
      saveButtonFeedback.value = error instanceof Error ? error.message : ''
      toastStore.backendError(error, 'Revise las diferencias vigentes.')
      return
    }
    costValidationIssues.value = readCostValidationIssues(error)
    if (costValidationIssues.value.length) step.value = 7
    if (draftBeforeSave) {
      saveButtonFeedback.value = error instanceof Error ? error.message : 'No se pudo guardar el borrador.'
    }
    toastStore.backendError(error, createdRateId.value && props.rateRequestId
      ? 'La tarifa ya existe, pero no se pudo vincular la solicitud. No cree otra; recupere la tarifa existente desde el dashboard.'
      : isEditing.value ? 'No se pudo actualizar la tarifa.' : 'No se pudo crear la tarifa.')
  } finally {
    saving.value = false
  }
}


let saveDraftRequested = false
const saveButtonWorking = ref(false)
const saveButtonFeedback = ref('')
const saveRequestSentToBackend = ref(false)
const saveRequestIdempotencyKey = ref(crypto.randomUUID())

// The button must always give an observable result, even if validation
// exits before fetch or an earlier wizard transform throws synchronously.
async function handleSaveRateClick(saveAsDraft = false) {
  if (isSavedDraft.value && !canEditDraft.value) return
  if (saveButtonWorking.value || saving.value || uploadingFinalBackups.value) return
  if (props.operationsPendingLabels.length) {
    const labels = props.operationsPendingLabels
    saveButtonFeedback.value = `Diferencias pendientes (${labels.length}): ${labels.join(', ')}.`
    emit('operations-decisions-pending', false)
    return
  }
  saveButtonWorking.value = true
  saveDraftRequested = saveAsDraft
  saveRequestSentToBackend.value = false
  saveButtonFeedback.value = 'Validando la tarifa antes de guardar…'
  const initialStep = step.value
  try {
    if (pendingModificationDelivery.value) {
      saveButtonFeedback.value = 'Enviando la revisión guardada al vendedor…'
      await retrySavedModificationDelivery()
      return
    }
    await saveRate()
    if (!saveRequestSentToBackend.value) {
      const fields = [...new Set(missingFields.value.map((issue) => issue.label))]
      const details = fields.length
        ? 'Faltan datos: ' + fields.join(', ') + '.'
        : step.value !== initialStep
          ? 'Revise los datos señalados en la pantalla ' + step.value + '.'
          : 'Revise el motivo de modificación, las fechas, los importes, los tipos de cambio y las referencias.'
      saveButtonFeedback.value = 'No se envió la tarifa al backend. ' + details
      toastStore.warning('Guardado detenido antes de Pricing', details)
    } else if (saveButtonFeedback.value === 'Validando la tarifa antes de guardar…') {
      saveButtonFeedback.value = 'Se intentó guardar en Pricing. Revise la respuesta de la API si la pantalla no cambió.'
    }
  } catch (error) {
    console.error('[Pricing] Guardado interrumpido antes de completar la solicitud', error)
    saveButtonFeedback.value = 'Error al guardar: ' +
      (error instanceof Error ? error.message : String(error))
    toastStore.backendError(error, 'Ocurrió un error al preparar el guardado de la tarifa.')
  } finally {
    if (props.viewOnly && isSavedDraft.value) step.value = initialStep
    saveDraftRequested = false
    saveButtonWorking.value = false
  }
}

function resetWizard() {
  step.value = 1
  cargoMeasurements.value = {}
  createdRateId.value = ''
  selectedPoeIds.value = []
  selectedCarriersByPoe.value = {}
  alternativeCostsLoaded.value = {}
  activeCarrierByPoe.value = {}
  optionDrafts.value = {}
  selectedBundleByOption.value = {}
  poeRouteDrafts.value = {}
  ++approvedRatesSearchSequence
  availableRates.value = []
  rateLines.value = []
  lastIncotermRateLinesContextKey.value = ''
  lastIncotermRateLinesRouteKey.value = ''
  supportEntityId.value = crypto.randomUUID()
  finalBackupEntityId.value = crypto.randomUUID()
  form.manualAllInPresentation = null
  supportDocuments.value = []
  finalBackupDocuments.value = []
  pickupLocations.value = []
  pickupCargoCondition.value = ''
  editingPickupIndex.value = null
  Object.assign(form, {
    rateType: 'Spot',
    modality: '',
    shipmentMode: '',
    originId: '',
    destinationId: '',
    podId: '',
    equipmentSize: '',
    equipmentType: '',
    equipmentId: '',
    equipmentQuantity: 1,
    incotermId: '',
    cargoCondition: '',
    serviceIds: [],
    loadDate: todayIso(),
    validTo: addDaysIso(todayIso(), 30),
    selectedImportRateId: '',
    manualRate: false,
    clientId: '',
  crmClientKind: '' as 'account' | 'lead' | '',
    clientName: '',
    executiveId: '',
    executiveName: '',
    idtraNumber: '',
  otherReferences: '',
    pickupAddress: '',
    warehouseId: '',
    pickupLatitude: null,
    pickupLongitude: null,
    inlandPickupLocation: { address: '', latitude: null, longitude: null },
    inlandDeliveryLocation: { address: '', latitude: null, longitude: null },
    inlandPickupLocations: [],
    inlandDeliveryLocations: [],
    freeDays: 0,
    transitDays: 0,
    carrierRoute: '',
    carrierComments: '',
    agentId: '',
    carrierId: '',
    freightCost: 0,
    freightSale: 0,
    cabysSearch: '',
    cabysCode: '',
    cargoDescription: '',
    cargoObservations: '',
    cargoValue: 0,
    cargoWeightKg: 0,
  cargoPackages: 0,
  storageDays: 0,
    cargoPallets: 1,
    cargoLengthCm: 0,
    cargoWidthCm: 0,
    cargoHeightCm: 0,
    dangerousCargo: false,
    nonStackable: false,
    overweight: false,
    merchantHaulage: false,
    carrierHaulage: false,
    manualName: '',
    manualSection: 'destination_charges',
    manualChargeBasis: '',
  })
}

watch(
  () => form.cargoDescription,
  (value) => {
    const sanitized = sanitizeCargoDescriptionForField(value)
    if (sanitized !== value) form.cargoDescription = sanitized
  },
  { flush: 'sync' },
)

// Reconcile *new* automatically generated costs after every Vite-transform or
// route hydration. Persisted and manually quoted RateDetail rows are exempt.
// This guard controls inclusion/POST totals, not just red visual categories.
watch(
  () => [step.value, operationType.value, selectedIncotermCode.value,
    rateLines.value.map(line => `${line.key}:${line.included ? 1 : 0}`).join('|')],
  () => applyIncotermAutomaticChargeGuard(),
  { flush: 'pre' },
)

watch(
  () => selectedIncotermCode.value,
  () => {
    // Incoterm changes must not silently erase an EXW pickup or FCA warehouse.
    // The payload already sends them only for their applicable term; retaining
    // the draft lets users switch back without re-entering locations.
    nearestPortRecommendations.value = []
  },
)

watch(
  () => form.warehouseId,
  () => {
    if (selectedIncotermCode.value === 'FCA') void applySelectedWarehouse()
  },
)

function setCrmClient(client: {
  id: string
  kind?: 'account' | 'lead'
  displayName: string
  executiveUserId: string
  executiveName: string
  countryId?: string | null
  isCastroFallasExecutive?: boolean
} | null) {
  const saved = editingRate.value
  const samePersistedClient = Boolean(client && saved && props.rateId && (
    (saved.clientAccountId || saved.clientLeadId)
      ? client.id === (saved.clientAccountId || saved.clientLeadId)
      : client.displayName.trim().toLocaleLowerCase() === String(saved.clientName ?? '').trim().toLocaleLowerCase()
        && client.executiveName.trim().toLocaleLowerCase() === String(saved.executiveName ?? '').trim().toLocaleLowerCase()
  ))
  if (samePersistedClient && saved && !pricingQuoteOperationOverride.value) {
    pricingQuoteOperationOverride.value = saved.operationType || ''
  } else if (!samePersistedClient && client?.id !== resolvedCountryClientId.value) {
    pricingQuoteOperationOverride.value = ''
  }
  crmClientCountryId.value = client?.countryId || ''
  if (!samePersistedClient) pricingQuoteCountryOverrideId.value = ''
  resolvedCountryClientId.value = client?.id || ''
  form.crmClientKind = client?.kind || ''
  form.clientId = client?.id || ''
  form.clientName = client?.displayName || ''
  form.executiveId = client?.executiveUserId || ''
  form.executiveName = client?.executiveName || ''
  // Institutional CRM records are owned by Castro Fallas, never by the logged-in user.
  if (client?.isCastroFallasExecutive === true) {
    form.executiveId = ''
    form.executiveName = 'Castro Fallas'
  }
  // CRM's TARIFARIO client is a reusable master, not a personal SPOT quotation.
  if (!editingRate.value && String(client?.displayName ?? '').toLocaleUpperCase().includes('TARIFARIO')) {
    form.rateType = 'Tariff'
  }
}

watch(
  () => form.clientId,
  (clientId) => {
    // Never retain the previous account's country during draft/quote hydration.
    if (clientId !== resolvedCountryClientId.value) {
      crmClientCountryId.value = ''
      pricingQuoteCountryOverrideId.value = ''
      pricingQuoteOperationOverride.value = ''
      resolvedCountryClientId.value = ''
    }
  },
)

watch(
  () => form.clientId,
  (clientId) => {
    // CRM is authoritative for linked accounts and prospects; do not let the
    // historical Config catalog overwrite their commercial owner.
    if (form.crmClientKind) return
    const client = findById(catalogs.clients, clientId)
    if (!client) return
    form.clientName = displayValue(client) || client.label
    const assignedExecutiveId = metadata(client)?.salesExecutiveId
    if (assignedExecutiveId && catalogs.salesExecutives.some((item) => item.id === assignedExecutiveId)) {
      form.executiveId = assignedExecutiveId
    }
  },
)

watch(
  () => form.executiveId,
  (executiveId) => {
    // Auth/Config seller selections apply to legacy unlinked quotations only.
    if (form.crmClientKind) return
    const executive = findById(catalogs.salesExecutives, executiveId)
    if (executive) form.executiveName = displayValue(executive) || executive.label
  },
)

watch(
  () => [form.modality, shipmentModeForApi.value] as const,
  ([modality, shipmentMode]) => {
    if (modality === 'Maritime' && shipmentMode === 'Fcl') return
    // Multiple POEs and sub-QUO exist exclusively for FCL. Never carry a
    // previously selected FCL route queue into LCL, land or air workflows.
    if (selectedPoeIds.value.length > 1) {
      selectedPoeIds.value = form.destinationId ? [form.destinationId] : []
    }
    selectedCarriersByPoe.value = {}
    activeCarrierByPoe.value = {}
    optionDrafts.value = {}
    selectedBundleByOption.value = {}
    alternativeCostsLoaded.value = {}
  },
)

watch(
  () => form.originId,
  () => assignAgentForOrigin(),
)

// Revalidar también al cargar o actualizar el catálogo (incluida la restauración de borradores).
watch(
  () => eligibleAgents.value.map((agent) => agent.id).join('|'),
  () => {
    if (!hydratingExistingRate.value && form.originId) assignAgentForOrigin()
  },
)

watch(
  () => form.destinationId,
  () => {
    if (switchingPoeRoute.value || hydratingExistingRate.value) return
    // POD is selected independently of POE. Never overwrite a manually
    // selected POD when switching between destinations or loading a draft.
    if (form.podId && catalogs.pod.some((item) => item.id === form.podId)) return
    const equivalent = findEquivalent(catalogs.pod, selectedDestination.value)
    if (equivalent && !form.podId) form.podId = equivalent.id
  },
)

watch(
  () => form.equipmentSize,
  () => {
    if (!equipmentHasSizes.value) return
    if (form.equipmentType && !equipmentTypeOptions.value.some((option) => option.value === form.equipmentType)) {
      form.equipmentType = ''
      form.equipmentId = ''
    }
  },
)

watch(
  () => [form.equipmentSize, form.equipmentType, form.modality] as const,
  () => {
    if (!form.modality || !form.equipmentType) {
      form.equipmentId = ''
      return
    }

    if (!equipmentHasSizes.value) {
      form.equipmentId = equipmentSource.value.some((item) => item.id === form.equipmentType)
        ? form.equipmentType
        : ''
      return
    }

    const equipment = equipmentSource.value.find((item) => {
      const meta = metadata(item)
      return meta?.size === form.equipmentSize && meta?.kind === form.equipmentType
    })
    form.equipmentId = equipment?.id ?? ''
  },
)

watch(
  () => [form.agentId, form.carrierId] as const,
  async ([agentId]) => {
    if (hydratingExistingRate.value || switchingPoeRoute.value || loadingScreenSevenCosts.value || step.value < 7 || !agentId) return
    const loaded = await loadApplicableCosts()
    if (loaded && step.value >= 7) {
      rebuildRateLines()
      if (multiCarrierSelectionMode.value) {
        alternativeCostsLoaded.value = {
          ...alternativeCostsLoaded.value,
          [carrierRouteKey(form.destinationId, form.carrierId)]: activeCostContextKey(),
        }
        ensureProviderFreightOnScreenSeven()
        rememberCurrentCarrierDraft()
      }
    }
  },
)

watch(() => form.currencyId, () => {
  // A saved quotation already has individually priced currencies and sales.
  // Rebuilding its lines from the tariff catalog discards edit IDs/overrides.
  if (hydratingExistingRate.value || switchingPoeRoute.value || editingRate.value) return
  if (step.value === 7) {
    rebuildRateLines()
    ensureProviderFreightOnScreenSeven()
  }
})

// Changes made on Screen 6 must update the persisted LCL freight detail,
// not only the auxiliary form. Flush synchronously so Next/Save cannot race it.
watch(
  () => [form.freightCost, form.freightSale] as const,
  (amounts, previous) => {
    if (!previous || props.viewOnly || switchingPoeRoute.value || hydratingExistingRate.value || shipmentModeForApi.value !== 'Lcl') return
    if (amounts[0] !== previous[0]) applyFreightUnitAmount(rateLines.value, 'costAmount', amounts[0])
    if (amounts[1] !== previous[1]) applyFreightUnitAmount(rateLines.value, 'saleAmount', amounts[1])
  },
  { flush: 'sync' },
)

// Editing freight directly in Pantalla 7 must also update the provider
// screen. Keep IDs, charge basis and quantity intact while synchronizing.
watch(
  () => {
    const line = singleEditableLclFreightLine()
    return line ? [line.costAmount, line.saleAmount] as const : null
  },
  (amounts) => {
    if (!amounts || props.viewOnly || switchingPoeRoute.value || hydratingExistingRate.value) return
    form.freightCost = number(amounts[0])
    form.freightSale = number(amounts[1])
  },
  { flush: 'sync' },
)

watch(
  () => form.cargoValue,
  () => syncDeclaredCargoInsuranceOnEdit(),
)

watch(
  () => [form.cargoValue, form.freightCost, form.serviceIds.join('|'), form.cargoWeightKg, form.cargoPallets, form.cargoPackages, form.storageDays, form.equipmentId] as const,
  () => {
    // Editing Screen 3/4 cargo parameters must not replace the Screen 7
    // persisted details with new catalog rows (which lose edited sales).
    if (hydratingExistingRate.value || step.value < 7 || editingRate.value) return
    rebuildRateLines()
  },
)

watch(step, (value) => {
  resetValidation()
  if (value === 7) {
    void loadHaciendaExchangeRate(false)
    syncDeclaredCargoInsuranceOnEdit()
  }
})

watch(() => props.rateId, async (nextRateId, previousRateId) => {
  if (nextRateId && nextRateId !== previousRateId) await hydrateExistingRate()
})

onMounted(async () => {
  await loadCatalogs()
  if (props.rateId) await hydrateExistingRate()
  else await loadHaciendaExchangeRate(true)
})
</script>

<template>
  <div class="pricing-crystal-shell space-y-5">
    <div class="crystal-orb crystal-orb--one" />
    <div class="crystal-orb crystal-orb--two" />

    <DhPageHeader
      :title="pageTitle"
      :description="pageDescription"
    />

    <div v-if="loadingExistingRate" class="crystal-soft p-5 text-sm font-black">Cargando tarifa completa…</div>

    <div v-else-if="editingRate" class="crystal-soft p-5">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <DhBadge :label="groupedCommercialNumber" variant="primary" />
            <DhBadge :label="`Revisión ${editingRate.revisionNumber || 1}`" variant="neutral" />
            <DhBadge :label="editingRate.status" :variant="editingRate.status === 'AcceptedByClient' ? 'success' : 'neutral'" />
          </div>
          <p class="mt-3 text-lg font-black">{{ groupedRateDisplayName(editingRate) }}</p>
          <p class="mt-1 text-xs font-bold text-[var(--dh-text-muted)]">{{ confirmedOperationsReferences.length ? linkedOperationsCountLabel : historicalOperationsReferences.length ? historicalOperationsReferences.length + ' referencias IDTRA' : 'IDTRA se asigna en Operations tras aceptación definitiva' }} · QUO: {{ groupedCommercialNumber || '—' }}</p>
          <p v-if="editingRate.otherReferences?.trim()" class="mt-1 whitespace-pre-wrap break-words text-xs font-semibold text-[var(--dh-text-muted)]">
            <span class="font-black text-[var(--dh-text)]">Otras referencias (solo Dhole):</span> {{ editingRate.otherReferences }}
          </p>
        </div>
        <DhButton v-if="viewOnly" variant="secondary" @click="editCurrentRate">Editar en este wizard</DhButton>
      </div>
      <div v-if="editingRate.status === 'AcceptedByClient' && !viewOnly" class="mt-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs font-bold text-amber-700 dark:text-amber-300">
        Esta tarifa ya fue aceptada. Al guardar, Dhole conservará la revisión {{ editingRate.revisionNumber || 1 }} como versión histórica y abrirá la revisión {{ (editingRate.revisionNumber || 1) + 1 }}.
      </div>
      <div v-if="savedQuoteGroup && savedQuoteGroup.alternatives.length > 1" class="mt-4 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm font-black">Cotización {{ savedQuoteGroup.parentQuoteNumber }} · {{ finalizedSavedGroup ? 'Opción elegida: ' + (primarySavedGroupAlternative?.suffix || '—') : viewOnly ? 'Seleccione una de las opciones' : 'Edición de alternativas' }}</p>
          <span class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ savedQuoteGroup.alternatives.length }} opciones FCL</span>
        </div>
        <p v-if="!viewOnly && !finalizedSavedGroup" class="mb-3 text-xs text-[var(--dh-text-muted)]">Cada opción conserva sus propios cargos. Complete la pantalla 8 para guardar la opción actual y editar otra sin perder cambios.</p>
        <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <div v-for="option in savedQuoteGroup.alternatives" :key="option.rateId"
            class="min-w-0 rounded-xl border border-[var(--dh-border)] p-3 text-left text-xs"
            :class="option.rateId === editingRate.id ? 'border-[var(--dh-primary)] bg-[var(--dh-card)]' : 'bg-[var(--dh-input)]'">
            <button type="button" class="block w-full text-left hover:text-[var(--dh-primary)] disabled:cursor-default disabled:opacity-75"
              :disabled="!viewOnly || (finalizedSavedGroup && option.rateId !== savedQuoteGroup?.selectedRateId)"
              @click="router.push({ name: 'pricing-rate-wizard', params: { rateId: option.rateId }, query: { mode: 'view' } })">
              <strong class="block truncate text-[var(--dh-text)]">{{ option.quoteNumber }}</strong>
              <span class="mt-1 block truncate text-[var(--dh-text-muted)]">{{ option.poeName }} → {{ option.podName || 'POD pendiente' }}</span>
              <span class="mt-1 block truncate">{{ option.carrierName }} · {{ option.haulageMode }}</span>
            </button>
            <div v-if="canEditSavedAlternative(option.rateId)" class="mt-2 flex flex-wrap items-center gap-2">
              <span v-if="!viewOnly && option.rateId === editingRate.id" class="font-bold text-[var(--dh-primary)]">Editando esta opción</span>
              <DhButton v-else size="sm" variant="secondary"
                :disabled="saving || saveButtonWorking || uploadingFinalBackups || (!viewOnly && (step !== 8 || pendingModificationDelivery))"
                @click="editSavedAlternative(option.rateId)">
                {{ viewOnly ? 'Editar opción ' : 'Guardar y editar opción ' }}{{ option.suffix }}
              </DhButton>
            </div>
            <span v-if="option.status === 'Selected'" class="mt-2 block text-xs font-bold text-[var(--dh-primary)]">Sub-QUO principal seleccionada</span>
            <span v-else-if="finalizedSavedGroup" class="mt-2 block text-xs font-semibold text-[var(--dh-text-muted)]">No seleccionada · Alternativa del mismo grupo</span>
            <button v-else-if="viewOnly && authStore.hasScope('pricing.rate.update')" type="button"
              class="mt-2 rounded-lg border border-[var(--dh-border)] px-2 py-1.5 font-bold hover:border-[var(--dh-primary)]"
              @click="selectCommercialGroupAlternative(option.rateId)">
              Elegir como QUO definitiva
            </button>
          </div>
        </div>
      </div>
      <PricingRateHistory v-if="editingRate" :rate-id="editingRate.id" />
      <PricingLinkedSellerRequest v-if="editingRate && authStore.hasScope(PRICING_SCOPES.rates.view)" :rate-id="editingRate.id" />
      <details v-if="rateRevisions.length" class="mt-4 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3">
        <summary class="cursor-pointer text-sm font-black">Historial de revisiones · {{ rateRevisions.length }} versión{{ rateRevisions.length === 1 ? '' : 'es' }} anterior{{ rateRevisions.length === 1 ? '' : 'es' }}</summary>
        <div class="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          <div v-for="revision in rateRevisions" :key="revision.id" class="rounded-xl border border-[var(--dh-border)] p-3 text-xs">
            <div class="flex items-center justify-between gap-2">
              <strong>Revisión {{ revision.revisionNumber }}</strong>
              <DhBadge :label="revision.status" :variant="revision.status === 'AcceptedByClient' ? 'success' : 'neutral'" />
            </div>
            <p class="mt-2 truncate font-bold" :title="revision.rateName">{{ revision.idtraNumber || 'Sin IDTRA' }} · {{ revision.quoNumber || 'Sin QUO' }}</p>
            <div class="mt-2 grid grid-cols-2 gap-2">
              <div class="rounded-lg bg-[var(--dh-card-hover)] px-2.5 py-2">
                <span class="block text-[9px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Costo</span>
                <strong class="mt-0.5 block">USD {{ revisionTotals(revision).costUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}</strong>
              </div>
              <div class="rounded-lg bg-[var(--dh-card-hover)] px-2.5 py-2">
                <span class="block text-[9px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Venta</span>
                <strong class="mt-0.5 block">USD {{ revisionTotals(revision).saleUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}</strong>
              </div>
            </div>
            <p class="mt-2 font-bold">Margen {{ revisionTotals(revision).marginPercentage.toFixed(2) }}%</p>
            <p class="mt-1 text-[var(--dh-text-muted)]">CRC costo ₡{{ revisionTotals(revision).costCrc.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }} · venta ₡{{ revisionTotals(revision).saleCrc.toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }}</p>
            <p class="mt-1 text-[var(--dh-text-muted)]">{{ new Date(revision.createdAtUtc).toLocaleString('es-CR') }}</p>
            <DhButton class="mt-3 w-full" variant="secondary" size="sm" @click="openRateRevision(revision)">
              Ver revisión completa
            </DhButton>
          </div>
        </div>
      </details>
    </div>


    <div
      v-if="!isEditing && !sellerRequestMode && multiCarrierSelectionMode && (selectedPoeIds.length > 1 || carrierRouteCount > 1) && step >= 5 && step <= 8"
      class="mb-5 rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-3.5 md:p-4"
    >
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="grid h-9 w-9 place-items-center rounded-xl bg-[rgb(var(--dh-primary-rgb)/0.10)] text-[var(--dh-primary)]"><Waypoints class="h-4 w-4" /></span>
          <div>
            <p class="text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">{{ step === 5 ? 'Puertos de destino' : 'Alternativas de la cotización' }}</p>
            <p class="text-xs font-semibold text-[var(--dh-text)]">{{ selectedPoeIds.length }} POE · {{ carrierRouteCount }} {{ carrierRouteCount === 1 ? 'naviera seleccionada' : 'combinaciones POE–naviera' }}</p>
          </div>
        </div>
        <span class="rounded-full border border-[var(--dh-border)] px-3 py-1 text-[11px] font-bold text-[var(--dh-text-muted)]">
          {{ step === 5 ? 'Tarifas vigentes y opciones manuales' : configuredCarrierCount + ' de ' + carrierRouteCount + ' alternativas con proveedor asignado' }}
        </span>
      </div>
      <div v-if="step === 5" class="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Rutas por POE">
        <button
          v-for="poeId in selectedPoeIds"
          :key="poeId"
          type="button"
          role="tab"
          :disabled="loadingRates"
          :aria-selected="form.destinationId === poeId"
          :class="form.destinationId === poeId ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.10)] text-[var(--dh-primary)]' : 'border-[var(--dh-border)] text-[var(--dh-text)]'"
          class="flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold disabled:opacity-50"
          @click="activatePoeRoute(poeId)"
        >
          {{ displayValue(findById(catalogs.poe, poeId)) || poeId }}
          <span class="rounded-full bg-[var(--dh-input)] px-1.5 py-0.5 text-[10px]">{{ (selectedCarriersByPoe[poeId] || []).length }}</span>
        </button>
      </div>
      <div v-else class="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Alternativas por POE y naviera">
        <button
          v-for="route in selectedCarrierRoutes"
          :key="carrierRouteKey(route.poeId, route.carrierId)"
          type="button"
          role="tab"
          :aria-selected="form.destinationId === route.poeId && activeCarrierForCurrentPoe === route.carrierId"
          :class="form.destinationId === route.poeId && activeCarrierForCurrentPoe === route.carrierId ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.10)] text-[var(--dh-primary)]' : 'border-[var(--dh-border)] text-[var(--dh-text)]'"
          class="flex max-w-[290px] shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold"
          @click="activateCarrierRoute(route.poeId, route.carrierId)"
        >
          <span class="min-w-0">
            <span class="block truncate">{{ displayValue(findById(catalogs.poe, route.poeId)) || route.poeId }}</span>
            <span class="mt-0.5 block truncate text-[11px] text-[var(--dh-text-muted)]">{{ displayValue(findById(catalogs.carriers, route.carrierId)) || route.carrierId }}</span>
          </span>
          <Check v-if="form.destinationId === route.poeId && activeCarrierForCurrentPoe === route.carrierId" class="h-4 w-4 shrink-0" />
        </button>
      </div>
      <div v-if="step === 5" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3.5 py-3">
        <div class="min-w-0">
          <p class="text-xs font-black text-[var(--dh-text)]">POE {{ currentPoeIndex + 1 }} / {{ selectedPoeIds.length }} · {{ displayValue(selectedDestination) }}</p>
          <p class="mt-1 text-xs text-[var(--dh-text-muted)]">POD: {{ displayValue(selectedPod) || 'Sin definir' }} · {{ currentPoeCarrierIds.length }} naviera(s) seleccionada(s) aquí</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <DhButton variant="secondary" size="sm" @click="goToStep(3)">Editar POE / POD</DhButton>
          <DhButton variant="secondary" size="sm" :disabled="loadingRates || switchingPoeRoute" @click="previousSequentialWizard"><ChevronLeft class="h-4 w-4" /> {{ currentPoeIndex > 0 ? 'POE anterior' : 'Volver a ruta' }}</DhButton>
          <DhButton size="sm" :disabled="!currentPoeCarrierIds.length || loadingRates || switchingPoeRoute" @click="advanceSequentialWizard">
            {{ isLastPoeSelection ? 'Configurar ' + carrierRouteCount + ' alternativas' : 'Siguiente POE' }} <ChevronRight class="h-4 w-4" />
          </DhButton>
        </div>
      </div>
      <div v-if="step >= 6 && step <= 8" class="mt-3 flex flex-wrap items-center justify-end gap-2">
        <span class="mr-auto text-xs font-semibold text-[var(--dh-text-muted)]">{{ selectedPoeIds.length }} POE seleccionados · POD {{ displayValue(selectedPod) || 'Pendiente' }}</span>
        <DhButton variant="secondary" size="sm" @click="goToStep(3)">Editar POE / POD</DhButton>
      </div>
      <div v-if="step === 6 || step === 7" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3.5 py-3">
        <div class="min-w-0">
          <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Opción {{ activeCarrierRoutePosition }} de {{ carrierRouteCount }} · {{ form.selectedImportRateId ? 'Tarifa cargada' : 'Captura manual' }}</p>
          <p class="mt-1 break-words text-sm font-black text-[var(--dh-text)]">{{ currentRouteLabel || 'Seleccione una ruta' }}</p>
          <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
            {{ step === 6 ? 'Completa este flete y pulsa Continuar. Se conservará la información antes de pasar a otra naviera.' : 'Revisa los cargos exclusivos de esta opción; Continuar avanza a la siguiente.' }}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <button type="button" class="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-2 text-xs font-bold disabled:opacity-40"
            :disabled="selectedCarrierRouteIndex <= 0 || switchingPoeRoute"
            @click="moveToManualCarrier(-1)">
            <ChevronLeft class="h-4 w-4" /> Anterior
          </button>
          <button type="button" class="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.10)] px-3 py-2 text-xs font-bold text-[var(--dh-primary)] disabled:opacity-40"
            :disabled="selectedCarrierRouteIndex < 0 || selectedCarrierRouteIndex >= carrierRouteCount - 1 || switchingPoeRoute"
            @click="moveToManualCarrier(1)">
            Siguiente naviera <ChevronRight class="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>

    <PricingWizardStepper
      :steps="pricingNavigationSteps"
      :active-step="step"
      aria-label="Etapas de creación y edición de tarifas"
      @update:active-step="goToStep"
    />

    <section class="crystal-panel min-h-[470px] p-5 md:p-8" :class="{ 'wizard-view-readonly': viewOnly && step !== 9 }">
      <div v-if="loadingCatalogs" class="grid min-h-[390px] place-items-center text-sm font-semibold text-[var(--dh-text-muted)]">
        Cargando configuración de Pricing…
      </div>

      <template v-else>
        <div v-if="step === 1" class="space-y-6">
          <div>
            <p class="crystal-kicker">Pantalla 1</p>
            <h2 class="crystal-title">Seleccione la modalidad</h2>
            <p class="crystal-description">Al elegir una modalidad se agrega Transporte Internacional como servicio inicial.</p>
          </div>

          <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <button
              v-for="option in modalityOptions"
              :key="option.value"
              type="button"
              class="crystal-choice group"
              :class="form.modality === option.value ? 'crystal-choice--active' : ''"
              @click="chooseModality(option.value)"
            >
              <span class="crystal-icon"><component :is="modalityIcon(option.value)" class="h-6 w-6" /></span>
              <span class="mt-5 block text-lg font-black">{{ option.label }}</span>
              <span class="mt-1 block text-xs font-semibold text-[var(--dh-text-muted)]">{{ option.caption }}</span>
              <Check v-if="form.modality === option.value" class="absolute right-4 top-4 h-4 w-4 text-[var(--dh-primary)]" />
            </button>
          </div>
        </div>

        <div v-else-if="step === 2" class="space-y-6">
          <div>
            <p class="crystal-kicker">Pantalla 2</p>
            <h2 class="crystal-title">Tipo de embarque</h2>
            <p class="crystal-description">Solo se muestran los tipos compatibles con la modalidad elegida.</p>
          </div>

          <div class="grid gap-4 md:grid-cols-3">
            <button
              v-for="option in shipmentModeOptions"
              :key="option.value"
              type="button"
              class="crystal-choice min-h-[120px]"
              :class="form.shipmentMode === option.value ? 'crystal-choice--active' : ''"
              @click="chooseShipmentMode(option.value)"
            >
              <span class="text-lg font-black">{{ option.label }}</span>
              <Check v-if="form.shipmentMode === option.value" class="absolute right-4 top-4 h-4 w-4 text-[var(--dh-primary)]" />
            </button>
          </div>
        </div>

        <div v-else-if="step === 3" class="space-y-6">
          <div>
            <p class="crystal-kicker">Pantalla 3</p>
            <h2 class="crystal-title">{{ form.modality === 'Land' ? 'Ruta, furgón, Incoterm y servicios' : 'Ruta, equipo, Incoterm y servicios' }}</h2>
            <p class="crystal-description">Seleccione el tipo comercial y luego complete la ruta. Un SPOT se vuelve a cotizar al duplicarse; un TARIFARIO conserva su snapshot cuando un cliente lo acepta.</p>
          </div>

          <div class="grid gap-3 md:grid-cols-2">
            <button
              type="button"
              class="crystal-choice min-h-[118px] text-left"
              :class="form.rateType === 'Spot' ? 'crystal-choice--active' : ''"
              @click="form.rateType = 'Spot'"
            >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="text-base font-black">SPOT</p>
                  <p class="mt-1 text-xs font-semibold leading-5 text-[var(--dh-text-muted)]">Cotización puntual. Al duplicarla se revisan los datos y se vuelve a escoger el flete vigente.</p>
                </div>
                <Check v-if="form.rateType === 'Spot'" class="h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
              </div>
            </button>
            <button
              type="button"
              class="crystal-choice min-h-[118px] text-left"
              :class="form.rateType === 'Tariff' ? 'crystal-choice--active' : ''"
              @click="form.rateType = 'Tariff'"
            >
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="text-base font-black">TARIFARIO</p>
                  <p class="mt-1 text-xs font-semibold leading-5 text-[var(--dh-text-muted)]">Tarifa de vigencia extendida. Cuando un cliente la acepta se crea otra QUO con el mismo flete, cargos y recargos.</p>
                </div>
                <Check v-if="form.rateType === 'Tariff'" class="h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
              </div>
            </button>
          </div>

          <div
            v-if="form.rateType === 'Tariff'"
            class="rounded-2xl border border-[var(--dh-primary)]/25 dh-bg-primary-soft px-4 py-3 text-xs font-semibold leading-5 text-[var(--dh-text-soft)]"
          >
            El tarifario maestro puede reutilizarse durante su vigencia. La aceptación de un cliente no modifica el maestro: genera una nueva QUO ligada a la revisión exacta del tarifario.
          </div>

          <div class="crystal-soft space-y-5 p-4 md:p-5">
            <div class="grid gap-4">
              <PricingCrmClientSelect v-model="form.clientId" data-required-field="client" :mode="sellerRequestMode ? 'request' : 'create'" :initial-name="form.clientName" :error="fieldError('client')" @selected="setCrmClient" />
              <!-- Unmounted compatibility anchors for the legacy Pricing build transforms.
                   CRM remains the only active source of client and assigned executive. -->
              <template v-if="false">
              <DhSelect v-if="clientOptions.length" v-model="form.clientId" data-required-field="client" :error="fieldError('client')" label="Cliente" placeholder="Seleccione cliente" :options="clientOptions" />
              <DhInput v-else v-model="form.clientName" data-required-field="client" :error="fieldError('client')" label="Nombre del cliente" placeholder="Escriba el nombre del cliente" autocomplete="off" />
              <DhSelect v-if="salesExecutiveOptions.length" v-model="form.executiveId" label="Ejecutivo comercial" placeholder="Seleccione ejecutivo" :options="salesExecutiveOptions" />
              <DhInput v-else v-model="form.executiveName" label="Ejecutivo comercial" placeholder="Escriba el nombre del ejecutivo" autocomplete="off" />
              </template>
              <DhInput :model-value="form.executiveName" label="Ejecutivo comercial (asignado en CRM)" disabled />
            </div>
            <p class="text-[11px] font-bold text-[var(--dh-text-muted)]">El cliente se selecciona desde cuentas o prospectos del CRM. El ejecutivo se asigna automáticamente según su ficha. La operación se calcula por el país del cliente frente al POL y POD final.</p>
            <div v-if="form.clientId && !pricingQuoteOperationOverride && !resolveCrmCountryCode(crmClientCountryId, catalogs.countries)"
              class="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
              <p class="text-sm font-black">País del cliente pendiente en CRM</p>
              <p class="text-xs font-semibold text-[var(--dh-text-muted)]">Seleccione el país real de esta cuenta para la cotización. No modifica la ficha de CRM y evita bloquear el avance a las siguientes pantallas.</p>
              <DhSelect v-model="pricingQuoteCountryOverrideId" data-required-field="clientCountry"
                :error="fieldError('clientCountry')" label="País del cliente para esta cotización *"
                :options="catalogs.countries.filter(country => /^[A-Z]{2}$/.test(resolveCrmCountryCode(country.id, catalogs.countries))).map(country => ({ value: country.id, label: displayValue(country) || country.label || country.id }))" />
              <p v-if="!catalogs.countries.some(country => /^[A-Z]{2}$/.test(resolveCrmCountryCode(country.id, catalogs.countries)))" role="alert" class="text-xs font-semibold text-amber-600">El catálogo de países de Config está vacío. Es necesario cargarlo para seleccionar el país del cliente.</p>
            </div>
            <div class="rounded-xl border border-[var(--dh-border)] px-3 py-2">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <p class="text-xs font-semibold text-[var(--dh-text-muted)]">
                  Operación: <strong class="text-[var(--dh-text)]">{{ direction || 'Por determinar' }}</strong>
                  <span class="ml-2">{{ pricingQuoteOperationOverride ? '(manual)' : '(automática)' }}</span>
                </p>
                <button v-if="!props.viewOnly" type="button"
                  class="text-xs font-bold text-[var(--dh-primary)] hover:underline"
                  :aria-expanded="showCommercialOperationControls"
                  @click="showCommercialOperationControls = !showCommercialOperationControls">
                  {{ showCommercialOperationControls ? 'Ocultar ajuste' : 'Cambiar operación' }}
                </button>
              </div>
              <div v-if="showCommercialOperationControls || (!direction && !props.viewOnly)" class="mt-3">
                <DhSelect v-model="pricingQuoteOperationOverride"
                  :disabled="props.viewOnly"
                  label="Importación / exportación"
                  data-required-field="clientCountry"
                  :options="[
                    { value: '', label: 'Automático según cliente y ruta' },
                    { value: 'Import', label: 'Importación' },
                    { value: 'Export', label: 'Exportación' },
                    { value: 'TransitDomestic', label: 'Tránsito / doméstico' },
                  ]" />
                <p class="mt-1 text-xs text-[var(--dh-text-muted)]">
                  La selección manual tiene prioridad; «Automático» restaura el cálculo por CRM y ruta.
                </p>
              </div>
            </div>
            <p v-if="form.clientId && form.originId && (form.podId || form.destinationId) && !direction"
              data-required-field="clientCountry" role="status" class="text-xs font-semibold text-amber-500">
              Faltan datos de país en CRM o Config. Seleccione manualmente la operación comercial para continuar.
            </p>

            <!-- Fila 2: buscadores de ubicación estilo freight search. CY = Container Yard; SD = Store Door. -->
            <div class="grid gap-4 md:grid-cols-3">
              <PricingLocationSearchSelect
                v-model="form.originId"
                data-required-field="originId" :error="fieldError('originId')"
                label="Origen (POL)"
                placeholder="Buscar puerto de origen"
                search-placeholder="Buscar puerto, ciudad o país…"
                terminal-type="CY"
                :options="originOptions"
              />
              <PricingLocationSearchSelect
                v-if="!isEditing && (!sellerRequestMode || !sellerModificationSourceActive) && form.modality === 'Maritime' && shipmentModeForApi === 'Fcl'"
                :model-value="form.destinationId"
                :model-values="selectedPoeIds"
                multiple
                :show-chips="true"
                data-required-field="destinationId" :error="fieldError('destinationId')"
                label="Destinos (POE) · selección múltiple"
                placeholder="Buscar y seleccionar varios POE"
                search-placeholder="Buscar puerto, ciudad o país…"
                terminal-type="CY"
                :options="destinationOptions"
                @update:model-values="setSelectedPoeIds"
              />
              <PricingLocationSearchSelect
                v-else
                v-model="form.destinationId"
                data-required-field="destinationId" :error="fieldError('destinationId')"
                label="Destino (POE)"
                placeholder="Buscar puerto de salida"
                search-placeholder="Buscar puerto, ciudad o país…"
                terminal-type="CY"
                :options="destinationOptions"
              />
              <PricingLocationSearchSelect
                v-model="form.podId"
                label="POD"
                placeholder="Buscar destino final"
                search-placeholder="Buscar destino, ciudad o región…"
                terminal-type="SD"
                :optional="true"
                :options="podOptions"
              />

              <div v-if="!isEditing && (!sellerRequestMode || !sellerModificationSourceActive) && form.modality === 'Maritime' && shipmentModeForApi === 'Fcl'" class="md:col-span-3 rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-3.5 md:p-4">
                <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div class="flex min-w-0 items-center gap-3">
                    <span class="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--dh-primary-rgb)/0.10)] text-[var(--dh-primary)]"><Waypoints class="h-5 w-5" /></span>
                    <div>
                      <h3 class="text-sm font-black text-[var(--dh-text)]">Destinos de la cotización</h3>
                      <p class="mt-0.5 text-xs font-medium text-[var(--dh-text-muted)]">{{ sellerRequestMode ? 'Agregue todos los POE que Pricing debe cotizar. Cada destino se trabajará por separado.' : 'Agregue todos los POE. Cada uno tendrá sus navieras, fletes y costos separados.' }}</p>
                    </div>
                  </div>
                  <span class="rounded-full border border-[var(--dh-border)] px-3 py-1 text-xs font-black text-[var(--dh-text)]">
                    {{ selectedPoeIds.length }} {{ selectedPoeIds.length === 1 ? 'destino' : 'destinos' }}
                  </span>
                </div>
                <div v-if="selectedPoeIds.length" class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-label="Lista de POE seleccionados">
                  <div
                    v-for="(poeId, index) in selectedPoeIds"
                    :key="poeId"
                    class="flex min-w-0 items-center gap-1 rounded-2xl border p-1.5 transition-colors"
                    :class="form.destinationId === poeId ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.08)]' : 'border-[var(--dh-border)] bg-[var(--dh-input)]'"
                  >
                    <button
                      type="button"
                      class="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left"
                      :aria-pressed="form.destinationId === poeId"
                      @click="activatePoeRoute(poeId)"
                    >
                      <span class="grid h-7 w-7 shrink-0 place-items-center rounded-xl border border-[var(--dh-border)] text-[10px] font-black text-[var(--dh-text-muted)]">{{ String(index + 1).padStart(2, '0') }}</span>
                      <span class="min-w-0 truncate text-xs font-bold text-[var(--dh-text)]">{{ displayValue(findById(catalogs.poe, poeId)) || poeId }}</span>
                      <Check v-if="form.destinationId === poeId" class="ml-auto h-3.5 w-3.5 shrink-0 text-[var(--dh-primary)]" />
                    </button>
                    <button
                      type="button"
                      class="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-[var(--dh-text-muted)] hover:bg-red-500/10 hover:text-red-500"
                      :aria-label="`Eliminar ${displayValue(findById(catalogs.poe, poeId)) || poeId} de la cotización`"
                      @click="setSelectedPoeIds(selectedPoeIds.filter((id) => id !== poeId))"
                    ><X class="h-4 w-4" /></button>
                  </div>
                </div>
                <p v-else class="rounded-xl border border-dashed border-[var(--dh-border-strong)] px-4 py-4 text-center text-xs font-semibold text-[var(--dh-text-muted)]">
                  Busque y agregue un POE arriba para empezar a crear sus alternativas.
                </p>
              </div>
            </div>

            <!-- Fila 3: tamaño, tipo y cantidad del equipo. -->
            <div class="grid gap-4 md:grid-cols-3">
              <DhSelect
                v-if="equipmentHasSizes"
                v-model="form.equipmentSize"
                data-required-field="equipmentSize" :error="fieldError('equipmentSize')"
                :label="form.modality === 'Land' ? 'Tamaño de furgón' : 'Tamaño de equipo'"
                :placeholder="form.modality === 'Land' ? 'Seleccione tamaño de furgón' : 'Seleccione tamaño'"
                :options="equipmentSizeOptions"
              />
              <DhSelect
                v-model="form.equipmentType"
                data-required-field="equipmentType" :error="fieldError('equipmentType')"
                :label="form.modality === 'Air' ? 'Equipo aéreo (opcional)' : form.modality === 'Land' ? 'Tipo de furgón' : 'Tipo de equipo'"
                :placeholder="form.modality === 'Air' ? '' : form.modality === 'Land' ? 'Seleccione furgón' : equipmentHasSizes ? 'Seleccione tipo' : 'Seleccione equipo'"
                :disabled="equipmentHasSizes && !form.equipmentSize"
                :options="form.modality === 'Air' ? [{ value: '', label: 'Sin equipo' }, ...equipmentTypeOptions] : equipmentTypeOptions"
              />
              <DhInput v-if="form.modality !== 'Air' || selectedEquipment" v-model.number="form.equipmentQuantity" data-required-field="equipmentQuantity" :error="fieldError('equipmentQuantity')" type="number" min="1" :label="form.modality === 'Land' ? 'Cantidad de unidades' : 'Cantidad de equipo'" />
            </div>

            <!-- Fila 4: Incoterm y fecha de carga lista. -->
            <div class="grid gap-4 md:grid-cols-2">
              <DhSelect v-model="form.incotermId" data-required-field="incotermId" :error="fieldError('incotermId')" label="Incoterm" placeholder="Seleccione Incoterm" :options="incotermOptions" />
              <DhSelect
                v-if="sellerRequestMode && selectedIncotermCode !== 'EXW'"
                v-model="form.cargoCondition"
                data-required-field="cargoCondition" :error="fieldError('cargoCondition')"
                label="Condición de carga (obligatoria)"
                placeholder="Seleccione carga fiscal o nacionalizada"
                :options="pickupCargoConditionOptions"
              />
              <DhInput v-model="form.loadDate" data-required-field="loadDate" :error="fieldError('loadDate')" type="date" :label="form.rateType === 'Tariff' ? 'Vigente desde' : 'Vigente desde / carga lista'" />
              <DhInput v-model="form.validTo" type="date" :label="form.rateType === 'Tariff' ? 'Vigente hasta del tarifario' : 'Vigente hasta'" />
            </div>

            <div v-if="form.incotermId && (incotermRoute || maritimeIncotermIncompatible)" data-incoterm-route-panel :data-selected-term="selectedIncotermCode" :data-modality="form.modality" :data-shipment-mode="shipmentModeForApi" class="space-y-3 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 md:p-4 text-xs">
              <div v-if="incotermRoute" data-incoterm-route="ready" :data-term="incotermRoute.term" :data-operation="operationType" class="space-y-3" role="group" :aria-label="'Incoterm ' + incotermRoute.term">
                <div class="flex flex-wrap items-center gap-2">
                  <DhBadge :label="incotermRoute.term" variant="primary" />
                  <h3 class="text-sm font-black text-[var(--dh-text)]">{{ incotermRoute.name }} · Incoterms 2020</h3>
                  <span class="ml-auto font-semibold text-[var(--dh-text-soft)]">{{ operationType === 'Import' ? 'Importador · comprador' : operationType === 'Export' ? 'Exportador · vendedor' : 'Perspectiva por definir' }}</span>
                </div>
                <div class="overflow-x-auto pb-2" tabindex="0" aria-label="Recorrido logístico; deslice para ver todos los puntos">
                  <div class="min-w-[720px] py-2">
                    <div class="flex items-center">
                      <div v-for="(node, index) in incotermRoute.nodes" :key="node.key" :data-route-node="node.key" :data-route-active="incotermRouteNodeActive(index, incotermRoute.costIndex, operationType)" class="flex flex-1 justify-center transition-colors" :class="incotermRouteNodeActive(index, incotermRoute.costIndex, operationType) ? 'text-[var(--dh-primary)]' : 'text-[var(--dh-text-soft)] opacity-50'" :style="incotermRouteNodeActive(index, incotermRoute.costIndex, operationType) ? { filter: 'drop-shadow(0 0 4px color-mix(in srgb, var(--dh-primary) 55%, transparent))' } : undefined" aria-hidden="true">
                        <Factory v-if="node.icon === 'factory'" class="h-8 w-8" />
                        <Package v-else-if="node.icon === 'package'" class="h-8 w-8" />
                        <Warehouse v-else-if="node.icon === 'warehouse'" class="h-8 w-8" />
                        <Anchor v-else-if="node.icon === 'port'" class="h-8 w-8" />
                        <Ship v-else-if="node.icon === 'ship'" class="h-8 w-8" />
                        <Plane v-else-if="node.icon === 'plane'" class="h-8 w-8" />
                        <Truck v-else class="h-8 w-8" />
                        <Truck v-if="node.key === 'freight' && form.modality === 'Multimodal'" class="ml-1 h-6 w-6" />
                      </div>
                    </div>
                    <svg data-incoterm-route-svg class="block w-full" width="100%" height="42" viewBox="0 0 1000 42" preserveAspectRatio="none" role="img" :aria-label="'Distribución de responsabilidades y transferencia de riesgo: ' + incotermRoute.term">
                      <title>Alcance del Incoterm {{ incotermRoute.term }}</title>
                      <line v-for="(_, index) in incotermRoute.nodes.slice(0, -1)" :key="index"
                        :x1="1000 * (index + 0.5) / incotermRoute.nodes.length"
                        :x2="1000 * (index + 1.5) / incotermRoute.nodes.length"
                        y1="21" y2="21" stroke-width="9" stroke-linecap="butt"
                        :data-party="index < incotermRoute.costIndex ? 'seller' : 'buyer'"
                        :stroke="index < incotermRoute.costIndex ? 'var(--color-blue-500, #3b82f6)' : 'var(--color-red-500, #ef4444)'"
                        :stroke-opacity="index < incotermRoute.costIndex ? (operationType === 'Import' ? 0.48 : 1) : (operationType === 'Export' ? 0.48 : 1)"
                        :style="(operationType === 'Import' && index >= incotermRoute.costIndex) || (operationType === 'Export' && index < incotermRoute.costIndex) ? { filter: index < incotermRoute.costIndex ? 'drop-shadow(0 0 4px var(--color-blue-500, #3b82f6))' : 'drop-shadow(0 0 4px var(--color-red-500, #ef4444))' } : undefined" />
                      <circle v-for="(node, index) in incotermRoute.nodes" :key="node.key"
                        :cx="1000 * (index + 0.5) / incotermRoute.nodes.length" cy="21" r="5"
                        fill="var(--dh-card-solid)" :stroke="incotermRouteNodeActive(index, incotermRoute.costIndex, operationType) ? 'var(--dh-primary)' : 'var(--dh-text-soft)'" :stroke-opacity="incotermRouteNodeActive(index, incotermRoute.costIndex, operationType) ? 1 : 0.55" stroke-width="1.5" />
                      <g data-risk-marker :transform="'translate(' + (1000 * (incotermRoute.riskIndex + 0.5) / incotermRoute.nodes.length) + ' 21)'">
                        <circle r="12" fill="var(--color-amber-400, #fbbf24)" stroke="var(--dh-card-solid)" stroke-width="2" />
                        <text x="0" y="5" text-anchor="middle" font-size="15" font-weight="800" fill="#18181b">!</text>
                      </g>
                    </svg>
                    <div class="flex items-start">
                      <p v-for="node in incotermRoute.nodes" :key="node.key" class="min-w-0 flex-1 px-1 text-center text-[11px] font-semibold leading-tight text-[var(--dh-text-soft)]">{{ node.label }}</p>
                    </div>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-[var(--dh-text-soft)]">
                  <span class="inline-flex items-center gap-1.5 font-semibold"><span class="h-1.5 w-6 rounded-full bg-blue-500" aria-hidden="true" /> Vendedor / exportador</span>
                  <span class="inline-flex items-center gap-1.5 font-semibold"><span class="h-1.5 w-6 rounded-full bg-red-500" aria-hidden="true" /> Comprador / importador</span>
                  <span class="inline-flex items-center gap-1.5"><TriangleAlert class="h-4 w-4 text-amber-500" aria-hidden="true" /> Transferencia de riesgo</span>
                </div>
                <p class="font-semibold leading-relaxed text-[var(--dh-text)]">{{ incotermRoute.description }}</p>
              </div>
              <p v-else-if="maritimeIncotermIncompatible" role="alert" class="text-xs font-semibold text-amber-600">
                Este Incoterm es exclusivo del transporte marítimo. Seleccione uno válido para esta modalidad.
              </p>
            </div>
            <PricingCrystalMultiSelect
              v-model="form.serviceIds"
              data-required-field="serviceIds" :error="fieldError('serviceIds')"
              label="Servicios"
              placeholder="Seleccione servicios"
              search-placeholder="Buscar servicio..."
              :options="serviceOptions"
            />
            <PricingInlandServiceLocation
              v-if="inlandPickupServiceSelected"
              v-model="form.inlandPickupLocation"
              v-model:locations="form.inlandPickupLocations"
              @update:locations="syncExwPickupFromService"
              :optional-cargo-condition="selectedIncotermCode === 'EXW' && !sellerRequestMode"
              :operation-type="operationType"
              :incoterm-code="selectedIncotermCode"
              data-required-field="inlandPickupLocation" :error="fieldError('inlandPickupLocation')"
              kind="pickup"
            />
            <PricingInlandServiceLocation
              v-if="inlandDeliveryServiceSelected"
              v-model="form.inlandDeliveryLocation"
              v-model:locations="form.inlandDeliveryLocations"
              :operation-type="operationType"
              :incoterm-code="selectedIncotermCode"
              data-required-field="inlandDeliveryLocation" :error="fieldError('inlandDeliveryLocation')"
              kind="delivery"
            />
            <div v-if="storageServiceSelected" class="mt-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
              <DhInput v-model.number="form.storageDays" type="number" min="1" step="1"
                label="Días de almacenaje fiscal" placeholder="Ingrese los días en almacén" />
              <p class="mt-2 text-xs text-[var(--dh-text-muted)]">
                Ingrese los días de almacenamiento para calcular los costos y recargos asociados.
                {{ form.modality === 'Air' ? 'Días de almacenaje fiscal de la carga.' : 'Estos días son independientes de los días libres de naviera.' }}
              </p>
            </div>
          </div>

          <div v-if="showFcaWarehouseEditor" class="crystal-soft space-y-4 p-4 md:p-5">
            <div>
              <p class="font-black">{{ selectedIncotermCode === 'EXW' ? 'Lugar de recolección EXW' : 'WHS de entrega FCA' }}</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                {{ selectedIncotermCode === 'EXW'
                  ? 'Escriba la dirección y presione Agregar recolecta. Ubicarla en el mapa es opcional y ayuda a buscar terminales cercanas.'
                  : 'Seleccione uno de los WHS globales configurados. Su ubicación se refleja en el mapa.' }}
              </p>
            </div>

            <PricingLocationSearchSelect
              v-if="selectedIncotermCode === 'FCA' && warehouseOptions.length"
              v-model="form.warehouseId"
              data-required-field="warehouseId" :error="fieldError('warehouseId')"
              label="WHS global"
              @open="refreshWarehouseCatalog"
              placeholder="Buscar o seleccionar WHS"
              search-placeholder="Buscar WHS, país, ciudad, código o iniciales…"
              terminal-type="WHS"
              :options="warehouseOptions"
            />
            <div
              v-else-if="selectedIncotermCode === 'FCA'"
              class="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs font-bold text-[var(--dh-text-soft)]"
            >
              No hay WHS cargados todavía en Config. Puede indicar una dirección temporal mientras se completa el catálogo “WHS globales”.
            </div>

            <div v-if="selectedIncotermCode === 'FCA' && selectedWarehouse" class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 text-xs font-semibold text-[var(--dh-text-soft)]">
              <div class="flex flex-col gap-4 sm:flex-row sm:items-stretch">
                <DhStorageImage
                  v-if="metadata(selectedWarehouse)?.imageStorageId"
                  :file-id="metadata(selectedWarehouse)?.imageStorageId"
                  :alt="`Imagen de ${selectedWarehouse.label || displayValue(selectedWarehouse)}`"
                  class="h-28 w-28 shrink-0 self-start sm:h-32 sm:w-32"
                />
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-black text-[var(--dh-text)]">{{ selectedWarehouse.label || displayValue(selectedWarehouse) }}</p>
                  <p class="mt-2"><strong>Dirección:</strong> {{ warehouseAddress(selectedWarehouse) || 'Sin dirección' }}</p>
                  <p v-if="metadata(selectedWarehouse)?.schedule" class="mt-1"><strong>Horario:</strong> {{ metadata(selectedWarehouse)?.schedule }}</p>
                  <p v-if="form.shipmentMode !== 'FCL' && selectedWarehouseContactNames" class="mt-1"><strong>Contactos:</strong> {{ selectedWarehouseContactNames }}</p>
                  <p v-if="form.shipmentMode !== 'FCL' && selectedWarehouseContactEmails" class="mt-1 break-words"><strong>Email:</strong> {{ selectedWarehouseContactEmails }}</p>
                  <p v-if="form.shipmentMode !== 'FCL' && selectedWarehouseContactPhones" class="mt-1"><strong>Teléfono:</strong> {{ selectedWarehouseContactPhones }}</p>
                  <p v-if="metadataNumber(selectedWarehouse, 'latitude', 'lat') != null && metadataNumber(selectedWarehouse, 'longitude', 'lng') != null" class="mt-1">
                    <strong>Ubicación:</strong>
                    {{ metadataNumber(selectedWarehouse, 'latitude', 'lat')?.toFixed(6) }},
                    {{ metadataNumber(selectedWarehouse, 'longitude', 'lng')?.toFixed(6) }}
                  </p>
                </div>
              </div>
            </div>
            <DhButton v-if="selectedIncotermCode === 'FCA'" variant="ghost" @click="router.push({ name: 'config-catalogs', query: { search: 'pricing-warehouses' } })">Administrar / crear WHS en Config</DhButton>

            <DhSelect
              v-if="selectedIncotermCode === 'EXW'"
              v-model="pickupCargoCondition"
              data-required-field="pickupCargoCondition" :error="fieldError('pickupCargoCondition')"
              :label="sellerRequestMode ? 'Tipo de carga en esta recolecta (obligatorio)' : 'Tipo de carga en esta recolecta (opcional)'"
              :options="pickupCargoConditionOptions"
              :placeholder="sellerRequestMode ? 'Seleccione carga fiscal o nacionalizada' : 'Sin clasificar / seleccione solo si aplica'"
            />

            <DhInput
              v-model="form.pickupAddress"
              data-required-field="pickupAddress" :error="fieldError('pickupAddress')"
              :label="selectedIncotermCode === 'EXW' ? 'Dirección de recolección' : 'Dirección del WHS'"
              placeholder="Ciudad, provincia/estado y país"
              :disabled="selectedIncotermCode === 'FCA' && warehouseOptions.length > 0"
            />

            <div v-if="selectedIncotermCode === 'EXW'" class="flex flex-wrap items-center gap-3">
              <DhButton
                :disabled="!form.pickupAddress.trim() || (sellerRequestMode && !pickupCargoCondition)"
                @click="savePickupLocation"
              >
                {{ editingPickupIndex == null ? 'Agregar recolecta' : 'Actualizar recolecta' }}
              </DhButton>
              <p class="text-xs font-semibold text-[var(--dh-text-muted)]">
                Agregar la recolecta es obligatorio para continuar.
              </p>
            </div>

            <div class="space-y-3 rounded-2xl border border-dashed border-[var(--dh-border)] bg-[var(--dh-card)] p-4 md:p-5">
              <div class="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p class="text-sm font-black">Ubicación en mapa (opcional)</p>
                  <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                    {{ selectedIncotermCode === 'EXW'
                      ? 'No es necesario usar el mapa para agregar la recolecta. Úselo solamente si desea precisar el punto.'
                      : 'La selección del WHS no requiere usar el mapa. Es solamente una referencia.' }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <DhButton
                    variant="secondary"
                    :disabled="locatingPickup || !form.pickupAddress.trim()"
                    @click="geocodePickupAddress(selectedIncotermCode === 'EXW')"
                  >
                    <Waypoints class="h-4 w-4" /> {{ locatingPickup ? 'Ubicando…' : 'Ubicar en mapa (opcional)' }}
                  </DhButton>
                  <DhButton
                    v-if="selectedIncotermCode === 'EXW'"
                    variant="ghost"
                    :disabled="locatingPickup"
                    @click="useCurrentLocation"
                  >
                    Usar mi ubicación
                  </DhButton>
                </div>
              </div>

              <PricingInteractiveOsmMap
                v-if="selectedIncotermCode === 'EXW'"
                :latitude="form.pickupLatitude"
                :longitude="form.pickupLongitude"
                :markers="nearestPortMapMarkers"
                :fit-markers="nearestPortMapMarkers.length > 0"
                :interactive-selection="true"
                :initial-zoom="11"
                :selection-zoom="13"
                hint="Opcional: toque el mapa para fijar el punto exacto de recolección. Los puertos encontrados se muestran como marcadores."
                @select-point="selectPickupFromMap"
              />
              <PricingInteractiveOsmMap
                v-else
                :latitude="form.pickupLatitude"
                :longitude="form.pickupLongitude"
                :markers="warehouseMapMarkers"
                :interactive-selection="false"
                :fit-markers="!form.warehouseId"
                :initial-zoom="3"
                :selection-zoom="10"
                hint="Los marcadores corresponden a los WHS globales configurados en Dhole. Al seleccionar uno, el mapa se centra en ese WHS."
                @select-marker="selectWarehouseFromMap"
              />
              <p
                v-if="selectedIncotermCode === 'FCA' && warehouseOptions.length > warehouseMapMarkers.length"
                class="text-[11px] font-bold text-amber-600"
              >
                Algunos WHS no tienen ubicación exacta configurada. Siguen disponibles en la lista, pero no se colocan en el mapa sin coordenadas.
              </p>
              <p v-if="pickupCoordinates" class="text-[11px] font-bold text-[var(--dh-text-muted)]">
                Coordenadas: {{ pickupCoordinates.latitude.toFixed(6) }}, {{ pickupCoordinates.longitude.toFixed(6) }}
              </p>
            </div>

            <div v-if="selectedIncotermCode === 'EXW'" class="space-y-2">
              <div
                v-for="(pickup, index) in pickupLocations"
                :key="`${index}:${pickup.address}`"
                class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3"
              >
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <strong class="text-sm">Recolecta {{ index + 1 }}</strong>
                      <DhBadge variant="primary">{{ pickupCargoConditionLabel(pickup.cargoCondition) }}</DhBadge>
                    </div>
                    <p class="mt-1 break-words text-xs font-semibold text-[var(--dh-text-soft)]">{{ pickup.address }}</p>
                    <p v-if="pickup.latitude != null && pickup.longitude != null" class="mt-1 text-[10px] font-bold text-[var(--dh-text-muted)]">
                      {{ Number(pickup.latitude).toFixed(6) }}, {{ Number(pickup.longitude).toFixed(6) }}
                    </p>
                  </div>
                  <div class="flex gap-2">
                    <button type="button" class="text-xs font-black text-[var(--dh-primary)]" @click="editPickupLocation(index)">Editar</button>
                    <button type="button" class="text-xs font-black text-red-500" @click="removePickupLocation(index)">Eliminar</button>
                  </div>
                </div>
              </div>
              <p v-if="!pickupLocations.length" :class="isInvalid('pickupAddress') ? 'text-red-500' : 'text-amber-600'" class="text-[11px] font-bold">
                Agregue al menos una recolecta con dirección para continuar. Marcarla en el mapa es opcional.
              </p>
            </div>



            <a
              class="inline-flex min-h-11 touch-manipulation items-center font-black text-[var(--dh-primary)]"
              :href="pickupCoordinates
                ? `https://www.openstreetmap.org/?mlat=${pickupCoordinates.latitude}&mlon=${pickupCoordinates.longitude}#map=12/${pickupCoordinates.latitude}/${pickupCoordinates.longitude}`
                : `https://www.openstreetmap.org/search?query=${encodeURIComponent(form.pickupAddress)}`"
              target="_blank"
              rel="noopener noreferrer"
            >Abrir ubicación en OpenStreetMap</a>
          </div>

            <div v-if="selectedIncotermCode === 'EXW'" class="crystal-soft space-y-3 p-4 md:p-5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="text-sm font-black">{{ nearbyOriginCopy.title }}</p>
                  <p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ nearbyOriginCopy.description }}</p>
                </div>
                <DhButton
                  variant="secondary"
                  :disabled="recommendingPorts || primaryExwPickup?.latitude == null || primaryExwPickup?.longitude == null"
                  @click="recommendNearestPorts"
                >
                  <Sparkles class="h-4 w-4" /> {{ recommendingPorts ? 'Analizando…' : nearbyOriginCopy.action }}
                </DhButton>
              </div>

              <div v-if="nearestPortRecommendations.length" class="grid gap-2 md:grid-cols-3">
                <button
                  v-for="recommendation in nearestPortRecommendations"
                  :key="recommendation.key"
                  type="button"
                  class="min-h-24 rounded-2xl border p-3 text-left transition"
                  :class="recommendation.polId && form.originId === recommendation.polId
                    ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.10)]'
                    : 'border-[var(--dh-border)] bg-[var(--dh-card)] hover:border-[rgb(var(--dh-primary-rgb)/0.35)]'"
                  :disabled="!recommendation.polId"
                  @click="recommendation.polId && selectRecommendedPort(recommendation.polId)"
                >
                  <span class="flex flex-wrap items-center justify-between gap-2">
                    <span class="block text-sm font-black">{{ recommendation.name }}</span>
                    <DhBadge :variant="recommendation.polId && form.originId === recommendation.polId ? 'success' : recommendation.polId ? 'primary' : 'neutral'">
                      {{ recommendation.polId && form.originId === recommendation.polId
                        ? 'POL actual'
                        : recommendation.polId
                          ? 'Cambiar POL'
                          : nearbyOriginCopy.badge }}
                    </DhBadge>
                  </span>
                  <span v-if="recommendation.distanceKm != null" class="mt-2 block text-xs font-black text-[var(--dh-primary)]">
                    {{ recommendation.distanceKm.toFixed(1) }} km desde la recolección
                  </span>
                  <span class="mt-1 block text-xs font-semibold leading-relaxed text-[var(--dh-text-muted)]">{{ recommendation.reason }}</span>
                  <span v-if="!recommendation.polId" class="mt-2 block text-[11px] font-bold text-[var(--dh-text-muted)]">
                    No está en el catálogo de orígenes (POL); se muestra porque sí está dentro del radio geográfico y corresponde a la modalidad seleccionada.
                  </span>
                </button>
              </div>
            </div>

          <div v-if="selectedEquipment || direction" class="crystal-route-summary">
            <div>
              <span class="block text-[10px] font-black uppercase tracking-[0.16em] text-[var(--dh-text-muted)]">Operación</span>
              <strong class="mt-1 block text-sm">{{ direction || 'Por determinar' }}</strong>
            </div>
            <div v-if="selectedEquipment">
              <span class="block text-[10px] font-black uppercase tracking-[0.16em] text-[var(--dh-text-muted)]">{{ form.modality === 'Land' ? 'Furgón' : 'Equipo' }}</span>
              <strong class="mt-1 block text-sm">{{ displayValue(selectedEquipment) }}</strong>
            </div>
            <div>
              <span class="block text-[10px] font-black uppercase tracking-[0.16em] text-[var(--dh-text-muted)]">Servicios</span>
              <strong class="mt-1 block text-sm">{{ selectedServices.length }}</strong>
            </div>
          </div>
        </div>

        <div v-else-if="step === 5" class="space-y-6">
          <div v-if="props.rateRequestId && form.clientId && !pricingQuoteOperationOverride && !resolveCrmCountryCode(crmClientCountryId, catalogs.countries)"
            class="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
            <p class="text-sm font-black">País del cliente pendiente en CRM</p>
            <p class="text-xs font-semibold text-[var(--dh-text-muted)]">
              La solicitud de Ventas no incluye un país del cliente válido. Seleccione el país real para determinar Importación, Exportación o Tránsito en esta cotización. No modifica la ficha del CRM.
            </p>
            <DhSelect v-model="pricingQuoteCountryOverrideId"
              data-required-field="clientCountry"
              :error="fieldError('clientCountry')"
              label="País del cliente para esta cotización *"
              :options="catalogs.countries.filter(country => /^[A-Z]{2}$/.test(resolveCrmCountryCode(country.id, catalogs.countries))).map(country => ({ value: country.id, label: displayValue(country) || country.label || country.id }))" />
            <p v-if="pricingQuoteCountryOverrideId && !direction" class="text-xs font-semibold text-amber-700 dark:text-amber-300">
              No se identificó el país del origen o destino de la ruta. Revise POL, POE o POD.
            </p>
          </div>
          <div v-if="props.rateRequestId && form.clientId" class="crystal-soft space-y-2 p-4">
            <DhSelect v-model="pricingQuoteOperationOverride"
              label="Operación comercial de la solicitud"
              :options="[
                { value: '', label: 'Automática según el cliente y la ruta' },
                { value: 'Import', label: 'Importación' },
                { value: 'Export', label: 'Exportación' },
                { value: 'TransitDomestic', label: 'Tránsito / doméstico' },
              ]" />
            <p v-if="!direction" role="status" class="text-xs font-semibold text-amber-500">
              Para continuar sin país confirmado en CRM o Config, seleccione Importación o Exportación manualmente.
            </p>
          </div>
          <div>
            <p class="crystal-kicker">Pantalla 5</p>
            <p v-if="multiCarrierSelectionMode" class="mt-1 text-xs font-black text-[var(--dh-primary)]">POE {{ currentPoeIndex + 1 }} de {{ selectedPoeIds.length }} · {{ displayValue(selectedDestination) }}</p>
            <h2 class="crystal-title">Tarifas pre-aprobadas disponibles</h2>
            <p class="crystal-description">La búsqueda usa POL, POE, equipo y fecha de carga; el POD se toma en cuenta únicamente cuando se selecciona.</p>
            <p v-if="multiCarrierSelectionMode" class="mt-2 text-sm font-semibold text-[var(--dh-text-muted)]">Marca todas las tarifas cargadas que desees y, solo si hace falta, añade opciones manuales. Después continúa al siguiente POE.</p>
          </div>




          <div class="order-1 space-y-4">
          <div v-if="loadingRates" class="py-14 text-center text-sm font-semibold text-[var(--dh-text-muted)]">Buscando tarifas vigentes…</div>

          <template v-else-if="availableRates.length">
            <div class="grid gap-4 lg:grid-cols-2">
              <button
                v-for="rate in sortedAvailableRates"
                :key="rate.id"
                type="button"
                class="crystal-rate-card"
                :class="[form.selectedImportRateId === rate.id ? 'crystal-rate-card--active' : '', isInvalid('selectedImportRateId') ? 'ring-2 ring-red-500/30' : '']"
                @click="chooseRate(rate)"
              >
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <p class="font-black">{{ rate.carrier }}</p>
                    <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                      {{ rate.pol }} → {{ rate.poe || rate.pod }} · {{ rate.containerType }}
                    </p>
                  </div>
                  <DhBadge :variant="rate.status === 'PreAuthorized' ? 'warning' : 'success'">{{ rate.status === 'PreAuthorized' ? 'Preautorizada' : 'Preaprobada' }}</DhBadge>
                </div>
                <p class="mt-5 text-2xl font-black">{{ formatMoney(rate.freight, displayValue(findById(catalogs.currencies, rate.currencyId)) || rate.currency || 'USD') }}</p>
                <div class="crystal-validity">
        <div class="crystal-validity-range">
          <span>Vigencia</span>
          <strong>{{ formatDate(rate.validFrom) }} – {{ formatDate(rate.validTo) }}</strong>
        </div>
        <div class="crystal-validity-days" :class="`crystal-validity-days--${validityTone(rate.validTo)}`">
          <strong>{{ remainingValidityDays(rate.validTo) }}</strong>
          <span>días restantes</span>
        </div>
      </div>
                <p v-if="rate.spaceComment" class="mt-3 rounded-xl border border-[var(--dh-border)] px-3 py-2 text-left text-xs font-semibold text-[var(--dh-text-muted)]">
                  Comentario: {{ rate.spaceComment }}
                </p>
                <p class="mt-3 text-left text-xs font-black" :class="rate.freeDays > 0 ? 'text-emerald-600' : 'text-amber-600'">
                  {{ rate.freeDays > 0 ? `Incluye ${rate.freeDays} días libres` : 'No incluye días libres; deberá ingresarlos en Proveedor' }}
                </p>
                <p class="mt-3 text-left text-[11px] font-bold text-[var(--dh-text-muted)]">
                  Fuente: {{ importSourceTitle(rate) }}
                </p>
                <span class="mt-1 inline-flex items-center gap-1 text-xs font-black text-[var(--dh-primary)] hover:underline" role="link" tabindex="0" @click.stop="openImportSource(rate)" @keyup.enter.stop="openImportSource(rate)">
                  <ExternalLink class="h-3.5 w-3.5" /> Ver correo / fuente de la tarifa
                </span>
              </button>
            </div>
            <div v-if="!multiCarrierSelectionMode">
            <div class="flex justify-end">
              <DhButton variant="secondary" @click="continueManual">Continuar de manera manual</DhButton>
            </div>
            </div>
          </template>

          <div v-else class="crystal-empty p-9 text-center">
            <p class="text-lg font-black">{{ multiCarrierSelectionMode ? 'No hay tarifas preaprobadas para este POE' : 'No existen tarifas vigentes para esa ruta y equipo' }}</p>
            <p class="mt-2 text-sm text-[var(--dh-text-muted)]">{{ multiCarrierSelectionMode ? 'Puede añadir manualmente las navieras arriba y continuar con sus costos.' : 'Puede guardar la solicitud como Abierta para que Pricing la procese después, o continuar de manera manual.' }}</p>
            <div v-if="!multiCarrierSelectionMode" class="mt-5 flex flex-wrap justify-center gap-2">
              <DhButton :disabled="saving" @click="saveOpenRequest">{{ saving ? 'Guardando…' : 'Guardar solicitud abierta' }}</DhButton>
              <DhButton variant="secondary" @click="continueManual">Continuar de manera manual</DhButton>
            </div>
          </div>

          <div v-if="form.manualRate && availableRates.length && !multiCarrierSelectionMode" class="crystal-soft px-4 py-3 text-sm font-bold">
            Se usará captura manual en la siguiente pantalla.
          </div>
          </div>
          <details v-if="multiCarrierSelectionMode" class="order-2 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 md:p-5">
            <summary class="cursor-pointer text-sm font-black text-[var(--dh-text)]">Añadir naviera manual sin tarifa cargada <span class="ml-2 text-xs font-semibold text-[var(--dh-text-muted)]">Opcional</span></summary>
            <div class="mb-4 mt-4 flex flex-wrap items-start justify-between gap-3">
              <div class="flex min-w-0 items-start gap-3">
                <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--dh-primary-rgb)/0.10)] text-[var(--dh-primary)]"><Ship class="h-5 w-5" /></span>
                <div>
                  <h3 class="text-base font-black">Navieras para {{ displayValue(selectedDestination) || 'este POE' }}</h3>
                  <p class="mt-1 max-w-xl text-xs font-semibold leading-5 text-[var(--dh-text-muted)]">
                    Agregue aquí únicamente las navieras que quiera cotizar manualmente. Las opciones preaprobadas y preautorizadas están arriba.
                  </p>
                </div>
              </div>
              <span class="rounded-full bg-[rgb(var(--dh-primary-rgb)/0.10)] px-3 py-1.5 text-xs font-black text-[var(--dh-primary)]">{{ carrierRouteCount }} {{ carrierRouteCount === 1 ? 'alternativa' : 'alternativas' }}</span>
            </div>
            <div class="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(250px,1fr)]">
              <div class="min-w-0 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3.5">
                <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p class="text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Navieras disponibles</p>
                    <p class="mt-1 text-xs font-semibold text-[var(--dh-text)]">{{ currentPoeCarrierIds.length }} seleccionadas para este puerto</p>
                  </div>
                  <button
                    v-if="currentPoeCarrierIds.length"
                    type="button"
                    class="rounded-xl border border-[var(--dh-border)] px-3 py-1.5 text-xs font-bold text-[var(--dh-text-muted)] hover:text-[var(--dh-text)]"
                    @click="setCurrentPoeCarrierIds([])"
                  >Quitar todas</button>
                </div>
                <label class="mb-3 flex items-center gap-2 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-2.5">
                  <Search class="h-4 w-4 shrink-0 text-[var(--dh-text-muted)]" />
                  <input
                    v-model="manualCarrierSearch"
                    type="search"
                    class="min-w-0 w-full bg-transparent text-sm font-semibold text-[var(--dh-text)] outline-none"
                    placeholder="Buscar MSC, ONE, MAERSK u otra naviera"
                    aria-label="Buscar navieras para cotización manual"
                  />
                </label>
                <div v-if="carrierOptions.length" class="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2" role="group" aria-label="Navieras manuales disponibles">
                  <button
                    v-for="carrier in filteredManualCarrierOptions"
                    :key="carrier.value"
                    type="button"
                    class="flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors"
                    :class="currentPoeCarrierIds.includes(carrier.value) ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.12)] text-[var(--dh-text)]' : 'border-[var(--dh-border)] bg-[var(--dh-card)] text-[var(--dh-text)] hover:border-[var(--dh-primary)]/50'"
                    :aria-pressed="currentPoeCarrierIds.includes(carrier.value)"
                    @click="toggleManualCarrier(carrier.value)"
                  >
                    <span class="grid h-5 w-5 shrink-0 place-items-center rounded-md border"
                      :class="currentPoeCarrierIds.includes(carrier.value) ? 'border-[var(--dh-primary)] bg-[var(--dh-primary)] text-white' : 'border-[var(--dh-border)]'">
                      <Check v-if="currentPoeCarrierIds.includes(carrier.value)" class="h-3.5 w-3.5" />
                    </span>
                    <span class="min-w-0 flex-1 truncate text-sm font-bold">{{ carrier.label }}</span>
                  </button>
                  <p v-if="!filteredManualCarrierOptions.length" class="col-span-full py-4 text-center text-xs font-semibold text-[var(--dh-text-muted)]">No se encontraron navieras para esa búsqueda.</p>
                </div>
                <p v-else class="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-3 text-xs font-semibold text-amber-600">
                  No hay navieras configuradas. Agréguelas en Configuración → Catálogos → Navieras.
                </p>
                <p class="mt-3 text-[11px] font-semibold leading-relaxed text-[var(--dh-text-muted)]">
                  Puede añadir una opción manual aunque no exista tarifa vigente, o seleccionar una tarifa preaprobada o preautorizada arriba.
                </p>
              </div>
              <div class="rounded-2xl border border-[var(--dh-border)] p-3">
                <p class="mb-2 text-xs font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Cobertura de puertos</p>
                <div class="space-y-1.5">
                  <button
                    v-for="poeId in selectedPoeIds"
                    :key="poeId"
                    type="button"
                    :disabled="loadingRates"
                    class="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left text-xs font-bold hover:bg-[var(--dh-card-hover)] disabled:opacity-50"
                    @click="activatePoeRoute(poeId)"
                  >
                    <span class="min-w-0 truncate text-[var(--dh-text)]">{{ displayValue(findById(catalogs.poe, poeId)) || poeId }}</span>
                    <span class="shrink-0 rounded-full px-2 py-1 text-[10px] font-black" :class="(selectedCarriersByPoe[poeId] || []).length ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'">
                      {{ (selectedCarriersByPoe[poeId] || []).length ? (selectedCarriersByPoe[poeId] || []).length + ' naviera(s)' : 'Pendiente' }}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </details>

        </div>

        <div v-else-if="step === 6" class="space-y-6">
          <div>
            <p class="crystal-kicker">Pantalla 6</p>
            <h2 class="crystal-title">Proveedor y flete internacional</h2>
            <p class="crystal-description">{{ multiCarrierSelectionMode ? 'Configure el agente, moneda, costo y venta del flete para cada alternativa. Use «Siguiente naviera» para recorrerlas.' : 'Los selects muestran el Value configurado en Config.' }}</p>
          </div>

          <div v-if="multiCarrierSelectionMode" class="grid gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:grid-cols-3">
            <div>
              <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">POE de esta opción</p>
              <p class="mt-1 text-sm font-black text-[var(--dh-text)]">{{ displayValue(selectedDestination) || 'Sin seleccionar' }}</p>
            </div>
            <div>
              <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Naviera seleccionada en pantalla 5</p>
              <p class="mt-1 text-sm font-black text-[var(--dh-primary)]">{{ displayValue(findById(catalogs.carriers, form.carrierId)) || 'Sin seleccionar' }}</p>
            </div>
            <div>
              <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Modalidad de captura</p>
              <p class="mt-1 text-sm font-black text-[var(--dh-text)]">{{ form.selectedImportRateId ? 'Tarifa preaprobada o preautorizada' : 'Captura manual' }}</p>
            </div>
          </div>
          <div class="crystal-soft grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-3 md:p-5">
            <div data-required-field="agentId" :class="isInvalid('agentId') ? 'rounded-[18px] ring-2 ring-red-500/40' : ''">
            <DhSelect v-model="form.agentId" label="Agente" :options="agentOptions" />
              <p v-if="fieldError('agentId')" class="mt-1 text-xs font-bold text-red-500">{{ fieldError('agentId') }}</p>
            </div>
            <p v-if="form.originId && !agentOptions.length" class="text-xs font-semibold text-amber-500 md:col-span-2 xl:col-span-3">
              No hay agentes disponibles para este POL. Revise la metadata en Config &gt; Catálogos &gt; Agentes.
            </p>
            <div v-if="carrierRequiredForStepSix" data-required-field="carrierId" :class="isInvalid('carrierId') ? 'rounded-[18px] ring-2 ring-red-500/40' : ''">
            <div v-if="multiCarrierSelectionMode" class="flex items-center gap-2 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-3 text-sm font-black text-[var(--dh-text)]">
                <Ship class="h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
                {{ displayValue(findById(catalogs.carriers, form.carrierId)) || 'Seleccione naviera en pantalla 5' }}
              </div>
              <DhSelect v-else v-model="form.carrierId" label="Naviera / proveedor" :options="carrierOptions" />
              <p v-if="fieldError('carrierId')" class="mt-1 text-xs font-bold text-red-500">{{ fieldError('carrierId') }}</p>
            </div>
            <DhSelect v-model="form.currencyId" data-required-field="currencyId" :error="fieldError('currencyId')" label="Moneda" :options="currencyOptions" />
            <div data-required-field="freightCost" :class="isInvalid('freightCost') ? 'rounded-[18px] ring-2 ring-red-500/40' : ''">
            <DhInput v-model.number="form.freightCost" type="number" min="0" step="0.01" label="Flete internacional · costo" />
              <p v-if="fieldError('freightCost')" class="mt-1 text-xs font-bold text-red-500">{{ fieldError('freightCost') }}</p>
            </div>
            <div data-required-field="freightSale" :class="isInvalid('freightSale') ? 'rounded-[18px] ring-2 ring-red-500/40' : ''">
            <DhInput v-model.number="form.freightSale" type="number" min="0" step="0.01" label="Flete internacional · venta" />
              <p v-if="fieldError('freightSale')" class="mt-1 text-xs font-bold text-red-500">{{ fieldError('freightSale') }}</p>
            </div>
            <DhInput v-if="form.modality !== 'Air' && form.modality !== 'Land' && shipmentModeForApi !== 'Lcl'" v-model.number="form.freeDays" type="number" min="0" label="Días libres" :disabled="number(selectedImportRate?.freeDays) > 0" />
            <div v-else-if="form.modality !== 'Air' && form.modality !== 'Land'" class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-2 text-sm font-bold text-[var(--dh-text-muted)]"><span class="block text-[10px] font-black uppercase tracking-[0.12em]">Días libres</span><span class="mt-1 block text-[var(--dh-text)]">No aplica para LCL</span></div>
            <DhInput v-model.number="form.transitDays" type="number" min="0" label="Días de tránsito" />
          </div>
          <div v-if="form.modality !== 'Land'" class="mt-3 grid gap-4 md:grid-cols-2">
            <DhInput v-model="form.carrierRoute" :label="form.modality === 'Air' ? 'Ruta aérea / Aeropuertos de conexión' : 'Ruta de la naviera'" :placeholder="form.modality === 'Air' ? 'Ej. MIA → PTY → SJO' : 'Puertos de conexión o escalas de la naviera'" />
            <DhTextarea v-model="form.carrierComments" :label="form.modality === 'Air' ? 'Observaciones del transporte aéreo' : 'Comentarios de la naviera'" :placeholder="form.modality === 'Air' ? undefined : 'Observaciones, transbordos o condiciones de la naviera'" :rows="3" />
          </div>

          <div class="crystal-route-summary grid gap-3 md:grid-cols-4">
  <div class="crystal-metric crystal-metric--cost">
    <span class="block text-[10px] font-black uppercase tracking-[0.16em]">Costo</span>
    <strong class="mt-1 block text-sm">{{ formatMoney(providerCost, displayValue(selectedCurrency) || 'USD') }}</strong>
    <small v-if="providerAgentCost > 0">Incluye {{ formatMoney(providerAgentCost, displayValue(selectedCurrency) || 'USD') }} de agente</small>
  </div>
  <div class="crystal-metric crystal-metric--sale">
    <span class="block text-[10px] font-black uppercase tracking-[0.16em]">Venta</span>
    <strong class="mt-1 block text-sm">{{ formatMoney(providerSale, displayValue(selectedCurrency) || 'USD') }}</strong>
  </div>
  <div class="crystal-metric" :class="`crystal-metric--${financialTone(providerUtility)}`">
    <span class="block text-[10px] font-black uppercase tracking-[0.16em]">Utilidad</span>
    <strong class="mt-1 block text-sm">{{ formatMoney(providerUtility, displayValue(selectedCurrency) || 'USD') }}</strong>
  </div>
  <div class="crystal-metric" :class="`crystal-metric--${financialTone(providerMarginPercentage)}`">
    <span class="block text-[10px] font-black uppercase tracking-[0.16em]">Margen</span>
    <strong class="mt-1 block text-sm">{{ providerMarginPercentage.toFixed(2) }}%</strong>
  </div>
</div>
        </div>

        <div v-else-if="step === 4" class="space-y-6">
          <div>
            <p class="crystal-kicker">Pantalla 4</p>
            <h2 class="crystal-title">Descripción de carga y CABYS</h2>
          </div>

          <div class="crystal-soft space-y-4 p-4 md:p-5">
            <div class="flex flex-col gap-2 sm:flex-row">
              <div class="flex-1">
                <DhInput v-model="form.cabysSearch" label="Buscar CABYS de Hacienda" placeholder="Ej. repuestos, textiles, maquinaria…" @keyup.enter="searchCabys" />
              </div>
              <DhButton class="sm:mt-6" :disabled="loadingCabys" @click="searchCabys"><Search class="h-4 w-4" /> Buscar</DhButton>
            </div>

            <div v-if="cabysResults.length" class="max-h-52 overflow-auto rounded-[20px] border border-[var(--dh-border)] bg-[rgb(var(--dh-primary-rgb)/0.025)]">
              <button
                v-for="item in cabysResults"
                :key="item.code"
                type="button"
                class="flex w-full gap-3 border-b border-[var(--dh-border)] px-4 py-3 text-left last:border-b-0 hover:bg-[rgb(var(--dh-primary-rgb)/0.06)]"
                @click="chooseCabys(item)"
              >
                <span class="shrink-0 font-mono text-xs font-black">{{ item.code }}</span>
                <span class="text-sm font-semibold">{{ item.description }}</span>
              </button>
            </div>

            <div class="grid gap-4 md:grid-cols-2">
              <DhInput v-model="cargoDescriptionModel" label="Descripción de la carga (opcional)" />
              <DhInput v-model.number="form.cargoValue" type="number" min="0" step="0.01" label="Valor de la carga (si aplica)" />
              <DhInput v-if="!consolidatedCargoMode"
                v-model.number="form.cargoWeightKg" type="number" min="0" step="0.01"
                label="Peso total (kg) · para costos condicionados" />
              <DhInput v-if="storageServiceSelected"
                v-model.number="form.storageDays" type="number" min="1" step="1"
                label="Días de almacenaje fiscal"
                placeholder="Días efectivos en almacén" />
              <DhInput v-if="!consolidatedCargoMode" v-model.number="form.cargoPackages" type="number" min="0" step="1"
                label="Bultos declarados"
                placeholder="Cantidad de bultos" />
            </div>

            <div v-if="consolidatedCargoMode" class="space-y-4 rounded-[22px] border border-[rgb(var(--dh-primary-rgb)/0.22)] bg-[rgb(var(--dh-primary-rgb)/0.05)] p-4">
              <div>
                <p class="font-black">Medidas de la carga {{ shipmentModeForApi === 'Ltl' ? 'LTL' : 'LCL' }}</p>
                <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Ingrese las medidas de cada tarima en centímetros. El sistema multiplica por la cantidad de tarimas y compara volumen contra {{ shipmentModeForApi === 'Ltl' ? 'peso/330' : 'peso/500' }}.</p>
              </div>
              <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <DhInput v-model.number="form.cargoWeightKg" type="number" min="0" step="0.01" label="Peso total (kg)" />
                <DhInput v-model.number="form.cargoPallets" data-required-field="cargoPallets" :error="fieldError('cargoPallets')" type="number" min="1" step="1" label="Tarimas" />
                <DhInput v-model.number="form.cargoLengthCm" data-required-field="cargoLengthCm" :error="fieldError('cargoLengthCm')" type="number" min="0" step="0.01" label="Largo (cm)" />
                <DhInput v-model.number="form.cargoWidthCm" data-required-field="cargoWidthCm" :error="fieldError('cargoWidthCm')" type="number" min="0" step="0.01" label="Ancho (cm)" />
                <DhInput v-model.number="form.cargoHeightCm" data-required-field="cargoHeightCm" :error="fieldError('cargoHeightCm')" type="number" min="0" step="0.01" label="Alto (cm)" />
              </div>
              <div class="grid gap-3 sm:grid-cols-3">
                <div class="crystal-metric crystal-metric--neutral">
                  <span class="block text-[10px] font-black uppercase tracking-[0.12em]">CBM dimensional</span>
                  <strong class="mt-1 block text-base">{{ lclDimensionalCbm.toFixed(3) }} CBM</strong>
                </div>
                <div class="crystal-metric crystal-metric--neutral">
                  <span class="block text-[10px] font-black uppercase tracking-[0.12em]">Equivalente por peso</span>
                  <strong class="mt-1 block text-base">{{ lclWeightCbm.toFixed(3) }} CBM</strong>
                </div>
                <div class="crystal-metric crystal-metric--sale">
                  <span class="block text-[10px] font-black uppercase tracking-[0.12em]">CBM cobrable</span>
                  <strong class="mt-1 block text-base">{{ lclChargeableCbm.toFixed(3) }} CBM</strong>
                  <small>Mínimo facturable: 1 CBM</small>
                </div>
              </div>
              <p v-if="form.cargoPallets <= 0 || form.cargoLengthCm <= 0 || form.cargoWidthCm <= 0 || form.cargoHeightCm <= 0" class="text-xs font-bold text-amber-600">
                Complete tarimas, largo, ancho y alto para continuar.
              </p>
            </div>
            <DhCargoMeasurements v-if="consolidatedCargoMode && !operationsReviewId" class="col-span-full"
              v-model="cargoMeasurements" :automatic="effectiveCargoMeasurements" :disabled="viewOnly || saving" />
            <DhTextarea v-model="form.cargoObservations" label="Observaciones de la carga" :rows="4" class="col-span-full w-full" />
            <div v-if="shipmentModeForApi === 'Ltl'" class="grid gap-2 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 sm:grid-cols-2">
              <DhInput v-model.number="form.transitDays" type="number" min="0" step="1"
                label="Tiempo de tránsito LTL (días)" :disabled="viewOnly" />
              <p class="self-center text-xs font-semibold text-[var(--dh-text-muted)]">Ingrese los días de tránsito estimados. El valor se conserva al avanzar y se guarda en la tarifa.</p>
            </div>

            <p v-if="form.cabysCode" class="text-xs font-bold text-[var(--dh-text-muted)]">CABYS seleccionado: {{ form.cabysCode }}</p>
            <p v-if="form.cargoValue > 0" class="crystal-insurance-hint">
              Se mostrará Seguro de carga como opcional en Líneas con costo y venta calculados sobre el valor de la carga.
            </p>
          </div>

          <div class="crystal-soft space-y-3 p-4 md:p-5">
            <div>
              <p class="font-black">Documentos de respaldo de la solicitud</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Imágenes, PDF, Word y Excel quedan guardados en Storage y vinculados a esta solicitud.</p>
            </div>
            <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label v-for="category in supportCategories" :key="category.key" class="crystal-flag cursor-pointer">
                <FileUp class="h-4 w-4" />
                <span>{{ uploadingSupportKey === category.key ? 'Subiendo…' : category.label }}</span>
                <input class="hidden" type="file" :accept="supportAccept" :disabled="Boolean(uploadingSupportKey)" @change="uploadSupportDocument(category.key, category.label, $event)" />
              </label>
            </div>
            <div v-if="supportDocuments.length" class="grid gap-2 md:grid-cols-2">
              <div v-for="document in supportDocuments" :key="document.id" class="flex items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-2 text-xs">
                <div class="min-w-0"><p class="font-black">{{ document.categoryLabel }}</p><p class="truncate text-[var(--dh-text-muted)]">{{ document.fileName }}</p></div>
                <button type="button" class="font-black text-red-500" @click="removeSupportDocument(document)">Eliminar</button>
              </div>
            </div>
          </div>

          <div class="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
            <button v-if="!ltlCargoMode" type="button" class="crystal-flag" :class="form.dangerousCargo ? 'crystal-flag--active' : ''" @click="form.dangerousCargo = !form.dangerousCargo">
              <Check v-if="form.dangerousCargo" class="h-4 w-4" /> Carga peligrosa
            </button>
            <button v-if="shipmentModeForApi !== 'Fcl'" type="button" class="crystal-flag" :class="form.nonStackable ? 'crystal-flag--active' : ''" @click="form.nonStackable = !form.nonStackable">
              <Check v-if="form.nonStackable" class="h-4 w-4" /> No estibable
            </button>
            <button v-if="!ltlCargoMode" type="button" class="crystal-flag" :class="form.overweight ? 'crystal-flag--active' : ''" @click="form.overweight = !form.overweight">
              <Check v-if="form.overweight" class="h-4 w-4" /> Sobrepeso
            </button>
            <button type="button" class="crystal-flag" :class="form.merchantHaulage ? 'crystal-flag--active' : ''" @click="toggleMerchantHaulage">
              <Check v-if="form.merchantHaulage" class="h-4 w-4" /> Merchant
            </button>
            <button type="button" class="crystal-flag" :class="form.carrierHaulage ? 'crystal-flag--active' : ''" @click="toggleCarrierHaulage">
              <Check v-if="form.carrierHaulage" class="h-4 w-4" /> Carrier
            </button>
          </div>
        </div>

        <div v-else-if="step === 7" class="crystal-lines-stage space-y-6">
          <div class="crystal-total-card crystal-total-card--sticky" data-testid="pricing-p7-financial-summary" aria-label="Resumen financiero de la tarifa">
            <span class="crystal-total-card__metric crystal-total-card__metric--cost">Costo USD <strong>{{ formatMoney(totalCostUsd, 'USD') }}</strong></span>
            <span class="crystal-total-card__metric crystal-total-card__metric--subtotal">Venta USD <strong>{{ formatMoney(totalSaleBeforeTaxUsd, 'USD') }}</strong></span>
            <span class="crystal-total-card__metric" :class="`crystal-total-card__metric--${financialTone(totalUtilityUsd)}`">Utilidad USD <strong>{{ formatMoney(totalUtilityUsd, 'USD') }}</strong></span>
            <span class="crystal-total-card__metric" :class="`crystal-total-card__metric--${financialTone(totalMarginPercentage)}`">Margen % <strong>{{ totalMarginPercentage.toFixed(2) }}%</strong></span>
            <span class="crystal-total-card__metric crystal-total-card__metric--cost">Costo CRC <strong>{{ formatMoney(totalCostCrc, 'CRC') }}</strong></span>
            <span class="crystal-total-card__metric crystal-total-card__metric--subtotal">Venta CRC <strong>{{ formatMoney(totalSaleBeforeTaxCrc, 'CRC') }}</strong></span>
            <span class="crystal-total-card__metric" :class="`crystal-total-card__metric--${financialTone(totalUtilityCrc)}`">Utilidad CRC <strong>{{ formatMoney(totalUtilityCrc, 'CRC') }}</strong></span>
            <span class="crystal-total-card__metric crystal-total-card__metric--subtotal">Subtotal USD / CRC <strong>{{ formatMoney(totalSaleBeforeTaxUsd, 'USD') }} / {{ formatMoney(totalSaleBeforeTaxCrc, 'CRC') }}</strong></span>
            <span class="crystal-total-card__metric crystal-total-card__metric--tax">IVA USD / CRC <strong>{{ formatMoney(totalTaxUsd, 'USD') }} / {{ formatMoney(totalTaxCrc, 'CRC') }}</strong></span>
            <span class="crystal-total-card__metric crystal-total-card__metric--total">Total USD / CRC <strong>{{ formatMoney(totalSaleUsd, 'USD') }} / {{ formatMoney(totalSaleCrc, 'CRC') }}</strong></span>
            <span v-if="hasMixedCurrencies" class="crystal-total-card__metric crystal-total-card__metric--neutral">Oferta mixta <strong>USD + CRC</strong></span>
          </div>
          <div v-if="shipmentModeForApi === 'Ltl'" class="crystal-soft grid items-end gap-3 p-4 sm:grid-cols-[minmax(180px,280px)_1fr]" data-testid="pricing-ltl-transit-days">
            <DhInput v-model.number="form.transitDays" type="number" min="0" step="1"
              label="Tiempo de tránsito LTL (días)" :disabled="viewOnly" />
            <p class="text-xs font-semibold text-[var(--dh-text-muted)]">Editable para el LTL propio y coloader. Se guardará como días de tránsito en la cotización.</p>
          </div>
          <p class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3 text-xs font-semibold text-[var(--dh-text-muted)]">
            Incoterm {{ selectedIncotermCode || 'sin seleccionar' }} · Seis bloques disponibles: recolecta, origen, flete, destino, entrega y seguro. Los cargos dependen de ruta, proveedor, servicios contratados y cliente, no solo del responsable comercial sugerido.
          </p>
          <p v-if="selectedIncotermCode === 'CIF' || selectedIncotermCode === 'CIP'" role="status" class="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs font-semibold text-amber-600">
            {{ selectedIncotermCode }} exige documentar el seguro contratado por el vendedor. Si la póliza está incluida por un tercero, no agregue una segunda prima; adjunte su respaldo antes de emitir.
          </p>
          <div v-if="!rateLines.length && !customerPreferentialError" role="alert" class="crystal-soft flex flex-wrap items-center justify-between gap-3 border border-amber-500/40 p-4">
            <p class="text-xs font-bold text-amber-600">No se reconstruyeron las líneas para esta opción. Reintente la consulta de cargos sin salir de la cotización.</p>
            <DhButton type="button" variant="secondary" @click="reloadCurrentAlternativeCosts">Reconstruir cargos</DhButton>
          </div>
          <div v-if="customerPreferentialError" role="alert" class="crystal-soft flex flex-wrap items-center justify-between gap-3 border border-amber-600 p-4">
            <p class="text-sm font-bold text-amber-600">{{ customerPreferentialError }}</p>
            <DhButton type="button" variant="secondary" @click="retryCustomerPreferredRates">Reintentar tarifas CRM</DhButton>
          </div>
          <div v-else-if="customerPreferentialAccountId && customerPreferentialRates.length" role="status" class="crystal-soft border border-[var(--dh-border)] p-3 text-xs font-bold text-[var(--dh-primary)]">
            CRM: {{ customerPreferentialRates.length }} tarifas preferenciales registradas para esta cuenta.
            <span v-if="customerPreferentialAppliedCount > 0">
              Se aplicaron {{ customerPreferentialAppliedCount }} cargos preferenciales a esta alternativa.
            </span>
            <span v-else class="text-amber-600">
              Ningún precio preferencial aplicado. Consulte el detalle para identificar las condiciones distintas o los cargos no encontrados.
            </span>
            <details v-if="customerPreferentialAppliedCount === 0" class="mt-3 border-t border-[var(--dh-border)] pt-2" data-crm-preferential-diagnostics>
              <summary class="cursor-pointer text-xs font-bold">Por qué no se aplicaron los {{ customerPreferentialRates.length }} acuerdos</summary>
              <ul class="mt-2 space-y-1 text-xs font-normal">
                <li v-for="item in customerPreferentialDiagnostics" :key="item.id" class="flex flex-wrap gap-2">
                  <strong>{{ item.name }}:</strong>
                  <span v-if="item.issues.length" class="text-amber-600">No coincide: {{ item.issues.join(', ') }}</span>
                  <span v-else class="text-amber-600">La ruta y los servicios coinciden; falta asociar el cargo, validar moneda/unidad o revisar el tramo de Pricing.</span>
                </li>
              </ul>
            </details>
          </div>
          <div v-if="multiCarrierSelectionMode" class="crystal-soft flex flex-wrap items-center gap-3 p-4" aria-label="Transporte seleccionado en Proveedor">
            <div class="min-w-0 flex-1">
              <p class="text-sm font-black">Transporte en destino · {{ form.carrierHaulage ? 'Carrier Haulage' : form.merchantHaulage ? 'Merchant Haulage' : 'Pendiente de selección' }}</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                {{ currentRouteLabel }} · Se conserva automáticamente la selección de Pantalla 6 (Proveedor).
              </p>
              <p v-if="!form.carrierHaulage && !form.merchantHaulage" class="mt-2 text-xs font-bold text-amber-600">
                Seleccione Carrier o Merchant en Proveedor; aquí no es necesario volver a elegirlo.
              </p>
              <p v-else-if="selectedHaulageMissingPrice" class="mt-2 text-xs font-bold text-amber-600">
                El Inland elegido no tiene precio aplicable para este POE y naviera. Revise Costos y recargos antes de guardar.
              </p>
            </div>
          </div>
          <div v-if="storageServiceSelected" class="crystal-soft p-4">
            <div class="grid gap-3 md:grid-cols-2 md:items-center">
              <div>
                <p class="text-sm font-black">Días de almacenaje fiscal</p>
                <p class="mt-1 text-xs text-[var(--dh-text-muted)]">
                  Ingrese o ajuste los días para actualizar los cargos de almacenamiento.
                  {{ form.modality === 'Air' ? 'Días de almacenaje fiscal de la carga.' : 'No son días libres de naviera.' }}
                </p>
              </div>
              <DhInput v-model.number="form.storageDays" type="number" min="1" step="1"
                label="Días de almacenaje fiscal" placeholder="Días efectivos" />
            </div>
          </div>
          <div class="crystal-lines-header flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="crystal-kicker">Pantalla 7</p>
              <h2 class="crystal-title">Líneas de tarifa</h2>
              <p class="crystal-description">{{ multiCarrierSelectionMode
                ? 'Costos exclusivos del POE y naviera activos. Revise cada cargo y avance con Continuar; utilice Atrás para revisar la alternativa anterior.'
                : 'Los costos aplicables vienen de Pricing según rubro, ruta, Incoterm, proveedor y base de cobro.' }}</p>
              <div v-if="multiCarrierSelectionMode" class="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2 text-xs font-bold">
                <Ship class="h-4 w-4 text-[var(--dh-primary)]" />
                <span class="text-[var(--dh-text)]">{{ currentRouteLabel }}</span>
                <span class="ml-auto text-[10px] text-[var(--dh-text-muted)]">{{ applicableConfiguredCostCount }} cargos aplicables · {{ costs.length }} revisados</span>
                <span v-if="loadingScreenSevenCosts" role="status" class="text-xs font-semibold text-[var(--dh-primary)]">Cargando todos los cargos de Pricing…</span>
                <DhButton variant="secondary" size="sm" :disabled="switchingPoeRoute || loadingScreenSevenCosts" @click="reloadCurrentAlternativeCosts">Recargar costos</DhButton>
              </div>
              <p class="mt-2 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card-hover)] px-3 py-2 text-xs font-semibold text-[var(--dh-text)]">Facturación por cliente: puede escribir el cliente en cada ítem o asignarlo de una vez a todo un bloque.</p>
            </div>
          </div>

          <div class="crystal-soft p-5">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Tipo de cambio USD / CRC</p>
                <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Se consulta automáticamente a Hacienda. Compra y Venta se pueden ajustar manualmente.</p>
              </div>
              <DhButton variant="secondary" size="sm" :loading="exchangeRateLoading" :disabled="exchangeRateLoading" @click="loadHaciendaExchangeRate(true)">Actualizar Hacienda</DhButton>
            </div>
            <div class="mt-4 grid gap-3 md:grid-cols-2">
              <DhInput v-model.number="exchangeRatePurchase" data-required-field="exchangeRatePurchase" :error="fieldError('exchangeRatePurchase')" type="number" min="0.000001" step="any" label="Compra Hacienda (editable)" />
              <DhInput v-model.number="exchangeRateSale" data-required-field="exchangeRateSale" :error="fieldError('exchangeRateSale')" type="number" min="0.000001" step="any" label="Venta Hacienda (editable)" />
            </div>
            <p v-if="euroUsdRate" class="mt-3 text-xs font-semibold text-[var(--dh-text-muted)]">
              EUR → USD (Hacienda): <strong>1 EUR = {{ euroUsdRate.toFixed(4) }} USD</strong><span v-if="euroRateDate"> · fecha {{ formatDate(euroRateDate) }}</span>
            </p>
            <p v-if="euroRateError" class="mt-2 text-xs font-semibold text-amber-700">{{ euroRateError }}</p>
            <p v-if="exchangeRateDate" class="mt-3 text-[11px] font-bold text-[var(--dh-text-muted)]">{{ exchangeRateSource }} · fecha {{ formatDate(exchangeRateDate) }}</p>
            <p v-if="exchangeRateError" class="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs font-bold text-amber-700">{{ exchangeRateError }}</p>
          </div>

          <PricingMarketBenchmarkPanel
            v-if="canAccessMarketPricing"
            :rate-id="editingRate?.id ?? rateId"
            :rate="editingRate"
            :context="marketPricingContext"
            :view-only="viewOnly"
            :draft-cost-total-usd="totalCostUsd"
            :draft-sale-total-usd="totalSaleBeforeTaxUsd"
            :minimum-margin-percentage="12"
            @apply-draft-suggestion="applyDraftMarketSaleSuggestion"
            @refreshed="hydrateExistingRate"
          />

          <p v-if="isInvalid('rateLines')" data-required-field="rateLines" role="alert" class="rounded-xl border border-red-500/50 bg-red-500/5 p-3 text-sm font-bold text-red-500">Agregue al menos una línea de costo y venta antes de guardar la tarifa.</p>
          <div v-for="group in orderedRateGroups" :key="group.key" class="space-y-2">
            <div class="crystal-group-header" :class="categoryIncotermApplicability(group.key) === 'other-party' ? 'rounded-xl border border-red-500/50 bg-red-500/5 px-3 py-3' : ''">
              <div class="min-w-0">
                <h3 class="text-xs font-black uppercase tracking-[0.15em]" :class="categoryIncotermApplicability(group.key) === 'other-party' ? 'text-red-600 dark:text-red-300' : 'text-[var(--dh-text-muted)]'">{{ group.label }}</h3>
                <p v-if="categoryIncotermApplicability(group.key) === 'other-party'" class="mt-1 text-xs font-bold text-red-600 dark:text-red-300">
                  {{ group.key === 'insurance' ? 'Seguro a documentar por el vendedor, no volver a cobrar.' : 'No corresponde normalmente al cliente para' }} {{ selectedIncotermCode }} · {{ direction }}. No se incluye automáticamente. Para cotizarlo, use «Agregar servicio fuera del Incoterm».
                </p>
                <p v-else-if="categoryIncotermApplicability(group.key) === 'mixed'" class="mt-1 text-[11px] font-semibold text-[var(--dh-text-muted)]">
                  Responsabilidad según tramo, lugar y acuerdo; confirme cada cargo antes de facturar.
                </p>
                <button
                  v-if="outsideIncotermCandidateLines(group.key).length > 0"
                  type="button"
                  class="mt-2 rounded-lg border border-red-500/50 px-3 py-1.5 text-xs font-bold text-red-700 dark:text-red-300"
                  @click="toggleOutsideIncotermGroup(group.key)"
                >
                  {{ expandedOutsideIncotermGroups.has(group.key) ? 'Ocultar disponibles' : 'Agregar servicio fuera del Incoterm' }}
                </button>
              </div>
              <div v-if="group.lines.length > 0" class="flex w-full flex-col gap-2 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card-hover)] p-3 sm:w-auto sm:min-w-[440px] sm:flex-row sm:items-end">
                <DhInput
                  :model-value="billToBatchByGroup[group.key] ?? ''"
                  class="min-w-[240px]"
                  label="Facturar / cobrar todo el bloque a"
                  placeholder="Escriba el cliente"
                  maxlength="200"
                  autocomplete="off"
                  @update:model-value="(value) => { billToBatchByGroup[group.key] = String(value ?? '') }"
                />
                <DhButton type="button" variant="secondary" size="sm" @click="applyBillToBatch(group)">
                  Aplicar cliente al bloque
                </DhButton>
              </div>
            </div>
            <div
              v-if="expandedOutsideIncotermGroups.has(group.key) && outsideIncotermCandidateLines(group.key).length"
              class="space-y-2 rounded-xl border border-red-500/30 p-3"
            >
              <p class="text-xs font-semibold text-[var(--dh-text-muted)]">
                Costos disponibles en Pricing; ninguno se incluye hasta que seleccione «Cotizar por acuerdo».
              </p>
              <div v-for="candidate in outsideIncotermCandidateLines(group.key)" :key="candidate.key"
                class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--dh-border)] p-2 text-xs">
                <span class="font-semibold">{{ candidate.name }} · {{ candidate.currencyCode }} · Costo {{ number(candidate.costAmount) }} / Venta {{ number(candidate.saleAmount) }}</span>
                <button type="button" class="rounded-lg border border-[var(--dh-border)] px-3 py-1.5 font-bold"
                  @click="quoteOutsideIncotermByAgreement(candidate)">Cotizar por acuerdo</button>
              </div>
            </div>
            <p v-if="group.lines.length === 0 && !outsideIncotermCandidateLines(group.key).length"
              class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 text-xs font-semibold text-[var(--dh-text-muted)]">
              Sin cargos incluidos para {{ group.label.toLowerCase() }} en esta ruta. Puede agregar un rubro manual si fue contratado expresamente.
            </p>
            <div
              v-for="line in group.lines"
              :key="line.key"
              :class="['crystal-line grid items-end gap-3 p-3 lg:grid-cols-[minmax(200px,1fr)_120px_140px_140px_minmax(200px,260px)_minmax(190px,230px)]', group.key === 'freight' ? 'crystal-line--freight' : '']"
            >
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <p class="font-bold">{{ line.name }}</p>
                  <DhBadge v-if="historyBadge(line)" variant="warning">{{ historyBadge(line) }}</DhBadge>
                  <p v-for="message in costIssuesForLine(line, costValidationIssues)" :key="message" role="alert" class="w-full text-xs font-semibold text-[var(--dh-danger)]">{{ message }}</p>
                  <DhBadge v-if="operationsCostStatus(line)" variant="success">{{ operationsCostStatus(line) }}</DhBadge>
                  <DhBadge v-if="line.optional" variant="neutral">Opcional</DhBadge>
                  <DhBadge v-if="line.costType === 'Variable'" variant="warning">Variable</DhBadge>
                </div>
                <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                  Rubro: {{ detailTypeLabel(line.costDetailType) }} · Moneda: {{ detailCurrencyValue(line) }} · {{ chargeBasisLabel(effectiveChargeBasisForLine(line)) }}
                </p>
                <DhSelect v-if="line.manual" v-model="line.chargeBasis" :disabled="shipmentModeForApi === 'Fcl' && isFlatPickupLine(line)" class="mt-2" label="Base de cobro" :options="manualChargeBasisOptions" />
                <p v-if="line.contextLabel" class="mt-1 text-[11px] font-semibold text-[var(--dh-text-muted)]">{{ line.contextLabel }}</p>
                <button
                  v-if="group.key === 'freight' && selectedImportRate"
                  type="button"
                  class="mt-2 inline-flex max-w-full items-start gap-2 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-2 text-left text-xs font-black text-[var(--dh-primary)] hover:underline"
                  @click="openImportSource(selectedImportRate)"
                >
                  <ExternalLink class="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span class="min-w-0">
                    <span class="block text-[9px] uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Fuente del flete internacional</span>
                    <span class="block break-words">{{ importSourceTitle(selectedImportRate) }}</span>
                  </span>
                </button>
      <div v-if="line.notes" class="mt-2 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-surface)] px-3 py-2 text-left">
        <span class="block text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Comentario de Costos y recargos</span>
        <p class="mt-1 whitespace-pre-wrap break-words text-xs font-semibold leading-relaxed text-[var(--dh-text-soft)]">{{ line.notes }}</p>
      </div>
              </div>
              <div>
                <DhSelect
                  :model-value="line.currencyId"
                  label="Divisa"
                  :options="lineCurrencyOptions"
                  
                  @update:model-value="(value) => setLineCurrency(line, String(value))"
                />
                
              </div>
              <div>
                <p class="crystal-line__field-label">Costo unitario · {{ canonicalCurrencyCode(line) }}</p>
                <DhInput v-model.number="line.costAmount" type="number" step="0.01" min="0" label="Costo" :disabled="line.costDetailType === 'AgentCharge' || line.costType !== 'Variable'" />
              </div>
              <div>
                <p class="crystal-line__field-label">Venta unitaria · {{ canonicalCurrencyCode(line) }}</p>
                <DhInput v-model.number="line.saleAmount" type="number" step="0.01" min="0" label="Venta" :disabled="line.costDetailType === 'AgentCharge'" />
              </div>
              <DhInput
                :model-value="line.billToClient ?? ''"
                class="min-w-[220px]"
                maxlength="200"
                label="Cliente a facturar"
                placeholder="Escriba cliente"
                autocomplete="off"
                @update:model-value="(value) => { line.billToClient = String(value ?? '') }"
              />
              <div class="crystal-line-vat">
                <DhCheckbox
                  :model-value="Boolean(line.applyDestinationTax) && canApplyDestinationTax(line)"
                  :label="lineVatLabel(line)"
                  :disabled="!canApplyDestinationTax(line)"
                  @update:model-value="(enabled) => setLineDestinationTax(line, enabled)"
                />
              </div>
            </div>
          </div>

          <div class="crystal-bottom-charges space-y-4 p-4">
            <div v-if="incompatiblePersistedCharges.length" role="alert" class="space-y-2">
              <p class="text-sm font-semibold text-[var(--dh-danger)]">La modalidad seleccionada no admite cobros por contenedor.</p>
              <div v-for="line in incompatiblePersistedCharges" :key="line.key" class="flex items-center justify-between gap-3">
                <span>{{ line.name }}</span>
                <DhButton size="sm" variant="secondary" label="Excluir rubro" @click="setQuotedLineIncluded(line, false)" />
              </div>
            </div>
            <div v-for="line in rateLines.filter(item => item.detailId && !item.included && !item.optional && explicitlyRemovedPersistedDetailIds.has(item.detailId))"
              :key="line.key" class="flex items-center justify-between gap-3">
              <span>{{ line.name }} · Excluido</span>
              <DhButton size="sm" variant="ghost" label="Restaurar rubro" @click="setQuotedLineIncluded(line, true)" />
            </div>
            <div v-if="optionalChargeOptions.length">
              <div class="crystal-group-header mb-3">
                <p class="text-xs font-black uppercase tracking-[0.15em] text-[var(--dh-text-muted)]">Cargos opcionales · seleccione los que se cotizan</p>
              </div>
              <PricingCrystalMultiSelect
                v-model="selectedOptionalChargeKeys"
                placeholder="Seleccione cargos opcionales"
                search-placeholder="Buscar cargo opcional..."
                :options="optionalChargeOptions"
              />
            </div>

            <div v-if="bottomRateLines.length" class="space-y-2">
              <p class="text-xs font-black uppercase tracking-[0.15em] text-[var(--dh-text-muted)]">Opcionales y rubros manuales</p>
              <div
                v-for="line in bottomRateLines"
                :key="line.key"
                class="crystal-line grid items-end gap-3 p-3 lg:grid-cols-[minmax(200px,1fr)_120px_140px_140px_minmax(200px,260px)_minmax(190px,230px)_auto]"
              >
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <p class="font-bold">{{ line.name }}</p>
                  <DhBadge v-if="historyBadge(line)" variant="warning">{{ historyBadge(line) }}</DhBadge>
                  <p v-for="message in costIssuesForLine(line, costValidationIssues)" :key="message" role="alert" class="w-full text-xs font-semibold text-[var(--dh-danger)]">{{ message }}</p>
                  <DhBadge v-if="operationsCostStatus(line)" variant="success">{{ operationsCostStatus(line) }}</DhBadge>
                    <DhBadge v-if="line.optional" variant="neutral">Opcional</DhBadge>
                    <DhBadge v-if="line.manual" variant="primary">Manual</DhBadge>
                    <DhBadge v-if="line.costType === 'Variable'" variant="warning">Variable</DhBadge>
                  </div>
                  <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                    {{ sectionLabel(line.section) }} · Rubro: {{ detailTypeLabel(line.costDetailType) }} · {{ chargeBasisLabel(effectiveChargeBasisForLine(line)) }}
                  </p>
                  <DhSelect v-if="line.manual" v-model="line.chargeBasis" :disabled="shipmentModeForApi === 'Fcl' && isFlatPickupLine(line)" class="mt-2" label="Base de cobro" :options="manualChargeBasisOptions" />
        <p v-if="line.contextLabel" class="mt-1 text-[11px] font-semibold text-[var(--dh-text-muted)]">{{ line.contextLabel }}</p>
        <div v-if="line.notes" class="mt-2 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-surface)] px-3 py-2 text-left">
          <span class="block text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Comentario de Costos y recargos</span>
          <p class="mt-1 whitespace-pre-wrap break-words text-xs font-semibold leading-relaxed text-[var(--dh-text-soft)]">{{ line.notes }}</p>
        </div>
                </div>
                <div>
                  <p class="crystal-line__field-label">Divisa</p>
                  <DhSelect
                    :model-value="line.currencyId"
                    label="Divisa"
                    :options="lineCurrencyOptions"
                    
                    @update:model-value="(value) => setLineCurrency(line, String(value))"
                  />
                  
                </div>
                <div>
                  <p class="crystal-line__field-label">Costo unitario · {{ canonicalCurrencyCode(line) }}</p>
                  <DhInput v-model.number="line.costAmount" type="number" step="0.01" min="0" label="Costo" :disabled="line.costDetailType === 'AgentCharge'" />
                </div>
                <div>
                  <p class="crystal-line__field-label">Venta unitaria · {{ canonicalCurrencyCode(line) }}</p>
                  <DhInput v-model.number="line.saleAmount" type="number" step="0.01" min="0" label="Venta" :disabled="line.costDetailType === 'AgentCharge'" />
                </div>
              <DhInput
                :model-value="line.billToClient ?? ''"
                class="min-w-[220px]"
                maxlength="200"
                label="Cliente a facturar"
                placeholder="Escriba cliente"
                autocomplete="off"
                @update:model-value="(value) => { line.billToClient = String(value ?? '') }"
              />
                <div class="crystal-line-vat">
                  <DhCheckbox
                    :model-value="Boolean(line.applyDestinationTax) && canApplyDestinationTax(line)"
                    :label="lineVatLabel(line)"
                    :disabled="!canApplyDestinationTax(line)"
                    @update:model-value="(enabled) => setLineDestinationTax(line, enabled)"
                  />
                </div>
                <button v-if="line.manual && !line.detailId" type="button" class="h-10 px-2 text-xs font-black text-red-500" @click="rateLines = rateLines.filter((item) => item.key !== line.key)">Eliminar</button>
                <DhButton v-if="line.detailId && line.manual && !line.optional" size="sm" variant="ghost" label="Excluir"
                  @click="setQuotedLineIncluded(line, false)" />
                <span v-else />
              </div>
            </div>

            <div>
              <p class="mb-3 text-sm font-black">Agregar rubro manual</p>
              <div class="grid gap-3 md:grid-cols-[minmax(0,1fr)_200px_210px_auto]">
                <DhInput v-model="form.manualName" label="Nombre del rubro" />
                <DhSelect v-model="form.manualSection" label="Etapa" :options="sectionOrder.map((value) => ({ value, label: sectionLabel(value) }))" />
                <DhSelect v-model="form.manualChargeBasis" label="Base de cobro" placeholder="Seleccione la base" :options="manualChargeBasisOptions" />
                <DhButton class="md:mt-6" variant="secondary" :disabled="!form.manualName.trim() || !form.manualChargeBasis" @click="addManualCharge"><Plus class="h-4 w-4" /> Añadir rubro</DhButton>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="step === 8" class="space-y-6">
          <DhCargoMeasurements v-if="consolidatedCargoMode && (operationsReviewId || modificationRequestId)" v-model="cargoMeasurements"
            class="rounded-xl border border-[var(--dh-border)] p-4" :automatic="effectiveCargoMeasurements"
            :disabled="viewOnly || saving || (!!operationsReviewId && !operationsLeaseValid)" />
          <div>
            <p class="crystal-kicker">Pantalla 8</p>
            <h2 class="crystal-title">{{ hasSavedMultiQuote || (multiCarrierSelectionMode && carrierRouteCount > 1) ? 'Tarifa principal y sus subtarifas' : 'Visualización borrador de la tarifa' }}</h2>
            <p class="crystal-description">{{ hasSavedMultiQuote
              ? 'Consulte todas las subQUO guardadas con sus rutas, navieras, rubros y totales independientes.'
              : multiCarrierSelectionMode && carrierRouteCount > 1
                ? 'Revise cada POE y naviera con sus cifras independientes. Puede editar cualquier alternativa desde su tarjeta.'
                : 'Revise los datos antes de crear la tarifa. Atrás permite corregir cualquier pantalla.' }}</p>
          </div>


          <!-- Screen 8 in view/edit mode reads the immutable Pricing group;
               creation-only optionDrafts are intentionally not used. -->
          <section v-if="hasSavedMultiQuote" class="space-y-4" aria-label="Resumen individual de subtarifas FCL guardadas">
            <div class="crystal-soft p-4 md:p-5">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p class="text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-primary)]">{{ finalizedSavedGroup ? 'Cotización definitiva · FCL' : 'Alternativas FCL pendientes de elegir' }}</p>
                  <h3 class="mt-1 text-xl font-black">{{ primarySavedGroupAlternative?.quoteNumber || savedQuoteGroup?.parentQuoteNumber }}</h3>
                  <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ finalizedSavedGroup ? 'La ruta elegida es la única cotización comercial; las demás quedan en historial.' : 'La elección de la sub-QUO será definitiva.' }} · {{ savedQuoteGroup?.alternatives.length }} alternativas registradas</p>
                  <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Despliegue cada alternativa guardada para consultar sus líneas y totales. Las alternativas son independientes; sus montos no se suman.</p>
                </div>
                <DhBadge variant="primary">{{ selectedPoeIds.length }} POE</DhBadge>
              </div>
              <div class="mt-3 flex flex-wrap gap-2">
                <span v-for="poeId in selectedPoeIds" :key="'saved-summary-poe:' + poeId" class="rounded-full border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-1.5 text-xs font-bold">{{ displayValue(findById(catalogs.poe, poeId)) || savedGroupRates.find(rate => rate.poeId === poeId)?.poeName || poeId }}</span>
                <span class="rounded-full border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-1.5 text-xs font-bold">POD: {{ savedGroupRates[0]?.podName || 'Pendiente' }}</span>
              </div>
            </div>
            <div class="space-y-3">
              <div v-for="preview in savedMultiQuotePreviewCards" :key="preview.key" class="crystal-soft overflow-hidden">
                <button type="button" class="saved-quote-accordion-toggle block w-full cursor-pointer px-4 py-4 text-left md:px-5" :aria-expanded="Boolean(expandedSavedQuotePanels[preview.key])" :aria-label="'Desplegar u ocultar subQUO ' + (preview.rate.quoNumber || preview.rate.rateCode)" @click="toggleSavedQuotePanel(preview.key)">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex min-w-0 flex-1 items-start gap-3">
                      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[rgb(var(--dh-primary-rgb)/0.10)] text-sm font-black text-[var(--dh-primary)]">{{ preview.index + 1 }}</span>
                      <div class="min-w-0">
                        <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">{{ preview.rate.quoNumber || preview.rate.rateCode }} · Subtarifa {{ preview.index + 1 }} / {{ savedQuoteGroup?.alternatives.length }} <span v-if="preview.key === primarySavedGroupAlternative?.rateId" class="text-[var(--dh-primary)]">· PRINCIPAL SELECCIONADA</span></p>
                        <h4 class="mt-0.5 text-base font-black text-[var(--dh-text)]">{{ preview.rate.poeName }} · {{ preview.rate.carrierName || preview.option.carrierName }}</h4>
                        <DhBadge :variant="savedRateUsesAllIn(preview.rate) ? 'success' : 'neutral'">{{ savedRateUsesAllIn(preview.rate) ? 'ALL IN' : 'Desglose por rubros' }}</DhBadge>
                        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ preview.option.haulageMode === 'Merchant' ? 'Merchant Haulage' : 'Carrier Haulage' }} · Agente: {{ preview.rate.agentName || 'Sin asignar' }} · {{ preview.rate.rateDetails.length }} rubros</p>
                      </div>
                    </div>
                    <div class="flex shrink-0 items-center gap-3">
                      <div class="text-right">
                        <p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Venta</p>
                        <strong class="text-base text-[var(--dh-primary)]">{{ formatMoney(preview.sale, preview.currency) }}</strong>
                        <p class="text-[10px] text-[var(--dh-text-muted)]">Margen {{ preview.margin.toFixed(2) }}%</p>
                      </div>
                      <span class="text-xs font-semibold text-[var(--dh-primary)]">{{ expandedSavedQuotePanels[preview.key] ? 'Ocultar' : 'Desplegar' }}</span>
                      <ChevronDown class="h-5 w-5 text-[var(--dh-text-muted)] transition-transform" :class="expandedSavedQuotePanels[preview.key] ? 'rotate-180' : ''" />
                    </div>
                  </div>
                </button>
                <div v-if="expandedSavedQuotePanels[preview.key]" class="border-t border-[var(--dh-border)] px-4 pb-5 pt-4 md:px-5">
                  <div class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3"><p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Costo</p><strong class="mt-1 block text-base">{{ formatMoney(preview.cost, preview.currency) }}</strong></div>
                    <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3"><p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Venta</p><strong class="mt-1 block text-base">{{ formatMoney(preview.sale, preview.currency) }}</strong></div>
                    <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3"><p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Utilidad</p><strong class="mt-1 block text-base" :class="preview.utility < 0 ? 'text-red-500' : 'text-[var(--dh-primary)]'">{{ formatMoney(preview.utility, preview.currency) }}</strong></div>
                    <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3"><p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Margen</p><strong class="mt-1 block text-base">{{ preview.margin.toFixed(2) }}%</strong></div>
                  </div>
                  <p class="mb-3 text-xs font-semibold text-[var(--dh-text-muted)]">{{ preview.rate.polName }} → {{ preview.rate.poeName }} → {{ preview.rate.podName || 'POD pendiente' }}</p>
                  <div class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-[10px] font-black uppercase">Ocean Freight</p><strong>{{ formatMoney(preview.freight, preview.currency) }}</strong></div>
                    <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-[10px] font-black uppercase">Ruta de la naviera</p><strong class="break-words text-xs">{{ preview.rate.carrierRoute || 'Por confirmar' }}</strong></div>
                    <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-[10px] font-black uppercase">Comentarios de la naviera</p><p class="mt-1 whitespace-pre-wrap break-words text-xs">{{ preview.rate.carrierComments || 'Sin comentarios' }}</p></div>
                  </div>
                  <div class="mb-3"><h5 class="text-sm font-black">Desglose comercial</h5><p class="text-[11px] text-[var(--dh-text-muted)]">Rubros persistidos en Pricing para esta subQUO, en solo lectura.</p></div>
                  <div class="overflow-x-auto rounded-xl border border-[var(--dh-border)]">
                    <DhDataTable compact :rows="preview.rate.rateDetails"
                      :columns="[
                        { key: 'field0', label: 'Rubro', group: 'Concepto' },
                        { key: 'field1', label: 'Base', group: 'Concepto' },
                        { key: 'field2', label: 'Cantidad', group: 'Concepto', align: 'right' },
                        { key: 'field3', label: 'Divisa', group: 'Importes' },
                        { key: 'field4', label: 'Costo', group: 'Importes', align: 'right' },
                        { key: 'field5', label: 'Venta', group: 'Importes', align: 'right' }
                      ]" :row-key="(line, rowIndex) => preview.key + ':' + line.id" :row-clickable="false" :empty-text="'Esta subQUO no tiene líneas registradas.'">
                      <template #cell-field0="{ row: line, index: rowIndex }"><div><strong>{{ line.name }}</strong><p v-if="line.notes" class="mt-1 max-w-[280px] whitespace-pre-wrap text-[10px] text-[var(--dh-text-muted)]">{{ line.notes }}</p></div></template>
                      <template #cell-field1="{ row: line, index: rowIndex }"><div>{{ chargeBasisLabel(line.chargeBasis) }}</div></template>
                      <template #cell-field2="{ row: line, index: rowIndex }"><div class="text-right">{{ Number(line.commercialQuantity ?? line.quantity ?? 1).toLocaleString('es-CR') }}</div></template>
                      <template #cell-field3="{ row: line, index: rowIndex }"><div>{{ detailCurrencyValue(line) }}</div></template>
                      <template #cell-field4="{ row: line, index: rowIndex }"><div class="text-right">{{ formatMoney(Number(line.commercialCostSubtotal ?? (Number(line.costAmount || 0) * Number(line.commercialQuantity ?? line.quantity ?? 1))), detailCurrencyValue(line)) }}</div></template>
                      <template #cell-field5="{ row: line, index: rowIndex }"><div class="text-right font-black">{{ formatMoney(Number(line.commercialSaleSubtotal ?? (Number(line.saleAmount || 0) * Number(line.commercialQuantity ?? line.quantity ?? 1))), detailCurrencyValue(line)) }}</div></template>
                    </DhDataTable>
                  </div>
                  <p class="mt-4 text-right text-xs font-semibold text-[var(--dh-text-muted)]">Cotización {{ preview.rate.quoNumber || preview.rate.rateCode }} · Datos guardados</p>
                </div>
              </div>
              <div v-if="savedMultiQuotePreviewCards.length !== savedQuoteGroup?.alternatives.length" class="rounded-xl border border-amber-500/40 px-4 py-3 text-xs font-semibold text-amber-600">
                Algunas subQUO no pudieron recuperarse. Revise la información guardada en Pricing.
              </div>
            </div>
          </section>

          <section v-if="multiCarrierSelectionMode && carrierRouteCount > 1" class="space-y-4" aria-label="Resumen individual de subtarifas FCL">
            <div class="crystal-soft p-4 md:p-5">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p class="text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-primary)]">Tarifa principal · FCL</p>
                  <h3 class="mt-1 text-xl font-black">Resumen de {{ carrierRouteCount }} alternativas</h3>
                  <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Despliegue una alternativa para revisar todos sus rubros. Las tarifas son opciones independientes y sus valores no se suman entre sí.</p>
                </div>
                <DhBadge variant="primary">{{ selectedPoeIds.length }} POE</DhBadge>
              </div>
              <div class="mt-3 flex flex-wrap gap-2">
                <span v-for="poeId in selectedPoeIds" :key="'summary-poe:' + poeId" class="rounded-full border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-1.5 text-xs font-bold">{{ displayValue(findById(catalogs.poe, poeId)) || poeId }}</span>
                <span class="rounded-full border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-1.5 text-xs font-bold">POD: {{ displayValue(selectedPod) || 'Pendiente' }}</span>
              </div>
            </div>
            <div class="space-y-3">
              <details v-for="preview in alternativePreviewCards" :key="preview.key" :open="preview.index === 0" class="crystal-soft group overflow-hidden">
                <summary class="cursor-pointer list-none px-4 py-4 marker:hidden md:px-5" :aria-label="'Desplegar subtarifa ' + (preview.index + 1)">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex min-w-0 flex-1 items-start gap-3">
                      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[rgb(var(--dh-primary-rgb)/0.10)] text-sm font-black text-[var(--dh-primary)]">{{ preview.index + 1 }}</span>
                      <div class="min-w-0">
                        <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Subtarifa {{ preview.index + 1 }} / {{ carrierRouteCount }} · {{ preview.imported ? 'Tarifa cargada' : 'Manual' }}</p>
                        <h4 class="mt-0.5 text-base font-black text-[var(--dh-text)]">{{ displayValue(findById(catalogs.poe, preview.poeId)) || preview.poeId }} · {{ displayValue(findById(catalogs.carriers, preview.carrierId)) || preview.carrierId }}</h4>
                        <DhBadge :variant="preview.allIn ? 'success' : 'neutral'">{{ preview.allIn ? 'ALL IN' : 'Desglose por rubros' }}</DhBadge>
                        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Agente: {{ displayValue(findById(catalogs.agents, preview.agentId)) || 'Sin asignar' }} · {{ preview.lines.length }} rubros</p>
                      </div>
                    </div>
                    <div class="flex shrink-0 items-center gap-3">
                      <div class="text-right">
                        <p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Venta</p>
                        <strong class="text-base text-[var(--dh-primary)]">{{ formatMoney(preview.saleUsd, 'USD') }}</strong>
                        <p class="text-[10px] text-[var(--dh-text-muted)]">Margen {{ preview.margin.toFixed(2) }}%</p>
                      </div>
                      <ChevronDown class="h-5 w-5 text-[var(--dh-text-muted)] transition-transform group-open:rotate-180" />
                    </div>
                  </div>
                </summary>
                <div class="border-t border-[var(--dh-border)] px-4 pb-5 pt-4 md:px-5">
                  <div class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3"><p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Costo USD</p><strong class="mt-1 block text-base">{{ formatMoney(preview.costUsd, 'USD') }}</strong></div>
                    <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3"><p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Venta USD</p><strong class="mt-1 block text-base">{{ formatMoney(preview.saleUsd, 'USD') }}</strong></div>
                    <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3"><p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Utilidad USD</p><strong class="mt-1 block text-base" :class="preview.utilityUsd < 0 ? 'text-red-500' : 'text-[var(--dh-primary)]'">{{ formatMoney(preview.utilityUsd, 'USD') }}</strong></div>
                    <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3"><p class="text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Margen</p><strong class="mt-1 block text-base">{{ preview.margin.toFixed(2) }}%</strong></div>
                  </div>
                  <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div><h5 class="text-sm font-black">Desglose comercial</h5><p class="text-[11px] text-[var(--dh-text-muted)]">Costos y ventas propios de esta alternativa, por rubro.</p></div>
                    <DhButton v-if="!viewOnly" type="button" size="sm" variant="secondary" :disabled="!preview.canSelectAllIn" :aria-pressed="preview.allIn" @click="selectAlternativeAllIn(preview.poeId, preview.carrierId, !preview.allIn)">{{ preview.allIn ? 'Desactivar ALL IN' : 'Activar ALL IN' }}</DhButton>
                    <span :class="preview.ready ? 'text-[var(--dh-primary)]' : 'text-amber-500'" class="text-xs font-bold">{{ preview.ready ? 'Configurada' : 'Revisar datos' }}</span>
                  </div>
                  <div class="overflow-x-auto rounded-xl border border-[var(--dh-border)]">
                    <DhDataTable compact :rows="preview.lines"
                      :columns="[
                        { key: 'field0', label: 'Rubro', group: 'Concepto' },
                        { key: 'field1', label: 'Base', group: 'Concepto' },
                        { key: 'field2', label: 'Cantidad', group: 'Concepto', align: 'right' },
                        { key: 'field3', label: 'Costo', group: 'Importes', align: 'right' },
                        { key: 'field4', label: 'Venta', group: 'Importes', align: 'right' }
                      ]" :row-key="(line, rowIndex) => preview.key + ':' + line.key" :row-clickable="false" :empty-text="'No se han registrado cargos para esta alternativa.'">
                      <template #cell-field0="{ row: line, index: rowIndex }"><div><strong>{{ line.name }}</strong><p v-if="line.notes" class="mt-1 max-w-[280px] whitespace-pre-wrap text-[10px] text-[var(--dh-text-muted)]">{{ line.notes }}</p></div></template>
                      <template #cell-field1="{ row: line, index: rowIndex }"><div>{{ chargeBasisLabel(line.chargeBasis) }}</div></template>
                      <template #cell-field2="{ row: line, index: rowIndex }"><div class="text-right">{{ quantityForRateLine(line) }}</div></template>
                      <template #cell-field3="{ row: line, index: rowIndex }"><div class="text-right">{{ formatMoney(number(line.costAmount) * quantityForRateLine(line), canonicalCurrencyCode(line)) }}</div></template>
                      <template #cell-field4="{ row: line, index: rowIndex }"><div class="text-right font-black">{{ formatMoney(number(line.saleAmount) * quantityForRateLine(line), canonicalCurrencyCode(line)) }}</div></template>
                    </DhDataTable>
                  </div>
                  <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <span class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ displayValue(findById(catalogs.poe, preview.poeId)) }} · {{ displayValue(findById(catalogs.carriers, preview.carrierId)) }}</span>
                    <div class="flex flex-wrap gap-2"><DhButton size="sm" variant="secondary" @click="editAlternativeFromPreview(preview.poeId, preview.carrierId, 6)">Editar proveedor</DhButton><DhButton size="sm" variant="secondary" @click="editAlternativeFromPreview(preview.poeId, preview.carrierId, 7)">Editar costos</DhButton></div>
                  </div>
                </div>
              </details>
            </div>
            <p class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-4 py-3 text-xs font-semibold text-[var(--dh-text-muted)]">Pricing registra todas las alternativas en una sola transacción. Si una falla, no se guarda ninguna QUO.</p>
          </section>

          <div v-if="showSingleRoutePreview" class="crystal-soft p-5">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Presentación comercial</p>
                  <DhButton v-if="!viewOnly" type="button" size="sm" variant="secondary" :aria-pressed="multimodalAllInPresentation" @click="form.manualAllInPresentation = !multimodalAllInPresentation">{{ multimodalAllInPresentation ? 'Desactivar ALL IN' : 'Activar ALL IN' }}</DhButton>
                  <DhBadge :variant="multimodalAllInPresentation ? 'success' : 'neutral'">
                    {{ multimodalAllInPresentation ? 'ALL IN activo' : 'Desglose por rubros' }}
                  </DhBadge>
                </div>
                <p class="mt-2 max-w-3xl text-xs font-semibold text-[var(--dh-text-muted)]">
                  {{ multimodalAllInPresentation
                    ? 'La formulación conserva todas las líneas; la presentación comercial del borrador y del PDF es ALL IN.'
                    : 'El borrador y el PDF mantienen los rubros comerciales individualmente. Puedes activar ALL IN cuando sea necesario.' }}
                </p>
              </div>
            </div>

            <div class="mt-5 overflow-hidden rounded-2xl border border-[rgb(var(--dh-primary-rgb)/0.28)] bg-[rgb(var(--dh-primary-rgb)/0.06)]">
              <div class="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
                <div>
                  <p class="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Concepto comercial</p>
                  <p class="mt-1 text-xl font-black text-[var(--dh-text)]">
                    {{ multimodalAllInPresentation ? 'ALL IN' : 'DESGLOSE POR RUBROS' }}
                  </p>
                </div>
                <div class="sm:text-right">
                  <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">USD</p>
                  <strong class="text-base">{{ formatMoney(totalSaleBeforeTaxUsd, 'USD') }}</strong>
                </div>
                <div class="sm:text-right">
                  <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">CRC</p>
                  <strong class="text-base">{{ formatMoney(totalSaleBeforeTaxCrc, 'CRC') }}</strong>
                </div>
              </div>

              <details class="border-t border-[var(--dh-border)] bg-[var(--dh-card)]" open>
                <summary class="cursor-pointer px-4 py-3 text-xs font-black">
                  Ver líneas incluidas · {{ includedLines.length }}
                </summary>
                <div class="border-t border-[var(--dh-border)] px-4 py-2">
                  <div
                    v-for="line in includedLines"
                    :key="`all-in:${line.key}`"
                    class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dh-border)] py-2 text-xs last:border-b-0"
                  >
                    <div class="min-w-0">
                      <strong class="block">{{ line.name }}</strong>
                      <span class="text-[10px] font-semibold text-[var(--dh-text-muted)]">{{ detailTypeLabel(line.costDetailType) }} · {{ chargeBasisLabel(effectiveChargeBasisForLine(line)) }}</span>
                    </div>
                    <strong>{{ formatMoney(number(line.saleAmount) * quantityForRateLine(line), detailCurrencyValue(line)) }}</strong>
                  </div>
                </div>
              </details>
            </div>

          </div>

          <div class="grid gap-4 lg:grid-cols-2">
            <div class="crystal-soft p-5 lg:col-span-2">
              <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Cliente y operación</p>
              <p class="mt-3 text-lg font-black">{{ form.clientName || 'Cliente sin definir' }}</p>
              <p class="mt-1 text-sm font-semibold text-[var(--dh-text-muted)]">Ejecutivo: {{ form.executiveName || 'Sin asignar' }}</p>
              <div class="mt-4 space-y-3">
                <div v-if="canSelectSaveIdtra && !canManagePersistedIdtra" data-testid="pricing-save-idtra-selector" class="space-y-2">
                  <div class="flex flex-wrap items-end gap-2">
                    <div class="min-w-0 flex-1"><DhInput v-model="saveIdtraSearch" label="Buscar IDTRA (opcional)" placeholder="Número de IDTRA" :disabled="saving || saveIdtraBusy" /></div>
                    <DhButton type="button" variant="secondary" label="Buscar" :loading="saveIdtraBusy" :disabled="saving || saveIdtraBusy || !saveIdtraSearch.trim()" @click="saveIdtra.lookup" />
                  </div>
                  <DhSelect v-if="saveIdtraCandidates.length" searchable v-model="saveIdtraSelection" label="IDTRA a vincular (opcional)" :disabled="saving || saveIdtraBusy" :options="saveIdtraCandidates.map(row => ({ value: row.id, label: row.idtra + ' · ' + row.modalityCode }))" />
                  <DhButton v-if="saveIdtraSelection" type="button" variant="secondary" label="Quitar selección" :disabled="saving || saveIdtraBusy" @click="saveIdtra.clear" />
                  <p v-if="saveIdtraError" role="alert" class="text-xs text-[var(--dh-text-muted)]">{{ saveIdtraError }}</p>
                </div>
                <p v-if="wizardIdtraIdentifiers.length" class="text-xs font-semibold text-[var(--dh-text-muted)]">
                  Referencias históricas (solo lectura):
                </p>
                <div v-if="wizardIdtraIdentifiers.length" class="flex flex-wrap gap-1.5">
                  <span
                    v-for="idtra in wizardIdtraIdentifiers"
                    :key="'wizard-idtra:' + idtra"
                    class="rounded-lg border border-[rgb(var(--dh-primary-rgb)/0.25)] bg-[rgb(var(--dh-primary-rgb)/0.07)] px-2.5 py-1 text-xs font-bold text-[var(--dh-text)]"
                  >{{ idtra }}</span>
                </div>
                <DhTextarea
                  v-model="form.otherReferences"
                  label="Otras referencias (opcional)"
                  placeholder="BL, HBL, PO, contenedor, referencias internas..."
                  :rows="2"
                  :disabled="viewOnly"
                  :error="wizardOtherReferencesError || undefined"
                />
                <p class="text-xs font-semibold text-[var(--dh-text-muted)]">
                  El IDTRA de cada trámite se asigna automáticamente en Operations al aceptar la QUO.
                  Otras referencias se guardan únicamente en Dhole.
                </p>
              </div>
              <p class="mt-4 text-sm font-bold">{{ displayValue(selectedOrigin) }} → {{ multiCarrierSelectionMode && carrierRouteCount > 1 ? selectedPoeIds.map(id => displayValue(findById(catalogs.poe, id)) || id).join(' / ') : displayValue(selectedDestination) }}<span v-if="selectedPod"> → {{ displayValue(selectedPod) }}</span></p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ direction }} · {{ form.modality }} · {{ form.shipmentMode }} · {{ displayValue(selectedEquipment) }} · {{ displayValue(selectedIncoterm) }}</p>
            </div>
            <div v-if="showSingleRoutePreview" class="crystal-soft p-5 lg:col-span-2">
              <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Resumen comercial</p>
              <p class="mt-3 text-sm font-bold">Proveedor: {{ displayValue(selectedCarrier) || 'Sin proveedor' }}</p>
              <p class="mt-1 text-sm font-bold">Agente: {{ displayValue(selectedAgent) || 'Sin agente' }}</p>
              <div class="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
                <span>Costo USD <strong class="block">{{ formatMoney(totalCostUsd, 'USD') }}</strong></span>
                <span>Costo CRC <strong class="block">{{ formatMoney(totalCostCrc, 'CRC') }}</strong></span>
                <span>Venta sin IVA USD <strong class="block">{{ formatMoney(totalSaleBeforeTaxUsd, 'USD') }}</strong></span>
                <span>Venta sin IVA CRC <strong class="block">{{ formatMoney(totalSaleBeforeTaxCrc, 'CRC') }}</strong></span>
                <span>Utilidad USD <strong class="block">{{ formatMoney(totalUtilityUsd, 'USD') }}</strong></span>
                <span>Utilidad CRC <strong class="block">{{ formatMoney(totalUtilityCrc, 'CRC') }}</strong></span>
                <span>Margen <strong class="block">{{ totalMarginPercentage.toFixed(2) }}%</strong></span>
                <span>Operación <strong class="block">{{ direction }}</strong></span>
                <span data-screen08-transit-validity>Días de tránsito <strong class="block">{{ form.transitDays > 0 ? String(form.transitDays) + ' días' : '—' }}</strong></span>
                <span>Vigencia hasta <strong class="block">{{ formatDate(form.validTo) }}</strong></span>
              </div>
            </div>
            <div v-if="showSingleRoutePreview" class="crystal-soft p-5 lg:col-span-2">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Totales de la oferta</p>
                  <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">El IVA no forma parte de los totales de Pantalla 7. Aquí se presenta separado del subtotal.</p>
                </div>
                <DhBadge :variant="totalTaxUsd > 0 ? 'primary' : 'neutral'">
                  {{ totalTaxUsd > 0 ? 'IVA aplicado según POL/POE' : 'Sin IVA aplicado' }}
                </DhBadge>
              </div>

              <div class="mt-4 overflow-x-auto rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)]">
                <div class="min-w-[440px]">
                  <div class="grid grid-cols-[minmax(100px,1fr)_minmax(130px,1fr)_minmax(130px,1fr)] gap-3 border-b border-[var(--dh-border)] px-4 py-3 text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
                    <span>Concepto</span>
                    <span>USD</span>
                    <span>CRC</span>
                  </div>
                  <div class="grid grid-cols-[minmax(100px,1fr)_minmax(130px,1fr)_minmax(130px,1fr)] items-center gap-3 border-b border-[var(--dh-border)] px-4 py-3 text-sm">
                    <strong>Subtotal</strong>
                    <strong>{{ formatMoney(totalSaleBeforeTaxUsd, 'USD') }}</strong>
                    <strong>{{ formatMoney(totalSaleBeforeTaxCrc, 'CRC') }}</strong>
                  </div>
                  <div class="grid grid-cols-[minmax(100px,1fr)_minmax(130px,1fr)_minmax(130px,1fr)] items-center gap-3 border-b border-[var(--dh-border)] px-4 py-3 text-sm">
                    <strong>IVA</strong>
                    <strong>{{ formatMoney(totalTaxUsd, 'USD') }}</strong>
                    <strong>{{ formatMoney(totalTaxCrc, 'CRC') }}</strong>
                  </div>
                  <div class="grid grid-cols-[minmax(100px,1fr)_minmax(130px,1fr)_minmax(130px,1fr)] items-center gap-3 bg-[rgb(var(--dh-primary-rgb)/0.07)] px-4 py-4 text-base">
                    <strong>Total</strong>
                    <strong class="text-[var(--dh-primary)]">{{ formatMoney(totalSaleUsd, 'USD') }}</strong>
                    <strong class="text-[var(--dh-primary)]">{{ formatMoney(totalSaleCrc, 'CRC') }}</strong>
                  </div>
                </div>
              </div>
            </div>

            <div class="crystal-soft p-5 lg:col-span-2">
              <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Carga y respaldos</p>
              <p class="mt-3 text-sm font-semibold">{{ form.cargoDescription || 'Sin descripción adicional' }}</p>
              <div v-if="consolidatedCargoMode" class="mt-3 flex flex-wrap gap-2 text-xs font-bold text-[var(--dh-text-muted)]">
                <span>{{ form.cargoPallets }} tarima{{ Number(form.cargoPallets) === 1 ? '' : 's' }}</span>
                <span>· {{ Number(form.cargoWeightKg).toLocaleString('es-CR') }} kg</span>
                <span>· {{ lclDimensionalCbm.toFixed(3) }} CBM dimensional</span>
                <span>· {{ lclChargeableCbm.toFixed(3) }} CBM cobrable</span>
              </div>
              <p v-if="form.cabysCode" class="mt-1 text-xs font-bold text-[var(--dh-text-muted)]">CABYS {{ form.cabysCode }}</p>
              <p class="mt-2 text-xs font-bold text-[var(--dh-text-muted)]">{{ supportDocuments.length }} documento{{ supportDocuments.length === 1 ? '' : 's' }} de respaldo en Storage.</p>
            </div>
          </div>

          <div class="crystal-soft space-y-4 p-5">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Respaldo final</p>
                <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                  Adjunte uno o varios archivos que queden asociados a la tarifa final. Puede seleccionar varios archivos en una sola carga.
                </p>
              </div>
              <label v-if="!viewOnly" class="crystal-flag cursor-pointer" :class="uploadingFinalBackups ? 'pointer-events-none opacity-60' : ''">
                <FileUp class="h-4 w-4" />
                <span>{{ uploadingFinalBackups ? 'Subiendo respaldos…' : 'Añadir adjuntos' }}</span>
                <input
                  class="hidden"
                  type="file"
                  multiple
                  :accept="supportAccept"
                  :disabled="uploadingFinalBackups"
                  @change="uploadFinalBackups"
                />
              </label>
            </div>

            <div v-if="finalBackupDocuments.length" class="grid gap-2 md:grid-cols-2">
              <div
                v-for="document in finalBackupDocuments"
                :key="`final-backup:${document.id}`"
                class="flex items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-3 text-xs"
              >
                <div class="min-w-0">
                  <p class="font-black">Respaldo final</p>
                  <p class="truncate text-[var(--dh-text-muted)]">{{ document.fileName }}</p>
                </div>
                <div class="flex shrink-0 items-center gap-3">
                  <button type="button" class="font-black text-[var(--dh-primary)]" @click="downloadFinalBackup(document)">Descargar</button>
                  <button v-if="!viewOnly" type="button" class="font-black text-red-500" @click="removeFinalBackup(document)">Quitar</button>
                </div>
              </div>
            </div>
            <p v-else class="rounded-2xl border border-dashed border-[var(--dh-border)] px-4 py-4 text-xs font-semibold text-[var(--dh-text-muted)]">
              No hay respaldos finales adjuntos.
            </p>
          </div>
        </div>

        <div v-else-if="step === 9 && viewOnly && editingRate" class="space-y-6">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p class="crystal-kicker">Pantalla 9</p>
              <h2 class="crystal-title">{{ isMasterTariff ? 'Vista completa del tarifario' : 'Vista completa de la tarifa' }}</h2>
              <p class="crystal-description">
                {{ isMasterTariff
                  ? 'Tarifario maestro reutilizable. Desde aquí se aplica a clientes para generar nuevas QUO sin consumir ni cerrar el maestro.'
                  : 'Resumen integral de la revisión actual, decisión comercial, líneas, condiciones y totales.' }}
              </p>
            </div>
            <DhButton variant="secondary" :loading="downloadingQuote" :disabled="downloadingQuote" @click="downloadCurrentQuote">
              Descargar cotización PDF
            </DhButton>
          </div>
          <div v-if="currentCommercialStatus === 'PendingApproval' || canApproveCurrentRate" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <p class="text-xs font-semibold text-[var(--dh-text)]">
              {{ savedQuoteGroup
                ? 'La MultiQUO tiene alternativas pendientes de aprobación de margen. Se autorizarán juntas antes de emitir el PDF comercial.'
                : 'Esta revisión requiere aprobación de margen antes de enviarse.' }}
            </p>
            <DhButton v-if="canApproveCurrentRate" size="sm" :loading="commercialStatusSaving" :disabled="commercialStatusSaving" @click="approveCurrentRate">
              {{ savedQuoteGroup ? 'Aprobar margen de todas las alternativas' : 'Aprobar margen de la revisión' }}
            </DhButton>
          </div>

          <section v-if="savedQuoteGroup && savedQuoteGroup.alternatives.length > 1" class="space-y-3" aria-label="Subcotizaciones FCL guardadas">
            <div class="crystal-soft p-5">
              <p class="text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-primary)]">{{ finalizedSavedGroup ? 'Cotización definitiva' : 'Cotización multiQUO pendiente' }}</p>
              <h3 class="mt-1 text-xl font-black">Cotización {{ savedQuoteGroup.parentQuoteNumber }}</h3>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Grupo {{ savedQuoteGroup.parentQuoteNumber }} · {{ savedQuoteGroup.alternatives.length }} opciones dentro de una sola QUO · {{ selectedPoeIds.length }} POE. Despliegue cada alternativa para consultar el flete, cargos opcionales y totales guardados.</p>
            </div>
            <div v-for="subRate in orderedSavedGroupRates" :key="subRate.id" class="crystal-soft overflow-hidden">
              <button type="button" class="saved-quote-accordion-toggle flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 p-4 text-left md:p-5" :aria-expanded="Boolean(expandedSavedQuotePanels[subRate.id])" @click="toggleSavedQuotePanel(subRate.id)">
                <div class="min-w-0">
                  <p class="text-xs font-black text-[var(--dh-primary)]">{{ subRate.quoNumber || subRate.rateCode }} <span v-if="subRate.id === primarySavedGroupAlternative?.rateId">· PRINCIPAL SELECCIONADA</span></p>
                  <h4 class="mt-1 text-base font-black">{{ subRate.poeName }} · {{ subRate.carrierName || 'Naviera sin asignar' }}</h4>
                  <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ subRate.polName }} → {{ subRate.poeName }} → {{ subRate.podName || 'POD pendiente' }} · {{ savedQuoteGroup.alternatives.find(item => item.rateId === subRate.id)?.haulageMode === 'Merchant' ? 'Merchant Haulage' : 'Carrier Haulage' }}</p>
                </div>
                <div class="flex items-center gap-3">
                  <strong class="text-sm">{{ formatMoney(Number(subRate.totalSaleAmount || 0), savedRateCurrencyValue(subRate)) }}</strong>
                  <span class="text-xs font-semibold text-[var(--dh-primary)]">{{ expandedSavedQuotePanels[subRate.id] ? 'Ocultar' : 'Desplegar' }}</span>
                  <ChevronDown class="h-5 w-5 text-[var(--dh-text-muted)] transition-transform" :class="expandedSavedQuotePanels[subRate.id] ? 'rotate-180' : ''" />
                </div>
              </button>
              <div v-if="expandedSavedQuotePanels[subRate.id]" class="border-t border-[var(--dh-border)] px-4 pb-5 pt-4 md:px-5">
                <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-[10px] font-black uppercase">Ocean Freight</p><strong class="text-sm">{{ formatMoney(subRate.rateDetails.filter(item => item.costDetailType === 'Freight').reduce((total, item) => total + Number(item.saleAmount || 0) * Number(item.quantity || 1), 0), savedRateCurrencyValue(subRate)) }}</strong></div>
                  <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-[10px] font-black uppercase">Costo</p><strong class="text-sm">{{ formatMoney(Number(subRate.totalCostAmount || 0), savedRateCurrencyValue(subRate)) }}</strong></div>
                  <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-[10px] font-black uppercase">Venta</p><strong class="text-sm">{{ formatMoney(Number(subRate.totalSaleAmount || 0), savedRateCurrencyValue(subRate)) }}</strong></div>
                  <div class="rounded-xl bg-[var(--dh-input)] p-3"><p class="text-[10px] font-black uppercase">Ruta de la naviera</p><strong class="break-words text-xs">{{ subRate.carrierRoute || 'Por confirmar' }}</strong></div>
                </div>
                <div class="mt-4 overflow-x-auto rounded-xl border border-[var(--dh-border)]">
                  <DhDataTable compact :rows="subRate.rateDetails"
                    :columns="[
                      { key: 'field0', label: 'Rubro', group: 'Concepto' },
                      { key: 'field1', label: 'Base', group: 'Concepto' },
                      { key: 'field2', label: 'Cantidad', group: 'Concepto' },
                      { key: 'field3', label: 'Moneda', group: 'Importes' },
                      { key: 'field4', label: 'Costo', group: 'Importes', align: 'right' },
                      { key: 'field5', label: 'Venta', group: 'Importes', align: 'right' }
                    ]" :row-key="(line, rowIndex) => line.id" :row-clickable="false">
                    <template #cell-field0="{ row: line, index: rowIndex }"><div><strong>{{ line.name }}</strong><p v-if="line.notes" class="mt-1 whitespace-pre-wrap text-[10px]">{{ line.notes }}</p></div></template>
                    <template #cell-field1="{ row: line, index: rowIndex }"><div>{{ line.chargeBasis }}</div></template>
                    <template #cell-field2="{ row: line, index: rowIndex }"><div>{{ line.quantity }}</div></template>
                    <template #cell-field3="{ row: line, index: rowIndex }"><div>{{ detailCurrencyValue(line) }}</div></template>
                    <template #cell-field4="{ row: line, index: rowIndex }"><div class="text-right">{{ formatMoney(Number(line.costAmount) * Number(line.quantity || 1), detailCurrencyValue(line)) }}</div></template>
                    <template #cell-field5="{ row: line, index: rowIndex }"><div class="text-right font-black">{{ formatMoney(Number(line.saleAmount) * Number(line.quantity || 1), detailCurrencyValue(line)) }}</div></template>
                  </DhDataTable>
                </div>
                <div class="mt-4 flex justify-end">
                  <DhButton v-if="canAcceptSavedAlternative(subRate.id)" size="sm" :disabled="commercialStatusSaving"
                    @click="startGroupedAcceptance(subRate.id)">Aceptar esta opción ({{ savedQuoteGroup.alternatives.find(item => item.rateId === subRate.id)?.suffix }})</DhButton>
                  <DhButton size="sm" variant="secondary" @click="router.push({ name: 'pricing-rate-wizard', params: { rateId: subRate.id }, query: { mode: 'view' } })">Ver detalles de esta opción</DhButton>
                </div>
              </div>
            </div>
          </section>

          <div class="crystal-soft p-5">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Estado comercial</p>
                <div class="mt-2 flex flex-wrap items-center gap-2">
                  <DhBadge
                    :label="commercialRateTypeLabel"
                    :variant="isMasterTariff ? 'primary' : isClientTariff ? 'success' : 'warning'"
                  />
                  <DhBadge :label="commercialStatusLabel(editingRate.status)" :variant="editingRate.status === 'AcceptedByClient' ? 'success' : editingRate.status === 'RejectedByClient' ? 'danger' : 'neutral'" />
                  <DhBadge v-if="editingRate.pendingReapproval" label="Pendiente de reaprobación" variant="warning" />
                  <DhBadge v-if="editingRate.sellerReceivedAtUtc" label="Recibida por vendedor" variant="success" />
                  <DhBadge :label="`REV ${editingRate.revisionNumber || 1}`" variant="neutral" />
                  <DhBadge v-if="screen09AllIn" label="ALL IN" variant="success" />
                  <DhBadge v-if="confirmedOperationsReferences.length" :label="linkedOperationsCountLabel" variant="primary" />
                  <DhBadge v-else-if="historicalOperationsReferences.length" :label="historicalOperationsReferences.length + ' referencias IDTRA'" variant="neutral" />
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <template v-if="isMasterTariff">
                  <DhButton size="sm" @click="applyMasterTariff">Aplicar a cliente</DhButton>
                  <span class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-2 text-[11px] font-bold text-[var(--dh-text-muted)]">
                    El maestro no se acepta ni se rechaza.
                  </span>
                </template>
                <template v-else-if="!isSavedDraft && currentCommercialStatus !== 'PendingApproval'">
                  <DhButton v-if="canMarkSent || canResendPendingReapproval" size="sm" variant="secondary" :disabled="commercialStatusSaving" @click="markCurrentRateSent">{{ canResendPendingReapproval ? 'Reenviar al vendedor' : editingRate.pendingReapproval ? 'Enviar revisión' : 'Enviada' }}</DhButton>
                  <DhButton v-if="!savedQuoteGroup && canAcceptOrReject" size="sm" :disabled="commercialStatusSaving" @click="startCommercialDecision('accept')">Aceptada</DhButton>
                  <span v-else-if="savedQuoteGroup && !finalizedSavedGroup" class="text-xs font-semibold text-[var(--dh-text-muted)]">Elija una de las opciones de esta QUO para aceptar.</span>
                  <DhButton v-if="canAcceptOrReject" size="sm" variant="danger" :disabled="commercialStatusSaving" @click="startCommercialDecision('reject')">Rechazada</DhButton>
                  <DhButton v-if="canLinkAnotherQuote" size="sm" variant="secondary" :disabled="commercialStatusSaving" @click="openLinkedQuoteModal(editingRate.id)">Cliente aceptó otra QUO</DhButton>
                  <DhButton
                    v-if="editingRate.status === 'AcceptedByClient' && canUpdateRateStatus"
                    size="sm"
                    variant="secondary"
                    :disabled="commercialStatusSaving"
                    @click="openAcceptanceNotificationResendModal"
                  >
                    Reenviar notificación
                  </DhButton>
                </template>
              </div>
            </div>
            <div v-if="editingRate.status === 'QUOVinculada' && editingRate.linkedAcceptedRateId" class="mt-3 rounded-xl border border-[var(--dh-border)] p-3 text-xs font-semibold">
              QUO aceptada vinculada:
              <router-link :to="{ name: 'pricing-rate-wizard', params: { rateId: editingRate.linkedAcceptedRateId }, query: { mode: 'view' } }" class="ml-1 font-black text-[var(--dh-primary)] underline">
                {{ linkedAcceptedQuoteLoading ? 'Consultando número de QUO…' : linkedAcceptedQuoteNumber(linkedAcceptedQuote) }}
              </router-link>
              <p class="mt-1 text-[var(--dh-text-muted)]">Esta tarifa no se contabiliza como vencida ni como no aceptada.</p>
            </div>
            <div v-if="canCancelAccepted" class="mt-3 flex flex-wrap justify-end">
              <DhButton size="sm" variant="danger" :disabled="commercialStatusSaving" @click="startAcceptedRateCancellation">Cancelar cotización</DhButton>
            </div>
            <p v-if="!isSavedDraft && currentCommercialStatus !== 'PendingApproval'" class="mt-3 text-xs font-semibold text-[var(--dh-text-muted)]">
              {{ isMasterTariff
                ? 'El tarifario maestro permanece reutilizable durante su vigencia. Aplicarlo crea una nueva QUO del cliente; la aceptación o rechazo se registra únicamente sobre esa QUO hija.'
                : currentCommercialStatus === 'AcceptedByClient'
                  ? 'La tarifa fue aceptada. Si el cliente cancela o retira su aceptación, use Cancelar cotización e indique el motivo.'
                  : editingRate.pendingReapproval && currentCommercialStatus === 'Sent'
                  ? 'Esta revisión ya fue enviada, pero sigue pendiente de reaprobación del vendedor. Puede volver a enviarle el PDF sin cambiar el estado comercial.'
                  : editingRate.pendingReapproval && currentCommercialStatus === 'ApprovedByManagement'
                  ? 'La revisión fue autorizada por gerencia y ya puede enviarse al vendedor.'
                  : canApproveLowMargin && currentCommercialStatus === 'Open'
                  ? 'Con el permiso Aprobar margen bajo puede registrar la tarifa como Aceptada o Rechazada directamente desde Abierta, sin marcarla primero como Enviada.'
                  : 'Una tarifa Abierta puede marcarse Enviada. Después de Enviada puede registrarse como Aceptada o Rechazada.' }}
            </p>

            <div v-if="commercialAction === 'accept'" class="mt-4 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4">
              <p v-if="groupedAcceptanceRateId" class="mb-3 text-sm font-black">
                Aceptar opción {{ savedQuoteGroup?.alternatives.find(option => option.rateId === groupedAcceptanceRateId)?.suffix }} de {{ savedQuoteGroup?.parentQuoteNumber }}.
                La otra opción no se marcará como rechazada.
              </p>
              <p class="text-sm font-black">Aceptar tarifa</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                Al confirmar la aceptación definitiva de esta QUO, Operations creará el trámite
                y generará su IDTRA automáticamente si no tiene uno vinculado.
              </p>
              <div v-if="manualReservedIdtra || historicalIdtra(manualLinkRate?.operationalIdtraOverride ? manualLinkRate.operationalIdtraNumber : manualLinkRate?.idtraNumber)" class="mt-3">
                <DhBadge :label="'IDTRA actual: ' + (manualReservedIdtra || historicalIdtra(manualLinkRate?.operationalIdtraOverride ? manualLinkRate.operationalIdtraNumber : manualLinkRate?.idtraNumber))" variant="neutral" />
              </div>
              <div v-if="canLinkManualIdtra" data-testid="pricing-acceptance-idtra" class="mt-3 space-y-2">
                <div class="flex flex-wrap items-end gap-2">
                  <div class="min-w-0 flex-1"><DhInput v-model="manualIdtraSearch" label="Buscar IDTRA (opcional)" placeholder="Número de IDTRA" :disabled="commercialStatusSaving || manualLinkBusy" /></div>
                  <DhButton size="sm" variant="secondary" label="Buscar" :loading="manualLinkBusy" :disabled="commercialStatusSaving || manualLinkBusy || !manualIdtraSearch.trim()" @click="searchManualIdtras" />
                </div>
                <DhSelect v-if="manualIdtraCandidates.length" searchable v-model="manualIdtraSelection" :disabled="commercialStatusSaving || manualLinkBusy" label="IDTRA existente (opcional)" :options="manualIdtraCandidates.map(row => ({ value: row.id, label: row.idtra + ' · ' + row.modalityCode }))" />
                <DhButton v-if="manualIdtraSearch.trim()" size="sm" variant="secondary" label="Cancelar búsqueda" :disabled="commercialStatusSaving || manualLinkBusy" @click="clearManualIdtraSearch" />
                <DhButton v-if="manualIdtraSelection" size="sm" variant="secondary" label="Quitar selección" :disabled="commercialStatusSaving || manualLinkBusy" @click="manualIdtraSelection = ''; manualLinkError = ''" />
                <p v-if="manualLinkError" role="alert" class="text-xs text-[var(--dh-text-muted)]">{{ manualLinkError }}</p>
              </div>
              <p v-if="manualLinkMessage" class="mt-2 text-xs text-[var(--dh-text-muted)]">{{ manualLinkMessage }}</p>
              <div class="mt-3">
                <DhTextarea
                  v-model="commercialOtherReferences"
                  label="Otras referencias (opcional)"
                  placeholder="BL, HBL, PO, contenedor, referencia interna..."
                  :rows="2"
                  :error="commercialOtherReferencesError || undefined"
                />
              </div>
              <p class="mt-2 text-xs font-semibold text-[var(--dh-text-muted)]">
                Las otras referencias permanecen solo en Dhole. La apertura automática requiere una cuenta CRM vinculada
                y la comunicación activa entre Pricing y Operations.
              </p>
              <div class="mt-4 flex flex-wrap justify-end gap-2">
                <DhButton variant="secondary" :disabled="commercialStatusSaving || manualLinkBusy" @click="commercialAction = null">Cancelar</DhButton>
                <DhButton :loading="commercialStatusSaving" :disabled="commercialStatusSaving || commercialAcceptanceInvalid || manualLinkBusy || manualSearchUnresolved"
                  @click="submitCommercialDecision">Confirmar aceptación</DhButton>
              </div>
            </div>

            <div v-if="commercialAction === 'reject'" class="mt-4 rounded-2xl border border-red-400/30 bg-red-400/10 p-4">
              <p class="text-sm font-black">Rechazar tarifa</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">El motivo es obligatorio y quedará guardado en la tarifa y visible en la cotización.</p>
              <DhTextarea v-model="commercialRejectionReason" class="mt-3" label="Motivo de rechazo" placeholder="Indique por qué el cliente rechazó la tarifa" :rows="4" />
              <div class="mt-3 flex flex-wrap justify-end gap-2">
                <DhButton variant="secondary" :disabled="commercialStatusSaving" @click="commercialAction = null">Cancelar</DhButton>
                <DhButton variant="danger" :loading="commercialStatusSaving" :disabled="commercialStatusSaving || !commercialRejectionReason.trim()" @click="submitCommercialDecision">Confirmar rechazo</DhButton>
              </div>
            </div>

            <p v-if="commercialActionError" class="mt-3 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs font-black text-red-600 dark:text-red-300">{{ commercialActionError }}</p>
            <div v-if="['RejectedByClient', 'Cancelled'].includes(editingRate.status) && editingRate.closedReason" class="mt-4 rounded-2xl border border-red-400/30 bg-red-400/10 p-4">
              <p class="text-[10px] font-black uppercase tracking-[0.14em] text-red-600 dark:text-red-300">{{ editingRate.status === 'Cancelled' ? 'Motivo de cancelación' : 'Motivo de rechazo' }}</p>
              <p class="mt-2 whitespace-pre-wrap text-sm font-bold">{{ editingRate.closedReason }}</p>
            </div>
          </div>

          <div class="grid gap-4 lg:grid-cols-3">
            <div class="crystal-soft p-5">
              <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Identificación</p>
              <p class="mt-3 text-lg font-black">{{ editingRate.quoNumber || editingRate.rateCode }}</p>
              <p class="mt-1 text-sm font-bold">QUO comercial: {{ editingRate.quoNumber || '—' }}</p>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <DhBadge
                  :label="commercialRateTypeLabel"
                  :variant="isMasterTariff ? 'primary' : isClientTariff ? 'success' : 'warning'"
                />
                <span
                  v-if="isClientTariff"
                  class="text-[11px] font-bold text-[var(--dh-text-muted)]"
                >
                  Derivada de tarifario · REV {{ editingRate.sourceTariffRevisionNumber || 1 }}
                </span>
              </div>
              <div v-if="editingRate.otherReferences?.trim()" class="mt-3 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-2">
                <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Otras referencias · Solo Dhole</p>
                <p class="mt-1 whitespace-pre-wrap break-words text-xs font-semibold text-[var(--dh-text)]">{{ editingRate.otherReferences }}</p>
              </div>
              <p class="mt-1 break-words text-xs font-semibold text-[var(--dh-text-muted)]">{{ rateDisplayName(editingRate) }}</p>
            </div>
            <div class="crystal-soft p-5">
              <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Cliente y operación</p>
              <p class="mt-3 text-lg font-black">{{ editingRate.clientName || 'Cliente sin definir' }}</p>
              <p class="mt-1 text-sm font-bold">Ejecutivo: {{ editingRate.executiveName || 'Sin asignar' }}</p>
              <p class="mt-1 text-sm font-bold">{{ direction }} · {{ form.modality }} · {{ form.shipmentMode }}</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Incoterm {{ displayValue(selectedIncoterm) || editingRate.incotermName || editingRate.incotermCode || '—' }}</p>
            </div>
            <div class="crystal-soft p-5">
              <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Vigencia y cambio</p>
              <p class="mt-3 text-sm font-bold">{{ formatDate(editingRate.validFrom) }} → {{ formatDate(editingRate.validTo) }}</p>
              <p v-if="editingRate.shipmentMode !== 'Lcl' && form.modality !== 'Air'" class="mt-1 text-sm font-bold">Días libres: {{ editingRate.freeDays }}</p>
              <p class="mt-1 text-sm font-bold">Tránsito: {{ editingRate.transitTime || 'Por confirmar' }}</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">TC venta: {{ Number(editingRate.exchangeRateSale || editingRate.exchangeRateApplied || 0).toLocaleString('es-CR', { minimumFractionDigits: 2 }) }}</p>
            </div>
          </div>

          <DhCard data-testid="pricing-screen9-operations-idtra-status" title="IDTRAs vinculados" :icon="FolderPlus" padding="sm">
            <template #actions>
              <DhBadge :label="(canManagePersistedIdtra && !persistedIdtraReadError ? persistedIdtraCurrent.filter(row => row.confirmed).length : confirmedOperationsReferences.length) + ' confirmados'" variant="primary" />
              <DhBadge :label="pendingIdtraReferences + ' pendientes'" :variant="pendingIdtraReferences ? 'warning' : 'neutral'" />
              <DhButton v-if="authStore.hasScope('operations.case.read') && !confirmedOperationsReferences.length" size="sm" variant="ghost" label="Ver trámites" @click="router.push({ name: 'operations-cases' })" />
            </template>
            <p v-if="editingRate.status !== 'AcceptedByClient' && !confirmedOperationsReferences.length && !pendingIdtraReferences" class="text-sm text-[var(--dh-text-muted)]">Se genera automáticamente al aceptar.</p>
            <p v-if="editingRate.status === 'AcceptedByClient' && !confirmedOperationsReferences.length && !persistedIdtraCurrent.some(row => row.confirmed) && !pendingIdtraReferences && operationsIdtraState !== 'loading'" class="text-sm text-[var(--dh-text-muted)]">Apertura aún no confirmada por Operations.</p>
            <p v-if="persistedIdtraBlocked" role="status" class="mb-2 text-sm">{{ persistedIdtraBlocked }}</p>
            <form v-if="canSeePersistedIdtraActions && persistedIdtraContext" class="mb-4 space-y-2" @submit.prevent="persistedIdtra.lookup">
              <div class="flex flex-wrap items-end gap-2">
                <div class="min-w-0 flex-1"><DhInput v-model="persistedIdtraSearch" :disabled="!canManagePersistedIdtra" label="Buscar IDTRA" placeholder="IDTRA12964, IDTRA999.12964 o 12964" /></div>
                <DhButton size="sm" type="submit" variant="secondary" label="Buscar" :loading="persistedIdtraBusy" :disabled="!canManagePersistedIdtra || persistedIdtraBusy || !persistedIdtraSearch.trim()" />
              </div>
              <DhSelect v-if="persistedIdtraCandidates.length" v-model="persistedIdtraSelection" searchable label="Expediente" :options="persistedIdtraCandidates.map(row => ({ value: row.id, label: row.idtra + ' · ' + row.modalityCode }))" />
              <DhButton size="sm" type="button" label="Vincular IDTRA" :disabled="!canManagePersistedIdtra || !persistedIdtraChosen || persistedIdtraSaving" @click="persistedIdtraChosen && savePersistedIdtra(persistedIdtraChosen)" />
            </form>
            <p v-if="persistedIdtraError || persistedIdtraReadError" role="alert" class="mb-2 text-sm">{{ persistedIdtraError || persistedIdtraReadError }}</p>
            <p v-if="!canManagePersistedIdtra && operationsIdtraState === 'error'" role="alert" class="mb-2 text-sm">{{ operationsIdtraError }}</p>
            <p v-if="persistedIdtraMessage" role="status" class="mb-2 text-sm">{{ persistedIdtraMessage }}</p>
            <ul v-if="canManagePersistedIdtra" class="divide-y divide-[var(--dh-border)]">
              <li v-for="linkedCase in persistedIdtraCurrent.filter(row => !row.detached || row.linkPending)" :key="linkedCase.id" class="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p class="text-sm font-bold">{{ linkedCase.idtra }}</p>
                  <p class="text-xs text-[var(--dh-text-muted)]">
                    {{ linkedCase.apertureType === 'MANUAL' ? 'Manual' : 'Automática' }} ·
                    {{ departmentStatusLabel(linkedCase.departmentCode, undefined, linkedCase.status) }}
                    <span v-if="linkedCase.departmentCode"> · {{ linkedCase.departmentCode.replaceAll('_', ' ') }}</span>
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <DhBadge :label="linkedCase.linkPending ? 'Cambio pendiente' : linkedCase.confirmed ? 'Confirmado' : 'Pendiente'" :variant="linkedCase.linkPending || !linkedCase.confirmed ? 'warning' : 'primary'" />
                  <DhButton v-if="authStore.hasScope('operations.case.read')" size="sm" variant="secondary" :icon="ExternalLink" label="Abrir expediente" :aria-label="'Abrir expediente ' + linkedCase.idtra" @click="router.push({ name: 'operations-case-detail', params: { id: linkedCase.id } })" />
                  <DhButton v-if="linkedCase.confirmed && authStore.hasScope('operations.quo.unlink')" size="sm" variant="secondary" label="Desvincular" :aria-label="'Desvincular ' + linkedCase.idtra" :disabled="persistedIdtraSaving || linkedCase.linkPending" @click="savePersistedIdtra(linkedCase, true)" />
                </div>
              </li>
            </ul>
            <ul v-else class="divide-y divide-[var(--dh-border)]">
              <li v-for="linkedCase in linkedOperationsCases" :key="linkedCase.id" class="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p class="text-sm font-bold">{{ linkedCase.idtra }}</p>
                  <p class="text-xs text-[var(--dh-text-muted)]">{{ linkedCase.apertureType === 'MANUAL' ? 'Manual' : 'Automática' }} · {{ departmentStatusLabel(linkedCase.departmentCode, linkedCase.departmentStatus, linkedCase.status, linkedCase.originStatusCode) }}</p>
                </div>
                <DhButton size="sm" variant="secondary" :icon="ExternalLink" label="Abrir expediente" :aria-label="'Abrir expediente ' + linkedCase.idtra" @click="router.push({ name: 'operations-case-detail', params: { id: linkedCase.id } })" />
              </li>
            </ul>
            <div v-if="!canManagePersistedIdtra && confirmedWithoutVisibleCase.length" class="flex flex-wrap gap-2">
              <DhBadge v-for="reference in confirmedWithoutVisibleCase" :key="reference" :label="reference" variant="primary" />
            </div>
            <ul v-if="historicalOperationsReferences.length" class="divide-y divide-[var(--dh-border)]">
              <li v-for="reference in historicalOperationsReferences.filter(id => !verifiedDetached.has(idtraIdentity(id)) && !persistedIdtraCurrent.some(row => idtraIdentity(row.idtra) === idtraIdentity(id)))" :key="reference" class="flex flex-wrap items-center justify-between gap-2 py-2">
                <span class="text-sm">{{ reference }} · Referencia pendiente</span>
                <DhButton v-if="canManagePersistedIdtra" size="sm" variant="secondary" label="Verificar IDTRA" :aria-label="'Verificar ' + reference" :disabled="persistedIdtraSaving" @click="verifyPersistedIdtra(reference)" />
              </li>
            </ul>
            <DhButton v-if="canManagePersistedIdtra && verifiedReconciliation" size="sm" variant="secondary"
              :label="'Conciliar ' + verifiedReconciliation.idtra" :disabled="persistedIdtraSaving"
              @click="verifiedReconciliation && savePersistedIdtra(verifiedReconciliation, false, true)" />
            <DhButton v-if="canManagePersistedIdtra && persistedIdtraSearch.trim()" size="sm" variant="ghost" label="Verificar IDTRA" :disabled="persistedIdtraSaving" @click="verifyPersistedIdtra(persistedIdtraSearch)" />
          </DhCard>

          <div class="crystal-soft p-5">
            <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Ruta, proveedor y servicios</p>
            <div class="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div><span class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Ruta</span><p class="mt-1 font-bold">{{ editingRate.polName }} → {{ editingRate.poeName }}<span v-if="editingRate.podName"> → {{ editingRate.podName }}</span></p></div>
              <div v-if="form.modality !== 'Air'"><span class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Naviera / proveedor</span><p class="mt-1 font-bold">{{ editingRate.carrierName || 'Sin asignar' }}</p></div>
              <div><span class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Agente</span><p class="mt-1 font-bold">{{ editingRate.agentName || 'Sin asignar' }}</p></div>
              <div><span class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Equipo</span><p class="mt-1 font-bold">{{ editingRate.containerQuantity }} × {{ editingRate.containerTypeName }}</p></div>
            </div>
            <div class="mt-4">
              <span class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Servicios</span>
              <div class="mt-2 flex flex-wrap gap-2">
                <DhBadge v-for="service in editingRate.services || []" :key="service.id" :label="service.name" variant="neutral" />
                <span v-if="!(editingRate.services || []).length" class="text-xs font-semibold text-[var(--dh-text-muted)]">Sin servicios asociados</span>
              </div>
            </div>
            <div v-if="editingRate.pickupAddress" class="mt-4 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 text-sm font-semibold">
              <span v-if="String(editingRate.incotermName || editingRate.incotermCode || '').toUpperCase().includes('EXW')">
                Recolección EXW: {{ editingRate.pickupAddress }}
              </span>
              <span v-else>
                WHS {{ String(editingRate.incotermName || '').toUpperCase().includes('FOB') ? 'FOB' : 'FCA' }}: {{ editingRate.pickupAddress }}
              </span>
            </div>
          </div>

          <!-- A historical EXW quotation without a persisted pickup must never
               pretend that a synthetic zero-price row was already quoted. -->
          <div
            v-if="editingRate.shipmentMode === 'Lcl'
              && /EXW/i.test(String(editingRate.incotermName ?? editingRate.incotermCode ?? ''))
              && !includedLines.some((line) => line.section === 'pickup_origin')"
            class="rounded-xl border border-amber-400/40 bg-amber-400/10 p-4"
            role="status"
          >
            <p class="text-sm font-black text-amber-600">Recolecta EXW pendiente de cotizar</p>
            <p class="mt-1 text-xs font-semibold text-[var(--dh-text-soft)]">
              Esta tarifa guardada no contiene un cargo de recolecta. Edítela, registre costo y venta en Pantalla 7
              y guárdela para incorporar el rubro al detalle, totales y PDF. No se agrega un precio ficticio.
            </p>
            <DhButton v-if="canUpdateRateStatus" class="mt-3" variant="secondary" size="sm" @click="editCurrentRate">
              Editar recolecta
            </DhButton>
          </div>

          <PricingRateAttachments :rate-id="editingRate.id" :final-documents="finalBackupDocuments" />

          <div v-if="canUpdateRateStatus" class="flex justify-end">
            <DhButton type="button" size="sm" variant="secondary" @click="editCurrentRate">Configurar ALL IN</DhButton>
          </div>

          <div v-if="screen09AllIn" class="crystal-soft p-5" data-testid="screen09-all-in">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Presentación comercial</p>
                <DhBadge label="ALL IN" variant="success" />
              </div>
              <DhButton size="sm" variant="secondary" :aria-expanded="showAllInInternalLines" @click="showAllInInternalLines = !showAllInInternalLines">{{ showAllInInternalLines ? 'Ocultar desglose interno' : 'Ver desglose interno / Excel' }}</DhButton>
            </div>
            <div v-if="screen09AllInSummary" class="mt-4 overflow-x-auto rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)]">
              <DhDataTable layout="matrix" class="w-full text-left text-sm">
                <thead class="bg-[var(--dh-card-hover)] text-[10px] font-black uppercase text-[var(--dh-text-muted)]">
                  <tr><th class="px-4 py-3">Concepto</th><th class="px-4 py-3 text-right">Subtotal</th><th class="px-4 py-3 text-right">IVA</th><th class="px-4 py-3 text-right">Total</th></tr>
                </thead>
                <tbody><tr><td class="px-4 py-4 font-black">ALL IN</td><td class="px-4 py-4 text-right font-semibold">{{ formatMoney(screen09AllInSummary.subtotal, screen09AllInSummary.currency) }}</td><td class="px-4 py-4 text-right">{{ formatMoney(screen09AllInSummary.tax, screen09AllInSummary.currency) }}</td><td class="px-4 py-4 text-right font-black text-[var(--dh-primary)]">{{ formatMoney(screen09AllInSummary.total, screen09AllInSummary.currency) }}</td></tr></tbody>
              </DhDataTable>
            </div>
            <p v-else class="mt-3 text-sm font-semibold text-[var(--dh-text-muted)]">No se puede consolidar el importe con la información comercial y el tipo de cambio registrados. Consulte el desglose interno.</p>
          </div>

          <div v-show="!screen09AllIn || showAllInInternalLines" class="crystal-soft overflow-hidden p-0">
            <div class="border-b border-[var(--dh-border)] px-5 py-4">
              <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Líneas completas de la tarifa</p>
            </div>
            <div class="overflow-x-auto">
              <DhDataTable layout="matrix" class="min-w-[1180px] w-full text-left text-xs">
                <thead class="bg-[var(--dh-card-hover)] text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">
                  <tr><th class="px-4 py-3">Rubro</th><th class="px-4 py-3">Base</th><th class="px-4 py-3">Cant.</th><th class="px-4 py-3">Divisa</th><th class="px-4 py-3">Facturar / cobrar a</th><th class="px-4 py-3 text-right">Costo unit.</th><th class="px-4 py-3 text-right">Venta unit.</th><th class="px-4 py-3 text-right">Venta subtotal</th><th class="px-4 py-3 text-right">IVA</th><th class="px-4 py-3 text-right">Venta total</th></tr>
                </thead>
                <tbody>
                  <tr v-for="line in orderedCompleteRateLines" :key="line.key" class="border-t border-[var(--dh-border)]">
                    <td class="px-4 py-3">
                      <strong>{{ line.name }}</strong>
                      <p v-if="line.notes" class="mt-1 max-w-[360px] whitespace-pre-wrap text-[10px] font-semibold text-[var(--dh-text-muted)]">{{ line.notes }}</p>
                    </td>
                    <td class="px-4 py-3">{{ quoteShownBasis(line) }}</td>
                    <td class="px-4 py-3">{{ quoteShownQuantity(line).toLocaleString('es-CR') }}</td>
                    <td class="px-4 py-3 font-black">{{ detailCurrencyValue(line) }}</td>
                    <td class="px-4 py-3 font-semibold">{{ line.billToClient || '—' }}</td>
                    <td class="px-4 py-3 text-right">{{ formatMoney(quoteShownUnitCost(line), canonicalCurrencyCode(line)) }}</td>
                    <td class="px-4 py-3 text-right">
                      {{ formatMoney(quoteShownUnitSale(line), canonicalCurrencyCode(line)) }}
                    </td>
                    <td class="px-4 py-3 text-right font-semibold">
                      {{ formatMoney(quoteShownSubtotal(line), canonicalCurrencyCode(line)) }}
                    </td>
                    <td
                      class="px-4 py-3 text-right font-semibold"
                      :class="quoteShownTax(line) > 0 ? 'text-[var(--dh-primary)]' : 'text-[var(--dh-text-muted)]'"
                    >
                      {{ formatMoney(quoteShownTax(line), canonicalCurrencyCode(line)) }}
                    </td>
                    <td class="px-4 py-3 text-right font-black">
                      {{ formatMoney(quoteShownTotal(line), canonicalCurrencyCode(line)) }}
                    </td>
                  </tr>
                </tbody>
              </DhDataTable>
            </div>
          </div>

          <div class="crystal-soft p-5">
            <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Totales de la oferta</p>
            <div class="mt-4 overflow-x-auto rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)]">
              <div class="min-w-[520px]">
                <div class="grid grid-cols-[minmax(120px,1fr)_minmax(160px,1fr)_minmax(160px,1fr)] gap-3 border-b border-[var(--dh-border)] px-4 py-3 text-[10px] font-black uppercase text-[var(--dh-text-muted)]"><span>Concepto</span><span>USD</span><span>CRC</span></div>
                <div class="grid grid-cols-[minmax(120px,1fr)_minmax(160px,1fr)_minmax(160px,1fr)] gap-3 border-b border-[var(--dh-border)] px-4 py-3 text-sm"><strong>Subtotal</strong><strong>{{ formatMoney(totalSaleBeforeTaxUsd, 'USD') }}</strong><strong>{{ formatMoney(totalSaleBeforeTaxCrc, 'CRC') }}</strong></div>
                <div class="grid grid-cols-[minmax(120px,1fr)_minmax(160px,1fr)_minmax(160px,1fr)] gap-3 border-b border-[var(--dh-border)] px-4 py-3 text-sm"><strong>IVA</strong><strong>{{ formatMoney(totalTaxUsd, 'USD') }}</strong><strong>{{ formatMoney(totalTaxCrc, 'CRC') }}</strong></div>
                <div class="grid grid-cols-[minmax(120px,1fr)_minmax(160px,1fr)_minmax(160px,1fr)] gap-3 bg-[rgb(var(--dh-primary-rgb)/0.07)] px-4 py-4 text-base"><strong>Total</strong><strong class="text-[var(--dh-primary)]">{{ formatMoney(totalSaleUsd, 'USD') }}</strong><strong class="text-[var(--dh-primary)]">{{ formatMoney(totalSaleCrc, 'CRC') }}</strong></div>
              </div>
            </div>
            <div class="mt-4 grid gap-3 md:grid-cols-3 text-sm">
              <div><span class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Costo</span><p class="mt-1 font-black">{{ formatMoney(totalCostUsd, 'USD') }} / {{ formatMoney(totalCostCrc, 'CRC') }}</p></div>
              <div><span class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Utilidad</span><p class="mt-1 font-black">{{ formatMoney(totalUtilityUsd, 'USD') }} / {{ formatMoney(totalUtilityCrc, 'CRC') }}</p></div>
              <div><span class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Margen</span><p class="mt-1 font-black">{{ totalMarginPercentage.toFixed(2) }}%</p></div>
            </div>
          </div>

          <div class="grid gap-4 lg:grid-cols-3">
            <div class="crystal-soft p-5"><p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Tarifa incluye</p><p class="mt-3 whitespace-pre-wrap text-sm font-semibold">{{ editingRate.includes || '—' }}</p></div>
            <div class="crystal-soft p-5"><p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Sujeta a</p><p class="mt-3 whitespace-pre-wrap text-sm font-semibold">{{ editingRate.subjectTo || '—' }}</p></div>
            <div class="crystal-soft p-5"><p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Tarifa no incluye</p><p class="mt-3 whitespace-pre-wrap text-sm font-semibold">{{ editingRate.excludes || '—' }}</p></div>
          </div>

          <div data-screen09-rate-comments class="crystal-soft p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Comentarios de la tarifa</p>
              <span v-if="rateComments" class="rounded-full border border-[var(--dh-border)] px-3 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-primary)]">Registrado</span>
            </div>
            <p v-if="rateComments" class="mt-3 whitespace-pre-wrap text-sm font-semibold leading-6 text-[var(--dh-text)]">{{ rateComments }}</p>
            <p v-else-if="rateCommentsError" class="mt-3 text-xs font-bold text-amber-700 dark:text-amber-300">{{ rateCommentsError }}</p>
            <p v-else class="mt-3 text-sm font-semibold text-[var(--dh-text-muted)]">Sin comentarios registrados</p>
          </div>
        </div>
      </template>
    </section>

    <div class="crystal-footer crystal-footer--sticky flex items-center justify-between gap-2 p-3" role="navigation" aria-label="Navegación del asistente">
      <DhButton variant="secondary" :disabled="step === 1 || saving || switchingPoeRoute" @click="multiCarrierSelectionMode && step >= 5 && step <= 8 ? previousSequentialWizard() : previous()"><ChevronLeft class="h-4 w-4" /> {{ previousWizardAction }}</DhButton>
      <div class="min-w-0 text-center">
        <div class="text-xs font-black tracking-[0.14em] text-[var(--dh-text-muted)]">{{ step }} / {{ maxStep }}</div>
        <div v-if="multiCarrierSelectionMode && step >= 5 && step <= 7" class="max-w-[230px] truncate text-[10px] font-semibold text-[var(--dh-text)]">{{ step === 5 ? displayValue(selectedDestination) : currentRouteLabel }}</div>
      </div>
      <DhButton v-if="isEditing && step < maxStep" :disabled="saving" @click="next">Siguiente <ChevronRight class="h-4 w-4" /></DhButton>
      <DhButton v-else-if="!isEditing && multiCarrierSelectionMode && step === 5" :disabled="!currentPoeCarrierIds.length || loadingRates || saving || switchingPoeRoute" @click="advanceSequentialWizard">{{ nextWizardAction }} <ChevronRight class="h-4 w-4" /></DhButton>
      <DhButton v-else-if="!isEditing && multiCarrierSelectionMode && (step === 6 || step === 7)" :disabled="loadingRates || saving || switchingPoeRoute" @click="advanceSequentialWizard">{{ nextWizardAction }} {{ activeCarrierRoutePosition }} / {{ carrierRouteCount }} <ChevronRight class="h-4 w-4" /></DhButton>
      <DhButton v-else-if="!isEditing && step < 8 && ![1, 2, 5].includes(step)" :disabled="loadingRates || saving" @click="next">Continuar <ChevronRight class="h-4 w-4" /></DhButton>
      <div v-else-if="viewOnly && isSavedDraft && (step === 8 || step === 9)" class="flex flex-wrap items-center justify-end gap-2">
        <p v-if="saveButtonFeedback" class="text-xs font-semibold" role="status">{{ saveButtonFeedback }}</p>
        <template v-if="canEditDraft">
          <DhButton variant="secondary" :disabled="saveButtonWorking" @click="editCurrentRate"><Edit3 class="h-4 w-4" /> Editar tarifa</DhButton>
          <DhButton :loading="saveButtonWorking" :disabled="saveButtonWorking || loadingExistingRate" @click="handleSaveRateClick()">Finalizar cotización</DhButton>
        </template>
        <p v-else class="text-xs font-semibold">Se requiere permiso de edición para finalizar la cotización.</p>
      </div>
      <DhButton v-else-if="step === 9 && viewOnly && editingRate" @click="editCurrentRate"><Edit3 class="h-4 w-4" /> Editar tarifa</DhButton>
      <DhButton v-else-if="step === 8 && viewOnly && editingRate" @click="goToStep(9)">Vista completa <ChevronRight class="h-4 w-4" /></DhButton>
      <div v-else-if="step === 8" class="flex flex-wrap items-center justify-end gap-2">
        <p v-if="saveButtonFeedback" class="max-w-lg text-xs font-semibold text-[var(--dh-text)]" role="status" aria-live="polite" data-testid="pricing-save-feedback">{{ saveButtonFeedback }}</p>
        <DhButton v-if="linkedQuoteDuplicateSourceId" variant="secondary" :disabled="!canLinkDuplicateSource || saving" @click="openLinkedQuoteModal(linkedQuoteDuplicateSourceId)">
          Cliente aceptó otra QUO
        </DhButton>
        <DhButton v-if="canEditDraft" variant="secondary" :disabled="saving || uploadingFinalBackups || saveButtonWorking" @click="handleSaveRateClick(true)">
          Guardar borrador
        </DhButton>
        <DhButton v-if="!isSavedDraft || canEditDraft" :disabled="saving || uploadingFinalBackups || saveButtonWorking" @click="handleSaveRateClick()">
          <Check class="h-4 w-4" /> {{ saving ? 'Procesando…' : pendingModificationDelivery ? 'Enviar revisión al vendedor' : isSavedDraft ? 'Finalizar cotización' : isEditing ? 'Guardar tarifa' : 'Crear tarifa' }}
        </DhButton>
        <p v-else class="text-xs font-semibold">Se requiere permiso de edición para guardar o finalizar el borrador.</p>
      </div>
      <span v-else class="text-xs font-bold text-[var(--dh-text-muted)]">Seleccione una alternativa para continuar</span>
    </div>
  </div>
</template>

<style scoped>
.pricing-crystal-shell {
  position: relative;
  isolation: isolate;
  padding-bottom: 0.5rem;
}
.crystal-footer--sticky {
  position: sticky;
  bottom: max(8px, env(safe-area-inset-bottom));
  z-index: 60;
  border-radius: 18px;
  background: var(--dh-card);
  box-shadow: 0 8px 36px rgb(0 0 0 / 0.28);
  backdrop-filter: blur(18px);
}
@media (max-width: 640px) {
  .crystal-footer--sticky { bottom: max(4px, env(safe-area-inset-bottom)); }
}

.crystal-orb {
  position: absolute;
  z-index: -1;
  border-radius: 9999px;
  pointer-events: none;
  filter: blur(76px);
  opacity: 0.22;
  background: rgb(var(--dh-primary-rgb) / 0.48);
}

.crystal-orb--one {
  width: 260px;
  height: 260px;
  top: 70px;
  right: 6%;
}

.crystal-orb--two {
  width: 220px;
  height: 220px;
  top: 420px;
  left: 2%;
  opacity: 0.13;
}

.crystal-panel,
.crystal-stepbar,
.crystal-footer,
.crystal-soft,
.crystal-route-summary,
.crystal-total-card,
.crystal-line,
.crystal-success {
  border: 1px solid color-mix(in srgb, var(--dh-border-strong) 82%, transparent);
  background: color-mix(in srgb, var(--dh-card) 96%, var(--dh-text) 4%);
  box-shadow: 0 26px 76px rgb(15 23 42 / 0.16), inset 0 1px 0 rgb(255 255 255 / 0.34);
  backdrop-filter: blur(34px) saturate(145%);
  -webkit-backdrop-filter: blur(34px) saturate(145%);
}

.crystal-panel {
  border-radius: 30px;
  overflow: visible;
}

.crystal-stepbar,
.crystal-footer {
  border-radius: 22px;
}

.crystal-step {
  min-height: 58px;
  border-radius: 16px;
  border: 1px solid transparent;
  padding: 0.6rem 0.75rem;
  text-align: left;
  color: var(--dh-text-muted);
  transition: 180ms ease;
}

.crystal-step:hover {
  background: rgb(var(--dh-primary-rgb) / 0.05);
}

.crystal-step--active {
  border-color: rgb(var(--dh-primary-rgb) / 0.24);
  background: rgb(var(--dh-primary-rgb) / 0.1);
  color: var(--dh-text);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.24);
}

.crystal-step--done {
  color: var(--dh-text-soft);
  background: color-mix(in srgb, var(--dh-card-hover) 52%, transparent);
}

.crystal-choice,
.crystal-rate-card,
.crystal-empty,
.crystal-flag {
  position: relative;
  border-radius: 22px;
  border: 1px solid color-mix(in srgb, var(--dh-border) 84%, transparent);
  background: color-mix(in srgb, var(--dh-card) 94%, var(--dh-text) 6%);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.24);
  backdrop-filter: blur(30px) saturate(145%);
  -webkit-backdrop-filter: blur(30px) saturate(145%);
  transition: 180ms ease;
}

.crystal-choice {
  min-height: 150px;
  padding: 1.25rem;
  text-align: left;
}

.crystal-choice:hover,
.crystal-rate-card:hover {
  transform: translateY(-2px);
  border-color: rgb(var(--dh-primary-rgb) / 0.32);
  box-shadow: 0 18px 48px rgb(15 23 42 / 0.09), inset 0 1px 0 rgb(255 255 255 / 0.32);
}

.crystal-choice--active,
.crystal-rate-card--active {
  border-color: rgb(var(--dh-primary-rgb) / 0.44);
  background: rgb(var(--dh-primary-rgb) / 0.085);
  box-shadow: 0 18px 55px rgb(var(--dh-primary-rgb) / 0.11), inset 0 1px 0 rgb(255 255 255 / 0.32);
}

.crystal-icon {
  display: grid;
  width: 46px;
  height: 46px;
  place-items: center;
  border-radius: 16px;
  background: rgb(var(--dh-primary-rgb) / 0.095);
  color: var(--dh-primary);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.28);
}

.crystal-soft {
  border-radius: 24px;
  box-shadow: 0 14px 40px rgb(15 23 42 / 0.09), inset 0 1px 0 rgb(255 255 255 / 0.24);
}

.crystal-lines-stage {
  border-radius: 26px;
  background: color-mix(in srgb, var(--dh-card) 97%, var(--dh-text) 3%);
  padding: 1rem;
}

.crystal-bottom-charges {
  border: 1px solid color-mix(in srgb, var(--dh-border-strong) 82%, transparent);
  border-radius: 24px;
  background: color-mix(in srgb, var(--dh-card) 96%, var(--dh-text) 4%);
  box-shadow: 0 18px 48px rgb(15 23 42 / 0.12);
}

.crystal-route-summary {
  display: grid;
  gap: 1rem;
  border-radius: 20px;
  padding: 0.85rem 1rem;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
}

.crystal-rate-card {
  padding: 1rem;
  text-align: left;
}

.crystal-validity {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
  margin-top: 0.9rem;
  padding-top: 0.8rem;
  border-top: 1px solid color-mix(in srgb, var(--dh-border) 86%, transparent);
}

.crystal-validity-range {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
  color: var(--dh-text-muted);
  font-size: 0.72rem;
  font-weight: 700;
}

.crystal-validity-range strong {
  color: var(--dh-text-soft);
  font-size: 0.78rem;
}

.crystal-validity-days {
  display: grid;
  grid-template-columns: auto auto;
  align-items: center;
  gap: 0.4rem;
  min-width: 120px;
  border: 1px solid currentColor;
  border-radius: 14px;
  padding: 0.42rem 0.65rem;
  background: color-mix(in srgb, currentColor 9%, transparent);
  line-height: 1;
}

.crystal-validity-days strong {
  font-size: 1.35rem;
  font-weight: 950;
}

.crystal-validity-days span {
  max-width: 54px;
  font-size: 0.62rem;
  font-weight: 900;
  line-height: 1.08;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.crystal-validity-days--success { color: rgb(5 150 105); }
.crystal-validity-days--warning { color: rgb(217 119 6); }
.crystal-validity-days--danger { color: rgb(220 38 38); }

.crystal-exchange-metric {
  display: grid;
  gap: 0.3rem;
  min-height: 66px;
  align-content: center;
  border: 1px solid var(--dh-border);
  border-radius: 16px;
  padding: 0.65rem 0.8rem;
  background: var(--dh-card);
}

.crystal-exchange-metric span {
  font-size: 0.65rem;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--dh-text-muted);
}

.crystal-exchange-metric strong {
  font-size: 1rem;
  color: var(--dh-text);
}

.crystal-metric {
  min-width: 0;
  border: 1px solid color-mix(in srgb, var(--dh-border) 88%, transparent);
  border-radius: 14px;
  padding: 0.55rem 0.7rem;
  background: color-mix(in srgb, var(--dh-card) 72%, transparent);
  color: var(--dh-text-soft);
}

.crystal-metric small {
  display: block;
  margin-top: 0.18rem;
  font-size: 0.62rem;
  font-weight: 800;
  color: currentColor;
  opacity: 0.82;
}

.crystal-total-card__metric {
  align-items: center;
  border: 1px solid color-mix(in srgb, var(--dh-border) 88%, transparent);
  border-radius: 999px;
  padding: 0.32rem 0.55rem;
}

.crystal-metric--cost,
.crystal-total-card__metric--cost {
  color: rgb(217 119 6);
  border-color: rgb(217 119 6 / 0.28);
  background: rgb(217 119 6 / 0.08);
}

.crystal-metric--sale,
.crystal-total-card__metric--sale {
  color: var(--dh-primary);
  border-color: rgb(var(--dh-primary-rgb) / 0.26);
  background: rgb(var(--dh-primary-rgb) / 0.08);
}

.crystal-metric--success,
.crystal-total-card__metric--success {
  color: rgb(5 150 105);
  border-color: rgb(5 150 105 / 0.28);
  background: rgb(5 150 105 / 0.08);
}

.crystal-metric--danger,
.crystal-total-card__metric--danger {
  color: rgb(220 38 38);
  border-color: rgb(220 38 38 / 0.3);
  background: rgb(220 38 38 / 0.09);
}

.crystal-metric--neutral,
.crystal-total-card__metric--neutral {
  color: var(--dh-text-soft);
  border-color: color-mix(in srgb, var(--dh-border) 88%, transparent);
  background: color-mix(in srgb, var(--dh-card) 72%, transparent);
}

.crystal-empty {
  border-style: dashed;
}

.crystal-flag {
  display: flex;
  min-height: 48px;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.75rem;
  font-size: 0.875rem;
  font-weight: 800;
}

.crystal-flag--active,
.crystal-mini-toggle--active {
  border-color: rgb(var(--dh-primary-rgb) / 0.3);
  background: rgb(var(--dh-primary-rgb) / 0.1);
  color: var(--dh-primary);
}

.crystal-total-card {
  display: flex;
  width: 100%;
  max-width: 100%;
  flex-wrap: nowrap;
  align-items: center;
  gap: 0.3rem;
  overflow-x: auto;
  overflow-y: hidden;
  border-radius: 16px;
  padding: 0.42rem 0.5rem;
  font-size: 0.62rem;
  scrollbar-width: thin;
  overscroll-behavior-inline: contain;
}

.crystal-total-card__metric {
  display: inline-flex;
  flex: 0 0 auto;
  min-width: max-content;
  align-items: center;
  gap: 0.22rem;
  white-space: nowrap;
  line-height: 1;
}

.crystal-total-card__metric strong {
  font-size: 0.69rem;
  white-space: nowrap;
}

.crystal-total-card__metric--subtotal {
  color: rgb(2 132 199);
  border-color: rgb(2 132 199 / 0.28);
  background: rgb(2 132 199 / 0.08);
}

.crystal-total-card__metric--tax {
  color: rgb(124 58 237);
  border-color: rgb(124 58 237 / 0.28);
  background: rgb(124 58 237 / 0.08);
}

.crystal-total-card__metric--total {
  color: rgb(5 150 105);
  border-color: rgb(5 150 105 / 0.3);
  background: rgb(5 150 105 / 0.1);
}

.crystal-lines-header {
  /* The previous sticky card obscured charge titles, prices and labels while
     scrolling. Keep the summary above the rows, in normal document flow. */
  position: relative;
  top: auto;
  z-index: 1;
  display: grid !important;
  grid-template-columns: minmax(0, 1fr);
  align-self: flex-start;
  width: 100%;
  min-width: 0;
  gap: 0.55rem !important;
  isolation: isolate;
  border: 1px solid var(--dh-border);
  border-radius: 20px;
  padding: 0.72rem;
  background-color: var(--dh-card-solid);
  background-image: none;
  opacity: 1;
  box-shadow: 0 14px 34px rgb(15 23 42 / 0.22);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.crystal-lines-header > div {
  min-width: 0;
}

.crystal-lines-stage {
  isolation: isolate;
}

.crystal-group-header {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: 0.75rem;
}

@media (min-width: 1024px) {
  .crystal-line--freight {
    width: 100%;
    max-width: none;
    grid-template-columns: minmax(320px, 1fr) 120px 140px 140px minmax(200px, 260px) !important;
    justify-content: stretch;
  }

  .crystal-line--freight .crystal-line-vat {
    grid-column: 1 / -1;
    max-width: 320px;
  }
}

.crystal-line-vat {
  display: grid;
  gap: 0.35rem;
  align-self: stretch;
  border: 1px solid var(--dh-border);
  border-radius: 16px;
  background: var(--dh-card);
  padding: 0.55rem 0.65rem;
}

.crystal-line-vat p {
  white-space: nowrap;
  font-size: 0.62rem;
  line-height: 1.15;
}

.crystal-total-card span {
  display: flex;
  gap: 0.3rem;
}

.crystal-line {
  border-radius: 20px;
  transition: opacity 160ms ease, border-color 160ms ease, background 160ms ease;
}

.crystal-line__field-label {
  display: block;
  margin-bottom: 0.3rem;
  font-size: 0.65rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--dh-text-muted);
}
.crystal-line--optional-off {
  border-style: dashed;
  opacity: 0.68;
  background: color-mix(in srgb, var(--dh-card) 42%, transparent);
}

.crystal-line--optional-off .crystal-mini-toggle {
  opacity: 1;
  border-color: rgb(var(--dh-primary-rgb) / 0.32);
  background: rgb(var(--dh-primary-rgb) / 0.06);
  color: var(--dh-primary);
}

.crystal-insurance-hint {
  border-radius: 14px;
  border: 1px solid rgb(var(--dh-primary-rgb) / 0.18);
  background: rgb(var(--dh-primary-rgb) / 0.06);
  padding: 0.7rem 0.85rem;
  font-size: 0.78rem;
  font-weight: 750;
  color: var(--dh-text-soft);
}

.crystal-mini-toggle {
  border-radius: 999px;
  border: 1px solid var(--dh-border);
  padding: 0.24rem 0.55rem;
  font-size: 0.68rem;
  font-weight: 900;
  transition: 150ms ease;
}

.crystal-success {
  border-color: rgb(16 185 129 / 0.28);
  border-radius: 20px;
  background: rgb(16 185 129 / 0.08);
}

.crystal-kicker {
  font-size: 0.7rem;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  color: var(--dh-primary);
}

.crystal-title {
  margin-top: 0.25rem;
  font-size: clamp(1.35rem, 2vw, 1.8rem);
  font-weight: 900;
  letter-spacing: -0.025em;
  color: var(--dh-text);
}

.crystal-description {
  margin-top: 0.35rem;
  max-width: 760px;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--dh-text-muted);
}

.crystal-panel :deep(select),
.crystal-panel :deep(input) {
  background-color: color-mix(in srgb, var(--dh-input) 94%, var(--dh-card) 6%);
  backdrop-filter: blur(24px) saturate(140%);
  -webkit-backdrop-filter: blur(24px) saturate(140%);
}

@media (max-width: 640px) {
  .pricing-crystal-shell :deep(button),
  .pricing-crystal-shell :deep(a) {
    min-height: 44px;
  }

  .crystal-footer {
    position: sticky;
    bottom: 0;
    z-index: 30;
    background: color-mix(in srgb, var(--dh-card) 96%, transparent);
    backdrop-filter: blur(20px);
  }

  .crystal-footer :deep(button) {
    flex: 1 1 0;
    padding-inline: 0.75rem;
  }

  .crystal-lines-header {
    top: auto;
    gap: 0.5rem;
    padding: 0.65rem;
  }

  .crystal-lines-header .crystal-kicker,
  .crystal-lines-header .crystal-description {
    display: none;
  }

  .crystal-lines-header .crystal-title {
    margin-top: 0;
    font-size: 1rem;
  }

  .crystal-lines-header .crystal-total-card {
    display: flex;
    width: 100%;
    flex-wrap: nowrap;
    gap: 0.28rem;
    padding: 0.32rem;
  }

  .crystal-lines-header .crystal-total-card__metric {
    flex: 0 0 auto;
    min-width: max-content;
    justify-content: flex-start;
    border-radius: 999px;
    padding: 0.32rem 0.42rem;
  }

  .crystal-line-vat {
    width: 100%;
    min-width: 0;
  }

  .crystal-line-vat p {
    white-space: normal;
  }


  .crystal-panel {
    border-radius: 24px;
  }

  .crystal-orb {
    opacity: 0.12;
  }
}
</style>


<style scoped>
.wizard-view-readonly {
  pointer-events: none;
  user-select: text;
}

/* Read-only must block mutations, not the disclosure of persisted details.
   Descendants with pointer-events:auto remain clickable even though their
   read-only parent intentionally ignores clicks on the editing controls. */
.wizard-view-readonly .saved-quote-accordion-toggle {
  pointer-events: auto;
  cursor: pointer;
}
</style>
