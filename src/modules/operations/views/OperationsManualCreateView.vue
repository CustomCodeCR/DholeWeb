<script setup lang="ts">
import { useToastStore, toastText } from '@/core/stores/toastStore'
import { ApiError } from '@/core/api/apiErrorHandler'
import { routingReviewMessage } from '../utils/routingContract'
import { CONFIG_SCOPES } from '@/core/auth/scopes'
import OperationsAirlineSelect from '../components/OperationsAirlineSelect.vue'
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter, useRoute, onBeforeRouteLeave } from 'vue-router'
import { ArrowLeft, ChevronLeft, ChevronRight, ClipboardCheck, Package, Plus, Trash2, Save, FolderPlus, Route, Check, Search, FileUp, Truck, RefreshCw, UserRound, CircleAlert, CircleCheck, UsersRound, Layers3 } from 'lucide-vue-next'
import { DhBadge, DhButton, DhInput, DhMultiSelect, DhSelect, DhTextarea, DhCheckbox, DhSkeleton } from '@/shared/components/atoms'
import { agentMatchesOrigin } from '@/modules/catalogs/utils/agentOriginCoverage'
import { warehouseAgentNames, warehouseAgentOwnership } from '@/modules/catalogs/utils/warehouseAgentOwnership'
import { DhCard } from '@/shared/components/molecules'
import { DhPageHeader, DhModal } from '@/shared/components/organisms'
import OperationsCargoDetail from '../components/OperationsCargoDetail.vue'
import type { CargoEdit, CargoSnapshot } from '../utils/cargoDetail'
import { openingCargoTopology, openingCargoSnapshot, type InitialCargoDraft, type CargoLine } from '../utils/cargoDetail'
import { operationsApi, type OpeningCompleteness, type ApertureChecklistItem, type OperationsServiceReviewDashboard, type OperationsCollaboration, type CollaborationTask } from '../services/operationsApi'
import { useOperationsCaseRealtime, useOperationsDashboardRealtime } from '../composables/useOperationsCaseRealtime'
import { packageTypeChoices } from '../utils/originOperationalFields'
import { openingChecklistError } from '../utils/openingFieldValidation'
import { checklistDisplayTitle } from '../utils/departmentChecklistGroups'
import { openingFieldLabel, openingStatusLabel, openingStatusVariant } from '../utils/openingFieldValidation'
import { contactsForDivision, defaultDivisionContacts, groupDivisionContacts, divisionContactCount } from '../utils/accountDivisionContacts'
import { crmGet, crmPath, crmRequest } from '@/modules/crm/services/crmApi'
import PricingCrmClientSelect from '@/modules/pricing/components/PricingCrmClientSelect.vue'
import { callEndpoint } from '@/core/api/callEndpoint'
import { StorageService } from '@/core/services/storageService'
import { routeTerminalType, type RouteTerminal } from '@/modules/operations/utils/routeCatalog'
import PricingLocationSearchSelect from '@/modules/pricing/components/PricingLocationSearchSelect.vue'
import PricingWizardStepper from '@/modules/pricing/components/PricingWizardStepper.vue'
import PricingContainerSelector from '@/modules/pricing/components/PricingContainerSelector.vue'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'
import { useAuthStore } from '@/core/stores/authStore'
import { normalizeIncotermCode } from '@/modules/pricing/utils/pricingIncotermPerspective'
import { operationForClientCountry, resolveCrmCountryCode } from '@/modules/pricing/utils/pricingClientCountryOperation'
import { catalogMetadata, resolveLocationCountryCode } from '@/modules/pricing/utils/pricingCountryIso'
import type { RateOperationType } from '@/core/interfaces/pricing'
import { consolidationItinerariesForModality, itineraryOptionLabel, type ScheduleRow } from '../services/consolidationItineraryApi'
import { operationsQuoteApi, type OperationsQuoteSummary, type OperationsQuoteDetail } from '../services/operationsQuoteApi'
import PricingInlandServiceLocation from '@/modules/pricing/components/PricingInlandServiceLocation.vue'

const toast = useToastStore()

type InlandPoint = { address: string; latitude?: number | null; longitude?: number | null;
  cargoCondition?: 'FiscalCargo' | 'NationalizedCargo' | null;
  billingParty?: 'Exporter' | 'Importer' | 'Both' | 'ByAgreement' | null }

type ContainerCondition = { unitNumber: number; isImo: boolean | null; overweight: boolean | null; imoClass: string; unNumber: string; overweightNotes: string }
type PlannedEquipment = { equipmentType: string; equipmentCatalogId?: string; quantity: number; weightKg?: number; unitConditions?: ContainerCondition[] }
type ConditionFlag = 'isImo' | 'overweight'
type ConditionDetail = 'imoClass' | 'unNumber' | 'overweightNotes'

const router = useRouter()
const route = useRoute()
const editingId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const existingVersion = ref(0)
const cargoBusy = ref(false)
const existingCargoEdit = ref<CargoEdit | null>(null)
const existingCargoPreview = ref<CargoSnapshot | null>(null)
const cargoRefreshKey = ref(0)
const initialCargo = ref<InitialCargoDraft | null>(null)
const initialCargoVersion = ref(0)
const initialCargoFactor = ref(6000)
const resetInitialCargoOpen = ref(false)
const cargoAccessRevoked = ref(false)
const savedEditFingerprint = ref('')
const canEdit = ref(false)
const auth = useAuthStore()
const companyId = ref('')
const canInitialize = computed(() => auth.hasScope('operations.team.manage'))
const initializing = ref(false)
const accountId = ref('')
const selectedClientName = ref('')
const executiveName = ref('')
const executiveUserId = ref('')
const institutionalExecutive = ref(false)
const executiveLoading = ref(false)
const operationalContactsLoading = ref(false)
const operationalContactsIssue = ref('')
const operationalContacts = ref<Array<{ id: string; name: string; email: string; divisionIds: string[] }>>([])
const crmDivisions = ref<Array<{ id: string; name: string }>>([])
const eligibleOperationalContacts = computed(() => contactsForDivision(operationalContacts.value, form.value.crmDivisionId))
const selectedDivision = computed(() => crmDivisions.value.find(d => d.id === form.value.crmDivisionId))
// A non-empty sentinel lets both the native and searchable DH selectors display
// the general-account option as a genuine selection, without persisting it.
const generalDivisionValue = 'account-general'
const divisionChoices = computed(() => [
  { value: generalDivisionValue, label: 'Cuenta general' },
  ...crmDivisions.value.map(d => ({ value: d.id, label: d.name })),
])
const divisionSelectValue = computed(() => form.value.crmDivisionId || generalDivisionValue)
const divisionContactSummary = computed(() => {
  if (!selectedDivision.value) return ''
  const own = divisionContactCount(operationalContacts.value, selectedDivision.value.id)
  return own + ' de la división · ' + generalContactCount.value + ' generales'
})
function selectOpeningDivision(value: string | number) {
  const id = String(value)
  if (id === generalDivisionValue || !id) changeDivision('')
  else if (crmDivisions.value.some(d => d.id === id)) changeDivision(id)
}
const contactGroups = computed(() => groupDivisionContacts(eligibleOperationalContacts.value, form.value.crmDivisionId))
const generalContactCount = computed(() => operationalContacts.value.filter(c => !c.divisionIds.length).length)
const selectedRecipientCount = computed(() => eligibleOperationalContacts.value.filter(c => form.value.contactIds.includes(c.id)).length)
const missingRecipientCount = computed(() => form.value.contactIds.filter(id => !eligibleOperationalContacts.value.some(c => c.id === id)).length)
function setRecipientGroup(ids: string[], selected: boolean) {
  contactsTouched.value = true
  const group = new Set(ids)
  form.value.contactIds = selected
    ? [...new Set([...form.value.contactIds, ...ids])]
    : form.value.contactIds.filter(id => !group.has(id))
  form.value.contactReferences = form.value.contactIds.join(',')
}
function restoreSuggestedRecipients() {
  contactsTouched.value = true
  form.value.contactIds = defaultDivisionContacts(operationalContacts.value, form.value.crmDivisionId, crmDivisions.value.length > 0).map(c => c.id)
  form.value.contactReferences = form.value.contactIds.join(',')
}
function retryDivisionDirectory() {
  if (!accountId.value || operationalContactsLoading.value) return
  void resolveCrmOpeningData(accountId.value, { executiveUserId: executiveUserId.value,
    executiveName: executiveName.value, isCastroFallasExecutive: institutionalExecutive.value })
}
function changeDivision(id: string) {
  if (id === form.value.crmDivisionId) return
  form.value.crmDivisionId = id
  form.value.crmDivisionName = crmDivisions.value.find(d => d.id === id)?.name || ''
  contactsTouched.value = true
  form.value.contactIds = defaultDivisionContacts(operationalContacts.value, form.value.crmDivisionId, crmDivisions.value.length > 0).map(c => c.id)
  form.value.contactReferences = form.value.contactIds.join(',')
}
let clientGeneration = 0
let lastSelectedAccountId = ''
const executiveAssigned = computed(() => institutionalExecutive.value || Boolean(executiveUserId.value))
const executiveLabel = computed(() =>
  executiveLoading.value ? 'Consultando responsable comercial en CRM…'
    : executiveName.value || (executiveUserId.value ? 'Ejecutivo asignado; nombre pendiente de consulta'
      : 'Sin ejecutivo comercial asignado en CRM'))
const selectedOperationalContacts = computed(() =>
  eligibleOperationalContacts.value.filter(contact => form.value.contactIds.includes(contact.id)))
const modality = ref('')
const quoteSearch = ref('')
const quoteCandidates = ref<OperationsQuoteSummary[]>([])
const quoteRateId = ref('')
const quoteLabel = ref('')
const quoteBusy = ref(false)
const quoteIssue = ref('')
const quoteHydrated = ref(false)
let quoteGeneration = 0
let applyingQuote = false
const canSelectQuote = computed(() => auth.hasScope('operations.pricing.quote.read') && auth.hasScope('operations.pricing.quote.link') && auth.hasScope('pricing.idtra.link') && ['Pricing','SuperAdmin','SuperUsuario','SuperUser'].some(role => auth.hasRole(role)))
function clearQuote() {
  ++quoteGeneration
  quoteSearch.value = ''
  quoteRateId.value = ''
  quoteLabel.value = ''
  quoteHydrated.value = false
  quoteCandidates.value = []
  quoteIssue.value = ''
  quoteBusy.value = false
}
watch([accountId, modality], () => { if (!applyingQuote) clearQuote() }, { flush: 'sync' })
function quoteMode(rate: OperationsQuoteSummary) {
  const mode = rate.shipmentMode.toUpperCase()
  if (mode === 'AIRCONSOL') return 'AIR'
  // Legacy LCL is intentionally resolved by the server recovery path, not guessed in the UI.
  return mode
}
function quoteTransport(mode: string) {
  return ['FCL', 'LCL'].includes(mode) ? 'MARITIME' : ['FTL', 'LTL'].includes(mode) ? 'ROAD' : mode === 'AIR' ? 'AIR' : ''
}
function quoteMatchesOpening(rate: OperationsQuoteSummary) {
  const mode = quoteMode(rate)
  const transport = quoteTransport(mode)
  return rate.status === 'AcceptedByClient' && Boolean(rate.quoNumber && rate.clientAccountId && transport) &&
    (!accountId.value || rate.clientAccountId === accountId.value) &&
    (!modality.value || mode === modality.value.toUpperCase()) &&
    (!form.value.transportType || transport === form.value.transportType)
}
function quoteOptionLabel(rate: OperationsQuoteSummary) {
  return [rate.quoNumber || rate.rateCode, rate.clientName, rate.shipmentMode, rate.polName + ' → ' + (rate.podName || rate.poeName), rate.idtraNumber].filter(Boolean).join(' · ')
}
async function searchQuotes() {
  if (!canSelectQuote.value || !quoteSearch.value.trim() || quoteBusy.value || assignmentPendingId.value) return
  const generation = ++quoteGeneration
  quoteBusy.value = true
  quoteIssue.value = ''
  quoteCandidates.value = []
  try {
    const result = await operationsQuoteApi.search(quoteSearch.value.trim(), accountId.value || undefined)
    if (generation !== quoteGeneration) return
    quoteCandidates.value = result.items.filter(quoteMatchesOpening)
    if (!quoteCandidates.value.length) quoteIssue.value = 'No se encontraron QUO aceptadas compatibles. Revisa el número o los filtros de cliente y embarque.'
  } catch {
    if (generation === quoteGeneration) quoteIssue.value = 'No se pudieron consultar las cotizaciones. Reintenta.'
  } finally {
    if (generation === quoteGeneration) quoteBusy.value = false
  }
}
// Resolve real catalog identifiers, not labels or fabricated UUIDs.
function quoteCatalogItem(group: string, id?: string | null, code?: string | null, name?: string | null) {
  const items = currentCatalog(group).filter(item => item.isActive)
  const key = (value: unknown) => String(value || '').trim().toLowerCase()
  return (id && items.find(item => key(item.id) === key(id))) ||
    (code && items.find(item => key(item.code) === key(code))) ||
    (name && items.find(item => [item.label, item.value, optionText(item)].some(value => key(value) === key(name)))) || undefined
}

function quoteInlandPoints(points: Array<{ address: string; latitude?: number | null; longitude?: number | null; cargoCondition?: 'FiscalCargo' | 'NationalizedCargo' | null }>): InlandPoint[] {
  return points.filter(point => typeof point?.address === 'string' && point.address.trim()).map(point => ({
    address: point.address, latitude: point.latitude, longitude: point.longitude, cargoCondition: point.cargoCondition,
  }))
}

function hydrateQuoteOpening(rate: OperationsQuoteDetail) {
  const warnings: string[] = []
  const mode = quoteMode(rate)
  if (!accountId.value && rate.clientAccountId) {
    accountId.value = rate.clientAccountId
    onCrmClientSelected({ id: rate.clientAccountId, displayName: rate.clientName || '', executiveName: '' })
  }
  if (!modality.value) {
    selectTransport(quoteTransport(mode))
    selectShipment(mode)
  }
  if (mode === 'LCL') {
    form.value.sharedItineraryId = ''
    form.value.itinerarySelectionId = null
    form.value.consolidationId = rate.consolidationId || ''
    form.value.consolidationNumber = rate.consolidationNumber ?? null
    form.value.consolidationReference = rate.consolidationReference || ''
  }
  const term = normalizeIncotermCode(rate.incotermCode, rate.incotermName)
  if (term && incotermChoices.value.some(item => item.value === term)) {
    form.value.incoterm = term
    form.value.incotermName = term
  } else if (rate.incotermCode || rate.incotermName) warnings.push('Incoterm')
  for (const [group, target, id, code, name] of [
    ['pol', selectedPol, rate.polId, rate.polCode, rate.polName],
    ['poe', selectedPoe, rate.poeId, rate.poeCode, rate.poeName],
    ['pod', selectedPod, rate.podId, rate.podCode, rate.podName],
  ] as const) {
    if (group === 'pod' && !showPod.value) continue
    if (!id && !name && !code) continue
    const item = quoteCatalogItem(group, id, code, name)
    if (item && locationChoices(group).some(option => option.value === item.id)) {
      target.value = item.id
      form.value[group] = optionText(item)
    } else {
      target.value = ''
      form.value[group] = name || code || ''
      warnings.push(group.toUpperCase())
    }
  }
  if (rate.operationType && ['Import','Export','TransitDomestic'].includes(rate.operationType))
    form.value.operationOverride = rate.operationType
  const carrier = quoteCatalogItem('carriers', rate.carrierId, rate.carrierCode, rate.carrierName)
  if (showCarrier.value && carrier) setProvider('carrier', carrier.id)
  else if (showCarrier.value && (rate.carrierId || rate.carrierName)) warnings.push('Naviera')
  const agent = quoteCatalogItem('agents', rate.agentId, rate.agentCode, rate.agentName)
  if (agent && eligibleAgents.value.some(item => item.id === agent.id)) setProvider('agent', agent.id)
  else if (rate.agentId || rate.agentName) warnings.push('Agente')
  if (rate.warehouseId) {
    const whs = quoteCatalogItem('warehouses', rate.warehouseId)
    if (whs && warehouseOptions.value.some(option => option.value === whs.id)) {
      selectedWarehouse.value = whs.id
      form.value.warehouseId = whs.id
      form.value.whsName = optionText(whs)
      form.value.warehouseAddress = String(catalogMetadata(whs).address || catalogMetadata(whs).fullAddress || '')
    } else warnings.push('WHS')
  }
  if (positive(rate.totalPackages)) form.value.packageCount = String(rate.totalPackages)
  if (positive(rate.totalWeightKg)) {
    form.value.estimatedWeightValue = String(rate.totalWeightKg)
    form.value.estimatedWeightUnit = 'KG'
  }
  if (positive(rate.totalVolumeCbm)) {
    form.value.volumeValue = String(rate.totalVolumeCbm)
    form.value.volumeUnit = 'CBM'
  }
  const lines = rate.cargoLines || []
  if (lines.some(line => line.isStackable === false)) form.value.stackable = false
  else if (lines.length && lines.every(line => line.isStackable === true)) form.value.stackable = true
  if (rate.containers?.some(item => (item.overweightUnitCount ?? 0) > 0)) form.value.overweight = true
  const descriptions = [...new Set(lines.map(line => line.description?.trim()).filter(Boolean))]
  if (descriptions.length) form.value.cargoDescription = descriptions.join(' · ')
  // A single dimension set is only meaningful when the quote has one cargo line.
  if (mode === 'AIR' && lines.length === 1 && lines[0]) {
    const line = lines[0]
    for (const axis of ['length','width','height'] as const) {
      const value = line[`${axis}Cm`]
      if (positive(value)) {
        form.value[`${axis}Value`] = String(value)
        form.value[`${axis}Unit`] = 'CM'
      }
    }
  }
  if (needsEquipment.value) {
    const containers = rate.containers?.length ? rate.containers : [{
      containerTypeId: rate.containerTypeId, containerTypeName: rate.containerTypeName,
      containerTypeCode: rate.containerTypeCode, quantity: rate.containerQuantity,
    }]
    const equipment = new Map<string, typeof form.value.equipment[number]>()
    for (const row of containers) {
      if (!positive(row.quantity)) continue
      const item = quoteCatalogItem(equipmentCatalogKey.value, row.containerTypeId, row.containerTypeCode, row.containerTypeName)
      if (!item) { warnings.push('Tipo de equipo: ' + (row.containerTypeName || row.containerTypeCode || 'sin catálogo')); continue }
      const existing = equipment.get(item.id)
      if (existing) existing.quantity += row.quantity
      else equipment.set(item.id, { equipmentType: optionText(item), equipmentCatalogId: item.id, quantity: row.quantity })
    }
    if (equipment.size) form.value.equipment = [...equipment.values()]
  }
  if (rate.services?.length) {
    const services = rate.services.map(service => quoteCatalogItem('pricing-services', service.id, service.code, service.name)?.id)
    if (services.some(id => !id)) warnings.push('Servicios sin correspondencia en catálogo')
    const ids = services.filter((id): id is string => Boolean(id))
    if (ids.length) form.value.services = [...new Set(ids)]
  }
  const pickups = quoteInlandPoints(rate.inlandPickupLocations?.length ? rate.inlandPickupLocations :
    rate.inlandPickupLocation ? [rate.inlandPickupLocation] : rate.pickupLocations?.length ? rate.pickupLocations :
    rate.pickupAddress ? [{ address: rate.pickupAddress, latitude: rate.pickupLatitude, longitude: rate.pickupLongitude }] : [])
  const deliveries = quoteInlandPoints(rate.inlandDeliveryLocations?.length ? rate.inlandDeliveryLocations :
    rate.inlandDeliveryLocation ? [rate.inlandDeliveryLocation] : [])
  if (pickups.length) {
    form.value.requiresPickup = true
    form.value.pickupLocations = pickups
    form.value.pickupAddress = pickups[0]!.address
  }
  if (deliveryRequired.value && deliveries.length) {
    form.value.requiresDelivery = true
    form.value.deliveryLocations = deliveries
    form.value.destinationAddress = deliveries[0]!.address
  }
  return warnings
}

async function selectQuote(id: string) {
  const selected = quoteCandidates.value.find(rate => rate.id === id)
  const reload = id === quoteRateId.value
  if ((!selected && !reload) || (selected && !quoteMatchesOpening(selected)) || !canSelectQuote.value || assignmentPendingId.value || quoteBusy.value) return
  const generation = ++quoteGeneration
  quoteBusy.value = true
  quoteIssue.value = ''
  try {
    const rate = await operationsQuoteApi.detail(id)
    if (generation !== quoteGeneration) return
    if (rate.id !== id || !quoteMatchesOpening(rate)) {
      quoteIssue.value = 'La cotización ya no es compatible o no está aceptada. Revisa los datos.'
      return
    }
    applyingQuote = true
    try {
      const warnings = hydrateQuoteOpening(rate)
      await nextTick()
      if (generation !== quoteGeneration) return
      quoteRateId.value = rate.id
      quoteLabel.value = quoteOptionLabel(rate)
      quoteHydrated.value = true
      quoteIssue.value = warnings.length ? 'Datos de QUO cargados. Revisa los campos sin catálogo compatible: ' + [...new Set(warnings)].join(', ') : ''
    } finally { applyingQuote = false }
  } catch {
    if (generation === quoteGeneration) quoteIssue.value = 'No se pudo cargar el detalle de la QUO. Reintenta antes de crear el trámite.'
  } finally {
    if (generation === quoteGeneration) quoteBusy.value = false
  }
}
const priority = ref(1)
const complexity = ref(1)
const saving = ref(false)
const recoverAirAvailable = ref(false)
async function recoverAcceptedAir() {
  const id = editingId.value
  if (!id || !canEdit.value || !editReady.value || existingEditDirty.value || saving.value || cargoBusy.value) return
  saving.value = true; error.value = ''
  try {
    const result = await operationsApi.recoverAcceptedAir(id, existingVersion.value)
    if (editingId.value === id) {
      if (result.recovered) toast.success('QUO aérea recuperada en la apertura')
      else toast.info('La apertura ya estaba vinculada con la QUO aérea')
    }
    editReady.value = false
    await router.push({ name: 'operations-case-detail', params: { id } })
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'No fue posible recuperar la QUO aérea.'
    if (editingId.value === id) toast.backendError(cause, 'No fue posible recuperar la QUO aérea')
  }
  finally { saving.value = false }
}
const autosaveState = ref<'pending' | 'saved' | 'error'>('saved')
const lastAutoSaveAt = ref('')
const contactsTouched = ref(false)
const assignmentPendingId = ref('')
const autosaveReady = ref(false)
let autosaveTimer: ReturnType<typeof setTimeout> | undefined
const activeStep = ref(1)
const wizardSteps = [
  { id: 1, label: 'Cliente, ruta y servicios', hint: 'Cliente CRM, modalidad, embarque, Incoterm, terminales y servicios' },
  { id: 2, label: 'Carga y condiciones', hint: 'Bultos, peso, volumen, equipos y condiciones especiales' },
  { id: 3, label: 'Revisión', hint: 'Confirmar datos de la apertura' },
]
const activeStepMeta = computed(() => wizardSteps.find(x => x.id === activeStep.value) ?? wizardSteps[0]!)
const catalogLoading = ref(false)
const catalogSearchIssue = ref('')
const routeCatalogKeys = ['pol', 'poe', 'pod'] as const
type RouteCatalogKey = typeof routeCatalogKeys[number]
const routeCatalogFailures = ref<Partial<Record<RouteCatalogKey, string>>>({})
let catalogOwner = ''
let catalogLoadSequence = 0
const catalogs = ref<Record<string, CatalogItemSelectDto[]>>({})
const selectedPol = ref('')
const selectedPoe = ref('')
const selectedPod = ref('')
const selectedWarehouse = ref('')
const warehouseCatalogGroup = ref('')
let restoringOpening = false
const currentCatalog = (key: string) => catalogs.value[key] || []
const optionText = (item: CatalogItemSelectDto) => String(item.value || item.label || item.code).trim()
const catalogChoices = (key: string) => currentCatalog(key).filter(item => item.isActive).map(item => ({ value: optionText(item), label: optionText(item) }))
const routeTerminal = computed<RouteTerminal>(() =>
  form.value.transportType === 'AIR' ? 'APT' : form.value.transportType === 'ROAD' ? 'SD' : 'CY')
const locationChoices = (key: string) => currentCatalog(key).filter(item => item.isActive &&
  (key === 'warehouses' || routeTerminalType(item, key === 'pod' ? 'SD' : 'CY') === (key === 'pod' ? 'SD' : routeTerminal.value)))
  .map(item => ({ value: item.id, label: optionText(item), searchText: [item.label,item.code,item.slug].join(' ') }))
function catalogCode(key: string, id: string): string { return currentCatalog(key).find(x => x.id === id && x.isActive)?.code || '' }
function selectedRouteType(key: 'pol' | 'poe' | 'pod', id: string): RouteTerminal | undefined {
  const item = currentCatalog(key).find(x => x.id === id && x.isActive)
  return item ? routeTerminalType(item, key === 'pod' ? 'SD' : 'CY') : undefined
}
const polOptions = computed(() => locationChoices('pol'))
const poeOptions = computed(() => locationChoices('poe'))
const podOptions = computed(() => locationChoices('pod'))
const catalogIssue = computed(() => {
  if (catalogSearchIssue.value || catalogLoading.value) return catalogSearchIssue.value
  const required = showPod.value ? routeCatalogKeys : ['pol', 'poe'] as const
  const failed = required.filter(key => routeCatalogFailures.value[key])
  if (failed.length > 0) {
    const names = failed.map(key => key.toUpperCase()).join(', ')
    const denied = failed.every(key => routeCatalogFailures.value[key] === 'LOCATION_CATALOG_ACCESS_DENIED')
    return denied ? `Sin permiso para consultar los catálogos de ubicaciones (${names}).`
      : `No se pudieron consultar todos los catálogos de ubicaciones (${names}); puede conservar las referencias manuales.`
  }
  const empty = required.filter(key => locationChoices(key).length === 0)
  return empty.length ? `No hay ubicaciones de esta modalidad en ${empty.map(key => key.toUpperCase()).join(', ')}.` : ''
})
const reloadRouteCatalogs = () => {
  if (catalogIssue.value && !catalogLoading.value) void loadPricingCatalogs()
}

