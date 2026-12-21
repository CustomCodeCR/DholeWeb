<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { Edit3, ExternalLink, Eye, Plus, RefreshCcw, Ship } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { DhBadge, DhButton, DhCheckbox, DhInput, DhSelect } from '@/shared/components/atoms'
import { DhDataTable, DhSearchInput, DhTabs, type DhTableColumn, type DhTabItem } from '@/shared/components/molecules'
import { DhDrawer, DhPageHeader } from '@/shared/components/organisms'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import {
  OwnLclConsolidationService,
  type OwnLclAutomationSnapshotDto,
  type OwnLclConsolidationDto,
  type OwnLclLinkedQuoteDto,
  type OwnLclDestinationProfileDto,
  type OwnLclFobScenarioMatrixDto,
  type OwnLclMatrixType,
  type OwnLclPricingLineDto,
} from '@/core/services/ownLclConsolidationService'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { useToastStore } from '@/core/stores/toastStore'
import { useAuthStore } from '@/core/stores/authStore'
import { PRICING_SCOPES } from '@/core/auth/scopes'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'
import PricingLocationSearchSelect from '@/modules/pricing/components/PricingLocationSearchSelect.vue'
import PricingContainerSelector from '@/modules/pricing/components/PricingContainerSelector.vue'
import { usePricingCatalogs } from '@/modules/pricing/composables/usePricingCatalogs'

type OwnLclTableRow = OwnLclConsolidationDto & Record<string, unknown>

const router = useRouter()
const toastStore = useToastStore()
const authStore = useAuthStore()
const pricingCatalogs = usePricingCatalogs()
const loading = ref(false)
const saving = ref(false)
const renameSaving = ref(false)
let renameTimer: ReturnType<typeof setTimeout> | null = null
let renameQueue: Promise<void> = Promise.resolve()
const previewLoading = ref(false)
const scenarioLoading = ref(false)
const scenarioSaving = ref(false)
const pricingLineSaving = ref(false)
const hydratingPricingEditor = ref(false)
const pricingLines = ref<OwnLclPricingLineDto[]>([])
const pricingLinesLoading = ref(false)
const pricingLinesError = ref('')
const previewError = ref('')
let pricingLinesRequest = 0
let previewRequest = 0
let lastAutomaticDestinationTotal: number | null = null
const rows = ref<OwnLclTableRow[]>([])
const carriers = ref<CatalogItemSelectDto[]>([])
const containers = ref<CatalogItemSelectDto[]>([])
const pols = ref<CatalogItemSelectDto[]>([])
const poePorts = ref<CatalogItemSelectDto[]>([])
const search = ref('')
const statusFilter = ref('')
const selectedId = ref('')
const linkedQuotes = ref<OwnLclLinkedQuoteDto[]>([])
const linkedQuotesLoading = ref(false)
const linkedQuotesError = ref('')
let linkedQuotesRequest = 0
const canViewConsolidation = computed(() => authStore.hasScope(PRICING_SCOPES.ownLclConsolidations.view))
const canViewLinkedQuotes = canViewConsolidation
const canOpenLinkedQuote = computed(() => authStore.hasScope(PRICING_SCOPES.rates.view))
const canUpdateConsolidation = computed(() => authStore.hasScope(PRICING_SCOPES.ownLclConsolidations.update))
const editorOpen = ref(false)
const editorTab = ref('data')
const editorBusy = computed(() => saving.value || pricingLineSaving.value || scenarioSaving.value || renameSaving.value || hydratingPricingEditor.value)
const readOnly = ref(false)
const selectedAutomation = ref<OwnLclAutomationSnapshotDto | null>(null)
const profilePreview = ref<OwnLclDestinationProfileDto | null>(null)
const scenarioMatrix = ref<OwnLclFobScenarioMatrixDto | null>(null)

const canCreateConsolidation = computed(() => authStore.hasScope(PRICING_SCOPES.ownLclConsolidations.create))

const form = reactive({
  name: '',
  consolidationNumber: null as number | null,
  booking: '',
  etd: '',
  scheduleCutoff: '',
  expectedScheduleVersion: null as number | null,
  carrierId: '',
  containerId: '',
  polId: '',
  panamaArrivalPortCode: '',
  oceanFreight: 0,
  maximumCbm: 50,
  carrierDestinationCostTotal: 0,
  panamaToCostaRicaCost: 2140,
  bunkerCost: 476,
  costaRicaTransferBaseCbm: 95,
  freightProfitPerCbm: 5.69,
  includeEmptyReturn: true,
})

const columns: DhTableColumn<OwnLclTableRow>[] = [
  { key: 'consolidation', label: 'Consolidado', width: '180px' },
  { key: 'route', label: 'Ruta / logística' },
  { key: 'scheduleCutoff', label: 'Fecha de corte', width: '120px' },
  { key: 'etd', label: 'ETD', width: '120px' },
  { key: 'capacity', label: 'Capacidad', align: 'right', width: '190px' },
  { key: 'ocean', label: 'Ocean Freight', align: 'right', width: '150px' },
  { key: 'destination', label: 'Destino', align: 'right', width: '165px' },
  { key: 'costPerCbm', label: 'Costo base/CBM', align: 'right', width: '150px' },
  { key: 'status', label: 'Estado', width: '110px' },
  { key: 'actions', label: '', align: 'right', width: '110px' },
]

const money = (value: number | null | undefined) => Number(value ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const decimal = (value: number | null | undefined, digits = 2) => Number(value ?? 0).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })

const MIAMI_CFT_PER_CBM = 35.3146667
function option(items: CatalogItemSelectDto[], id: string) {
  return items.find((item) => item.id === id) ?? null
}
function normalize(value: unknown) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

const filteredRows = computed(() => {
  const q = normalize(search.value)
  return rows.value.filter((row) => {
    if (statusFilter.value && normalize(row.status) !== normalize(statusFilter.value)) return false
    if (!q) return true
    return [row.name, row.consolidationNumber, row.booking, row.carrierName, row.carrierCode, row.polName, row.polCode, row.containerName, row.containerCode, row.etd, row.matrixVersion]
      .some((value) => normalize(value).includes(q))
  })
})
const selected = computed(() => rows.value.find((row) => row.id === selectedId.value) ?? null)

function isMiamiOriginValue(value: unknown) {
  const compact = normalize(value).replace(/[^a-z0-9]/g, '')
  return compact === 'mia' || compact === 'usmia' || compact.includes('miami')
}
function isShanghaiOriginValue(value: unknown) {
  const normalized = normalize(value)
  return normalized.startsWith('shanghai') || normalized === 'cnsha'
}

function matrixTypeForRow(row: OwnLclConsolidationDto | null | undefined): OwnLclMatrixType {
  if (!row) return 'China'
  return isMiamiOriginValue([row.polCode, row.polName].filter(Boolean).join(' ')) ? 'Miami' : 'China'
}

const formMatrixType = computed<OwnLclMatrixType>(() => {
  const pol = option(pols.value, form.polId)
  if (pol) return isMiamiOriginValue([pol.code, pol.value, pol.label].filter(Boolean).join(' ')) ? 'Miami' : 'China'
  return matrixTypeForRow(selected.value)
})
const isMiamiMatrix = computed(() => formMatrixType.value === 'Miami')
const currentPolLabel = computed(() => option(pols.value, form.polId)?.label ?? selected.value?.polName ?? selected.value?.polCode ?? '')
const isSinglePolMatrix = computed(() => !isMiamiMatrix.value && !isShanghaiOriginValue(currentPolLabel.value))

const polLocationOptions = computed(() => pols.value.map((item) => ({
  value: item.id,
  label: item.label,
  searchText: [item.code, item.value, item.label].filter(Boolean).join(' '),
})))
const poeLocationOptions = computed(() => poePorts.value.map((item) => ({
  value: item.code || item.value,
  label: item.label,
  searchText: [item.code, item.value, item.label].filter(Boolean).join(' '),
})))
const pricingLineGroups = computed(() => {
  if (isMiamiMatrix.value) {
    return [
      {
        scope: 'MIA',
        label: 'Miami',
        description: 'Matriz independiente por consolidado: Manejos, Forwarding, HBL, Bunker y THC/D. En Miami estos valores representan el costo operativo; la venta se determina por la tarifa comercial elegida en cada cotización.',
        rows: pricingLines.value.filter((line) => line.scope === 'MIA'),
      },
    ]
  }

  return [
    { scope: 'PA', label: 'Panamá', description: 'Cargos de destino Panamá.', rows: pricingLines.value.filter((line) => line.scope === 'PA') },
    { scope: 'CR', label: 'Costa Rica', description: 'Cargos fijos de destino Costa Rica.', rows: pricingLines.value.filter((line) => line.scope === 'CR') },
    { scope: 'CA', label: 'Centroamérica', description: 'Valores editables por consolidado. Flete terrestre: costo total ÷ CBM base; Transbordo inicia en destino Panamá + 9; Stuffing inicia en 550 ÷ 60; Documentación inicia en USD 185.', rows: pricingLines.value.filter((line) => line.scope === 'CA') },
    { scope: 'ORIGIN', label: 'Origen FCA / EXW', description: 'Manejos en origen. La recolección EXW sigue siendo específica de cada carga.', rows: pricingLines.value.filter((line) => line.scope === 'ORIGIN') },
  ]
})


