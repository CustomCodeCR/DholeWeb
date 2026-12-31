<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Check, ArrowLeft, RefreshCw, ClipboardCheck } from 'lucide-vue-next'
import { DhBadge, DhButton, DhSelect, DhTextarea } from '@/shared/components/atoms'
import { DhCard, DhDataTable, type DhTableColumn } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import PricingAlternativeWizardCrystal from '@/modules/pricing/components/PricingAlternativeWizardCrystal.vue'
import PricingSellerHandoffPreview from '@/modules/pricing/components/PricingSellerHandoffPreview.vue'
import { usePricingWarehouseLabels } from '@/modules/pricing/composables/usePricingWarehouseLabels'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import { commercialDecisionValue, buildOperationsMeasurementDraft, parsePricingFieldDecisions, parseReviewEvidence, projectOperationsHandoff, parseLegacyReviewCosts, recoverLegacyCostEvidence, costDisplay, isWarehouseField, operationsHandoffReference, buildVerifiedOperationsCostDraft, buildOperationsWeightDraft, buildOperationsExwDraft, buildOperationsFieldDraft, buildOperationsAdditionalCostDraft, buildVerifiedOperationsCargoDraft, buildVerifiedOperationsEquipmentWeightDraft, verifiedEquipmentWeights, operationsCargoDraftFields } from '@/modules/pricing/utils/pricingReviewEvidence'
import { costCategoryLabel, chargeBasisLabel } from '@/modules/operations/utils/costCheckPresentation'
import { fetchClient } from '@/core/api/fetchConfig'
import { ApiError } from '@/core/api/apiErrorHandler'
import { operationsApi, type OperationsQuoteComparison, type OperationsQuoteComparisonRow } from '@/modules/operations/services/operationsApi'
import { PricingService } from '@/core/services/pricingService'
import { toastText, useToastStore } from '@/core/stores/toastStore'
import { normalizeToastError } from '@/core/api/toastError'
import { useAuthStore } from '@/core/stores/authStore'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'

interface PricingOperationsReview {
  fieldDecisions?: { field: string; label: string; outcome: FieldAction | null }[]
  id: string
  operationsRequestId: string
  caseId: string
  idtra: string
  quoteId: string | null
  acceptedOptionId: string | null
  serviceCode: string
  reason: string
  evidenceJson?: string | null
  quoNumber?: string | null
  quotedContext?: { clientName?: string | null; executiveName?: string | null; polName?: string | null; poeName?: string | null; podName?: string | null; incotermName?: string | null; containerTypeName?: string | null; shipmentMode?: string | number | null } | null
  status: string
  requestedAtUtc: string
  submittedByName?: string | null
  submittedByTeam?: string | null
  submittedAtUtc?: string | null
  dueAtUtc?: string | null
  priority?: 'Red' | 'Yellow' | 'Green'
  lockedByUserId?: string | null
  lockedByName?: string | null
  lockExpiresAtUtc?: string | null
  workStatus?: 'Working' | 'RequestedFromProvider' | 'AwaitingOperations' | 'CorrectionRequested' | 'AwaitingCommercial' | null
  decidedAtUtc: string | null
  decidedBy?: string | null
  decisionReason: string | null
  preparedRevisionNumber?: number | null
  rateStatus?: string | null
  preparedRevisionAccepted?: boolean
  canContinuePreparedRevision?: boolean
  version: number
  workVersion?: number
  preferredPricingStep?: 5 | 7 | null
}
interface PagedReview { items: PricingOperationsReview[]; total: number; page: number; pageSize: number }

const props = defineProps<{ reviewId?: string }>()
const router = useRouter()
const route = useRoute()
const targetReviewId = computed(() => props.reviewId || (typeof route.query.reviewId === 'string' ? route.query.reviewId : ''))
let autoOpenReviewId = ''
const auth = useAuthStore()
const toast = useToastStore()
const canReview = computed(() =>
  auth.hasScope('pricing.rate.update') ||
  auth.hasScope('pricing.rate.approve-low-margin') ||
  auth.hasRole('SuperUsuario') || auth.hasRole('SuperAdmin'))
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')
const page = ref(1)
const pageSize = 25
const total = ref(0)
const rows = ref<PricingOperationsReview[]>([])
const selected = ref<PricingOperationsReview | null>(null)
const decision = ref('')
const showWizard = ref(false)
const wizardAnchor = ref<HTMLElement | null>(null)
const decisionAnchor = ref<HTMLElement | null>(null)
const showPendingHighlight = ref(false)
async function revealPendingDecisions(refresh = false) {
  if (refresh) await load(true)
  showPendingHighlight.value = true
  await nextTick()
  decisionAnchor.value?.focus({ preventScroll: true })
  decisionAnchor.value?.scrollIntoView({ block: 'start' })
}
const recoveringLegacy = ref(false)
const recoveryTimedOut = ref(false)
let recoveryStartedAt = 0
let recoveryRetried = false
let recoveryTimer: number | undefined
const lease = ref<{ reviewId: string; token: string; ownerName: string; expiresAtUtc: string } | null>(null)
const leaseWarning = ref('')
const claiming = ref(false)
const workStatusSaving = ref(false)
const leaseClock = ref(Date.now())
const validLease = computed(() => !!lease.value && lease.value.reviewId === selected.value?.id &&
  Date.parse(lease.value.expiresAtUtc) > leaseClock.value && !leaseWarning.value)
let leaseTimer: number | undefined
let renewing = false
let claimGeneration = 0
const leaseKey = (id: string) => 'dhole:pricing:operations-lease:' + (auth.userId || '') + ':' + id
function clearLocalLease() {
  claimGeneration++
  claiming.value = false
  const previous = lease.value
  recoveringLegacy.value = false
  recoveryTimedOut.value = false
  recoveryStartedAt = 0
  recoveryRetried = false
  lease.value = null
  leaseWarning.value = ''
  if (previous) void fetchClient('/api/pricing/operations-reviews/' + previous.reviewId + '/release',
    { method: 'POST', body: { token: previous.token } }).then(() => {
      if (sessionStorage.getItem(leaseKey(previous.reviewId)) === previous.token)
        sessionStorage.removeItem(leaseKey(previous.reviewId))
    }).catch(() => undefined)
}
async function claimReview(recoverOwnLease = false) {
  const review = selected.value
  if (!review || (!canEditReview(review) && !canRecoverLegacyExw(review)) || claiming.value) return
  const generation = ++claimGeneration
  const user = auth.userId
  const legacy = needsHistoricalEvidence(review)
  if (legacy && !recoveringLegacy.value) {
    recoveryStartedAt = Date.now()
    recoveryRetried = false
    recoveryTimedOut.value = false
  }
  const key = leaseKey(review.id)
  claiming.value = true
  leaseWarning.value = ''
  try {
    const result = await fetchClient<{ token: string; ownerName: string; expiresAtUtc: string; workStatus: 'Working' | 'RequestedFromProvider'; version: number; workVersion: number; recoveryPending?: boolean; resumedDecisions?: boolean }>(
      '/api/pricing/operations-reviews/' + review.id + '/claim', { method: 'POST', body: { token: sessionStorage.getItem(key), recoverOwnLease } })
    if (generation !== claimGeneration || selected.value?.id !== review.id || auth.userId !== user) {
      if (auth.userId === user) void fetchClient('/api/pricing/operations-reviews/' + review.id + '/release', { method: 'POST', body: { token: result.token } }).catch(() => undefined)
      return
    }
    if (!legacy && result.version !== review.version && !result.resumedDecisions) {
      await fetchClient('/api/pricing/operations-reviews/' + review.id + '/release',
        { method: 'POST', body: { token: result.token } }).catch(() => undefined)
      sessionStorage.removeItem(key)
      if (generation === claimGeneration) {
        await load()
        leaseWarning.value = 'La solicitud cambió. Revise las diferencias actualizadas y vuelva a tomarla.'
      }
      return
    }
    sessionStorage.setItem(key, result.token)
    lease.value = { reviewId: review.id, token: result.token, ownerName: result.ownerName, expiresAtUtc: result.expiresAtUtc }
    leaseClock.value = Date.now()
    const currentReview = selected.value!
    selected.value = { ...currentReview, lockedByUserId: user, lockedByName: result.ownerName, lockExpiresAtUtc: result.expiresAtUtc, workStatus: result.workStatus,
      // A recovery may commit between claim and refresh. Preserve the loaded
      // evidence version until the canonical response is actually read.
      version: legacy ? currentReview.version : Math.max(currentReview.version, result.version), workVersion: Math.max(currentReview.workVersion ?? 0, result.workVersion) }
    if (legacy && needsHistoricalEvidence(selected.value)) {
      recoveringLegacy.value = result.recoveryPending === true
      if (!recoveringLegacy.value) recoveryTimedOut.value = true
      // Reserve the same request now; mount the editor only after its actual
      // structured changes and exact accepted reference are available.
      showWizard.value = true
      if (result.version !== review.version || !recoveringLegacy.value) void load()
      return
    }
    recoveringLegacy.value = false
    if (result.resumedDecisions) {
      await load(true)
      return
    }
    if (isAwaitingCommercialDecision(selected.value) && !canEvaluatePendingFields.value) return
    if (hasSavedRevision(review) && !pendingSavedRevision.value &&
        /^Revisión \d+ guardada; conciliación operativa pendiente\.$/i.test(review.decisionReason || '')) {
      // An in-flight handoff is recoverable without another save. A confirmed
      // mismatch must still open the wizard so Pricing can correct the cost.
      void recoverExistingRevision()
    }
  } catch (cause) {
    if (generation === claimGeneration) {
      recoveringLegacy.value = false
      leaseWarning.value = cause instanceof Error ? cause.message : 'No se pudo reservar la solicitud.'
    }
  } finally {
    if (generation === claimGeneration) claiming.value = false
  }
}
async function renewReviewLease() {
  leaseClock.value = Date.now()
  const current = lease.value
  if (!current || renewing || claiming.value || leaseWarning.value) return
  renewing = true
  try {
    const result = await fetchClient<{ expiresAtUtc: string }>('/api/pricing/operations-reviews/' + current.reviewId + '/heartbeat',
      { method: 'POST', body: { token: current.token } })
    if (lease.value?.token === current.token) lease.value = { ...current, expiresAtUtc: result.expiresAtUtc }
  } catch {
    if (lease.value?.token === current.token) leaseWarning.value = 'Se perdió la reserva. Recupérela antes de guardar.'
  } finally { renewing = false }
}
async function setOperationsWorkStatus(workStatus: 'Working' | 'RequestedFromProvider') {
  const current = lease.value
  if (!current || !validLease.value || !selected.value || workStatusSaving.value || selected.value.workStatus === workStatus) return
  workStatusSaving.value = true
  try {
    const result = await fetchClient<{ workStatus: 'Working' | 'RequestedFromProvider'; version: number; workVersion: number }>(
      '/api/pricing/operations-reviews/' + current.reviewId + '/work-status', { method: 'PATCH', body: { token: current.token, workStatus } })
    if (selected.value?.id === current.reviewId && lease.value?.token === current.token &&
        result.version === selected.value.version && result.workVersion >= (selected.value.workVersion ?? 0))
      selected.value = { ...selected.value, workStatus: result.workStatus, workVersion: result.workVersion }
    toast.success(toastText('actions.pricingReviewWorkSaved'))
  } catch (cause) { toast.backendError(cause, undefined, toastText('actions.pricingReviewWorkFailed')) }
  finally { workStatusSaving.value = false }
}
const pendingSavedRevision = ref<{ rateId: string; revisionNumber: number } | null>(null)
const currencyLabels = ref<Record<string, string>>({})
const evidence = computed(() => parseReviewEvidence(selected.value?.evidenceJson))
const fieldHistory = computed(() => parsePricingFieldDecisions(selected.value?.evidenceJson))
type FieldAction = 'APPLY' | 'DOES_NOT_APPLY'
const fieldBusy = ref<Record<string, FieldAction>>({})
const fieldErrors = ref<Record<string, string>>({})
const fieldDecisionValues = new Map<string, string>()
let decisionRunning = false
const decisionEvidence = computed(() => {
  try { return JSON.parse(selected.value?.evidenceJson || '{}') }
  catch { return {} }
})
const awaitingApply = ref<string[]>([])
const pendingNoApply = computed<string[]>(() => decisionEvidence.value.pricingPendingNoApply ?? [])
const noApplyFields = computed(() => new Set(selected.value?.fieldDecisions
  ?.filter(row => row.outcome === 'DOES_NOT_APPLY').map(row => row.field)))
