<script setup lang="ts">
import DhDataTable from '@/shared/components/molecules/DhDataTable.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useLocale } from '@/core/stores/locale'
import { Ban, CheckCircle2, Clock3, Ellipsis, RefreshCcw, Undo2 } from 'lucide-vue-next'
import { DhDropdownMenu, type DhDropdownItem } from '@/shared/components/molecules'
import { DhBadge, DhButton } from '@/shared/components/atoms'
import { callEndpoint } from '@/core/api/callEndpoint'
import { fetchClient } from '@/core/api/fetchConfig'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { unwrapListResponse } from '@/core/api/apiResponse'
import type { SystemNotificationPush } from '@/core/realtime/notificationRealtime'
import { useToastStore } from '@/core/stores/toastStore'
import { useAuthStore } from '@/core/stores/authStore'
import { resolveRequestEquipmentLabel, resolveRequestFclAllocation } from '@/modules/pricing/utils/requestEquipmentLabel'
import { usePricingCatalogs } from '@/modules/pricing/composables/usePricingCatalogs'
import { usePricingWarehouseLabels } from '@/modules/pricing/composables/usePricingWarehouseLabels'
import { isWarehouseField, parseReviewEvidence, parseLegacyReviewCosts } from '@/modules/pricing/utils/pricingReviewEvidence'
import { RateRequestLeaseService } from '@/modules/pricing/services/rateRequestLeaseService'
import { PricingService } from '@/core/services/pricingService'
import type { RateDto } from '@/core/interfaces/pricing'

type Priority = 'Green' | 'Yellow' | 'Red'
type CancellationReason = 'Duplicate' | 'CustomerCancelled' | 'SellerCancelled' | 'Other'

type ModificationItem = { action: string; field: string; details?: string; original?: string; requested?: string }
type RequestPayload = {
  kind?: string
  modification?: { sourceRevisionNumber?: number; quote?: string; items?: ModificationItem[]; changes?: ModificationItem[]; notes?: string }
  form?: Record<string, unknown>
  requestContext?: Record<string, unknown>
  selectedPoeIds?: string[]
  selectedPoeNames?: string[]
}

interface RateRequestDto {
  id: string
  priority: Priority
  kind?: 'New' | 'Modification'
  status: 'Open' | 'Completed' | 'Cancelled'
  workStatus?: 'Working' | 'RequestedFromProvider' | null
  preparedRevisionNumber?: number | null
  requestedAtUtc: string
  dueAtUtc: string
  cancelledAtUtc?: string | null
  cancelledByName?: string | null
  cancellationReason?: CancellationReason | null
  cancellationDetails?: string | null
  lockedByUserId?: string | null
  lockedByName?: string | null
  lockExpiresAtUtc?: string | null
  rateId?: string | null
  sellerName?: string | null
  clientName?: string | null
  executiveName?: string | null
  shipmentMode?: string | null
  equipmentType?: string | null
  originName?: string | null
  destinationName?: string | null
  poeId?: string | null
  poeName?: string | null
  podId?: string | null
  podName?: string | null
  payload?: RequestPayload | null
}

interface OperationsReview {
  id: string
  caseId: string
  idtra: string
  quoNumber: string | null
  acceptedOptionId: string | null
  reason: string
  evidenceJson?: string | null
  status: 'PENDING_REVIEW' | 'REVISION_REQUIRED'
  requestedAtUtc: string
  submittedByName?: string | null
  submittedByTeam?: string | null
  dueAtUtc?: string | null
  priority?: Priority
  lockedByUserId?: string | null
  lockedByName?: string | null
  lockExpiresAtUtc?: string | null
  rateStatus?: string | null
  preparedRevisionAccepted?: boolean
  workStatus?: 'Working' | 'RequestedFromProvider' | 'AwaitingCommercial' | null
  serviceCode: string
  quotedContext?: {
    clientName?: string | null; executiveName?: string | null; polName?: string | null
    poeName?: string | null; podName?: string | null; incotermName?: string | null
    incotermCode?: string | null; containerTypeName?: string | null
    containerQuantity?: number | null; shipmentMode?: string | number | null
  } | null
  containers?: Array<{ containerTypeName: string; quantity: number }>
}
interface OperationsReviewPage { items: OperationsReview[]; total: number; page: number; pageSize: number }
// UI projection only. An Operations review is not a seller RateRequest and must
// never be sent to the seller lease, cancellation, completion or delivery APIs.
type UnifiedRequest = RateRequestDto & { operationsReview?: OperationsReview }
const props = withDefaults(defineProps<{ sellerAccess?: boolean; operationsAccess?: boolean }>(), {
  sellerAccess: true, operationsAccess: false,
})
const router = useRouter()
const localeStore = useLocale()
const toast = useToastStore()
const authStore = useAuthStore()
const pricingCatalogs = usePricingCatalogs()
const loading = ref(false)
const completingRequestId = ref<string | null>(null)
const cancellationTarget = ref<UnifiedRequest | null>(null)
const cancellationReason = ref<CancellationReason | ''>('')
const cancellationDetails = ref('')
const cancellingRequestId = ref<string | null>(null)
const returningRequestId = ref<string | null>(null)
const returnTarget = ref<UnifiedRequest | null>(null)
const returnReason = ref('')
const claimingRequestId = ref<string | null>(null)
const releasingRequestId = ref<string | null>(null)
const recoveryTarget = ref<RateRequestDto | null>(null)
const recoverySearch = ref('')
const recoveryRates = ref<RateDto[]>([])
const recoveryRateId = ref('')
const recoveryLoading = ref(false)
const recoverySaving = ref(false)
const recoveryMismatchAcknowledged = ref(false)
const requests = ref<RateRequestDto[]>([])
const resolveWarehouse = usePricingWarehouseLabels(computed(() => requests.value.flatMap(request => modificationItems(request)
  .filter(item => isWarehouseField(item.field)).flatMap(item => [item.original || '', item.requested || '']))))
const operationsReviews = ref<OperationsReview[]>([])
const opsReviewError = ref('')
const sellerRequestError = ref('')
const requestFilter = ref<'all' | 'modifications' | 'sales' | 'operations'>('all')
let loadSequence = 0
function projectOperationsReview(review: OperationsReview): UnifiedRequest {
  const quote = review.quotedContext
  // Operations' own persisted work lease and server-derived deadline. Do not
  // substitute a seller identity or renew a deadline when refreshing the queue.
  const integral = review.reason.startsWith('Recotización integral requerida:')
  const evidence = parseReviewEvidence(review.evidenceJson)
  const modes: Record<string, string> = { '1': 'FCL', '2': 'LCL', '3': 'FTL', '4': 'LTL', '5': 'Air', '6': 'AirConsol' }
  const mode = modes[String(quote?.shipmentMode)] || (typeof quote?.shipmentMode === 'string' ? quote.shipmentMode : null)
  const changes = evidence.structured ? evidence.rows : parseLegacyReviewCosts(review.reason)
  return {
    id: review.id, kind: 'Modification', status: 'Open', priority: review.priority ?? (integral ? 'Red' : 'Yellow'),
    requestedAtUtc: review.requestedAtUtc, dueAtUtc: review.dueAtUtc || '',
    lockedByUserId: review.lockedByUserId, lockedByName: review.lockedByName,
    lockExpiresAtUtc: review.lockExpiresAtUtc, workStatus: review.workStatus === 'AwaitingCommercial' ? null : review.workStatus,
    rateId: review.acceptedOptionId, clientName: quote?.clientName, executiveName: quote?.executiveName,
    equipmentType: quote?.containerTypeName, shipmentMode: mode,
    originName: quote?.polName, poeName: quote?.poeName, podName: quote?.podName,
    payload: { kind: 'Modification', modification: { quote: review.quoNumber || undefined, sourceRevisionNumber: evidence.revision ?? undefined,
      changes: changes.map(row => ({ field: row.label, action: row.action, original: row.original, requested: row.requested })) },
      form: { incotermName: quote?.incotermName || quote?.incotermCode, equipmentQuantity: quote?.containerQuantity } },
    operationsReview: review,
  }
}
const now = ref(Date.now())
let timer: number | undefined