function isCentralAmericaDestination(code: string | null | undefined) {
  return ['NI', 'HN', 'GT', 'SV'].includes(String(code ?? '').trim().toUpperCase())
}

function isCentralAmericaInlandLine(lineKey: string | null | undefined) {
  return ['CA_INLAND_NI', 'CA_INLAND_HN', 'CA_INLAND_GT', 'CA_INLAND_SV']
    .includes(String(lineKey ?? '').trim().toUpperCase())
}

function inlandCostPerCbm(line: OwnLclPricingLineDto) {
  if (!isCentralAmericaInlandLine(line.lineKey)) return Number(line.costUnit || 0)
  const base = Math.max(Number(line.calculationBaseCbm || 0), 0.01)
  return Math.max(Number(line.costUnit || 0), 0) / base
}

function syncTransshipmentSaleFromPanama() {
  const panama = pricingLines.value.find((line) => line.lineKey === 'PA_DESTINATION_CHARGE')
  const transshipment = pricingLines.value.find((line) => line.lineKey === 'CA_TRANSSHIPMENT')
  if (!panama || !transshipment) return
  transshipment.saleUnit = Math.max(Number(panama.saleUnit || 0), 0) + 9
}

function destinationPerCbm(row: OwnLclConsolidationDto) {
  return row.maximumCbm > 0 ? row.carrierDestinationCostTotal / row.maximumCbm : 0
}
function oceanPerCbm(row: OwnLclConsolidationDto) {
  return row.maximumCbm > 0 ? row.oceanFreight / row.maximumCbm : 0
}
function baseCostPerCbm(row: OwnLclConsolidationDto) {
  return oceanPerCbm(row) + destinationPerCbm(row)
}
function crTransferPerCbm(row: OwnLclConsolidationDto) {
  const base = row.costaRicaTransferBaseCbm || 95
  return base > 0 ? (row.panamaToCostaRicaCost + row.bunkerCost) / base : 0
}

async function load() {
  try {
    loading.value = true
    await pricingCatalogs.loadAll()
    const [consolidations, carrierRows, containerRows, polRows, poeRows] = await Promise.all([
      OwnLclConsolidationService.browse(),
      CatalogItemsService.select({ catalogGroupSlug: 'carriers' }),
      CatalogItemsService.select({ catalogGroupSlug: 'container-types' }).catch(() => CatalogItemsService.select({ catalogGroupSlug: 'containers-types' })),
      CatalogItemsService.select({ catalogGroupSlug: 'pol' }),
      CatalogItemsService.select({ catalogGroupSlug: 'poe' }).catch(() => CatalogItemsService.select({ catalogGroupSlug: 'ports' })),
    ])
    rows.value = consolidations.map((row) => ({ ...row })) as OwnLclTableRow[]
    carriers.value = carrierRows
    containers.value = containerRows
    pols.value = polRows
    poePorts.value = poeRows
  } catch (error) {
    toastStore.backendError(error, 'No fue posible cargar los consolidados propios.')
  } finally {
    loading.value = false
  }
}

async function loadLinkedQuotes(consolidationId: string) {
  const request = ++linkedQuotesRequest
  linkedQuotes.value = []
  linkedQuotesError.value = ''
  linkedQuotesLoading.value = true
  try {
    const quotes = await OwnLclConsolidationService.getLinkedQuotes(consolidationId)
    if (request !== linkedQuotesRequest || selectedId.value !== consolidationId) return
    linkedQuotes.value = quotes
  } catch {
    if (request !== linkedQuotesRequest || selectedId.value !== consolidationId) return
    linkedQuotesError.value = 'No fue posible consultar las QUOs vinculadas.'
  } finally {
    if (request === linkedQuotesRequest) linkedQuotesLoading.value = false
  }
}

const quoteStatusLabels: Record<string, string> = {
  Draft: 'Borrador',
  Open: 'Abierta',
  PendingApproval: 'Pendiente aprobación',
  Sent: 'Enviada',
  AcceptedByClient: 'Aceptada',
  RejectedByClient: 'Rechazada',
  Closed: 'Cerrada',
  Cancelled: 'Cancelada',
}
function quoteStatusLabel(status: string) {
  return quoteStatusLabels[status] ?? status
}
function openLinkedQuote(quote: OwnLclLinkedQuoteDto) {
  void router.push({ name: 'pricing-rate-wizard', params: { rateId: quote.id }, query: { mode: 'view' } })
}

function resetForm() {
  ++linkedQuotesRequest
  linkedQuotes.value = []
  linkedQuotesLoading.value = false
  linkedQuotesError.value = ''
  selectedId.value = ''
  selectedAutomation.value = null
  profilePreview.value = null
  scenarioMatrix.value = null
  ++pricingLinesRequest
  ++previewRequest
  pricingLinesLoading.value = false
  previewLoading.value = false
  pricingLinesError.value = ''
  previewError.value = ''
  lastAutomaticDestinationTotal = null
  pricingLines.value = []
  readOnly.value = false
  Object.assign(form, {
    name: '', consolidationNumber: null,
    booking: '', etd: '', scheduleCutoff: '', expectedScheduleVersion: null, carrierId: '', containerId: '', polId: '', panamaArrivalPortCode: '',
    oceanFreight: 0, maximumCbm: 50, carrierDestinationCostTotal: 0,
    panamaToCostaRicaCost: 2140, bunkerCost: 476, costaRicaTransferBaseCbm: 95,
    freightProfitPerCbm: 5.69,
    includeEmptyReturn: true,
  })
}
const editorTabs = computed<DhTabItem[]>(() => [
  { key: 'data', label: 'Datos y costos' },
  { key: 'tariff', label: isMiamiMatrix.value ? 'Costos Miami' : 'Costos y ventas' },
  ...(!isMiamiMatrix.value ? [{ key: 'fob', label: 'Ventas FOB por país' }] : []),
  ...(selectedId.value ? [{ key: 'quotes', label: 'QUOs vinculadas' }] : []),
])
watch(editorTabs, (tabs) => {
  if (!tabs.some((tab) => tab.key === editorTab.value)) editorTab.value = 'data'
})

function newConsolidation() {
  if (!canCreateConsolidation.value) {
    toastStore.warning('Permiso requerido', 'Necesita el scope pricing.own-lcl-consolidation.create para crear consolidados propios.')
    return
  }
  resetForm()
  editorTab.value = 'data'
  editorOpen.value = true
  void loadDraftPricingLines()
}

async function loadDraftPricingLines() {
  const request = ++pricingLinesRequest
  const pol = option(pols.value, form.polId)
  const matrix = formMatrixType.value
  pricingLinesLoading.value = true
  pricingLinesError.value = ''
  pricingLines.value = []
  try {
    const lines = await OwnLclConsolidationService.previewPricingLines({
      polCode: pol?.code || pol?.value || (matrix === 'Miami' ? 'MIA' : null),
      polName: pol?.label || null,
    })
    if (request !== pricingLinesRequest) return
    if (!lines.length) throw new Error('El backend no devolvió líneas del tarifario.')
    pricingLines.value = lines
    const transshipment = lines.find((line) => line.lineKey === 'CA_TRANSSHIPMENT')
    if (transshipment) transshipment.costUnit = previewDestinationPerCbm.value + 9
  } catch (error) {
    if (request !== pricingLinesRequest) return
    pricingLinesError.value = 'No fue posible cargar el tarifario del backend.'
    toastStore.backendError(error, pricingLinesError.value)
  } finally {
    if (request === pricingLinesRequest) pricingLinesLoading.value = false
  }
}

async function loadScenarios(id: string) {
  try {
    scenarioLoading.value = true
    scenarioMatrix.value = await OwnLclConsolidationService.getFobScenarios(id)
  } catch (error) {
    scenarioMatrix.value = null
    toastStore.backendError(error, 'No fue posible cargar los escenarios FOB del consolidado.')
  } finally {
    scenarioLoading.value = false
  }
}

