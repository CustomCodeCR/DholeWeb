<script setup lang="ts">
import SellerGuideButton from '@/modules/pricing/components/SellerGuideButton.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useLocale } from '@/core/stores/locale'
import { CheckCircle2, Clock3, RefreshCcw, Send, UsersRound, XCircle, FileText, TrendingUp, TimerOff, Wallet, Search, CalendarClock, FileSpreadsheet } from 'lucide-vue-next'
import { DhBadge, DhButton } from '@/shared/components/atoms'
import { DhModal } from '@/shared/components/organisms'
import { callEndpoint } from '@/core/api/callEndpoint'
import { unwrapListResponse } from '@/core/api/apiResponse'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import type { SystemNotificationPush } from '@/core/realtime/notificationRealtime'
import type { RateDto } from '@/core/interfaces/pricing'
import { useModalStore } from '@/core/stores/modalStore'
import { useToastStore } from '@/core/stores/toastStore'
import { useAuthStore } from '@/core/stores/authStore'
import SellerRateDecisionModal from './SellerRateDecisionModal.vue'
import { sellerDashboardRatesPath } from '../utils/sellerDashboardRatesPath'
import { commercialPerformancePercent, isInDashboardDateRange, dashboardRateDate, dashboardRateKey } from '../utils/commercialDashboardMetrics'
import { filterSellerRatesByClient, sellerClientOptions } from '../utils/sellerClientTableFilter'

import { formatDate, formatMoney } from '@/modules/pricing/utils/pricingFormat'
import { canDecideSellerQuote, currentSellerWorkflowStatus, unpublishedSellerWorkflowLabel } from '@/modules/pricing/utils/sellerRateWorkflowStatus'
import { canSellerRequestRateModification, isSellerRateExpired } from '@/modules/pricing/utils/sellerRateModificationPolicy'
import PricingExpiredRateApprovalModal from '@/modules/pricing/components/PricingExpiredRateApprovalModal.vue'

// Supervisión global con permiso de crear solicitudes puede gestionar decisiones y modificaciones.
// La recepción y la edición de solicitudes originales mantienen la autorización personal.
const props = withDefaults(defineProps<{
  adminPreview?: boolean
  enableSellerActions?: boolean
  filterFrom?: string
  filterTo?: string
  filterSeller?: string
  filterMode?: string
}>(), { adminPreview: false, enableSellerActions: false })
const emit = defineEmits<{
  'filter-options': [value: { sellers: Array<{ value: string; label: string }>; modes: Array<{ value: string; label: string }> }]
}>()

interface SellerRateRequestDto {
  id: string
  priority: 'Green' | 'Yellow' | 'Red'
  status: string
  workStatus?: 'Working' | 'RequestedFromProvider' | null
  workStatusUpdatedAtUtc?: string | null
  lockedByUserId?: string | null
  lockedByName?: string | null
  lockExpiresAtUtc?: string | null
  requestedAtUtc: string
  dueAtUtc: string
  completedAtUtc?: string | null
  preparedRevisionNumber?: number | null
  returnReason?: string | null
  payload?: { modification?: { sourceRevisionNumber?: number | null }; pricingReturn?: { reason?: string }; pricingReturnHistory?: Array<{ reason?: string; returnedAtUtc?: string; returnedByName?: string; revision?: number }> } | null
  rateId?: string | null
  quoNumber?: string | null
  kind?: 'New' | 'Modification'
  sellerUserId?: string | null
  sellerName?: string | null
  clientName?: string | null
  executiveName?: string | null
  shipmentMode?: string | null
  equipmentType?: string | null
  equipmentQuantity?: number | null
  modality?: string | null
  incotermName?: string | null
  originName?: string | null
  destinationName?: string | null
}

const router = useRouter()
const localeStore = useLocale()
const authStore = useAuthStore()
const modalStore = useModalStore()
const toast = useToastStore()
const loading = ref(false)
const hasLoaded = ref(false)
const loadError = ref(false)
const allRequests = ref<SellerRateRequestDto[]>([])
const requests = computed(() => allRequests.value.filter(request =>
  (!props.adminPreview || !props.filterSeller || request.sellerUserId === props.filterSeller)
  && (!props.filterMode || request.shipmentMode === props.filterMode)
  && isInDashboardDateRange(request.requestedAtUtc, props.filterFrom, props.filterTo),
))