const pendingFields = computed(() => evidence.value.rows.filter(row =>
  !appliedFields.value.includes(row.field) && !noApplyFields.value.has(row.field)).map(row => row.field))
const pendingLabels = computed(() => evidence.value.rows.filter(row => pendingFields.value.includes(row.field)).map(row => row.label))
const actorNames = ref<Record<string, string>>({})
watch([evidence, fieldHistory, () => auth.userId], async ([current, historical, user]) => {
  if (!user || !auth.hasScope('operations.audit.read')) return
  const ids = [...new Set([
    ...current.rows.map(row => row.change?.actorId),
    ...historical.flatMap(row => [row.change?.actorId, row.decidedBy]),
  ].filter((id): id is string => Boolean(id && !actorNames.value[id])))]
  try {
    for (let offset = 0; offset < ids.length; offset += 50) {
      const result = await operationsApi.auditActors(ids.slice(offset, offset + 50))
      if (auth.userId !== user) return
      actorNames.value = { ...actorNames.value,
        ...Object.fromEntries(result.items.map(person => [person.id, person.displayName || person.userName])) }
    }
  } catch { /* Stable actor IDs remain available when the directory cannot resolve names. */ }
})
const actorName = (id: string) => actorNames.value[id] || id || 'Sin registro'
watch(() => selected.value?.id, () => {
  fieldBusy.value = {}; fieldErrors.value = {}; awaitingApply.value = []
  fieldDecisionValues.clear()
  showPendingHighlight.value = false
})
const appliedFields = computed(() => evidence.value.rows.map(row => row.field).filter(field =>
  selected.value?.fieldDecisions
    ? selected.value.fieldDecisions.some(row => row.field === field && row.outcome === 'APPLY')
    : Object.hasOwn(decisionEvidence.value.pricingApplications ?? {}, field)))

const legacyRows = computed(() => !selected.value?.evidenceJson?.trim() ? parseLegacyReviewCosts(selected.value?.reason) : [])
const historicalRevisions = ref<Awaited<ReturnType<typeof PricingService.getRateRevisions>>>([])
const recoveredEvidence = computed(() => recoverLegacyCostEvidence(legacyRows.value, historicalRevisions.value, currencyLabels.value))
const comparisonChanges = computed(() => evidence.value.structured ? evidence.value.rows : recoveredEvidence.value.rows)
const requestedCargoVolumes = computed(() => comparisonChanges.value.find(row => row.cargoVolumes)?.cargoVolumes)
const appliedChanges = computed(() => comparisonChanges.value.filter(row =>
  appliedFields.value.includes(row.field)))
const originalRevision = computed(() => evidence.value.revision ?? recoveredEvidence.value.revision)
const requestedCostRows = computed(() => comparisonChanges.value.filter(row => row.field.startsWith('cost:') &&
  (appliedFields.value.includes(row.field) || (!noApplyFields.value.has(row.field) && operationsExwDraft.value &&
    (row.field === 'cost:pickup:unquoted' || row.category === 'Freight' || row.category === 'OriginCharge' ||
      row.additionalCost?.area === 'ORIGIN')))))
const operationsCostDraft = computed(() => buildVerifiedOperationsCostDraft(requestedCostRows.value,
  historicalRevisions.value, originalRevision.value, selected.value?.acceptedOptionId, currencyLabels.value))
const operationsMeasurementDraft = computed(() => buildOperationsMeasurementDraft(appliedChanges.value))
const operationsHasWeightChange = computed(() => !operationsEquipmentWeightDraft.value.length && !operationsCargoDraft.value.length && appliedChanges.value.some(row =>
  row.field === 'weightValue' && !operationsMeasurementDraft.value.some(change => change.field === row.field)))
const operationsWeightDraft = computed(() => evidence.value.structured ? buildOperationsWeightDraft(
  appliedChanges.value, historicalRevisions.value, originalRevision.value, selected.value?.acceptedOptionId) : null)
const operationsExwDraft = computed(() => {
  if (!evidence.value.structured || differenceRows.value.some(row => row.field === 'pickupAddress' && row.validated))
    return null
  const changes = appliedChanges.value
  const pickup = comparisonChanges.value.find(row => row.field === 'pickupAddress')
  // The operational pickup is a prerequisite of the selected EXW scenario.
  const fields = pickup && !changes.some(row => row.field === 'pickupAddress') ? [...changes, pickup] : changes
  return buildOperationsExwDraft(fields, historicalRevisions.value, originalRevision.value, selected.value?.acceptedOptionId)
})
const operationsDraftFields = computed(() => operationsExwDraft.value
  ? [...new Set([...appliedFields.value, 'pickupAddress', ...requestedCostRows.value.map(row => row.field)])] : appliedFields.value)
const operationsFieldDraft = computed(() => evidence.value.structured ? buildOperationsFieldDraft(appliedChanges.value,
  historicalRevisions.value, originalRevision.value, selected.value?.acceptedOptionId) : [])
const operationsAdditionalCostDraft = computed(() => evidence.value.structured ? buildOperationsAdditionalCostDraft(
  requestedCostRows.value.map(row => ({ ...row, currencyCode: currencyLabels.value[row.currencyCode.toLowerCase()] || row.currencyCode })),
  historicalRevisions.value, originalRevision.value, selected.value?.acceptedOptionId) : [])
const operationsUnverifiedCosts = computed(() => {
  const verified = new Set([
    ...operationsCostDraft.value.map(row => 'cost:' + row.detailId.toLowerCase()),
    ...operationsAdditionalCostDraft.value.map(row => 'cost:' + row.lineId.toLowerCase()),
  ])
  return requestedCostRows.value.filter(row => !verified.has(row.field.toLowerCase()))
})
const operationsConfirmedCostIds = computed(() => evidence.value.structured && originalReference.value
  ? [...new Set(appliedChanges.value.flatMap(row => row.confirmedCostIds ?? []))] : [])
const operationsCargoDraft = computed(() => evidence.value.structured ? buildVerifiedOperationsCargoDraft(
  appliedChanges.value,historicalRevisions.value,originalRevision.value,selected.value?.acceptedOptionId) : [])
const operationsEquipmentWeightDraft = computed(() => {
  if (!evidence.value.structured) return []
  const review = selected.value
  const comparison = liveComparison.value
  const open = comparison?.openReview
  const sameRequest = open && open.id === review?.operationsRequestId &&
    open.commercialRevision === originalRevision.value && comparison?.costReferenceRevision === originalRevision.value
  const rows = appliedChanges.value.map(row => {
    if (!sameRequest || row.equipmentWeightDraft?.some(group => group.units?.length)) return row
    const submitted = open.rows?.find(item => item.field === row.field && item.quoted === row.original && item.current === row.requested)
    const live = submitted && comparison?.rows.find(item => item.field === row.field && item.status === 'CHANGED' &&
      item.quoted === submitted.quoted && item.current === submitted.current)
    const weightDraft = verifiedEquipmentWeights(live?.equipmentWeightDraft)
    return weightDraft ? { ...row, equipmentWeightDraft: weightDraft } : row
  })
  if (rows.some(row => row.field.startsWith('overweight:')) && !rows.some(row => row.equipmentWeightDraft?.length)) {
    const projection = comparisonChanges.value.find(row => row.equipmentWeightDraft?.length)?.equipmentWeightDraft
    const index = rows.findIndex(row => row.field.startsWith('overweight:'))
    if (projection && index >= 0) rows[index] = { ...rows[index]!, equipmentWeightDraft: projection }
  }
  return buildVerifiedOperationsEquipmentWeightDraft(rows, historicalRevisions.value, originalRevision.value, review?.acceptedOptionId, comparisonChanges.value)
})
const operationsOtherChanges = computed(() => appliedChanges.value
  .filter(row => row.field !== 'weightValue' && !row.field.startsWith('cost:') &&
    (!operationsExwDraft.value || !['incoterm', 'pickupAddress'].includes(row.field)) &&
    !(operationsCargoDraft.value.length && operationsCargoDraftFields.includes(row.field)) &&
    !(operationsEquipmentWeightDraft.value.length && (row.field === "cargoOverweightUnits" || row.field.startsWith("overweight:") || row.field.startsWith("equipment-unit:"))) &&
    !operationsMeasurementDraft.value.some(change => change.field === row.field) &&
    !operationsFieldDraft.value.some(change => change.field === row.field)).map(row => row.label))