const activeRequests = computed<UnifiedRequest[]>(() => [...requests.value, ...operationsReviews.value.map(projectOperationsReview)])
const modificationCount = computed(() => activeRequests.value.filter(isModification).length)
const sortedRequests = computed(() => {
  // Urgentes primero. Dentro de una prioridad, FIFO por fecha de recepción.
  const order: Record<Priority, number> = { Red: 0, Yellow: 1, Green: 2 }
  return activeRequests.value.filter(request => requestFilter.value === 'all' ||
    (requestFilter.value === 'modifications' && isModification(request)) ||
    (requestFilter.value === 'sales' && !request.operationsReview) ||
    (requestFilter.value === 'operations' && Boolean(request.operationsReview))).sort((left, right) =>
    order[left.priority] - order[right.priority]
    || new Date(left.requestedAtUtc).getTime() - new Date(right.requestedAtUtc).getTime()
    || left.id.localeCompare(right.id)
  )
})

function priorityLabel(priority: Priority) {
  return priority === 'Green' ? 'Verde · Regular (48–72 h)' : priority === 'Yellow' ? 'Amarillo · Prioritario (24–48 h)' : 'Rojo · Urgente (0–24 h)'
}

function priorityVariant(priority: Priority): 'success' | 'warning' | 'danger' {
  return priority === 'Green' ? 'success' : priority === 'Yellow' ? 'warning' : 'danger'
}

function formatDuration(milliseconds: number) {
  const totalMinutes = Math.max(0, Math.floor(milliseconds / 60000))
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return `${days} d ${hours} h ${minutes} min`
  if (hours > 0) return `${hours} h ${minutes} min`
  return `${minutes} min`
}

function elapsed(request: RateRequestDto) {
  return formatDuration(now.value - new Date(request.requestedAtUtc).getTime())
}

function remaining(request: RateRequestDto) {
  const difference = new Date(request.dueAtUtc).getTime() - now.value
  return difference >= 0
    ? `Restan ${formatDuration(difference)}`
    : `Vencida hace ${formatDuration(Math.abs(difference))}`
}

function isOverdue(request: RateRequestDto) {
  return new Date(request.dueAtUtc).getTime() <= now.value
}

function objectValue(request: RateRequestDto, key: string): unknown {
  const context = request.payload?.requestContext
  if (context && context[key] != null && String(context[key]).trim()) return context[key]
  const form = request.payload?.form
  return form?.[key]
}

function stringValue(request: RateRequestDto, ...keys: string[]) {
  for (const key of keys) {
    const raw = objectValue(request, key)
    const value = String(raw ?? '').trim()
    if (value) return value
  }
  return ''
}

function shipmentMode(request: RateRequestDto): string {
  return (request.shipmentMode?.trim() || stringValue(request, 'shipmentMode')).toUpperCase()
}

function isConsolidated(request: RateRequestDto): boolean {
  return ['LCL', 'LTL'].includes(shipmentMode(request))
}

function requestFclAllocation(request: RateRequestDto) {
  if (shipmentMode(request) !== 'FCL') return []
  return resolveRequestFclAllocation(request.payload?.requestContext, request.payload?.form, pricingCatalogs.containerTypes.value)
}

function equipmentLabel(request: UnifiedRequest) {
  if (isConsolidated(request)) {
    return shipmentMode(request) === 'LTL' ? 'LTL · Consolidado terrestre' : 'LCL · Consolidado'
  }
  const containers = request.operationsReview?.containers
  if (containers?.length) return [...new Set(containers.map(row => row.containerTypeName))].join(' / ')
  const allocation = requestFclAllocation(request)
  if (allocation.length) return allocation.map(row => `${row.quantity} × ${row.label}`).join(' + ')
  const catalogs = [
    ...pricingCatalogs.landEquipmentSizes.value,
    ...pricingCatalogs.landEquipmentTypes.value,
    ...pricingCatalogs.containerTypes.value,
    ...pricingCatalogs.containerSizes.value,
    ...pricingCatalogs.landEquipmentKinds.value,
    ...pricingCatalogs.containerKinds.value,
  ]
  return resolveRequestEquipmentLabel([
    request.equipmentType,
    objectValue(request, 'equipmentType'),
    objectValue(request, 'equipmentName'),
    objectValue(request, 'equipmentSize'),
    objectValue(request, 'equipmentId'),
    objectValue(request, 'containerTypeId'),
  ], catalogs)
}

function equipmentQuantity(request: UnifiedRequest) {
  if (isConsolidated(request)) return '—'
  const allocation = requestFclAllocation(request)
  if (allocation.length) return allocation.reduce((total, row) => total + row.quantity, 0)
  const quote = request.operationsReview?.quotedContext
  const containers = request.operationsReview?.containers
  if (containers?.length) return containers.reduce((sum, row) => sum + row.quantity, 0)
  if (request.operationsReview) return quote?.containerQuantity || '—'
  const raw = objectValue(request, 'equipmentQuantity')
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? value : 1
}

function modalityLabel(request: RateRequestDto) {
  const modality = stringValue(request, 'modality') || shipmentMode(request)
  return ({ FCL: 'Marítimo · FCL', LCL: 'Marítimo · LCL', FTL: 'Terrestre · FTL', LTL: 'Terrestre · LTL',
    AIR: 'Aéreo', AIRCONSOL: 'Aéreo · Consolidado', MARITIME: 'Marítimo', LAND: 'Terrestre' } as Record<string, string>)[modality.toUpperCase()]
    || modality || 'Sin definir'
}

function incotermLabel(request: RateRequestDto) {
  return stringValue(request, 'incotermName', 'incotermCode') || 'Sin definir'
}

function poeLabel(request: RateRequestDto) {
  const selectedPoeNames = request.payload?.selectedPoeNames?.filter(name => Boolean(name?.trim())) ?? []
  if (selectedPoeNames.length > 1) return selectedPoeNames.join(' / ')
  return request.poeName?.trim()
    || stringValue(request, 'poeName')
    || request.destinationName?.trim()
    || 'POE no indicado'
}

