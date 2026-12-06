<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Globe2, RefreshCcw } from 'lucide-vue-next'
import { DhBadge, DhButton } from '@/shared/components/atoms'
import DhCard from '@/shared/components/molecules/DhCard.vue'
import DhPagination from '@/shared/components/molecules/DhPagination.vue'
import { DhDataTable, DhTabs, type DhTableColumn, type DhTabItem } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import { fetchClient } from '@/core/api/fetchConfig'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'

const { locale } = useI18n()
const es = computed(() => locale.value.startsWith('es'))
const tr = (spanish: string, english: string) => es.value ? spanish : english
type Page<T> = { items: T[]; total: number; page: number; pageSize: number }
type Row = { id: string; provider: string; product: string; authMethod?: string; enabled?: boolean; createdAt?: string; receivedAt?: string; status?: string; attempts?: number }
type Status = { ingressEnabled: boolean; version: string }
const root = '/api/integrations/webhooks'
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
    ? [{ key: 'authMethod', label: tr('Autenticación', 'Authentication') }, { key: 'enabled', label: tr('Estado', 'Status') }, { key: 'createdAt', label: tr('Creación', 'Created') }]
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
  if (disposed || (background && (loading.value || document.hidden))) return
  const id = ++sequence
  loading.value = true
  try {
    const [nextStatus, result] = await Promise.all([
      fetchClient<Status>(root + '/status', { method: 'GET' }),
      fetchClient<Page<Row>>(root + '/' + panel.value + '?page=' + page.value + '&pageSize=' + size.value, { method: 'GET' }),
    ])
    if (disposed || id !== sequence) return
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
        <DhButton :icon="RefreshCcw" :label="tr('Refrescar', 'Refresh')" variant="secondary" :loading="loading" @click="load()" />
      </template>
    </DhPageHeader>
    <DhCard :title="tr('Recepción de webhooks', 'Webhook ingress')" :subtitle="tr('Estado real de DholeIntegrationsService.', 'Live DholeIntegrationsService status.')">
      <div class="flex flex-wrap items-center gap-3">
        <DhBadge :label="status === null ? tr('Sin verificar', 'Unverified') : status.ingressEnabled ? tr('Habilitada', 'Enabled') : tr('Deshabilitada', 'Disabled')" :variant="status?.ingressEnabled ? 'success' : 'neutral'" />
        <span v-if="status" class="text-sm text-[var(--dh-text-muted)]">v{{ status.version }}</span>
        <span v-if="checkedAt && !error" class="text-xs text-[var(--dh-text-muted)]">{{ date(checkedAt.toISOString()) }}</span>
      </div>
      <p v-if="status && !status.ingressEnabled" class="mt-3 text-sm text-[var(--dh-text-muted)]">{{ tr('La recepción pública está deshabilitada. Puedes consultar las suscripciones y el procesamiento registrados.', 'Public ingress is disabled. You can inspect recorded subscriptions and processing.') }}</p>
    </DhCard>
    <DhCard :title="tr('Integraciones', 'Integrations')">
      <div class="space-y-4">
        <DhTabs :model-value="panel" :items="tabs" aria-label="Webhooks" @update:model-value="changePanel" />
        <p v-if="error" role="alert" class="text-sm font-semibold text-[var(--dh-text)]">{{ tr('No se pudo consultar Integrations. Verifica tu permiso o vuelve a intentar.', 'Could not load Integrations. Check your permission or retry.') }}</p>
        <DhDataTable :columns="columns" :rows="rows" :loading="loading && !rows.length" :empty-text="error ? tr('Información no disponible', 'Information unavailable') : tr('No hay registros', 'No records')">
          <template #cell-enabled="{ row }"><DhBadge :label="row.enabled ? tr('Habilitada', 'Enabled') : tr('Deshabilitada', 'Disabled')" :variant="row.enabled ? 'success' : 'neutral'" /></template>
          <template #cell-status="{ row }"><DhBadge :label="states[row.status ?? ''] ?? '—'" :variant="row.status === 'published' ? 'success' : row.status === 'failed' ? 'danger' : 'neutral'" /></template>
          <template #cell-createdAt="{ row }">{{ date(row.createdAt) }}</template>
          <template #cell-receivedAt="{ row }">{{ date(row.receivedAt) }}</template>
        </DhDataTable>
        <DhPagination :page="page" :page-size="size" :total="total" @update:page="page = $event" @update:page-size="changeSize" />
      </div>
    </DhCard>
  </section>
</template>
