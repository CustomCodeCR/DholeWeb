<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { DhBadge } from '@/shared/components/atoms'
import { useRoute, useRouter } from 'vue-router'
import { callEndpoint } from '@/core/api/callEndpoint'
import { unwrapApiResponse } from '@/core/api/apiResponse'
import { useToastStore } from '@/core/stores/toastStore'
import PricingAlternativeWizardCrystal from '@/modules/pricing/components/PricingAlternativeWizardCrystal.vue'
import SellerGuideButton from '@/modules/pricing/components/SellerGuideButton.vue'
import PricingSellerHandoffPreview from '@/modules/pricing/components/PricingSellerHandoffPreview.vue'
import { isWarehouseField } from '@/modules/pricing/utils/pricingReviewEvidence'
import { usePricingWarehouseLabels } from '@/modules/pricing/composables/usePricingWarehouseLabels'

const route = useRoute()
const router = useRouter()
const toast = useToastStore()
const activeWizardStep = ref(1)
function syncTourStep() {
  const active = document.querySelector('.pricing-crystal-shell .crystal-step--active')
  const number = Number(active?.querySelector('span')?.textContent?.trim())
  if (number >= 1 && number <= 9) activeWizardStep.value = number
}
let observer: MutationObserver | null = null
let editGuardTimer: number | undefined
let editGuardChecking = false
let editGuardRedirected = false

interface ReturnEntry {
  reason?: string | null
  returnedAtUtc?: string | null
  returnedByName?: string | null
}
interface SellerEditContext {
  status: string
  rateId?: string | null
  lockedByUserId?: string | null
  lockedByName?: string | null
  lockExpiresAtUtc?: string | null
  kind?: string | null
  preparedRevisionNumber?: number | null
  clientName?: string | null
  sellerName?: string | null
  executiveName?: string | null
  originName?: string | null
  destinationName?: string | null
  poeName?: string | null
  podName?: string | null
  shipmentMode?: string | null
  incotermName?: string | null
  equipmentType?: string | null
  equipmentQuantity?: number | null
  requestedAtUtc?: string | null
  returnReason?: string | null
  payload?: {
    pricingReturn?: ReturnEntry | null
    pricingReturnHistory?: ReturnEntry[] | null
    modification?: { quote?: string | null; sourceRevisionNumber?: number | null; changes?: Array<{ field?: string; action?: string; original?: string; requested?: string }> } | null
  } | null
}
const props = defineProps<{ readOnlyRequest?: SellerEditContext | null; readOnlyReason?: string }>()
const loadedEditContext = ref<SellerEditContext | null>(null)
const returnedRequest = computed(() => props.readOnlyRequest ?? loadedEditContext.value)
const isReadOnly = computed(() => Boolean(props.readOnlyRequest))
const isCurrentlyReturned = computed(() => returnedRequest.value?.status === 'Returned')
const recordedChanges = computed(() => returnedRequest.value?.payload?.modification?.changes ?? [])
const resolveWarehouse = usePricingWarehouseLabels(computed(() => recordedChanges.value
  .filter(row => isWarehouseField(row.field || '')).flatMap(row => [row.original || '', row.requested || ''])))
const comparisonRows = computed(() => recordedChanges.value.map((row, index) => ({
  id: 'seller-request-' + index, field: row.field || 'Campo sin identificar', action: row.action || '',
  original: isWarehouseField(row.field || '') ? resolveWarehouse(row.original || '') : row.original || '—',
  requested: isWarehouseField(row.field || '') ? resolveWarehouse(row.requested || '') : row.requested || '—',
})))
const returnHistory = computed(() => returnedRequest.value?.payload?.pricingReturnHistory ?? [])
const currentReturn = computed(() => returnedRequest.value?.payload?.pricingReturn ?? returnHistory.value.at(-1))
const returnReason = computed(() => returnedRequest.value?.returnReason || currentReturn.value?.reason
  || returnHistory.value.at(-1)?.reason || 'Revise los datos de la solicitud.')
function returnDate(value?: string | null) {
  if (!value) return 'Fecha no registrada'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Fecha no registrada' : date.toLocaleString('es-CR')
}