const operationsDraftMounted = computed(() => Boolean(wizardAnchor.value))
const referenceLoading = ref(false)
const referenceError = ref('')
let referenceGeneration = 0
async function loadOriginalReference() {
  const generation = ++referenceGeneration
  historicalRevisions.value = []
  referenceError.value = ''
  const review = selected.value
  referenceLoading.value = false
  if (!review?.acceptedOptionId) return
  const user = auth.userId
  // Legacy recovery replaces the evidence on the SAME review ID. Re-read the
  // exact accepted revision when that evidence arrives, not just on selection.
  const revision = evidence.value.revision
  referenceLoading.value = true
  try {
    const revisions = await PricingService.getRateRevisions(review.acceptedOptionId, revision)
    if (generation === referenceGeneration && selected.value?.id === review.id && auth.userId === user)
      historicalRevisions.value = revisions
  } catch {
    if (generation === referenceGeneration) referenceError.value = 'No se pudo cargar la revisión original de la QUO.'
  } finally {
    if (generation === referenceGeneration) referenceLoading.value = false
  }
}
watch([() => selected.value?.id, () => selected.value?.acceptedOptionId, () => evidence.value.revision], () => { void loadOriginalReference() })
const originalReference = computed(() => operationsHandoffReference(
  historicalRevisions.value, originalRevision.value, selected.value?.acceptedOptionId))
// Only structured, revision-bound cost differences qualify for the direct P7 handoff.
const operationsCostOnly = computed(() => Boolean(evidence.value.structured && originalReference.value &&
  appliedChanges.value.length > 0 && appliedChanges.value.every(row => row.field.startsWith('cost:')) &&
  (selected.value?.preferredPricingStep == null || selected.value.preferredPricingStep === 7)))
const resolveWarehouse = usePricingWarehouseLabels(computed(() => comparisonChanges.value
  .filter(row => isWarehouseField(row.field) || isWarehouseField(row.label))
  .flatMap(row => [row.original, row.requested])
  .concat(String(originalReference.value?.snapshot.form.warehouseId || ''))))
const handoffComparisonRows = computed(() => comparisonChanges.value.map((row, index) => {
  const isCost = row.field.startsWith('cost:')
  const isWarehouse = isWarehouseField(row.field) || isWarehouseField(row.label)
  const format = (value: string) => isCost ? costDisplay(value, row.currencyCode, currencyLabels.value)
    : isWarehouse ? resolveWarehouse(value) : value
  return {
    id: row.field + ':' + index, field: row.label, action: row.action,
    original: format(row.original), requested: format(row.requested),
    difference: row.difference ? (row.currencyCode ? costDisplay(row.difference, row.currencyCode, currencyLabels.value) : row.difference) : '',
    reason: row.reason,
    note: !evidence.value.structured ? (recoveredEvidence.value.revision ? 'Moneda verificada contra el historial aceptado de la QUO.' : 'Resumen histórico original; falta verificar la moneda y revisión.') : '',
    context: isCost && evidence.value.structured ? [costCategoryLabel(row.category), chargeBasisLabel(row.unit),
      row.quantity == null ? '' : 'Cant. ' + row.quantity, row.supplier].filter(Boolean).join(' · ') : '',
  }
}))
// Display exactly the verified requested projection, not a mixture of old and new values.
const requestedReference = computed(() => originalReference.value && evidence.value.structured
  ? projectOperationsHandoff(originalReference.value, comparisonChanges.value) : null)
const handoffSnapshot = computed(() => {
  const snapshot = requestedReference.value?.snapshot
  if (!snapshot) return {
    form: {} as Record<string, unknown>, context: {}, sellerContext: {}, pickupLocations: [], documents: [],
    clientName: '', executiveName: '', originName: '', destinationName: '', poeName: '', podName: '', priority: '',
  }
  const warehouseId = snapshot.form.warehouseId
  const warehouseName = typeof snapshot.form.warehouseName === 'string' ? snapshot.form.warehouseName :
    typeof warehouseId === 'string' ? warehouseId : ''
  return { ...snapshot, priority: selected.value?.priority || snapshot.priority,
    form: { ...snapshot.form, ...(warehouseName ? { warehouseName: resolveWarehouse(warehouseName) } : {}) } }
})
// A missing historical handoff must not hide the authoritative comparison
// which already exists in Operations. Current values are deliberately separate
// from the immutable submitted evidence and cannot unlock the commercial save.
const liveComparison = ref<OperationsQuoteComparison | null>(null)
const liveComparisonLoading = ref(false)
const liveComparisonError = ref('')
const liveRecoveryBusy = ref(false)
let liveComparisonGeneration = 0
let existingLookupDeadline = 0
let existingReplayAttempted = false
const existingLookupPending = ref(false)
const liveColumns: DhTableColumn<OperationsQuoteComparisonRow>[] = [
  { key: 'label', label: 'Dato comercial' },
  { key: 'quoted', label: 'QUO aceptada' },
  { key: 'current', label: 'Trámite actual' },
  { key: 'status', label: 'Comparación' },
]
const liveRows = computed(() => (liveComparison.value?.rows ?? []).map(row => ({ ...row, id: row.field })))
const otherOpenReview = computed(() => {
  const open = liveComparison.value?.openReview
  return open && open.id !== selected.value?.operationsRequestId ? open : null
})
async function loadLiveComparison() {
  const generation = ++liveComparisonGeneration
  const review = selected.value
  liveComparison.value = null
  liveComparisonError.value = ''
  liveComparisonLoading.value = false
  existingLookupDeadline = 0
  existingReplayAttempted = false
  existingLookupPending.value = false
  if (!review || (!needsHistoricalEvidence(review) && !needsEquipmentEvidence.value)) return
  const user = auth.userId
  liveComparisonLoading.value = true
  try {
    const comparison = await operationsApi.caseQuoteComparison(review.caseId)
    if (generation === liveComparisonGeneration && selected.value?.id === review.id && auth.userId === user) {
      liveComparison.value = comparison
      // A legacy notification is an entry point, not a second editable quote.
      // Continue the already-open commercial request automatically.
      if (otherOpenReview.value) {
        existingLookupDeadline = Date.now() + 60000
        existingLookupPending.value = true
        void continueExistingComparison()
      }
    }
  } catch {
    if (generation === liveComparisonGeneration)
      liveComparisonError.value = 'No se pudo consultar la comparación vigente de Operations. Verifique el acceso al trámite y reintente.'
  } finally {
    if (generation === liveComparisonGeneration) liveComparisonLoading.value = false
  }
}
const needsEquipmentEvidence = computed(() => evidence.value.rows.some(row => row.field === 'equipment') &&
  !evidence.value.rows.some(row => row.equipmentWeightDraft?.some(group => group.units?.length)))
watch([() => selected.value?.id, () => needsHistoricalEvidence(selected.value), needsEquipmentEvidence],
  () => { void loadLiveComparison() })