async function openRow(row: OwnLclTableRow, mode: 'view' | 'edit') {
  ++pricingLinesRequest
  ++previewRequest
  pricingLinesLoading.value = false
  previewLoading.value = false
  pricingLinesError.value = ''
  previewError.value = ''
  lastAutomaticDestinationTotal = null
  pricingLines.value = []
  hydratingPricingEditor.value = true
  selectedId.value = row.id
  if (canViewLinkedQuotes.value) void loadLinkedQuotes(row.id)
  readOnly.value = mode === 'view' || !canUpdateConsolidation.value
  editorTab.value = 'data'
  editorOpen.value = true
  profilePreview.value = null
  scenarioMatrix.value = null
  Object.assign(form, {
    name: row.name ?? '',
    consolidationNumber: row.consolidationNumber,
    booking: row.booking ?? '',
    etd: row.etd ?? '',
    scheduleCutoff: row.scheduleCutoff ?? '',
    expectedScheduleVersion: row.scheduleVersion ?? null,
    carrierId: row.carrierId ?? '',
    containerId: row.containerId ?? '',
    polId: row.polId ?? '',
    panamaArrivalPortCode: '',
    oceanFreight: row.oceanFreight,
    maximumCbm: row.maximumCbm,
    carrierDestinationCostTotal: row.carrierDestinationCostTotal,
    panamaToCostaRicaCost: row.panamaToCostaRicaCost,
    bunkerCost: row.bunkerCost,
    costaRicaTransferBaseCbm: row.costaRicaTransferBaseCbm || 95,
    freightProfitPerCbm: Number(row.freightProfitPerCbm ?? 5.69),
    includeEmptyReturn: true,
  })
  try {
    const scenarioTask = matrixTypeForRow(row) === 'Miami'
      ? Promise.resolve()
      : loadScenarios(row.id)
    const [automation, storedPricingLines] = await Promise.all([
      OwnLclConsolidationService.getAutomation(row.id),
      OwnLclConsolidationService.getPricingLines(row.id),
      scenarioTask,
    ])
    selectedAutomation.value = automation
    pricingLines.value = storedPricingLines
    form.panamaArrivalPortCode = automation.panamaArrivalPortCode ?? ''
    form.includeEmptyReturn = automation.includeEmptyReturn
  } catch (error) {
    selectedAutomation.value = null
    pricingLinesError.value = 'No fue posible cargar el tarifario guardado.'
    toastStore.backendError(error, 'No fue posible cargar el detalle automático del consolidado.')
  } finally {
    hydratingPricingEditor.value = false
  }
}
function handleRowClick(row: OwnLclTableRow) {
  void openRow(row, 'view')
}

async function persistConsolidationName(id: string, name: string, showToast = false) {
  if (!canUpdateConsolidation.value) return
  const normalizedName = name.trim()
  if (!id || !normalizedName) return

  renameSaving.value = true
  renameQueue = renameQueue
    .catch(() => undefined)
    .then(async () => {
      const renamed = await OwnLclConsolidationService.rename(id, normalizedName)
      const row = rows.value.find((item) => item.id === id)
      if (row) {
        // A rename may advance the schedule revision; never silently accept an
        // unrelated concurrent change to the dates.
        if (selectedId.value === id && form.expectedScheduleVersion === row.scheduleVersion
            && renamed.scheduleVersion <= (row.scheduleVersion ?? 0) + 1
            && renamed.etd === row.etd && renamed.scheduleCutoff === (row.scheduleCutoff ?? null)) {
          form.expectedScheduleVersion = renamed.scheduleVersion
        }
        row.name = renamed.name
        row.scheduleVersion = renamed.scheduleVersion
        row.scheduleCutoff = renamed.scheduleCutoff
        row.etd = renamed.etd
      }

      // No sobrescribir lo que el usuario sigue escribiendo mientras una petición anterior termina.
      if (selectedId.value === id && form.name.trim() === normalizedName) {
        form.name = renamed.name
      }

      if (showToast) {
        toastStore.success('Nombre actualizado', `El consolidado ahora se llama "${renamed.name}".`)
      }
    })

  try {
    await renameQueue
  } finally {
    renameSaving.value = false
  }
}

async function saveConsolidationName() {
  if (!selectedId.value || readOnly.value || !canUpdateConsolidation.value) return

  const name = form.name.trim()
  if (!name) {
    form.name = selected.value?.name ?? ''
    toastStore.warning('Nombre requerido', 'El consolidado debe tener un nombre.')
    return
  }

  if (name === selected.value?.name) return

  try {
    await persistConsolidationName(selectedId.value, name, true)
  } catch (error) {
    toastStore.backendError(error, 'No fue posible cambiar el nombre del consolidado.')
  }
}

watch(() => form.name, () => {
  if (hydratingPricingEditor.value || readOnly.value || !canUpdateConsolidation.value || !selectedId.value) return
  if (form.name.trim() === selected.value?.name) return

  if (renameTimer) clearTimeout(renameTimer)
  renameTimer = setTimeout(() => {
    renameTimer = null
    void saveConsolidationName()
  }, 650)
})

async function previewProfile() {
  const request = ++previewRequest
  previewError.value = ''
  previewLoading.value = false
  if (isMiamiMatrix.value) {
    profilePreview.value = null
    return
  }
  const carrier = option(carriers.value, form.carrierId)
  if (!carrier || !form.panamaArrivalPortCode) {
    profilePreview.value = null
    return
  }
  try {
    previewLoading.value = true
    const container = option(containers.value, form.containerId)
    const pol = option(pols.value, form.polId)
    const arrivalPoe = poePorts.value.find((item) => (item.code || item.value) === form.panamaArrivalPortCode)
    const profile = await OwnLclConsolidationService.previewDestinationCosts({
      carrierId: carrier.id,
      polId: pol?.id ?? null,
      poeId: arrivalPoe?.id ?? null,
      containerTypeId: container?.id ?? null,
      carrierCode: carrier.code || carrier.value,
      carrierName: carrier.label,
      arrivalPortCode: form.panamaArrivalPortCode,
      maximumCbm: Math.max(Number(form.maximumCbm || 50), 0.01),
      includeEmptyReturn: form.includeEmptyReturn,
      containerCode: container?.code || container?.value || null,
      bunkerCost: Math.max(Number(form.bunkerCost || 0), 0),
    })
    if (request !== previewRequest) return
    profilePreview.value = profile
    if (!selectedId.value && (form.carrierDestinationCostTotal === 0
        || form.carrierDestinationCostTotal === lastAutomaticDestinationTotal)) {
      form.carrierDestinationCostTotal = profile.totalCost
    }
    lastAutomaticDestinationTotal = profile.totalCost
  } catch (error) {
    if (request !== previewRequest) return
    profilePreview.value = null
    previewError.value = 'No se pudieron consultar los cargos de destino de la matriz.'
    toastStore.backendError(error, previewError.value)
  } finally {
    if (request === previewRequest) previewLoading.value = false
  }
}

watch(() => [form.carrierId, form.containerId, form.panamaArrivalPortCode, form.maximumCbm, form.bunkerCost, form.includeEmptyReturn, form.polId], () => {
  if (!readOnly.value) void previewProfile()
})

watch(formMatrixType, (matrix, previous) => {
  if (hydratingPricingEditor.value || matrix === previous) return
  void loadDraftPricingLines()
  scenarioMatrix.value = null
  profilePreview.value = null

  if (matrix === 'Miami') {
    form.carrierDestinationCostTotal = 0
    form.panamaToCostaRicaCost = 0
    form.bunkerCost = 0
    form.costaRicaTransferBaseCbm = Math.max(Number(form.maximumCbm || 50), 0.01)
    form.includeEmptyReturn = false
  } else {
    form.panamaToCostaRicaCost = 2140
    form.bunkerCost = 476
    form.costaRicaTransferBaseCbm = 95
    form.includeEmptyReturn = true
  }
})

const effectiveProfile = computed(() => profilePreview.value ?? selectedAutomation.value?.destinationProfile ?? null)
const previewDestinationTotal = computed(() => Number(form.carrierDestinationCostTotal ?? effectiveProfile.value?.totalCost ?? selected.value?.carrierDestinationCostTotal ?? 0))
const previewDestinationPerCbm = computed(() => previewDestinationTotal.value / Math.max(Number(form.maximumCbm || 50), 0.01))
const previewOceanPerCbm = computed(() => Number(form.oceanFreight || 0) / Math.max(Number(form.maximumCbm || 50), 0.01))
const previewTransfer = computed(() => Number(form.panamaToCostaRicaCost ?? selected.value?.panamaToCostaRicaCost ?? 2140))
const previewBunker = computed(() => Number(form.bunkerCost ?? effectiveProfile.value?.costaRicaTransfer.bunker ?? selected.value?.bunkerCost ?? 476))
const previewTransferBase = computed(() => Number(form.costaRicaTransferBaseCbm || selected.value?.costaRicaTransferBaseCbm || 95))
const previewCrTransferPerCbm = computed(() => (previewTransfer.value + previewBunker.value) / Math.max(previewTransferBase.value, 0.01))
const previewMiamiCbmCost = computed(() => pricingLines.value
  .filter((line) => line.scope === 'MIA' && normalize(line.chargeBasis).includes('cbm'))
  .reduce((total, line) => total + Math.max(Number(line.costUnit || 0), 0), 0))
