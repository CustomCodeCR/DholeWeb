<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, RefreshCw, ClipboardCheck } from 'lucide-vue-next'
import { DhBadge, DhButton, DhSelect, DhTextarea } from '@/shared/components/atoms'
import { DhCard, DhDataTable, type DhTableColumn } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import PricingAlternativeWizardCrystal from '@/modules/pricing/components/PricingAlternativeWizardCrystal.vue'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import { parseReviewEvidence, costDisplay, type ReviewChange } from '@/modules/pricing/utils/pricingReviewEvidence'
import { costCategoryLabel, chargeBasisLabel } from '@/modules/operations/utils/costCheckPresentation'
import { fetchClient } from '@/core/api/fetchConfig'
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
const currencyLabels = ref<Record<string, string>>({})
const evidence = computed(() => parseReviewEvidence(selected.value?.evidenceJson))
const structuralRows = computed(() => evidence.value.rows.filter(row => !row.field.startsWith('cost:')))
const costRows = computed(() => evidence.value.rows.filter(row => row.field.startsWith('cost:')))
const fullRequote = computed(() => selected.value?.reason.startsWith('Recotización integral requerida:') === true)
const changeColumns: DhTableColumn<ReviewChange>[] = [
  { key: 'label', label: 'Campo / rubro' }, { key: 'action', label: 'Acción' },
  { key: 'original', label: 'Original' }, { key: 'requested', label: 'Solicitado por Operations' },
]
const costColumns: DhTableColumn<ReviewChange>[] = [
  ...changeColumns, { key: 'difference', label: 'Diferencia' }, { key: 'reason', label: 'Motivo' },
]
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
  if (!review || !review.acceptedOptionId || !auth.hasScope('pricing.rate.update')) return
  showWizard.value = true
}
const reason = ref('')
const pages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
const canSubmit = computed(() => canReview.value && selected.value && !showWizard.value &&
  Boolean(decision.value) && reason.value.trim().length >= 10 && reason.value.trim().length <= 2000 && !saving.value)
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
        notice.value = 'La solicitud se actualizó. Revise nuevamente los cambios antes de decidir.'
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
  showWizard.value = false
  decision.value = ''
  reason.value = ''
  error.value = ''
}
async function submitReview() {
  if (!selected.value || !canSubmit.value) return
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
  showWizard.value = false; selected.value = null; rows.value = []; total.value = 0; page.value = 1
  currencyLabels.value = {}; void loadCurrencies()
  autoOpenReviewId = targetReviewId.value; void load()
}, { immediate: true })
watch(selected, (current, previous) => { if (!current && previous && !saving.value) void load() })
</script>