async function continueExistingComparison() {
  const review = selected.value
  const open = otherOpenReview.value
  if (!review?.acceptedOptionId || !open || liveRecoveryBusy.value || !needsHistoricalEvidence(review)) return
  if (!existingLookupPending.value) {
    existingLookupDeadline = Date.now() + 60000
    existingLookupPending.value = true
    existingReplayAttempted = false
  }
  liveRecoveryBusy.value = true
  liveComparisonError.value = ''
  const user = auth.userId
  const generation = liveComparisonGeneration
  const stillCurrent = () => generation === liveComparisonGeneration && selected.value?.id === review.id &&
    auth.userId === user && needsHistoricalEvidence(selected.value) && otherOpenReview.value?.id === open.id
  try {
    const params = new URLSearchParams({ operationsRequestId: open.id, caseId: review.caseId,
      acceptedOptionId: review.acceptedOptionId, activeOnly: 'true', pageSize: '2' })
    const data = await fetchClient<PagedReview>('/api/pricing/operations-reviews?' + params.toString(), { method: 'GET' })
    if (!stillCurrent()) return
    if (data.total === 0 && data.items.length === 0) {
      // Retry delivery of the already-persisted request only; never create or
      // amend a quote from the live comparison. The Operations API deduplicates.
      if (!existingReplayAttempted && liveComparison.value?.canRequest && open.status === 'PENDING_PRICING') {
        existingReplayAttempted = true
        await operationsApi.retryQuoteReviewDelivery(review.caseId, open.id)
        if (!stillCurrent()) return
      }
      if (Date.now() >= existingLookupDeadline) {
        existingLookupPending.value = false
        throw new Error('La solicitud comercial existente aún no está disponible en Pricing. Reintente la apertura o consulte el trámite.')
      }
      return
    }
    if (data.total !== 1 || data.items.length !== 1)
      throw new Error('Hay más de una revisión comercial para la misma referencia. No se puede seleccionar una automáticamente.')
    const target = data.items[0]!
    if (target.id === review.id || target.operationsRequestId !== open.id || target.caseId !== review.caseId ||
        target.acceptedOptionId !== review.acceptedOptionId || target.quoteId !== review.quoteId || target.idtra !== review.idtra ||
        !isQuoteModification(target) || !['PENDING_REVIEW', 'REVISION_REQUIRED'].includes(target.status))
      throw new Error('La referencia comercial no coincide.')
    existingLookupPending.value = false
    // Use the same completion route. Its keyed child acquires the canonical
    // review lease and mounts the shared wizard below the verified handoff.
    // Keep the old lease until navigation succeeds (the unmount releases it).
    const failure = await router.replace({ name: 'pricing-rate-request-resume', params: { requestId: target.id }, query: { source: 'operations' } })
    if (failure && stillCurrent()) throw new Error('No se pudo abrir la solicitud comercial existente.')
  } catch (cause) {
    if (stillCurrent()) {
      existingLookupPending.value = false
      liveComparisonError.value = cause instanceof Error ? cause.message : 'No se pudo abrir la revisión existente.'
    }
  } finally { liveRecoveryBusy.value = false }
}
async function recoverFromCurrentComparison() {
  const review = selected.value
  const comparison = liveComparison.value
  const reservation = lease.value
  if (!review?.acceptedOptionId || !comparison?.hasSnapshot || !comparison.canRequest ||
      !reservation || !validLease.value || !isLegacyExwPickup(review) || otherOpenReview.value || liveRecoveryBusy.value) return
  liveRecoveryBusy.value = true
  liveComparisonError.value = ''
  const user = auth.userId
  try {
    await fetchClient('/api/pricing/seller-rates/' + encodeURIComponent(review.acceptedOptionId) + '/modification-requests', {
      method: 'POST', body: { priority: 'Green', payload: {}, operations: {
        caseId: review.caseId, expectedVersion: comparison.version, fingerprint: comparison.fingerprint,
        reviewId: review.operationsRequestId, costOnly: false,
        legacyPricingReviewId: review.id, legacyLeaseToken: reservation.token,
      } },
    })
    if (selected.value?.id !== review.id || auth.userId !== user) return
    recoveringLegacy.value = true
    recoveryStartedAt = Date.now()
    recoveryRetried = false
    recoveryTimedOut.value = false
    showWizard.value = true
    await load()
  } catch (cause) {
    if (selected.value?.id !== review.id || auth.userId !== user) return
    await load()
    await loadLiveComparison()
    liveComparisonError.value = cause instanceof Error ? cause.message : 'No se pudo recuperar la solicitud existente.'
    toast.backendError(cause, 'No se pudo recuperar la solicitud existente.')
  } finally { liveRecoveryBusy.value = false }
}
async function retryCurrentReviewDelivery() {
  const review = selected.value
  if (!review || !liveComparison.value?.canRequest || liveRecoveryBusy.value || !isQuoteModification(review)) return
  liveRecoveryBusy.value = true
  try {
    await operationsApi.retryQuoteReviewDelivery(review.caseId, review.operationsRequestId)
    toast.info(toastText('actions.pricingReviewRetryQueued'))
    if (selected.value?.id !== review.id) return
    recoveringLegacy.value = true
    recoveryStartedAt = Date.now()
    recoveryTimedOut.value = false
    await load()
  } catch (cause) { toast.backendError(cause, undefined, toastText('actions.pricingReviewRetryFailed')) }
  finally { liveRecoveryBusy.value = false }
}
function openCommercialComparison(review: PricingOperationsReview) {
  // Go to the real comparison; never claim or save a legacy service as a quote discrepancy.
  void router.push({ path: '/operations/cases/' + review.caseId, query: { commercialReview: '1' } })
}
function isQuoteModification(review: PricingOperationsReview | null) {
  return review?.serviceCode === 'QUOTE_DISCREPANCY'
}
function isLegacyExwPickup(review: PricingOperationsReview | null) {
  return Boolean(review && !isQuoteModification(review) && review.quoteId && review.acceptedOptionId &&
    review.status === 'PENDING_REVIEW' && !review.evidenceJson?.trim() &&
    review.reason === 'Servicio de recolección requerido por cambio operativo a EXW.')
}
function needsHistoricalEvidence(review: PricingOperationsReview | null) {
  return isLegacyExwPickup(review) || Boolean(review && isQuoteModification(review) &&
    review.status === 'PENDING_REVIEW' && review.quoteId && review.acceptedOptionId &&
    !review.decidedAtUtc && !review.preparedRevisionNumber && !review.evidenceJson?.trim())
}
function canRecoverLegacyExw(review: PricingOperationsReview | null) {
  return isLegacyExwPickup(review) && auth.hasScope('pricing.rate.update')
}
function hasSavedRevision(review: PricingOperationsReview | null) {
  return Boolean(isQuoteModification(review) && review?.status === 'REVISION_REQUIRED' &&
    (review.preparedRevisionNumber || /^(?:Revisión \d+ guardada|La revisión fue guardada|Tarifa modificada)/i.test(review.decisionReason || '')))
}
function isAwaitingCommercialDecision(review: PricingOperationsReview | null) {
  return Boolean(review?.status === 'REVISION_REQUIRED' && review.preparedRevisionNumber &&
    /^Revisión \d+ (?:guardada; pendiente de envío y reaprobación|reaprobada; conciliación operativa pendiente)\.$/i.test(review.decisionReason || ''))
}
function openPreparedRevision(review: PricingOperationsReview) {
  if (!review.acceptedOptionId) return
  void router.push({ name: 'pricing-rate-wizard', params: { rateId: review.acceptedOptionId }, query: { mode: 'view', operationsReview: review.id } })
}
function reviewStatus(review: PricingOperationsReview) {
  if (review.workStatus === 'CorrectionRequested') return 'Corrección solicitada'
  if (review.status === 'REVISION_REQUIRED' && review.preparedRevisionAccepted) return 'Aceptada · conciliación pendiente'
  if (isAwaitingCommercialDecision(review)) {
    if (review.rateStatus === 'PendingApproval') return 'Pendiente de aceptación · aprobación de margen'
    if (review.rateStatus === 'Sent' || review.rateStatus === 'RequestedByClient' || review.rateStatus === 'Expired')
      return 'Pendiente de aceptación'
    return 'Pendiente de aceptación · por enviar'
  }
  if (review.workStatus === 'AwaitingOperations' || review.workStatus === 'Working' ||
      review.workStatus === 'RequestedFromProvider') return 'En revisión'
  if (review.status === 'NO_PRICE_CHANGE_REQUIRED' && !review.decidedBy && isQuoteModification(review)) return 'Conciliada'
  return status(review.status)
}
function canEditReview(review: PricingOperationsReview) {
  return Boolean(isQuoteModification(review) && review.acceptedOptionId && auth.hasScope('pricing.rate.update') && review.workStatus !== 'AwaitingOperations' && review.workStatus !== 'CorrectionRequested' &&
    !['REJECTED', 'SUPERSEDED', 'NO_PRICE_CHANGE_REQUIRED', 'RESOLVED_MODIFIED'].includes(review.status))
}
async function loadCurrencies() {
  const user = auth.userId
  try {
    const items = await CatalogItemsService.select({ catalogGroupSlug: 'currencies' })
    if (user !== auth.userId) return
    currencyLabels.value = Object.fromEntries(items.flatMap(item => {
      const iso = item.value?.trim().toUpperCase()
      return iso ? [item.id, item.code, item.value, item.label].filter(Boolean).map(key => [key.toLowerCase(), iso]) : []
    }))
  } catch { if (user === auth.userId) currencyLabels.value = {} }
}
async function openWizard() {
  const review = selected.value
  if (!review || (!canEditReview(review) && !canRecoverLegacyExw(review))) return
  if (isQuoteModification(review) && evidence.value.structured && !appliedFields.value.length) return
  if (!canModifyQuote(review) && !canRecoverLegacyExw(review)) return
  if (!validLease.value) await claimReview(true)
  if (selected.value?.id !== review.id || !validLease.value) return
  showWizard.value = true
  await nextTick()
  wizardAnchor.value?.scrollIntoView({ block: 'start' })
}
const reason = ref('')
const fieldActionLabels: Record<string, string> = {
  APPLY: 'Aplica',
  RESOLVED_MODIFIED: 'QUO modificada y conciliada',
  NO_PRICE_CHANGE_REQUIRED: 'No aplica',
  PARTIAL_VALIDATION: 'No aplica',
  CORRECTION_REQUESTED: 'Corrección solicitada',
}
const fieldActionLabel = (outcome: string) => fieldActionLabels[outcome] || outcome
const canDecideFields = computed(() => Boolean(selected.value &&
  canEditReview({ ...selected.value, workStatus: selected.value.workStatus === 'AwaitingOperations' ? 'Working' : selected.value.workStatus }) &&
  evidence.value.structured && differenceRows.value.length))
const canEvaluatePendingFields = computed(() => canDecideFields.value && (pendingFields.value.length > 0 || decisionEvidence.value.pricingRevisionNeedsUpdate === true || !!selected.value?.canContinuePreparedRevision))
function canModifyQuote(review: PricingOperationsReview) {
  return canEditReview(review) && (!review.preparedRevisionNumber || review.canContinuePreparedRevision === true)
}
function decisionValue(field: string) {
  const current = evidence.value.rows.find(row => row.field === field)
  const raw = (decisionEvidence.value.rows as Record<string, unknown>[] | undefined)?.slice().reverse().find(row => row.Field === field)
  if (current && raw) return commercialDecisionValue(raw)
  const historical = [...fieldHistory.value].reverse().find(row => row.field === field)
  return historical && commercialDecisionValue({ Field: field, Quoted: historical.quoted, Current: historical.current })
}

function decideFields(fields: string[], action: FieldAction) {
  if (!canDecideFields.value || !validLease.value) return
  for (const field of fields) {
    if (fieldBusy.value[field] || awaitingApply.value.includes(field) || pendingNoApply.value.includes(field) ||
        (action === 'APPLY' ? appliedFields.value.includes(field) : differenceRows.value.some(row => row.field === field && row.validated))) continue
    const value = decisionValue(field)
    if (!value) continue
    delete fieldErrors.value[field]
    fieldDecisionValues.set(field, value)
    fieldBusy.value[field] = action
  }
  void flushFieldDecisions()
}
async function flushFieldDecisions() {
  if (decisionRunning) return
  const review = selected.value
  const currentLease = lease.value
  if (!review || !currentLease || !canDecideFields.value || !validLease.value ||
      review.workStatus === 'AwaitingOperations') return
  const action = Object.values(fieldBusy.value)[0]
  if (!action) return
  const fields = Object.keys(fieldBusy.value).filter(field => {
    if (fieldBusy.value[field] !== action) return false
    if (fieldDecisionValues.get(field) === decisionValue(field)) return true
    fieldErrors.value[field] = 'Los valores de esta diferencia cambiaron. Revise los valores vigentes.'
    fieldDecisionValues.delete(field)
    delete fieldBusy.value[field]
    return false
  })
  if (!fields.length) {
    void flushFieldDecisions()
    return
  }
  const fingerprints = new Map(fields.map(field => [field, fieldDecisionValues.get(field)]))
  const submit = (version: number, selectedFields: string[]) =>
    fetchClient<Pick<PricingOperationsReview, 'version' | 'workStatus' | 'workVersion' | 'evidenceJson' | 'fieldDecisions'>>(
      '/api/pricing/operations-reviews/' + review.id + '/decision', { method: 'POST',
        body: { outcome: action, fields: selectedFields, expectedVersion: version, leaseToken: currentLease.token } })
  let submittedFields = fields
  decisionRunning = true
  try {
    const result = await submit(review.version, fields).catch(async (cause: unknown) => {
      if (!(cause instanceof ApiError) || !['PRICING_OPERATIONS_REVIEW_VERSION_CONFLICT',
        'PRICING_OPERATIONS_REVIEW_CONCURRENT_CHANGE'].includes(cause.code ?? '')) throw cause
      await load(true)
      const latest = selected.value
      if (latest?.id !== review.id || !validLease.value || lease.value?.token !== currentLease.token ||
          !canDecideFields.value || latest.workStatus === 'AwaitingOperations') throw cause
      submittedFields = fields.filter(field => {
        const same = fingerprints.get(field) && decisionValue(field) === fingerprints.get(field)
        if (!same) fieldErrors.value[field] = 'Los valores de esta diferencia cambiaron. Revise los valores vigentes.'
        return same && (action === 'APPLY' ? !appliedFields.value.includes(field) :
          !differenceRows.value.some(row => row.field === field && row.validated) && !pendingNoApply.value.includes(field))
      })
      return submittedFields.length ? submit(latest.version, submittedFields) : null
    })
    if (!result) return
    if (selected.value?.id !== review.id) return
    if (result.version > selected.value.version ||
        (result.version === selected.value.version && (result.workVersion ?? 0) >= (selected.value.workVersion ?? 0)))
      selected.value = { ...selected.value, ...result }
    toast.success(toastText('actions.pricingReviewDecisionSaved'))
    if (action === 'APPLY') {
      if (canModifyQuote(selected.value) && appliedFields.value.length) showWizard.value = true
      if (selected.value.workStatus === 'AwaitingOperations') {
        awaitingApply.value = submittedFields
        await load(true)
      }
    } else await load(true)
  } catch (cause) {
    if (selected.value?.id === review.id) {
      const title = toastText('actions.pricingReviewDecisionFailed')
      const { message } = normalizeToastError(cause, title)
      for (const field of fields) fieldErrors.value[field] = message
      toast.backendError(cause, undefined, title)
      await load(true)
    }
  } finally {
    if (selected.value?.id === review.id) for (const field of fields) {
      fieldDecisionValues.delete(field)
      delete fieldBusy.value[field]
    }
    decisionRunning = false
    void flushFieldDecisions()
  }
}
const differenceRows = computed(() => {
  const active = evidence.value.rows.map(row => ({
    field: row.field, label: row.label, original: row.original, requested: row.requested,
    change: row.change, measurementManual: row.measurementManual, validated: noApplyFields.value.has(row.field), historical: false,
  }))
  const handled = new Set(active.map(row => row.field))
  for (const item of [...fieldHistory.value].reverse()) {
    if (handled.has(item.field)) continue
    handled.add(item.field)
    if (!['NO_PRICE_CHANGE_REQUIRED', 'PARTIAL_VALIDATION'].includes(item.outcome)) continue
    active.push({ field: item.field, label: item.label, original: item.quoted, requested: item.current,
      change: item.change, measurementManual: undefined, validated: true, historical: true })
  }
  return active
})
const differenceColumns: DhTableColumn<(typeof differenceRows.value)[number]>[] = [
  { key: 'label', label: 'Campo modificado' },
  { key: 'original', label: 'Valor QUO' },
  { key: 'requested', label: 'Valor Operations' },
  { key: 'actor', label: 'Operativo' },
  { key: 'date', label: 'Fecha' },
  { key: 'actions', label: 'Decisión' },
]
const pages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
const canSubmit = computed(() => canReview.value && selected.value && !isQuoteModification(selected.value) && !isLegacyExwPickup(selected.value) && !showWizard.value &&
  !pendingSavedRevision.value && Boolean(decision.value) && reason.value.trim().length >= 10 && reason.value.trim().length <= 2000 && !saving.value)