// Pricing can claim a request while the seller already has its edit tab open.
// Keep that tab synchronized; the server independently rejects stale PUTs.
async function verifySellerEditAccess() {
  const id = sellerEditRequestId.value
  if (!id || document.hidden || editGuardChecking || editGuardRedirected) return
  editGuardChecking = true
  try {
    const response = await callEndpoint<unknown>({
      method: 'GET',
      path: '/api/pricing/rate-requests/mine/' + encodeURIComponent(id),
      headers: { Accept: 'application/json' },
    })
    const request = unwrapApiResponse<SellerEditContext>(response as never)
    if (sellerEditRequestId.value !== id) return
    loadedEditContext.value = request.status === 'Returned' || request.returnReason
      || request.payload?.pricingReturn || request.payload?.pricingReturnHistory?.length ? request : null
    const claimed = Boolean(request.lockedByUserId && request.lockExpiresAtUtc
      && new Date(request.lockExpiresAtUtc).getTime() > Date.now())
    if (!['Open', 'Returned'].includes(request.status) || (request.rateId && !(request.kind === 'Modification' && request.status === 'Open' && !request.preparedRevisionNumber)) || claimed) {
      editGuardRedirected = true
      toast.warning('Edición bloqueada', claimed
        ? (request.lockedByName || 'Pricing') + ' ya tomó esta solicitud. Sus cambios no se pueden guardar.'
        : 'La solicitud ya está siendo procesada o fue completada.')
      await router.replace('/home')
    }
  } catch {
    // A temporary connection error must not discard an unfinished form.
    // The PUT endpoint always checks the current claim atomically.
  } finally {
    editGuardChecking = false
  }
}

function onSellerEditVisible() {
  if (!document.hidden) void verifySellerEditAccess()
}

onMounted(() => {
  if (isReadOnly.value) return
  syncTourStep()
  observer = new MutationObserver(syncTourStep)
  observer.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] })
  void verifySellerEditAccess()
  editGuardTimer = window.setInterval(() => { void verifySellerEditAccess() }, 5000)
  document.addEventListener('visibilitychange', onSellerEditVisible)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  if (editGuardTimer !== undefined) window.clearInterval(editGuardTimer)
  document.removeEventListener('visibilitychange', onSellerEditVisible)
})
const sellerEditRequestId = computed(() => isReadOnly.value ? null : String(route.params.requestId ?? '').trim() || null)
watch(sellerEditRequestId, () => {
  loadedEditContext.value = null
  editGuardRedirected = false
  void verifySellerEditAccess()
})
const sellerDuplicateRequestId = computed(() => {
  const value = route.query.duplicateRequestId
  return typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : null
})
const sellerModificationRateId = computed(() => {
  const value = route.query.modifyRateId
  return typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : null
})
</script>

