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
type CarrierStatus = { configured: boolean; enabled: boolean; keyReady: boolean; credentialsUsable: boolean; revision: number; updatedAt?: string; environment: string; commercialScheduleContract: string | null; maxCallsPerHour: number | null; maxCallsPerSecond: number | null; supportsProbe: boolean; provider: string; credentialKind: string }
type CarrierProbe = { connected: boolean; routeCount: number; checkedAt: string }
const activeCarrier = ref('hapag-lloyd')
const customCarrier = ref('')
const carrierRoot = computed(() => root + '/carriers/' + encodeURIComponent(activeCarrier.value))
const carrierName = computed(() => activeCarrier.value === 'hapag-lloyd' ? 'Hapag-Lloyd' : activeCarrier.value === 'maersk' ? 'Maersk' : activeCarrier.value)
const carrierTabs = computed<DhTabItem[]>(() => [
  { key: 'hapag-lloyd', label: 'Hapag-Lloyd' },
  { key: 'maersk', label: 'Maersk' },
  ...(activeCarrier.value !== 'hapag-lloyd' && activeCarrier.value !== 'maersk' ? [{ key: activeCarrier.value, label: activeCarrier.value }] : []),
])
const validCarrierSlug = (value: string) => /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/.test(value)
function selectCarrier(value: string) {
  if (!validCarrierSlug(value) || value === activeCarrier.value || credentialSaving.value || carrierBusy.value || disposed) return
  closeCredentials()
  carrierSequence++; probeSequence++; credentialSequence++
  carrier.value = null; probe.value = null; probeError.value = false
  carrierError.value = false; receipt.value = ''; delivery.value = ''
  activeCarrier.value = value
  void loadCarrier()
}
const carrier = ref<CarrierStatus | null>(null)
const carrierLoading = ref(false)
const carrierBusy = ref(false)
const carrierError = ref(false)
const probeError = ref(false)
const probe = ref<CarrierProbe | null>(null)
const credentialsOpen = ref(false)
const credentialId = ref('')
const credentialSecret = ref('')
const credentialCustomerCodes = ref('')
const customerCodes = computed(() => credentialCustomerCodes.value.split(',').map(x => x.trim()).filter(Boolean))
const customerCodesValid = computed(() => customerCodes.value.length <= 50 && customerCodes.value.every(x => /^[A-Za-z0-9_-]{1,64}$/.test(x)) && new Set(customerCodes.value).size === customerCodes.value.length)
const credentialRevision = ref(0)
const credentialSaving = ref(false)
const credentialError = ref(false)
let credentialSequence = 0
const canSaveCredentials = computed(() => canManage.value && carrier.value?.keyReady === true &&
  credentialId.value.trim().length > 0 && credentialId.value.length <= 512 &&
  credentialSecret.value.trim().length > 0 && credentialSecret.value.length <= 2048 && customerCodesValid.value)
function clearCredentials() { credentialId.value = ''; credentialSecret.value = ''; credentialCustomerCodes.value = '' }
function openCredentials() {
  if (!canManage.value || !carrier.value?.keyReady) return
  clearCredentials(); credentialRevision.value = carrier.value.revision
  credentialError.value = false; credentialsOpen.value = true
}
function closeCredentials() {
  if (credentialSaving.value) return
  clearCredentials(); credentialError.value = false; credentialsOpen.value = false
}
async function saveCredentials() {
  if (!canSaveCredentials.value || credentialSaving.value || disposed) return
  const id = ++credentialSequence
  credentialSaving.value = true; credentialError.value = false
  const body = { clientId: credentialId.value, clientSecret: credentialSecret.value, expectedRevision: credentialRevision.value, customerCodes: customerCodes.value }
  clearCredentials()
  try {
    await fetchClient<{ configured: boolean; revision: number }>(carrierRoot.value + '/credentials', { method: 'PUT', body })
    if (!disposed && canManage.value && id === credentialSequence) {
      credentialsOpen.value = false; probe.value = null; await loadCarrier()
    }
  } catch {
    if (!disposed && canManage.value && id === credentialSequence) { credentialError.value = true; await loadCarrier() }
  } finally { if (id === credentialSequence) credentialSaving.value = false }
}
const receipt = ref('')
const delivery = ref('')
let carrierSequence = 0
let probeSequence = 0
const locode = /^[A-Z]{2}[A-Z2-9]{3}$/
const canProbe = computed(() => canManage.value && carrier.value?.configured === true && carrier.value?.enabled === true && carrier.value?.supportsProbe === true
  && locode.test(receipt.value.trim().toUpperCase()) && locode.test(delivery.value.trim().toUpperCase()))