const columns: DhTableColumn<PricingOperationsReview>[] = [
  { key: 'idtra', label: 'Trámite' },
  { key: 'serviceCode', label: 'Tipo de revisión' },
  { key: 'reason', label: 'Motivo Operations' },
  { key: 'status', label: 'Estado' },
  { key: 'requestedAtUtc', label: 'Solicitado' },
  { key: 'actions', label: '', align: 'right' },
]
const decisions = [
  { value: 'NO_PRICE_CHANGE_REQUIRED', label: 'Conciliado, sin cambio de precio' },
  { value: 'REVISION_REQUIRED', label: 'Requiere revisión o modificación comercial' },
  { value: 'REJECTED', label: 'Rechazar solicitud' },
]
function reviewType(code: string) {
  return code === 'QUOTE_DISCREPANCY' ? 'Modificación por diferencias QUO / trámite' : 'Servicio adicional'
}
function date(value?: string | null) {
  if (!value) return '—'
  const result = new Date(value)
  return Number.isNaN(result.getTime()) ? '—' : result.toLocaleString('es-CR')
}
function status(value: string) {
  return ({
    PENDING_REVIEW: 'Pendiente',
    NO_PRICE_CHANGE_REQUIRED: 'Validada sin cambio de tarifa',
    RESOLVED_MODIFIED: 'Conciliada',
    REVISION_REQUIRED: 'En revisión',
    REJECTED: 'Cancelada',
    SUPERSEDED: 'Consolidada',
  } as Record<string, string>)[value] || value.replaceAll('_', ' ')
}
let loadSequence = 0
async function load(quiet = false) {
  const generation = ++loadSequence
  const user = auth.userId
  if (!canReview.value) { rows.value = []; total.value = 0; loading.value = false; return }
  if (!quiet) { loading.value = true; error.value = '' }
  try {
    const data = await fetchClient<PagedReview>(
      `/api/pricing/operations-reviews?page=${page.value}&pageSize=${pageSize}${targetReviewId.value ? '&reviewId=' + encodeURIComponent(targetReviewId.value) : ''}`,
      { method: 'GET' })
    if (generation !== loadSequence || user !== auth.userId || !canReview.value) return
    rows.value = Array.isArray(data.items) ? data.items : []
    total.value = data.total || 0
    if (selected.value) {
      const updated = rows.value.find(row => row.id === selected.value?.id)
      if (updated) {
        selected.value.submittedByName = updated.submittedByName
        selected.value.submittedByTeam = updated.submittedByTeam
        selected.value.submittedAtUtc = updated.submittedAtUtc
      }
      // A historical reservation may receive its evidence through realtime.
      // Do not replace an already verified, actively edited commercial draft.
      if (updated && (updated.serviceCode !== selected.value.serviceCode || updated.version !== selected.value.version || updated.workVersion !== selected.value.workVersion || updated.rateStatus !== selected.value.rateStatus || updated.preparedRevisionAccepted !== selected.value.preparedRevisionAccepted || updated.canContinuePreparedRevision !== selected.value.canContinuePreparedRevision || updated.preparedRevisionNumber !== selected.value.preparedRevisionNumber) && updated.version >= selected.value.version && !saving.value &&
          (updated.version > selected.value.version || (updated.workVersion ?? 0) >= (selected.value.workVersion ?? 0))) {
        const recovered = needsHistoricalEvidence(selected.value) && isQuoteModification(updated) && Boolean(updated.evidenceJson?.trim())
        if (updated.version !== selected.value.version) {
          decision.value = ''
        }
        const awaitingFields = pendingNoApply.value
        selected.value = updated
        if (awaitingFields.length && updated.workStatus !== 'AwaitingOperations') {
          for (const field of awaitingFields)
            if (pendingFields.value.includes(field) || appliedFields.value.includes(field))
              fieldErrors.value[field] = updated.decisionReason || 'La diferencia cambió. Revise los valores vigentes.'
        }
        if (awaitingApply.value.length && updated.workStatus !== 'AwaitingOperations') {
          for (const field of awaitingApply.value)
            if (!appliedFields.value.includes(field)) fieldErrors.value[field] = updated.decisionReason || 'No se pudo reabrir la diferencia.'
          awaitingApply.value = []
          if (appliedFields.value.length && validLease.value) showWizard.value = true
        }
        if (lease.value && updated.lockedByUserId !== auth.userId) clearLocalLease()
        if (!canEditReview(updated) && updated.workStatus !== 'AwaitingOperations' && showWizard.value && !needsHistoricalEvidence(updated)) {
          void nextTick(() => {
            if (selected.value?.id === updated.id && !appliedFields.value.length && !validLease.value) showWizard.value = false
          })
        }
        if (updated.workStatus !== 'AwaitingOperations' && Object.keys(fieldBusy.value).length) {
          if (!validLease.value && canEditReview(updated)) await claimReview()
          void flushFieldDecisions()
        }
        notice.value = recovered ? 'Solicitud recuperada con la comparación comercial verificada.' : 'La solicitud se actualizó.'
        if (recovered) {
          recoveringLegacy.value = false
          recoveryTimedOut.value = false
          if (canEditReview(updated) && validLease.value) showWizard.value = true
          else if (canEditReview(updated) && !claiming.value) void claimReview()
        }
      }
    }
    if (autoOpenReviewId) {
      const target = rows.value.find(row => row.id === autoOpenReviewId)
      autoOpenReviewId = ''
      if (target) openReview(target)
    }
  } catch (cause) {
    if (generation === loadSequence && !quiet) {
      rows.value = []; total.value = 0
      error.value = cause instanceof Error ? cause.message : 'No fue posible cargar revisiones.'
    }
  } finally {
    if (generation === loadSequence) loading.value = false
  }
}
function openReview(review: PricingOperationsReview) {
  if (!canReview.value) return
  if (!props.reviewId) {
    void router.push({ name: 'pricing-rate-request-resume', params: { requestId: review.id }, query: { source: 'operations' } })
    return
  }
  if (selected.value?.id !== review.id) clearLocalLease()
  selected.value = review
  showWizard.value = false
  pendingSavedRevision.value = null
  decision.value = ''
  reason.value = ''
  error.value = ''
  if (canEvaluatePendingFields.value || (canEditReview(review) && !isAwaitingCommercialDecision(review))) {
    if (canModifyQuote(review) && !review.preparedRevisionNumber && appliedFields.value.length) showWizard.value = true
    void claimReview()
  }
  else if (canRecoverLegacyExw(review)) void claimReview()
}
async function handoffSavedRevision() {
  const review = selected.value
  const saved = pendingSavedRevision.value
  if (!review || !saved || saving.value || saved.rateId !== review.acceptedOptionId || !validLease.value || !lease.value) return
  const token = lease.value.token
  saving.value = true
  error.value = ''
  try {
    const result = await fetchClient<{ caseId: string; status: string; awaitingApproval?: boolean; preparedRevisionNumber?: number; rateStatus?: string }>(
      `/api/pricing/operations-reviews/${review.id}/revision-saved`,
      { method: 'POST', body: saved, headers: { 'X-Rate-Request-Lease': token } })
    if (selected.value?.id !== review.id) return
    if (result.caseId !== review.caseId) throw new Error('El trámite devuelto no coincide con la solicitud.')
    if (result.awaitingApproval) {
      if (result.preparedRevisionNumber !== saved.revisionNumber) throw new Error('No se verificó la revisión preparada.')
      pendingSavedRevision.value = null
      toast.success('Revisión preparada', 'Envíe la QUO por el flujo comercial existente. Operations conserva las diferencias hasta la nueva aceptación.')
      await router.replace({ name: 'pricing-rate-wizard', params: { rateId: saved.rateId }, query: { mode: 'view', operationsReview: review.id } })
      return
    }
    if (result.status !== 'RESOLVED_MODIFIED') {
      pendingSavedRevision.value = null
      notice.value = 'Revisión reaprobada; la conciliación se procesa con la evidencia aceptada.'
      await load()
      return
    }
    toast.success('Revisión conciliada', 'Operations confirmó la coincidencia de la QUO reaprobada.')
    await router.replace({ path: `/operations/cases/${review.caseId}`, query: { pricingReview: review.operationsRequestId } })
  } catch (cause) {
    if (selected.value?.id === review.id)
      error.value = 'La QUO ya está guardada. No vuelva a guardar; verifique la revisión preparada. ' +
        (cause instanceof Error ? cause.message : '')
  } finally { saving.value = false }
}
function onOperationsRevisionSaved(result: { rateId: string; revisionNumber: number }) {
  const review = selected.value
  if (!review || result.rateId !== review.acceptedOptionId) return
  toast.success('Revisión guardada', 'Complete la aprobación de margen si corresponde y envíe la QUO.')
  void router.replace({ name: 'pricing-rate-wizard', params: { rateId: result.rateId },
    query: { mode: 'view', operationsReview: review.id } })
}
async function recoverExistingRevision() {
  const review = selected.value
  if (!review?.acceptedOptionId || !canEditReview(review) || saving.value || !validLease.value) return
  saving.value = true
  error.value = ''
  try {
    const rate = await PricingService.getRate(review.acceptedOptionId)
    if (selected.value?.id !== review.id) return
    const revisionNumber = Number(review.preparedRevisionNumber ?? rate.revisionNumber)
    if (revisionNumber !== rate.revisionNumber) throw new Error('La revisión preparada ya no es la vigente. Corrija la solicitud antes de enviarla.')
    if (!Number.isInteger(revisionNumber) || revisionNumber < 2)
      throw new Error('No hay una revisión guardada para recuperar.')
    // Server verifies the revision, author, exact QUO and request identity.
    pendingSavedRevision.value = { rateId: review.acceptedOptionId, revisionNumber }
    showWizard.value = false
  } catch (cause) { error.value = cause instanceof Error ? cause.message : 'No se pudo recuperar la revisión.' }
  finally { saving.value = false }
  if (pendingSavedRevision.value) await handoffSavedRevision()
}
async function submitReview() {
  const review = selected.value
  const quoteDecision = isQuoteModification(review)
  if (!review || quoteDecision || !canSubmit.value) return
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    await toast.promise(() => fetchClient(
      `/api/pricing/operations-reviews/${review.id}/decision`,
      { method: 'POST', body: {
        outcome: decision.value, reason: reason.value.trim(),
        expectedVersion: review.version,
      } }), {
      loading: toastText('actions.pricingReviewSubmitting'),
      success: toastText('actions.pricingReviewDecisionSaved'),
      error: toastText('actions.pricingReviewDecisionFailed'),
    })
    if (selected.value?.id !== review.id) return
    selected.value = null
    notice.value = toastText('actions.pricingReviewDecisionSaved')
    reason.value = ''
    decision.value = ''
    saving.value = false
    await load()
  } catch (cause) {
    error.value = normalizeToastError(cause, toastText('actions.pricingReviewDecisionFailed')).message
  } finally {
    saving.value = false
  }
}
async function changePage(next: number) {
  page.value = Math.min(Math.max(1, next), pages.value)
  await load()
}
useRealtimeListRefresh({ prefixes: ['/api/pricing', '/api/pricing/rates'],
  refresh: () => load(true), isEditing: () => saving.value })