function isUuidLike(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.trim())
}

function podLabel(request: RateRequestDto) {
  const directName = request.podName?.trim() || stringValue(request, 'podName')
  if (directName && !isUuidLike(directName)) return directName

  const candidateIds = [
    request.podId?.trim(),
    stringValue(request, 'podId'),
    directName && isUuidLike(directName) ? directName : '',
  ].filter((value): value is string => Boolean(value))

  for (const id of candidateIds) {
    const catalogPod = pricingCatalogs.findById(pricingCatalogs.podPorts.value, id)
    if (catalogPod?.name?.trim()) return catalogPod.name.trim()
  }

  return 'No indicado'
}

function podOptionalForAirLcl(request: RateRequestDto) {
  return request.shipmentMode?.toUpperCase() === 'LCL'
    && stringValue(request, 'modality').toUpperCase() === 'AIR'
}

function podMissing(request: RateRequestDto) {
  return request.shipmentMode?.toUpperCase() === 'LCL'
    && !podOptionalForAirLcl(request)
    && podLabel(request) === 'No indicado'
}

function requestActions(request: UnifiedRequest): DhDropdownItem[] {
  const blocked = isLocked(request) && !isOwnLock(request)
  const busy = Boolean(claimingRequestId.value || returningRequestId.value || cancellingRequestId.value)
  if (request.operationsReview) {
    if (!authStore.hasScope('pricing.rate.update') || request.operationsReview.workStatus === 'AwaitingCommercial') return []
    const items: DhDropdownItem[] = [{ action: 'cancel', label: 'Cancelar solicitud', icon: Ban, danger: true, disabled: blocked || busy }]
    if (request.operationsReview.serviceCode === 'QUOTE_DISCREPANCY')
      items.unshift({ action: 'return', label: 'Devolver solicitud', icon: Undo2, disabled: blocked || busy })
    return items
  }

  const finishing = Boolean(completingRequestId.value || claimingRequestId.value || cancellingRequestId.value)
  const releasing = Boolean(releasingRequestId.value || claimingRequestId.value)
  const items: DhDropdownItem[] = []
  if (!request.rateId) items.push({ action: 'return', label: 'Devolver tarifa', icon: Undo2, disabled: blocked || busy })
  if (isStaleLock(request)) items.push({ action: 'release-stale', label: 'Liberar reserva inactiva', disabled: releasing })
  if (isOwnLock(request)) items.push({ action: 'release-own', label: 'Liberar mi reserva', disabled: releasing || Boolean(cancellingRequestId.value) })
  if (!isModification(request) && !request.rateId)
    items.push({ action: 'recover', label: 'Vincular existente', disabled: blocked || finishing })
  if (isModification(request))
    items.push({ action: 'send', label: canSendModification(request) ? 'Reintentar envío' : 'Guardar revisión primero',
      icon: CheckCircle2, disabled: !canSendModification(request) || isLocked(request) || finishing })
  items.push({ action: 'cancel', label: 'Cancelar solicitud', icon: Ban, danger: true, disabled: isLocked(request) || finishing })
  return items
}

function selectRequestAction(request: UnifiedRequest, action: string) {
  switch (action) {
    case 'return': return openReturn(request)
    case 'cancel': return openCancellation(request)
    case 'release-stale': return releaseStaleRequest(request)
    case 'release-own': return releaseOwnRequest(request)
    case 'recover': return openRecovery(request)
    case 'send': return completeRequest(request)
  }
}

async function readOperationsReviews(): Promise<OperationsReview[]> {
  const result = new Map<string, OperationsReview>()
  let page = 1
  let lastPage = 1
  do {
    const response = await fetchClient<OperationsReviewPage>(
      `/api/pricing/operations-reviews/?activeOnly=true&pendingWorkOnly=true&page=${page}&pageSize=100`,
      { method: 'GET', headers: { 'Cache-Control': 'no-cache' } })
    if (!Array.isArray(response.items) || !Number.isFinite(response.total) || response.pageSize <= 0)
      throw new Error('Respuesta inválida de revisiones de Operations.')
    for (const item of response.items) {
      if (item.status === 'PENDING_REVIEW' || item.status === 'REVISION_REQUIRED') result.set(item.id, item)
    }
    lastPage = Math.ceil(response.total / response.pageSize)
    if (!response.items.length && page <= lastPage) throw new Error('La bandeja cambió durante la consulta.')
    page++
  } while (page <= lastPage)
  return [...result.values()]
}
async function load() {
  const generation = ++loadSequence
  const user = authStore.userId
  const session = authStore.sessionId
  const current = () => generation === loadSequence && user === authStore.userId && session === authStore.sessionId
  loading.value = true
  opsReviewError.value = ''; sellerRequestError.value = ''
  if (!props.sellerAccess) requests.value = []
  if (!props.operationsAccess) operationsReviews.value = []
  try {
    await Promise.all([
      props.sellerAccess ? callEndpoint<unknown>({
        method: 'GET', path: '/api/pricing/rate-requests/open',
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      }).then(response => { if (current() && props.sellerAccess) requests.value = unwrapListResponse<RateRequestDto>(response) })
        .catch(() => { if (current()) { requests.value = []; sellerRequestError.value = 'No se pudieron cargar las solicitudes de Ventas.' } }) : Promise.resolve(),
      props.operationsAccess ? readOperationsReviews()
        .then(rows => { if (current() && props.operationsAccess) operationsReviews.value = rows })
        .catch(() => { if (current()) { operationsReviews.value = []; opsReviewError.value = 'No se pudieron cargar las solicitudes de Operations.' } }) : Promise.resolve(),
    ])
  } finally {
    if (current()) loading.value = false
  }
}
function openOperationsReview(review: OperationsReview) {
  if (!props.operationsAccess || !authStore.hasScope('pricing.rate.update')) return
  void router.push({ name: 'pricing-rate-request-resume', params: { requestId: review.id }, query: { source: 'operations' } })
}

function isModification(request: RateRequestDto): boolean {
  return request.kind === 'Modification' || request.payload?.kind === 'Modification'
}

function canSendModification(request: RateRequestDto): boolean {
  return isModification(request)
    && Number(request.preparedRevisionNumber || 0) >
       Number(request.payload?.modification?.sourceRevisionNumber || 0)
}

function modificationItems(request: RateRequestDto): ModificationItem[] {
  // The seller's persisted modification payload stores the diff in "changes".
  return request.payload?.modification?.changes ?? request.payload?.modification?.items ?? []
}
function actionLabel(action: ModificationItem['action']) {
  return ['Add', 'Agregar'].includes(action) ? 'Agregar'
    : ['Remove', 'Eliminar'].includes(action) ? 'Eliminar' : 'Modificar'
}
function modificationDetail(item: ModificationItem) {
  if (isWarehouseField(item.field)) return resolveWarehouse(item.original) + ' → ' + resolveWarehouse(item.requested)
  if (item.details) return item.details
  return `${item.original || '—'} → ${item.requested || '—'}`
}

function isLocked(request: RateRequestDto): boolean {
  return Boolean(request.lockedByUserId && request.lockExpiresAtUtc
    && new Date(request.lockExpiresAtUtc).getTime() > now.value)
}