const sellerOptions = computed(() => {
  const sellers = new Map<string, string>()
  for (const request of allRequests.value) {
    if (!request.sellerUserId) continue
    sellers.set(request.sellerUserId, request.sellerName?.trim() || request.sellerUserId)
  }
  return Array.from(sellers, ([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
})
const rates = ref<RateDto[]>([])
const availableModes = computed(() => [...new Set([
  ...allRequests.value.map(request => request.shipmentMode),
  ...rates.value.map(rate => rate.shipmentMode),
].filter((mode): mode is string => Boolean(mode)))].sort())
watch([sellerOptions, availableModes], ([sellers, modes]) => emit('filter-options', {
  sellers: sellers.map(({ id, name }) => ({ value: id, label: name })),
  modes: modes.map(value => ({ value, label: value === 'Air' ? 'Aéreo' : value === 'AirConsol' ? 'Aéreo consolidado' : value.toUpperCase() })),
}), { immediate: true })
// En supervisión conservamos la visibilidad global y consultamos por separado
// las tarifas/solicitudes autorizadas para operar con la identidad actual.
const ownRates = ref<RateDto[]>([])
const ownRequests = ref<SellerRateRequestDto[]>([])
const ownRatesById = computed(() => new Map(ownRates.value.map(rate => [rate.id, rate])))
const visibleRatesById = computed(() => new Map([...rates.value, ...ownRates.value].map(rate => [rate.id, rate])))
const ownRequestIds = computed(() => new Set(ownRequests.value.map(request => request.id)))
const receivingIds = ref<string[]>([])
const selectedReturnRequest = ref<SellerRateRequestDto | null>(null)
const selectedReturnHistory = computed(() => selectedReturnRequest.value?.payload?.pricingReturnHistory ?? [])

function requestReturnReason(request: SellerRateRequestDto): string {
  return request.returnReason || request.payload?.pricingReturn?.reason
    || request.payload?.pricingReturnHistory?.at(-1)?.reason
    || 'Revise los datos de la solicitud.'
}

function canActOnRate(rate: RateDto): boolean {
  return !props.adminPreview || (props.enableSellerActions && ownRatesById.value.has(rate.id))
}

function canManageRate(rate: RateDto): boolean {
  return canActOnRate(rate) || (props.adminPreview && props.enableSellerActions
    && authStore.hasScope('pricing.rate-request.view-all'))
}

// La propiedad técnica (createdByUserId) puede diferir del vendedor comercial.
// Solo un SuperUsuario con permiso de actualización abre el editor estándar de Pricing;
// este mantiene validaciones de estado, bloqueo y autorización en la API.
const editablePricingStatuses = new Set<RateDto['status']>([
  'PendingApproval',
  'ApprovedByManagement',
  'RejectedByManagement',
  'Open',
  'Sent',
  'RequestedByClient',
])

function canEditCreatedPricingRate(rate: RateDto): boolean {
  const isSuperUser = authStore.hasRole('SuperUsuario') || authStore.hasRole('SuperUser')
  const userId = authStore.userId?.trim().toLowerCase()
  return isSuperUser
    && authStore.hasScope('pricing.rate.update')
    && Boolean(userId && rate.createdByUserId?.trim().toLowerCase() === userId)
    && editablePricingStatuses.has(rate.status)
}

function editCreatedPricingRate(rate: RateDto) {
  if (!canEditCreatedPricingRate(rate)) return
  void router.push({ name: 'pricing-rate-wizard', params: { rateId: rate.id }, query: { mode: 'edit' } })
}


// El endpoint seller-rates determina la propiedad por SellerUserId del token, no por texto del vendedor.
type SellerCommercialStatus = 'Open' | 'Sent' | 'AcceptedByClient' | 'RejectedByClient' | 'Cancelled' | 'Expired'
type SellerStatusFilter = 'All' | SellerCommercialStatus
const search = ref('')
const statusFilter = ref<SellerStatusFilter>('All')
const selectedClient = ref('')
const ratesSection = ref<HTMLElement | null>(null)
const currentPage = ref(1)
const pageSize = 10

function commercialStatus(rate: RateDto): SellerCommercialStatus {
  // Use the live Pricing workflow state for status filters and KPIs.
  // Prices and line items are still taken from the last published revision.
  const status = currentSellerWorkflowStatus(rate)
  if (status === 'AcceptedByClient') return 'AcceptedByClient'
  if (status === 'Cancelled') return 'Cancelled'
  if (status === 'RejectedByClient' || status === 'Closed') return 'RejectedByClient'
  if (status === 'Expired') return 'Expired'
  if (status === 'Sent' || status === 'RequestedByClient') return 'Sent'
  return 'Open'
}

function statusLabel(status: SellerCommercialStatus) {
  const labels: Record<SellerCommercialStatus, string> = {
    Open: 'Abierta · En preparación',
    Sent: 'Enviada · Esperando cliente',
    AcceptedByClient: 'Aceptada',
    RejectedByClient: 'Rechazada',
    Cancelled: 'Cancelada',
    Expired: 'Vencida',
  }
  return labels[status]
}

function hasOpenPricingModification(rate: RateDto): boolean {
  // Older API deployments do not yet return pricingModificationActive.
  // For them, use the same open work items that Pricing shows in its queue.
  if (typeof rate.pricingModificationActive === 'boolean') return rate.pricingModificationActive
  return allRequests.value.some((request) =>
    request.rateId === rate.id && request.kind === 'Modification' && request.status === 'Open')
}

function sellerStatusLabel(rate: RateDto) {
  const unpublishedLabel = unpublishedSellerWorkflowLabel(rate, hasOpenPricingModification(rate))
  if (unpublishedLabel) return unpublishedLabel
  return commercialStatus(rate) === 'Sent' && rate.sellerReceivedAtUtc
    ? 'Recibida · Esperando cliente'
    : statusLabel(commercialStatus(rate))
}

function statusVariant(rate: RateDto): 'success' | 'warning' | 'danger' | 'neutral' {
  if (rate.revisionPending && (hasOpenPricingModification(rate) || !rate.currentRateStatus)) return 'warning'
  if (rate.revisionPending && ['PendingApproval', 'RejectedByManagement'].includes(rate.currentRateStatus || '')) return 'warning'
  const status = commercialStatus(rate)
  if (status === 'AcceptedByClient') return 'success'
  if (status === 'RejectedByClient' || status === 'Cancelled' || status === 'Expired') return 'danger'
  if (status === 'Sent') return 'warning'
  return 'neutral'
}

const myRates = computed(() => {
  // /seller-rates/dashboard?sellerUserId=... ya resuelve exactamente la
  // cartera personal (solicitudes, recibos y asignaciones directas) en la API.
  // No volver a recortarla por RateRequest: esas filas no son la fuente única
  // de propiedad y el recorte eliminaba tarifas manuales del SuperUsuario.
  return [...new Map(rates.value.map(rate => {
    // Supervision's authorized projection owns the KPI status and group identity.
    // The personal lookup is only needed for acknowledgement/actions; a stale
    // personal response must never replace the commercial state.
    const own = ownRatesById.value.get(rate.id)
    return [dashboardRateKey(rate), own && props.adminPreview
      ? { ...rate, sellerReceivedAtUtc: own.sellerReceivedAtUtc, sellerReceivedBy: own.sellerReceivedBy }
      : rate] as const
  })).values()]
    .filter(rate => !props.filterMode || rate.shipmentMode === props.filterMode)
    .filter(rate => isInDashboardDateRange(
      dashboardRateDate(rate, requestDateByRate.value),
      props.filterFrom, props.filterTo,
    ))
})
const pendingRequests = computed(() => requests.value.filter((request) =>
  (request.status === 'Open' && !request.rateId) || modificationStillPending(request)).length)
const countStatus = (status: SellerCommercialStatus) =>
  myRates.value.filter((rate) => commercialStatus(rate) === status).length

const openRates = computed(() => countStatus('Open'))
const sentRates = computed(() => countStatus('Sent'))
const acceptedRates = computed(() => countStatus('AcceptedByClient'))
const rejectedRates = computed(() => countStatus('RejectedByClient'))
const cancelledRates = computed(() => countStatus('Cancelled'))
const expiredRates = computed(() => countStatus('Expired'))
const totalRates = computed(() => myRates.value.length)

const clients = computed(() => new Set([
  ...requests.value.map((request) => request.clientName?.trim().toLocaleLowerCase()).filter(Boolean),
  ...myRates.value.map((rate) => rate.clientName?.trim().toLocaleLowerCase()).filter(Boolean),
]).size)

const quotedRates = computed(() => openRates.value + sentRates.value + acceptedRates.value + rejectedRates.value + expiredRates.value)
const commercialPerformance = computed(() => commercialPerformancePercent(
  quotedRates.value, openRates.value, acceptedRates.value, expiredRates.value,
))

const statusCards = computed(() => [
  { label: 'Total de tarifas', count: totalRates.value, filter: 'All' as SellerStatusFilter, icon: FileText },
  { label: 'Abiertas', count: openRates.value, filter: 'Open' as SellerStatusFilter, icon: Clock3 },
  { label: 'Enviadas', count: sentRates.value, filter: 'Sent' as SellerStatusFilter, icon: Send },
  { label: 'Aceptadas', count: acceptedRates.value, filter: 'AcceptedByClient' as SellerStatusFilter, icon: CheckCircle2 },
  { label: 'Rechazadas', count: rejectedRates.value, filter: 'RejectedByClient' as SellerStatusFilter, icon: XCircle },
  { label: 'Canceladas', count: cancelledRates.value, filter: 'Cancelled' as SellerStatusFilter, icon: XCircle },
  { label: 'Vencidas', count: expiredRates.value, filter: 'Expired' as SellerStatusFilter, icon: TimerOff },
])

function cleanSearch(value: string | null | undefined) {
  return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

const requestDateByRate = computed(() => {
  const result = new Map<string, number>()
  for (const request of allRequests.value) {
    // Cuando supervisión consulta un vendedor, usar la fecha de sus propias
    // solicitudes y no la de un tercero asociado a la misma tarifa.
    if (props.adminPreview && props.filterSeller && request.sellerUserId !== props.filterSeller) continue
    if (!request.rateId || request.kind === 'Modification') continue
    const timestamp = Date.parse(request.requestedAtUtc)
    if (Number.isFinite(timestamp) && timestamp < (result.get(request.rateId) ?? Infinity))
      result.set(request.rateId, timestamp)
  }
  return result
})

function rateOrderTime(rate: RateDto) {
  const date = dashboardRateDate(rate, requestDateByRate.value)
  const timestamp = typeof date === 'number' ? date : Date.parse(date)
  return Number.isFinite(timestamp) ? timestamp : 0
}

// Primero aplicar la perspectiva comercial y el estado/búsqueda de la tabla.
// Las opciones de cliente se construyen solo a partir de estas mismas filas,
// nunca del directorio CRM completo ni de tarifas fuera de permisos/filtros.
const ratesForClientOptions = computed(() => myRates.value
  .filter((rate) => statusFilter.value === 'All' || commercialStatus(rate) === statusFilter.value)
  .filter((rate) => {
    const term = cleanSearch(search.value)
    if (!term) return true
    return cleanSearch([
      rate.quoNumber, rate.rateCode, rate.idtraNumber, rate.clientName,
      rate.polName, rate.poeName, rate.podName, rate.shipmentMode,
      rate.containerTypeName, rate.executiveName,
    ].filter(Boolean).join(' ')).includes(term)
  }),
)
const clientOptions = computed(() => sellerClientOptions(ratesForClientOptions.value))
const filteredRates = computed(() => filterSellerRatesByClient(ratesForClientOptions.value, selectedClient.value)
  .sort((a, b) => rateOrderTime(b) - rateOrderTime(a)),
)

const totalPages = computed(() => Math.max(1, Math.ceil(filteredRates.value.length / pageSize)))
const pagedRates = computed(() => filteredRates.value.slice(
  (currentPage.value - 1) * pageSize,
  currentPage.value * pageSize,
))
watch([search, statusFilter, selectedClient, () => props.filterSeller, () => props.filterMode, () => props.filterFrom, () => props.filterTo], () => { currentPage.value = 1 })
watch(totalPages, pages => { currentPage.value = Math.min(currentPage.value, pages) })
watch(clientOptions, (options) => {
  if (selectedClient.value && !options.some(option => option.value === selectedClient.value)) {
    selectedClient.value = ''
  }
})

// Mantener al usuario en Dashboard, activar el filtro y llevarlo a la tabla.
async function selectStatusCard(filter: SellerStatusFilter) {
  statusFilter.value = filter
  currentPage.value = 1
  await nextTick()
  ratesSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function currencyOf(rate: RateDto) {
  const name = String(rate.currencyName || rate.currencyCode || '').trim().toUpperCase()
  if (name === 'USD' || name.includes('DÓLAR') || name.includes('DOLLAR')) return 'USD'
  if (name === 'CRC' || name.includes('COLÓN') || name.includes('COLON')) return 'CRC'
  return name || 'SIN MONEDA'
}

// Importes de cotización (no cobros). Se agrupan por moneda y se contabiliza cada tarifa una vez.
const salesByCurrency = computed(() => {
  const map = new Map<string, {
    currency: string
    accepted: number
    inClientReview: number
    inPreparation: number
    rejected: number
    quoted: number
  }>()
  for (const rate of myRates.value) {
    const currency = currencyOf(rate)
    const totals = map.get(currency) ?? {
      currency, accepted: 0, inClientReview: 0, inPreparation: 0, rejected: 0, quoted: 0,
    }
    const rawAmount = Number(rate.totalSaleAmount)
    const amount = Number.isFinite(rawAmount) ? rawAmount : 0
    const status = commercialStatus(rate)
    // Canceladas no son ventas cotizadas vigentes; cada estado se suma una sola vez.
    if (status === 'Cancelled') continue
    if (status === 'AcceptedByClient') totals.accepted += amount
    if (status === 'Sent' || status === 'Expired') totals.inClientReview += amount
    if (status === 'Open') totals.inPreparation += amount
    if (status === 'RejectedByClient') totals.rejected += amount
    totals.quoted = totals.accepted + totals.inClientReview + totals.inPreparation + totals.rejected
    map.set(currency, totals)
  }
  return [...map.values()].sort((a, b) => a.currency.localeCompare(b.currency))
})

function money(amount: number, currency: string) {
  return currency === 'SIN MONEDA'
    ? Number(amount).toLocaleString((localeStore.locale === 'en' ? 'en-US' : 'es-CR'), { maximumFractionDigits: 2 })
    : formatMoney(amount, currency)
}

const latestRequests = computed(() => [...requests.value]
  .sort((a, b) => Date.parse(b.requestedAtUtc) - Date.parse(a.requestedAtUtc)))

const requestStatusFilter = ref('All')
const requestStatusOptions = computed(() => {
  // Compartir exactamente el estado que muestra cada badge (incluidas modificaciones).
  const counts = new Map<string, number>()
  for (const request of requests.value) {
    const status = requestState(request)
    counts.set(status, (counts.get(status) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([value, count]) => ({ value, count }))
})
const filteredRequests = computed(() => latestRequests.value.filter((request) =>
  requestStatusFilter.value === 'All' || requestState(request) === requestStatusFilter.value,
))
watch(requestStatusOptions, (options) => {
  // Al cambiar de vendedor o actualizar los datos, evitar un filtro ya inexistente.
  if (requestStatusFilter.value !== 'All'
    && !options.some(({ value }) => value === requestStatusFilter.value)) {
    requestStatusFilter.value = 'All'
  }
})

function modalityLabel(mode: RateDto['shipmentMode']) {
  const labels: Record<string, string> = {
    Fcl: 'FCL · Marítimo completo',
    Lcl: 'LCL · Marítimo consolidado',
    Ftl: 'FTL · Terrestre completo',
    Ltl: 'LTL · Terrestre consolidado',
    Air: 'Aéreo',
    AirConsol: 'Aéreo consolidado',
  }
  return labels[mode] || String(mode)
}

function equipmentLabel(rate: RateDto) {
  if (['Lcl', 'Ltl', 'Air', 'AirConsol'].includes(rate.shipmentMode))
    return modalityLabel(rate.shipmentMode)
  return (Number(rate.containerQuantity) || 1) + ' × ' + (rate.containerTypeName || rate.shipmentMode)
}

function priorityLabel(priority: SellerRateRequestDto['priority']) {
  if (priority === 'Green') return 'Verde · 48–72 h'
  if (priority === 'Yellow') return 'Amarillo · 24–48 h'
  return 'Rojo · 0–24 h'
}

function priorityVariant(priority: SellerRateRequestDto['priority']): 'success' | 'warning' | 'danger' {
  return priority === 'Green' ? 'success' : priority === 'Yellow' ? 'warning' : 'danger'
}

function requestEquipmentLabel(request: SellerRateRequestDto) {
  const mode = String(request.shipmentMode || '').toLowerCase()
  if (mode === 'lcl') return 'LCL · Consolidado marítimo'
  if (mode === 'ltl') return 'LTL · Consolidado terrestre'
  if (mode === 'air' || mode === 'airconsol') return 'Aéreo consolidado'
  return (request.equipmentQuantity || 1) + ' × ' + (request.equipmentType || request.shipmentMode || 'Equipo')
}

function isRequestClaimed(request: SellerRateRequestDto): boolean {
  return Boolean(request.lockedByUserId && request.lockExpiresAtUtc
    && new Date(request.lockExpiresAtUtc).getTime() > Date.now())
}

function canEditRequest(request: SellerRateRequestDto) {
  return (!props.adminPreview || (props.enableSellerActions && ownRequestIds.value.has(request.id)))
    && ['Open', 'Returned'].includes(request.status) && !request.rateId && !isRequestClaimed(request)
}

function linkedQuoNumber(request: SellerRateRequestDto): string {
  if (!request.rateId) return ''
  const rate = visibleRatesById.value.get(request.rateId)
  return rate?.quoNumber || rate?.rateCode || request.quoNumber || 'QUO vinculada'
}

// Ventas accede solamente a sus cotizaciones mediante el endpoint seller-rates.
// Supervisión con permiso de Pricing puede consultar el wizard completo, sin elevar
// permisos a un vendedor ni exponer información interna en esta tabla.
function canOpenLinkedRate(request: SellerRateRequestDto): boolean {
  return Boolean(request.rateId && (
    ownRatesById.value.has(request.rateId)
    || (props.adminPreview && authStore.hasScope('pricing.rate.view'))
  ))
}

function openLinkedRate(request: SellerRateRequestDto) {
  if (!request.rateId || !canOpenLinkedRate(request)) return
  if (ownRatesById.value.has(request.rateId)) {
    void router.push({ name: 'pricing-seller-rate-detail', params: { rateId: request.rateId } })
  } else {
    void router.push({ name: 'pricing-rate-wizard', params: { rateId: request.rateId }, query: { mode: 'view' } })
  }
}

function editRequest(request: SellerRateRequestDto) {
  if (!canEditRequest(request)) {
    if (isRequestClaimed(request))
      toast.warning('Solicitud en proceso', (request.lockedByName || 'Pricing') + ' ya tomó esta solicitud. No se puede editar hasta que libere la reserva.')
    return
  }
  void router.push({ name: 'pricing-seller-rate-request-edit', params: { requestId: request.id } })
}

// Completed, cancelled and in-progress requests can all serve as templates.
// In supervisor mode, only the seller's own requests may be reused.
function canDuplicateRequest(request: SellerRateRequestDto) {
  return !props.adminPreview || (props.enableSellerActions && ownRequestIds.value.has(request.id))
}

function duplicateRequest(request: SellerRateRequestDto) {
  if (!canDuplicateRequest(request)) return
  void router.push({ name: 'pricing-seller-rate-request', query: { duplicateRequestId: request.id } })
}

function modificationActuallyCompleted(request: SellerRateRequestDto): boolean {
  return request.kind === 'Modification'
    && request.status === 'Completed'
    && !!request.completedAtUtc
    && Number(request.preparedRevisionNumber || 0) >
      Number(request.payload?.modification?.sourceRevisionNumber || 0)
}
function modificationStillPending(request: SellerRateRequestDto): boolean {
  return request.kind === 'Modification'
    && (request.status === 'Open'
      || (request.status === 'Completed' && !modificationActuallyCompleted(request)))
}
function requestState(request: SellerRateRequestDto) {
  if (request.status === 'Returned') return 'Devuelta por Pricing'
  if (request.status === 'Cancelled') return 'Cancelada'
  if (modificationActuallyCompleted(request)) return 'Modificación atendida'
  if (request.kind === 'Modification' && request.status === 'Completed')
    return 'Modificación pendiente de verificar'
  if (request.status === 'Completed') return 'Completada'
  if (request.workStatus === 'RequestedFromProvider') return 'Solicitado a proveedor'
  if (request.workStatus === 'Working') return 'Trabajando'
  if (request.kind === 'Modification') return 'Modificación pendiente'
  if (request.rateId) return 'Tarifa creada'
  if (new Date(request.dueAtUtc).getTime() < Date.now()) return 'Fuera de tiempo'
  return 'En Pricing'
}

function requestStateVariant(request: SellerRateRequestDto): 'success' | 'warning' | 'danger' | 'neutral' {
  if (request.status === 'Returned') return 'warning'
  if (request.status === 'Cancelled') return 'neutral'
  if (modificationActuallyCompleted(request)) return 'success'
  if (request.kind === 'Modification' && request.status === 'Completed') return 'warning'
  if (request.status === 'Completed') return 'success'
  if (request.workStatus === 'RequestedFromProvider') return 'warning'
  if (request.workStatus === 'Working') return 'success'
  if (request.kind === 'Modification') return 'warning'
  if (request.rateId) return 'success'
  return new Date(request.dueAtUtc).getTime() < Date.now() ? 'danger' : 'warning'
}

function routeLabel(rate: RateDto) {
  return [rate.polName, rate.poeName, rate.podName].filter(Boolean).join(' → ')
}

function canRespondToRate(rate: RateDto) {
  return canManageRate(rate)
    && (canActOnRate(rate) || rate.status !== 'Open' || Boolean(rate.revisionPending))
    && canDecideSellerQuote(rate, hasOpenPricingModification(rate))
}

function pendingModification(rate: RateDto): boolean {
  return allRequests.value.some(request => request.rateId === rate.id
    && modificationStillPending(request))
}

function canRequestModification(rate: RateDto): boolean {
  return canManageRate(rate) && canSellerRequestRateModification(rate)
}

function openModification(rate: RateDto) {
  if (!canRequestModification(rate) || pendingModification(rate)) return
  const continueToWizard = () => { void router.push({
    name: 'pricing-seller-rate-request', query: { modifyRateId: rate.id },
  }) }
  if (isSellerRateExpired(rate)) {
    modalStore.open({
      title: 'Autorización para actualizar tarifa vencida',
      component: PricingExpiredRateApprovalModal,
      size: 'lg', surface: 'solid',
      props: { rate, mode: 'request', onContinue: continueToWizard, onSaved: load },
    })
    return
  }
  continueToWizard()
}

function canMarkReceived(rate: RateDto) {
  return canActOnRate(rate)
    && !rate.revisionPending
    && ['Sent', 'RequestedByClient'].includes(rate.status)
    && !rate.sellerReceivedAtUtc
    && !!rate.executiveName?.trim()
    && rate.executiveName.trim().toLowerCase() !== 'castro fallas'
}

async function markReceived(rate: RateDto) {
  if (!canMarkReceived(rate) || receivingIds.value.includes(rate.id)) return
  receivingIds.value = [...receivingIds.value, rate.id]
  try {
    await callEndpoint<unknown>({
      method: 'PATCH',
      path: `/api/pricing/seller-rates/${rate.id}/received`,
      headers: { Accept: 'application/json' },
    })
    toast.success('Tarifa recibida', 'Se guardó su confirmación de recepción.')
    await load()
  } catch (error) {
    toast.backendError(error, 'No se pudo confirmar la recepción de la tarifa.')
  } finally {
    receivingIds.value = receivingIds.value.filter((id) => id !== rate.id)
  }
}

function openSellerRate(rate: RateDto) {
  if (!canActOnRate(rate)) return
  void router.push({ name: 'pricing-seller-rate-detail', params: { rateId: rate.id } })
}

function openCustomerDecision(rate: RateDto, decision: 'AcceptedByClient' | 'RejectedByClient') {
  // Conservar el guard de master: solo una revisión publicada permite decidir.
  if (!canRespondToRate(rate)) return
  modalStore.open({
    title: decision === 'AcceptedByClient'
      ? 'Registrar aceptación del cliente'
      : 'Registrar rechazo del cliente',
    component: SellerRateDecisionModal,
    size: 'md',
    props: {
      rate,
      decision,
      onSaved: async () => {
        if (statusFilter.value !== 'All') statusFilter.value = decision
        await load()
      },
    },
  })
}

let sellerLoadToken = 0
async function load() {
  const token = ++sellerLoadToken
  try {
    loading.value = true
    loadError.value = false
    const [requestResponse, rateResponse] = await Promise.all([
      callEndpoint<unknown>({
        method: 'GET',
        path: props.adminPreview ? '/api/pricing/rate-requests/dashboard' : '/api/pricing/rate-requests/mine',
        headers: { Accept: 'application/json' },
      }),
      callEndpoint<unknown>({
        method: 'GET',
        path: sellerDashboardRatesPath(props.adminPreview, props.filterSeller),
        headers: { Accept: 'application/json' },
      }),
    ])
    if (token !== sellerLoadToken) return
    allRequests.value = unwrapListResponse<SellerRateRequestDto>(requestResponse)
    rates.value = unwrapListResponse<RateDto>(rateResponse)
    lastSellerRateRefreshAt = Date.now()
    if (props.adminPreview && props.enableSellerActions) {
      // La API de supervisión no incluye los datos de recepción ni acredita
      // titularidad. La API personal resuelve ambas cosas en el servidor.
      const [ownRequestResult, ownRateResult] = await Promise.allSettled([
        callEndpoint<unknown>({ method: 'GET', path: '/api/pricing/rate-requests/mine', headers: { Accept: 'application/json' } }),
        callEndpoint<unknown>({ method: 'GET', path: '/api/pricing/seller-rates', headers: { Accept: 'application/json' } }),
      ])
      if (token !== sellerLoadToken) return
      ownRequests.value = ownRequestResult.status === 'fulfilled'
        ? unwrapListResponse<SellerRateRequestDto>(ownRequestResult.value) : []
      ownRates.value = ownRateResult.status === 'fulfilled'
        ? unwrapListResponse<RateDto>(ownRateResult.value) : []
      if (ownRequestResult.status === 'rejected' || ownRateResult.status === 'rejected')
        toast.info('Acciones comerciales limitadas', 'No se pudieron verificar todas sus asignaciones. Intente actualizar el dashboard.')
    } else {
      ownRequests.value = props.adminPreview ? [] : allRequests.value
      ownRates.value = props.adminPreview ? [] : rates.value
    }
  } catch (error) {
    if (token === sellerLoadToken) {
      loadError.value = true
      toast.backendError(error, 'No se pudo cargar el seguimiento comercial del vendedor.')
    }
  } finally {
    if (token === sellerLoadToken) {
      loading.value = false
      hasLoaded.value = true
    }
  }
}

watch(() => props.filterSeller, () => {
  if (!props.adminPreview) return
  // No mostrar cifras del vendedor anterior durante la nueva consulta.
  hasLoaded.value = false
  allRequests.value = []
  rates.value = []
  ownRates.value = []
  lastSellerRateRefreshAt = 0
  void load()
})

// Keep the seller's published-revision projection synchronized when Pricing
// completes a request or asynchronously finishes PDF/email delivery.
let lastSellerRateRefreshAt = 0
let sellerRatesRefreshing = false
async function refreshSellerRateStatuses(force = false) {
  if (loading.value || sellerRatesRefreshing || (!force && Date.now() - lastSellerRateRefreshAt < 20_000)) return
  sellerRatesRefreshing = true
  const requestedSellerId = props.filterSeller
  const token = sellerLoadToken
  try {
    const rateResponse = await callEndpoint<unknown>({
      method: 'GET',
      path: sellerDashboardRatesPath(props.adminPreview, requestedSellerId),
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    })
    if (requestedSellerId !== props.filterSeller || token !== sellerLoadToken) return
    const latestRates = unwrapListResponse<RateDto>(rateResponse)
    if (props.adminPreview && props.enableSellerActions) {
      const ownRateResponse = await callEndpoint<unknown>({
        method: 'GET',
        path: '/api/pricing/seller-rates',
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      })
      if (requestedSellerId !== props.filterSeller || token !== sellerLoadToken) return
      ownRates.value = unwrapListResponse<RateDto>(ownRateResponse)
    } else {
      ownRates.value = props.adminPreview ? [] : latestRates
    }
    rates.value = latestRates
    lastSellerRateRefreshAt = Date.now()
  } catch {
    // A transient network error must not remove already-authorized rates.
  } finally {
    sellerRatesRefreshing = false
  }
}

// Poll request work status every 5s; reconcile the rate projection at most
// every 20s, plus immediately after a request changes status.
let requestStatusTimer: number | undefined
let requestStatusRefreshing = false
async function refreshRequestStatuses() {
  if (document.hidden || loading.value || !hasLoaded.value || requestStatusRefreshing) return
  requestStatusRefreshing = true
  const token = sellerLoadToken
  try {
    const response = await callEndpoint<unknown>({
      method: 'GET',
      path: props.adminPreview ? '/api/pricing/rate-requests/dashboard' : '/api/pricing/rate-requests/mine',
      headers: { Accept: 'application/json' },
    })
    if (token !== sellerLoadToken) return
    const latest = unwrapListResponse<SellerRateRequestDto>(response)
    const previous = new Map(allRequests.value.map((request) =>
      [request.id, `${request.status}|${request.preparedRevisionNumber ?? ''}|${request.completedAtUtc ?? ''}`]))
    const changed = latest.length !== allRequests.value.length || latest.some((request) =>
      previous.get(request.id) !== `${request.status}|${request.preparedRevisionNumber ?? ''}|${request.completedAtUtc ?? ''}`)
    allRequests.value = latest
    await refreshSellerRateStatuses(changed)
  } catch {
    // Transient network failures must not clear the last confirmed status.
  } finally {
    requestStatusRefreshing = false
  }
}
function refreshWhenVisible() {
  if (!document.hidden) void refreshRequestStatuses()
}
function handleWorkStatusNotification(event: Event) {
  const notification = (event as CustomEvent<SystemNotificationPush>).detail
  if (notification?.notificationType?.startsWith('pricing.rate.expired-update.')) {
    void load()
    return
  }
  if (notification?.notificationType === 'pricing.rate-request.work-status.changed'
    || notification?.notificationType === 'pricing.rate-request.returned'
    || notification?.notificationType === 'pricing.requested-rate.completed')
    void refreshRequestStatuses()
}
// Reuse the existing authenticated SignalR module/list invalidations; REST
// remains authoritative and the polling fallback covers disconnected sessions.
useRealtimeListRefresh({
  prefixes: ['/api/pricing'],
  refresh: load,
})
onMounted(() => {
  void load()
  requestStatusTimer = window.setInterval(refreshWhenVisible, 5000)
  document.addEventListener('visibilitychange', refreshWhenVisible)
  window.addEventListener('focus', refreshWhenVisible)
  window.addEventListener('dhole:notification:received', handleWorkStatusNotification)
})
onBeforeUnmount(() => {
  if (requestStatusTimer) window.clearInterval(requestStatusTimer)
  document.removeEventListener('visibilitychange', refreshWhenVisible)
  window.removeEventListener('focus', refreshWhenVisible)
  window.removeEventListener('dhole:notification:received', handleWorkStatusNotification)
})
</script>

<template>
  <section data-seller-guide="overview" class="space-y-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--dh-primary)]">{{ localeStore.locale === 'en' ? 'Role dashboard' : 'Dashboard por rol' }}</p>
        <h2 class="mt-1 text-2xl font-black text-[var(--dh-text)]">{{ localeStore.locale === 'en' ? (props.adminPreview ? 'Sales dashboard' : 'My sales activity') : (props.adminPreview ? 'Dashboard de Ventas' : 'Mi gestión comercial') }}</h2>
        <p class="mt-1 text-sm font-semibold text-[var(--dh-text-muted)]">
          {{ props.adminPreview
            ? 'Vista administrativa del equipo comercial. Seleccione un vendedor para revisar sus indicadores.'
            : 'Seguimiento de solicitudes, cotizaciones y resultados con clientes.' }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <DhButton
          v-if="authStore.hasScope('pricing.rate-request.view-all')"
          label="Reporte de cotizaciones"
          :icon="FileSpreadsheet"
          @click="router.push({ name: 'pricing-commercial-report' })"
        />
        <SellerGuideButton context="dashboard" />
        <DhButton label="Actualizar" :icon="RefreshCcw" variant="secondary" :loading="loading" @click="load" />
      </div>
    </div>

    <section v-if="props.adminPreview" class="flex flex-col gap-3 rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-sm font-black text-[var(--dh-text)]">Vista de supervisión comercial</p>
        <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
          Los indicadores obedecen el filtro general de fechas, vendedor y modalidad. Los permisos de gestión comercial determinan las acciones disponibles; no se modifica la identidad del vendedor.
        </p>
      </div>

    </section>

    <div v-if="loading && !hasLoaded" class="rounded-3xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-10 text-center text-sm font-bold text-[var(--dh-text-muted)]">
      Cargando mi gestión comercial...
    </div>

    <template v-else>
      <div v-if="loadError" class="rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-sm font-semibold text-[var(--dh-text)]">
        No se pudieron actualizar mis tarifas y solicitudes. Presione Actualizar para intentar nuevamente.
      </div>

      <section data-seller-guide="status" class="grid grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6">
        <button
          v-for="card in statusCards"
          :key="card.filter"
          type="button"
          class="group min-w-0 rounded-[20px] border bg-[var(--dh-card)] p-3 text-left transition hover:-translate-y-0.5 hover:border-[var(--dh-primary)]"
          :class="statusFilter === card.filter ? 'border-[var(--dh-primary)] shadow-md' : 'border-[var(--dh-border)]'"
          :aria-label="`Filtrar ${card.label.toLowerCase()} en el seguimiento de ventas`"
          @click="selectStatusCard(card.filter)"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-[rgb(var(--dh-primary-rgb)/0.1)] text-[var(--dh-primary)]">
              <component :is="card.icon" class="h-4 w-4" />
            </span>
            <strong class="text-2xl font-black tabular-nums text-[var(--dh-text)]">{{ card.count }}</strong>
          </div>
          <p class="mt-2 truncate text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">{{ card.label }}</p>
        </button>
      </section>

      <section class="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <article class="min-w-0 rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
          <div class="flex items-center gap-2">
            <Wallet class="h-5 w-5 text-[var(--dh-primary)]" />
            <div>
              <h3 class="font-black text-[var(--dh-text)]">Resultado de ventas</h3>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
                Aceptadas, abiertas, en espera del cliente (enviadas + vencidas) y rechazadas, separadas por moneda. Excluye canceladas; no son cobros.
              </p>
            </div>
          </div>

          <div v-if="salesByCurrency.length" class="mt-3 grid gap-3">
            <div
              v-for="summary in salesByCurrency"
              :key="summary.currency"
              class="min-w-0 rounded-[18px] bg-[var(--dh-input)] p-3"
            >
              <div class="flex items-center justify-between">
                <strong class="text-base font-black text-[var(--dh-text)]">{{ summary.currency }}</strong>
                <span class="text-[10px] font-black uppercase tracking-wide text-[var(--dh-text-muted)]">{{ props.adminPreview ? 'Equipo comercial' : 'Mi cartera' }}</span>
              </div>
              <div class="mt-2 grid grid-cols-2 gap-2">
                <div class="rounded-xl bg-black/[0.025] p-2.5 dark:bg-white/[0.035]">
                  <p class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Aceptada</p>
                  <p class="mt-1 break-words text-base font-black text-green-600 dark:text-green-400">
                    {{ money(summary.accepted, summary.currency) }}
                  </p>
                </div>
                <div class="rounded-xl bg-black/[0.025] p-2.5 dark:bg-white/[0.035]">
                  <p class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">En espera del cliente</p>
                  <p class="mt-1 break-words text-base font-black text-[var(--dh-text)]">
                    {{ money(summary.inClientReview, summary.currency) }}
                  </p>
                </div>
                <div class="rounded-xl bg-black/[0.025] p-2.5 dark:bg-white/[0.035]">
                  <p class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Abierta</p>
                  <p class="mt-1 break-words text-sm font-black text-[var(--dh-text)]">
                    {{ money(summary.inPreparation, summary.currency) }}
                  </p>
                </div>
                <div class="rounded-xl bg-black/[0.025] p-2.5 dark:bg-white/[0.035]">
                  <p class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Rechazadas</p>
                  <p class="mt-1 break-words text-sm font-black text-[var(--dh-text)]">
                    {{ money(summary.rejected, summary.currency) }}
                  </p>
                </div>
                <div class="col-span-2 rounded-xl bg-black/[0.025] p-2.5 dark:bg-white/[0.035]">
                  <p class="text-[10px] font-black uppercase text-[var(--dh-text-muted)]">Total cotizado · suma de los cuatro grupos</p>
                  <p class="mt-1 break-words text-base font-black text-[var(--dh-text)]">
                    {{ money(summary.quoted, summary.currency) }}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <p v-else class="mt-3 rounded-xl border border-dashed border-[var(--dh-border)] p-5 text-center text-sm text-[var(--dh-text-muted)]">
            Todavía no hay tarifas vinculadas a sus solicitudes.
          </p>
        </article>

        <article class="min-w-0 rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
          <div class="flex items-center gap-2">
            <TrendingUp class="h-5 w-5 text-[var(--dh-primary)]" />
            <h3 class="font-black text-[var(--dh-text)]">Desempeño comercial</h3>
          </div>
          <div class="mt-4 flex items-end gap-3">
            <strong class="text-4xl font-black tabular-nums" :class="commercialPerformance < 0 ? 'text-rose-500' : 'text-[var(--dh-text)]'">{{ commercialPerformance.toFixed(1) }}%</strong>
            <span class="pb-1 text-xs font-semibold text-[var(--dh-text-muted)]">desempeño sobre cotizaciones</span>
          </div>
          <div class="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--dh-input)]">
            <div class="h-full rounded-full transition-all" :class="commercialPerformance < 0 ? 'bg-rose-500' : 'bg-emerald-500'" :style="{ width: Math.min(100, Math.abs(commercialPerformance)) + '%' }" />
          </div>
          <p class="mt-2 text-xs font-semibold text-[var(--dh-text-muted)]">
            ({{ acceptedRates }} aceptadas − {{ expiredRates }} vencidas) / ({{ quotedRates }} cotizadas − {{ openRates }} abiertas). Las rechazadas también cuentan; las abiertas no se entregaron y los vencimientos penalizan el resultado.
          </p>
          <div class="mt-4 grid grid-cols-2 gap-2">
            <div class="rounded-[16px] bg-[var(--dh-input)] p-3">
              <UsersRound class="h-4 w-4 text-[var(--dh-primary)]" />
              <p class="mt-2 text-2xl font-black tabular-nums text-[var(--dh-text)]">{{ clients }}</p>
              <p class="text-xs font-semibold text-[var(--dh-text-muted)]">Clientes gestionados</p>
            </div>
            <div class="rounded-[16px] bg-[var(--dh-input)] p-3">
              <CalendarClock class="h-4 w-4 text-[var(--dh-primary)]" />
              <p class="mt-2 text-2xl font-black tabular-nums text-[var(--dh-text)]">{{ pendingRequests }}</p>
              <p class="text-xs font-semibold text-[var(--dh-text-muted)]">Solicitudes pendientes de tarifa</p>
            </div>
          </div>
          <p class="mt-4 text-xs font-semibold leading-5 text-[var(--dh-text-muted)]">
            Las abiertas incluyen tarifas en elaboración; las enviadas y vencidas se agrupan en espera del cliente. Todos los indicadores respetan los filtros globales.
          </p>
        </article>
      </section>

      <section ref="ratesSection" data-seller-guide="rates" class="scroll-mt-36 overflow-hidden rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)]">
        <div class="flex flex-col gap-3 border-b border-[var(--dh-border)] p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 class="font-black text-[var(--dh-text)]">{{ props.adminPreview ? 'Tarifas del equipo y seguimiento de ventas' : 'Mis tarifas y seguimiento de ventas' }}</h3>
            <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
              {{ props.adminPreview ? 'Tarifas vinculadas a las solicitudes de vendedores, filtradas por persona.' : 'Se muestran todas las tarifas vinculadas a sus solicitudes, no solo las recientes.' }}
            </p>
          </div>
          <div class="flex flex-col gap-2 sm:flex-row">
            <div class="relative min-w-0 sm:w-64">
              <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dh-text-muted)]" />
              <input
                v-model="search"
                type="search"
                aria-label="Buscar mis tarifas"
                placeholder="Cliente, código, ruta..."
                class="w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] py-2.5 pl-9 pr-3 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]"
              />
            </div>
            <select
              v-model="selectedClient"
              aria-label="Filtrar tarifas por cliente"
              :disabled="!clientOptions.length"
              class="min-w-0 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)] sm:max-w-64"
            >
              <option value="">Todos los clientes</option>
              <option v-for="client in clientOptions" :key="client.value" :value="client.value">{{ client.label }}</option>
            </select>
            <select
              v-model="statusFilter"
              aria-label="Filtrar mis tarifas por estado"
              class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)]"
            >
              <option value="All">Todos los estados</option>
              <option value="Open">Abiertas</option>
              <option value="Sent">Enviadas</option>
              <option value="AcceptedByClient">Aceptadas</option>
              <option value="RejectedByClient">Rechazadas</option>
              <option value="Cancelled">Canceladas</option>
              <option value="Expired">Vencidas</option>
            </select>
          </div>
        </div>

        <div v-if="!pagedRates.length" class="p-8 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
          No hay tarifas para los filtros seleccionados.
        </div>
        <template v-else>
          <div class="grid gap-2.5 p-3 lg:hidden">
            <article v-for="rate in pagedRates" :key="'mobile-' + rate.id" class="min-w-0 rounded-[18px] border border-[var(--dh-border)] p-3">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p class="break-all text-xs font-black text-[var(--dh-text)]">{{ rate.quoNumber || rate.rateCode }}</p>
                  <p class="mt-1 text-sm font-bold text-[var(--dh-text)]">{{ rate.clientName || 'Cliente sin definir' }}</p>
                </div>
                <DhBadge :label="sellerStatusLabel(rate)" :variant="statusVariant(rate)" />
              </div>
              <p class="mt-2 text-xs font-semibold text-[var(--dh-text-muted)]">{{ routeLabel(rate) }}</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ equipmentLabel(rate) }}</p>
              <div class="mt-2 flex items-center justify-between gap-2">
                <span class="text-xs text-[var(--dh-text-muted)]">Vigencia hasta {{ formatDate(rate.validTo) }}</span>
                <strong class="text-sm text-[var(--dh-text)]">{{ money(rate.totalSaleAmount, currencyOf(rate)) }}</strong>
              </div>
              <div v-if="canActOnRate(rate) || canRequestModification(rate) || canRespondToRate(rate)" class="mt-3 flex flex-wrap gap-2">
                <DhButton v-if="canActOnRate(rate)" label="Ver tarifa" size="sm" variant="secondary" @click="openSellerRate(rate)" />
                <DhButton v-if="canRequestModification(rate)" :label="pendingModification(rate) ? 'Modificación pendiente' : isSellerRateExpired(rate) ? 'Solicitar actualización' : 'Solicitar modificación'" size="sm" variant="secondary" :disabled="pendingModification(rate)" @click="openModification(rate)" />
                <DhButton v-if="canMarkReceived(rate)" label="Marcar recibida" size="sm"
                  :loading="receivingIds.includes(rate.id)" @click="markReceived(rate)" />
                <template v-if="canRespondToRate(rate)">
                <DhButton label="Aceptar" size="sm" @click="openCustomerDecision(rate, 'AcceptedByClient')" />
                <DhButton label="Rechazar" size="sm" variant="danger" @click="openCustomerDecision(rate, 'RejectedByClient')" />
                </template>
              </div>
            </article>
          </div>
          <div class="hidden overflow-x-auto lg:block">
            <table class="w-full min-w-[1060px] text-left text-xs">
              <thead class="bg-[var(--dh-input)] text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">
                <tr>
                  <th class="px-4 py-3">Tarifa</th>
                  <th class="px-4 py-3">Cliente</th>
                  <th class="px-4 py-3">Modalidad y ruta</th>
                  <th class="px-4 py-3">Venta cotizada</th>
                  <th class="px-4 py-3">Vigencia</th>
                  <th class="px-4 py-3">Estado</th>
                  <th class="px-4 py-3">Acción</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--dh-border)]">
                <tr v-for="rate in pagedRates" :key="rate.id">
                  <td class="px-4 py-3 font-black text-[var(--dh-text)]">{{ rate.quoNumber || rate.rateCode }}</td>
                  <td class="px-4 py-3 font-semibold text-[var(--dh-text)]">{{ rate.clientName || 'Sin cliente' }}</td>
                  <td class="px-4 py-3">
                    <p class="font-bold text-[var(--dh-text)]">{{ equipmentLabel(rate) }}</p>
                    <p class="mt-1 max-w-72 text-[11px] text-[var(--dh-text-muted)]">{{ routeLabel(rate) }}</p>
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap font-black text-[var(--dh-text)]">
                    {{ money(rate.totalSaleAmount, currencyOf(rate)) }}
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap text-[var(--dh-text)]">{{ formatDate(rate.validTo) }}</td>
                  <td class="px-4 py-3"><DhBadge :label="sellerStatusLabel(rate)" :variant="statusVariant(rate)" /></td>
                  <td class="px-4 py-3">
                    <div v-if="canActOnRate(rate) || canRequestModification(rate) || canRespondToRate(rate) || canEditCreatedPricingRate(rate)" class="flex flex-wrap gap-1.5">
                      <template v-if="canManageRate(rate)">
                        <DhButton v-if="canActOnRate(rate)" label="Ver tarifa" size="sm" variant="secondary" @click="openSellerRate(rate)" />
                        <DhButton v-if="canRequestModification(rate)" :label="pendingModification(rate) ? 'Modificación pendiente' : isSellerRateExpired(rate) ? 'Solicitar actualización' : 'Solicitar modificación'" size="sm" variant="secondary" :disabled="pendingModification(rate)" @click="openModification(rate)" />
                        <DhButton v-if="canMarkReceived(rate)" label="Marcar recibida" size="sm"
                          :loading="receivingIds.includes(rate.id)" @click="markReceived(rate)" />
                        <template v-if="canRespondToRate(rate)">
                          <DhButton label="Aceptar" size="sm" @click="openCustomerDecision(rate, 'AcceptedByClient')" />
                          <DhButton label="Rechazar" size="sm" variant="danger" @click="openCustomerDecision(rate, 'RejectedByClient')" />
                        </template>
                      </template>
                      <DhButton v-if="canEditCreatedPricingRate(rate)" label="Modificar en Pricing" size="sm" variant="secondary" @click="editCreatedPricingRate(rate)" />
                    </div>
                    <span v-else class="whitespace-nowrap text-[11px] text-[var(--dh-text-muted)]">Solo lectura</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--dh-border)] px-4 py-3 text-xs font-semibold text-[var(--dh-text-muted)]">
            <span>{{ filteredRates.length }} tarifas · Página {{ currentPage }} de {{ totalPages }}</span>
            <div class="flex gap-2">
              <DhButton label="Anterior" size="sm" variant="secondary" :disabled="currentPage <= 1" @click="currentPage--" />
              <DhButton label="Siguiente" size="sm" variant="secondary" :disabled="currentPage >= totalPages" @click="currentPage++" />
            </div>
          </div>
        </template>
      </section>

      <section data-seller-guide="requests" class="overflow-hidden rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)]">
        <div class="flex flex-col gap-3 border-b border-[var(--dh-border)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <h3 class="font-black text-[var(--dh-text)]">{{ props.adminPreview ? 'Solicitudes a Pricing' : 'Mis solicitudes a Pricing' }}</h3>
            <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Estado de los requerimientos enviados al equipo de Pricing.</p>
          </div>
          <div class="flex min-w-0 flex-wrap items-center gap-2">
            <label for="seller-request-status-filter" class="shrink-0 text-xs font-bold text-[var(--dh-text-muted)]">Estado</label>
            <select
              id="seller-request-status-filter"
              v-model="requestStatusFilter"
              aria-label="Filtrar solicitudes a Pricing por estado"
              class="min-w-0 max-w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)] sm:max-w-[290px]"
            >
              <option value="All">Todos los estados ({{ latestRequests.length }})</option>
              <option v-for="option in requestStatusOptions" :key="option.value" :value="option.value">
                {{ option.value }} ({{ option.count }})
              </option>
            </select>
          </div>
        </div>
        <p v-if="!latestRequests.length" class="p-6 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
          Todavía no hay solicitudes registradas.
        </p>
        <p v-else-if="!filteredRequests.length" class="p-6 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
          No hay solicitudes con el estado seleccionado.
        </p>
        <div v-else class="overflow-x-auto">
          <table class="w-full min-w-[980px] text-left text-xs">
            <thead class="bg-[var(--dh-input)] text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">
              <tr><th class="px-4 py-3">Cliente</th><th class="px-4 py-3">QUO</th><th class="px-4 py-3">Origen → Destino</th><th class="px-4 py-3">Equipo</th><th class="px-4 py-3">Prioridad</th><th class="px-4 py-3">Solicitada</th><th class="px-4 py-3">Estado</th><th v-if="!props.adminPreview || props.enableSellerActions" class="px-4 py-3">Acción</th></tr>
            </thead>
            <tbody class="divide-y divide-[var(--dh-border)]">
              <tr v-for="request in filteredRequests" :key="request.id">
                <td class="px-4 py-3 font-bold text-[var(--dh-text)]">{{ request.clientName || 'Sin cliente' }}<span v-if="request.kind === 'Modification'" class="mt-1 block text-xs text-amber-500">Modificación de tarifa</span></td>
                <td class="px-4 py-3">
                  <button v-if="request.rateId && canOpenLinkedRate(request)" type="button"
                    class="text-left font-black text-[var(--dh-primary)] underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)]"
                    :aria-label="`Abrir ${linkedQuoNumber(request)}`"
                    @click="openLinkedRate(request)">
                    {{ linkedQuoNumber(request) }}
                  </button>
                  <span v-else-if="request.rateId" class="font-semibold text-[var(--dh-text)]">{{ linkedQuoNumber(request) }}</span>
                  <span v-else class="text-[var(--dh-text-muted)]">Pendiente</span>
                </td>
                <td class="px-4 py-3 text-[var(--dh-text)]">{{ request.originName || 'Origen' }} → {{ request.destinationName || 'Destino' }}</td>
                <td class="px-4 py-3 text-[var(--dh-text)]">{{ requestEquipmentLabel(request) }}</td>
                <td class="px-4 py-3"><DhBadge :label="priorityLabel(request.priority)" :variant="priorityVariant(request.priority)" /></td>
                <td class="px-4 py-3 whitespace-nowrap text-[var(--dh-text)]">{{ new Date(request.requestedAtUtc).toLocaleDateString((localeStore.locale === 'en' ? 'en-US' : 'es-CR')) }}</td>
                <td class="px-4 py-3">
                  <DhBadge :label="requestState(request)" :variant="requestStateVariant(request)" />
                  <DhButton
                    v-if="request.status === 'Returned' || request.payload?.pricingReturnHistory?.length"
                    label="Ver devolución"
                    size="sm"
                    variant="secondary"
                    class="mt-2"
                    @click="request.status === 'Returned' && canEditRequest(request) ? editRequest(request) : selectedReturnRequest = request"
                  />
                  <p v-if="request.status === 'Open' && isRequestClaimed(request)" class="mt-1 text-[10px] font-bold text-amber-500">
                    En proceso por {{ request.lockedByName || 'Pricing' }} · edición bloqueada
                  </p>
                  <p v-if="request.workStatusUpdatedAtUtc && request.status === 'Open'" class="mt-1 text-[10px] font-semibold text-[var(--dh-text-muted)]">
                    Actualizado {{ new Date(request.workStatusUpdatedAtUtc).toLocaleTimeString((localeStore.locale === 'en' ? 'en-US' : 'es-CR'), { hour: '2-digit', minute: '2-digit' }) }}
                  </p>
                </td>
                <td v-if="!props.adminPreview || props.enableSellerActions" class="px-4 py-3">
                  <div class="flex flex-wrap items-center gap-2">
                    <DhButton
                      v-if="canEditRequest(request)"
                      :label="request.status === 'Returned' ? 'Corregir y reenviar' : 'Editar solicitud'"
                      size="sm"
                      variant="secondary"
                      @click="editRequest(request)"
                    />
                    <DhButton
                      v-if="canDuplicateRequest(request)"
                      label="Duplicar"
                      size="sm"
                      variant="secondary"
                      @click="duplicateRequest(request)"
                    />
                    <span v-if="!canEditRequest(request) && !canDuplicateRequest(request)" class="text-[11px] text-[var(--dh-text-muted)]">Solo lectura</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
    <DhModal
      :open="selectedReturnRequest !== null"
      title="Detalle de la devolución"
      size="lg"
      surface="solid"
      @close="selectedReturnRequest = null"
    >
      <div v-if="selectedReturnRequest" class="space-y-5 text-[var(--dh-text)]">
        <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-4">
          <p class="text-xs font-bold uppercase tracking-wide text-[var(--dh-text-muted)]">Solicitud a Pricing</p>
          <p class="mt-1 text-base font-bold">{{ selectedReturnRequest.clientName || 'Cliente sin definir' }}</p>
          <p class="mt-2 text-sm text-[var(--dh-text-muted)]">
            {{ selectedReturnRequest.originName || 'Origen' }} → {{ selectedReturnRequest.destinationName || 'Destino' }}
          </p>
        </div>

        <section v-if="selectedReturnRequest.status === 'Returned'" class="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <h3 class="text-sm font-bold text-amber-600 dark:text-amber-300">Motivo de la devolución actual</h3>
          <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{{ requestReturnReason(selectedReturnRequest) }}</p>
        </section>

        <section>
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-sm font-bold">Historial de devoluciones</h3>
            <DhBadge :label="String(selectedReturnHistory.length)" variant="neutral" />
          </div>
          <ol v-if="selectedReturnHistory.length" class="mt-3 space-y-3">
            <li
              v-for="(entry, index) in selectedReturnHistory"
              :key="`${entry.returnedAtUtc || index}-${index}`"
              class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-bold text-[var(--dh-text-muted)]">Devolución {{ index + 1 }}</span>
                <time class="text-xs font-semibold text-[var(--dh-text-muted)]">
                  {{ entry.returnedAtUtc ? new Date(entry.returnedAtUtc).toLocaleString((localeStore.locale === 'en' ? 'en-US' : 'es-CR')) : 'Fecha no registrada' }}
                </time>
              </div>
              <p class="mt-2 text-sm font-bold">Devuelta por {{ entry.returnedByName || 'Pricing' }}</p>
              <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{{ entry.reason || 'Motivo no disponible' }}</p>
            </li>
          </ol>
          <p v-else class="mt-3 rounded-xl border border-dashed border-[var(--dh-border)] p-4 text-sm text-[var(--dh-text-muted)]">
            No hay un historial adicional registrado para esta solicitud.
          </p>
        </section>
      </div>
      <template #footer>
        <div class="flex justify-end">
          <DhButton label="Cerrar" variant="secondary" @click="selectedReturnRequest = null" />
        </div>
      </template>
    </DhModal>
  </section>
</template>