function recoverReviews() { if (!reason.value.trim() && !saving.value) void load(true) }
onMounted(() => {
  leaseTimer = window.setInterval(() => {
    void renewReviewLease()
    if (pendingNoApply.value.length || selected.value?.workStatus === 'AwaitingOperations') void load(true)
  }, 30000)
  // Realtime is authoritative; polling only covers a missed invalidation while
  // the same historical request is being recovered. Retry once, then stop waiting.
  recoveryTimer = window.setInterval(() => {
    // Resolve the canonical work item before continuing legacy recovery.
    // Poll only for the bounded delivery window and respect the current route.
    if (otherOpenReview.value && needsHistoricalEvidence(selected.value)) {
      if (existingLookupPending.value && !liveRecoveryBusy.value) void continueExistingComparison()
      return
    }
    if (!recoveringLegacy.value || !needsHistoricalEvidence(selected.value) || claiming.value || loading.value || renewing || workStatusSaving.value) return
    const elapsed = Date.now() - recoveryStartedAt
    if (elapsed >= 60000) {
      recoveringLegacy.value = false
      recoveryTimedOut.value = true
      return
    }
    if (elapsed >= 20000 && !recoveryRetried && validLease.value) {
      recoveryRetried = true
      void claimReview()
      return
    }
    void load()
  }, 5000)
  window.addEventListener('dhole:notification:realtime-connected', recoverReviews)
  window.addEventListener('focus', recoverReviews)
})
onBeforeUnmount(() => {
  clearLocalLease()
  if (leaseTimer) window.clearInterval(leaseTimer)
  if (recoveryTimer) window.clearInterval(recoveryTimer)
  ++loadSequence
  ++referenceGeneration
  ++liveComparisonGeneration
  window.removeEventListener('dhole:notification:realtime-connected', recoverReviews)
  window.removeEventListener('focus', recoverReviews)
})
watch([() => auth.userId, canReview, targetReviewId], () => {
  clearLocalLease()
  actorNames.value = {}; showWizard.value = false; selected.value = null; pendingSavedRevision.value = null; rows.value = []; total.value = 0; page.value = 1
  currencyLabels.value = {}; void loadCurrencies()
  if (!props.reviewId && targetReviewId.value) {
    void router.replace({ name: 'pricing-rate-request-resume', params: { requestId: targetReviewId.value }, query: { source: 'operations' } })
    return
  }
  autoOpenReviewId = targetReviewId.value; void load()
}, { immediate: true })
watch(selected, (current, previous) => {
  if (!current && previous) { clearLocalLease(); if (!saving.value) void load() }
})
</script>

