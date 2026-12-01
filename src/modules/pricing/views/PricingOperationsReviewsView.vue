<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, RefreshCw, ClipboardCheck } from 'lucide-vue-next'
import { DhBadge, DhButton, DhSelect, DhTextarea } from '@/shared/components/atoms'
import { DhCard, DhDataTable, type DhTableColumn } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import PricingAlternativeWizardCrystal from '@/modules/pricing/components/PricingAlternativeWizardCrystal.vue'
import PricingSellerHandoffPreview from '@/modules/pricing/components/PricingSellerHandoffPreview.vue'
import { usePricingWarehouseLabels } from '@/modules/pricing/composables/usePricingWarehouseLabels'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import { parseReviewEvidence, parseLegacyReviewCosts, recoverLegacyCostEvidence, costDisplay, isWarehouseField, operationsHandoffReference, buildOperationsCostDraft } from '@/modules/pricing/utils/pricingReviewEvidence'
import { costCategoryLabel, chargeBasisLabel } from '@/modules/operations/utils/costCheckPresentation'
import { fetchClient } from '@/core/api/fetchConfig'
import { PricingService } from '@/core/services/pricingService'
import { useToastStore } from '@/core/stores/toastStore'
import { useAuthStore } from '@/core/stores/authStore'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'

interface PricingOperationsReview {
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
  decidedAtUtc: string | null
  decisionReason: string | null
  version: number
}
interface PagedReview { items: PricingOperationsReview[]; total: number; page: number; pageSize: number }

const router = useRouter()
const route = useRoute()
const targetReviewId = computed(() => typeof route.query.reviewId === 'string' ? route.query.reviewId : '')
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
const pendingSavedRevision = ref<{ rateId: string; revisionNumber: number } | null>(null)
const currencyLabels = ref<Record<string, string>>({})
const evidence = computed(() => parseReviewEvidence(selected.value?.evidenceJson))
const legacyRows = computed(() => !selected.value?.evidenceJson?.trim() ? parseLegacyReviewCosts(selected.value?.reason) : [])
const historicalRevisions = ref<Awaited<ReturnType<typeof PricingService.getRateRevisions>>>([])
const recoveredEvidence = computed(() => recoverLegacyCostEvidence(legacyRows.value, historicalRevisions.value, currencyLabels.value))
const comparisonChanges = computed(() => evidence.value.structured ? evidence.value.rows : recoveredEvidence.value.rows)
const originalRevision = computed(() => evidence.value.revision ?? recoveredEvidence.value.revision)
const operationsCostDraft = computed(() => buildOperationsCostDraft(comparisonChanges.value,
  historicalRevisions.value, originalRevision.value, selected.value?.acceptedOptionId, currencyLabels.value))