async function loadCarrier() {
  if (disposed || !canRead.value) return
  const id = ++carrierSequence
  carrierLoading.value = true
  carrierError.value = false
  try {
    const next = await fetchClient<CarrierStatus>(carrierRoot.value + '/status', { method: 'GET' })
    if (!disposed && canRead.value && id === carrierSequence) carrier.value = next
  } catch {
    if (!disposed && canRead.value && id === carrierSequence) {
      carrier.value = null; carrierError.value = true
    }
  } finally { if (id === carrierSequence) carrierLoading.value = false }
}
async function testCarrier() {
  if (!canProbe.value || carrierBusy.value || disposed) return
  const id = ++probeSequence
  carrierBusy.value = true; probeError.value = false; probe.value = null
  try {
    const next = await fetchClient<CarrierProbe>(carrierRoot.value + '/test', { method: 'POST',
      body: { receipt: receipt.value.trim().toUpperCase(), delivery: delivery.value.trim().toUpperCase() } })
    if (!disposed && canManage.value && id === probeSequence) probe.value = next
  } catch {
    if (!disposed && canManage.value && id === probeSequence) probeError.value = true
  } finally { if (id === probeSequence) carrierBusy.value = false }
}
watch(canManage, allowed => {
  if (!allowed) { probeSequence++; probe.value = null; probeError.value = false; carrierBusy.value = false; credentialSequence++; clearCredentials(); credentialsOpen.value = false; credentialSaving.value = false; credentialError.value = false }
})
function refreshConsole() { void load(); void loadCarrier() }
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
  if (allowed) { refreshConsole(); return }
  carrierSequence++; carrier.value = null; carrierLoading.value = false; carrierError.value = false
  probeSequence++; probe.value = null; probeError.value = false; carrierBusy.value = false
  sequence++
  loading.value = false
  status.value = null
  rows.value = []
  total.value = 0
  checkedAt.value = null
  error.value = false
  modalOpen.value = false
})
useRealtimeListRefresh({ prefixes: [root], refresh: async () => { await Promise.all([load(true), loadCarrier()]) } })
function onVisibility() { if (!document.hidden) { void load(true); void loadCarrier() } }
onMounted(() => {
  refreshConsole()
  // REST reconciliation for the read-only console while the carrier stream
  // is not publicly enabled; no full page reload and no hidden-tab requests.
  timer = window.setInterval(() => { void load(true) }, 30000)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onVisibility)
})
onBeforeUnmount(() => {
  disposed = true; sequence++; carrierSequence++; probeSequence++; credentialSequence++; clearCredentials()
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
        <DhButton v-if="canRead" :icon="RefreshCcw" :label="tr('Refrescar', 'Refresh')" variant="secondary" :loading="loading" @click="refreshConsole()" />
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
    <DhCard v-if="canRead" :title="tr('Credenciales de navieras', 'Carrier credentials')" :subtitle="tr('Administración centralizada de API Keys y secretos', 'Centralized API key and secret management')">
      <div class="space-y-4">
        <DhTabs :model-value="activeCarrier" :items="carrierTabs" aria-label="Navieras" @update:model-value="selectCarrier" />
        <div v-if="canManage" class="flex flex-wrap items-end gap-3">
          <div class="min-w-0 flex-1"><DhInput v-model="customCarrier" :label="tr('Otra naviera / identificador', 'Other carrier / identifier')" placeholder="msc" :disabled="credentialSaving || carrierBusy" /></div>
          <DhButton :label="tr('Seleccionar naviera', 'Select carrier')" variant="secondary" :disabled="!validCarrierSlug(customCarrier) || credentialSaving || carrierBusy" @click="selectCarrier(customCarrier)" />
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <DhBadge :label="carrierLoading ? tr('Consultando', 'Loading') : !carrier ? tr('Sin verificar', 'Unverified') : !carrier.configured ? tr('Sin credenciales', 'Credentials missing') : !carrier.credentialsUsable ? tr('No utilizable', 'Unavailable') : !carrier.supportsProbe ? tr('Credenciales guardadas · adaptador pendiente', 'Credentials saved · adapter pending') : !carrier.enabled ? tr('Prueba deshabilitada', 'Probe disabled') : tr('Prueba habilitada', 'Probe enabled')" :variant="carrier?.credentialsUsable && carrier.configured ? 'success' : 'neutral'" />
          <DhButton :icon="RefreshCcw" :label="tr('Consultar estado', 'Check status')" variant="secondary" :loading="carrierLoading" @click="loadCarrier" />
        </div>
        <p class="text-sm text-[var(--dh-text-muted)]">{{ tr('Credenciales cifradas en la base de datos del ambiente actual. La prueba solo se permite en staging.', 'Credentials encrypted in the current environment database. The probe is staging-only.') }}</p>
        <p v-if="carrier?.supportsProbe" class="text-sm text-[var(--dh-text-muted)]">{{ tr('Contrato', 'Contract') }} {{ carrier.commercialScheduleContract }} · {{ carrier.maxCallsPerHour }}/h · {{ carrier.maxCallsPerSecond }}/s</p>
        <p v-if="carrier" class="text-sm text-[var(--dh-text-muted)]">{{ carrier.environment }} · {{ tr('Última modificación', 'Last updated') }}: {{ date(carrier.updatedAt) }}</p>
        <p v-if="carrier && !carrier.keyReady" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('La clave de cifrado del servicio no está provisionada. No se pueden guardar credenciales.', 'The service encryption key is not provisioned. Credentials cannot be saved.') }}</p>
        <p v-else-if="carrier?.configured && !carrier.credentialsUsable" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('Credenciales no utilizables. Revisa la clave de cifrado.', 'Credentials unavailable. Check the encryption key.') }}</p>
        <DhButton v-if="canManage" :icon="Pencil" :label="carrier?.configured ? tr('Reemplazar credenciales', 'Replace credentials') : tr('Configurar credenciales', 'Configure credentials')" variant="secondary" :disabled="!carrier?.keyReady || carrierBusy" @click="openCredentials" />
        <p v-if="carrierError" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('No se pudo consultar la configuración.', 'Could not load configuration.') }}</p>
        <p v-if="carrier && !carrier.supportsProbe" class="text-sm text-[var(--dh-text-muted)]">{{ tr('Puedes guardar las credenciales. Las llamadas reales requieren el adaptador específico de esta naviera.', 'Credentials can be saved. Live calls require this carrier’s adapter.') }}</p>
        <div v-if="canManage && carrier?.supportsProbe" class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <DhInput v-model="receipt" :label="tr('Origen UN/LOCODE', 'Origin UN/LOCODE')" placeholder="DEHAM" :disabled="carrierBusy" />
          <DhInput v-model="delivery" :label="tr('Destino UN/LOCODE', 'Destination UN/LOCODE')" placeholder="CRLIO" :disabled="carrierBusy" />
        </div>
        <DhButton v-if="canManage && carrier?.supportsProbe" :label="tr('Probar conexión', 'Test connection')" :loading="carrierBusy" :disabled="!canProbe || carrierBusy" @click="testCarrier" />
        <p v-if="canManage && probe?.connected" role="status" class="text-sm text-[var(--dh-text)]">{{ tr('Conexión exitosa. Rutas devueltas:', 'Connection successful. Returned routes:') }} {{ probe.routeCount }} · {{ date(probe.checkedAt) }}</p>
        <p v-if="canManage && probeError" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('La prueba falló. Revisa credenciales, permisos y cuota.', 'Probe failed. Check credentials, access and quota.') }}</p>
      </div>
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
    <DhModal :open="credentialsOpen && canManage" :title="tr('Credenciales de', 'Credentials for') + ' ' + carrierName" @close="closeCredentials">
      <div class="space-y-4">
        <p class="text-sm text-[var(--dh-text-muted)]">{{ carrier?.environment }} · {{ tr('Ambos valores se almacenan cifrados. No se mostrarán nuevamente. Guardar reemplaza el par anterior.', 'Both values are encrypted. They will not be displayed again. Saving replaces the previous pair.') }}</p>
        <DhInput v-model="credentialId" :label="activeCarrier === 'hapag-lloyd' ? 'Client ID' : 'API Key / Consumer Key'" type="password" autocomplete="new-password" :disabled="credentialSaving" />
        <DhInput v-model="credentialSecret" :label="activeCarrier === 'hapag-lloyd' ? 'Client Secret' : 'Secret'" type="password" autocomplete="new-password" :disabled="credentialSaving" />
        <DhInput v-model="credentialCustomerCodes" :label="tr('Customer Codes (opcional, separados por coma)', 'Customer Codes (optional, comma-separated)')" type="password" autocomplete="new-password" :disabled="credentialSaving" />
        <p v-if="!customerCodesValid" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('Códigos inválidos o repetidos.', 'Invalid or duplicate customer codes.') }}</p>
        <p class="text-sm text-[var(--dh-text-muted)]">{{ tr('Al reemplazar el par, vuelve a ingresar todos los códigos asociados. No se leen desde la base de datos.', 'When replacing the pair, re-enter every associated code. They are not read back from the database.') }}</p>
        <p v-if="credentialError" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('No se pudo guardar. Cierra y abre el formulario para consultar la revisión actual; vuelve a ingresar ambos valores.', 'Could not save. Reopen the form for the current revision and re-enter both values.') }}</p>
      </div>
      <template #footer>
        <div class="flex flex-wrap justify-end gap-3">
          <DhButton variant="secondary" :label="tr('Cancelar', 'Cancel')" :disabled="credentialSaving" @click="closeCredentials" />
          <DhButton :label="tr('Guardar credenciales', 'Save credentials')" :loading="credentialSaving" :disabled="!canSaveCredentials || credentialSaving" @click="saveCredentials" />
        </div>
      </template>
    </DhModal>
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