<template>
  <div :class="props.reviewId ? 'space-y-4' : 'mx-auto w-full max-w-[1550px] space-y-5 px-3 py-4 sm:px-6 sm:py-6'">
    <DhPageHeader v-if="!selected" title="Solicitud de modificación · Operations" subtitle="Compare la QUO aceptada con los cambios solicitados y continúe en el wizard de Pricing." :icon="ClipboardCheck" :hide-excel-export="true">
      <template #actions>
        <DhButton variant="secondary" :icon="ArrowLeft" :label="targetReviewId ? 'Volver al dashboard' : 'Volver a Pricing'" @click="router.push(targetReviewId ? '/home' : '/pricing/rates')" />
        <DhButton v-if="targetReviewId" variant="secondary" label="Ver todas" @click="router.replace({ name: 'pricing-operations-reviews', query: {} })" />

        <DhButton variant="secondary" :icon="RefreshCw" label="Actualizar" :loading="loading" @click="load()" :disabled="showWizard" />
      </template>
    </DhPageHeader>
    <div v-if="error" role="alert" class="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-300">{{ error }}</div>
    <div v-if="notice" role="status" class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3 text-sm">{{ notice }}</div>
    <DhCard v-if="!selected" title="Solicitudes de revisión comercial" subtitle="Pricing es propietario de costos, ventas, márgenes y autorizaciones. Ninguna decisión modifica por sí sola la cotización aceptada.">
      <DhDataTable :columns="columns" :rows="rows" :loading="loading" empty-text="No hay revisiones comerciales pendientes." @row-click="openReview($event)">
        <template #cell-idtra="{ row }">
          <RouterLink :to="`/operations/cases/${row.caseId}`" class="font-bold text-[var(--dh-primary)] hover:underline" @click.stop>{{ row.idtra }}</RouterLink>
        </template>
        <template #cell-serviceCode="{ row }">{{ reviewType(row.serviceCode) }}</template>
        <template #cell-reason="{ row }"><span class="text-sm break-words">{{ row.reason }}</span></template>
        <template #cell-status="{ row }">
          <DhBadge :variant="['NO_PRICE_CHANGE_REQUIRED', 'RESOLVED_MODIFIED'].includes(row.status) ? 'success' : row.status === 'REJECTED' ? 'danger' : 'warning'">{{ reviewStatus(row) }}</DhBadge>
        </template>
        <template #cell-requestedAtUtc="{ row }">{{ date(row.requestedAtUtc) }}</template>
        <template #cell-actions="{ row }">
          <DhButton size="sm" variant="secondary" label="Revisar"
            
            @click="openReview(row)" />
        </template>
      </DhDataTable>
      <div class="mt-4 flex items-center justify-between gap-4">
        <p class="text-xs text-[var(--dh-text-muted)]">Página {{ page }} de {{ pages }} · {{ total }} solicitud(es)</p>
        <div class="flex gap-2">
          <DhButton size="sm" variant="secondary" label="Anterior" :disabled="page <= 1 || loading" @click="changePage(page - 1)" />
          <DhButton size="sm" variant="secondary" label="Siguiente" :disabled="page >= pages || loading" @click="changePage(page + 1)" />
        </div>
      </div>
    </DhCard>
    <template v-if="selected">
      <PricingSellerHandoffPreview
        v-if="isQuoteModification(selected) || isLegacyExwPickup(selected)"
        :snapshot="handoffSnapshot"
        equipment-label="" service-labels="" origin-label="" destination-label="" pod-label="" incoterm-label=""
        :is-land="false" :workflow-only="true"
        :workflow="{ source: 'Operations', ownerName: validLease ? lease?.ownerName : undefined, warning: leaseWarning,
          status: selected.workStatus === 'Working' || selected.workStatus === 'RequestedFromProvider' ? selected.workStatus : null, canSetStatus: validLease,
          canClaim: (canEditReview(selected) && !isAwaitingCommercialDecision(selected)) || canEvaluatePendingFields || canRecoverLegacyExw(selected), claiming, saving: workStatusSaving,
          detail: 'Límite SLA: ' + date(selected.dueAtUtc) }"
        @work-status="setOperationsWorkStatus" @claim="claimReview(true)"
      />
      <DhCard v-if="!isQuoteModification(selected) && selected.acceptedOptionId && !isLegacyExwPickup(selected)" title="Servicio adicional vinculado a una QUO" padding="sm">
        <p class="text-sm text-[var(--dh-text-muted)]">Esta solicitud no contiene una modificación comercial estructurada. Si requiere cambiar la QUO, abra la comparación del IDTRA y solicite o actualice una revisión con las diferencias verificadas. La decisión de servicio adicional no modifica la tarifa.</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <DhButton label="Abrir comparación QUO / trámite" @click="openCommercialComparison(selected)" />
        </div>
      </DhCard>
      <PricingSellerHandoffPreview
        v-if="!needsHistoricalEvidence(selected) || comparisonChanges.length > 0"
        :snapshot="handoffSnapshot"
        :equipment-label="requestedReference?.equipmentLabel || ''"
        :service-labels="requestedReference?.serviceLabels || ''"
        :origin-label="handoffSnapshot.originName" :destination-label="handoffSnapshot.poeName" :pod-label="handoffSnapshot.podName"
        :incoterm-label="requestedReference?.incotermLabel || ''"
        :is-land="requestedReference?.isLand || false"
        source-label="Operations"
        :attachments-known="false"
        :comparison-only="!requestedReference"
        :context-notice="requestedReference ? undefined : 'No se pudo recuperar la revisión histórica exacta.'"
        :request-notes="evidence.structured ? undefined : selected.reason"
        :comparison-rows="handoffComparisonRows"
        request-heading="Qué solicitó modificar el operativo"
        :request-reference="(selected.quoNumber || 'QUO vinculada') + ' · ' + selected.idtra + ' · REV ' + (originalRevision ?? 'No registrada')"
        request-description="Compare la QUO original con los cambios solicitados. La tarifa original no cambia hasta guardar una revisión."
        :request-badge="isQuoteModification(selected) || isLegacyExwPickup(selected) ? 'Solicitud de modificación' : 'Servicio adicional'"
        :comparison-unavailable="needsHistoricalEvidence(selected) ? (recoveringLegacy || claiming ? 'Recuperando las diferencias originales de la solicitud…' : 'Comparación pendiente de verificación. Si no existe evidencia original, confirme los datos desde el trámite.') : !isQuoteModification(selected) ? 'Esta solicitud de servicio adicional no contiene una comparación comercial registrada.' : evidence.structured ? 'Sin cambios detallados registrados.' : 'Solicitud histórica sin evidencia estructurada. Reintente el envío desde el IDTRA para recuperar los valores originales; no se inferirán del texto.'"
        title="Información solicitada por Operations"
        :subtitle="operationsCostOnly ? 'Antes y después · costos de la pantalla 7 · solo lectura' : 'Antes y después · datos solicitados de las pantallas 1–4 y costos · solo lectura'"
      >
        <template #request-details>
          <template v-if="!isQuoteModification(selected) && !isLegacyExwPickup(selected)">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <DhBadge :variant="selected.status === 'REJECTED' ? 'danger' : ['NO_PRICE_CHANGE_REQUIRED', 'RESOLVED_MODIFIED'].includes(selected.status) ? 'success' : 'warning'">{{ reviewStatus(selected) }}</DhBadge>
            <div class="flex flex-wrap gap-2">
              <DhButton v-if="((canModifyQuote(selected) && (!evidence.structured || appliedFields.length > 0)) || canRecoverLegacyExw(selected)) && !pendingSavedRevision" label="Modificar QUO" :loading="claiming" @click="openWizard" />
              <DhButton variant="secondary" label="Cerrar revisión" :disabled="showWizard" @click="selected = null" />
            </div>
          </div>
          <div class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div><p class="text-xs text-[var(--dh-text-muted)]">IDTRA</p><RouterLink :to="`/operations/cases/${selected.caseId}`" class="font-bold text-[var(--dh-primary)] hover:underline">{{ selected.idtra }}</RouterLink></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Cliente</p><p class="font-semibold">{{ selected.quotedContext?.clientName || '—' }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Ejecutivo</p><p class="font-semibold">{{ selected.quotedContext?.executiveName || '—' }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Fecha de solicitud</p><p class="font-semibold">{{ date(selected.requestedAtUtc) }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Revisión comercial original</p><p class="font-semibold">{{ originalRevision ?? 'No registrada' }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Incoterm de referencia</p><p class="font-semibold">{{ selected.quotedContext?.incotermName || '—' }}</p></div>
            <div class="sm:col-span-2"><p class="text-xs text-[var(--dh-text-muted)]">Ruta de la QUO vinculada (referencia actual)</p><p class="font-semibold">{{ [selected.quotedContext?.polName, selected.quotedContext?.poeName, selected.quotedContext?.podName].filter(Boolean).join(' → ') || '—' }}</p></div>
          </div>
  
          <p v-if="legacyRows.length" role="status" class="text-xs text-[var(--dh-text-muted)]">Comparación recuperada del resumen histórico registrado. Consulte la evidencia original antes de guardar.</p>
          </template>
        </template>
      </PricingSellerHandoffPreview>
      <DhCard v-if="needsHistoricalEvidence(selected)" title="Comparación vigente del trámite" subtitle="QUO aceptada y datos actuales de Operations · solo lectura">
        <p class="text-sm text-[var(--dh-text-muted)]">Estos datos provienen del expediente vinculado. La solicitud histórica aún no contiene la evidencia original; confirme expresamente la comparación vigente para recuperar la misma solicitud. No se modifica la venta ni se crea otra QUO.</p>
        <p v-if="liveComparisonLoading" role="status" class="mt-3 text-sm">Consultando datos actuales de Operations…</p>
        <p v-if="liveComparisonError" role="alert" class="mt-3 text-sm">{{ liveComparisonError }}</p>
        <template v-if="liveComparison?.hasSnapshot">
          <p class="mt-3 text-sm font-semibold">Revisión comercial de referencia: {{ liveComparison.costReferenceRevision ?? 'No registrada' }}</p>
          <DhDataTable :columns="liveColumns" :rows="liveRows" empty-text="No hay datos comparables registrados." class="mt-3">
            <template #cell-quoted="{ row }">{{ row.quoted ?? 'Por confirmar' }}</template>
            <template #cell-current="{ row }">{{ row.current ?? 'Por confirmar' }}</template>
            <template #cell-status="{ row }">
              <DhBadge :variant="row.status === 'CHANGED' ? 'danger' : row.status === 'MATCH' ? 'success' : 'warning'">{{ row.status === 'CHANGED' ? 'Cambió' : row.status === 'MATCH' ? 'Coincide' : 'Por confirmar' }}</DhBadge>
            </template>
          </DhDataTable>
        </template>
        <p v-else-if="liveComparison && !liveComparison.hasSnapshot" class="mt-3 text-sm">No hay una revisión aceptada comparable en el expediente.</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <DhButton v-if="otherOpenReview" :label="existingLookupPending ? 'Abriendo solicitud comercial existente…' : 'Reintentar apertura de solicitud comercial'" :loading="liveRecoveryBusy || existingLookupPending" @click="continueExistingComparison()" />
          <DhButton v-else-if="isLegacyExwPickup(selected) && liveComparison?.hasSnapshot && liveComparison.canRequest && validLease && liveRows.some(row => row.status === 'CHANGED')" label="Confirmar cambios y recuperar solicitud" :loading="liveRecoveryBusy" @click="recoverFromCurrentComparison" />
          <DhButton v-else-if="isQuoteModification(selected) && liveComparison?.canRequest" label="Reenviar evidencia de la solicitud" :loading="liveRecoveryBusy" @click="retryCurrentReviewDelivery" />
          <DhButton variant="secondary" label="Actualizar comparación" :loading="liveComparisonLoading" @click="loadLiveComparison" />
          <DhButton variant="secondary" label="Abrir trámite" @click="openCommercialComparison(selected)" />
        </div>
      </DhCard>
      <section v-if="isQuoteModification(selected) || isLegacyExwPickup(selected)" class="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3">
        <div class="min-w-0">
          <p class="text-sm font-black">{{ selected.status === 'RESOLVED_MODIFIED' ? 'Tarifa modificada y conciliada' : 'Continuar modificación · ' + (selected.quoNumber || 'QUO vinculada') }}</p>
          <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ selected.status === 'RESOLVED_MODIFIED' ? 'Operations confirmó los cambios de la revisión reaprobada.' : isAwaitingCommercialDecision(selected) ? reviewStatus(selected) + ' · REV ' + selected.preparedRevisionNumber + '. El trámite conserva las discrepancias hasta verificar la aceptación.' : pendingSavedRevision ? 'No vuelva a guardar la QUO. Verifique la revisión preparada.' : isLegacyExwPickup(selected) ? 'Confirme la comparación vigente para recuperar la solicitud y abrir el wizard de Pricing.' : 'Revise los cambios, guarde, envíe y registre la nueva aceptación comercial.' }}</p>
          <div class="mt-1 flex flex-wrap gap-x-4 break-words text-xs text-[var(--dh-text-muted)]">
            <p>Solicitado por: {{ selected.submittedByName || 'No registrado' }}</p>
            <p>Equipo: {{ selected.submittedByTeam || 'No registrado' }}</p>
            <p>Fecha de envío: {{ selected.submittedAtUtc ? date(selected.submittedAtUtc) : 'No registrado' }}</p>
          </div>
          <p v-if="hasSavedRevision(selected) && selected.decisionReason && !pendingSavedRevision" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ selected.decisionReason }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <DhButton v-if="validLease && pendingSavedRevision" :loading="saving" label="Verificar revisión preparada" @click="handoffSavedRevision" />
          <DhButton v-else-if="validLease && hasSavedRevision(selected)" variant="secondary" size="sm" :loading="saving" label="Verificar revisión preparada" @click="recoverExistingRevision" />
          <DhButton v-if="isAwaitingCommercialDecision(selected) && !selected.preparedRevisionAccepted && selected.acceptedOptionId" variant="primary" label="Abrir revisión para envío / reaprobación" @click="openPreparedRevision(selected)" />
          <DhButton v-if="((canModifyQuote(selected) && (!evidence.structured || appliedFields.length > 0)) || canRecoverLegacyExw(selected)) && !showWizard && !pendingSavedRevision" :disabled="claiming" label="Modificar QUO" @click="openWizard" />
          <DhButton v-if="showWizard" variant="secondary" size="sm" :icon="ArrowLeft" label="Volver a la solicitud" @click="showWizard = false" />
          <DhButton variant="secondary" label="Volver al trámite" @click="router.push({ path: '/operations/cases/' + selected.caseId, query: { pricingReview: selected.operationsRequestId } })" />
          <DhButton variant="secondary" label="Volver al dashboard" @click="router.push('/home')" />
        </div>
      </section>
      <section v-if="isQuoteModification(selected) && evidence.structured && differenceRows.length"
        ref="decisionAnchor" tabindex="-1" class="scroll-mt-4" aria-label="Diferencias de la solicitud">
      <DhCard title="Diferencias de la solicitud">
        <p v-if="requestedCargoVolumes" class="mb-3 text-sm tabular-nums">
          Volumen físico {{ requestedCargoVolumes.physicalCbm.toLocaleString('es-CR', { maximumFractionDigits: 6 }) }} CBM ·
          Volumen cobrable {{ requestedCargoVolumes.chargeableCbm.toLocaleString('es-CR', { maximumFractionDigits: 6 }) }} CBM
        </p>
        <p v-if="showPendingHighlight && pendingFields.length" role="alert" class="mb-3 text-sm text-[var(--dh-danger)]">
          Diferencias pendientes ({{ pendingFields.length }}): {{ pendingLabels.join(', ') }}.
        </p>
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-2" aria-live="polite">
            <DhBadge variant="neutral">{{ pendingFields.length }} pendientes</DhBadge>
            <DhBadge variant="primary">{{ appliedFields.length }} aplica</DhBadge>
            <DhBadge variant="success">{{ noApplyFields.size }} no aplica</DhBadge>
          </div>
          <div v-if="canDecideFields" class="flex flex-wrap gap-2">
            <DhButton size="sm" variant="secondary" :disabled="!validLease" label="Aplica a todas las diferencias" @click="decideFields(evidence.rows.map(row => row.field), 'APPLY')" />
            <DhButton size="sm" variant="secondary" :disabled="!validLease" label="No aplica a todas las diferencias" @click="decideFields(evidence.rows.map(row => row.field), 'DOES_NOT_APPLY')" />
          </div>
        </div>
        <DhDataTable :rows="differenceRows" :columns="differenceColumns" row-key="field" class="w-full min-w-0" compact
          :row-clickable="false" :sticky-actions="false" table-min-width="54rem"
          :row-class="row => showPendingHighlight && pendingFields.includes(row.field) ? 'bg-amber-500/10' : undefined">
          <template #cell-original="{ row }">{{ row.original || 'Sin valor' }}</template>
          <template #cell-requested="{ row }">
            {{ row.requested || 'Sin valor' }}
            <span v-if="row.measurementManual !== undefined" class="block text-xs text-[var(--dh-text-muted)]">{{ row.measurementManual ? 'Manual' : 'Automático' }}</span>
          </template>
          <template #cell-actor="{ row }">
            {{ row.change?.actorName || actorName(row.change?.actorId || '') }}
            <span v-if="row.change" class="block text-xs text-[var(--dh-text-muted)]">{{ [row.change.team, row.change.stage].filter(Boolean).join(' · ') }}</span>
          </template>
          <template #cell-date="{ row }">{{ date(row.change?.atUtc) }}</template>
          <template #cell-actions="{ row }">
            <div v-if="canDecideFields && (!row.historical || !selected.preparedRevisionNumber)" class="flex flex-wrap gap-2" :aria-busy="!!fieldBusy[row.field] || awaitingApply.includes(row.field) || pendingNoApply.includes(row.field)">
              <DhButton size="sm" :variant="appliedFields.includes(row.field) ? 'primary' : 'secondary'"
                :loading="fieldBusy[row.field] === 'APPLY' || awaitingApply.includes(row.field)" :disabled="!validLease || !!fieldBusy[row.field] || awaitingApply.includes(row.field) || pendingNoApply.includes(row.field)"
                label="Aplica" :aria-pressed="appliedFields.includes(row.field)" @click="decideFields([row.field], 'APPLY')" />
              <DhButton size="sm" variant="secondary" aria-label="No aplica" :loading="fieldBusy[row.field] === 'DOES_NOT_APPLY' || pendingNoApply.includes(row.field)"
                :class="row.validated ? '!text-emerald-700 dark:!text-emerald-300' : ''"
                :disabled="row.historical || !validLease || !!fieldBusy[row.field] || awaitingApply.includes(row.field) || pendingNoApply.includes(row.field)" :aria-pressed="row.validated"
                @click="decideFields([row.field], 'DOES_NOT_APPLY')">
                <Check v-if="row.validated" class="h-4 w-4" aria-hidden="true" /> No aplica
              </DhButton>
            </div>
            <DhBadge v-else-if="row.validated" variant="success">
              <Check class="mr-1 inline h-4 w-4" aria-hidden="true" /> No aplica
            </DhBadge>
            <DhBadge v-else-if="appliedFields.includes(row.field)" variant="primary">Aplica</DhBadge>
            <span v-else class="text-[var(--dh-text-muted)]">Pendiente</span>
            <p v-if="fieldErrors[row.field]" class="mt-1 text-xs text-[var(--dh-danger)]" role="alert">{{ fieldErrors[row.field] }}</p>
          </template>
        </DhDataTable>
      </DhCard>
      </section>
      <details v-if="fieldHistory.length" class="rounded-xl border border-[var(--dh-border)] px-4 py-3">
        <summary class="cursor-pointer font-semibold">Historial de decisiones ({{ fieldHistory.length }})</summary>
        <ul class="divide-y divide-[var(--dh-border)]">
          <li v-for="(item, i) in fieldHistory" :key="i" class="space-y-1 py-3 text-sm">
            <p class="font-semibold">{{ item.label }}
              <DhBadge v-if="['NO_PRICE_CHANGE_REQUIRED', 'PARTIAL_VALIDATION'].includes(item.outcome)" class="ml-2" variant="success">
                <Check class="mr-1 inline h-4 w-4" aria-hidden="true" /> No aplica
              </DhBadge>
              <span v-else> · {{ fieldActionLabel(item.outcome) }}</span>
            </p>
            <p class="break-words">{{ item.quoted || 'Sin valor' }} → {{ item.current || 'Sin valor' }}</p>
            <p v-if="item.change" class="text-xs text-[var(--dh-text-muted)]">
              {{ [item.change.actorName || actorName(item.change.actorId), item.change.team, item.change.stage, date(item.change.atUtc)].filter(Boolean).join(' · ') }}
            </p>
            <p class="break-words text-xs text-[var(--dh-text-muted)]">Pricing · {{ actorName(item.decidedBy) }} · {{ date(item.decidedAtUtc) }}<span v-if="item.revision"> · Rev. {{ item.revision }}</span></p>
            <p v-if="item.reason" class="break-words">{{ item.reason }}</p>
          </li>
        </ul>
      </details>
      <section v-if="needsHistoricalEvidence(selected)" class="dh-glass rounded-xl p-4 text-sm" role="status">
        <p>{{ otherOpenReview ? (existingLookupPending ? 'Abriendo la solicitud comercial existente y su wizard de Pricing…' : 'No se pudo abrir la solicitud comercial existente. Reintente la apertura en la comparación.') : recoveringLegacy || claiming ? 'Recuperando comparación histórica…' : 'No se ha recuperado la comparación original. No se guardará una revisión sin evidencia.' }}</p>
        <div v-if="!otherOpenReview && !recoveringLegacy && !claiming" class="mt-2 flex flex-wrap gap-2">
          <DhButton v-if="(canModifyQuote(selected) && (!evidence.structured || appliedFields.length > 0)) || canRecoverLegacyExw(selected)" size="sm" label="Verificar solicitud" @click="claimReview(true)" />
          <DhButton variant="secondary" size="sm" label="Ver comparación del trámite" @click="openCommercialComparison(selected)" />
        </div>
      </section>
      <section v-if="showWizard && evidence.structured && !originalReference" class="dh-glass rounded-xl p-4 text-sm" role="status">
        <p>{{ referenceLoading ? 'Cargando revisión aceptada y cambios solicitados…' : referenceError || 'No se encontró la revisión aceptada exacta. No se sustituirá por otra revisión.' }}</p>
        <DhButton v-if="!referenceLoading" class="mt-2" variant="secondary" label="Reintentar" @click="loadOriginalReference" />
      </section>
      <div v-if="showWizard && selected.acceptedOptionId && isQuoteModification(selected) && evidence.structured && ((Boolean(originalReference) && (appliedChanges.length > 0 || pendingNoApply.length)) || operationsDraftMounted)" ref="wizardAnchor" class="scroll-mt-4">
      <DhCard v-if="showWizard && operationsUnverifiedCosts.length" padding="sm" role="status">
        <p class="font-semibold">Costos con evidencia pendiente</p>
        <ul class="mt-1 list-inside list-disc">
          <li v-for="row in operationsUnverifiedCosts" :key="row.field">{{ row.label }}</li>
        </ul>
        <p class="mt-1 text-sm text-[var(--dh-text-muted)]">Revise el dato en la comparación y solicite la corrección a Operations si falta cantidad, moneda o referencia.</p>
      </DhCard>
      <PricingAlternativeWizardCrystal
        :key="'operations:' + selected.id" :rate-id="selected.acceptedOptionId" :operations-review-id="selected.id" :operations-choice-fields="operationsDraftFields" :operations-cost-only="operationsCostOnly" :operations-cost-draft="operationsCostDraft" :operations-field-draft="operationsFieldDraft" :operations-cargo-draft="operationsCargoDraft" :operations-measurement-draft="operationsMeasurementDraft" :operations-equipment-weight-draft="operationsEquipmentWeightDraft" :operations-additional-cost-draft="operationsAdditionalCostDraft" :operations-confirmed-cost-ids="operationsConfirmedCostIds" :operations-weight-draft="operationsWeightDraft" :operations-exw-draft="operationsExwDraft" :operations-has-weight-change="operationsHasWeightChange" :operations-expected-cost-changes="requestedCostRows.length" :operations-other-changes="operationsOtherChanges" :operations-lease-valid="validLease" :operations-evidence-ready="isQuoteModification(selected) && evidence.structured && Boolean(originalReference)" :operations-lease-token="lease?.token ?? null" :operations-review-version="selected.version" :operations-pending-labels="pendingLabels" @operations-decisions-pending="revealPendingDecisions" @operations-revision-saved="onOperationsRevisionSaved" />
      </div>
      <DhCard v-if="!isQuoteModification(selected) && !showWizard && !pendingSavedRevision && !isLegacyExwPickup(selected) && !['REJECTED', 'SUPERSEDED', 'NO_PRICE_CHANGE_REQUIRED', 'RESOLVED_MODIFIED'].includes(selected.status)" title="Solicitud de servicio adicional" subtitle="Decisión exclusiva de solicitudes de servicios adicionales, sin modificación de QUO.">
        <div class="grid gap-4 md:grid-cols-2">
          <DhSelect v-model="decision" label="Decisión de Pricing" :options="decisions" placeholder="Seleccione una decisión" />
          <DhTextarea v-model="reason" label="Motivo obligatorio de resolución" placeholder="Describa la evaluación comercial y el siguiente paso autorizado." />
        </div>
        <div class="mt-4 flex justify-end gap-2">
          <DhButton variant="secondary" label="Cancelar" @click="selected = null" />
          <DhButton label="Guardar decisión" :loading="saving" :disabled="!canSubmit" @click="submitReview" />
        </div>
      </DhCard>
    </template>
  </div>
</template>