function isStaleLock(request: RateRequestDto): boolean {
  // TTL is 120 seconds; absence of renewal for 45 seconds makes it recoverable.
  return isLocked(request) && !isOwnLock(request)
    && new Date(request.lockExpiresAtUtc!).getTime() <= now.value + 75000
}

function isOwnLock(request: RateRequestDto): boolean {
  return isLocked(request) && Boolean(authStore.userId)
    && request.lockedByUserId?.toLowerCase() === authStore.userId?.toLowerCase()
}

async function releaseOwnRequest(request: RateRequestDto) {
  if (releasingRequestId.value || !isOwnLock(request)) return
  releasingRequestId.value = request.id
  try {
    await RateRequestLeaseService.releaseOwn(request.id)
    toast.success('Reserva liberada', 'Esta solicitud vuelve a estar disponible para Pricing.')
    await load()
  } catch (cause) {
    toast.backendError(cause, 'No se pudo liberar su reserva. Intente nuevamente.')
    await load()
  } finally {
    releasingRequestId.value = null
  }
}

async function releaseStaleRequest(request: RateRequestDto) {
  if (releasingRequestId.value || !isStaleLock(request)) return
  releasingRequestId.value = request.id
  try {
    await RateRequestLeaseService.releaseStale(request.id)
    toast.success('Reserva inactiva liberada', 'La solicitud vuelve a estar disponible para el equipo de Pricing.')
    await load()
  } catch (cause) {
    toast.backendError(cause, 'Esta reserva se renovó o ya fue liberada. Actualice la bandeja.')
    await load()
  } finally {
    releasingRequestId.value = null
  }
}

async function continueRequest(request: RateRequestDto) {
  if (claimingRequestId.value || (isLocked(request) && !isOwnLock(request))) return
  claimingRequestId.value = request.id
  try {
    // The resume view obtains (or safely recovers) the lease after navigation.
    // A failed navigation must never reserve a request without opening it.
    await router.push({ name: 'pricing-rate-request-resume', params: { requestId: request.id } })
  } catch (error) {
    toast.backendError(error, 'La solicitud ya está siendo atendida por otra persona.')
    await load()
  } finally {
    claimingRequestId.value = null
  }
}

async function completeRequest(request: RateRequestDto) {
  if (request.status !== 'Open' || completingRequestId.value || isLocked(request)
    || !isModification(request) || !request.rateId || !canSendModification(request)) return
  try {
    completingRequestId.value = request.id
    await RateRequestLeaseService.claim(request.id)
    await RateRequestLeaseService.completeRate(request.id, request.rateId, { confirmSellerModification: true })
    toast.success('Revisión procesada', 'Se enviará automáticamente al vendedor cuando esté autorizada.')
    await load()
  } catch (error) {
    toast.backendError(error, 'No se pudo marcar la solicitud como completada.')
  } finally {
    await RateRequestLeaseService.release(request.id).catch(() => undefined)
    completingRequestId.value = null
  }
}

function openRecovery(request: RateRequestDto) {
  if (request.status !== 'Open' || isModification(request)
    || (isLocked(request) && !isOwnLock(request))) return
  recoveryTarget.value = request
  recoverySearch.value = ''
  recoveryRates.value = []
  recoveryRateId.value = ''
  recoveryMismatchAcknowledged.value = false
}

function closeRecovery() {
  if (recoverySaving.value) return
  recoveryTarget.value = null
}

async function searchExistingRates() {
  if (!recoveryTarget.value || recoveryLoading.value) return
  const search = recoverySearch.value.trim()
  if (search.length < 3) {
    toast.error('Búsqueda requerida', 'Indique al menos tres caracteres del código de la tarifa existente.')
    return
  }
  recoveryLoading.value = true
  recoveryRateId.value = ''
  recoveryMismatchAcknowledged.value = false
  recoveryRates.value = []
  try {
    const result = await PricingService.browseRates({ search, pageNumber: 1, pageSize: 20 })
    recoveryRates.value = result.items || []
    if (!recoveryRates.value.length) {
      toast.warning('Sin resultados', 'No se encontraron tarifas. Busque por el código QUO completo.')
    }
  } catch (error) {
    toast.backendError(error, 'No se pudieron consultar las tarifas existentes.')
  } finally {
    recoveryLoading.value = false
  }
}

