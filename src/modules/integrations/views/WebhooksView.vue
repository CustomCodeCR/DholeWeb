<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Globe2, RefreshCcw, Plus, Pencil } from 'lucide-vue-next'
import { DhBadge, DhButton, DhInput } from '@/shared/components/atoms'
import DhCard from '@/shared/components/molecules/DhCard.vue'
import DhPagination from '@/shared/components/molecules/DhPagination.vue'
import { DhDataTable, DhTabs, type DhTableColumn, type DhTabItem } from '@/shared/components/molecules'
import { DhPageHeader, DhModal } from '@/shared/components/organisms'
import { useAuthStore } from '@/core/stores/authStore'
import { fetchClient } from '@/core/api/fetchConfig'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'

const { locale } = useI18n()
const es = computed(() => locale.value.startsWith('es'))
const tr = (spanish: string, english: string) => es.value ? spanish : english
type Page<T> = { items: T[]; total: number; page: number; pageSize: number }
type Row = { id: string; provider: string; product: string; authMethod?: string; enabled?: boolean; createdAt?: string; receivedAt?: string; status?: string; attempts?: number }
type Status = { ingressEnabled: boolean; version: string }
const root = '/api/integrations/webhooks'
const auth = useAuthStore()
const canRead = computed(() => auth.hasScope('integrations.webhooks.read'))
const canManage = computed(() => canRead.value && auth.hasScope('integrations.webhooks.manage'))
const modalOpen = ref(false)
const editing = ref<string | null>(null)
const provider = ref('')
const product = ref('')
const saving = ref(false)
const saveError = ref(false)
const validSlug = (value: string) => /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/.test(value)
const canSave = computed(() => canManage.value && validSlug(provider.value) && validSlug(product.value))
function openDraft(row?: Row) {
  if (!canManage.value || (row && (row.enabled || row.authMethod !== 'oauth2'))) return
  editing.value = row?.id ?? null
  provider.value = row?.provider ?? ''
  product.value = row?.product ?? ''
  saveError.value = false
  modalOpen.value = true
}
function closeDraft() { if (!saving.value) modalOpen.value = false }
async function saveDraft() {
  if (!canSave.value || saving.value) return
  saving.value = true
  saveError.value = false
  try {
    const endpoint = root + '/subscriptions' + (editing.value ? '/' + encodeURIComponent(editing.value) : '')
    const body = { provider: provider.value, product: product.value, authMethod: 'oauth2' }
    if (editing.value) await fetchClient<Row>(endpoint, { method: 'PUT', body })
    else await fetchClient<Row>(endpoint, { method: 'POST', body })
    modalOpen.value = false
    if (page.value !== 1) page.value = 1
    else await load()
  } catch { saveError.value = true }
  finally { saving.value = false }
}
const panel = ref('subscriptions')
const status = ref<Status | null>(null)
const rows = ref<Row[]>([])
const page = ref(1)
const size = ref(25)
const total = ref(0)
const loading = ref(false)
const error = ref(false)
const checkedAt = ref<Date | null>(null)
let sequence = 0
let disposed = false
let timer: number | undefined
const tabs = computed<DhTabItem[]>(() => [
  { key: 'subscriptions', label: tr('Suscripciones', 'Subscriptions') },
  { key: 'receipts', label: tr('Historial de eventos', 'Event history') },
])
const columns = computed<DhTableColumn<Row>[]>(() => [
  { key: 'provider', label: tr('Naviera / proveedor', 'Carrier / provider') },
  { key: 'product', label: tr('Producto / evento', 'Product / event') },
  ...(panel.value === 'subscriptions'
    ? [{ key: 'authMethod', label: tr('Autenticación', 'Authentication') }, { key: 'enabled', label: tr('Estado', 'Status') }, { key: 'createdAt', label: tr('Creación', 'Created') }, ...(canManage.value ? [{ key: 'actions', label: tr('Acciones', 'Actions') }] : [])]
    : [{ key: 'id', label: tr('ID de recepción', 'Receipt ID') }, { key: 'status', label: tr('Procesamiento', 'Processing') }, { key: 'attempts', label: tr('Intentos', 'Attempts') }, { key: 'receivedAt', label: tr('Recepción', 'Received') }]),
])
const states = computed<Record<string, string>>(() => ({
  pending: tr('Pendiente', 'Pending'), published: tr('Publicado en Redis', 'Published to Redis'),
  failed: tr('Fallido', 'Failed'), missing: tr('Sin registro Outbox', 'No Outbox record'),
}))
function date(value?: string) {
  return value ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value)) : '—'
}
async function load(background = false) {
  if (disposed || !canRead.value || (background && (loading.value || document.hidden))) return
  const id = ++sequence
  loading.value = true
  try {
    const [nextStatus, result] = await Promise.all([
      fetchClient<Status>(root + '/status', { method: 'GET' }),
      fetchClient<Page<Row>>(root + '/' + panel.value + '?page=' + page.value + '&pageSize=' + size.value, { method: 'GET' }),
    ])
    if (disposed || !canRead.value || id !== sequence) return
    status.value = nextStatus
    rows.value = result.items
    total.value = result.total
    checkedAt.value = new Date()
    error.value = false
  } catch {
    if (disposed || id !== sequence) return
    error.value = true
    status.value = null
    rows.value = []
    total.value = 0
  } finally {
    if (!disposed && id === sequence) loading.value = false
  }
}
function changePanel(value: string) {
  if (panel.value === value) return
  panel.value = value; page.value = 1; rows.value = []; total.value = 0
}
function changeSize(value: number) { size.value = value; page.value = 1 }
watch([panel, page, size], () => { void load() })
watch(canRead, (allowed) => {
  if (allowed) { void load(); return }
  sequence++
  loading.value = false
  status.value = null
  rows.value = []
  total.value = 0
  checkedAt.value = null
  error.value = false
  modalOpen.value = false
})
useRealtimeListRefresh({ prefixes: [root], refresh: () => load(true) })
function onVisibility() { if (!document.hidden) void load(true) }
onMounted(() => {
  void load()
  // REST reconciliation for the read-only console while the carrier stream
  // is not publicly enabled; no full page reload and no hidden-tab requests.
  timer = window.setInterval(() => { void load(true) }, 30000)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onVisibility)
})
onBeforeUnmount(() => {
  disposed = true; sequence++
  if (timer !== undefined) window.clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('online', onVisibility)
})
</script>