const previewMiamiCbmSale = computed(() => pricingLines.value
  .filter((line) => line.scope === 'MIA' && normalize(line.chargeBasis).includes('cbm'))
  .reduce((total, line) => total + Math.max(Number(line.saleUnit || 0), 0), 0))
const previewMiamiHblCost = computed(() => pricingLines.value
  .filter((line) => line.scope === 'MIA' && !normalize(line.chargeBasis).includes('cbm'))
  .reduce((total, line) => total + Math.max(Number(line.costUnit || 0), 0), 0))
const previewMiamiHblSale = computed(() => pricingLines.value
  .filter((line) => line.scope === 'MIA' && !normalize(line.chargeBasis).includes('cbm'))
  .reduce((total, line) => total + Math.max(Number(line.saleUnit || 0), 0), 0))
const previewMiamiOceanPerCft = computed(() => previewOceanPerCbm.value / MIAMI_CFT_PER_CBM)
const previewMiamiVariableCostPerCft = computed(() => (previewOceanPerCbm.value + previewMiamiCbmCost.value) / MIAMI_CFT_PER_CBM)

watch(previewDestinationPerCbm, (value) => {
  if (hydratingPricingEditor.value || readOnly.value) return
  const transshipment = pricingLines.value.find((line) => line.lineKey === 'CA_TRANSSHIPMENT')
  if (!transshipment) return
  transshipment.costUnit = Math.max(Number(value || 0), 0) + 9
}, { flush: 'sync' })

function buildPayload() {
  const carrier = option(carriers.value, form.carrierId)
  const container = option(containers.value, form.containerId)
  const pol = option(pols.value, form.polId)
  const arrivalPoe = poePorts.value.find((item) => (item.code || item.value) === form.panamaArrivalPortCode) ?? null
  return {
    name: form.name.trim() || null,
    consolidationNumber: form.consolidationNumber && form.consolidationNumber > 0 ? Math.trunc(form.consolidationNumber) : null,
    booking: form.booking.trim() || null,
    etd: form.etd || null,
    scheduleCutoff: form.scheduleCutoff || null,
    expectedScheduleVersion: form.expectedScheduleVersion,
    carrierId: carrier?.id ?? null,
    carrierName: carrier?.label ?? null,
    carrierCode: carrier?.code || carrier?.value || '',
    containerId: container?.id ?? null,
    containerName: container?.label ?? null,
    containerCode: container?.code || container?.value || '',
    polId: pol?.id ?? null,
    polName: pol?.label ?? null,
    polCode: pol?.code || pol?.value || '',
    oceanFreight: Number(form.oceanFreight || 0),
    maximumCbm: Number(form.maximumCbm || 50),
    panamaArrivalPortId: arrivalPoe?.id ?? null,
    panamaArrivalPortName: arrivalPoe?.label ?? null,
    panamaArrivalPortCode: form.panamaArrivalPortCode,
    includeEmptyReturn: form.includeEmptyReturn,
    bunkerCost: Math.max(Number(form.bunkerCost || 0), 0),
    freightProfitPerCbm: Math.max(Number(form.freightProfitPerCbm ?? 5.69), 0),
  }
}

function buildCostOverrides() {
  const maximumCbm = Math.max(Number(form.maximumCbm || 50), 0.01)
  if (isMiamiMatrix.value) {
    return {
      oceanFreight: Math.max(Number(form.oceanFreight || 0), 0),
      maximumCbm,
      carrierDestinationCostTotal: 0,
      panamaToCostaRicaCost: 0,
      bunkerCost: 0,
      costaRicaTransferBaseCbm: maximumCbm,
    }
  }

  return {
    oceanFreight: Math.max(Number(form.oceanFreight || 0), 0),
    maximumCbm,
    carrierDestinationCostTotal: Math.max(Number(form.carrierDestinationCostTotal || 0), 0),
    panamaToCostaRicaCost: Math.max(Number(form.panamaToCostaRicaCost || 0), 0),
    bunkerCost: Math.max(Number(form.bunkerCost || 0), 0),
    costaRicaTransferBaseCbm: Math.max(Number(form.costaRicaTransferBaseCbm || 95), 0.01),
  }
}

function buildPricingLinesPayload() {
  return {
    rows: pricingLines.value.map((line) => ({
      lineKey: line.lineKey,
      costUnit: line.lineKey === 'PA_DESTINATION_CHARGE'
        ? Math.max(previewDestinationPerCbm.value, 0)
        : Math.max(Number(line.costUnit || 0), 0),
      saleUnit: Math.max(Number(line.saleUnit || 0), 0),
      calculationBaseCbm: isCentralAmericaInlandLine(line.lineKey)
        ? Math.max(Number(line.calculationBaseCbm || 0), 0.01)
        : null,
    })),
  }
}

async function savePricingLineRows(showToast = true) {
  if (!selectedId.value || !canUpdateConsolidation.value || readOnly.value) return
  pricingLineSaving.value = true
  try {
    await OwnLclConsolidationService.savePricingLines(selectedId.value, buildPricingLinesPayload())
    pricingLines.value = await OwnLclConsolidationService.getPricingLines(selectedId.value)
    if (showToast) toastStore.success('Tarifario guardado', 'Los costos y ventas por línea quedaron asociados únicamente a este consolidado.')
  } catch (error) {
    toastStore.backendError(error, 'No fue posible guardar los costos y ventas del consolidado.')
  } finally {
    pricingLineSaving.value = false
  }
}

async function saveScenarioRows(showToast = true) {
  if (isMiamiMatrix.value || !selectedId.value || !scenarioMatrix.value || !canUpdateConsolidation.value || readOnly.value) return
  scenarioSaving.value = true
  try {
    await OwnLclConsolidationService.saveFobScenarios(selectedId.value, {
      rows: scenarioMatrix.value.countries.flatMap((country) => country.ports.map((port) => ({
        destinationCode: country.destinationCode,
        polCode: port.polCode,
        salePerCbm: Math.max(Number(port.costPerCbm || 0), 0)
          + Math.max(Number(form.freightProfitPerCbm || 0), 0),
      }))),
    })
    if (showToast) toastStore.success('Escenarios guardados', 'Las ventas FOB por país y puerto quedaron asociadas a este consolidado.')
    await loadScenarios(selectedId.value)
  } catch (error) {
    toastStore.backendError(error, 'No fue posible guardar los escenarios FOB.')
  } finally {
    scenarioSaving.value = false
  }
}