<template>
  <div class="mx-auto w-full max-w-[1550px] space-y-5 px-3 py-4 sm:px-6 sm:py-6">
    <DhPageHeader title="Solicitud de modificación · Operations" subtitle="Compare la QUO aceptada con los cambios solicitados y continúe en el wizard de Pricing." :icon="ClipboardCheck" :hide-excel-export="true">
      <template #actions>
        <DhButton variant="secondary" :icon="ArrowLeft" :label="targetReviewId ? 'Volver al dashboard' : 'Volver a Pricing'" @click="router.push(targetReviewId ? '/home' : '/pricing/rates')" />
        <DhButton v-if="targetReviewId" variant="secondary" label="Ver todas" @click="router.replace({ name: 'pricing-operations-reviews', query: {} })" />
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
          <DhBadge :variant="row.status === 'NO_PRICE_CHANGE_REQUIRED' ? 'success' : row.status === 'REJECTED' ? 'danger' : 'warning'">{{ status(row.status) }}</DhBadge>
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
      <DhCard title="Datos de la solicitud" :subtitle="(selected.quoNumber || 'QUO vinculada') + ' · ' + selected.idtra">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <DhBadge :variant="fullRequote ? 'danger' : 'warning'">{{ fullRequote ? 'Recotización integral' : 'Revisión comercial' }}</DhBadge>
          <DhBadge :variant="selected.status === 'REJECTED' ? 'danger' : selected.status === 'NO_PRICE_CHANGE_REQUIRED' ? 'success' : 'warning'">{{ status(selected.status) }}</DhBadge>
          <DhButton variant="secondary" label="Cerrar revisión" :disabled="showWizard" @click="selected = null" />
        </div>
        <div class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div><p class="text-xs text-[var(--dh-text-muted)]">IDTRA</p><RouterLink :to="`/operations/cases/${selected.caseId}`" class="font-bold text-[var(--dh-primary)] hover:underline">{{ selected.idtra }}</RouterLink></div>
          <div><p class="text-xs text-[var(--dh-text-muted)]">Cliente</p><p class="font-semibold">{{ selected.quotedContext?.clientName || '—' }}</p></div>
          <div><p class="text-xs text-[var(--dh-text-muted)]">Ejecutivo</p><p class="font-semibold">{{ selected.quotedContext?.executiveName || '—' }}</p></div>
          <div><p class="text-xs text-[var(--dh-text-muted)]">Fecha de solicitud</p><p class="font-semibold">{{ date(selected.requestedAtUtc) }}</p></div>
          <div><p class="text-xs text-[var(--dh-text-muted)]">Revisión comercial original</p><p class="font-semibold">{{ evidence.revision ?? 'No registrada' }}</p></div>
          <div><p class="text-xs text-[var(--dh-text-muted)]">Incoterm de referencia</p><p class="font-semibold">{{ selected.quotedContext?.incotermName || '—' }}</p></div>
          <div class="sm:col-span-2"><p class="text-xs text-[var(--dh-text-muted)]">Ruta de la QUO vinculada (referencia actual)</p><p class="font-semibold">{{ [selected.quotedContext?.polName, selected.quotedContext?.poeName, selected.quotedContext?.podName].filter(Boolean).join(' → ') || '—' }}</p></div>
        </div>
      </DhCard>
      <DhCard title="Qué solicitó modificar Operations" :subtitle="evidence.structured ? evidence.rows.length + ' diferencias confirmadas · evidencia de la solicitud original' : 'Solicitud histórica · detalle estructurado aún no recibido'">
        <p v-if="!evidence.structured" class="text-sm text-[var(--dh-text-muted)]">No se inferirán cambios ni monedas a partir de texto ambiguo. Reintente el envío de la solicitud desde Operations para recuperar sus filas originales sin duplicarla.</p>
        <DhDataTable v-if="structuralRows.length" :columns="changeColumns" :rows="structuralRows">
          <template #cell-action="{ row }"><DhBadge variant="warning">{{ row.action }}</DhBadge></template>
          <template #cell-original="{ row }"><span class="whitespace-pre-wrap break-words">{{ row.original || '—' }}</span></template>
          <template #cell-requested="{ row }"><strong class="whitespace-pre-wrap break-words">{{ row.requested || '—' }}</strong></template>
        </DhDataTable>
        <p v-else-if="evidence.structured" class="text-sm text-[var(--dh-text-muted)]">Sin cambios estructurales registrados.</p>
      </DhCard>
      <DhCard v-if="costRows.length" title="Costos solicitados" :subtitle="costRows.length + ' rubros con diferencias · montos totales del rubro'">
        <DhDataTable :columns="costColumns" :rows="costRows">
          <template #cell-label="{ row }">
            <p class="font-bold">{{ row.label }}</p>
            <p class="text-xs text-[var(--dh-text-muted)]">{{ costCategoryLabel(row.category) }} · {{ chargeBasisLabel(row.unit) }}<template v-if="row.quantity != null"> · Cant. {{ row.quantity }}</template></p>
            <p v-if="row.supplier" class="text-xs text-[var(--dh-text-muted)]">{{ row.supplier }}</p>
          </template>
          <template #cell-action="{ row }"><DhBadge variant="warning">{{ row.action }}</DhBadge></template>
          <template #cell-original="{ row }">{{ costDisplay(row.original, row.currencyCode, currencyLabels) }}</template>
          <template #cell-requested="{ row }"><strong>{{ costDisplay(row.requested, row.currencyCode, currencyLabels) }}</strong></template>
          <template #cell-difference="{ row }"><DhBadge :variant="Number(row.difference) > 0 ? 'danger' : Number(row.difference) < 0 ? 'success' : 'neutral'">{{ row.difference ? costDisplay(row.difference, row.currencyCode, currencyLabels) : '—' }}</DhBadge></template>
          <template #cell-reason="{ row }"><span class="whitespace-pre-wrap break-words">{{ row.reason || '—' }}</span></template>
        </DhDataTable>
      </DhCard>
      <DhCard title="Observaciones y evidencia original">
        <p class="whitespace-pre-wrap break-words text-sm">{{ selected.reason }}</p>
      </DhCard>
      <DhCard title="Continuar modificación de la QUO" subtitle="Utiliza el wizard existente de Pricing. Revise y aplique los cambios antes de guardar una nueva revisión.">
        <div class="flex flex-wrap gap-2">
          <DhButton v-if="selected.acceptedOptionId" variant="secondary" label="Consultar QUO" @click="router.push({ name: 'pricing-rate-wizard', params: { rateId: selected.acceptedOptionId }, query: { mode: 'view' } })" />
          <DhButton v-if="selected.acceptedOptionId && auth.hasScope('pricing.rate.update') && selected.status !== 'REJECTED' && selected.status !== 'NO_PRICE_CHANGE_REQUIRED'" label="Abrir wizard de modificación" :disabled="showWizard" @click="openWizard" />
        </div>
        <p class="mt-3 text-xs text-[var(--dh-text-muted)]">El wizard se abre con la tarifa vigente. La aplicación de los cambios y la resolución de esta solicitud son acciones explícitas e independientes; no se envía automáticamente al cliente.</p>
      </DhCard>
      <DhCard v-if="showWizard && selected.acceptedOptionId" title="Modificación de tarifa" subtitle="Mismo wizard de Pricing · los datos solicitados permanecen visibles arriba.">
        <DhButton variant="secondary" label="Cerrar wizard sin resolver solicitud" @click="showWizard = false" />
        <PricingAlternativeWizardCrystal :key="'operations:' + selected.id" :rate-id="selected.acceptedOptionId" />
      </DhCard>
      <DhCard v-if="!showWizard && selected.status !== 'REJECTED' && selected.status !== 'NO_PRICE_CHANGE_REQUIRED'" title="Resolución comercial" subtitle="Registre la decisión únicamente después de evaluar las diferencias.">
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