<template>
  <section class="space-y-6">
    <DhPageHeader title="Webhooks" :subtitle="tr('Integraciones centralizadas de navieras y proveedores externos.', 'Centralized carrier and external provider integrations.')" :icon="Globe2">
      <template #actions>
        <DhButton v-if="canManage && panel === 'subscriptions'" :icon="Plus" :label="tr('Nueva suscripción', 'New subscription')" @click="openDraft()" />
        <DhButton v-if="canRead" :icon="RefreshCcw" :label="tr('Refrescar', 'Refresh')" variant="secondary" :loading="loading" @click="load()" />
      </template>
    </DhPageHeader>
    <DhCard v-if="!canRead" :title="tr('Acceso a Webhooks', 'Webhooks access')">
      <p role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('Webhooks está disponible en APIs. Tu usuario aún no tiene permiso para consultar las suscripciones. Solicita el scope integrations.webhooks.read en Seguridad; para crear o editar borradores también necesitas integrations.webhooks.manage.', 'Webhooks is available in APIs. Your user does not yet have permission to inspect subscriptions. Request integrations.webhooks.read in Security; creating or editing drafts also requires integrations.webhooks.manage.') }}</p>
    </DhCard>
    <DhCard v-if="canRead" :title="tr('Recepción de webhooks', 'Webhook ingress')" :subtitle="tr('Estado real de DholeIntegrationsService.', 'Live DholeIntegrationsService status.')">
      <div class="flex flex-wrap items-center gap-3">
        <DhBadge :label="status === null ? tr('Sin verificar', 'Unverified') : status.ingressEnabled ? tr('Habilitada', 'Enabled') : tr('Deshabilitada', 'Disabled')" :variant="status?.ingressEnabled ? 'success' : 'neutral'" />
        <span v-if="status" class="text-sm text-[var(--dh-text-muted)]">v{{ status.version }}</span>
        <span v-if="checkedAt && !error" class="text-xs text-[var(--dh-text-muted)]">{{ date(checkedAt.toISOString()) }}</span>
      </div>
      <p v-if="status && !status.ingressEnabled" class="mt-3 text-sm text-[var(--dh-text-muted)]">{{ tr('La recepción pública está deshabilitada. Puedes consultar las suscripciones y el procesamiento registrados.', 'Public ingress is disabled. You can inspect recorded subscriptions and processing.') }}</p>
    </DhCard>
    <DhCard v-if="canRead" :title="tr('Integraciones', 'Integrations')">
      <div class="space-y-4">
        <DhTabs :model-value="panel" :items="tabs" aria-label="Webhooks" @update:model-value="changePanel" />
        <p v-if="error" role="alert" class="text-sm font-semibold text-[var(--dh-text)]">{{ tr('No se pudo consultar Integrations. Verifica tu permiso o vuelve a intentar.', 'Could not load Integrations. Check your permission or retry.') }}</p>
        <DhDataTable :columns="columns" :rows="rows" :loading="loading && !rows.length" :empty-text="error ? tr('Información no disponible', 'Information unavailable') : tr('No hay registros', 'No records')">
          <template #cell-actions="{ row }"><DhButton v-if="canManage && !row.enabled && row.authMethod === 'oauth2'" :icon="Pencil" :label="tr('Editar', 'Edit')" size="sm" variant="secondary" @click="openDraft(row)" /></template>
          <template #cell-enabled="{ row }"><DhBadge :label="row.enabled ? tr('Habilitada', 'Enabled') : tr('Deshabilitada', 'Disabled')" :variant="row.enabled ? 'success' : 'neutral'" /></template>
          <template #cell-status="{ row }"><DhBadge :label="states[row.status ?? ''] ?? '—'" :variant="row.status === 'published' ? 'success' : row.status === 'failed' ? 'danger' : 'neutral'" /></template>
          <template #cell-createdAt="{ row }">{{ date(row.createdAt) }}</template>
          <template #cell-receivedAt="{ row }">{{ date(row.receivedAt) }}</template>
        </DhDataTable>
        <DhPagination :page="page" :page-size="size" :total="total" @update:page="page = $event" @update:page-size="changeSize" />
      </div>
    </DhCard>
    <DhModal :open="modalOpen && canManage" :title="editing ? tr('Editar suscripción', 'Edit subscription') : tr('Nueva suscripción', 'New subscription')" @close="closeDraft">
      <div class="space-y-4">
        <DhInput v-model="provider" :label="tr('Naviera / proveedor', 'Carrier / provider')" placeholder="maersk" :disabled="saving" />
        <DhInput v-model="product" :label="tr('Producto / evento', 'Product / event')" placeholder="booking-status" :disabled="saving" />
        <DhInput model-value="OAuth 2.0" :label="tr('Autenticación', 'Authentication')" disabled />
        <p class="text-sm text-[var(--dh-text-muted)]">{{ tr('Usa letras minúsculas, números y guiones. La suscripción se guardará deshabilitada; no se emitirán credenciales.', 'Use lowercase letters, numbers and hyphens. The subscription is saved disabled; no credentials will be issued.') }}</p>
        <p v-if="saveError" role="alert" class="text-sm font-semibold text-[var(--dh-text)]">{{ tr('No se pudo guardar. Verifica tus permisos y que la suscripción no tenga recepciones históricas.', 'Could not save. Check permissions and that the subscription has no receipt history.') }}</p>
      </div>
      <template #footer>
        <div class="flex flex-wrap justify-end gap-3">
          <DhButton variant="secondary" :label="tr('Cancelar', 'Cancel')" :disabled="saving" @click="closeDraft" />
          <DhButton :label="tr('Guardar', 'Save')" :loading="saving" :disabled="!canSave" @click="saveDraft" />
        </div>
      </template>
    </DhModal>
  </section>
</template>