async function save() {
  if (readOnly.value) return
  const requiredScope = selectedId.value
    ? PRICING_SCOPES.ownLclConsolidations.update
    : PRICING_SCOPES.ownLclConsolidations.create
  if (!authStore.hasScope(requiredScope)) {
    toastStore.warning('Permiso requerido', 'No tiene autorización para guardar esta operación sobre consolidados LCL propios.')
    return
  }

  if (renameTimer) {
    clearTimeout(renameTimer)
    renameTimer = null
  }

  const desiredName = form.name.trim()
  if (!desiredName) {
    toastStore.warning('Nombre requerido', 'El consolidado debe tener un nombre.')
    return
  }

  if (pricingLinesLoading.value || pricingLinesError.value || !pricingLines.value.length) {
    toastStore.warning('Tarifario no disponible', 'Cargue las líneas del backend antes de guardar.')
    return
  }
  if (!isMiamiMatrix.value && (previewLoading.value || previewError.value)) {
    toastStore.warning('Costos de destino no verificados', 'Revise la referencia automática antes de guardar.')
    return
  }
  const body = buildPayload()
  if (body.scheduleCutoff && body.etd && body.scheduleCutoff > body.etd) {
    toastStore.warning('Fecha de corte inválida', 'La fecha de corte no puede ser posterior al ETD.')
    return
  }
  if (!body.booking || !body.etd || !body.carrierCode || !body.panamaArrivalPortCode || !body.polCode || !body.containerCode || body.oceanFreight <= 0) {
    toastStore.warning('Datos incompletos', 'Ingrese booking y ETD; seleccione naviera, POE, POL y equipo; e indique el flete marítimo.')
    return
  }
  const wasNew = !selectedId.value
  try {
    saving.value = true
    let targetId = selectedId.value
    if (targetId) {
      await OwnLclConsolidationService.update(targetId, body)
    } else {
      const created = await OwnLclConsolidationService.create(body)
      targetId = created.id
      selectedId.value = created.id
    }

    if (canUpdateConsolidation.value) {
      await OwnLclConsolidationService.saveCostOverrides(targetId, buildCostOverrides())
      await OwnLclConsolidationService.savePricingLines(targetId, buildPricingLinesPayload())
    }
    // Changing POL invalidates the previous origin scenarios; reload them after saving.
    if (!wasNew && selected.value?.polId === form.polId && scenarioMatrix.value)
      await saveScenarioRows(false)

    // El nombre se guarda por un endpoint dedicado y se ejecuta al final.
    // Así "Guardar consolidado" nunca puede restaurar el nombre anterior.
    if (canUpdateConsolidation.value)
      await persistConsolidationName(targetId, desiredName, false)

    toastStore.success(
      wasNew ? 'Consolidado creado' : 'Consolidado actualizado',
      wasNew
        ? (isMiamiMatrix.value
            ? 'El consolidado fue creado con su matriz Miami independiente y sus costos/ventas por proyecto.'
            : 'El consolidado fue creado con sus costos y ventas por línea. La matriz FOB queda disponible para ajustar la venta por país y puerto.')
        : 'Los costos, ventas, nombre y número quedaron guardados a nivel del consolidado y se reutilizarán en las próximas cotizaciones.',
    )

    await load()
    const row = rows.value.find((item) => item.id === targetId)
    if (row) await openRow(row, wasNew ? 'edit' : 'view')
  } catch (error) {
    toastStore.backendError(error, 'No fue posible guardar el consolidado.')
  } finally {
    saving.value = false
  }
}

function closeEditor() {
  if (editorBusy.value) return
  if (renameTimer) {
    clearTimeout(renameTimer)
    renameTimer = null
  }
  editorOpen.value = false
  ++linkedQuotesRequest
  linkedQuotes.value = []
  linkedQuotesLoading.value = false
  linkedQuotesError.value = ''
  selectedAutomation.value = null
  profilePreview.value = null
  scenarioMatrix.value = null
  ++pricingLinesRequest
  ++previewRequest
  pricingLines.value = []
  pricingLinesLoading.value = false
  previewLoading.value = false
  pricingLinesError.value = ''
  previewError.value = ''
}

async function refreshScheduleRows() {
  const data = await OwnLclConsolidationService.browse()
  rows.value = data.map(row => ({ ...row })) as OwnLclTableRow[]
  if (readOnly.value && selected.value) {
    form.etd = selected.value.etd ?? ''
    form.scheduleCutoff = selected.value.scheduleCutoff ?? ''
    form.expectedScheduleVersion = selected.value.scheduleVersion ?? null
  }
}
useRealtimeListRefresh({ prefixes: ['/api/pricing/rates', '/api/pricing'],
  refresh: refreshScheduleRows, isEditing: () => editorOpen.value && !readOnly.value })
onMounted(load)
</script>