watch(() => selected.value?.id, async () => {
  historicalRevisions.value = []
  const review = selected.value
  if (!review?.acceptedOptionId) return
  const user = auth.userId
  try {
    const revisions = await PricingService.getRateRevisions(review.acceptedOptionId)
    if (selected.value?.id === review.id && auth.userId === user) historicalRevisions.value = revisions
  } catch { /* keep unresolved evidence; do not substitute the current rate */ }
})
const fullRequote = computed(() => selected.value?.reason.startsWith('Recotización integral requerida:') === true)
const originalReference = computed(() => operationsHandoffReference(
  historicalRevisions.value, originalRevision.value, selected.value?.acceptedOptionId))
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
// Same four-screen renderer as Sales. Original evidence remains immutable.
const handoffSnapshot = computed(() => {
  const original = originalReference.value?.snapshot
  if (!original) return {
    form: {} as Record<string, unknown>, context: {}, sellerContext: {}, pickupLocations: [], documents: [],
    clientName: '', executiveName: '', originName: '', destinationName: '', poeName: '', podName: '', priority: '',
  }
  const warehouseId = original.form.warehouseId
  return { ...original, form: { ...original.form,
    ...(typeof warehouseId === 'string' && warehouseId ? { warehouseName: resolveWarehouse(warehouseId) } : {}) } }
})
function isQuoteModification(review: PricingOperationsReview | null) {
  return review?.serviceCode === 'QUOTE_DISCREPANCY'
}
function hasSavedRevision(review: PricingOperationsReview | null) {
  return Boolean(isQuoteModification(review) && review?.status === 'REVISION_REQUIRED' &&
    /^(?:Revisión \d+ guardada|La revisión fue guardada|Tarifa modificada)/i.test(review.decisionReason || ''))
}
function canEditReview(review: PricingOperationsReview) {
  return Boolean(isQuoteModification(review) && review.acceptedOptionId && auth.hasScope('pricing.rate.update') &&
    !['REJECTED', 'NO_PRICE_CHANGE_REQUIRED', 'RESOLVED_MODIFIED'].includes(review.status))
}
async function loadCurrencies() {
  const user = auth.userId
  try {
    const items = await CatalogItemsService.select({ catalogGroupSlug: 'currencies' })
    if (user !== auth.userId) return
    currencyLabels.value = Object.fromEntries(items.flatMap(item => {
      const iso = [item.value, item.label, item.slug, item.code].find(value => /^[A-Za-z]{3}$/.test(value || ''))?.toUpperCase()
      return iso ? [item.id, item.code, item.value, item.label].filter(Boolean).map(key => [key.toLowerCase(), iso]) : []
    }))
  } catch { if (user === auth.userId) currencyLabels.value = {} }
}
function openWizard() {
  const review = selected.value
  if (!review || !canEditReview(review)) return
  showWizard.value = true
}
const reason = ref('')
const pages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
const canSubmit = computed(() => canReview.value && selected.value && !isQuoteModification(selected.value) && !showWizard.value &&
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
    PENDING_REVIEW: 'Pendiente de Pricing',
    NO_PRICE_CHANGE_REQUIRED: 'Conciliado',
    RESOLVED_MODIFIED: 'Modificada y conciliada',
    REVISION_REQUIRED: 'Requiere revisión',
    REJECTED: 'Rechazado',
  } as Record<string, string>)[value] || value.replaceAll('_', ' ')
}
let loadSequence = 0
async function load() {
  const generation = ++loadSequence
  const user = auth.userId
  if (!canReview.value) { rows.value = []; total.value = 0; loading.value = false; return }
  loading.value = true
  error.value = ''
  try {
    const data = await fetchClient<PagedReview>(
      `/api/pricing/operations-reviews?page=${page.value}&pageSize=${pageSize}${targetReviewId.value ? '&reviewId=' + encodeURIComponent(targetReviewId.value) : ''}`,
      { method: 'GET' })
    if (generation !== loadSequence || user !== auth.userId || !canReview.value) return
    rows.value = Array.isArray(data.items) ? data.items : []
    total.value = data.total || 0
    if (selected.value) {
      const updated = rows.value.find(row => row.id === selected.value?.id)
      if (updated && updated.version !== selected.value.version && !saving.value && !showWizard.value) {
        selected.value = updated; decision.value = ''; reason.value = ''
        notice.value = 'La solicitud se actualizó.'
      }
    }
    if (autoOpenReviewId) {
      const target = rows.value.find(row => row.id === autoOpenReviewId)
      autoOpenReviewId = ''
      if (target) openReview(target)
    }
  } catch (cause) {
    if (generation === loadSequence) {
      rows.value = []; total.value = 0
      error.value = cause instanceof Error ? cause.message : 'No fue posible cargar revisiones.'
    }
  } finally {
    if (generation === loadSequence) loading.value = false
  }
}
function openReview(review: PricingOperationsReview) {
  if (!canReview.value) return
  selected.value = review
  showWizard.value = canEditReview(review) && !hasSavedRevision(review)
  pendingSavedRevision.value = null
  decision.value = ''
  reason.value = ''
  error.value = ''
}
async function handoffSavedRevision() {
  const review = selected.value
  const saved = pendingSavedRevision.value
  if (!review || !saved || saving.value || saved.rateId !== review.acceptedOptionId) return
  saving.value = true
  error.value = ''
  try {
    const result = await fetchClient<{ caseId: string; status: string }>(
      `/api/pricing/operations-reviews/${review.id}/revision-saved`,
      { method: 'POST', body: saved })
    if (selected.value?.id !== review.id) return
    if (result.caseId !== review.caseId) throw new Error('El trámite devuelto no coincide con la solicitud.')
    toast.success('Revisión guardada', 'Operations verificará los costos contra los importes registrados en el trámite.')
    await router.replace({ path: `/operations/cases/${review.caseId}`, query: { pricingReview: review.operationsRequestId } })
  } catch (cause) {
    if (selected.value?.id === review.id)
      error.value = 'La QUO ya está guardada. No vuelva a guardar; reintente la conciliación. ' +
        (cause instanceof Error ? cause.message : '')
  } finally { saving.value = false }
}
function onOperationsRevisionSaved(result: { rateId: string; revisionNumber: number }) {
  if (!selected.value || result.rateId !== selected.value.acceptedOptionId) return
  pendingSavedRevision.value = result
  showWizard.value = false
  void handoffSavedRevision()
}
async function recoverExistingRevision() {
  const review = selected.value
  if (!review?.acceptedOptionId || !canEditReview(review) || saving.value) return
  saving.value = true
  error.value = ''
  try {
    const rate = await PricingService.getRate(review.acceptedOptionId)
    if (selected.value?.id !== review.id) return
    const revisionNumber = Number(rate.revisionNumber)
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
  if (!selected.value || isQuoteModification(selected.value) || !canSubmit.value) return
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    await fetchClient(
      `/api/pricing/operations-reviews/${selected.value.id}/decision`,
      { method: 'POST', body: {
        outcome: decision.value, reason: reason.value.trim(),
        expectedVersion: selected.value.version,
      } })
    selected.value = null
    notice.value = 'Decisión registrada para Operations; la QUO aceptada conserva sus importes.'
    await load()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'No se pudo guardar la revisión.'
  } finally {
    saving.value = false
  }
}
async function changePage(next: number) {
  page.value = Math.min(Math.max(1, next), pages.value)
  await load()
}
watch(showWizard, (current, previous) => { if (!current && previous) void load() })
useRealtimeListRefresh({ prefixes: ['/api/pricing', '/api/pricing/rates'], refresh: load,
  isEditing: () => showWizard.value || Boolean(reason.value.trim()) || saving.value })