async function searchGlobalLocation(event: KeyboardEvent, role: 'pol' | 'poe' | 'pod') {
  const input = event.target
  if (!(input instanceof HTMLInputElement) || input.type !== 'search' || !input.value.trim()) return
  event.preventDefault()
  const query = input.value.trim()
  const separator = query.lastIndexOf(',')
  const label = (separator < 0 ? query : query.slice(0, separator)).trim()
  const countryCode = separator < 0 ? undefined : query.slice(separator + 1).trim()
  const terminalType = role === 'pod' ? 'SD' : routeTerminal.value
  const id = crypto.randomUUID()
  catalogSearchIssue.value = 'Consultando el catálogo global de ubicaciones.'
  try {
    const [place] = await operationsApi.resolveItineraryLocations([id], [{ id, role, label, countryCode, terminalType }])
    if (input.value.trim() !== query || terminalType !== (role === 'pod' ? 'SD' : routeTerminal.value)) {
      catalogSearchIssue.value = ''
      return
    }
    if (!place || place.terminalType !== terminalType) {
      catalogSearchIssue.value = routingReviewMessage('LOCATION_REFERENCE_INVALID')
      return
    }
    const canonicalId = place.canonicalId || place.id
    const previous = currentCatalog(role).find(item => item.id === canonicalId)
    const code = place.geographicCode || previous?.code
    if (!code) {
      catalogSearchIssue.value = routingReviewMessage('LOCATION_REFERENCE_INVALID')
      return
    }
    const result = { id: canonicalId, value: previous?.value || place.label, label: place.label, code,
      slug: query, isActive: true, metadataJson: previous?.metadataJson || JSON.stringify({
        countryCode: place.countryCode, terminalType: place.terminalType, geographicCode: place.geographicCode,
      }) }
    catalogs.value[role] = [...currentCatalog(role).filter(item => item.id !== canonicalId), result]
    catalogSearchIssue.value = ''
  } catch (cause) {
    if (input.value.trim() !== query) return
    const details = cause instanceof ApiError ? cause.data as { errors?: { reason?: string }[] } | undefined : undefined
    const reason = details?.errors?.[0]?.reason || (cause instanceof ApiError && [401, 403].includes(cause.status || 0)
      ? 'LOCATION_CATALOG_ACCESS_DENIED' : 'LOCATION_CATALOG_UNAVAILABLE')
    catalogSearchIssue.value = routingReviewMessage(reason)
  }
}
const warehouseOptions = computed(() => {
  const options = locationChoices('warehouses')
  if (editingId.value) return options
  const agent = eligibleAgents.value.find(item => item.id === form.value.agentId)
  if (!agent) return []
  const origin = countryFromRoute('pol', selectedPol.value, form.value.pol)
  // A historical WHS without an owner can be selected for this operation,
  // but must never be presented as a warehouse owned by the selected agent.
  const linked = []
  const unlinked = []
  for (const option of options) {
    const item = currentCatalog('warehouses').find(row => row.id === option.value)
    const ownership = warehouseAgentOwnership(item?.metadataJson, agent)
    if (ownership === 'linked') {
      const ownerLabel = String(catalogMetadata(item).agentId || '').trim() ? optionText(agent) : warehouseAgentNames(item?.metadataJson).join(' / ') || optionText(agent)
      linked.push({ ...option, label: option.label + ' · ' + ownerLabel,
        searchText: option.searchText + ' ' + ownerLabel + ' ' + optionText(agent) })
    } else if (ownership === 'unlinked') {
      const country = resolveLocationCountryCode(item, currentCatalog('countries'))
      if (!country || !origin || country === origin)
        unlinked.push({ ...option, label: option.label + ' · Sin agente vinculado', searchText: option.searchText + ' sin agente vinculado' })
    }
  }
  const available = [...linked, ...unlinked]
  // Same city can have multiple physical warehouses; never collapse distinct IDs.
  return available.map(option => available.filter(row => row.label === option.label).length > 1
    ? { ...option, label: option.label + ' · ' + catalogCode('warehouses', option.value) } : option)
})
const incotermChoices = computed(() => {
  const items = currentCatalog('incoterms').filter(item => item.isActive)
  const choices = items.map(item => {
    const code = normalizeIncotermCode(item.code, [item.value, item.label, item.slug].filter(Boolean).join(' '))
    return { value: code, label: optionText(item) }
  }).filter(item => incoterms.includes(item.value))
  const values = choices.length ? [...new Map(choices.map(item => [item.value, item])).values()] : incoterms.map(value => ({ label: value, value }))
  return values.filter(item => isMaritime.value || !['FAS','FOB','CFR','CIF'].includes(item.value))
})
function lookupLabel(key: string, id: string) { return optionText(currentCatalog(key).find(x => x.id === id) || { value: '', label: '', code: '' } as CatalogItemSelectDto) }
function selectedForLabel(key: string, label: string) {
  return currentCatalog(key).find(item => optionText(item).trim().toLowerCase() === label.trim().toLowerCase())?.id || ''
}
function reconcileLocations() {
  selectedPol.value = quoteCatalogItem('pol', editingId.value ? form.value.polCatalogId : undefined, undefined, form.value.pol)?.id || ''
  selectedPoe.value = quoteCatalogItem('poe', editingId.value ? form.value.poeCatalogId : undefined, undefined, form.value.poe)?.id || ''
  selectedPod.value = quoteCatalogItem('pod', editingId.value ? form.value.podCatalogId : undefined, undefined, form.value.pod)?.id || ''
  if (editingId.value) {
    if (!form.value.carrierId && form.value.carrierReference)
      form.value.carrierId = quoteCatalogItem('carriers', undefined, undefined, form.value.carrierReference)?.id || ''
    if (!form.value.agentId && form.value.agentReference)
      form.value.agentId = quoteCatalogItem('agents', undefined, undefined, form.value.agentReference)?.id || ''
  }
  selectedWarehouse.value = currentCatalog('warehouses').some(item => item.id === form.value.warehouseId && item.isActive)
    ? form.value.warehouseId : selectedForLabel('warehouses', form.value.whsName)
}
async function loadPricingCatalogs() {
  const identity = () => JSON.stringify([auth.userId, auth.sessionId, auth.hasScope(CONFIG_SCOPES.catalogSelects.select)])
  const owner = identity()
  if (catalogLoading.value && owner === catalogOwner) return
  if (owner !== catalogOwner) {
    catalogs.value = {}
    routeCatalogFailures.value = {}
    warehouseCatalogGroup.value = ''
    catalogOwner = owner
  }
  const sequence = ++catalogLoadSequence
  const current = () => sequence === catalogLoadSequence && identity() === owner
  catalogLoading.value = true
  try {
    const names = [...routeCatalogKeys, 'incoterms','container-types','land-equipment-sizes','countries','carriers','agents','pricing-services'] as const
    const results = await Promise.allSettled(names.map(key => CatalogItemsService.select({ catalogGroupSlug: key })))
    if (!current()) return
    for (const [index, key] of names.entries()) {
      const result = results[index]!
      const routeKey = routeCatalogKeys.find(role => role === key)
      if (result.status === 'fulfilled') {
        const received = new Set(result.value.map(item => item.id))
        catalogs.value[key] = [...result.value, ...currentCatalog(key)
          .filter(item => !received.has(item.id) && catalogMetadata(item).geographicCode)]
        if (routeKey) delete routeCatalogFailures.value[routeKey]
      } else if (routeKey) {
        const cause = result.reason
        const denied = !auth.hasScope(CONFIG_SCOPES.catalogSelects.select) ||
          (cause instanceof ApiError && (cause.status === 401 || cause.status === 403))
        if (denied) catalogs.value[key] = []
        routeCatalogFailures.value[routeKey] = denied ? 'LOCATION_CATALOG_ACCESS_DENIED' : 'LOCATION_CATALOG_UNAVAILABLE'
      }
    }
    const warehouseGroups = ['pricing-warehouses','warehouses','whs','fca-warehouses']
    for (const key of warehouseGroups) {
      try {
        const items = await CatalogItemsService.select({ catalogGroupSlug: key })
        if (!current()) return
        if (!items.length) continue
        catalogs.value.warehouses = items
        warehouseCatalogGroup.value = key
        break
      } catch { /* legacy slug */ }
    }
    if (current()) reconcileLocations()
  } finally { if (sequence === catalogLoadSequence) catalogLoading.value = false }
}
function goToStep(target: number) {
  if (target < 1 || target > wizardSteps.length) return
  activeStep.value = target
  void nextTick(() => document.getElementById('operations-opening-wizard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}
const loading = ref(true)
const error = ref('')
const form = ref({
  provenance: 'CLIENT', clientPoReference: '', crmDivisionId: '', crmDivisionName: '',
  shipmentType: '', cargoNature: '', transportType: '', incoterm: '', incotermName: '',
  pol: '', poe: '', pod: '', polCatalogId: '', poeCatalogId: '', podCatalogId: '', polCatalogCode: '', poeCatalogCode: '', podCatalogCode: '', polTerminalType: '' as RouteTerminal | '', poeTerminalType: '' as RouteTerminal | '', podTerminalType: '' as RouteTerminal | '', pickupAddress: '', pickupContact: '',
  pickupWindow: '', requiresPickup: false, whsName: '',
  destinationAddress: '', cargoDescription: '', packageCount: '',
  packageType: '', weightValue: '', weightUnit: 'KG',
  estimatedWeightValue: '', estimatedWeightUnit: 'KG',
  lengthCm: '', widthCm: '', heightCm: '', lengthValue: '', widthValue: '', heightValue: '',
  lengthUnit: '', widthUnit: '', heightUnit: '', operationDirection: '',
  clientCountryId: '', clientCountryOverrideId: '', operationOverride: '' as RateOperationType | '',
  pickupLocations: [] as InlandPoint[], deliveryLocations: [] as InlandPoint[], requiresDelivery: false, warehouseId: '', warehouseAddress: '',
  volumeValue: '', volumeUnit: 'CBM', consolidationReference: '', consolidationId: '', sharedItineraryId: '', itinerarySelectionId: null as string | null, consolidationNumber: null as number | null,
  isImo: null as boolean | null, imoClass: '', unNumber: '', stackable: null as boolean | null,
  overweight: null as boolean | null, overweightNotes: '', carrierReference: '',
  agentReference: '', merchantReference: '', carrierId: '', agentId: '', merchantId: '', haulageMode: '', airline: '', airlineId: null as string | null, roadCarrierReference: '', etm: '', eta: '',
  services: [] as string[], serviceSelections: [] as Array<{ id: string; code: string; label: string }>, observations: '',
  contactReferences: '', contactIds: [] as string[], commercialReviewRequested: false,
  equipment: [] as PlannedEquipment[],
  // Old quotations may declare a positive condition without identifying the container.
  legacyContainerConditions: null as Record<ConditionFlag, boolean> | null,
  originCountryCode: '', destinationCountryCode: '',
  cabysSearch: '', cabysCode: '', portHandlingMode: '',
  shippers: [] as string[], consignee: '', notify: '',
  supportEntityId: '',
  supportDocuments: [] as Array<{ id: string; fileName: string; category: string; categoryLabel: string; sizeInBytes: number }>,
})
const eligibleAgents = computed(() => {
  const origin = currentCatalog('pol').find(item => item.id === selectedPol.value)
  if (!origin) return []
  return currentCatalog('agents').filter(item => item.isActive && agentMatchesOrigin(item, origin, currentCatalog('pol'), false))
})
const providerOptions = (group: string, previous: string, id: string) => {
  const options = (group === 'agents' ? eligibleAgents.value : currentCatalog(group).filter(item => item.isActive)).map(item => ({ value: item.id, label: optionText(item) }))
  if (editingId.value && id && previous && !options.some(option => option.value === id)) options.push({ value: id, label: previous + ' (registrado)' })
  return options
}
watch([selectedPol, eligibleAgents, catalogLoading], () => {
  if (editingId.value || restoringOpening || catalogLoading.value || !form.value.agentId) return
  if (!eligibleAgents.value.some(item => item.id === form.value.agentId)) setProvider('agent', '')
})
const serviceOptions = computed(() => currentCatalog('pricing-services').filter(item => item.isActive).map(item => ({ value: item.id, label: optionText(item) })))
const registeredServiceLines = ref<OperationsServiceReviewDashboard['services']>([])
const registeredServicesReady = ref(false)
const registeredServicesError = ref('')
const newOpeningServiceId = ref('')
const newOpeningServiceReason = ref('')
const addingOpeningService = ref(false)
const openingServiceMessage = ref('')
let openingServiceRequestKey = ''
let openingServiceRequestFingerprint = ''
const availableOpeningServices = computed(() => currentCatalog('pricing-services').filter(item => item.isActive && !registeredServiceLines.value.some(line => line.pricingServiceId === item.id || line.serviceCode.toUpperCase() === item.code.toUpperCase()) && !form.value.services.includes(item.id)).map(item => ({ value: item.id, label: optionText(item) })))
const selectedServiceLabels = computed(() => [...new Set([...(form.value.services as unknown[]).map(service => {
  if (typeof service === 'string') return registeredServiceLines.value.find(line => line.pricingServiceId === service)?.serviceName || serviceOptions.value.find(option => option.value === service)?.label || form.value.serviceSelections?.find(row => row.id === service)?.label || 'Servicio registrado'
  if (service && typeof service === 'object') {
    const row = service as Record<string, unknown>
    return String(row.name || row.serviceName || row.serviceCode || 'Servicio registrado')
  }
  return 'Servicio registrado'
}), ...registeredServiceLines.value.map(line => line.serviceName)])])
function setProvider(role: 'carrier' | 'agent' | 'merchant', id: string) {
  const group = role === 'carrier' ? 'carriers' : 'agents'
  const label = lookupLabel(group, id)
  if (role === 'carrier') { form.value.carrierId = id; form.value.carrierReference = label }
  else if (role === 'agent') {
    const changed = form.value.agentId !== id
    form.value.agentId = id
    form.value.agentReference = label
    if (!editingId.value && selectedWarehouse.value && (!warehouseOptions.value.some(option => option.value === selectedWarehouse.value) ||
      (changed && warehouseAgentOwnership(warehouse.value?.metadataJson) === 'unlinked'))) clearWarehouse()
  }
  else { form.value.merchantId = id; form.value.merchantReference = label }
}
const cabysResults = ref<Array<{ code: string; description: string }>>([])
const searchingCabys = ref(false)
const uploadingSupport = ref('')
const supportCategories = [
  {key:'OC',label:'OC / Detalle de la carga'}, {key:'PL',label:'Packing List (PL)'},
  {key:'INVOICE',label:'Factura comercial'}, {key:'MSDS',label:'MSDS / Ficha técnica'},
  {key:'NOMINATION',label:'Nominación'}, {key:'INSTRUCTIONS',label:'Instrucciones especiales'}, {key:'SUPPORT',label:'Documentación de soporte'},
]
const supportAccept = '.pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp'
const cargoNatureOptions = [
  { label: 'Carga general', value: 'Carga general' },
  { label: 'Perecedera', value: 'Perecedera' },
  { label: 'Refrigerada', value: 'Refrigerada' },
  { label: 'Peligrosa / IMO', value: 'Peligrosa' },
  { label: 'Frágil', value: 'Frágil' },
  { label: 'Sobredimensionada', value: 'Sobredimensionada' },
  { label: 'Otro', value: 'Otro' },
]
const packageTypeChoiceOptions = computed(() => packageTypeChoices(form.value.packageType))
const cargoNatureChoiceOptions = computed(() => form.value.cargoNature &&
  !cargoNatureOptions.some(x => x.value === form.value.cargoNature)
  ? [...cargoNatureOptions, { label: form.value.cargoNature + ' (registrado)', value: form.value.cargoNature }]
  : cargoNatureOptions)
const modalOptions = [
  { label: 'FCL', value: 'FCL' }, { label: 'LCL', value: 'LCL' },
  { label: 'FTL', value: 'FTL' }, { label: 'LTL', value: 'LTL' },
  { label: 'Aéreo', value: 'AIR' },
]
const transportSelectionOptions = [
  { label: 'Marítimo', value: 'MARITIME', caption: 'FCL o LCL' },
  { label: 'Aéreo', value: 'AIR', caption: 'Carga aérea internacional' },
  { label: 'Terrestre', value: 'ROAD', caption: 'FTL o LTL' },
]
const shipmentOptionsByTransport: Record<string, Array<{ label: string; value: string }>> = {
  MARITIME: [{ label: 'FCL · Contenedor completo', value: 'FCL' }, { label: 'LCL · Coloading / propio', value: 'LCL' }],
  AIR: [{ label: 'Carga aérea', value: 'AIR' }],
  ROAD: [{ label: 'FTL · Furgón completo', value: 'FTL' }, { label: 'LTL · Carga consolidada', value: 'LTL' }],
  MULTIMODAL: [{ label: 'FCL · Contenedor completo', value: 'FCL' }, { label: 'LCL · Carga consolidada', value: 'LCL' },
    { label: 'FTL · Furgón completo', value: 'FTL' }, { label: 'LTL · Carga consolidada', value: 'LTL' }],
}
const availableTransportOptions = [...transportSelectionOptions, { label: 'Multimodal', value: 'MULTIMODAL', caption: 'Combinación de transportes' }]
const shipmentOptions = computed(() => {
  const options = shipmentOptionsByTransport[form.value.transportType] ?? []
  return !editingId.value && form.value.transportType === 'MULTIMODAL'
    ? options.filter(item => ['FCL', 'LCL'].includes(item.value)) : options
})
const effectiveShipment = computed(() => {
  const saved = form.value.shipmentType.toUpperCase()
  return shipmentOptions.value.some(item => item.value === saved) ? saved :
    shipmentOptions.value.some(item => item.value === modality.value) ? modality.value : ''
})
const equipmentCatalogKey = computed(() => effectiveShipment.value === 'FTL' ? 'land-equipment-sizes' : 'container-types')
function selectTransport(value: string) {
  if (form.value.transportType === value) return
  const oldTerminal = routeTerminal.value
  const previousShipment = effectiveShipment.value
  form.value.transportType = value
  const available = shipmentOptions.value
  if (!['MARITIME','MULTIMODAL'].includes(value)) { form.value.carrierId = ''; form.value.carrierReference = ''; form.value.merchantId = ''; form.value.merchantReference = ''; form.value.haulageMode = '' }
  if (value !== 'AIR') {
    form.value.airline = ''
    form.value.airlineId = null
  }
  if (value !== 'ROAD') form.value.roadCarrierReference = ''
  form.value.operationOverride = ''
  if (!editingId.value && !['MARITIME','MULTIMODAL'].includes(value)) { selectedPod.value = ''; form.value.pod = '' }
  showOptionalPod.value = false
  if (!editingId.value || oldTerminal !== routeTerminal.value) {
    selectedPol.value = ''; selectedPoe.value = ''
    form.value.pol = ''; form.value.poe = ''
  }
  if (!editingId.value || !available.some(item => item.value === previousShipment)) form.value.equipment = []
  if (!['MARITIME', 'MULTIMODAL'].includes(value)) form.value.portHandlingMode = ''
  if (available.length === 1 && available[0]) {
    form.value.shipmentType = available[0].value
    modality.value = available[0].value
  } else if (!available.some(item => item.value === effectiveShipment.value)) {
    form.value.shipmentType = ''
    modality.value = ''
  } else {
    modality.value = value === 'MULTIMODAL' ? 'MULTIMODAL' : effectiveShipment.value
  }
  if (!['MARITIME', 'MULTIMODAL'].includes(value) && ['FAS','FOB','CFR','CIF'].includes(selectedIncoterm.value)) {
    form.value.incoterm = ''
    form.value.incotermName = ''
  }
}
function selectShipment(value: string) {
  if (!shipmentOptions.value.some(item => item.value === value)) return
  if (form.value.shipmentType !== value) {
    form.value.equipment = []
    form.value.portHandlingMode = ''
  }
  form.value.shipmentType = value
  modality.value = form.value.transportType === 'MULTIMODAL' ? 'MULTIMODAL' : value
}
function resolvedEquipmentId(item: { equipmentType: string; equipmentCatalogId?: string }) {
  return item.equipmentCatalogId || selectedForLabel(equipmentCatalogKey.value, item.equipmentType)
}
function setEquipmentType(item: { equipmentType: string; equipmentCatalogId?: string }, id: string) {
  if (id && form.value.equipment.some(other => other !== item && resolvedEquipmentId(other) === id)) {
    error.value = 'Este tipo de equipo ya está agregado. Aumenta su cantidad en la misma fila.'
    return
  }
  error.value = ''
  item.equipmentCatalogId = id
  item.equipmentType = lookupLabel(equipmentCatalogKey.value, id) || id
}
const totalEquipment = computed(() => form.value.equipment.reduce((total, row) => total + (Number(row.quantity) || 0), 0))
const uniqueEquipment = computed(() => {
  const ids = form.value.equipment.map(resolvedEquipmentId).filter(Boolean)
  return ids.length === new Set(ids).size
})
const originOptions = [
  { label: 'Cliente', value: 'CLIENT' }, { label: 'Proveedor', value: 'SUPPLIER' },
  { label: 'Agente', value: 'AGENT' }, { label: 'Oficina de origen', value: 'ORIGIN_OFFICE' },
]
const incoterms = ['EXW','FCA','FAS','FOB','CFR','CIF','CPT','CIP','DAP','DPU','DDP']
const isMaritime = computed(() => ['MARITIME','MULTIMODAL'].includes(form.value.transportType))
const openingCargoMode = computed(() => effectiveShipment.value === 'AIRCONSOL' ? 'AIR' : effectiveShipment.value)
const initialCargoTopology = computed(() => openingCargoTopology(openingCargoMode.value,form.value.equipment))
const incompatibleInitialCargo = computed(() => !!initialCargo.value?.lines.length && initialCargo.value.topology !== initialCargoTopology.value?.key)
watch(initialCargoTopology, topology => {
  if (editingId.value || !topology || initialCargo.value?.lines.length) return
  if (initialCargo.value?.topology !== topology.key)
    initialCargo.value = { topology: topology.key, equipmentIds: Array.from({length:topology.count},()=>crypto.randomUUID()),lines:[] }
},{immediate:true})
const initialCargoPreview = computed(() => initialCargo.value && !incompatibleInitialCargo.value && initialCargoTopology.value
  ? openingCargoSnapshot(initialCargo.value,openingCargoMode.value,initialCargoFactor.value,initialCargoVersion.value) : undefined)
function saveInitialCargo(lines: CargoLine[]) {
  if (!initialCargo.value || incompatibleInitialCargo.value) return
  initialCargo.value={...initialCargo.value,lines}
  initialCargoVersion.value++
}
function resetInitialCargo() {
  initialCargo.value=null
  const topology=initialCargoTopology.value
  if(topology) initialCargo.value={topology:topology.key,equipmentIds:Array.from({length:topology.count},()=>crypto.randomUUID()),lines:[]}
  initialCargoVersion.value++
  resetInitialCargoOpen.value=false
}
const needsEquipment = computed(() => ['FCL','FTL'].includes(effectiveShipment.value))
const selectedIncoterm = computed(() => form.value.incoterm
  ? normalizeIncotermCode(form.value.incoterm, form.value.incotermName)
  : '')
const requiresWarehouse = computed(() => ['LCL', 'LTL'].includes(effectiveShipment.value) ||
  Boolean(selectedWarehouse.value || form.value.warehouseAddress.trim() || form.value.whsName.trim()))
const showWarehouse = computed(() => requiresWarehouse.value || selectedIncoterm.value === 'FCA')
const showCarrier = computed(() => editingId.value ? isMaritime.value : effectiveShipment.value === 'FCL')
const showOptionalPod = ref(false)
const canInheritPod = computed(() => ['ROAD', 'AIR'].includes(form.value.transportType))
const showPod = computed(() => isMaritime.value || (canInheritPod.value &&
  (showOptionalPod.value || !!(selectedPod.value || form.value.pod))))
const clientCountry = computed(() => resolveCrmCountryCode(form.value.clientCountryId, currentCatalog('countries')) ||
  resolveCrmCountryCode(form.value.clientCountryOverrideId, currentCatalog('countries')))
const automaticOperation = computed(() => operationForClientCountry(clientCountry.value,
  countryFromRoute('pol', selectedPol.value, form.value.pol),
  showPod.value && selectedPod.value ? countryFromRoute('pod', selectedPod.value, form.value.pod) : countryFromRoute('poe', selectedPoe.value, form.value.poe)))
const operation = computed(() => form.value.operationOverride || automaticOperation.value || (editingId.value ? (form.value.operationDirection === 'IMPORT' ? 'Import' : form.value.operationDirection === 'EXPORT' ? 'Export' : form.value.operationDirection === 'OTHER' ? 'TransitDomestic' : null) : null))
const routingCountries = computed(() => ({
  origin: countryFromRoute('pol', selectedPol.value, form.value.pol),
  destination: showPod.value && selectedPod.value
    ? countryFromRoute('pod', selectedPod.value, form.value.pod)
    : countryFromRoute('poe', selectedPoe.value, form.value.poe),
}))
const operationLabel = computed(() => operation.value === 'Import' ? 'Importación' :
  operation.value === 'Export' ? 'Exportación' : operation.value === 'TransitDomestic' ? 'Tránsito / doméstico' : '')
const showOperationOverride = ref(false)
function clearWarehouse() {
  selectedWarehouse.value = ''
  form.value.whsName = ''
  form.value.warehouseId = ''
  form.value.warehouseAddress = ''
}
const warehouse = computed(() => currentCatalog('warehouses').find(item => item.id === selectedWarehouse.value))
const warehouseAgent = computed(() => {
  if (!warehouse.value) return undefined
  const agents = currentCatalog('agents').filter(item => warehouseAgentOwnership(warehouse.value?.metadataJson, item) === 'linked')
  return agents.find(item => item.id === form.value.agentId) || agents[0]
})
const warehouseOwnerLabel = computed(() => {
  if (!warehouse.value) return ''
  if (String(catalogMetadata(warehouse.value).agentId || '').trim())
    return warehouseAgent.value ? optionText(warehouseAgent.value) : 'Agente registrado no disponible'
  return warehouseAgentNames(warehouse.value.metadataJson).join(' / ') ||
    (warehouseAgent.value ? optionText(warehouseAgent.value) : '') ||
    (warehouseAgentOwnership(warehouse.value.metadataJson) === 'unlinked' ? 'Sin agente vinculado en Config' : 'Agente registrado no disponible')
})
watch([warehouseOptions, catalogLoading], () => {
  if (editingId.value || restoringOpening || catalogLoading.value || !form.value.agentId || !selectedWarehouse.value) return
  if (!warehouseOptions.value.some(option => option.value === selectedWarehouse.value)) clearWarehouse()
})
const warehouseMeta = computed(() => catalogMetadata(warehouse.value))
const warehouseAddress = computed(() => String(warehouseMeta.value.address || warehouseMeta.value.fullAddress || form.value.warehouseAddress || '').trim())
const deliveryRequired = computed(() => (form.value.services as unknown[]).some(service => {
  const item = typeof service === 'string' ? currentCatalog('pricing-services').find(row => row.id === service) : service
  const row = item && typeof item === 'object' ? item as Record<string, unknown> : {}
  const key = [typeof service === 'string' ? service : '', row.code, row.label, row.name, row.serviceCode, row.serviceName].filter(Boolean).join(' ')
  return /\b(entrega|deliver(y|ies))\b/i.test(key)
}))
const validPoints = (points: InlandPoint[]) => points.length > 0 && points.every(p => typeof p?.address === 'string' && p.address.trim() &&
  ['FiscalCargo','NationalizedCargo'].includes(p.cargoCondition || ''))
// New manual openings must not assign commercial billing responsibility.
const operationalPoints = (points: InlandPoint[]): InlandPoint[] => points.map(point => {
  const copy = { ...point }
  delete copy.billingParty
  return copy
})
const pickupPoint = computed<InlandPoint>({
  get: () => form.value.pickupLocations[0] || { address: form.value.pickupAddress },
  set: p => { form.value.pickupAddress = p.address },
})
const deliveryPoint = computed<InlandPoint>({
  get: () => form.value.deliveryLocations[0] || { address: form.value.destinationAddress },
  set: p => { form.value.destinationAddress = p.address },
})
const requiresExwPickup = computed(() => selectedIncoterm.value === 'EXW')
const positive = (value: unknown) => Number.isFinite(Number(value)) && Number(value) > 0
const dimensionOptions = [{ label: 'Sin unidad', value: '' }, { label: 'cm', value: 'CM' }, { label: 'm', value: 'M' }, { label: 'in', value: 'IN' }]
function toCm(value: unknown, unit: string) {
  if (!positive(value) || !['CM','M','IN'].includes(unit)) return ''
  const factor = unit === 'M' ? 100 : unit === 'IN' ? 2.54 : 1
  return String(Number(value) * factor)
}
function restoreDimensionValues() {
  for (const axis of ['length', 'width', 'height'] as const) {
    if (!positive(form.value[`${axis}Value`]) && positive(form.value[`${axis}Cm`])) {
      form.value[`${axis}Value`] = String(form.value[`${axis}Cm`])
      form.value[`${axis}Unit`] = 'CM'
    }
  }
}
watch(() => [form.value.lengthValue, form.value.lengthUnit, form.value.widthValue, form.value.widthUnit, form.value.heightValue, form.value.heightUnit], () => {
  form.value.lengthCm = toCm(form.value.lengthValue, form.value.lengthUnit)
  form.value.widthCm = toCm(form.value.widthValue, form.value.widthUnit)
  form.value.heightCm = toCm(form.value.heightValue, form.value.heightUnit)
})
const estimatedKg = computed(() => positive(form.value.estimatedWeightValue)
  ? Number(form.value.estimatedWeightValue) * (form.value.estimatedWeightUnit === 'LB' ? 0.45359237 : 1) : null)
const normalizedVolume = computed(() => positive(form.value.volumeValue)
  ? Number(form.value.volumeValue) * (form.value.volumeUnit === 'CFT' ? 0.028316846592 : 1) : null)
// Only user-driven unit changes convert the value. QUO hydration and restored drafts
// continue to assign their original unit and value together.
const weightUnitSelection = computed({
  get: () => form.value.estimatedWeightUnit,
  set: (unit: string) => {
    if (unit !== 'KG' && unit !== 'LB') return
    if (unit === form.value.estimatedWeightUnit) return
    const kg = estimatedKg.value
    if (kg !== null) form.value.estimatedWeightValue = String(kg / (unit === 'LB' ? 0.45359237 : 1))
    form.value.estimatedWeightUnit = unit
  },
})
const volumeUnitSelection = computed({
  get: () => form.value.volumeUnit,
  set: (unit: string) => {
    if (unit !== 'CBM' && unit !== 'CFT') return
    if (unit === form.value.volumeUnit) return
    const cbm = normalizedVolume.value
    if (cbm !== null) form.value.volumeValue = String(cbm / (unit === 'CFT' ? 0.028316846592 : 1))
    form.value.volumeUnit = unit
  },
})
function measurementLabel(value: number | null) {
  return value == null ? '—' : value.toLocaleString('es-CR', { maximumFractionDigits: 4 })
}
const consolidationRows = ref<ScheduleRow[]>([])
const consolidationLoading = ref(false)
const consolidationError = ref('')
let consolidationRequest = 0
async function loadConsolidations() {
  const generation = ++consolidationRequest
  consolidationRows.value = []
  consolidationError.value = ''
  if (!['LCL','LTL'].includes(effectiveShipment.value)) { consolidationLoading.value = false; return }
  consolidationLoading.value = true
  try {
    const rows = await consolidationItinerariesForModality(effectiveShipment.value)
    if (generation === consolidationRequest) consolidationRows.value = rows
  } catch (cause) {
    if (generation === consolidationRequest) consolidationError.value = 'No se pudieron consultar los itinerarios. ' + (cause instanceof Error ? cause.message : '')
  } finally { if (generation === consolidationRequest) consolidationLoading.value = false }
}
const currentItineraryId = computed(() => form.value.sharedItineraryId || form.value.consolidationId || '')
const selectedConsolidation = computed(() => consolidationRows.value.find(row => row.id === currentItineraryId.value))
const consolidationOptions = computed(() => {
  const options = consolidationRows.value.map(row => ({ label: itineraryOptionLabel(row), value: row.id }))
  if (currentItineraryId.value && !options.some(row => row.value === currentItineraryId.value))
    options.unshift({ value: currentItineraryId.value, label: form.value.consolidationReference || 'Itinerario registrado (no disponible)' })
  return [{ label: 'Por confirmar / sin consolidado propio', value: '' }, ...options]
})
function selectConsolidation(value: string | number) {
  const row = consolidationRows.value.find(item => item.id === String(value))
  if (value && !row) return
  const samePricing = row?.source === 'PRICING' && row.id === form.value.consolidationId
  form.value.itinerarySelectionId = row?.id || ''
  form.value.consolidationId = row?.source === 'PRICING' ? row.id : ''
  form.value.sharedItineraryId = row?.source === 'OPERATIONS' ? row.id : ''
  if (!samePricing) form.value.consolidationNumber = null
  form.value.consolidationReference = row?.name || ''
}
watch(effectiveShipment, (mode, previous) => {
  if (previous && mode !== previous && !restoringOpening && !applyingQuote) selectConsolidation('')
  void loadConsolidations()
}, { immediate: true })
watch(activeStep, step => { if (step === 2 && ['LCL','LTL'].includes(effectiveShipment.value) && !consolidationLoading.value && (!consolidationRows.value.length || consolidationError.value)) void loadConsolidations() })
useOperationsDashboardRealtime(() => { if (['LCL','LTL'].includes(effectiveShipment.value)) void loadConsolidations() })
function isPickupService(service: unknown) {
  const item = typeof service === 'string' ? currentCatalog('pricing-services').find(row => row.id === service) : service
  const row = item && typeof item === 'object' ? item as unknown as Record<string, unknown> : {}
  const key = [typeof service === 'string' ? service : '', row.code, row.slug, row.label, row.value, row.name, row.serviceName, row.serviceCode].filter(Boolean).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return /recolec|recolect|pick[\s_-]*up/.test(key)
}
const pickupServiceSelected = computed(() => (form.value.services as unknown[]).some(isPickupService))
const pickupCatalogOption = computed(() => {
  const candidates = currentCatalog('pricing-services').filter(item => item.isActive && isPickupService(item))
  return candidates.find(item => /^(recolecci[oó]n|recolecta|pickup|pick.up)$/i.test(optionText(item).trim())) || candidates[0]
})
// EXW is mandatory pickup for a new opening. Use the real catalog ID and retain other selected services.
watch([requiresExwPickup, pickupServiceSelected, pickupCatalogOption], () => {
  if (!editingId.value && requiresExwPickup.value && !pickupServiceSelected.value && pickupCatalogOption.value) {
    form.value.services = [...new Set([...form.value.services, pickupCatalogOption.value.id])]
  }
}, { immediate: true })
const pickupRequired = computed(() => requiresExwPickup.value || pickupServiceSelected.value)
const stackableApplicable = computed(() => ['LCL', 'LTL', 'AIR', 'AIRCONSOL'].includes(effectiveShipment.value))
function conditionLabel(value: boolean | null) { return value === true ? 'Sí' : value === false ? 'No' : 'Por confirmar' }
const conditionChoices = [{ label: 'Sí', value: true }, { label: 'No', value: false }, { label: 'Por confirmar', value: null }] as const
const conditionFields = [{ key: 'isImo', label: 'IMO / Peligrosa' }, { key: 'overweight', label: 'Sobrepeso' }] as const
const fclConditions = computed(() => effectiveShipment.value === 'FCL')
function containerCondition(item: PlannedEquipment, unitNumber: number): ContainerCondition {
  const existing = Array.isArray(item.unitConditions) ? item.unitConditions.find(row => row.unitNumber === unitNumber) : undefined
  if (existing) return existing
  // Only a legacy negative declaration or a single legacy unit is attributable without guessing.
  const legacy = !Array.isArray(item.unitConditions)
  const flag = (key: ConditionFlag) => legacy && (form.value[key] === false || totalEquipment.value === 1) ? form.value[key] : null
  const isImo = flag('isImo'), overweight = flag('overweight')
  return { unitNumber, isImo, overweight, imoClass: isImo === true ? form.value.imoClass : '',
    unNumber: isImo === true ? form.value.unNumber : '', overweightNotes: overweight === true ? form.value.overweightNotes : '' }
}
function conditionsFor(item: PlannedEquipment): ContainerCondition[] {
  const count = Number(item.quantity)
  if (!Number.isSafeInteger(count) || count <= 0) return []
  return Array.from({ length: count }, (_, i) => containerCondition(item, i + 1))
}
const plannedConditions = computed(() => fclConditions.value ? form.value.equipment.flatMap(conditionsFor) : [])
const unresolvedLegacyConditions = computed(() => form.value.legacyContainerConditions ??
  (fclConditions.value && totalEquipment.value > 1 && form.value.equipment.every(item => !Array.isArray(item.unitConditions))
    ? { isImo: form.value.isImo === true, overweight: form.value.overweight === true } : null))
function aggregateCondition(key: ConditionFlag): boolean | null {
  if (!fclConditions.value) return form.value[key]
  const units = plannedConditions.value
  if (units.some(row => row[key] === true)) return true
  if (units.length && units.every(row => row[key] === false)) return false
  return unresolvedLegacyConditions.value?.[key] ? true : null
}
function conditionDetail(key: ConditionDetail): string {
  if (!fclConditions.value) return form.value[key]
  const flag = key === 'overweightNotes' ? 'overweight' : 'isImo'
  const details = [...new Set(plannedConditions.value.filter(row => row[flag] === true).map(row => row[key]).filter(Boolean))]
  // The per-container values are authoritative; do not invent a shared class or UN number.
  return details.length === 1 ? (details[0] ?? '') : details.length === 0 && unresolvedLegacyConditions.value?.[flag] ? form.value[key] : ''
}
function ensureContainerCondition(item: PlannedEquipment, unitNumber: number): ContainerCondition {
  if (!Array.isArray(item.unitConditions)) {
    form.value.legacyContainerConditions = unresolvedLegacyConditions.value
    item.unitConditions = conditionsFor(item)
  }
  if (!item.unitConditions.some(row => row.unitNumber === unitNumber)) item.unitConditions.push(containerCondition(item, unitNumber))
  return item.unitConditions.find(row => row.unitNumber === unitNumber)!
}
function setContainerCondition(item: PlannedEquipment, unitNumber: number, key: ConditionFlag, value: boolean | null) {
  const row = ensureContainerCondition(item, unitNumber)
  row[key] = value
  if (value !== true && key === 'isImo') { row.imoClass = ''; row.unNumber = '' }
  if (value !== true && key === 'overweight') row.overweightNotes = ''
}
function setContainerConditionDetail(item: PlannedEquipment, unitNumber: number, key: ConditionDetail, value: unknown) {
  ensureContainerCondition(item, unitNumber)[key] = String(value ?? '')
}
function setEquipmentQuantity(item: PlannedEquipment, value: unknown) {
  item.quantity = Math.max(1, Math.floor(Number(value) || 1))
  if (Array.isArray(item.unitConditions)) item.unitConditions = item.unitConditions.filter(row => row.unitNumber <= item.quantity)
}
function conditionSummary(key: ConditionFlag) {
  if (!fclConditions.value) return conditionLabel(form.value[key])
  const units = plannedConditions.value
  const yes = units.filter(row => row[key] === true).length
  const no = units.filter(row => row[key] === false).length
  const unknown = units.length - yes - no
  return units.length ? [yes && yes + ' sí', no && no + ' no', unknown && unknown + ' por confirmar'].filter(Boolean).join(' · ') : 'Por confirmar'
}
function equipmentConditionSummary(item: PlannedEquipment) {
  return conditionsFor(item).map(row => 'Contenedor ' + row.unitNumber + ': IMO ' + conditionLabel(row.isImo) + ', sobrepeso ' + conditionLabel(row.overweight)).join(' · ')
}
const suppliedMeasurement = (value: unknown) => value != null && String(value).trim() !== ''
const saveValidationIssues = computed(() => {
  const issues: string[] = []
  if (editingId.value ? !canEdit.value : !/^[0-9a-f-]{36}$/i.test(companyId.value)) issues.push(editingId.value ? 'Permiso de edición' : 'Empresa')
  if (!modalOptions.some(x => x.value === modality.value) && modality.value !== 'MULTIMODAL') issues.push('Modalidad del expediente')
  if (!/^[0-9a-f-]{36}$/i.test(accountId.value)) issues.push('Identificador del cliente CRM')
  if (!(priority.value >= 1 && priority.value <= 5)) issues.push('Prioridad (1 a 5)')
  if (!(complexity.value > 0)) issues.push('Complejidad mayor que cero')
  if (editingId.value && savedEditFingerprint.value) {
    const previous = JSON.parse(savedEditFingerprint.value).openingData
    if (previous.transportType !== form.value.transportType || previous.shipmentType !== form.value.shipmentType) {
      if (!effectiveShipment.value) issues.push('Tipo de embarque compatible')
      if (!form.value.pol.trim() || !form.value.poe.trim()) issues.push('POL y POE compatibles')
      if (!incotermChoices.value.some(option => option.value === selectedIncoterm.value)) issues.push('Incoterm compatible')
    }
  }
  if (form.value.originCountryCode && !/^[A-Za-z]{2}$/.test(form.value.originCountryCode)) issues.push('Código de país de origen (ISO de dos letras)')
  if (form.value.destinationCountryCode && !/^[A-Za-z]{2}$/.test(form.value.destinationCountryCode)) issues.push('Código de país de destino (ISO de dos letras)')
  if (needsEquipment.value && (!editingId.value || !savedEditFingerprint.value ||
      JSON.stringify(JSON.parse(savedEditFingerprint.value).openingData.equipment?.map((item: {equipmentType:string;quantity:number;weightKg?:number})=>[item.equipmentType,item.quantity,item.weightKg??null])) !== JSON.stringify(form.value.equipment.map(item=>[item.equipmentType,Number(item.quantity),item.weightKg??null])) ||
      JSON.parse(savedEditFingerprint.value).modalityCode !== modality.value)) {
    if (!form.value.equipment.every(x => Number.isInteger(x.quantity) && x.quantity > 0 && (x.weightKg == null || Number(x.weightKg) >= 0))) issues.push('Cantidad o peso de los equipos')
    if (!uniqueEquipment.value) issues.push('Equipos duplicados: unifica las cantidades')
  }
  return issues
})
const valid = computed(() => saveValidationIssues.value.length === 0)
const blockers = computed(() => {
  const result: string[] = [...(editingId.value ? saveValidationIssues.value : [])]
  if (!editingId.value && quoteRateId.value && !quoteHydrated.value) result.push('Cargar datos de la QUO')
  if (!editingId.value && quoteBusy.value) result.push('Cargando cotización')
  if (!editingId.value && requiresExwPickup.value && !pickupServiceSelected.value) result.push('Servicio de recolección EXW (catálogo)')
  if (!accountId.value) result.push('Cliente CRM')
  else if (!executiveLoading.value && !executiveAssigned.value) result.push('Ejecutivo comercial por asignar en CRM')
  if (!form.value.transportType) result.push('Modalidad de transporte')
  if (!effectiveShipment.value) result.push('Tipo de embarque')
  if (editingId.value && !form.value.cargoDescription.trim()) result.push('Descripción de la carga')
  if (!form.value.pol.trim()) result.push('POL / lugar de origen')
  if (!form.value.poe.trim()) result.push('POE / destino')
  if (!editingId.value) {
    if (!operation.value) result.push('País del cliente o sentido de operación')
    if (form.value.pol.trim() && selectedRouteType('pol', selectedPol.value) !== routeTerminal.value) result.push('Origen compatible con la modalidad')
    if (form.value.poe.trim() && selectedRouteType('poe', selectedPoe.value) !== routeTerminal.value) result.push('Entrada compatible con la modalidad')
    if (showPod.value && form.value.pod.trim() && selectedRouteType('pod', selectedPod.value) !== 'SD') result.push('Destino final compatible')
    if (suppliedMeasurement(form.value.estimatedWeightValue) && (!positive(form.value.estimatedWeightValue) || !['KG', 'LB'].includes(form.value.estimatedWeightUnit))) result.push('Peso estimado inválido')
    if (suppliedMeasurement(form.value.volumeValue) && (!positive(form.value.volumeValue) || !['CBM','CFT'].includes(form.value.volumeUnit))) result.push('Volumen inválido')
    if (suppliedMeasurement(form.value.packageCount) && (!positive(form.value.packageCount) || !Number.isInteger(Number(form.value.packageCount)))) result.push('Cantidad de bultos inválida')
  }
  if (!incoterms.includes(selectedIncoterm.value) || (!isMaritime.value && ['FAS','FOB','CFR','CIF'].includes(selectedIncoterm.value))) result.push('Incoterm aplicable al transporte')
  if (editingId.value && pickupRequired.value) {
    if (!form.value.pickupAddress.trim() && !validPoints(form.value.pickupLocations)) result.push('Dirección de recolecta')
  }
  if (needsEquipment.value && !form.value.equipment.length) result.push('Equipos')
  if (needsEquipment.value && form.value.equipment.some(x => !x.equipmentType.trim() || (!editingId.value && !currentCatalog(equipmentCatalogKey.value).some(item => item.id === resolvedEquipmentId(x) && item.isActive)))) result.push('Tipo de equipo por seleccionar')
  if (needsEquipment.value && !uniqueEquipment.value) result.push('Equipos duplicados: unifica las cantidades')
  if (!editingId.value && requiresWarehouse.value) {
    if (!eligibleAgents.value.some(item => item.id === form.value.agentId)) result.push('Agente de origen del WHS')
    if (!warehouseOptions.value.some(option => option.value === selectedWarehouse.value)) result.push('WHS compatible con el agente')
  }
  if (requiresWarehouse.value && !(warehouse.value || (!warehouseOptions.value.length && form.value.warehouseAddress.trim()))) result.push('WHS global o dirección del WHS')
  if (fclConditions.value) {
    if (plannedConditions.value.some(row => row.overweight === true && !row.overweightNotes.trim())) result.push('Observaciones de sobrepeso por contenedor')
  } else {
    if (editingId.value && form.value.overweight && !form.value.overweightNotes.trim()) result.push('Observaciones de sobrepeso')
  }
  return [...new Set(result)]
})
function addEquipment() { form.value.equipment.push({ equipmentType: '', equipmentCatalogId: '', quantity: 1, ...(fclConditions.value ? { unitConditions: [] } : {}) }) }

function toggleOperationalContact(id: string, selected: boolean) {
  contactsTouched.value = true
  form.value.contactIds = selected
    ? [...new Set([...form.value.contactIds, id])]
    : form.value.contactIds.filter(x => x !== id)
  // Keep legacy field for older cases; real IDs live in contactIds.
  form.value.contactReferences = form.value.contactIds.join(',')
}

async function resolveCrmOpeningData(id: string, client: {
  executiveName?: string; executiveUserId?: string; isCastroFallasExecutive?: boolean
}) {
  const generation = ++clientGeneration
  executiveLoading.value = true
  operationalContactsLoading.value = true
  operationalContacts.value = []
  operationalContactsIssue.value = ''
  executiveName.value = client.executiveName?.trim() || ''
  executiveUserId.value = client.executiveUserId?.trim() || ''
  institutionalExecutive.value = client.isCastroFallasExecutive === true
  try {
    const [accountResponse, contactsResponse] = await Promise.allSettled([
      crmGet('operations/accounts', id),
      editingId.value ? operationsApi.caseContactDirectory(editingId.value) :
        crmRequest<unknown>(crmPath('operations/accounts', id, 'contacts') + '?includeDirectory=true'),
    ])
    if (generation !== clientGeneration || accountId.value !== id) return
    if (accountResponse.status === 'fulfilled') {
      const account = accountResponse.value as Record<string, unknown>
      form.value.clientCountryId = String(account.countryId || form.value.clientCountryId || '')
      selectedClientName.value = String(account.displayName || selectedClientName.value || '')
      institutionalExecutive.value = institutionalExecutive.value || account.isCastroFallasExecutive === true
      executiveUserId.value = String(account.executiveUserId || executiveUserId.value || '')
      executiveName.value = String(account.executiveName || executiveName.value || '').trim()
    }
    if (institutionalExecutive.value && !executiveName.value) executiveName.value = 'Castro Fallas'
    if (executiveUserId.value && !executiveName.value) {
      try {
        const labels = await crmRequest<{ owners?: Record<string, string> }>(
          crmPath('calendar/labels') + '?' +
          new URLSearchParams({ ownerIds: executiveUserId.value }))
        if (generation !== clientGeneration || accountId.value !== id) return
        executiveName.value = labels.owners?.[executiveUserId.value]?.trim() || ''
      } catch { /* The CRM executive ID remains assigned if labels are unavailable. */ }
    }
    if (contactsResponse.status === 'fulfilled') {
      const raw = contactsResponse.value
      const directory = raw && typeof raw === 'object' && !Array.isArray(raw)
        ? raw as { divisions?: Array<{ id: string; name: string; isActive?: boolean }>; contacts?: unknown[] } : null
      crmDivisions.value = Array.isArray(directory?.divisions) ? directory.divisions.filter(d => d.isActive !== false) : []
      if (form.value.crmDivisionId) form.value.crmDivisionName =
        crmDivisions.value.find(d => d.id === form.value.crmDivisionId)?.name || form.value.crmDivisionName
      const entries = Array.isArray(directory?.contacts) ? directory.contacts : Array.isArray(raw) ? raw
        : raw && typeof raw === 'object' && Array.isArray((raw as {items?: unknown}).items)
          ? (raw as {items: unknown[]}).items : []
      operationalContacts.value = entries.flatMap((entry: unknown) => {
        if (!entry || typeof entry !== 'object') return []
        const relation = entry as Record<string, unknown>
        const contact = (relation.contact && typeof relation.contact === 'object'
          ? relation.contact : relation) as Record<string, unknown>
        const active = relation.isActive !== false && contact.isActive !== false &&
          !['INACTIVE','DISABLED'].includes(String(contact.status ?? '').toUpperCase())
        const operations = relation.isOperationsContact === true || contact.isOperationsContact === true
        const email = String(contact.email || '').trim()
        const name = String(contact.name || [contact.firstName,contact.lastName].filter(Boolean).join(' ') || '').trim()
        const contactId = String(contact.id || relation.contactId || '')
        return active && operations && contactId && name && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          ? [{ id: contactId, name, email, divisionIds: Array.isArray(relation.divisionIds) ? relation.divisionIds.map(String) : [] }] : []
      })
      if (!contactsTouched.value && !form.value.contactIds.length) {
        form.value.contactIds = defaultDivisionContacts(operationalContacts.value, form.value.crmDivisionId, crmDivisions.value.length > 0).map(contact => contact.id)
        form.value.contactReferences = form.value.contactIds.join(',')
      }
    } else {
      operationalContactsIssue.value = 'No se pudieron consultar los contactos de CRM; puede conservar el borrador.'
    }
  } finally {
    if (generation === clientGeneration) {
      executiveLoading.value = false
      operationalContactsLoading.value = false
    }
  }
}

function onCrmClientSelected(client: {
  countryId?: string | null;
  id: string; kind?: 'account' | 'lead'; displayName: string;
  executiveName: string; executiveUserId?: string; isCastroFallasExecutive?: boolean
} | null) {
  if (client?.kind === 'lead') {
    crmDivisions.value = []
    form.value.crmDivisionId = ''
    form.value.crmDivisionName = ''
    form.value.clientCountryId = ''
    form.value.clientCountryOverrideId = ''
    form.value.operationOverride = ''
    ++clientGeneration
    accountId.value = ''
    lastSelectedAccountId = ''
    selectedClientName.value = ''
    executiveName.value = ''
    executiveUserId.value = ''
    institutionalExecutive.value = false
    operationalContacts.value = []
    executiveLoading.value = false
    operationalContactsLoading.value = false
    operationalContactsIssue.value = ''
    error.value = 'Para aperturar el trámite, convierta primero el prospecto en una cuenta CRM.'
    return
  }
  if (!client) {
    crmDivisions.value = []
    form.value.crmDivisionId = ''
    form.value.crmDivisionName = ''
    form.value.clientCountryId = ''
    form.value.clientCountryOverrideId = ''
    form.value.operationOverride = ''
    ++clientGeneration
    lastSelectedAccountId = ''
    selectedClientName.value = ''
    executiveName.value = ''
    executiveUserId.value = ''
    institutionalExecutive.value = false
    operationalContacts.value = []
    executiveLoading.value = false
    operationalContactsLoading.value = false
    operationalContactsIssue.value = ''
    form.value.contactIds = []
    contactsTouched.value = false
    return
  }
  if (lastSelectedAccountId !== client.id) {
    crmDivisions.value = []
    form.value.crmDivisionId = ''
    form.value.crmDivisionName = ''
    form.value.clientCountryOverrideId = ''
    form.value.operationOverride = ''
    form.value.clientCountryId = client.countryId || ''
    form.value.contactIds = []
    form.value.contactReferences = ''
    contactsTouched.value = false
  }
  lastSelectedAccountId = client.id
  error.value = ''
  selectedClientName.value = client.displayName
  void resolveCrmOpeningData(client.id, client)
}
function countryFromRoute(group: 'pol' | 'poe' | 'pod', id: string, location: string): string {
  const item = currentCatalog(group).find(x => x.id === id && x.isActive)
    || currentCatalog(group).find(x => optionText(x).toLowerCase() === location.toLowerCase() && x.isActive)
  return resolveLocationCountryCode(item, currentCatalog('countries'))
}
watch(() => [selectedPol.value, form.value.pol, selectedPoe.value, form.value.poe, selectedPod.value, form.value.pod, showPod.value], () => {
  if (restoringOpening) return
  form.value.originCountryCode = countryFromRoute('pol', selectedPol.value, form.value.pol)
  form.value.destinationCountryCode = showPod.value && selectedPod.value
    ? countryFromRoute('pod', selectedPod.value, form.value.pod)
    : countryFromRoute('poe', selectedPoe.value, form.value.poe)
})
watch([selectedPol, selectedPoe, selectedPod], () => { if (!restoringOpening && !applyingQuote && autosaveReady.value && !editingId.value) form.value.operationOverride = '' })
async function searchCabys() {
  const query = form.value.cabysSearch.trim()
  if (query.length < 3) { error.value = 'Escriba al menos 3 caracteres para buscar CABYS.'; return }
  searchingCabys.value = true
  error.value = ''
  try {
    const payload = await callEndpoint<unknown>({
      method: 'GET',
      path: '/api/pricing/cabys?q=' + encodeURIComponent(query) + '&top=20',
      headers: { Accept: 'application/json' },
    })
    const root = payload as Record<string, unknown> | null
    const entries = Array.isArray(payload) ? payload : Array.isArray(root?.cabys) ? root.cabys
      : Array.isArray(root?.data) ? root.data : Array.isArray(root?.results) ? root.results
      : root && (root.codigo || root.code) ? [root] : []
    cabysResults.value = entries.map((row: unknown) => {
      const item = row as Record<string, unknown>
      return { code: String(item.codigo ?? item.code ?? item.cabys ?? ''),
        description: String(item.descripcion ?? item.description ?? item.detalle ?? '') }
    }).filter((item: {code:string;description:string}) => Boolean(item.code && item.description))
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'No se pudo consultar CABYS de Hacienda.'
  } finally { searchingCabys.value = false }
}
function chooseCabys(item: {code:string;description:string}) {
  form.value.cabysCode = item.code
  form.value.cargoDescription = item.description
  cabysResults.value = []
}
async function uploadDocument(category: string, categoryLabel: string, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || uploadingSupport.value) return
  uploadingSupport.value = category
  error.value = ''
  try {
    if (!form.value.supportEntityId) form.value.supportEntityId = crypto.randomUUID()
    const uploaded = await toast.promise(() => StorageService.uploadFile({
      file, sourceService: 'DholeWeb', entityType: 'OperationsOpeningSupport',
      entityId: form.value.supportEntityId,
      metadataJson: JSON.stringify({ category, categoryLabel, caseId: editingId.value || null }),
    }), { loading: toastText('actions.documentUploading'), success: toastText('actions.documentUploaded'), error: toastText('actions.documentUploadFailed') })
    form.value.supportDocuments.push({
      id: uploaded.id, fileName: uploaded.originalFileName,
      sizeInBytes: uploaded.sizeInBytes, category, categoryLabel,
    })
  } catch (cause) { error.value = cause instanceof Error ? cause.message : 'No se pudo subir el documento.' }
  finally { uploadingSupport.value = '' }
}
async function removeDocument(id: string) {
  try {
    await StorageService.deleteFile(id)
    toast.success(toastText('actions.documentRemoved'))
    form.value.supportDocuments = form.value.supportDocuments.filter(x => x.id !== id)
  } catch (cause) { toast.backendError(cause, undefined, toastText('actions.documentRemoveFailed')); error.value = cause instanceof Error ? cause.message : 'No se pudo eliminar el documento.' }
}
function toggleHandling(value: 'Redestino' | 'Anticipado') {
  form.value.portHandlingMode = form.value.portHandlingMode === value ? '' : value
}

async function loadContext() {
  try {
    const context = await operationsApi.createContext()
    companyId.value = context.companyId || ''
    initialCargoFactor.value = context.airCargoFactor || 6000
    if (!companyId.value) error.value = 'El servicio no pudo resolver la empresa operativa. Configure Operations antes de crear el expediente.'
  } catch (cause) { error.value = cause instanceof Error ? cause.message : 'No fue posible resolver el contexto.' }
  finally { loading.value = false }
}
async function initializeWorkspace() {
  if (!canInitialize.value || initializing.value) return
  initializing.value = true
  error.value = ''
  try {
    await operationsApi.initializeTeams()
    const context = await operationsApi.createContext()
    companyId.value = context.companyId || ''
    initialCargoFactor.value = context.airCargoFactor || 6000
    if (!companyId.value)
      error.value = 'El catálogo se inicializó, pero no se identificó la empresa operativa.'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'No se pudo inicializar Operaciones.'
  } finally { initializing.value = false }
}
// PostgreSQL is authoritative for unsubmitted manual openings. localStorage is
// retained only as an offline fallback, scoped to this user and company.
const draftStorageKey = computed(() =>
  'dhole.operations.manual-opening.v2:' + (auth.userId || 'guest') + ':' +
  (auth.clientId || 'company') + ':' + (editingId.value || 'new'))
let remoteDraftVersion = 0
let draftWriteQueue: Promise<void> = Promise.resolve()
function draftSnapshot(): Record<string, unknown> {
  const { weightValue: _manualWeight, weightUnit: _manualWeightUnit, pickupContact: _pickupContact, pickupWindow: _pickupWindow, ...draftForm } = form.value
  return {
    savedAt: Date.now(), version: 2, initialCargo: initialCargo.value, form: { ...draftForm, pickupLocations: operationalPoints(draftForm.pickupLocations), deliveryLocations: operationalPoints(draftForm.deliveryLocations) },
    routeIds: { pol: selectedPol.value, poe: selectedPoe.value, pod: selectedPod.value },
    accountId: accountId.value, selectedClientName: selectedClientName.value,
    modality: modality.value, step: activeStep.value,
    executiveName: executiveName.value, executiveUserId: executiveUserId.value,
    institutionalExecutive: institutionalExecutive.value,
    contactsTouched: contactsTouched.value, assignmentPendingId: assignmentPendingId.value,
    quoteRateId: quoteRateId.value, quoteLabel: quoteLabel.value, quoteHydrated: quoteHydrated.value,
  }
}
function persistLocalDraft(draft = draftSnapshot()) {
  if (!autosaveReady.value || editingId.value) return
  try { window.localStorage.setItem(draftStorageKey.value, JSON.stringify(draft)) }
  catch { /* An unavailable browser store must not prevent PostgreSQL autosave. */ }
}
function persistDraft() {
  if (!autosaveReady.value || editingId.value) return
  const draft = draftSnapshot()
  persistLocalDraft(draft)
  autosaveState.value = 'pending'
  // Serialize writes so ExpectedVersion always matches the previously
  // confirmed server version. A 409 is not blindly overwritten.
  draftWriteQueue = draftWriteQueue.catch(() => {}).then(async () => {
    if (!autosaveReady.value || editingId.value) return
    const { initialCargo: _localOnly, ...remoteDraft } = draft
    const saved = await operationsApi.saveManualOpeningDraft(remoteDraftVersion, remoteDraft)
    remoteDraftVersion = saved.version
    autosaveState.value = 'saved'
    lastAutoSaveAt.value = new Date(saved.updatedAtUtc).toLocaleTimeString([], {
      hour: '2-digit', minute: '2-digit',
    })
  }).catch(() => {
    // Preserve the fallback for a later retry or reconciliation after reconnect.
    autosaveState.value = 'error'
  })
}
function scheduleLocalDraft() {
  if (!autosaveReady.value || editingId.value) return
  if (autosaveTimer) clearTimeout(autosaveTimer)
  autosaveState.value = 'pending'
  autosaveTimer = setTimeout(persistDraft, 650)
}
function restoreLocalDraft(serverDraft?: Record<string, unknown>) {
  if (editingId.value) return
  try {
    const raw = serverDraft ? null : window.localStorage.getItem(draftStorageKey.value)
    if (!serverDraft && !raw) return
    const draft = serverDraft || JSON.parse(raw!) as Record<string, unknown>
    if (draft.version !== 2 || !Number.isFinite(Number(draft.savedAt)) ||
        (!serverDraft && Date.now() - Number(draft.savedAt) > 7 * 24 * 60 * 60 * 1000)) {
      if (!serverDraft) window.localStorage.removeItem(draftStorageKey.value)
      return
    }
    if (draft.form && typeof draft.form === 'object' && !Array.isArray(draft.form)) {
      form.value = { ...form.value, ...draft.form } as typeof form.value
      form.value.shippers = Array.isArray(form.value.shippers) ? form.value.shippers.filter(id => typeof id === 'string') : []
      form.value.consignee = typeof form.value.consignee === 'string' ? form.value.consignee : ''
      form.value.notify = typeof form.value.notify === 'string' ? form.value.notify : ''
      restoreDimensionValues()
      // Manual openings do not capture actual weight (Coordinación Origen owns it).
      form.value.weightValue = ''
      form.value.weightUnit = 'KG'
      if (!Array.isArray(form.value.services)) form.value.services = []
      if (!Array.isArray(form.value.contactIds)) form.value.contactIds = []
      if (!Array.isArray(form.value.equipment)) form.value.equipment = []
      if (!Array.isArray(form.value.supportDocuments)) form.value.supportDocuments = []
      if (!needsEquipment.value && form.value.shipmentType) form.value.equipment = []
      if (!isMaritime.value) form.value.portHandlingMode = ''
      if (!Array.isArray(form.value.pickupLocations)) form.value.pickupLocations = []
      if (!Array.isArray(form.value.deliveryLocations)) form.value.deliveryLocations = []
    }
    const restoredCargo = draft.initialCargo as InitialCargoDraft | undefined
    if (restoredCargo && typeof restoredCargo.topology === "string" && Array.isArray(restoredCargo.equipmentIds) && Array.isArray(restoredCargo.lines)) initialCargo.value=restoredCargo
    accountId.value = String(draft.accountId || '')
    lastSelectedAccountId = accountId.value
    selectedClientName.value = String(draft.selectedClientName || '')
    modality.value = String(draft.modality || '')
    if (canSelectQuote.value) {
      quoteRateId.value = typeof draft.quoteRateId === 'string' ? draft.quoteRateId : ''
      quoteLabel.value = typeof draft.quoteLabel === 'string' ? draft.quoteLabel : ''
      quoteHydrated.value = draft.quoteHydrated === true
    }
    executiveName.value = String(draft.executiveName || '')
    executiveUserId.value = String(draft.executiveUserId || '')
    institutionalExecutive.value = draft.institutionalExecutive === true
    contactsTouched.value = draft.contactsTouched === true
    assignmentPendingId.value = String(draft.assignmentPendingId || '')
    const step = Number(draft.step)
    activeStep.value = step >= 1 && step <= wizardSteps.length ? step : 1
    reconcileLocations()
    const routeIds = draft.routeIds
    if (routeIds && typeof routeIds === 'object' && !Array.isArray(routeIds)) {
      const ids = routeIds as Record<string, unknown>
      for (const [group, target] of [['pol', selectedPol], ['poe', selectedPoe], ['pod', selectedPod]] as const) {
        const id = ids[group]
        if (typeof id === 'string' && currentCatalog(group).some(item => item.id === id && item.isActive && optionText(item) === form.value[group]))
          target.value = id
      }
    }
    lastAutoSaveAt.value = new Date(Number(draft.savedAt)).toLocaleTimeString([], {
      hour: '2-digit', minute: '2-digit',
    })
    if (accountId.value && !assignmentPendingId.value) {
      void resolveCrmOpeningData(accountId.value, {
        executiveName: executiveName.value, executiveUserId: executiveUserId.value,
        isCastroFallasExecutive: institutionalExecutive.value,
      })
    }
  } catch { autosaveState.value = 'error' }
}
async function restoreDraft() {
  let server: { version: number; updatedAtUtc: string; draft: Record<string, unknown> } | null = null
  try {
    const response = await operationsApi.getManualOpeningDraft()
    if ('draft' in response && response.draft) {
      const snapshot = response as {
        version: number; updatedAtUtc: string; draft: Record<string, unknown>
      }
      server = { version: snapshot.version, updatedAtUtc: snapshot.updatedAtUtc,
        draft: snapshot.draft }
      remoteDraftVersion = snapshot.version
    }
  } catch {
    autosaveState.value = 'error'
  }
  let localSavedAt = 0
  try {
    const local = JSON.parse(window.localStorage.getItem(draftStorageKey.value) || 'null') as
      Record<string, unknown> | null
    localSavedAt = Number(local?.savedAt) || 0
  } catch { /* Invalid or restricted local backup. */ }
  const serverSavedAt = server ? new Date(server.updatedAtUtc).getTime() : 0
  if (server && serverSavedAt >= localSavedAt) restoreLocalDraft(server.draft)
  else restoreLocalDraft()
}
async function clearLocalDraft() {
  if (autosaveTimer) clearTimeout(autosaveTimer)
  autosaveReady.value = false
  try { window.localStorage.removeItem(draftStorageKey.value) }
  catch { /* storage restricted */ }
  await draftWriteQueue
  try { await operationsApi.clearManualOpeningDraft() }
  catch { /* Successful IDTRA creation is never reverted by failed cleanup. */ }
}
watch([form, accountId, selectedClientName, modality, activeStep, contactsTouched, assignmentPendingId, quoteRateId, quoteLabel, quoteHydrated, initialCargo],
  scheduleLocalDraft, { deep: true })
onBeforeUnmount(() => {
  if (autosaveTimer) clearTimeout(autosaveTimer)
  if (autosaveReady.value && !editingId.value) {
    persistLocalDraft()
    persistDraft()
  }
})

function buildOpeningData() {
  return {
      ...form.value,
      airlineId: form.value.transportType === 'AIR' && (editingId.value || form.value.airlineId) ? form.value.airlineId : undefined,
      shippers: [...new Set((Array.isArray(form.value.shippers) ? form.value.shippers : []).filter(Boolean))],
      ...(!editingId.value ? { etm: undefined, eta: undefined, invoiceReference: undefined } : {}),
      incotermName: selectedIncoterm.value,
      // Origin-owned measurements are preserved by the server; never write them from Aperturas.
      weightValue: undefined, weightUnit: undefined, weightKg: undefined,
      actualWeightValue: undefined, actualWeightUnit: undefined, actualWeightKg: undefined, equipmentUnits: undefined, originDetails: undefined,
      ...(!editingId.value ? { pickupContact: undefined, pickupWindow: undefined } : {}),
      estimatedWeightKg: estimatedKg.value,
      stackable: stackableApplicable.value ? form.value.stackable : null,
      isImo: aggregateCondition('isImo'),
      overweight: aggregateCondition('overweight'),
      imoClass: conditionDetail('imoClass'),
      unNumber: conditionDetail('unNumber'),
      overweightNotes: conditionDetail('overweightNotes'),
      legacyContainerConditions: fclConditions.value && unresolvedLegacyConditions.value ? {
        isImo: unresolvedLegacyConditions.value.isImo && plannedConditions.value.some(row => row.isImo === null),
        overweight: unresolvedLegacyConditions.value.overweight && plannedConditions.value.some(row => row.overweight === null),
      } : null,
      itinerarySelectionId: form.value.itinerarySelectionId,
      sharedItineraryId: ['LCL','LTL'].includes(effectiveShipment.value) ? form.value.sharedItineraryId || null : null,
      consolidationId: effectiveShipment.value === 'LCL' ? form.value.consolidationId || null : null,
      consolidationNumber: effectiveShipment.value === 'LCL' ? form.value.consolidationNumber : null,
      consolidationReference: ['LCL', 'LTL'].includes(effectiveShipment.value) ? String(selectedConsolidation.value?.name ?? form.value.consolidationReference ?? '').trim() : '',
      // Existing Pricing openings can carry zero as an unknown volume, not a measured zero.
      volumeValue: editingId.value && Number(form.value.volumeValue) === 0 ? null : form.value.volumeValue,
      volumeCbm: normalizedVolume.value,
      requiresPickup: pickupRequired.value,
      pickupAddress: pickupRequired.value ? (form.value.pickupLocations[0]?.address || form.value.pickupAddress) : '',
      pickupLocations: pickupRequired.value ? operationalPoints(form.value.pickupLocations) : [],
      requiresDelivery: deliveryRequired.value,
      destinationAddress: deliveryRequired.value ? (form.value.deliveryLocations[0]?.address || form.value.destinationAddress) : '',
      deliveryLocations: deliveryRequired.value ? operationalPoints(form.value.deliveryLocations) : [],
      operationDirection: operation.value === 'Import' ? 'IMPORT' : operation.value === 'Export' ? 'EXPORT' : operation.value ? 'OTHER' : '',
      ...(!editingId.value ? { operationType: operation.value, clientCountryCode: clientCountry.value, pod: showPod.value ? form.value.pod : '', warehouseId: requiresWarehouse.value ? selectedWarehouse.value : '', warehouseCatalogGroup: requiresWarehouse.value ? warehouseCatalogGroup.value : '', warehouseCatalogCode: requiresWarehouse.value ? catalogCode('warehouses', selectedWarehouse.value) : '', whsName: requiresWarehouse.value ? (warehouse.value ? optionText(warehouse.value) : form.value.warehouseAddress) : '', warehouseAddress: requiresWarehouse.value ? warehouseAddress.value : '' } : {}),
      ...(!editingId.value && !showCarrier.value ? { carrierId: '', carrierReference: '' } : {}),
      portHandlingMode: isMaritime.value ? form.value.portHandlingMode : '',
      ...Object.fromEntries((['length', 'width', 'height'] as const).flatMap(axis => [
        [`${axis}Value`, effectiveShipment.value === 'AIR' ? form.value[`${axis}Value`] : ''],
        [`${axis}Unit`, form.value[`${axis}Unit`]],
        [`${axis}Cm`, effectiveShipment.value === 'AIR' ? form.value[`${axis}Cm`] : ''],
      ])),
      ...(!editingId.value ? { openingValidationVersion: 10, serviceSelections: currentCatalog('pricing-services').filter(item => form.value.services.includes(item.id)).map(item => ({ id: item.id, code: item.code, label: optionText(item) })), providerSelections: ([['carriers', 'carrierReference', showCarrier.value ? form.value.carrierId : ''], ['agents', 'agentReference', form.value.agentId]] as const).flatMap(([group, field, id]) => { const item = currentCatalog(group).find(row => row.id === id && row.isActive); return item ? [{ group, field, id, code: item.code, label: optionText(item) }] : [] }), polCatalogId: selectedPol.value, poeCatalogId: selectedPoe.value, podCatalogId: showPod.value ? selectedPod.value : '', polCatalogCode: catalogCode('pol', selectedPol.value), poeCatalogCode: catalogCode('poe', selectedPoe.value), podCatalogCode: showPod.value ? catalogCode('pod', selectedPod.value) : '', polTerminalType: selectedRouteType('pol', selectedPol.value), poeTerminalType: selectedRouteType('poe', selectedPoe.value), podTerminalType: showPod.value ? selectedRouteType('pod', selectedPod.value) : undefined } : {}),
      equipment: form.value.equipment.map(item => ({
        equipmentType: item.equipmentType,
        equipmentCatalogId: resolvedEquipmentId(item) || undefined,
        ...(!editingId.value ? { equipmentCatalogCode: catalogCode(equipmentCatalogKey.value, resolvedEquipmentId(item)) } : {}),
        quantity: Number(item.quantity),
        ...(fclConditions.value ? { unitConditions: conditionsFor(item).map(row => ({ ...row })) } : {}),
        ...(editingId.value && item.weightKg != null ? { weightKg: item.weightKg } : {}),
      })).filter(() => needsEquipment.value || Boolean(editingId.value)),
      completionStatus: blockers.value.length ? 'DRAFT_INCOMPLETE' : 'READY_FOR_ORIGIN',
      missingFields: blockers.value,
      ...(!editingId.value ? { commercialStatus: 'SIN_QUO' } : {}),
  }
}

const completeness = ref<OpeningCompleteness | null>(null)
const openingRouting = computed(() => completeness.value?.routing)
const expectedTeam = computed(() => openingRouting.value?.teamName || 'Pendiente de definición')
const routingStageLabel: Record<string, string> = { ORIGIN: 'Origen', TRANSIT: 'Tránsito', HUB: 'HUB', REGIONAL: 'Regional', DESTINATION: 'Destino', TRANSVERSAL: 'Tránsito' }


const lastApertureChecklist = ref<ApertureChecklistItem[]>([])
const completenessError = ref('')
const completenessLoading = ref(false)
const retryCompleteness = ref(0)
const openingCollaboration = ref<OperationsCollaboration | null>(null)
const manualChecklistError = ref('')
const manualChecklistBusy = ref(false)
let manualChecklistSequence = 0
const manualOpeningTasks = computed(() => {
  const snapshot = openingCollaboration.value
  if (!snapshot || snapshot.caseId !== editingId.value || !canEdit.value) return []
  return snapshot.tasks.filter(task => !!task.caseStageId && snapshot.openingStages?.includes(task.caseStageId) &&
    snapshot.stageChecklistGates?.some(gate => gate.stageId === task.caseStageId) &&
    !task.automaticTrigger && !['CANCELLED', 'SKIPPED'].includes(task.status))
})
const manualOpeningDone = computed(() => manualOpeningTasks.value.filter(task => task.status === 'COMPLETED').length)
function canToggleOpeningTask(task: CollaborationTask) {
  return task.canComplete === true && manualOpeningTasks.value.some(row => row.id === task.id)
}
async function loadOpeningManualChecklist() {
  const id = editingId.value, actor = auth.userId
  if (!id || !actor || !canEdit.value || manualChecklistBusy.value) return
  const sequence = ++manualChecklistSequence
  try {
    const snapshot = await operationsApi.collaboration(id)
    if (sequence === manualChecklistSequence && editingId.value === id && auth.userId === actor && canEdit.value && snapshot.caseId === id) {
      openingCollaboration.value = snapshot
      manualChecklistError.value = ''
    }
  } catch {
    if (sequence === manualChecklistSequence && editingId.value === id && auth.userId === actor) {
      openingCollaboration.value = null
      manualChecklistError.value = 'No se pudieron consultar las actividades manuales.'
    }
  }
}
watch([editingId, canEdit, () => auth.userId], () => {
  ++manualChecklistSequence
  openingCollaboration.value = null
  manualChecklistError.value = ''
  void loadOpeningManualChecklist()
}, { immediate: true })
async function toggleOpeningTask(task: CollaborationTask) {
  const id = editingId.value, actor = auth.userId
  if (!id || !actor || manualChecklistBusy.value || !canToggleOpeningTask(task)) return
  ++manualChecklistSequence
  manualChecklistBusy.value = true
  manualChecklistError.value = ''
  let failure = ''
  try {
    await operationsApi.completeCollaborationTask(id, task.id, { expectedVersion: task.version, completed: task.status !== 'COMPLETED' })
    if (editingId.value === id && auth.userId === actor) {
      toast.success(task.status === 'COMPLETED' ? 'Actividad de Apertura reabierta' : 'Actividad de Apertura completada')
    }
  } catch (cause) {
    failure = openingChecklistError(cause)
    if (editingId.value === id && auth.userId === actor) toast.backendError(cause, 'No se pudo actualizar la actividad de Apertura')
  } finally {
    manualChecklistBusy.value = false
    if (editingId.value === id && auth.userId === actor && canEdit.value) {
      await loadOpeningManualChecklist()
      if (failure) manualChecklistError.value = failure
    } else {
      void loadOpeningManualChecklist()
    }
  }
}
let completenessSequence = 0
let completenessTimer: ReturnType<typeof setTimeout> | undefined
const previewPayload = computed(() => ({ modality: modality.value, accountId: accountId.value, companyId: companyId.value, openingData: buildOpeningData() }))
const previewFingerprint = computed(() => JSON.stringify(previewPayload.value))
watch([previewFingerprint, editingId, canEdit, retryCompleteness], () => {
  const sequence = ++completenessSequence
  if (completenessTimer) clearTimeout(completenessTimer)
  completeness.value = null
  completenessError.value = ''
  completenessLoading.value = false
  if (editingId.value && !canEdit.value) return
  completenessLoading.value = true
  const payload = previewPayload.value
  const account = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.accountId)
    ? payload.accountId : '00000000-0000-0000-0000-000000000000'
  completenessTimer = setTimeout(async () => {
    try {
      const result = await operationsApi.previewOpeningCompleteness(payload.modality, account, payload.openingData, editingId.value || undefined, payload.companyId || undefined)
      if (sequence === completenessSequence) {
        completeness.value = result
        lastApertureChecklist.value = result.checklist ?? []
      }
    } catch {
      if (sequence === completenessSequence) completenessError.value = 'No se pudo consultar la validación de Operations. Revisa la información y reintenta.'
    } finally {
      if (sequence === completenessSequence) completenessLoading.value = false
    }
  }, 250)
}, { deep: true, immediate: true })
const apertureChecklist = computed(() => completeness.value?.checklist ?? lastApertureChecklist.value)
watch(editingId, () => { lastApertureChecklist.value = [] })
const checklistMode = (item: ApertureChecklistItem) => item.completionMode ?? (['APE-01', 'APE-02', 'APE-11', 'APE-12'].includes(item.code) ? 'AUTO' : item.code === 'APE-10' ? 'VALIDATE' : 'DATA')
const apertureChecklistGroups = computed(() => [
  { key: 'DATA', title: 'Datos de apertura', items: apertureChecklist.value.filter(item => checklistMode(item) === 'DATA' && item.completionStatus !== 'NO_APLICA') },
  { key: 'VALIDATE', title: 'Revisión', items: apertureChecklist.value.filter(item => checklistMode(item) === 'VALIDATE') },
  { key: 'AUTO', title: 'Se ejecutan automáticamente', items: apertureChecklist.value.filter(item => checklistMode(item) === 'AUTO') },
].filter(group => group.items.length))
const apertureChecklistApplicable = computed(() => apertureChecklist.value.filter(item => item.completionStatus !== 'NO_APLICA'))
const apertureChecklistDone = computed(() => apertureChecklistApplicable.value.filter(item => item.completionStatus === 'CONFIRMADO').length)
const apertureChecklistBlocked = computed(() => apertureChecklist.value.filter(item => item.completionStatus === 'PENDIENTE_BLOQUEANTE').length)
const apertureChecklistPercent = computed(() => apertureChecklistApplicable.value.length ? Math.round(apertureChecklistDone.value * 100 / apertureChecklistApplicable.value.length) : 0)
function checklistStatus(item: ApertureChecklistItem) {
  if (item.completionStatus === 'CONFIRMADO') return 'Completado'
  if (item.completionStatus === 'PENDIENTE_BLOQUEANTE') return 'Requiere atención'
  if (item.completionStatus === 'NO_APLICA') return 'No aplica'
  return checklistMode(item) === 'AUTO' ? 'Automático · pendiente de evento' :
    checklistMode(item) === 'VALIDATE' ? 'Pendiente de revisión' : 'Datos que se pueden confirmar después'
}
function refreshOpeningChecklist(event: Event) {
  const detail = (event as CustomEvent<{ endpoint?: string }>).detail
  // Only actual mutations of this case may refresh the read-only preview.
  const endpoint = detail?.endpoint?.split('?')[0] ?? ''
  if (editingId.value && (endpoint === `/api/operations/cases/${editingId.value}` || endpoint.startsWith(`/api/operations/cases/${editingId.value}/`))) {
    retryCompleteness.value++
    void loadOpeningManualChecklist()
  }
}
onMounted(() => window.addEventListener('dhole:data:changed', refreshOpeningChecklist))
onBeforeUnmount(() => window.removeEventListener('dhole:data:changed', refreshOpeningChecklist))
onBeforeUnmount(() => {
  ++completenessSequence
  ++manualChecklistSequence
  if (completenessTimer) clearTimeout(completenessTimer)
})
const serverBlockers = computed(() => completeness.value?.missingFields.length ?? 0)
const statusGroups = computed(() => (['PENDIENTE_BLOQUEANTE', 'PENDIENTE_PERMITIDO', 'CONFIRMADO', 'NO_APLICA'] as const).map(status => ({ status, fields: completeness.value?.fields.filter(field => field.completionStatus === status) || [] })))
const selectedStatusGroup = ref('PENDIENTE_PERMITIDO')
watch(serverBlockers, count => { if (count > 0) selectedStatusGroup.value = 'PENDIENTE_BLOQUEANTE' })
const reviewValidationPending = computed(() => activeStep.value === 3 && !completeness.value?.canPassFieldValidation)
const manualReviewBlockers = computed(() => [...new Set([
  ...blockers.value,
  ...(completeness.value?.missingFields ?? []).map(openingFieldLabel),
])])
const manualReviewReady = computed(() => valid.value && !manualReviewBlockers.value.length &&
  !completenessLoading.value && !completenessError.value && completeness.value?.canPassFieldValidation === true)
const manualReviewSections = computed(() => [
  { title: 'Cliente y comercial', icon: UserRound, step: 1, rows: [
    { label: 'Cliente', value: selectedClientName.value || 'Por seleccionar' },
    { label: 'Vendedor', value: accountId.value ? executiveLabel.value : 'Por seleccionar' },
    { label: 'División', value: form.value.crmDivisionName || 'Sin división' },
    { label: 'Contacto operativo', value: selectedOperationalContacts.value.map(contact => contact.name).join(' · ') || 'Sin contacto seleccionado' },
    { label: 'QUO', value: quoteRateId.value ? (quoteLabel.value || 'Vínculo seleccionado') + ' · Se verificará en Pricing' : 'Sin QUO vinculada' },
  ] },
  { title: 'Transporte y ruta', icon: Route, step: 1, rows: [
    { label: 'Transporte', value: availableTransportOptions.find(x => x.value === form.value.transportType)?.label || 'Por seleccionar' },
    { label: 'Tipo de embarque', value: shipmentOptions.value.find(x => x.value === effectiveShipment.value)?.label || 'Por seleccionar' },
    { label: 'Sentido de operación', value: operationLabel.value || 'Por seleccionar' },
    { label: 'Incoterm', value: selectedIncoterm.value || 'Por seleccionar' },
    ...(pickupRequired.value ? [{ label: 'Recolecta', value: form.value.pickupLocations.map(point => point.address).filter(Boolean).join(' · ') || form.value.pickupAddress || 'Por confirmar' }] : []),
    { label: 'POL · Origen', value: form.value.pol || 'Por seleccionar' },
    { label: 'POE · Entrada', value: form.value.poe || 'Por seleccionar' },
    ...(showPod.value ? [{ label: 'POD · Destino final', value: form.value.pod || 'Por seleccionar' }] : []),
    ...(requiresWarehouse.value ? [{ label: 'WHS', value: [warehouse.value ? optionText(warehouse.value) : '', warehouseOwnerLabel.value, warehouseAddress.value].filter(Boolean).join(' · ') || 'Por seleccionar' }] : []),
  ] },
  { title: 'Mercancía y equipos', icon: Package, step: 2, rows: [
    { label: 'IMO', value: conditionSummary('isImo') },
    ...(stackableApplicable.value ? [{ label: 'Estibable', value: conditionLabel(form.value.stackable) }] : []),
    { label: 'Sobrepeso', value: conditionSummary('overweight') },
    ...(fclConditions.value ? form.value.equipment.map((item, i) => ({ label: 'Contenedores ' + (item.equipmentType || i + 1), value: equipmentConditionSummary(item) })) : []),
    ...(['LCL','LTL'].includes(effectiveShipment.value) ? [{ label: 'Nombre del consolidado', value: selectedConsolidation.value?.name || form.value.consolidationReference || 'Por confirmar' }] : []),
    { label: 'Cantidad de bultos', value: form.value.packageCount || 'Por completar' },
    { label: 'Peso estimado', value: positive(form.value.estimatedWeightValue) ? form.value.estimatedWeightValue + ' ' + form.value.estimatedWeightUnit : 'Por completar' },
    { label: 'Volumen', value: positive(form.value.volumeValue) ? form.value.volumeValue + ' ' + form.value.volumeUnit : 'Por completar' },
    ...(needsEquipment.value ? [{ label: effectiveShipment.value === 'FTL' ? 'Furgones: cantidad y tipo' : 'Contenedores: cantidad y tipo', value: form.value.equipment.filter(x => x.equipmentType).map(x => x.quantity + ' × ' + x.equipmentType).join(' · ') || 'Por seleccionar' }] : []),
  ] },
  { title: 'Servicios y proveedores', icon: Truck, step: 2, rows: [
    { label: 'Servicios', value: selectedServiceLabels.value.join(' · ') || 'Por seleccionar' },
    ...(showCarrier.value ? [{ label: 'Naviera', value: form.value.carrierReference || 'Por seleccionar' }] : []),
    { label: 'Agente', value: form.value.agentReference || 'Sin agente seleccionado' },
  ] },
])

// Existing cases have their own optimistic-concurrency token. Never use or clear
// the new-opening draft endpoint while editing a persisted IDTRA.
const editReady = ref(false)
const discardEditOpen = ref(false)
let hydratedEditActor: string | null | undefined
const manualSaveMessage = ref('')
const finalizingOpening = ref(false)
const existingSaveDisabled = computed(() => cargoBusy.value || finalizingOpening.value || loading.value || saving.value || !editReady.value || !canEdit.value || auth.userId !== hydratedEditActor || !existingEditDirty.value)
let editTimer: ReturnType<typeof setTimeout> | undefined
let editWrite: Promise<boolean> | null = null
const existingEditPayload = computed(() => ({
  modalityCode: modality.value, priority: Number(priority.value),
  complexityPoints: Number(complexity.value),
  originCountryCode: form.value.originCountryCode.toUpperCase() || null,
  destinationCountryCode: form.value.destinationCountryCode.toUpperCase() || null,
  openingData: buildOpeningData(),
}))
const existingEditFingerprint = computed(() => JSON.stringify(existingEditPayload.value))
const existingEditDirty = computed(() => editReady.value && (existingEditFingerprint.value !== savedEditFingerprint.value || !!existingCargoEdit.value))
function setCargoBusy(value: boolean) {
  cargoBusy.value = value
  if (!value && existingEditDirty.value) scheduleExistingEdit()
}
function applyExistingCargo(edit: CargoEdit, snapshot: CargoSnapshot) {
  if (edit.expectedVersion !== existingVersion.value) { error.value = 'El trámite cambió. Revisa la versión antes de editar.'; return }
  existingCargoEdit.value = edit
  existingCargoPreview.value = snapshot
  autosaveState.value = 'pending'
}
function scheduleExistingEdit() {
  if (editTimer) clearTimeout(editTimer)
  if (editReady.value && existingEditDirty.value) autosaveState.value = 'pending'
}
function persistExistingOpening(force = false): Promise<boolean> {
  if (editTimer) clearTimeout(editTimer)
  if (editWrite) return editWrite
  if (cargoBusy.value) return Promise.resolve(false)
  if (!editingId.value || !editReady.value || auth.userId !== hydratedEditActor || !canEdit.value || !valid.value) return Promise.resolve(false)
  // Only background autosave may skip an unchanged snapshot. An explicit save must be confirmed by the API.
  if (!force && !existingEditDirty.value) return Promise.resolve(true)
  const id = editingId.value
  const actor = auth.userId
  const fingerprint = existingEditFingerprint.value
  const payload = JSON.parse(fingerprint) as typeof existingEditPayload.value
  const previous = savedEditFingerprint.value ? JSON.parse(savedEditFingerprint.value).openingData : {}
  const openingData = Object.fromEntries(Object.entries(payload.openingData).filter(([key,value])=>JSON.stringify(value)!==JSON.stringify(previous[key])))
  saving.value = true
  autosaveState.value = 'pending'
  error.value = ''
  let succeeded = false
  editWrite = (async () => {
    try {
      const saved = await operationsApi.updateCase(id, { ...payload, openingData, openingDataPartial: true, expectedVersion: existingVersion.value, ...(existingCargoEdit.value ? { cargo: { ...existingCargoEdit.value, stage: 'APERTURAS' } } : {}) })
      if (editingId.value !== id || auth.userId !== actor) return false
      existingVersion.value = saved.version
      existingCargoEdit.value = null; existingCargoPreview.value = null; cargoRefreshKey.value++
      savedEditFingerprint.value = fingerprint
      lastAutoSaveAt.value = new Date(saved.updatedAtUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      autosaveState.value = existingEditDirty.value ? 'pending' : 'saved'
      succeeded = true
      return true
    } catch (cause) {
      if (editingId.value === id && auth.userId === actor) {
        autosaveState.value = 'error'
        error.value = (cause instanceof Error ? cause.message : 'No se pudo guardar el expediente.') + ' Los cambios siguen en pantalla; no se sobrescribirá otra versión.'
      }
      return false
    } finally {
      saving.value = false
      editWrite = null
      if (succeeded && editingId.value === id && existingEditDirty.value) scheduleExistingEdit()
    }
  })()
  return editWrite
}
async function loadRegisteredOpeningServices() {
  const id = editingId.value
  if (!id) return
  registeredServicesReady.value = false
  registeredServicesError.value = ''
  try {
    const result = await operationsApi.caseServicesAndReviews(id)
    if (editingId.value !== id) return
    registeredServiceLines.value = result.services
    registeredServicesReady.value = true
  } catch {
    if (editingId.value === id) registeredServicesError.value = 'No se pudieron consultar los servicios registrados. Reintenta antes de añadir otro.'
  }
}
async function addOpeningService() {
  const id = editingId.value
  const item = currentCatalog('pricing-services').find(row => row.id === newOpeningServiceId.value && row.isActive)
  const reason = newOpeningServiceReason.value.trim()
  if (!id || !item || !canEdit.value || !editReady.value || !registeredServicesReady.value || addingOpeningService.value || saving.value || reason.length < 10 || !availableOpeningServices.value.some(option => option.value === item.id)) return
  addingOpeningService.value = true
  openingServiceMessage.value = ''
  registeredServicesError.value = ''
  try {
    // Flush the opening before the versioned commercial command. Never overwrite concurrent edits.
    if (existingEditDirty.value) throw new Error('Guarda las modificaciones pendientes antes de agregar el servicio.')
    const fingerprint = JSON.stringify([id, item.id, reason])
    if (openingServiceRequestFingerprint !== fingerprint) {
      openingServiceRequestFingerprint = fingerprint
      openingServiceRequestKey = crypto.randomUUID()
    }
    const result = await operationsApi.addCaseService(id, { idempotencyKey: openingServiceRequestKey,
      serviceCode: item.code, serviceName: optionText(item), reason, catalogServiceId: item.id, expectedVersion: existingVersion.value })
    const detail = await operationsApi.caseDetail(id)
    if (editingId.value !== id) return
    if (result.version == null || detail.version !== result.version) throw new Error('El servicio se registró, pero el expediente cambió. Actualiza la apertura para continuar.')
    const persisted = JSON.parse(detail.openingDataJson || '{}') as { services?: string[]; serviceSelections?: typeof form.value.serviceSelections }
    if (!Array.isArray(persisted.services) || !persisted.services.includes(item.id)) throw new Error('No se pudo confirmar el servicio en el expediente. Actualiza la apertura.')
    form.value.services = persisted.services
    form.value.serviceSelections = Array.isArray(persisted.serviceSelections) ? persisted.serviceSelections : []
    existingVersion.value = detail.version
    savedEditFingerprint.value = existingEditFingerprint.value
    retryCompleteness.value++
    newOpeningServiceId.value = ''
    newOpeningServiceReason.value = ''
    openingServiceRequestKey = ''
    openingServiceRequestFingerprint = ''
    openingServiceMessage.value = 'Servicio agregado. La revisión comercial quedó registrada en Pricing.'
    toast.success(openingServiceMessage.value)
    await loadRegisteredOpeningServices()
  } catch (cause) {
    registeredServicesError.value = cause instanceof Error ? cause.message : 'No fue posible agregar el servicio.'
    if (editingId.value === id) toast.backendError(cause, 'No fue posible confirmar el servicio en la apertura')
  } finally { addingOpeningService.value = false }
}
watch(existingEditFingerprint, () => {
  manualSaveMessage.value = ''
  scheduleExistingEdit()
})
watch(() => auth.userId, actor => {
  if (editReady.value && actor !== hydratedEditActor) {
    if (editTimer) clearTimeout(editTimer)
    editReady.value = false
    canEdit.value = false
  }
})
async function discardExistingEdit() {
  if (editWrite || !editingId.value) return
  const id = editingId.value
  if (editTimer) clearTimeout(editTimer)
  discardEditOpen.value = false
  existingCargoEdit.value = null; existingCargoPreview.value = null
  editReady.value = false
  await router.push({ name: 'operations-case-detail', params: { id } })
}
function retryExistingEditOnline() {
  if (existingEditDirty.value) scheduleExistingEdit()
}
function protectPendingExistingEdit(event: BeforeUnloadEvent) {
  if (existingEditDirty.value || editWrite || cargoBusy.value) { event.preventDefault(); event.returnValue = '' }
}
onBeforeRouteLeave(async () => {
  if (cargoBusy.value) { error.value = 'Finalice o descarte la edición de mercancías.'; return false }
  if (!existingEditDirty.value && !editWrite) return true
  error.value ||= 'Hay cambios sin guardar. Corrija los datos o reintente antes de salir.'
  return false
})
onMounted(() => {
  window.addEventListener('online', retryExistingEditOnline)
  window.addEventListener('beforeunload', protectPendingExistingEdit)
})
onBeforeUnmount(() => {
  if (editTimer) clearTimeout(editTimer)
  window.removeEventListener('online', retryExistingEditOnline)
  window.removeEventListener('beforeunload', protectPendingExistingEdit)
})
async function save() {
  if (editingId.value) {
    manualSaveMessage.value = ''
    if (existingSaveDisabled.value) return
    if (!valid.value) {
      error.value = 'No se pueden guardar las modificaciones: ' + saveValidationIssues.value.join('; ') + '.'
      return
    }
    error.value = ''
    const id = editingId.value, actor = auth.userId
    const current = () => editingId.value === id && auth.userId === actor && editReady.value
    finalizingOpening.value = true
    try {
      const saved = await persistExistingOpening(true)
      if (!(saved && !existingEditDirty.value && editReady.value) || !current()) {
        if (current() && error.value) toast.error(toastText('actions.openingSaveFailed'))
        return
      }
      manualSaveMessage.value = 'Modificaciones guardadas correctamente.'
      toast.success(toastText('actions.openingSaved'))
      // Approval and assignment stay in the existing explicit Aperturas decision flow.
      if (current()) await router.replace({ name: 'operations-case-detail', params: { id } })
    } catch (cause) {
      if (current()) toast.backendError(cause, undefined, toastText('actions.openingSaveFailed'))
      if (current()) error.value = 'Los cambios confirmados se conservan. ' + (cause instanceof Error ? cause.message : '')
    } finally {
      finalizingOpening.value = false
    }
    return
  }
  if (cargoBusy.value || incompatibleInitialCargo.value) { error.value = "Finalice la edición o reconcilie los equipos del detalle de mercancías."; return }
  if (saving.value || quoteBusy.value || (quoteRateId.value && !quoteHydrated.value && !assignmentPendingId.value) || (editingId.value ? !canEdit.value : !auth.hasScope('operations.case.create'))) return
  if ((!valid.value || blockers.value.length > 0 || serverBlockers.value > 0 || reviewValidationPending.value) && !assignmentPendingId.value && !editingId.value) {
    error.value = 'Completa los campos indispensables antes de crear y asignar el trámite. Los avances se guardan automáticamente en PostgreSQL (con copia local de respaldo).'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const openingData = buildOpeningData()
    const result = assignmentPendingId.value
        ? { id: assignmentPendingId.value }
        : await toast.promise(() => operationsApi.createAperture({
          companyId: companyId.value,
          accountId: accountId.value,
          modalityCode: modality.value,
          priority: Number(priority.value),
          complexityPoints: Number(complexity.value),
          originCountryCode: routingCountries.value.origin || null,
          destinationCountryCode: routingCountries.value.destination || null,
          openingData,
          ...(initialCargo.value?.lines.length ? { initialCargo:{ equipmentIds:initialCargo.value.equipmentIds,lines:initialCargo.value.lines } } : {}),
          ...(quoteRateId.value && canSelectQuote.value ? { quoteRateId: quoteRateId.value } : {}),
        }), {
          loading: toastText('actions.openingCreating'),
          success: created => ({
            type: 'success',
            title: toastText('actions.openingCreated'),
            duration: 10_000,
            action: {
              label: toastText('actions.openOpening'),
              run: async () => { await router.push({ name: 'operations-case-detail', params: { id: created.id } }) },
            },
          }),
          error: toastText('actions.openingCreateFailed'),
        })
    if (!editingId.value) {
      assignmentPendingId.value = result.id
      persistLocalDraft()
    }
    await clearLocalDraft()
    await router.push({ name: 'operations-cases', query: { manualSubmitted: '1' } })
  } catch (cause) {
    error.value = assignmentPendingId.value
      ? 'El IDTRA existente no se duplicará. Consulta su estado en Aperturas. Detalle: ' + (cause instanceof Error ? cause.message : 'Error desconocido')
      : cause instanceof Error ? cause.message : 'No se pudo crear la apertura.'
  } finally { saving.value = false }
}
function syncSelectedRoute(key: 'pol' | 'poe' | 'pod', id: string) {
  const label = lookupLabel(key, id)
  if (label) {
    form.value[key] = label
    form.value[`${key}CatalogId`] = id
    form.value[`${key}CatalogCode`] = catalogCode(key, id)
    form.value[`${key}TerminalType`] = selectedRouteType(key, id) || ''
  } else if (!restoringOpening && !id && !form.value[key]) {
    form.value[`${key}CatalogId`] = ''
    form.value[`${key}CatalogCode`] = ''
    form.value[`${key}TerminalType`] = ''
  }
}
watch(selectedPol, id => syncSelectedRoute('pol', id))
watch(selectedPoe, id => syncSelectedRoute('poe', id))
watch(selectedPod, id => syncSelectedRoute('pod', id))
watch(selectedWarehouse, id => { const label = lookupLabel('warehouses', id); if (label) { form.value.whsName = label; form.value.warehouseId = id; form.value.warehouseAddress = String(catalogMetadata(warehouse.value).address || catalogMetadata(warehouse.value).fullAddress || '') } })
// Reuse the authenticated Operations SignalR subscription. Refresh projections only;
 // never overwrite an unsaved opening or silently advance its concurrency token.
useOperationsCaseRealtime(editingId, async (id, reason) => {
  if (editingId.value !== id) return
  if (reason === 'revoked') {
    cargoAccessRevoked.value = true
    canEdit.value = false
    completeness.value = null
    lastApertureChecklist.value = []
    registeredServiceLines.value = []
    registeredServicesReady.value = false
    error.value = 'El acceso a esta apertura cambió. Regresa al listado de trámites.'
    return
  }
  cargoRefreshKey.value++
  if (!editReady.value || !canEdit.value) return
  retryCompleteness.value++
  await Promise.all([loadOpeningManualChecklist(), ...(!addingOpeningService.value ? [loadRegisteredOpeningServices()] : [])])
})
onMounted(async () => {
  await Promise.all([loadContext(), loadPricingCatalogs()])
  if (!editingId.value) {
    await restoreDraft()
    autosaveReady.value = true
    if (quoteRateId.value && !quoteHydrated.value && !assignmentPendingId.value) await selectQuote(quoteRateId.value)
  }
  if (editingId.value) {
    try {
      const [detail, tabs] = await Promise.all([
        operationsApi.caseDetail(editingId.value), operationsApi.caseTabs(editingId.value),
      ])
      canEdit.value = tabs.tabs.some(x => x.code === 'RESUMEN' && x.accessLevel === 'EDITABLE')
      if (!canEdit.value) { error.value = 'No tiene permisos para modificar esta apertura.'; return }
      restoringOpening = true
      recoverAirAvailable.value = detail.modalityCode === 'LCL' && Boolean(detail.sourceQuoteOptionId)
      existingVersion.value = detail.version
      accountId.value = detail.accountId
      lastSelectedAccountId = detail.accountId
      companyId.value = detail.companyId
      modality.value = detail.modalityCode
      priority.value = detail.priority
      complexity.value = detail.complexityPoints
      const parsed = JSON.parse(detail.openingDataJson || '{}') as Record<string, unknown>
      selectedClientName.value = String(parsed.clientName || '')
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        form.value = { ...form.value, ...parsed } as typeof form.value
        form.value.shippers = Array.isArray(form.value.shippers) ? form.value.shippers.filter(id => typeof id === 'string') : []
        form.value.consignee = typeof form.value.consignee === 'string' ? form.value.consignee : ''
        form.value.notify = typeof form.value.notify === 'string' ? form.value.notify : ''
        restoreDimensionValues()
        if (!positive(form.value.estimatedWeightValue) && positive(parsed.quotedWeightKg)) {
          form.value.estimatedWeightValue = String(parsed.quotedWeightKg)
          form.value.estimatedWeightUnit = 'KG'
        }
        const term = normalizeIncotermCode(form.value.incoterm, form.value.incotermName)
        if (incoterms.includes(term)) { form.value.incoterm = term; form.value.incotermName = term }
        if (typeof parsed.requiresPickup !== 'boolean' && typeof parsed.pickupAddress === 'string' && parsed.pickupAddress.trim())
          form.value.requiresPickup = true
        if (!Array.isArray(form.value.services)) form.value.services = []
        if (!Array.isArray(form.value.contactIds)) form.value.contactIds = []
        if (!Array.isArray(form.value.pickupLocations)) form.value.pickupLocations = []
        if (!Array.isArray(form.value.deliveryLocations)) form.value.deliveryLocations = []
      }
      if (detail.modalityCode === 'LCL' && !form.value.consolidationId && !form.value.consolidationNumber && !form.value.consolidationReference && detail.sourceQuoteOptionId) {
        try {
          const quote = await operationsQuoteApi.detail(detail.sourceQuoteOptionId)
          form.value.consolidationId = quote.consolidationId || ''
          form.value.consolidationNumber = quote.consolidationNumber ?? null
          form.value.consolidationReference = quote.consolidationReference || ''
        } catch { /* Existing opening remains editable. */ }
      }
      if (!form.value.transportType) {
        form.value.transportType = modality.value === 'AIR' ? 'AIR'
          : ['FTL','LTL'].includes(modality.value) ? 'ROAD'
            : modality.value === 'MULTIMODAL' ? 'MULTIMODAL' : 'MARITIME'
      }
      if (!form.value.shipmentType && modality.value !== 'MULTIMODAL') form.value.shipmentType = modality.value
      form.value.originCountryCode = detail.originCountryCode || ''
      form.value.destinationCountryCode = detail.destinationCountryCode || ''
      reconcileLocations()
      contactsTouched.value = true
      await resolveCrmOpeningData(detail.accountId, { executiveUserId: detail.executiveUserId })
      await nextTick()
      restoringOpening = false
      savedEditFingerprint.value = existingEditFingerprint.value
      hydratedEditActor = auth.userId
      editReady.value = true
      await loadRegisteredOpeningServices()
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'No fue posible abrir la captura.'
    } finally { restoringOpening = false }
  }
})
</script>

<template>
  <div id="operations-opening-wizard" :inert="finalizingOpening || addingOpeningService" :aria-busy="finalizingOpening || addingOpeningService" class="mx-auto w-full max-w-[1680px] space-y-4 px-3 pb-32 pt-4 sm:px-6 sm:pt-6 lg:px-8 scroll-mt-36">
    <RouterLink to="/operations/cases" class="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[var(--dh-primary)]">
      <ArrowLeft class="h-4 w-4" /> Trámites
    </RouterLink>
    <DhPageHeader
      :title="editingId ? 'Modificar apertura' : 'Nueva apertura manual'"
      subtitle="Registra los datos básicos y confirma la apertura."
      :icon="FolderPlus"
      :hide-excel-export="true"
    >
      <template #actions>
        <div class="flex flex-wrap items-center gap-3">
          <span v-if="!editingId || editReady" role="status" aria-live="polite" class="text-xs font-semibold"
            :class="autosaveState === 'error' ? 'text-amber-500' : 'text-[var(--dh-text-muted)]'">
            {{ manualSaveMessage || (editingId ? (saving ? 'Guardando cambios…' : existingEditDirty ? 'Cambios sin guardar' : 'Guardado') : (autosaveState === 'error' ? 'Cambios sin guardar · reintentar' : autosaveState === 'pending' ? (editingId && !valid ? 'Cambios pendientes de validación' : 'Guardando cambios…') : lastAutoSaveAt ? 'Guardado automáticamente · ' + lastAutoSaveAt : 'Autoguardado activado')) }}
          </span>
          <RouterLink v-if="editingId && editReady" :to="{ name: 'operations-case-detail', params: { id: editingId } }"><DhButton variant="secondary" label="Ver trámite" /></RouterLink>


        </div>
      </template>
    </DhPageHeader>
    <DhModal :open="discardEditOpen" title="Descartar cambios pendientes" @close="discardEditOpen = false">
      <p class="text-sm">Se descartarán únicamente los cambios que todavía no se han guardado. Los cambios confirmados por el servidor se conservan.</p>
      <div class="mt-4 flex justify-end gap-2">
        <DhButton variant="secondary" label="Continuar editando" @click="discardEditOpen = false" />
        <DhButton label="Descartar y volver al trámite" :disabled="saving" @click="discardExistingEdit" />
      </div>
    </DhModal>

    <div class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 shadow-[var(--dh-shadow-sm)] sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex min-w-0 items-center gap-4">
          <div class="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--dh-primary-rgb)/0.12)] text-[var(--dh-primary)]">
            <FolderPlus class="h-7 w-7" />
          </div>
          <div class="min-w-0">
            <p class="text-[10px] font-black uppercase tracking-[.18em] text-[var(--dh-primary)]">OPERATIONS · APERTURAS</p>
            <h2 class="text-xl font-black tracking-tight text-[var(--dh-text)] sm:text-2xl">{{ editingId ? 'Actualizar expediente' : 'Crear expediente operativo' }}</h2>
            <p class="mt-1 text-xs font-medium text-[var(--dh-text-muted)]">Completa una etapa a la vez. Los cambios se guardan automáticamente; el IDTRA se crea al confirmar.</p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <DhBadge variant="neutral">IDTRA automático</DhBadge>
          <DhBadge variant="primary">{{ editingId ? 'Modificación' : 'Apertura manual' }}</DhBadge>
          <DhBadge variant="neutral">Paso {{ activeStep }} de {{ wizardSteps.length }}</DhBadge>
        </div>
      </div>
      <div class="mt-5 h-1.5 overflow-hidden rounded-full bg-[var(--dh-input)]">
        <div class="h-full rounded-full bg-[var(--dh-primary)] transition-all duration-300" :style="{ width: (activeStep / wizardSteps.length * 100) + '%' }" />
      </div>
    </div>

    <div v-if="error" role="alert" class="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm font-semibold text-red-500">{{ error }}</div>
    <div v-if="manualSaveMessage" role="status" aria-live="polite" class="text-sm font-semibold text-[var(--dh-text)]">{{ manualSaveMessage }}</div>
    <div v-if="assignmentPendingId" role="status" class="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm font-semibold text-amber-500">
      El IDTRA ya existe. Confirma para continuar sin generar otro expediente. Operations recuperará las asignaciones pendientes.
    </div>
    <div v-if="catalogIssue" role="status" class="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs font-semibold text-amber-500">{{ catalogIssue }}</div>
    <DhCard v-if="!companyId && canInitialize && !editingId" title="Inicialización de Operaciones" subtitle="Acción administrativa, necesaria solo cuando la empresa operativa no se ha identificado.">
      <DhButton variant="secondary" label="Inicializar equipos" :loading="initializing" @click="initializeWorkspace" />
    </DhCard>

    <OperationsCargoDetail v-if="editingId && editReady && !cargoAccessRevoked" :key="editingId" :case-id="editingId" :shipment="effectiveShipment" :version="existingVersion" :refresh-key="cargoRefreshKey"
      managed stage="APERTURAS" :mode="canEdit ? 'edit' : 'read'" aperture :blocked="!canEdit || saving || finalizingOpening || addingOpeningService" :applied="existingCargoPreview" :applied-edit="existingCargoEdit"
      @busy="setCargoBusy" @apply="applyExistingCargo" />
    <OperationsCargoDetail v-else-if="!editingId && !assignmentPendingId && initialCargoPreview" case-id="opening-draft" :version="initialCargoVersion" :shipment="effectiveShipment"
      :draft="initialCargoPreview" managed mode="edit" aperture :blocked="saving || !auth.hasScope('operations.case.create')"
      @busy="setCargoBusy" @apply="saveInitialCargo($event.lines)" />
    <DhCard v-else-if="!editingId && incompatibleInitialCargo" title="Datos de la carga">
      <p role="alert">Los equipos o la modalidad cambiaron después de registrar mercancías. Restablezca los equipos anteriores o descarte explícitamente el detalle antes de continuar.</p>
      <DhButton label="Descartar detalle de mercancías" variant="secondary" @click="resetInitialCargoOpen=true" />
    </DhCard>
    <DhModal :open="resetInitialCargoOpen" title="Descartar detalle de mercancías" @close="resetInitialCargoOpen=false">
      <p>Se eliminarán únicamente las líneas del borrador actual. Esta acción no modifica ningún IDTRA.</p>
      <div class="mt-4 flex justify-end gap-2">
        <DhButton label="Cancelar" variant="secondary" @click="resetInitialCargoOpen=false" />
        <DhButton label="Descartar" variant="danger" @click="resetInitialCargo" />
      </div>
    </DhModal>

    <PricingWizardStepper
      :steps="wizardSteps"
      :active-step="activeStep"
      aria-label="Etapas de creación de apertura"
      @update:active-step="goToStep"
    />

    <div class="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]" data-testid="aperture-bento-workspace">
    <div class="min-w-0 space-y-4">
    <section class="scroll-mt-36 overflow-visible rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] shadow-[var(--dh-shadow-sm)]">
      <header class="flex flex-wrap items-center gap-3 rounded-t-[26px] border-b border-[var(--dh-border)] p-5 sm:p-6">
        <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--dh-primary-rgb)/0.10)] text-[var(--dh-primary)]">
          <Route v-if="activeStep === 1" class="h-5 w-5" />
          <Package v-else-if="activeStep === 2" class="h-5 w-5" />
          <ClipboardCheck v-else class="h-5 w-5" />
        </span>
        <div class="min-w-0">
          <p class="text-[10px] font-black uppercase tracking-[.16em] text-[var(--dh-primary)]">PASO {{ activeStep }} DE {{ wizardSteps.length }}</p>
          <h3 class="mt-0.5 text-lg font-black tracking-tight">{{ activeStepMeta.label }}</h3>
          <p class="text-xs font-medium text-[var(--dh-text-muted)]">{{ activeStepMeta.hint }}</p>
        </div>
        <DhBadge v-if="activeStep === 3 && editingId" :variant="blockers.length ? 'warning' : 'success'" class="ml-auto">{{ blockers.length ? blockers.length + ' pendientes' : 'Sin pendientes locales' }}</DhBadge>
      </header>

      <div class="min-w-0 p-3 sm:p-4">
        <DhCard v-if="!editingId && activeStep === 1" class="mb-4" title="Cotización (QUO)" padding="sm"
          subtitle="Opcional. Vincula una QUO aceptada para cargar sus datos comerciales y logísticos disponibles.">
          <template #actions><DhBadge :variant="quoteRateId ? 'primary' : 'neutral'">{{ quoteRateId ? 'Seleccionada' : 'Sin QUO' }}</DhBadge></template>
          <p v-if="!canSelectQuote" class="text-sm text-[var(--dh-text-muted)]">Se requieren los permisos operativos de consulta y vinculación de QUO.</p>
          <div v-else class="space-y-3">
            <div v-if="quoteRateId" class="flex flex-wrap items-center justify-between gap-3">
              <p class="text-sm font-semibold">{{ quoteLabel || 'Cotización seleccionada' }}</p>
              <div class="flex flex-wrap gap-2">
                <DhButton variant="secondary" size="sm" :icon="RefreshCw" label="Cargar datos de QUO" :loading="quoteBusy" :disabled="Boolean(assignmentPendingId)" @click="selectQuote(quoteRateId)" />
                <DhButton variant="secondary" size="sm" label="Quitar QUO" :disabled="Boolean(assignmentPendingId) || quoteBusy" @click="clearQuote" />
              </div>
            </div>
            <template v-else>
              <form class="flex flex-wrap items-end gap-3" @submit.prevent="searchQuotes">
                <div class="min-w-0 flex-1"><DhInput v-model="quoteSearch" label="Número de QUO" placeholder="Ej. QUO-00000-000672" /></div>
                <DhButton type="submit" :icon="Search" label="Buscar QUO" :loading="quoteBusy" :disabled="!quoteSearch.trim() || Boolean(assignmentPendingId)" />
              </form>
              <DhSelect v-if="quoteCandidates.length" searchable label="Cotización aceptada"
                :model-value="quoteRateId" :disabled="quoteBusy" :options="quoteCandidates.map(rate => ({ value: rate.id, label: quoteOptionLabel(rate) }))"
                placeholder="Vincular QUO" @update:model-value="selectQuote(String($event || ''))" />
              <DhButton v-if="quoteCandidates.length === 1 && quoteCandidates[0]" label="Vincular QUO" :loading="quoteBusy" :disabled="Boolean(assignmentPendingId)" @click="selectQuote(quoteCandidates[0].id)" />
            </template>
            <p v-if="quoteBusy" role="status" class="text-sm text-[var(--dh-text-muted)]">Consultando cotización y cargando datos…</p>
            <p v-else-if="quoteRateId && quoteHydrated" role="status" class="text-sm text-[var(--dh-text-muted)]">Datos de QUO cargados. Puedes completar los campos operativos restantes.</p>
            <p v-if="quoteIssue" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ quoteIssue }}</p>
          </div>
        </DhCard>

        <DhCard v-show="activeStep === 1" title="Modalidad y embarque" :icon="Truck" padding="sm">
          <div class="grid gap-4 md:grid-cols-2">
            <DhSelect label="Modalidad de transporte" :model-value="form.transportType"
              :options="availableTransportOptions" placeholder="Seleccionar modalidad"
              @update:model-value="selectTransport(String($event))" />
            <DhSelect label="Tipo de embarque" :model-value="effectiveShipment"
              :options="shipmentOptions" :disabled="!shipmentOptions.length" placeholder="Seleccionar embarque"
              @update:model-value="selectShipment(String($event))" />
          </div>
          <p v-if="form.transportType === 'MULTIMODAL' && editingId" class="mt-3 text-xs text-[var(--dh-text-muted)]">
            Selecciona el embarque y terminales compatibles con la ruta multimodal.
          </p>
        </DhCard>
        <div v-show="activeStep === 1" class="mt-4 space-y-4">
          <div class="rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-input)]/60 p-4 sm:p-5">
            <div class="mb-4">
              <h4 class="text-base font-black">Cuenta y responsable comercial</h4>
              <p class="mt-1 text-xs text-[var(--dh-text-muted)]">El cliente y el ejecutivo se obtienen de CRM; nunca debes introducir un UUID o IDTRA.</p>
            </div>
            <div class="grid gap-4 md:grid-cols-2">
              <div class="space-y-3 md:col-span-2">
                <PricingCrmClientSelect v-model="accountId" mode="operations" :initial-name="selectedClientName" :disabled="Boolean(editingId)" :inline-results="true" @selected="onCrmClientSelected" />
                <div role="status" aria-live="polite"
                  class="flex flex-wrap items-center gap-3 rounded-2xl border p-4"
                  :class="executiveAssigned ? 'border-[var(--dh-primary)]/35 bg-[rgb(var(--dh-primary-rgb)/0.09)]' : 'border-amber-500/35 bg-amber-500/5'">
                  <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--dh-card)]">
                    <UserRound class="h-5 w-5 text-[var(--dh-primary)]" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-[11px] font-black uppercase tracking-wider text-[var(--dh-text-muted)]">Ejecutivo comercial responsable (CRM)</span>
                    <span class="mt-1 block text-base font-extrabold">{{ accountId ? executiveLabel : 'Selecciona una cuenta de CRM' }}</span>
                    <span v-if="accountId && !executiveLoading && !executiveAssigned" class="mt-1 block text-xs text-amber-500">
                      Pendiente bloqueante para validar; la asignación debe resolverse en CRM.
                    </span>
                  </span>
                  <CircleCheck v-if="executiveAssigned" class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
                  <CircleAlert v-else-if="accountId && !executiveLoading" class="h-5 w-5 shrink-0 text-amber-500" />
                </div>
              </div>
              <DhSelect v-model="form.provenance" label="Asignación recibida desde" :options="originOptions" />
              <DhInput v-model="form.clientPoReference" label="Orden de compra / referencia (opcional)" maxlength="250" />
              <!-- Flat form layout: no nested glass cards, duplicate summaries or oversized choices. -->
              <section class="min-w-0 border-t border-[var(--dh-border)] pt-4 md:col-span-2"
                data-testid="opening-division-workspace" :aria-busy="operationalContactsLoading">
                <p v-if="!accountId" class="text-sm text-[var(--dh-text-muted)]">Selecciona una cuenta para consultar sus divisiones y contactos operativos.</p>
                <div v-else-if="operationalContactsLoading" class="grid gap-4 md:grid-cols-3" role="status" aria-label="Consultando divisiones y contactos">
                  <DhSkeleton height="2.75rem" rounded="md" />
                  <DhSkeleton class="md:col-span-2" height="2.75rem" rounded="md" />
                </div>
                <div v-else-if="operationalContactsIssue" role="alert" class="flex flex-wrap items-center justify-between gap-2">
                  <p class="min-w-0 flex-1 text-sm text-[var(--dh-text)]">{{ operationalContactsIssue }} Se conserva la selección guardada.</p>
                  <DhButton size="sm" variant="secondary" :icon="RefreshCw" label="Reintentar" @click="retryDivisionDirectory" />
                </div>
                <div v-else class="grid min-w-0 gap-5 md:grid-cols-3">
                  <div class="min-w-0 space-y-2">
                    <DhSelect v-if="crmDivisions.length || form.crmDivisionId"
                      :model-value="divisionSelectValue" label="División de la cuenta (opcional)"
                      :options="divisionChoices" :searchable="crmDivisions.length > 8"
                      placeholder="" @update:model-value="selectOpeningDivision" />
                    <div v-else>
                      <p class="mb-1.5 text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">División de la cuenta</p>
                      <div class="flex min-h-11 items-center gap-2 rounded-[18px] border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 text-sm font-semibold text-[var(--dh-text)]">
                        <Layers3 class="h-4 w-4 shrink-0 text-[var(--dh-text-muted)]" /> Cuenta general
                      </div>
                      <p class="mt-2 text-xs text-[var(--dh-text-muted)]">No hay divisiones registradas.</p>
                    </div>
                    <p v-if="form.crmDivisionId && !selectedDivision" role="alert" class="text-xs font-semibold text-[var(--dh-text)]">La división guardada ya no está disponible. Selecciona otra opción.</p>
                    <p v-else-if="divisionContactSummary" class="text-xs text-[var(--dh-text-muted)]">{{ divisionContactSummary }}</p>
                    <p v-else-if="crmDivisions.length" class="text-xs text-[var(--dh-text-muted)]">Sin división específica.</p>
                  </div>

                  <div class="min-w-0 md:col-span-2">
                    <div class="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <h5 class="text-sm font-bold text-[var(--dh-text)]">Contactos operativos</h5>
                      <span class="text-xs font-semibold text-[var(--dh-text)]" aria-live="polite">{{ selectedRecipientCount }} de {{ eligibleOperationalContacts.length }} seleccionados</span>
                    </div>
                    <p v-if="missingRecipientCount" role="status" class="mb-2 text-xs font-semibold text-[var(--dh-text)]">{{ missingRecipientCount }} contactos guardados ya no están disponibles. Restaura la selección sugerida para actualizarla.</p>
                    <p v-if="!eligibleOperationalContacts.length" class="rounded-xl border border-[var(--dh-border)] px-3 py-2.5 text-sm text-[var(--dh-text-muted)]">No hay contactos operativos con correo válido para esta selección.</p>
                    <div v-else class="overflow-hidden rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)]">
                      <section v-for="group in contactGroups" :key="group.key" :aria-label="group.label" class="border-b border-[var(--dh-border)] last:border-b-0">
                        <div v-if="contactGroups.length > 1 || group.contacts.length > 1"
                          class="flex flex-wrap items-center justify-between gap-1 border-b border-[var(--dh-border)] px-3 py-1.5">
                          <h6 class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ group.label }} ({{ group.contacts.length }})</h6>
                          <DhButton v-if="group.contacts.length > 1" size="sm" variant="ghost"
                            :label="group.contacts.every(c => form.contactIds.includes(c.id)) ? 'Desmarcar grupo' : 'Seleccionar grupo'"
                            @click="setRecipientGroup(group.contacts.map(c => c.id), !group.contacts.every(c => form.contactIds.includes(c.id)))" />
                        </div>
                        <div v-for="contact in group.contacts" :key="contact.id"
                          class="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[var(--dh-border)] px-3 py-2.5 last:border-b-0">
                          <DhCheckbox :model-value="form.contactIds.includes(contact.id)" :label="contact.name"
                            :description="contact.email" class="min-w-0 flex-1 break-words"
                            @update:model-value="toggleOperationalContact(contact.id, $event)" />
                          <span class="text-xs text-[var(--dh-text-muted)]">
                            {{ !contact.divisionIds.length ? 'General' : form.crmDivisionId ? 'División' : crmDivisions.filter(d => contact.divisionIds.includes(d.id)).map(d => d.name).join(' · ') || 'División' }}
                          </span>
                        </div>
                      </section>
                    </div>
                    <div class="mt-1 flex flex-wrap items-center justify-between gap-x-2">
                      <p class="text-xs text-[var(--dh-text-muted)]">Destinatarios de notificaciones. El borrador no envía correos.</p>
                      <DhButton v-if="eligibleOperationalContacts.length || missingRecipientCount" size="sm" variant="ghost" label="Restaurar sugeridos" @click="restoreSuggestedRecipients" />
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>



        <div v-show="activeStep === 1" class="mt-4 space-y-4">
          <div class="grid gap-4 md:grid-cols-2">
            <DhSelect v-model="form.incoterm" label="Incoterm" :options="incotermChoices" />
            <div v-if="!editingId" class="space-y-2">
              <p class="text-xs font-bold">Sentido de operación</p>
              <DhBadge :variant="operation ? 'primary' : 'neutral'">{{ operationLabel || 'Pendiente de cliente y ruta' }}</DhBadge>
              <DhButton variant="ghost" size="sm" @click="showOperationOverride = !showOperationOverride">{{ showOperationOverride ? 'Ocultar opciones' : 'Cambiar operación' }}</DhButton>
              <DhSelect v-if="accountId && !resolveCrmCountryCode(form.clientCountryId, currentCatalog('countries'))" v-model="form.clientCountryOverrideId" label="País del cliente para este trámite" :options="currentCatalog('countries').filter(country => resolveCrmCountryCode(country.id, currentCatalog('countries'))).map(country => ({ value: country.id, label: optionText(country) }))" />
              <DhSelect v-if="showOperationOverride || (!operation && accountId && selectedPol && selectedPoe)" v-model="form.operationOverride" label="Importación / exportación" :options="[{ value: 'Import', label: 'Importación' }, { value: 'Export', label: 'Exportación' }, { value: 'TransitDomestic', label: 'Tránsito / doméstico' }]" />
              <DhButton v-if="form.operationOverride" variant="ghost" size="sm" @click="form.operationOverride = ''">Usar cálculo automático</DhButton>
            </div>
            <DhSelect v-model="form.cargoNature" label="Naturaleza de la carga"
              :options="cargoNatureChoiceOptions" placeholder="Seleccione la naturaleza de la carga" />
          </div>
          <div class="rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-input)]/40 p-4 sm:p-5">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div><h4 class="text-base font-black">Ruta de transporte</h4><p class="mt-1 text-xs font-medium text-[var(--dh-text-muted)]">{{ canInheritPod ? 'Si no eliges un destino final, se usa la ubicación de entrada.' : 'Buscadores de POL, POE y POD compartidos con el wizard de Pricing.' }}</p></div>
              <DhBadge variant="neutral">{{ catalogLoading ? 'Cargando catálogos' : 'Catálogos de Config' }}</DhBadge>
            </div>
            <div class="grid gap-4" :class="showPod ? 'md:grid-cols-3' : 'md:grid-cols-2'">
              <div @keydown.enter="searchGlobalLocation($event, 'pol')">
                <PricingLocationSearchSelect v-model="selectedPol" :label="routeTerminal === 'APT' ? 'Aeropuerto de origen / POL' : 'Origen / POL'" placeholder="Buscar ubicación…" :options="polOptions" @open="reloadRouteCatalogs" search-placeholder="Nombre o código, país · Enter para buscar" :terminal-type="routeTerminal" @update:model-value="!$event && (form.pol = '')" />
                                <DhInput v-if="form.pol && !selectedPol" v-model="form.pol" label="Origen registrado / texto libre" />
              </div>
              <div @keydown.enter="searchGlobalLocation($event, 'poe')">
                <PricingLocationSearchSelect v-model="selectedPoe" :label="canInheritPod ? 'Entrada / POE' : 'Destino (POE)'" placeholder="Buscar ubicación de entrada…" :options="poeOptions" @open="reloadRouteCatalogs" search-placeholder="Nombre o código, país · Enter para buscar" :terminal-type="routeTerminal" @update:model-value="!$event && (form.poe = '')" />
                                <DhInput v-if="form.poe && !selectedPoe" v-model="form.poe" label="POE registrado / texto libre"  />
              </div>
              <div v-if="showPod" @keydown.enter="searchGlobalLocation($event, 'pod')">
                <PricingLocationSearchSelect v-model="selectedPod" :label="canInheritPod ? 'Destino final / POD (opcional)' : 'Destino final / POD'" placeholder="Buscar destino…" :options="podOptions" @open="reloadRouteCatalogs" search-placeholder="Nombre o código, país · Enter para buscar" terminal-type="SD" @update:model-value="!$event && (form.pod = '')" />
                                <DhInput v-if="form.pod && !selectedPod" v-model="form.pod" label="POD registrado / texto libre" />
              </div>
            </div>
            <DhButton v-if="canInheritPod && !showPod" class="mt-3" size="sm" variant="secondary"
              label="Agregar destino final" @click="showOptionalPod = true" />
          </div>
          <DhCard v-if="showWarehouse" title="WHS · Almacén de origen" :icon="Package" padding="sm" class="space-y-3">
            <p class="text-xs text-[var(--dh-text-muted)]">Si el alcance incluye un WHS, selecciona primero el agente de origen y luego el almacén.</p>
            <DhSelect v-if="!editingId" searchable :disabled="!selectedPol || catalogLoading" :model-value="form.agentId"
              :options="providerOptions('agents', form.agentReference, form.agentId)" label="Agente / oficina de origen"
              placeholder="Seleccionar agente" @update:model-value="setProvider('agent', String($event || ''))" />
            <p v-if="!editingId && !form.agentId" class="text-xs text-[var(--dh-text-muted)]">Selecciona un agente con cobertura en el país de origen para habilitar el WHS.</p>
            <p v-else-if="!editingId && !warehouseOptions.length && !catalogLoading" class="text-xs text-[var(--dh-text-muted)]">No hay WHS compatibles disponibles. Revisa los almacenes en Configuración → Catálogos → WHS globales.</p>
            <PricingLocationSearchSelect v-if="!editingId || warehouseOptions.length" v-model="selectedWarehouse"
              label="WHS global" placeholder="Buscar almacén…" search-placeholder="Buscar bodega o ciudad…"
              :disabled="!editingId && !form.agentId"
              :options="warehouseOptions" terminal-type="WHS" @open="loadPricingCatalogs"
              @update:model-value="!$event && (form.whsName = '', form.warehouseId = '', form.warehouseAddress = '')" />
            <div v-if="warehouse && (editingId || warehouseOptions.some(option => option.value === selectedWarehouse))" class="space-y-1 text-xs">
              <p class="font-black">{{ optionText(warehouse) }}</p>
              <p><strong>Agente:</strong> {{ warehouseOwnerLabel }}</p>
              <p v-if="!editingId && warehouseAgentOwnership(warehouse?.metadataJson) === 'unlinked'" class="text-[var(--dh-text-muted)]">Se utilizará con {{ form.agentReference }} únicamente en este trámite. No se modifica el propietario del catálogo.</p>
              <p><strong>Dirección:</strong> {{ warehouseAddress || 'Sin dirección' }}</p>
              <p v-if="warehouseMeta.schedule"><strong>Horario:</strong> {{ warehouseMeta.schedule }}</p>
              <p v-if="warehouseMeta.contacts"><strong>Contactos:</strong> {{ warehouseMeta.contacts }}</p>
              <p v-if="warehouseMeta.email"><strong>Email:</strong> {{ warehouseMeta.email }}</p>
              <p v-if="warehouseMeta.phone"><strong>Teléfono:</strong> {{ warehouseMeta.phone }}</p>
            </div>
            <DhInput v-else-if="editingId && !warehouseOptions.length && !catalogLoading" v-model="form.warehouseAddress" label="Dirección del WHS" />
            <p v-else-if="catalogLoading" class="text-xs text-[var(--dh-text-muted)]">Consultando almacenes…</p>
          </DhCard>
          <DhCard title="Equipo previsto" :icon="UsersRound" padding="sm">
            <p class="text-sm font-semibold">{{ expectedTeam }}</p>
            <ul v-if="openingRouting?.stages?.length" class="mt-2 space-y-1 text-xs">
              <li v-for="(stage, index) in openingRouting.stages" :key="index">
                <details>
                  <summary>{{ routingStageLabel[stage.kind] || stage.kind }} · {{ stage.country }} · {{ stage.teamName || 'Pendiente de definición' }}</summary>
                  <ul class="ml-4 list-disc">
                    <li v-for="check in stage.checklist" :key="check.code">{{ check.title }}</li>
                  </ul>
                </details>
              </li>
            </ul>
            <p v-if="openingRouting?.notApplicable?.length" class="mt-2 text-xs">
              No aplican {{ openingRouting.notApplicable.map(kind => routingStageLabel[kind] || kind).join(', ') }}.
            </p>
            <ul v-if="openingRouting?.reviewReasons?.length" class="mt-2 list-inside list-disc text-xs" aria-label="Motivos de revisión">
              <li v-for="reason in openingRouting.reviewReasons" :key="reason">
                {{ routingReviewMessage(reason) }}
              </li>
            </ul>
          </DhCard>
          <DhCard title="Servicios solicitados y proveedores" padding="sm">
            <p class="mb-3 text-xs text-[var(--dh-text-muted)]">Selecciona los servicios acordados. Los proveedores pueden confirmarse en Origen; no se crean costos ni tarifas.</p>
            <div class="grid gap-4 md:grid-cols-2">
              <div class="md:col-span-2" v-if="!editingId">
                <DhMultiSelect v-model="form.services" :options="serviceOptions" label="Servicios solicitados" placeholder="Seleccionar servicios" show-selected-labels search-placeholder="Buscar servicio..." />
                <p v-if="requiresExwPickup" class="mt-2 text-xs text-[var(--dh-text-muted)]">EXW incluye automáticamente el servicio de recolección.</p>
                <p v-if="!serviceOptions.length" class="mt-2 text-xs text-[var(--dh-text-muted)]">Catálogo de servicios no disponible. <DhButton size="sm" variant="secondary" label="Reintentar" @click="loadPricingCatalogs" /></p>
              </div>
              <div v-else class="md:col-span-2 space-y-3">
                <p class="text-xs font-bold text-[var(--dh-text-muted)]">Servicios registrados</p>
                <div class="flex flex-wrap gap-2"><DhBadge v-for="service in selectedServiceLabels" :key="service" variant="neutral">{{ service }}</DhBadge><span v-if="!selectedServiceLabels.length" class="text-xs text-[var(--dh-text-muted)]">Sin servicios registrados</span></div>
                <div class="grid gap-3 border-t border-[var(--dh-border)] pt-3">
                  <DhSelect searchable v-model="newOpeningServiceId" :options="availableOpeningServices" label="Agregar servicio" placeholder="Seleccionar servicio nuevo" :disabled="!registeredServicesReady || addingOpeningService" />
                  <template v-if="newOpeningServiceId">
                    <DhTextarea v-model="newOpeningServiceReason" label="Motivo de la adición" :rows="2" />
                    <p class="text-xs text-[var(--dh-text-muted)]">Se conserva la QUO aceptada y se solicita revisión comercial por el servicio adicional.</p>
                    <div><DhButton :icon="Plus" label="Agregar servicio" :loading="addingOpeningService" :disabled="!editReady || saving || newOpeningServiceReason.trim().length < 10" @click="addOpeningService" /></div>
                  </template>
                  <p v-if="openingServiceMessage" role="status" class="text-sm">{{ openingServiceMessage }}</p>
                  <div v-if="registeredServicesError" role="alert" class="text-sm text-red-500">{{ registeredServicesError }} <DhButton size="sm" variant="secondary" label="Reintentar consulta" @click="loadRegisteredOpeningServices" /></div>
                </div>
              </div>
              <DhSelect v-if="showCarrier" searchable :model-value="form.carrierId" :options="providerOptions('carriers', form.carrierReference, form.carrierId)" label="Naviera" placeholder="Por confirmar" @update:model-value="setProvider('carrier', String($event || ''))" />
              <DhSelect v-if="editingId || !showWarehouse" searchable :disabled="!selectedPol" :model-value="form.agentId" :options="providerOptions('agents', form.agentReference, form.agentId)" label="Agente / oficina de origen" placeholder="Por confirmar" @update:model-value="setProvider('agent', String($event || ''))" />
              <p v-if="(editingId || !showWarehouse) && selectedPol && !eligibleAgents.length && !catalogLoading" class="text-xs text-[var(--dh-text-muted)] md:col-span-2">No hay agentes activos con cobertura para el país de origen. Puede confirmarse en Coordinación Origen.</p>
              <div v-if="!editingId && showWarehouse" class="text-sm"><span class="text-xs font-semibold text-[var(--dh-text-muted)]">Agente de origen (paso 1)</span><p class="font-semibold">{{ form.agentReference || 'Por seleccionar' }}</p></div>
              <DhSelect v-if="editingId && isMaritime && deliveryRequired" searchable v-model="form.haulageMode" :options="[{ value: 'Merchant', label: 'Merchant Haulage' }, { value: 'Carrier', label: 'Carrier Haulage' }]" label="Transporte en destino" placeholder="Por confirmar" />
              <OperationsAirlineSelect v-if="form.transportType === 'AIR'" :model-value="form.airlineId || ''"
                :saved-name="form.airline" :disabled="saving" @update:model-value="form.airlineId = $event || null" />
              <DhInput v-if="form.transportType === 'ROAD'" v-model="form.roadCarrierReference" label="Referencia de transportista (si se conoce)" />
              <div class="md:col-span-2"><DhTextarea v-model="form.observations" label="Observaciones / instrucciones para Origen" :rows="3" /></div>
            </div>
          </DhCard>
          <PricingInlandServiceLocation v-if="pickupRequired"
            v-model="pickupPoint" v-model:locations="form.pickupLocations" kind="pickup" operational :single-point="requiresExwPickup"
            :operation-type="operation || undefined" :incoterm-code="selectedIncoterm" />
          <PricingInlandServiceLocation v-if="deliveryRequired"
            v-model="deliveryPoint" v-model:locations="form.deliveryLocations" kind="delivery" operational
            :operation-type="operation || undefined" :incoterm-code="selectedIncoterm" />
        </div>

        <div v-show="activeStep === 2" class="grid min-w-0 gap-4 2xl:grid-cols-2" data-testid="aperture-cargo-bento">
          <div class="space-y-3 rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-input)]/40 p-4 2xl:col-span-2">
            <h4 class="text-base font-black">Descripción de carga y CABYS</h4>
            <div class="flex flex-wrap items-end gap-3">
              <div class="min-w-[180px] flex-1">
                <DhInput v-model="form.cabysSearch" label="Buscar CABYS de Hacienda" placeholder="Ej. repuestos, textiles, maquinaria…" @keyup.enter="searchCabys" />
              </div>
              <DhButton :icon="Search" label="Buscar" :loading="searchingCabys" @click="searchCabys" />
            </div>
            <div v-if="cabysResults.length" class="max-h-52 overflow-auto rounded-xl border border-[var(--dh-border)]">
              <button v-for="item in cabysResults" :key="item.code" type="button"
                class="flex w-full gap-3 border-b border-[var(--dh-border)] p-3 text-left text-sm hover:bg-[var(--dh-card-hover)]" @click="chooseCabys(item)">
                <span class="font-mono font-black">{{ item.code }}</span>
                <span>{{ item.description }}</span>
              </button>
            </div>
            <p v-if="form.cabysCode" class="text-xs font-black">CABYS seleccionado: {{ form.cabysCode }}</p>
          </div>
          <div class="2xl:col-span-2"><DhTextarea v-model="form.cargoDescription" label="Descripción de la mercancía" :rows="3" /></div>
          <p class="text-xs text-[var(--dh-text-muted)] 2xl:col-span-2">Bultos, peso estimado y volumen son opcionales en Aperturas. Coordinación Origen completa y confirma las medidas.</p>
          <div v-if="['LCL','LTL'].includes(effectiveShipment)" class="space-y-2 2xl:col-span-2">
            <DhSelect searchable :model-value="currentItineraryId" :options="consolidationOptions" label="Consolidado / itinerario" placeholder="Buscar por nombre, número o ruta" :disabled="consolidationLoading" @update:model-value="selectConsolidation" />
            <p v-if="consolidationLoading" class="text-xs text-[var(--dh-text-muted)]">Consultando consolidados…</p>
            <p v-else-if="consolidationError" class="text-xs text-[var(--dh-text-muted)]">{{ consolidationError }} <DhButton size="sm" variant="secondary" label="Reintentar" @click="loadConsolidations" /></p>
            <p v-if="!selectedConsolidation && form.consolidationReference" class="text-xs text-[var(--dh-text-muted)]">Referencia guardada: {{ form.consolidationReference }}</p>
          </div>
          <div class="grid gap-3 sm:grid-cols-2 2xl:col-span-2 2xl:grid-cols-3">
            <DhInput v-model="form.packageCount" label="Cantidad de bultos" type="number" :min="0" />
            <DhSelect v-model="form.packageType" label="Tipo de bulto" :options="packageTypeChoiceOptions" placeholder="Seleccione tipo de bulto" />
            <DhInput v-model="form.estimatedWeightValue" label="Peso estimado" type="number" :min="0" />
            <DhSelect v-model="weightUnitSelection" label="Unidad de peso" :options="[{ label: 'KG', value: 'KG' }, { label: 'LB', value: 'LB' }]" />
            <DhInput v-model="form.volumeValue" label="Volumen" type="number" :min="0" />
            <DhSelect v-model="volumeUnitSelection" label="Unidad de volumen" :options="[{ label: 'CBM', value: 'CBM' }, { label: 'CFT', value: 'CFT' }]" />
            <template v-if="editingId && effectiveShipment === 'AIR'">
              <DhInput v-model="form.lengthValue" label="Largo" type="number" :min="0" />
              <DhSelect v-model="form.lengthUnit" label="Unidad de largo" :options="dimensionOptions" />
              <DhInput v-model="form.widthValue" label="Ancho" type="number" :min="0" />
              <DhSelect v-model="form.widthUnit" label="Unidad de ancho" :options="dimensionOptions" />
              <DhInput v-model="form.heightValue" label="Alto" type="number" :min="0" />
              <DhSelect v-model="form.heightUnit" label="Unidad de alto" :options="dimensionOptions" />
            </template>
          </div>
          <DhCard title="Equivalencias de la mercancía">
            <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <p class="text-sm">Peso estimado: <strong>{{ measurementLabel(estimatedKg) }} kg / {{ measurementLabel(estimatedKg === null ? null : estimatedKg / 0.45359237) }} lb</strong></p>
              <p class="text-sm">Volumen: <strong>{{ measurementLabel(normalizedVolume) }} CBM / {{ measurementLabel(normalizedVolume === null ? null : normalizedVolume / 0.028316846592) }} CFT</strong></p>
              <p v-if="editingId && effectiveShipment === 'AIR'" class="text-sm">Dimensiones: <strong>{{ [form.lengthCm, form.widthCm, form.heightCm].map(x => measurementLabel(positive(x) ? Number(x) : null)).join(' × ') }} cm</strong></p>
            </div>
          </DhCard>
          <div v-if="!fclConditions || (editingId && isMaritime)" class="rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-input)]/40 p-4 sm:p-5">
            <div v-if="!fclConditions" class="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div><h4 class="text-sm font-black">Condiciones especiales</h4><p class="text-xs text-[var(--dh-text-muted)]">Selecciona una respuesta directamente.</p></div>
            </div>
            <div v-if="!fclConditions" class="space-y-3">
              <div v-for="field in conditionFields" :key="field.key" class="space-y-1">
                <p class="text-xs font-semibold">{{ field.label }}</p>
                <div class="flex flex-wrap gap-1" role="group" :aria-label="field.label">
                  <DhButton v-for="option in conditionChoices" :key="option.label" size="sm" :label="option.label"
                    :variant="form[field.key] === option.value ? 'primary' : 'secondary'" :aria-pressed="form[field.key] === option.value"
                    @click="form[field.key] = option.value" />
                </div>
              </div>
              <div v-if="stackableApplicable" class="space-y-1">
                <p class="text-xs font-semibold">Estibable</p>
                <div class="flex flex-wrap gap-1" role="group" aria-label="Estibable">
                  <DhButton v-for="option in conditionChoices" :key="option.label" size="sm" :label="option.label"
                    :variant="form.stackable === option.value ? 'primary' : 'secondary'" :aria-pressed="form.stackable === option.value"
                    @click="form.stackable = option.value" />
                </div>
              </div>
            </div>
            <div v-if="editingId && isMaritime" class="mt-4 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)]/30 p-4">
              <div class="mb-3">
                <h5 class="text-sm font-black">Muellaje en destino</h5>
                <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Opciones excluyentes; selecciona únicamente la que corresponda.</p>
              </div>
              <div class="grid gap-2 sm:grid-cols-2">
                <button type="button" :aria-pressed="form.portHandlingMode === 'Redestino'" @click="toggleHandling('Redestino')"
                  class="group flex min-h-[94px] items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--dh-primary)]"
                  :class="form.portHandlingMode === 'Redestino' ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.12)] shadow-sm'
                    : 'border-[var(--dh-border)] bg-[var(--dh-card)] hover:border-[var(--dh-primary)]/50 hover:bg-[var(--dh-card-hover)]'">
                  <span><span class="block text-sm font-black">Redestino</span>
                    <span class="mt-1 block text-xs font-medium text-[var(--dh-text-muted)]">Retiro o entrega con redestino</span></span>
                  <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full border"
                    :class="form.portHandlingMode === 'Redestino' ? 'border-[var(--dh-primary)] bg-[var(--dh-primary)] text-white'
                      : 'border-[var(--dh-border)] text-[var(--dh-text-muted)]'">
                    <Check v-if="form.portHandlingMode === 'Redestino'" class="h-4 w-4" />
                  </span>
                </button>
                <button type="button" :aria-pressed="form.portHandlingMode === 'Anticipado'" @click="toggleHandling('Anticipado')"
                  class="group flex min-h-[94px] items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--dh-primary)]"
                  :class="form.portHandlingMode === 'Anticipado' ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.12)] shadow-sm'
                    : 'border-[var(--dh-border)] bg-[var(--dh-card)] hover:border-[var(--dh-primary)]/50 hover:bg-[var(--dh-card-hover)]'">
                  <span><span class="block text-sm font-black">Anticipado</span>
                    <span class="mt-1 block text-xs font-medium text-[var(--dh-text-muted)]">Muellaje anticipado en destino</span></span>
                  <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full border"
                    :class="form.portHandlingMode === 'Anticipado' ? 'border-[var(--dh-primary)] bg-[var(--dh-primary)] text-white'
                      : 'border-[var(--dh-border)] text-[var(--dh-text-muted)]'">
                    <Check v-if="form.portHandlingMode === 'Anticipado'" class="h-4 w-4" />
                  </span>
                </button>
              </div>
            </div>
            <div v-if="!fclConditions" class="mt-3 grid gap-3 md:grid-cols-2">
              <DhInput v-if="form.isImo" v-model="form.imoClass" label="Clase IMO" />
              <DhInput v-if="form.isImo" v-model="form.unNumber" label="Número UN" />
              <DhInput v-if="form.overweight" v-model="form.overweightNotes" label="Requerimientos por sobrepeso" />
            </div>
          </div>
          <div v-if="needsEquipment" class="2xl:col-span-2 overflow-hidden rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)]">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dh-border)] bg-[rgb(var(--dh-primary-rgb)/0.04)] px-5 py-4">
              <div>
                <h4 class="text-base font-black">{{ effectiveShipment === 'FTL' ? 'Distribución de furgones FTL' : 'Distribución de contenedores FCL' }}</h4>
                <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Cada tipo se agrega una vez. Utiliza Cantidad para varias unidades iguales y configura las condiciones de cada contenedor.</p>
              </div>
              <DhButton variant="secondary" :icon="Plus" :label="effectiveShipment === 'FTL' ? 'Añadir furgón' : 'Añadir contenedor'" size="sm"
                :disabled="Boolean(assignmentPendingId)" @click="addEquipment" />
            </div>
            <div class="space-y-3 p-4 sm:p-5">
              <div v-if="!form.equipment.length" class="rounded-2xl border border-dashed border-[var(--dh-border)] p-6 text-center text-sm text-[var(--dh-text-muted)]">
                Selecciona al menos un tipo de equipo para este embarque.
              </div>
              <div v-for="(item, index) in form.equipment" :key="'equipment-' + index"
                class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)]/35 p-4 transition-colors"
                :class="resolvedEquipmentId(item) ? 'border-[var(--dh-primary)]/25' : ''">
                <div class="mb-3 flex items-center justify-between gap-3">
                  <span class="text-[11px] font-black uppercase tracking-widest text-[var(--dh-primary)]">
                    {{ effectiveShipment === 'FTL' ? 'Furgón' : 'Contenedor' }} {{ index + 1 }}
                  </span>
                  <button v-if="form.equipment.length > 1" type="button"
                    class="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-red-500 transition-colors hover:bg-red-500/10"
                    @click="form.equipment.splice(index, 1)"><Trash2 class="h-4 w-4" /> Quitar</button>
                </div>
                <div class="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_160px]">
                  <div class="min-w-0">
                    <PricingContainerSelector
                      :model-value="resolvedEquipmentId(item)"
                      :transport="effectiveShipment === 'FTL' ? 'land' : 'maritime'"
                      :excluded-equipment-ids="form.equipment.filter((_, otherIndex) => otherIndex !== index).map(other => resolvedEquipmentId(other)).filter(Boolean)"
                      :show-resolved-label="false"
                      @update:model-value="setEquipmentType(item, $event)"
                    />
                  </div>
                  <DhInput :model-value="item.quantity" label="Cantidad" type="number" :min="1" :step="1"
                    @update:model-value="setEquipmentQuantity(item, $event)" />
                </div>
                <p v-if="item.equipmentType" class="mt-2 text-xs text-[var(--dh-text-muted)]">
                  {{ item.equipmentType }}
                </p>
                <div v-if="fclConditions" class="mt-3 space-y-3" data-testid="opening-container-conditions">
                  <p v-if="unresolvedLegacyConditions?.isImo || unresolvedLegacyConditions?.overweight" class="text-xs text-[var(--dh-text-muted)]">La declaración anterior no identifica las unidades. Confirma las condiciones de cada contenedor.</p>
                  <DhCard v-for="unit in item.quantity" :key="unit" :title="'Condiciones especiales · Unidad ' + unit" padding="sm">
                    <div class="grid gap-3 sm:grid-cols-2">
                      <div v-for="field in conditionFields" :key="field.key" class="space-y-1">
                        <p class="text-xs font-semibold">{{ field.label }}</p>
                        <div class="flex flex-wrap gap-1" role="group" :aria-label="field.label + ' contenedor ' + (index + 1) + ' unidad ' + unit">
                          <DhButton v-for="option in conditionChoices" :key="option.label" size="sm" :label="option.label"
                            :variant="containerCondition(item, unit)[field.key] === option.value ? 'primary' : 'secondary'"
                            :aria-pressed="containerCondition(item, unit)[field.key] === option.value"
                            @click="setContainerCondition(item, unit, field.key, option.value)" />
                        </div>
                      </div>
                      <template v-if="containerCondition(item, unit).isImo === true">
                        <DhInput :model-value="containerCondition(item, unit).imoClass" label="Clase IMO" @update:model-value="setContainerConditionDetail(item, unit, 'imoClass', $event)" />
                        <DhInput :model-value="containerCondition(item, unit).unNumber" label="Número UN" @update:model-value="setContainerConditionDetail(item, unit, 'unNumber', $event)" />
                      </template>
                      <DhInput v-if="containerCondition(item, unit).overweight === true" class="sm:col-span-2"
                        :model-value="containerCondition(item, unit).overweightNotes" label="Requerimientos por sobrepeso"
                        @update:model-value="setContainerConditionDetail(item, unit, 'overweightNotes', $event)" />
                    </div>
                  </DhCard>
                </div>
              </div>
              <div v-if="form.equipment.length"
                class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--dh-primary)]/20 bg-[rgb(var(--dh-primary-rgb)/0.05)] px-4 py-3">
                <span class="text-xs font-black text-[var(--dh-primary)]">
                  Total: {{ totalEquipment }} {{ effectiveShipment === 'FTL' ? 'furgones' : 'contenedores' }}

                </span>
                <div class="flex flex-wrap gap-1.5">
                  <span v-for="(row, i) in form.equipment.filter(x => needsEquipment && x.equipmentType)" :key="i"
                    class="rounded-full border border-[var(--dh-border)] bg-[var(--dh-card)] px-2.5 py-1 text-[10px] font-bold">
                    {{ row.quantity }} × {{ row.equipmentType }}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <DhCard title="Participantes disponibles" :icon="UsersRound" padding="sm" class="2xl:col-span-2">
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="space-y-2 sm:col-span-2">
                <p class="text-xs font-semibold">Shipper (opcional)</p>
                <PricingCrmClientSelect v-for="(party, index) in form.shippers" :key="index" :model-value="party" mode="operations" origin-party-role="shipper" :excluded-ids="form.shippers.filter((_, i) => i !== index)" label="Shipper" @update:model-value="form.shippers[index] = $event" />
                <DhButton v-if="form.shippers.length < 25" size="sm" variant="secondary" :icon="Plus" label="Añadir shipper" @click="form.shippers.push('')" />
              </div>
              <PricingCrmClientSelect v-model="form.consignee" mode="operations" origin-party-role="consignee" label="Consignatario" />
              <PricingCrmClientSelect v-model="form.notify" mode="operations" origin-party-role="notify" label="Notify" />
            </div>
          </DhCard>
          <div class="space-y-3 rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-input)]/35 p-4 sm:p-5 2xl:col-span-2">
            <h4 class="text-base font-black">Documentos de respaldo</h4>
            <p class="text-xs text-[var(--dh-text-muted)]">Imágenes, PDF, Word y Excel quedan almacenados en Storage y asociados a esta apertura.</p>
            <div class="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              <label v-for="category in supportCategories" :key="category.key" class="flex min-h-[68px] cursor-pointer items-center justify-center gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-4 text-center text-xs font-black transition-all hover:border-[var(--dh-primary)] hover:bg-[rgb(var(--dh-primary-rgb)/0.07)]">
                <FileUp class="h-4 w-4" />{{ uploadingSupport === category.key ? 'Subiendo…' : category.label }}
                <input class="hidden" type="file" :accept="supportAccept" :disabled="Boolean(uploadingSupport)" @change="uploadDocument(category.key, category.label, $event)" />
              </label>
            </div>
            <div v-if="form.supportDocuments.length" class="grid gap-2 md:grid-cols-2">
              <div v-for="document in form.supportDocuments" :key="document.id" class="flex items-center justify-between gap-3 rounded-xl border border-[var(--dh-border)] p-3 text-xs">
                <div class="min-w-0"><p class="font-black">{{ document.categoryLabel }}</p><p class="truncate text-[var(--dh-text-muted)]">{{ document.fileName }}</p></div>
                <button type="button" class="font-black text-red-500" @click="removeDocument(document.id)">Eliminar</button>
              </div>
            </div>
          </div>
        </div>

        <div v-if="!editingId && activeStep === 3" class="space-y-4" data-testid="manual-opening-review">
          <DhCard title="Revisión de apertura manual" padding="sm">
            <template #actions>
              <DhBadge :variant="manualReviewReady ? 'success' : manualReviewBlockers.length ? 'warning' : 'neutral'">
                {{ manualReviewReady ? 'Lista para crear' : manualReviewBlockers.length ? 'Requiere revisión' : 'Por verificar' }}
              </DhBadge>
            </template>
            <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
              <div class="min-w-0"><dt class="text-xs text-[var(--dh-text-muted)]">Consecutivo IDTRA</dt><dd class="mt-1 font-semibold">{{ assignmentPendingId ? 'Ya asignado al expediente' : 'Automático al confirmar' }}</dd></div>
              <div class="min-w-0"><dt class="text-xs text-[var(--dh-text-muted)]">Estado inicial</dt><dd class="mt-1 font-semibold">{{ openingRouting?.teamId ? 'Listo para enviar' : 'Pendiente de definición' }}</dd></div>
              <div class="min-w-0"><dt class="text-xs text-[var(--dh-text-muted)]">Equipo previsto</dt><dd class="mt-1 font-semibold">{{ expectedTeam }}</dd></div>
              <div class="min-w-0"><dt class="text-xs text-[var(--dh-text-muted)]">Operativo</dt><dd class="mt-1 font-semibold">Asignación por pool</dd></div>
            </dl>
          </DhCard>
          <DhCard title="Validación de apertura" :icon="ClipboardCheck" padding="sm" aria-live="polite">
            <template #actions><DhBadge :variant="manualReviewReady ? 'success' : manualReviewBlockers.length ? 'danger' : 'neutral'">{{ manualReviewReady ? 'Completa' : manualReviewBlockers.length ? 'Datos requeridos' : 'Por verificar' }}</DhBadge></template>
            <ul v-if="manualReviewBlockers.length" class="space-y-2 text-sm">
              <li v-for="item in manualReviewBlockers" :key="item" class="flex items-start gap-2"><CircleAlert class="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />{{ item }}</li>
            </ul>
            <p v-if="completenessLoading" class="text-sm text-[var(--dh-text-muted)]">Verificando los datos de apertura…</p>
            <div v-else-if="completenessError" role="alert" class="space-y-2">
              <p class="text-sm">{{ completenessError }}</p>
              <DhButton size="sm" variant="secondary" label="Reintentar" @click="retryCompleteness++" />
            </div>
            <p v-else-if="manualReviewReady" class="flex items-center gap-2 text-sm font-semibold"><CircleCheck class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />Todos los datos requeridos para la apertura están completos.</p>
            <p v-else-if="!manualReviewBlockers.length" class="text-sm text-[var(--dh-text-muted)]">Revisa el contexto de creación y los datos de apertura antes de confirmar.</p>
            <p class="mt-3 text-xs text-[var(--dh-text-muted)]">{{ assignmentPendingId ? 'El expediente ya existe. Confirmar no genera otro IDTRA.' : 'Al confirmar, se crea el IDTRA y se aplica el alcance operativo vigente.' }}</p>
          </DhCard>
          <div class="grid items-stretch gap-4 lg:grid-cols-2">
            <DhCard v-for="section in manualReviewSections" :key="section.title" :title="section.title" :icon="section.icon" padding="sm">
              <template #actions><DhButton size="sm" variant="secondary" label="Editar" :disabled="Boolean(assignmentPendingId)" @click="goToStep(section.step)" /></template>
              <dl class="grid gap-x-4 gap-y-3 sm:grid-cols-2 text-sm">
                <div v-for="row in section.rows" :key="row.label" class="min-w-0">
                  <dt class="text-xs text-[var(--dh-text-muted)]">{{ row.label }}</dt>
                  <dd class="mt-1 break-words font-semibold text-[var(--dh-text)]">{{ row.value }}</dd>
                </div>
              </dl>
            </DhCard>
          </div>
        </div>

        <div v-if="editingId && activeStep === 3" class="space-y-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 class="text-lg font-black">Revisión de apertura</h4>
              <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Confirma la información del expediente y revisa el equipo previsto.</p>
            </div>
            <DhBadge :variant="blockers.length ? 'warning' : 'success'">
              {{ blockers.length ? blockers.length + ' datos por completar' : 'Información completa' }}
            </DhBadge>
          </div>
          <div class="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)]/30 px-4 py-3">
            <span class="text-[11px] font-black uppercase tracking-wide text-[var(--dh-text-muted)]">Apertura manual</span>
            <span class="text-[var(--dh-text-muted)]">·</span>
            <strong class="text-sm">{{ form.transportType === 'MARITIME' ? 'Marítimo' : form.transportType === 'ROAD' ? 'Terrestre' : form.transportType === 'AIR' ? 'Aéreo' : 'Transporte pendiente' }}</strong>
            <DhBadge v-if="effectiveShipment" variant="primary">{{ effectiveShipment }}</DhBadge>
            <span class="ml-auto text-xs text-[var(--dh-text-muted)]">IDTRA consecutivo al confirmar</span>
          </div>
          <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
            <div class="space-y-4">
              <section class="rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5">
                <div class="mb-4 flex items-center gap-2"><UserRound class="h-4 w-4 text-[var(--dh-primary)]" /><h5 class="text-sm font-black">Cliente y responsable</h5></div>
                <p class="text-lg font-black">{{ selectedClientName || 'Cliente por seleccionar' }}</p>
                <p class="mt-1 text-sm text-[var(--dh-text-muted)]">Ejecutivo comercial: <strong class="text-[var(--dh-text)]">{{ executiveLabel }}</strong></p>
                <div v-if="editingId" class="mt-4 grid gap-3 border-t border-[var(--dh-border)] pt-3 sm:grid-cols-2">
                  <div><p class="text-[10px] font-bold uppercase tracking-wider text-[var(--dh-text-muted)]">Procedencia</p><p class="mt-1 text-sm font-semibold">{{ originOptions.find(x => x.value === form.provenance)?.label || '—' }}</p></div>
                  <div><p class="text-[10px] font-bold uppercase tracking-wider text-[var(--dh-text-muted)]">PO / referencia</p><p class="mt-1 break-words text-sm font-semibold">{{ form.clientPoReference || 'Sin referencia' }}</p></div>
                </div>
                <div v-if="selectedOperationalContacts.length" class="mt-3 border-t border-[var(--dh-border)] pt-3">
                  <p class="mb-2 text-[10px] font-bold uppercase tracking-wider text-[var(--dh-text-muted)]">Contactos de operaciones</p>
                  <div class="flex flex-wrap gap-2"><span v-for="contact in selectedOperationalContacts" :key="contact.id" class="rounded-lg bg-[var(--dh-input)] px-2.5 py-1.5 text-xs font-semibold">{{ contact.name }}</span></div>
                </div>
              </section>
              <section class="rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5">
                <div class="mb-4 flex items-center gap-2"><Route class="h-4 w-4 text-[var(--dh-primary)]" /><h5 class="text-sm font-black">Ruta e itinerario</h5></div>
                <div class="grid gap-3" :class="showPod && form.pod ? 'sm:grid-cols-3' : 'sm:grid-cols-2'">
                  <div v-for="stop in [{ name: 'Origen · POL', value: form.pol }, { name: 'Destino · POE', value: form.poe }, ...(showPod && form.pod ? [{ name: 'Destino final · POD', value: form.pod }] : [])]" :key="stop.name" class="min-w-0 border-l-2 border-[var(--dh-primary)]/35 pl-3">
                    <p class="text-[10px] font-bold uppercase tracking-wider text-[var(--dh-text-muted)]">{{ stop.name }}</p>
                    <p class="mt-1 break-words text-sm font-black">{{ stop.value || 'Pendiente' }}</p>
                  </div>
                </div>
                <div class="mt-4 flex flex-wrap gap-5 border-t border-[var(--dh-border)] pt-3 text-xs">
                  <span><span class="text-[var(--dh-text-muted)]">Operación:</span> <strong>{{ operationLabel || 'Pendiente' }}</strong></span>
                  <span><span class="text-[var(--dh-text-muted)]">Incoterm:</span> <strong>{{ form.incoterm || 'Pendiente' }}</strong></span>
                </div>
                <div v-if="(selectedIncoterm === 'EXW' || pickupRequired) && form.pickupLocations.length" class="mt-4 border-t border-[var(--dh-border)] pt-3">
                  <p class="text-xs font-bold">Puntos de recolecta</p>
                  <div v-for="(point, index) in form.pickupLocations" :key="index" class="mt-2 text-xs">
                    <p class="break-words font-semibold">{{ index + 1 }}. {{ point.address }}</p>
                    <p class="text-[var(--dh-text-muted)]">{{ point.cargoCondition === 'FiscalCargo' ? 'Carga fiscal' : point.cargoCondition === 'NationalizedCargo' ? 'Carga nacionalizada' : 'Tipo de carga pendiente' }}</p>
                  </div>
                </div>
                <div v-if="deliveryRequired && form.deliveryLocations.length" class="mt-4 border-t border-[var(--dh-border)] pt-3">
                  <p class="text-xs font-bold">Puntos de entrega</p>
                  <div v-for="(point, index) in form.deliveryLocations" :key="index" class="mt-2 text-xs">
                    <p class="break-words font-semibold">{{ index + 1 }}. {{ point.address }}</p>
                    <p class="text-[var(--dh-text-muted)]">{{ point.cargoCondition === 'FiscalCargo' ? 'Carga fiscal' : point.cargoCondition === 'NationalizedCargo' ? 'Carga nacionalizada' : 'Tipo de carga pendiente' }}</p>
                  </div>
                </div>
                <div v-if="requiresWarehouse && (warehouse || warehouseAddress)" class="mt-4 border-t border-[var(--dh-border)] pt-3 text-xs">
                  <p class="font-bold">WHS</p>
                  <p v-if="warehouse" class="mt-1 font-semibold">{{ optionText(warehouse) }}</p>
                  <p v-if="warehouseAddress" class="mt-1 break-words">{{ warehouseAddress }}</p>
                </div>
              </section>
              <DhCard title="Servicios y coordinación" padding="sm">
                <p class="text-xs font-semibold">Servicios solicitados</p>
                <div class="mt-2 flex flex-wrap gap-2"><DhBadge v-for="service in selectedServiceLabels" :key="service" variant="neutral">{{ service }}</DhBadge><span v-if="!selectedServiceLabels.length" class="text-xs text-[var(--dh-text-muted)]">Por completar</span></div>
                <div class="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                  <p v-if="showCarrier">Naviera: <strong>{{ form.carrierReference || 'Por confirmar' }}</strong></p>
                  <p>Agente: <strong>{{ form.agentReference || 'Por confirmar' }}</strong></p>
                  <p v-if="editingId && isMaritime && deliveryRequired">Transporte en destino: <strong>{{ form.haulageMode || form.merchantReference || 'Por confirmar' }}</strong></p>
                  <p v-if="editingId && form.transportType === 'AIR'">Aerolínea: <strong>{{ form.airline || 'Por confirmar' }}</strong></p>
                  <p v-if="editingId && form.transportType === 'ROAD'">Transportista: <strong>{{ form.roadCarrierReference || 'Por confirmar' }}</strong></p>
                </div>
                <p v-if="form.observations" class="mt-3 whitespace-pre-wrap break-words text-xs">{{ form.observations }}</p>
                <DhButton class="mt-3" size="sm" variant="secondary" label="Editar servicios y proveedores" @click="goToStep(2)" />
              </DhCard>
              <section class="rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5">
                <div class="mb-3 flex items-center gap-2"><Package class="h-4 w-4 text-[var(--dh-primary)]" /><h5 class="text-sm font-black">Mercancía y equipos</h5></div>
                <p v-if="editingId || form.cargoDescription" class="text-sm font-semibold">{{ form.cargoDescription || 'Descripción pendiente' }}</p>
                <div class="mt-3 flex flex-wrap gap-2">
                  <span v-if="form.cabysCode" class="rounded-lg bg-[var(--dh-input)] px-3 py-1.5 text-xs font-bold">CABYS {{ form.cabysCode }}</span>
                  <span v-if="form.packageCount" class="rounded-lg bg-[var(--dh-input)] px-3 py-1.5 text-xs font-bold">{{ form.packageCount }} {{ form.packageType || 'bultos' }}</span>
                  <span v-if="form.estimatedWeightValue" class="rounded-lg bg-[var(--dh-input)] px-3 py-1.5 text-xs font-bold">{{ form.estimatedWeightValue }} {{ form.estimatedWeightUnit }} estimado</span>
                  <span v-if="form.volumeValue" class="rounded-lg bg-[var(--dh-input)] px-3 py-1.5 text-xs font-bold">{{ form.volumeValue }} {{ form.volumeUnit }}</span>
                  <span v-for="(item, i) in form.equipment.filter(x => needsEquipment && x.equipmentType)" :key="i" class="rounded-lg border border-[var(--dh-primary)]/20 px-3 py-1.5 text-xs font-bold">{{ item.quantity }} × {{ item.equipmentType }}</span>
                </div>
                <div class="mt-4 flex flex-wrap gap-2">
                  <DhBadge :variant="aggregateCondition('isImo') ? 'warning' : 'neutral'">IMO: {{ conditionSummary('isImo') }}</DhBadge>
                  <DhBadge v-if="stackableApplicable" variant="neutral">Estibable: {{ conditionLabel(form.stackable) }}</DhBadge>
                  <DhBadge :variant="aggregateCondition('overweight') ? 'warning' : 'neutral'">Sobrepeso: {{ conditionSummary('overweight') }}</DhBadge>
                  <DhBadge v-if="['LCL','LTL'].includes(effectiveShipment)" variant="neutral">Consolidado: {{ form.consolidationReference || 'Por confirmar' }}</DhBadge>
                  <DhBadge v-if="isMaritime && form.portHandlingMode" variant="neutral">{{ form.portHandlingMode }}</DhBadge>
                  <DhBadge v-if="form.cargoNature" variant="neutral">{{ form.cargoNature }}</DhBadge>
                </div>
                <div v-if="editingId || form.supportDocuments.length" class="mt-4 border-t border-[var(--dh-border)] pt-3">
                  <p class="text-xs font-bold">Documentos: {{ form.supportDocuments.length }}</p>
                  <p v-if="form.supportDocuments.length" class="mt-1 break-words text-xs text-[var(--dh-text-muted)]">{{ form.supportDocuments.map(x => x.fileName).join(' · ') }}</p>
                  <p v-else class="mt-1 text-xs text-[var(--dh-text-muted)]">Sin documentos adjuntos.</p>
                </div>
              </section>
            </div>
            <div class="space-y-4">
              <DhCard title="Asignación operativa" :icon="UsersRound" padding="sm">
                <p class="text-sm text-[var(--dh-text-muted)]">
                  {{ editingId ? 'La asignación existente se mantiene al editar el trámite.' : 'Operations asigna el trámite cuando el alcance está definido.' }}
                </p>
              </DhCard>
              <section class="rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5">
                <div class="flex items-center justify-between gap-2"><h5 class="text-sm font-black">Completitud</h5><DhBadge :variant="blockers.length || serverBlockers ? 'danger' : completeness?.canPassFieldValidation ? 'success' : 'neutral'">{{ blockers.length || serverBlockers ? 'Campos bloqueantes' : completeness?.canPassFieldValidation ? 'Lista' : 'Por verificar' }}</DhBadge></div>
                <p v-if="!blockers.length && !serverBlockers && completeness?.canPassFieldValidation" class="mt-3 text-xs text-[var(--dh-text-muted)]">Información mínima lista.</p>
                <ul v-if="blockers.length" class="mt-3 space-y-2">
                  <li v-for="item in blockers" :key="item" class="flex gap-2 text-xs font-semibold text-amber-500"><CircleAlert class="mt-0.5 h-3.5 w-3.5 shrink-0" />{{ item }}</li>
                </ul>
                <div class="mt-4 space-y-2 border-t border-[var(--dh-border)] pt-3" aria-live="polite">
                  <p v-if="completenessLoading" class="text-xs text-[var(--dh-text-muted)]">Consultando estados de validación…</p>
                  <div v-else-if="completenessError" role="alert" class="space-y-2"><p class="text-xs text-[var(--dh-text-muted)]">{{ completenessError }}</p><DhButton size="sm" variant="secondary" label="Reintentar" @click="retryCompleteness++" /></div>
                  <template v-else-if="completeness">
                    <p class="text-xs font-semibold">{{ serverBlockers }} campos bloqueantes · {{ completeness.fields.filter(f => f.completionStatus === 'PENDIENTE_PERMITIDO').length }} pendientes permitidos</p>
                    <div class="grid grid-cols-2 gap-2">
                      <DhButton v-for="group in statusGroups" :key="group.status" size="sm" :variant="selectedStatusGroup === group.status ? 'primary' : 'secondary'" :label="openingStatusLabel(group.status) + ' (' + group.fields.length + ')'" @click="selectedStatusGroup = group.status" />
                    </div>
                    <div class="max-h-72 overflow-y-auto space-y-1">
                      <div v-for="field in statusGroups.find(group => group.status === selectedStatusGroup)?.fields || []" :key="field.fieldCode" class="flex flex-wrap items-center justify-between gap-2 py-1">
                        <span class="text-xs font-medium">{{ openingFieldLabel(field.fieldCode) }}</span>
                        <DhBadge :variant="openingStatusVariant(field.completionStatus)">{{ openingStatusLabel(field.completionStatus) }}</DhBadge>
                      </div>
                    </div>
                  </template>
                </div>
                <p class="mt-4 border-t border-[var(--dh-border)] pt-3 text-xs text-[var(--dh-text-muted)]">
                  {{ assignmentPendingId ? 'Este IDTRA ya existe. Reintentar la asignación no crea otro expediente.' : 'La creación no modifica QUOs ni costos comerciales. El IDTRA se asigna al confirmar.' }}
                </p>
              </section>
            </div>
          </div>
        </div>
      </div>
    </section>

    <footer class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--dh-radius-xl)] border border-[var(--dh-border)] bg-[var(--dh-card-solid,var(--dh-card))] p-3 sm:p-4" :class="editingId ? 'sticky bottom-3 z-30 shadow-xl' : ''">
      <DhButton variant="secondary" :icon="ChevronLeft" label="Anterior" :disabled="activeStep <= 1" @click="goToStep(activeStep - 1)" />
      <div class="hidden text-center sm:block">
        <p class="text-xs font-black">{{ activeStepMeta.label }}</p>
        <p class="text-[11px] text-[var(--dh-text-muted)]">Paso {{ activeStep }} / {{ wizardSteps.length }}</p>
      </div>
      <div class="flex items-center gap-2">
        <DhButton v-if="editingId" variant="secondary" label="Cancelar" :disabled="saving || cargoBusy" @click="discardEditOpen = true" />
        <DhButton v-if="activeStep < wizardSteps.length" :icon="ChevronRight" label="Siguiente" @click="goToStep(activeStep + 1)" />
        <DhButton v-if="editingId && recoverAirAvailable" label="Recuperar QUO aérea" :icon="RefreshCw" :disabled="saving || !canEdit || !editReady || existingEditDirty || cargoBusy" @click="recoverAcceptedAir" />
        <DhButton v-if="editingId || activeStep === wizardSteps.length" :icon="editingId ? Save : FolderPlus"
          :label="editingId ? 'Guardar cambios' : assignmentPendingId ? 'Confirmar trámite existente' : 'Crear apertura'"
          :disabled="editingId ? existingSaveDisabled : (loading || saving || (!valid && !assignmentPendingId) || ((blockers.length > 0 || serverBlockers > 0 || reviewValidationPending) && !assignmentPendingId))" :loading="saving" @click="save" />
      </div>
    </footer>
    </div>
    <aside class="min-w-0 self-start xl:sticky xl:top-28" aria-label="Checklist del equipo de Aperturas" data-testid="aperture-sticky-checklist">
      <DhCard title="Checklist · Aperturas" :icon="ClipboardCheck" padding="sm" class="flex min-h-0 flex-col xl:max-h-[calc(100dvh-8rem)]">
        <div class="flex min-h-0 flex-col gap-3" aria-live="polite" :aria-busy="completenessLoading">
          <div class="shrink-0 space-y-2">
            <div class="flex items-center justify-between gap-2 text-xs"><span class="text-[var(--dh-text-muted)]">Meta: 4 horas hábiles</span><span v-if="apertureChecklist.length" class="font-bold">{{ apertureChecklistDone }}/{{ apertureChecklistApplicable.length }} completadas</span></div>
            <div v-if="apertureChecklist.length" class="h-2 overflow-hidden rounded-full bg-[var(--dh-input)]" role="progressbar" :aria-valuenow="apertureChecklistPercent" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso de Aperturas"><div class="h-full rounded-full bg-[var(--dh-primary)] transition-all" :style="{ width: apertureChecklistPercent + '%' }" /></div>
            <p v-if="completenessLoading" class="text-xs text-[var(--dh-text-muted)]">Validando datos…</p>
            <div v-else-if="completenessError" class="space-y-2"><p class="text-xs">{{ completenessError }}</p><DhButton size="sm" variant="secondary" label="Reintentar" @click="retryCompleteness++" /></div>
            <p v-else-if="!apertureChecklist.length" class="text-xs text-[var(--dh-text-muted)]">Checklist pendiente de confirmación del servidor.</p>
            <p v-if="apertureChecklistBlocked" class="text-xs font-semibold text-red-500">{{ apertureChecklistBlocked }} actividades requieren datos obligatorios</p>
          </div>
          <div v-if="apertureChecklist.length || manualOpeningTasks.length || manualChecklistError" class="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1 dh-scrollbar">
            <section v-if="manualOpeningTasks.length || manualChecklistError" class="space-y-1" aria-label="Actividades manuales de Aperturas">
              <div class="flex items-center justify-between gap-2 text-xs font-bold text-[var(--dh-text-muted)]">
                <h3>Actividades manuales</h3><span>{{ manualOpeningDone }}/{{ manualOpeningTasks.length }}</span>
              </div>
              <div v-if="manualChecklistError" role="alert" class="space-y-1 text-xs">
                <p>{{ manualChecklistError }}</p>
                <DhButton size="sm" variant="secondary" label="Reintentar" :disabled="manualChecklistBusy" @click="loadOpeningManualChecklist" />
              </div>
              <ul>
                <li v-for="task in manualOpeningTasks" :key="task.id" class="flex items-start gap-2 border-b border-[var(--dh-border)] py-1 last:border-0">
                  <DhButton v-if="canToggleOpeningTask(task)" size="sm" variant="ghost" class="-ml-1 shrink-0 !min-h-9 !min-w-9 !rounded-full !p-1"
                    :disabled="manualChecklistBusy" :aria-pressed="task.status === 'COMPLETED'"
                    :aria-label="(task.status === 'COMPLETED' ? 'Reabrir: ' : 'Completar: ') + checklistDisplayTitle(task.title)"
                    @click="toggleOpeningTask(task)">
                    <span class="flex h-5 w-5 items-center justify-center rounded-full border-2" :class="task.status === 'COMPLETED' ? 'border-[var(--dh-primary)] bg-[var(--dh-primary)] text-[var(--dh-on-primary)]' : 'border-[var(--dh-border-strong)]'" aria-hidden="true">
                      <Check v-if="task.status === 'COMPLETED'" class="h-3.5 w-3.5" />
                    </span>
                  </DhButton>
                  <span v-else class="flex h-9 w-9 shrink-0 items-center justify-center" title="Solo lectura">
                    <CircleCheck v-if="task.status === 'COMPLETED'" class="h-5 w-5 text-emerald-500" />
                    <span v-else class="h-5 w-5 rounded-full border border-[var(--dh-border)]" />
                  </span>
                  <div class="min-w-0 flex-1 py-1">
                    <p class="break-words text-xs font-semibold leading-snug">{{ checklistDisplayTitle(task.title) }}</p>
                    <p class="mt-0.5 text-[11px] text-[var(--dh-text-muted)]">{{ task.status === 'COMPLETED' ? 'Completado' : 'Pendiente' }}</p>
                  </div>
                </li>
              </ul>
            </section>
            <section v-for="group in apertureChecklistGroups" :key="group.key" class="space-y-1">
              <h3 class="text-xs font-bold text-[var(--dh-text-muted)]">{{ group.title }}</h3>
              <ol aria-label="Actividades de Aperturas">
                <li v-for="item in group.items" :key="item.code" class="border-b border-[var(--dh-border)] py-2 last:border-0">
                  <button v-if="group.key !== 'AUTO'" type="button" class="flex w-full items-start gap-2 text-left" @click="goToStep(item.step)">
                    <CircleCheck v-if="item.completionStatus === 'CONFIRMADO'" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <CircleAlert v-else-if="item.completionStatus === 'PENDIENTE_BLOQUEANTE'" class="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                    <span v-else class="mt-1 h-3.5 w-3.5 shrink-0 rounded-full border border-[var(--dh-border)]" />
                    <span class="min-w-0 flex-1"><span class="block text-xs font-semibold leading-snug">{{ checklistDisplayTitle(item.title) }}</span><span class="mt-0.5 block text-[11px] text-[var(--dh-text-muted)]">{{ checklistStatus(item) }}</span><span v-if="item.pendingFields.length" class="mt-1 block text-[11px] text-red-500">{{ item.pendingFields.map(openingFieldLabel).join(', ') }}</span><span v-if="item.deferredFields?.length" class="mt-1 block text-[11px] text-[var(--dh-text-muted)]">Por confirmar: {{ item.deferredFields.map(openingFieldLabel).join(', ') }}</span><span v-if="item.nextAction" class="mt-1 block text-[11px] text-[var(--dh-text-muted)]">{{ item.nextAction }}</span></span>
                    <ChevronRight class="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--dh-text-muted)]" />
                  </button>
                  <div v-else class="flex items-start gap-2">
                    <CircleCheck v-if="item.completionStatus === 'CONFIRMADO'" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <span v-else class="mt-1 h-3.5 w-3.5 shrink-0 rounded-full border border-[var(--dh-border)]" />
                    <span class="min-w-0 flex-1"><span class="block text-xs font-semibold leading-snug">{{ checklistDisplayTitle(item.title) }}</span><span class="mt-0.5 block text-[11px] text-[var(--dh-text-muted)]">{{ item.completionStatus === 'CONFIRMADO' ? 'Completado automáticamente' : item.nextAction || 'Se confirma mediante el flujo operativo' }}</span></span>
                  </div>
                </li>
              </ol>
            </section>
          </div>
          <p class="shrink-0 border-t border-[var(--dh-border)] pt-2 text-[11px] text-[var(--dh-text-muted)]">Las actividades manuales se marcan en el círculo. Los datos y eventos automáticos se confirman en Operations; los datos diferibles no bloquean la apertura.</p>
        </div>
      </DhCard>
    </aside>
    </div>
  </div>
</template>