<template>
  <div class="space-y-5">
    <DhPageHeader
      title="Consolidados propios LCL"
      description="Administre costos y ventas por consolidado. Las cotizaciones LCL consumen estos valores sin modificar el maestro global."
    />

    <section class="rounded-[28px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5 shadow-[var(--dh-shadow-sm)] backdrop-blur-2xl">
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div class="min-w-0 flex-1 lg:max-w-xl">
          <DhSearchInput v-model="search" placeholder="Buscar consolidado, booking, naviera, POL, equipo..." />
        </div>
        <DhSelect
          v-model="statusFilter"
          class="lg:w-52"
          :options="[
            { label: 'Todos los estados', value: '' },
            { label: 'Draft', value: 'Draft' },
            { label: 'Open', value: 'Open' },
            { label: 'Closed', value: 'Closed' },
          ]"
        />
        <div class="flex gap-2 lg:ml-auto">
          <DhButton label="Actualizar" :icon="RefreshCcw" variant="secondary" :loading="loading" @click="load" />
          <DhButton v-if="canCreateConsolidation" label="Crear consolidado" :icon="Plus" @click="newConsolidation" />
        </div>
      </div>

      <div class="mt-4">
        <DhDataTable
          :columns="columns"
          :rows="filteredRows"
          :loading="loading"
          empty-text="No hay consolidados propios que coincidan con la búsqueda."
          @row-click="handleRowClick"
        >
          <template #cell-consolidation="{ row }">
            <div class="min-w-0">
              <p class="font-black text-[var(--dh-text)]">{{ row.name }}</p>
              <p class="mt-0.5 truncate text-[11px] font-semibold text-[var(--dh-text-muted)]">#{{ row.consolidationNumber }} · {{ row.matrixVersion }} · Matriz {{ matrixTypeForRow(row) }}</p>
              <p class="mt-1 text-[11px] font-bold text-[var(--dh-primary)]">Abrir consolidado y ver QUOs vinculadas</p>
            </div>
          </template>
          <template #cell-route="{ row }">
            <div class="min-w-0">
              <p class="font-bold text-[var(--dh-text)]">{{ row.polName || row.polCode }} → {{ row.poeName || row.poeCode || 'POE pendiente' }}<span v-if="row.podName || row.podCode"> → {{ row.podName || row.podCode }}</span></p>
              <p class="mt-0.5 truncate text-xs text-[var(--dh-text-muted)]">{{ row.carrierName || row.carrierCode || 'Naviera pendiente' }} · {{ row.booking || 'Sin booking' }} · {{ row.containerCode || row.containerName || 'Sin equipo' }}</p>
            </div>
          </template>
          <template #cell-scheduleCutoff="{ row }"><span class="font-bold">{{ row.scheduleCutoff || '—' }}</span></template>
          <template #cell-etd="{ row }"><span class="font-bold">{{ row.etd || '—' }}</span></template>
          <template #cell-capacity="{ row }">
            <div class="text-right">
              <p class="font-black">{{ decimal(row.remainingCbm) }} CBM disponibles</p>
              <p class="text-[11px] text-[var(--dh-text-muted)]">{{ decimal(row.approvedCbm) }} aprobados / {{ decimal(row.maximumCbm) }} totales</p>
              <DhBadge v-if="row.capacityReached" class="mt-1" label="Capacidad agotada" variant="warning" />
            </div>
          </template>
          <template #cell-ocean="{ row }"><span class="font-black">USD {{ money(row.oceanFreight) }}</span></template>
          <template #cell-destination="{ row }">
            <div v-if="matrixTypeForRow(row) === 'Miami'" class="text-right">
              <p class="font-black">Matriz Miami</p>
              <p class="text-[11px] text-[var(--dh-text-muted)]">Cargos por proyecto</p>
            </div>
            <div v-else class="text-right">
              <p class="font-black">USD {{ money(row.carrierDestinationCostTotal) }}</p>
              <p class="text-[11px] text-[var(--dh-text-muted)]">{{ money(destinationPerCbm(row)) }}/CBM</p>
            </div>
          </template>
          <template #cell-costPerCbm="{ row }">
            <div class="text-right">
              <p class="font-black text-[var(--dh-primary)]">USD {{ money(matrixTypeForRow(row) === 'Miami' ? oceanPerCbm(row) : baseCostPerCbm(row)) }}</p>
              <p class="text-[11px] text-[var(--dh-text-muted)]">{{ matrixTypeForRow(row) === 'Miami' ? 'Ocean / CBM' : `CR +${money(crTransferPerCbm(row))}/CBM` }}</p>
            </div>
          </template>
          <template #cell-status="{ row }"><DhBadge :label="row.status" :variant="row.status === 'Open' ? 'success' : 'neutral'" /></template>
          <template #cell-actions="{ row }">
            <div class="flex justify-end gap-1" @click.stop>
              <DhButton :icon="Eye" variant="ghost" size="sm" aria-label="Ver consolidado" @click="openRow(row, 'view')" />
              <DhButton v-if="canUpdateConsolidation" :icon="Edit3" variant="ghost" size="sm" aria-label="Editar consolidado" @click="openRow(row, 'edit')" />
            </div>
          </template>
        </DhDataTable>
      </div>
    </section>

    <DhDrawer :open="editorOpen" :title="selectedId ? (readOnly ? 'Ver consolidado' : 'Editar consolidado') : 'Crear consolidado'" size="xl" @close="closeEditor">
      <div class="space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <Ship class="h-5 w-5 text-[var(--dh-primary)]" />
            <h2 class="text-lg font-black">{{ form.name || selected?.name || 'Nuevo consolidado propio' }}</h2>
            <DhBadge :label="isSinglePolMatrix ? 'POL único' : `Matriz ${formMatrixType}`" :variant="isMiamiMatrix ? 'warning' : 'neutral'" />
            <DhBadge v-if="readOnly" label="Solo lectura" variant="neutral" />
          </div>
          <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Los cambios de costo y venta quedan ligados únicamente a este consolidado.</p>
        </div>
      </div>
      <div class="sticky top-0 z-10 bg-[var(--dh-bg)] py-1">
        <DhTabs v-model="editorTab" :items="editorTabs" aria-label="Secciones del consolidado" />
      </div>


      <section v-if="selectedId" v-show="editorTab === 'quotes'" class="rounded-[24px] border border-[var(--dh-border)] bg-black/[0.018] p-4 dark:bg-white/[0.025]" aria-label="Cotizaciones vinculadas">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-sm font-black text-[var(--dh-text)]">QUOs vinculadas a este consolidado</h3>
            <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Cotizaciones creadas con este consolidado, incluso las que siguen en borrador.</p>
          </div>
          <div class="flex items-center gap-2">
            <DhBadge v-if="canViewLinkedQuotes && !linkedQuotesLoading && !linkedQuotesError" :label="linkedQuotes.length + ' QUOs'" variant="neutral" />
            <DhButton v-if="canViewLinkedQuotes" label="Actualizar QUOs" :icon="RefreshCcw" size="sm" variant="secondary" :loading="linkedQuotesLoading" @click="loadLinkedQuotes(selectedId)" />
          </div>
        </div>
        <p v-if="!canViewLinkedQuotes" class="mt-4 text-sm text-[var(--dh-text-muted)]">Se requiere el permiso de consulta de consolidados LCL propios.</p>
        <p v-else-if="linkedQuotesLoading" class="mt-4 text-sm text-[var(--dh-text-muted)]" role="status">Consultando QUOs vinculadas...</p>
        <p v-else-if="linkedQuotesError" class="mt-4 text-sm text-rose-500" role="alert">{{ linkedQuotesError }} Utilice «Actualizar QUOs» para reintentar.</p>
        <p v-else-if="linkedQuotes.length === 0" class="mt-4 rounded-xl border border-dashed border-[var(--dh-border)] p-4 text-sm text-[var(--dh-text-muted)]">No hay cotizaciones con una vinculación registrada a este consolidado.</p>
        <div v-else class="mt-4 divide-y divide-[var(--dh-border)] overflow-hidden rounded-xl border border-[var(--dh-border)]">
          <div v-for="quote in linkedQuotes" :key="quote.id" class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div class="min-w-0">
              <p class="text-sm font-black text-[var(--dh-text)]">{{ quote.quoNumber }}</p>
              <p class="mt-0.5 text-xs text-[var(--dh-text-muted)]">{{ quote.clientName || 'Cliente no indicado' }} · {{ new Date(quote.createdAtUtc).toLocaleDateString('es-CR') }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-3 sm:gap-4">
              <div class="min-w-[128px] sm:text-right" aria-label="Volumen de la cotización">
                <p v-if="quote.billableCbm > 0" class="text-sm font-black text-[var(--dh-primary)]">{{ decimal(quote.billableCbm) }} CBM cobrables</p>
                <p v-else class="text-xs font-semibold text-[var(--dh-text-muted)]">CBM por confirmar</p>
                <p class="text-[11px] text-[var(--dh-text-muted)]">{{ quote.physicalCbm > 0 ? `Físicos: ${decimal(quote.physicalCbm)} CBM` : 'CBM físicos no registrados' }}</p>
              </div>
              <DhBadge :label="quoteStatusLabel(quote.status)" :variant="quote.status === 'AcceptedByClient' ? 'success' : 'neutral'" />
              <DhButton v-if="canOpenLinkedQuote" label="Ver QUO" :icon="ExternalLink" size="sm" variant="secondary" @click="openLinkedQuote(quote)" />
            </div>
          </div>
        </div>
      </section>

      <div v-show="editorTab === 'data'" class="space-y-4">
        <div class="space-y-4">
          <section class="rounded-[24px] border border-[var(--dh-border)] bg-black/[0.018] p-4 dark:bg-white/[0.025]">
            <p class="mb-4 text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Datos del proyecto y costos</p>
            <div class="grid gap-3 sm:grid-cols-2">
              <DhInput v-model="form.name" label="Nombre del consolidado" placeholder="Ej. Consolidado China 1 / Miami 1" :disabled="readOnly" />
              <DhInput v-model.number="form.consolidationNumber" type="number" min="1" step="1" label="Número del consolidado" placeholder="Automático si se deja vacío" :disabled="readOnly" />
              <DhInput v-model="form.booking" label="Booking" placeholder="Booking de naviera" :disabled="readOnly" />
              <DhInput v-model="form.scheduleCutoff" type="date" label="Fecha de corte" :max="form.etd || undefined" :disabled="readOnly" />
              <DhInput v-model="form.etd" type="date" label="ETD" :min="form.scheduleCutoff || undefined" :disabled="readOnly" />
              <DhSelect v-model="form.carrierId" label="Naviera" :disabled="readOnly" :options="[{ label: 'Seleccione', value: '' }, ...carriers.map((x) => ({ label: x.label, value: x.id }))]" />
              <PricingLocationSearchSelect v-model="form.polId" label="Origen (POL)" placeholder="Buscar puerto de origen" search-placeholder="Buscar ciudad, puerto o código…" terminal-type="CY" :disabled="readOnly" :options="polLocationOptions" />
              <PricingLocationSearchSelect v-model="form.panamaArrivalPortCode" label="Puerto de llegada naviera (POE)" placeholder="Buscar POE" search-placeholder="Buscar cualquier POE activo…" terminal-type="CY" :disabled="readOnly" :options="poeLocationOptions" />
              <div class="sm:col-span-2"><PricingContainerSelector v-model="form.containerId" transport="maritime" :disabled="readOnly" /></div>
              <DhInput v-model.number="form.oceanFreight" type="number" min="0" step="0.01" label="Ocean Freight USD" :disabled="readOnly" />
              <DhInput v-model.number="form.maximumCbm" type="number" min="0.01" step="0.01" label="Capacidad máxima CBM" :disabled="readOnly" />
              <DhInput v-if="!isMiamiMatrix" v-model.number="form.carrierDestinationCostTotal" type="number" min="0" step="0.01" label="Costos destino USD" :disabled="readOnly" />
              <DhInput v-if="!isMiamiMatrix" v-model.number="form.bunkerCost" type="number" min="0" step="0.01" label="Bunker Panamá → Costa Rica USD" :disabled="readOnly" />
              <DhInput v-if="!isMiamiMatrix" v-model.number="form.panamaToCostaRicaCost" type="number" min="0" step="0.01" label="Flete Terrestre Panamá → Costa Rica USD" :disabled="readOnly" />
              <DhInput v-if="!isMiamiMatrix" v-model.number="form.costaRicaTransferBaseCbm" type="number" min="0.01" step="0.01" label="Base CBM flete terrestre" :disabled="readOnly" />
              <DhInput v-model.number="form.freightProfitPerCbm" type="number" min="0" step="0.01" label="Utilidad flete / CBM USD" :disabled="readOnly" />
              <div v-if="!isMiamiMatrix" class="flex items-end pb-1"><DhCheckbox v-model="form.includeEmptyReturn" label="Incluir retiro de vacío" :disabled="readOnly" /></div>
            </div>
          </section>

          <section v-if="!isMiamiMatrix" class="rounded-[24px] border border-[var(--dh-border)] bg-black/[0.018] p-4 dark:bg-white/[0.025]">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Referencia automática de destino</p>
                <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Naviera + POE consultan la Matriz de costos como referencia. El valor final puede ajustarse arriba para este consolidado.</p>
              </div>
              <span class="rounded-full border border-[var(--dh-primary)]/30 bg-[var(--dh-primary)]/5 px-3 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-primary)]">editable por consolidado</span>
            </div>
            <div v-if="previewLoading" class="mt-4 text-sm font-bold text-[var(--dh-text-muted)]">Resolviendo costos...</div>
            <div v-else-if="previewError" class="mt-4 flex items-center gap-3 text-sm text-[var(--dh-text)]">
              <span>{{ previewError }}</span>
              <DhButton label="Reintentar" variant="secondary" @click="previewProfile()" />
            </div>
            <div v-else-if="effectiveProfile" class="mt-4 space-y-2">
              <p v-if="effectiveProfile.version === 'MATRIX-APPROVED-REFERENCE'" class="text-xs font-semibold text-[var(--dh-text-muted)]">Referencia autorizada Maersk / Balboa: la matriz activa está incompleta. Los cuatro cargos se cargaron desde la referencia aprobada.</p>
              <div class="rounded-2xl border border-[var(--dh-primary)]/25 bg-[var(--dh-primary)]/5 px-4 py-3">
                <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-primary)]">POD final</p>
                <p class="mt-1 text-sm font-black text-[var(--dh-text)]">{{ effectiveProfile.finalRatePointName }} <span v-if="effectiveProfile.finalRatePointCode" class="text-[var(--dh-text-muted)]">({{ effectiveProfile.finalRatePointCode }})</span></p>
              </div>
              <div v-if="effectiveProfile.charges.length === 0" class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-4 py-3 text-xs font-semibold text-[var(--dh-text-muted)]">No hay cargos LCL/Any aplicables para esta naviera + POE. La referencia automática es USD 0.00.</div>
              <div v-for="charge in effectiveProfile.charges" :key="charge.code" class="flex items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-4 py-3">
                <div><p class="text-sm font-bold">{{ charge.name }}</p><p class="mt-0.5 text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">{{ charge.basis }}<span v-if="charge.optional"> · opcional</span></p></div>
                <p class="font-black">USD {{ money(charge.included ? charge.amount : 0) }}</p>
              </div>
            </div>
            <div v-else class="mt-4 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-4 py-3 text-xs font-semibold text-[var(--dh-text-muted)]">Seleccione naviera + POE para consultar la Matriz de costos.</div>
          </section>

        </div>
        <div class="space-y-4">
          <section class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-input)] p-5 shadow-[var(--dh-shadow-sm)] backdrop-blur-xl">
            <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Costo del consolidado</p>
            <div v-if="isMiamiMatrix" class="mt-4 grid gap-3 sm:grid-cols-2">
              <div class="rounded-2xl border border-[var(--dh-border)] p-4"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Ocean</p><p class="mt-1 text-xl font-black">USD {{ money(previewOceanPerCbm) }} / CBM</p><p class="mt-1 text-[11px] text-[var(--dh-text-muted)]">USD {{ money(previewMiamiOceanPerCft) }} / CFT</p></div>
              <div class="rounded-2xl border border-[var(--dh-border)] p-4"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Ocean + cargos variables Miami</p><p class="mt-1 text-xl font-black">USD {{ money(previewOceanPerCbm + previewMiamiCbmCost) }} / CBM</p><p class="mt-1 text-[11px] text-[var(--dh-text-muted)]">USD {{ money(previewMiamiVariableCostPerCft) }} / CFT</p></div>
              <div class="rounded-2xl border border-[var(--dh-border)] p-4 sm:col-span-2"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Costos por HBL / embarque</p><p class="mt-1 text-xl font-black">USD {{ money(previewMiamiHblCost) }}</p><p class="mt-1 text-[11px] text-[var(--dh-text-muted)]">La venta se resuelve por tarifa comercial A/B/C/D/NVOCC/LITTLE.</p></div>
            </div>
            <div v-else class="mt-4 grid gap-3 sm:grid-cols-2">
              <div class="rounded-2xl border border-[var(--dh-border)] p-4"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Ocean / CBM</p><p class="mt-1 text-xl font-black">USD {{ money(previewOceanPerCbm) }}</p></div>
              <div class="rounded-2xl border border-[var(--dh-border)] p-4"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Destino / CBM</p><p class="mt-1 text-xl font-black">USD {{ money(previewDestinationPerCbm) }}</p></div>
              <div class="rounded-2xl border border-[var(--dh-border)] p-4"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Base Panamá / CBM</p><p class="mt-1 text-xl font-black text-[var(--dh-primary)]">USD {{ money(previewOceanPerCbm + previewDestinationPerCbm) }}</p></div>
              <div class="rounded-2xl border border-[var(--dh-border)] p-4"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Flete terrestre + Bunker / CBM</p><p class="mt-1 text-xl font-black">USD {{ money(previewCrTransferPerCbm) }}</p></div>
              <div class="rounded-2xl border border-[var(--dh-border)] p-4 sm:col-span-2"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Utilidad flete / CBM</p><p class="mt-1 text-xl font-black text-[var(--dh-primary)]">USD {{ money(form.freightProfitPerCbm) }}</p></div>
            </div>
            <div v-if="isMiamiMatrix" class="mt-3 rounded-2xl border border-[var(--dh-primary)]/25 bg-[var(--dh-primary)]/5 p-4"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-primary)]">Matriz independiente Miami</p><p class="mt-1 text-sm font-black">Ocean + cargos Miami configurados por proyecto</p><p class="mt-1 text-xs font-bold text-[var(--dh-text-muted)]">No utiliza la base Panamá/China ni sus diferenciales por puerto.</p></div>
            <div v-else class="mt-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4"><p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Costo proyectado Costa Rica</p><p class="mt-1 text-2xl font-black text-[var(--dh-primary)]">USD {{ money(previewOceanPerCbm + previewDestinationPerCbm + previewCrTransferPerCbm) }} / CBM</p><p class="mt-1 text-xs font-bold text-[var(--dh-text-muted)]">Base {{ decimal(form.maximumCbm) }} CBM</p></div>
          </section>
          <section class="rounded-[24px] border border-[var(--dh-border)] bg-black/[0.018] p-4 text-xs font-semibold text-[var(--dh-text-muted)] dark:bg-white/[0.025]"><p class="font-black text-[var(--dh-text)]">Regla de operación · Matriz {{ formMatrixType }}</p><p v-if="isMiamiMatrix" class="mt-2">Miami mantiene su propia matriz por consolidado. Manejos, Forwarding, HBL, Bunker y THC/D se guardan aquí y no heredan cargos, escenarios FOB ni diferenciales de la matriz China. La utilidad/CBM configurada se aplica al Flete Internacional Marítimo.</p><p v-else class="mt-2">Centroamérica guarda sus cargos por consolidado y permite modificarlos. Transbordo parte de costo/venta destino Panamá + USD 9; Stuffing parte de USD 550 ÷ 60 CBM; Documentación parte de USD 185. Cada flete terrestre guarda costo total, CBM base y venta/CBM. La utilidad/CBM configurada en este consolidado se aplica al Flete Internacional Marítimo para Panamá, Costa Rica y Centroamérica por igual (USD {{ money(form.freightProfitPerCbm) }} actualmente).</p></section>
        </div>
      </div>
          <section v-show="editorTab === 'tariff'" class="rounded-[24px] border border-[var(--dh-border)] bg-black/[0.018] p-4 dark:bg-white/[0.025]">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Tarifario del consolidado · Matriz {{ formMatrixType }} · {{ isMiamiMatrix ? 'costos operativos' : 'costos y ventas' }}</p>
                <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ isMiamiMatrix ? 'Miami guarda aquí los costos reales del proyecto. La venta ya no se define en esta matriz: se calcula por tipo de cliente en la cotización.' : 'Estos valores pertenecen solo a este consolidado. Las cotizaciones LCL propias los cargan automáticamente y ya no hay que corregirlos cotización por cotización.' }}</p>
              </div>
              <DhButton v-if="selectedId && !readOnly" :label="isMiamiMatrix ? 'Guardar costos Miami' : 'Guardar costos y ventas'" :loading="pricingLineSaving" variant="secondary" :disabled="editorBusy" @click="savePricingLineRows()" />
            </div>

            <div v-if="pricingLinesLoading" class="mt-4 text-sm text-[var(--dh-text-muted)]">Cargando tarifario del backend...</div>
            <div v-else-if="pricingLinesError" class="mt-4 flex items-center gap-3 text-sm text-[var(--dh-text)]">
              <span>{{ pricingLinesError }}</span>
              <DhButton v-if="!selectedId" label="Reintentar" variant="secondary" @click="loadDraftPricingLines()" />
            </div>
            <div v-else class="mt-4 space-y-3">
              <details v-for="group in pricingLineGroups" :key="group.scope" class="group overflow-hidden rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)]" :open="group.scope === 'PA' || group.scope === 'MIA'">
                <summary class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                  <div><p class="font-black">{{ group.label }}</p><p class="mt-0.5 text-[11px] font-semibold text-[var(--dh-text-muted)]">{{ group.description }}</p></div>
                  <span class="text-xs font-black text-[var(--dh-text-muted)]">{{ group.rows.length }} líneas ▾</span>
                </summary>
                <div class="overflow-x-auto border-t border-[var(--dh-border)]">
                  <DhDataTable matrix-stack layout="matrix" class="w-full min-w-[790px] text-sm">
                    <thead class="bg-black/[0.025] text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)] dark:bg-white/[0.03]">
                      <tr><th class="px-4 py-2 text-left">Concepto</th><th class="px-4 py-2 text-left">Base cobro</th><th class="px-4 py-2 text-right">Costo USD</th><th class="px-4 py-2 text-right">CBM cálculo</th><th class="px-4 py-2 text-right">{{ isMiamiMatrix ? 'Venta comercial' : 'Venta USD' }}</th></tr>
                    </thead>
                    <tbody>
                      <tr v-for="line in group.rows" :key="line.lineKey" class="border-t border-[var(--dh-border)] first:border-t-0">
                        <td :data-dh-label="'Concepto'" class="px-4 py-2 font-black">
                          {{ line.name }}
                          <p v-if="line.lineKey === 'PA_DESTINATION_CHARGE'" class="mt-0.5 text-[10px] font-semibold text-[var(--dh-text-muted)]">Costo derivado de “Costos destino USD” ÷ capacidad CBM.</p>
                          <p v-else-if="line.lineKey === 'CA_TRANSSHIPMENT'" class="mt-0.5 text-[10px] font-semibold text-[var(--dh-text-muted)]">Inicial: costo destino Panamá/CBM + 9; venta destino Panamá/CBM + 9. Puede modificarse.</p>
                          <p v-else-if="line.lineKey === 'CA_STUFFING'" class="mt-0.5 text-[10px] font-semibold text-[var(--dh-text-muted)]">Costo inicial: USD 550 ÷ 60 CBM = USD {{ money(550 / 60) }}/CBM. Puede modificarse.</p>
                          <p v-else-if="isCentralAmericaInlandLine(line.lineKey)" class="mt-0.5 text-[10px] font-semibold text-[var(--dh-text-muted)]">Costo total ÷ CBM cálculo = USD {{ money(inlandCostPerCbm(line)) }}/CBM.</p>
                        </td>
                        <td :data-dh-label="'Base cobro'" class="px-4 py-2 text-xs font-bold text-[var(--dh-text-muted)]">{{ line.chargeBasis }}</td>
                        <td :data-dh-label="'Costo USD'" class="px-4 py-2 text-right">
                          <span v-if="line.lineKey === 'PA_DESTINATION_CHARGE'" class="inline-block min-w-28 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2 text-right font-black">{{ money(previewDestinationPerCbm) }}</span>
                          <input v-else v-model.number="line.costUnit" type="number" min="0" step="0.01" :disabled="readOnly" class="w-32 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2 text-right font-black outline-none focus:border-[var(--dh-primary)] disabled:opacity-60" />
                        </td>
                        <td :data-dh-label="'CBM cálculo'" class="px-4 py-2 text-right">
                          <input v-if="isCentralAmericaInlandLine(line.lineKey)" v-model.number="line.calculationBaseCbm" type="number" min="0.01" step="0.01" :disabled="readOnly" class="w-28 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2 text-right font-black outline-none focus:border-[var(--dh-primary)] disabled:opacity-60" />
                          <span v-else class="text-xs font-bold text-[var(--dh-text-muted)]">—</span>
                        </td>
                        <td :data-dh-label="isMiamiMatrix ? 'Venta comercial' : 'Venta USD'" class="px-4 py-2 text-right">
                          <span v-if="isMiamiMatrix" class="inline-block min-w-32 rounded-xl border border-[var(--dh-primary)]/20 bg-[var(--dh-primary)]/5 px-3 py-2 text-center text-[11px] font-black text-[var(--dh-primary)]">Según tipo de cliente</span>
                          <input v-else v-model.number="line.saleUnit" type="number" min="0" step="0.01" :disabled="readOnly" @change="line.lineKey === 'PA_DESTINATION_CHARGE' && syncTransshipmentSaleFromPanama()" class="w-28 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2 text-right font-black outline-none focus:border-[var(--dh-primary)] disabled:opacity-60" />
                        </td>
                      </tr>
                    </tbody>
                  </DhDataTable>
                </div>
              </details>
            </div>
          </section>

          <section v-if="!isMiamiMatrix" v-show="editorTab === 'fob'" class="rounded-[24px] border border-[var(--dh-border)] bg-black/[0.018] p-4 dark:bg-white/[0.025]">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">{{ isSinglePolMatrix ? 'Escenarios FOB · POL único' : 'Escenarios FOB por país' }}</p>
                <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ isSinglePolMatrix ? `Este consolidado utiliza únicamente ${currentPolLabel}. No hereda los diferenciales de Shanghai ni los demás puertos.` : 'Abra un país para ver los puertos de China, el costo calculado y la venta asociada a este consolidado.' }}</p>
              </div>
              <DhButton v-if="selectedId && !readOnly" label="Guardar ventas FOB" :loading="scenarioSaving" variant="secondary" :disabled="editorBusy" @click="saveScenarioRows()" />
            </div>
            <div v-if="!selectedId" class="mt-4 rounded-2xl border border-dashed border-[var(--dh-border)] p-4 text-xs font-semibold text-[var(--dh-text-muted)]">Guarde primero los datos base del consolidado para habilitar la matriz de ventas por país.</div>
            <div v-else-if="scenarioLoading" class="mt-4 text-sm font-bold text-[var(--dh-text-muted)]">Cargando escenarios...</div>
            <div v-else-if="scenarioMatrix" class="mt-4 space-y-2">
              <details v-for="country in scenarioMatrix.countries" :key="country.destinationCode" class="group overflow-hidden rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)]" :open="country.destinationCode === 'CR'">
                <summary class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-black"><span>{{ country.destinationName }} <span class="text-xs text-[var(--dh-text-muted)]">({{ country.destinationCode }})</span></span><span class="text-xs text-[var(--dh-text-muted)]">{{ country.ports.length }} {{ country.ports.length === 1 ? 'puerto' : 'puertos' }} ▾</span></summary>
                <div class="overflow-x-auto border-t border-[var(--dh-border)]">
                  <DhDataTable matrix-stack layout="matrix" class="w-full min-w-[620px] text-sm">
                    <thead class="bg-black/[0.025] text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)] dark:bg-white/[0.03]"><tr><th class="px-4 py-2 text-left">{{ isSinglePolMatrix ? 'POL seleccionado' : 'Puerto China' }}</th><th class="px-4 py-2 text-right">Costo / CBM</th><th class="px-4 py-2 text-right">Venta / CBM</th><th class="px-4 py-2 text-right">Recomendada</th></tr></thead>
                    <tbody>
                      <tr v-for="port in country.ports" :key="`${country.destinationCode}-${port.polCode}`" class="border-t border-[var(--dh-border)] first:border-t-0">
                        <td :data-dh-label="isSinglePolMatrix ? 'POL seleccionado' : 'Puerto China'" class="px-4 py-2 font-black">{{ port.polCode }}</td>
                        <td :data-dh-label="'Costo / CBM'" class="px-4 py-2 text-right font-bold">USD {{ money(port.costPerCbm) }}</td>
                        <td :data-dh-label="'Venta / CBM'" class="px-4 py-2 text-right">
                          <span class="inline-block min-w-28 rounded-xl border border-[var(--dh-primary)]/30 bg-[var(--dh-primary)]/5 px-3 py-2 text-right font-black text-[var(--dh-primary)]">
                            USD {{ money(Number(port.costPerCbm || 0) + Math.max(Number(form.freightProfitPerCbm || 0), 0)) }}
                          </span>
                        </td>
                        <td :data-dh-label="'Recomendada'" class="px-4 py-2 text-right text-[var(--dh-text-muted)]">USD {{ money(port.recommendedSalePerCbm) }}</td>
                      </tr>
                    </tbody>
                  </DhDataTable>
                </div>
              </details>
            </div>
          </section>
      </div>
      <template #footer>
        <div v-if="!readOnly" class="flex flex-wrap justify-end gap-2"><DhButton label="Cancelar" variant="secondary" :disabled="editorBusy" @click="closeEditor" /><DhButton :label="selectedId ? 'Guardar consolidado' : 'Crear consolidado'" :loading="saving" :disabled="previewLoading || editorBusy" @click="save" /></div>
        <div v-else class="flex flex-wrap justify-end gap-2"><DhButton label="Cerrar" variant="secondary" :disabled="editorBusy" @click="closeEditor" /><DhButton v-if="canUpdateConsolidation" label="Editar" :icon="Edit3" :disabled="editorBusy" @click="readOnly = false; previewProfile()" /></div>
      </template>
    </DhDrawer>
  </div>
</template>