function recoverReviews() { if (!showWizard.value && !reason.value.trim() && !saving.value) void load() }
onMounted(() => {
  window.addEventListener('dhole:notification:realtime-connected', recoverReviews)
  window.addEventListener('focus', recoverReviews)
})
onBeforeUnmount(() => {
  ++loadSequence
  window.removeEventListener('dhole:notification:realtime-connected', recoverReviews)
  window.removeEventListener('focus', recoverReviews)
})
watch([() => auth.userId, canReview, targetReviewId], () => {
  showWizard.value = false; selected.value = null; pendingSavedRevision.value = null; rows.value = []; total.value = 0; page.value = 1
  currencyLabels.value = {}; void loadCurrencies()
  autoOpenReviewId = targetReviewId.value; void load()
}, { immediate: true })
watch(selected, (current, previous) => { if (!current && previous && !saving.value) void load() })
</script>

<template>
  <div class="mx-auto w-full max-w-[1550px] space-y-5 px-3 py-4 sm:px-6 sm:py-6">
    <DhPageHeader v-if="!selected" title="Solicitud de modificación · Operations" subtitle="Compare la QUO aceptada con los cambios solicitados y continúe en el wizard de Pricing." :icon="ClipboardCheck" :hide-excel-export="true">
      <template #actions>
        <DhButton variant="secondary" :icon="ArrowLeft" :label="targetReviewId ? 'Volver al dashboard' : 'Volver a Pricing'" @click="router.push(targetReviewId ? '/home' : '/pricing/rates')" />
        <DhButton v-if="targetReviewId" variant="secondary" label="Ver todas" @click="router.replace({ name: 'pricing-operations-reviews', query: {} })" />
        <DhButton v-if="selected && canEditReview(selected) && !pendingSavedRevision && !hasSavedRevision(selected)" variant="secondary" size="sm" :loading="saving" label="Recuperar revisión guardada" @click="recoverExistingRevision" />
        <DhButton v-if="showWizard && selected" variant="secondary" size="sm" :icon="ArrowLeft" label="Volver a la solicitud" @click="showWizard = false" />
        <DhButton variant="secondary" :icon="RefreshCw" label="Actualizar" :loading="loading" @click="load" :disabled="showWizard" />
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
          <DhBadge :variant="['NO_PRICE_CHANGE_REQUIRED', 'RESOLVED_MODIFIED'].includes(row.status) ? 'success' : row.status === 'REJECTED' ? 'danger' : 'warning'">{{ status(row.status) }}</DhBadge>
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
        :snapshot="handoffSnapshot"
        :equipment-label="originalReference?.equipmentLabel || ''"
        :service-labels="originalReference?.serviceLabels || ''"
        :origin-label="handoffSnapshot.originName" :destination-label="handoffSnapshot.poeName" :pod-label="handoffSnapshot.podName"
        :incoterm-label="originalReference?.incotermLabel || ''"
        :is-land="originalReference?.isLand || false"
        source-label="Operations"
        :attachments-known="false"
        :context-notice="originalReference ? 'Datos de referencia de la revisión original. Los cambios solicitados se muestran arriba; estos datos no representan una revisión nueva.' : 'No se pudo recuperar la revisión histórica exacta. Los campos sin evidencia quedan sin indicar.'"
        :request-notes="selected.reason"
        :comparison-rows="handoffComparisonRows"
        request-heading="Qué solicitó modificar Operations"
        :request-reference="(selected.quoNumber || 'QUO vinculada') + ' · ' + selected.idtra + ' · REV ' + (originalRevision ?? 'No registrada')"
        request-description="Compare la QUO original con los cambios solicitados. La tarifa original no cambia hasta guardar una revisión."
        :request-badge="fullRequote ? 'Recotización integral' : 'Solicitud de modificación'"
        :comparison-unavailable="evidence.structured ? 'Sin cambios detallados registrados.' : 'Solicitud histórica sin evidencia estructurada. Reintente el envío desde el IDTRA para recuperar los valores originales; no se inferirán del texto.'"
        title="Información solicitada por Operations"
        subtitle="Antes y después · datos de las pantallas 1–4 · solo lectura"
      >
        <template #request-details>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <DhBadge :variant="selected.status === 'REJECTED' ? 'danger' : ['NO_PRICE_CHANGE_REQUIRED', 'RESOLVED_MODIFIED'].includes(selected.status) ? 'success' : 'warning'">{{ status(selected.status) }}</DhBadge>
            <DhButton variant="secondary" label="Cerrar revisión" :disabled="showWizard" @click="selected = null" />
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
      </PricingSellerHandoffPreview>
      <section v-if="isQuoteModification(selected) && showWizard" class="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3">
        <div class="min-w-0">
          <p class="text-sm font-black">Continuar modificación · {{ selected.quoNumber || 'QUO vinculada' }}</p>
          <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Compare los cambios en el wizard y guarde la nueva revisión. Operations verificará los costos automáticamente.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <DhButton v-if="canEditReview(selected) && !pendingSavedRevision && !hasSavedRevision(selected)" variant="secondary" size="sm" :loading="saving" label="Recuperar revisión guardada" @click="recoverExistingRevision" />
          <DhButton variant="secondary" size="sm" :icon="ArrowLeft" label="Volver a la solicitud" @click="showWizard = false" />
          <DhButton label="Volver al dashboard" variant="secondary" @click="router.push('/home')" />
        </div>
      </section>
      <DhCard v-if="pendingSavedRevision" title="Revisión guardada" subtitle="No guarde nuevamente la QUO. La conciliación de Operations es una acción recuperable.">
        <div class="flex flex-wrap items-center gap-3">
          <DhBadge variant="warning">Revisión {{ pendingSavedRevision.revisionNumber }} · verificar costos</DhBadge>
          <DhButton :loading="saving" label="Reintentar conciliación" @click="handoffSavedRevision" />
          <DhButton variant="secondary" :disabled="saving" label="Volver al trámite" @click="router.push({ path: '/operations/cases/' + selected.caseId, query: { pricingReview: selected.operationsRequestId } })" />
        </div>
      </DhCard>
      <DhCard v-else-if="isQuoteModification(selected) && !showWizard && hasSavedRevision(selected)" title="Modificación guardada" subtitle="La revisión existente se utiliza para conciliar Operations. No se necesita otra decisión ni guardar nuevamente.">
        <p class="text-sm">{{ selected.decisionReason }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <DhButton v-if="canEditReview(selected)" :loading="saving" label="Recuperar revisión guardada" @click="recoverExistingRevision" />
          <DhButton variant="secondary" :disabled="saving" label="Volver al trámite" @click="router.push({ path: '/operations/cases/' + selected.caseId, query: { pricingReview: selected.operationsRequestId } })" />
          <DhButton v-if="canEditReview(selected)" variant="secondary" :disabled="saving" label="Editar si aún hay diferencias" @click="openWizard" />
        </div>
      </DhCard>
      <DhCard v-else-if="isQuoteModification(selected) && !showWizard" :title="selected.status === 'RESOLVED_MODIFIED' ? 'Tarifa modificada y conciliada' : 'Modificación de la QUO'" :subtitle="selected.status === 'RESOLVED_MODIFIED' ? 'Operations confirmó los costos de la revisión guardada.' : 'Guarde la modificación para conciliar automáticamente el trámite.'">
        <div class="flex flex-wrap gap-2">
          <DhButton v-if="selected.acceptedOptionId" variant="secondary" label="Consultar QUO" @click="router.push({ name: 'pricing-rate-wizard', params: { rateId: selected.acceptedOptionId }, query: { mode: 'view' } })" />
          <DhButton v-if="canEditReview(selected)" label="Continuar modificación" @click="openWizard" />
          <DhButton v-if="selected.status === 'RESOLVED_MODIFIED'" label="Volver al trámite" @click="router.push({ path: '/operations/cases/' + selected.caseId, query: { pricingReview: selected.operationsRequestId } })" />
        </div>
        <p v-if="canEditReview(selected)" class="mt-3 text-xs text-[var(--dh-text-muted)]">Guardar envía automáticamente la revisión a Operations y regresa al trámite. No requiere otra decisión ni una nueva aceptación del cliente.</p>
      </DhCard>
      <PricingAlternativeWizardCrystal v-if="showWizard && selected.acceptedOptionId"
        :key="'operations:' + selected.id" :rate-id="selected.acceptedOptionId" :operations-review-id="selected.id" :operations-cost-draft="operationsCostDraft" @operations-revision-saved="onOperationsRevisionSaved" />
      <DhCard v-if="!isQuoteModification(selected) && !showWizard && !pendingSavedRevision && !['REJECTED', 'NO_PRICE_CHANGE_REQUIRED', 'RESOLVED_MODIFIED'].includes(selected.status)" title="Solicitud de servicio adicional" subtitle="Decisión exclusiva de solicitudes de servicios adicionales, sin modificación de QUO.">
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