function normalizeClient(value?: string | null) {
  return (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
}

// A seller's request only stores a client name, not a stable CRM account ID.
// A different spelling or a changed route must be disclosed, not silently linked
// and not rejected without giving Pricing a way to validate the existing quote.
const recoverySelectedRate = computed(() =>
  recoveryRates.value.find(rate => rate.id === recoveryRateId.value) ?? null
)
const recoveryClientMismatch = computed(() => {
  const requestName = recoveryTarget.value?.clientName
  const rateName = recoverySelectedRate.value?.clientName
  return Boolean(requestName?.trim() && rateName?.trim()
    && normalizeClient(requestName) !== normalizeClient(rateName))
})
const recoveryRouteMismatch = computed(() => {
  const request = recoveryTarget.value
  const rate = recoverySelectedRate.value
  if (!request || !rate) return false
  const locations = [
    [stringValue(request, 'originId'), rate.polId, request.originName, rate.polName],
    [request.poeId || stringValue(request, 'destinationId'), rate.poeId,
      request.poeName || request.destinationName, rate.poeName],
    [request.podId || stringValue(request, 'podId'), rate.podId,
      request.podName, rate.podName],
  ] as const
  return locations.some(([requestedId, quoteId, requestedName, quoteName]) => {
    if (requestedId && quoteId) return requestedId.toLowerCase() !== quoteId.toLowerCase()
    return Boolean(requestedName?.trim() && quoteName?.trim()
      && normalizeClient(requestedName) !== normalizeClient(quoteName))
  })
})
const recoveryNeedsConfirmation = computed(() =>
  recoveryClientMismatch.value || recoveryRouteMismatch.value
)
watch(recoveryRateId, () => { recoveryMismatchAcknowledged.value = false })

async function confirmRecovery() {
  const request = recoveryTarget.value
  const rate = recoverySelectedRate.value
  if (!request || !rate || recoverySaving.value || recoveryLoading.value) return
  if (recoveryNeedsConfirmation.value && !recoveryMismatchAcknowledged.value) {
    toast.warning('Verifique la tarifa', 'Revise las diferencias de cliente y ruta y confirme la vinculación expresamente.')
    return
  }

  recoverySaving.value = true
  try {
    await RateRequestLeaseService.claim(request.id, { recoverOwnLease: isOwnLock(request) })
    // complete-rate both associates an approved quote and delivers its PDF.
    // Pending-approval quotes are linked and finalized automatically when approved.
    await RateRequestLeaseService.completeRate(request.id, rate.id)
    recoveryTarget.value = null
    toast.success('Solicitud vinculada', 'Se recuperó la tarifa existente sin crear una cotización duplicada.')
    await load()
  } catch (error) {
    toast.backendError(error, 'No se pudo vincular la tarifa existente. La solicitud no se completó.')
    await load()
  } finally {
    await RateRequestLeaseService.release(request.id).catch(() => undefined)
    recoverySaving.value = false
  }
}

const cancellationReasons: { value: CancellationReason; label: string }[] = [
  { value: 'Duplicate', label: 'Solicitud duplicada' },
  { value: 'CustomerCancelled', label: 'Cancelada por el cliente' },
  { value: 'SellerCancelled', label: 'Cancelada por Ventas' },
  { value: 'Other', label: 'Otro motivo' },
]

function cancellationReasonLabel(reason?: CancellationReason | null) {
  return cancellationReasons.find((item) => item.value === reason)?.label ?? 'Sin motivo'
}

async function decideOperationsRequest(request: UnifiedRequest, outcome: 'RETURN_REQUEST' | 'CANCEL_REQUEST', reason: string) {
  const path = '/api/pricing/operations-reviews/' + request.id
  const lease = await fetchClient<{ token: string; version: number }>(path + '/claim', {
    method: 'POST', body: { recoverOwnLease: isOwnLock(request) },
  })
  try {
    await fetchClient(path + '/decision', {
      method: 'POST', body: { outcome, reason, expectedVersion: lease.version, leaseToken: lease.token },
    })
  } finally {
    await fetchClient(path + '/release', { method: 'POST', body: { token: lease.token } }).catch(() => undefined)
  }
}

function openReturn(request: UnifiedRequest) {
  if (request.status !== 'Open' || (request.rateId && !request.operationsReview)
    || (isLocked(request) && !isOwnLock(request)) || returningRequestId.value) return
  returnReason.value = ''
  returnTarget.value = request
}

function closeReturn() {
  if (returningRequestId.value) return
  returnTarget.value = null
  returnReason.value = ''
}

async function confirmReturn() {
  const request = returnTarget.value
  const reason = returnReason.value.trim()
  if (!request || returningRequestId.value) return
  if (reason.length < 10 || reason.length > 1000) {
    toast.warning('Motivo obligatorio', 'Describa la corrección necesaria (entre 10 y 1000 caracteres).')
    return
  }
  returningRequestId.value = request.id
  try {
    if (request.operationsReview) await decideOperationsRequest(request, 'RETURN_REQUEST', reason)
    else {
      await RateRequestLeaseService.claim(request.id, { recoverOwnLease: isOwnLock(request) })
      await RateRequestLeaseService.returnToSeller(request.id, reason)
    }
    returnTarget.value = null
    returnReason.value = ''
    if (request.operationsReview) toast.success('Solicitud devuelta a Operations')
    else toast.success('Tarifa devuelta a Ventas', 'La solicitud quedó devuelta por Pricing. Se notificó al vendedor por sistema y se programó el correo.')
    await load()
  } catch (error) {
    toast.backendError(error, 'No fue posible devolver la solicitud. Verifique su reserva y vuelva a intentarlo.')
    await load()
  } finally {
    if (!request.operationsReview) await RateRequestLeaseService.release(request.id).catch(() => undefined)
    returningRequestId.value = null
  }
}

function openCancellation(request: UnifiedRequest) {
  if (request.status !== 'Open' || (isLocked(request) && (!request.operationsReview || !isOwnLock(request)))
    || claimingRequestId.value || completingRequestId.value || cancellingRequestId.value) return
  cancellationTarget.value = request
  cancellationReason.value = ''
  cancellationDetails.value = ''
}

function closeCancellation() {
  if (cancellingRequestId.value) return
  cancellationTarget.value = null
}

async function confirmCancellation() {
  const request = cancellationTarget.value
  if (!request || request.status !== 'Open' || cancellingRequestId.value ||
      (isLocked(request) && (!request.operationsReview || !isOwnLock(request)))) return
  const details = cancellationDetails.value.trim()
  if (!cancellationReason.value) {
    toast.warning('Motivo requerido', 'Seleccione un motivo para cancelar la solicitud.')
    return
  }
  if (cancellationReason.value === 'Other' && !details) {
    toast.error('Detalle requerido', 'Describa por qué se está cancelando la solicitud.')
    return
  }

  cancellingRequestId.value = request.id
  try {
    // The same exclusive lease used to continue a request prevents cancellation
    // while another pricing operator is preparing the quote.
    if (request.operationsReview)
      await decideOperationsRequest(request, 'CANCEL_REQUEST', [cancellationReasonLabel(cancellationReason.value as CancellationReason), details].filter(Boolean).join('. '))
    else {
      await RateRequestLeaseService.claim(request.id)
      await RateRequestLeaseService.cancel(request.id, { reason: cancellationReason.value as CancellationReason, details, confirmation: isModification(request) ? 'CancelSellerModification' : undefined })
    }
    cancellationTarget.value = null
    toast.success('Solicitud cancelada', 'Se conservó en el historial con su motivo de cancelación.')
    await load()
  } catch (error) {
    toast.backendError(error, 'No se pudo cancelar la solicitud. Compruebe si está siendo atendida.')
    await load()
  } finally {
    if (!request.operationsReview) await RateRequestLeaseService.release(request.id).catch(() => undefined)
    cancellingRequestId.value = null
  }
}

function handleRealtimeNotification(event: Event) {
  const notification = (event as CustomEvent<SystemNotificationPush>).detail
  if (!['pricing.rate-request.created', 'pricing.rate-request.returned', 'pricing.rate-request.sla-overdue'].includes(notification?.notificationType ?? '')) return

  now.value = Date.now()
  void load()
}

function handleCompletedRequest() {
  void load()
}

useRealtimeListRefresh({ prefixes: ['/api/pricing', '/api/pricing/rates'], refresh: load })
function recoverRequests() { void load() }
watch([() => authStore.userId, () => authStore.sessionId, () => props.sellerAccess, () => props.operationsAccess], () => {
  requests.value = []; operationsReviews.value = []; void load()
})
onMounted(async () => {
  window.addEventListener('dhole:notification:realtime-connected', recoverRequests)
  window.addEventListener('focus', recoverRequests)
  await Promise.all([
    pricingCatalogs.loadAll().catch(() => undefined),
    load(),
  ])
  window.addEventListener('dhole:notification:received', handleRealtimeNotification)
  window.addEventListener('dhole:pricing:rate-request-completed', handleCompletedRequest)
  timer = window.setInterval(() => {
    now.value = Date.now()
    if (!loading.value) void load()
  }, 15000)
})

onBeforeUnmount(() => {
  ++loadSequence
  window.removeEventListener('dhole:notification:realtime-connected', recoverRequests)
  window.removeEventListener('focus', recoverRequests)
  window.removeEventListener('dhole:notification:received', handleRealtimeNotification)
  window.removeEventListener('dhole:pricing:rate-request-completed', handleCompletedRequest)
  if (timer) window.clearInterval(timer)
})
</script>

<template>
  <section class="dh-glass dh-liquid rounded-3xl p-4 sm:p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div class="flex items-center gap-2">
          <Clock3 class="h-5 w-5 text-[var(--dh-primary)]" />
          <h2 class="text-lg font-black">Solicitudes de tarifas y modificaciones</h2>
        </div>
        <p class="mt-1 text-sm font-semibold text-[var(--dh-text-muted)]">
          Bandeja unificada de Ventas y Operations. Revisa las solicitudes nuevas y modificaciones de QUO en un solo lugar.
        </p>
        <p class="mt-2 text-xs font-semibold text-[var(--dh-text-muted)]">Orden de atención: <span class="text-red-500">Rojo · Urgente (0–24 h)</span> → <span class="text-amber-500">Amarillo · Prioritario (24–48 h)</span> → <span class="text-emerald-500">Verde · Regular (48–72 h)</span>. Primero las solicitudes más antiguas de cada prioridad. El SLA se cuenta desde la recepción original de cada solicitud de Ventas u Operations.</p>
      </div>
      <DhButton variant="secondary" :disabled="loading" @click="load">
        <RefreshCcw class="h-4 w-4" /> Actualizar
      </DhButton>
    </div>

    <div class="mt-4 flex flex-wrap items-center gap-2">
      <DhButton size="sm" :variant="requestFilter === 'all' ? 'primary' : 'secondary'" label="Todas" @click="requestFilter = 'all'" />
      <DhButton size="sm" :variant="requestFilter === 'modifications' ? 'primary' : 'secondary'" :label="`Modificaciones (${modificationCount})`" @click="requestFilter = 'modifications'" />
      <DhButton v-if="sellerAccess" size="sm" :variant="requestFilter === 'sales' ? 'primary' : 'secondary'" :label="`Ventas (${requests.length})`" @click="requestFilter = 'sales'" />
      <DhButton v-if="operationsAccess" size="sm" :variant="requestFilter === 'operations' ? 'primary' : 'secondary'" :label="`Operations (${operationsReviews.length})`" @click="requestFilter = 'operations'" />
    </div>
    <p v-if="sellerRequestError || opsReviewError" role="alert" class="mt-3 text-sm font-semibold text-[var(--dh-text-muted)]">{{ sellerRequestError }} {{ opsReviewError }} Usa Actualizar para reintentar.</p>
    <div v-if="loading && !sortedRequests.length" class="py-8 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
      Cargando solicitudes…
    </div>
    <div v-else-if="!sortedRequests.length" class="mt-4 rounded-2xl border border-dashed border-[var(--dh-border)] p-6 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
      No hay solicitudes abiertas pendientes de atender.
    </div>
    <div v-else class="mt-4 min-w-0">
      <DhDataTable compact :rows="sortedRequests"
        :columns="[
          { key: 'field0', label: 'Solicitante / origen', group: 'Solicitud' },
          { key: 'field1', label: 'Cliente', group: 'Solicitud' },
          { key: 'field2', label: 'Embarque / equipo', group: 'Embarque' },
          { key: 'field3', label: 'Cant. equipos', group: 'Embarque' },
          { key: 'field4', label: 'Modalidad', group: 'Embarque' },
          { key: 'field5', label: 'POL', group: 'Ruta' },
          { key: 'field6', label: 'POE', group: 'Ruta' },
          { key: 'field7', label: 'POD', group: 'Ruta' },
          { key: 'field8', label: 'Prioridad', group: 'Gestión' },
          { key: 'field9', label: 'Estado de trabajo', group: 'Gestión' },
          { key: 'field10', label: 'Atendida por', group: 'Gestión' },
          { key: 'field11', label: 'Incoterm' },
          { key: 'field12', label: 'Tiempo', group: 'SLA' },
          { key: 'field13', label: 'Límite', group: 'SLA' },
          { key: 'actions', label: 'Acciones', align: 'right', width: '1%' }
        ]" :row-key="(request, rowIndex) => (request.operationsReview ? 'operations:' : 'sales:') + request.id" :row-clickable="false">
        <template #cell-field0="{ row: request, index: rowIndex }"><div>
              <template v-if="request.operationsReview">
                <DhBadge label="Operations" variant="primary" />
                <p class="mt-1 font-bold">{{ request.operationsReview.idtra }}</p>
              </template>
              <template v-else>
                <DhBadge label="Ventas" variant="neutral" />
                <strong class="mt-1 block">{{ request.executiveName || request.sellerName || 'Vendedor' }}</strong>
              </template>
            </div></template>
        <template #cell-field1="{ row: request, index: rowIndex }"><div>
              <strong class="block max-w-60 leading-5 text-[var(--dh-text)]">{{ request.clientName || 'Cliente sin definir' }}</strong>
              <div v-if="request.operationsReview && isModification(request)" class="mt-1 max-w-60 break-words text-xs text-[var(--dh-text-muted)]">
                <p>Solicitado por: {{ request.operationsReview.submittedByName || 'No registrado' }}</p>
                <p>Equipo: {{ request.operationsReview.submittedByTeam || 'No registrado' }}</p>
              </div>
              <div v-if="isModification(request)" class="mt-1 text-xs">
                <DhBadge :label="`Modificación · ${request.payload?.modification?.quote || (request.operationsReview ? 'QUO vinculada' : 'REV ' + (request.payload?.modification?.sourceRevisionNumber || 1))}`" variant="warning" />
                <div v-for="(item, index) in modificationItems(request).slice(0, 3)" :key="index" class="mt-1 max-w-72 truncate text-[var(--dh-text-muted)]" :title="actionLabel(item.action) + ' · ' + item.field + ': ' + modificationDetail(item)">
                  {{ actionLabel(item.action) }} · {{ item.field }}: {{ modificationDetail(item) }}
                </div>
                <p v-if="modificationItems(request).length > 3" class="mt-1">+ {{ modificationItems(request).length - 3 }} cambios</p>
                <p v-if="request.operationsReview && !modificationItems(request).length" class="mt-1 max-w-72 truncate text-[var(--dh-text-muted)]" :title="request.operationsReview.reason">{{ request.operationsReview.reason }}</p>
              </div>
            </div></template>
        <template #cell-field2="{ row: request, index: rowIndex }"><div><strong>{{ equipmentLabel(request) }}</strong></div></template>
        <template #cell-field3="{ row: request, index: rowIndex }"><div class="font-black">{{ equipmentQuantity(request) }}</div></template>
        <template #cell-field4="{ row: request, index: rowIndex }"><div class="font-bold">{{ modalityLabel(request) }}</div></template>
        <template #cell-field5="{ row: request, index: rowIndex }"><div class="font-bold">{{ request.originName || 'Origen no indicado' }}</div></template>
        <template #cell-field6="{ row: request, index: rowIndex }"><div class="font-bold">{{ poeLabel(request) }}</div></template>
        <template #cell-field7="{ row: request, index: rowIndex }"><div>
              <span v-if="request.operationsReview && !request.podName" class="text-[var(--dh-text-muted)]">—</span>
              <DhBadge v-else-if="!podMissing(request)" :label="podOptionalForAirLcl(request) && podLabel(request) === 'No indicado' ? 'POD opcional' : podLabel(request)" :variant="podOptionalForAirLcl(request) && podLabel(request) === 'No indicado' ? 'neutral' : 'primary'" />
              <DhBadge v-else label="POD no indicado" variant="danger" />
            </div></template>
        <template #cell-field8="{ row: request, index: rowIndex }"><div ><DhBadge :label="priorityLabel(request.priority)" :variant="priorityVariant(request.priority)" /></div></template>
        <template #cell-field9="{ row: request, index: rowIndex }"><div>
              <DhBadge :label="request.workStatus === 'RequestedFromProvider' ? 'Solicitado a proveedor' : request.workStatus === 'Working' ? 'Trabajando' : 'Pendiente'"
                :variant="request.workStatus === 'Working' ? 'success' : request.workStatus === 'RequestedFromProvider' ? 'warning' : 'neutral'" />
            </div></template>
        <template #cell-field10="{ row: request, index: rowIndex }"><div>
              <span v-if="request.operationsReview?.workStatus === 'AwaitingCommercial'" class="font-semibold text-[var(--dh-text-muted)]"> {{ request.operationsReview.preparedRevisionAccepted ? 'Aceptada · conciliación pendiente' : 'Pendiente de aprobación comercial' }}</span>
              <span v-else-if="isLocked(request)" class="font-bold text-amber-600 dark:text-amber-300">
                {{ request.lockedByName || 'Otro usuario' }}
                <span class="block text-xs font-medium">{{ isOwnLock(request) ? 'Reservada por usted · Puede retomarla' : 'En proceso · Bloqueada' }}</span>
              </span>
              <span v-else class="font-semibold text-emerald-600 dark:text-emerald-400">Disponible</span>
            </div></template>
        <template #cell-field11="{ row: request, index: rowIndex }"><div class="font-bold">{{ incotermLabel(request) }}</div></template>
        <template #cell-field12="{ row: request, index: rowIndex }"><div><strong>{{ elapsed(request) }}</strong><p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Recibida: {{ new Date(request.requestedAtUtc).toLocaleString((localeStore.locale === 'en' ? 'en-US' : 'es-CR')) }}</p></div></template>
        <template #cell-field13="{ row: request, index: rowIndex }"><div>
              <span v-if="!request.dueAtUtc" class="text-[var(--dh-text-muted)]">SLA no disponible</span>
              <template v-else>
              <strong :class="isOverdue(request) ? 'text-red-600 dark:text-red-300' : 'text-[var(--dh-text)]'">{{ remaining(request) }}</strong>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ new Date(request.dueAtUtc).toLocaleString((localeStore.locale === 'en' ? 'en-US' : 'es-CR')) }}</p>
              </template>
            </div></template>
        <template #cell-actions="{ row: request }">
          <div class="flex items-center justify-end gap-1 whitespace-nowrap">
            <DhButton v-if="request.operationsReview && authStore.hasScope('pricing.rate.update')" size="sm"
              :disabled="isLocked(request) && !isOwnLock(request)" @click="openOperationsReview(request.operationsReview)">
              {{ isOwnLock(request) ? 'Retomar mi trabajo' : isLocked(request) ? 'En proceso' : 'Revisar cambios' }}
            </DhButton>
            <DhButton v-else-if="!request.operationsReview" size="sm"
              :disabled="(isLocked(request) && !isOwnLock(request)) || Boolean(claimingRequestId) || Boolean(cancellingRequestId)"
              @click="continueRequest(request)">
              {{ claimingRequestId === request.id ? 'Abriendo…' : isOwnLock(request) ? 'Retomar mi trabajo' : isLocked(request) ? 'En proceso' : isModification(request) ? 'Revisar cambios' : 'Continuar tarifa' }}
            </DhButton>
            <span v-else class="text-xs text-[var(--dh-text-muted)]">Solo consulta</span>
            <DhDropdownMenu v-if="requestActions(request).length" :items="requestActions(request)" portaled class="shrink-0"
              @select="selectRequestAction(request, $event)">
              <DhButton :icon="Ellipsis" size="sm" variant="secondary" class="min-w-9 shrink-0 max-sm:min-w-11"
                aria-label="Más acciones" title="Más acciones" aria-haspopup="true" />
            </DhDropdownMenu>
          </div>
        </template>
      </DhDataTable>
    </div>
    <Teleport to="body">
      <div v-if="returnTarget" data-dh-overlay="modal"
        class="fixed inset-0 z-[150] flex items-center justify-center bg-black/65 p-2 sm:p-4"
        @click.self="closeReturn">
        <div role="dialog" aria-modal="true" aria-labelledby="return-rate-request-title"
          class="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border border-[var(--dh-border)] bg-white shadow-2xl dark:bg-[#14211d]">
          <div class="dh-scrollbar min-h-0 overflow-y-auto p-4 sm:p-6">
            <h3 id="return-rate-request-title" class="flex items-center gap-2 text-xl font-black">
              <Undo2 class="h-5 w-5 text-amber-500" /> {{ returnTarget.operationsReview ? 'Devolver solicitud a Operations' : 'Devolver tarifa' }}
            </h3>
            <p class="mt-3 text-sm font-semibold text-[var(--dh-text-muted)]">
              {{ returnTarget.clientName || 'Cliente sin definir' }} · {{ returnTarget.originName || 'Origen' }} → {{ returnTarget.destinationName || 'Destino' }}
            </p>
            <p class="mt-2 text-sm text-[var(--dh-text-muted)]">
              {{ returnTarget.operationsReview
                ? 'El equipo operativo recibirá una notificación y podrá corregir y reenviar la solicitud.'
                : 'El vendedor recibirá una notificación interna y un correo con el motivo. La solicitud quedará disponible para corregir y reenviar.' }}
            </p>
            <label for="rate-request-return-reason" class="mt-5 block text-sm font-bold">Motivo de devolución <span class="text-red-500">*</span></label>
            <textarea id="rate-request-return-reason" v-model="returnReason"
              :disabled="Boolean(returningRequestId)" maxlength="1000" rows="5"
              placeholder="Indique claramente qué dato está incorrecto y cómo debe corregirlo…"
              class="mt-2 w-full resize-y rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]" />
            <p class="mt-1 text-right text-xs text-[var(--dh-text-muted)]">{{ returnReason.trim().length }} / 1000 · mínimo 10 caracteres</p>
            <div class="mt-6 flex flex-wrap justify-end gap-2">
              <DhButton variant="secondary" :disabled="Boolean(returningRequestId)" @click="closeReturn">Volver</DhButton>
              <DhButton :disabled="Boolean(returningRequestId) || returnReason.trim().length < 10 || returnReason.trim().length > 1000"
                @click="confirmReturn">
                <Undo2 class="h-4 w-4" /> {{ returningRequestId ? 'Devolviendo…' : 'Confirmar devolución' }}
              </DhButton>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
    <Teleport to="body">
      <div
        v-if="cancellationTarget"
        data-dh-overlay="modal"
        class="fixed inset-0 z-[150] flex items-center justify-center bg-black/65 p-2 sm:p-4"
        @click.self="closeCancellation"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-rate-request-title"
          class="dh-glass dh-liquid flex max-h-[calc(100dvh-1rem)] w-full max-w-lg flex-col overflow-hidden rounded-[28px] border border-[var(--dh-border)] shadow-2xl sm:max-h-[calc(100dvh-2rem)]"
        >
          <div class="dh-scrollbar min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
            <div class="flex items-center gap-3">
              <Ban class="h-6 w-6 text-red-500" />
              <h3 id="cancel-rate-request-title" class="text-xl font-black">{{ cancellationTarget.operationsReview ? 'Cancelar solicitud de modificación' : 'Cancelar solicitud de tarifa' }}</h3>
            </div>
            <p class="mt-3 text-sm font-semibold text-[var(--dh-text-muted)]">
              {{ cancellationTarget.clientName || 'Cliente sin definir' }} ·
              {{ cancellationTarget.originName || 'Origen' }} →
              {{ cancellationTarget.podName || cancellationTarget.destinationName || 'Destino' }}
            </p>
            <p class="mt-2 text-sm text-[var(--dh-text-muted)]">
              La solicitud dejará de estar pendiente. No se eliminará ninguna cotización ya generada.
            </p>
            <label for="rate-request-cancel-reason" class="mt-5 block text-sm font-bold">
              Motivo de cancelación <span class="text-red-500">*</span>
            </label>
            <select id="rate-request-cancel-reason" v-model="cancellationReason"
              :disabled="Boolean(cancellingRequestId)"
              class="mt-2 w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3 text-sm font-semibold text-[var(--dh-text)]">
              <option value="" disabled>Seleccione un motivo</option>
              <option v-for="reason in cancellationReasons" :key="reason.value" :value="reason.value">{{ reason.label }}</option>
            </select>
            <label for="rate-request-cancel-details" class="mt-4 block text-sm font-bold">
              Observación {{ cancellationReason === 'Other' ? '(obligatoria)' : '(opcional)' }}
            </label>
            <textarea id="rate-request-cancel-details" v-model="cancellationDetails"
              :disabled="Boolean(cancellingRequestId)" maxlength="500" rows="3"
              placeholder="Indique más información para el historial…"
              class="mt-2 w-full resize-y rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3 text-sm text-[var(--dh-text)]"
            />
            <div class="mt-6 flex flex-wrap justify-end gap-2">
              <DhButton variant="secondary" :disabled="Boolean(cancellingRequestId)" @click="closeCancellation">Volver</DhButton>
              <DhButton
                class="!bg-red-600 !text-white hover:!bg-red-700"
                :disabled="Boolean(cancellingRequestId) || !cancellationReason || (cancellationReason === 'Other' && !cancellationDetails.trim())"
                @click="confirmCancellation"
              >
                <Ban class="h-4 w-4" /> {{ cancellingRequestId ? 'Cancelando…' : 'Confirmar cancelación' }}
              </DhButton>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
    <Teleport to="body">
      <div v-if="recoveryTarget" data-dh-overlay="modal"
        class="fixed inset-0 z-[150] flex items-center justify-center bg-black/65 p-2 sm:p-4"
        @click.self="closeRecovery">
        <div role="dialog" aria-modal="true" aria-labelledby="recover-rate-request-title"
          class="dh-glass dh-liquid flex max-h-[calc(100dvh-1rem)] w-full max-w-xl flex-col overflow-hidden rounded-[28px] border border-[var(--dh-border)] shadow-2xl">
          <div class="dh-scrollbar min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
            <h3 id="recover-rate-request-title" class="text-xl font-black">Vincular una tarifa ya creada</h3>
            <p class="text-sm text-[var(--dh-text-muted)]">
              Solicitud de <strong>{{ recoveryTarget.clientName }}</strong>.
              Busque la tarifa existente por su código QUO y verifique el cliente y la ruta antes de vincularla.
              No se creará una segunda cotización.
            </p>
            <div class="flex gap-2">
              <input v-model="recoverySearch" type="search" placeholder="Ej. QUO-00000-000319"
                class="min-w-0 flex-1 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3 text-sm text-[var(--dh-text)]"
                :disabled="recoveryLoading || recoverySaving" @keydown.enter.prevent="searchExistingRates" />
              <DhButton :disabled="recoveryLoading || recoverySaving" @click="searchExistingRates">
                {{ recoveryLoading ? 'Buscando…' : 'Buscar' }}
              </DhButton>
            </div>
            <div v-if="recoveryRates.length" class="max-h-64 space-y-2 overflow-y-auto">
              <label v-for="rate in recoveryRates" :key="rate.id"
                class="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--dh-border)] p-3 text-sm">
                <input v-model="recoveryRateId" type="radio" :value="rate.id" name="recovery-rate"
                  :disabled="recoverySaving" class="mt-1" />
                <span class="min-w-0">
                  <strong class="block">{{ rate.quoNumber || rate.rateCode }}</strong>
                  <span class="block">{{ rate.clientName || 'Cliente sin definir' }}</span>
                  <span class="block text-xs text-[var(--dh-text-muted)]">
                    {{ rate.status }} · {{ rate.originName || rate.polName || 'Origen' }} →
                    {{ rate.poeName || rate.destinationName || 'Destino' }}
                  </span>
                </span>
              </label>
            </div>
            <div v-if="recoverySelectedRate" class="space-y-2 rounded-xl border border-[var(--dh-border)] p-3 text-sm" role="status">
              <p class="font-bold">Verifique la solicitud y la QUO antes de vincular</p>
              <p>Solicitud: <strong>{{ recoveryTarget.clientName || 'Cliente sin definir' }}</strong> · {{ recoveryTarget.originName || 'Origen no indicado' }} → {{ recoveryTarget.poeName || recoveryTarget.destinationName || 'Destino no indicado' }}</p>
              <p>QUO: <strong>{{ recoverySelectedRate.clientName || 'Cliente sin definir' }}</strong> · {{ recoverySelectedRate.polName || 'Origen no indicado' }} → {{ recoverySelectedRate.poeName || 'Destino no indicado' }}</p>
              <p v-if="recoveryClientMismatch" class="font-semibold text-red-600 dark:text-red-400">El nombre del cliente no coincide.</p>
              <p v-if="recoveryRouteMismatch" class="font-semibold text-amber-600 dark:text-amber-400">La ruta de la tarifa no coincide con la solicitud.</p>
              <label v-if="recoveryNeedsConfirmation" class="flex cursor-pointer items-start gap-2 rounded-lg bg-[var(--dh-card)] p-3">
                <input v-model="recoveryMismatchAcknowledged" type="checkbox" class="mt-1" :disabled="recoverySaving" />
                <span>He verificado que esta QUO corresponde a la solicitud, a pesar de las diferencias indicadas. Confirmo expresamente su vinculación y el envío al vendedor.</span>
              </label>
            </div>
            <div class="flex flex-wrap justify-end gap-2">
              <DhButton variant="secondary" :disabled="recoverySaving" @click="closeRecovery">Cancelar</DhButton>
              <DhButton :disabled="!recoverySelectedRate || recoverySaving || recoveryLoading || (recoveryNeedsConfirmation && !recoveryMismatchAcknowledged)" @click="confirmRecovery">
                {{ recoverySaving ? 'Vinculando…' : 'Confirmar vinculación' }}
              </DhButton>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>