<template>
  <div data-seller-guide="request-intro" class="space-y-3">
    <div v-if="!isReadOnly" class="flex flex-wrap items-center justify-end gap-2">
      <SellerGuideButton context="request" :modification="Boolean(sellerModificationRateId)"
        :step="activeWizardStep" />
    </div>
    <section v-if="returnedRequest" class="space-y-4 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 text-[var(--dh-text)] sm:p-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-xs font-bold uppercase tracking-wide text-[var(--dh-text-muted)]">{{ returnedRequest.kind === 'Modification' ? 'Solicitud de modificación' : 'Solicitud de cotización' }}</p>
          <h2 class="mt-1 text-lg font-bold">{{ returnedRequest.clientName || 'Cliente sin definir' }}</h2>
          <p v-if="returnedRequest.payload?.modification?.quote" class="text-sm text-[var(--dh-text-muted)]">{{ returnedRequest.payload.modification.quote }}</p>
        </div>
        <DhBadge :label="isCurrentlyReturned ? 'Devuelta por Pricing' : 'Historial de devolución'" :variant="isCurrentlyReturned ? 'warning' : 'neutral'" />
      </div>
      <dl class="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
        <div v-for="field in [
          { label: 'Vendedor', value: returnedRequest.sellerName || returnedRequest.executiveName },
          { label: 'Fecha de solicitud', value: returnDate(returnedRequest.requestedAtUtc) },
          { label: 'Embarque', value: returnedRequest.shipmentMode },
          { label: 'Incoterm', value: returnedRequest.incotermName },
          { label: 'Equipo', value: [returnedRequest.equipmentQuantity, returnedRequest.equipmentType].filter(Boolean).join(' × ') },
          { label: 'Origen · POL', value: returnedRequest.originName },
          { label: 'Entrada · POE', value: returnedRequest.poeName || returnedRequest.destinationName },
          { label: 'Destino final · POD', value: returnedRequest.podName || returnedRequest.destinationName },
        ]" :key="field.label" class="rounded-lg border border-[var(--dh-border)] bg-[var(--dh-input)] p-3">
          <dt class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ field.label }}</dt>
          <dd class="mt-1 break-words font-semibold">{{ field.value || 'No indicado' }}</dd>
        </div>
      </dl>
      <section class="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
        <h3 class="text-sm font-bold text-amber-600 dark:text-amber-300">{{ isCurrentlyReturned ? 'Motivo de la devolución actual' : 'Último motivo de devolución' }}</h3>
        <p class="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{{ returnReason }}</p>
        <p v-if="currentReturn" class="mt-2 text-xs text-[var(--dh-text-muted)]">{{ currentReturn.returnedByName || 'Pricing' }} · {{ returnDate(currentReturn.returnedAtUtc) }}</p>
      </section>
      <section v-if="returnHistory.length">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-sm font-bold">Historial de devoluciones</h3>
          <DhBadge :label="String(returnHistory.length)" variant="neutral" />
        </div>
        <ol class="mt-3 space-y-2">
          <li v-for="(entry, index) in returnHistory" :key="index" class="rounded-lg border border-[var(--dh-border)] p-3">
            <div class="flex flex-wrap justify-between gap-2 text-xs text-[var(--dh-text-muted)]">
              <span class="font-semibold">Devolución {{ index + 1 }} · {{ entry.returnedByName || 'Pricing' }}</span>
              <time>{{ returnDate(entry.returnedAtUtc) }}</time>
            </div>
            <p class="mt-2 whitespace-pre-wrap break-words text-sm">{{ entry.reason || 'Motivo no disponible' }}</p>
          </li>
        </ol>
      </section>
      <p v-if="isReadOnly" class="text-sm font-semibold text-[var(--dh-text-muted)]">{{ readOnlyReason || 'Consulta de solo lectura.' }}</p>
      <p v-else class="text-sm font-semibold">{{ isCurrentlyReturned ? 'Corrija los datos en el formulario de abajo y vuelva a enviar la misma solicitud a Pricing.' : 'La solicitud ya está abierta en Pricing. Puede corregir los datos en el formulario de abajo.' }}</p>
    </section>
    <PricingSellerHandoffPreview v-if="returnedRequest?.kind === 'Modification' || returnedRequest?.payload?.modification"
      :snapshot="{ form: {}, context: {}, sellerContext: {}, pickupLocations: [], documents: [],
        clientName: '', executiveName: '', originName: '', destinationName: '', poeName: '', podName: '', priority: '' }"
      equipment-label="" service-labels="" origin-label="" destination-label="" pod-label="" incoterm-label=""
      :is-land="false" :comparison-only="true" :comparison-rows="comparisonRows"
      request-heading="Cambios solicitados por Ventas"
      :request-reference="(returnedRequest?.payload?.modification?.quote || 'Cotización original') + ' · REV ' + (returnedRequest?.payload?.modification?.sourceRevisionNumber ?? 'No registrada')"
      title="Antes y después · solicitud de modificación"
      subtitle="Comparación registrada · solo lectura"
      comparison-unavailable="No hay diferencias detalladas registradas en esta solicitud."
    />
    <PricingAlternativeWizardCrystal v-if="!isReadOnly" seller-request-mode
      :key="sellerDuplicateRequestId ?? sellerEditRequestId ?? sellerModificationRateId ?? 'new-request'"
      :seller-edit-request-id="sellerEditRequestId"
      :seller-duplicate-request-id="sellerDuplicateRequestId"
      :seller-modification-rate-id="sellerModificationRateId" />
  </div>
</template>
