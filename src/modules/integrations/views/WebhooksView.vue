<script setup lang="ts">
import { useToastStore, toastText } from '@/core/stores/toastStore'
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Globe2, RefreshCcw, Plus, Pencil } from 'lucide-vue-next'
import { DhBadge, DhButton, DhInput, DhSelect } from '@/shared/components/atoms'
import DhCard from '@/shared/components/molecules/DhCard.vue'
import DhPagination from '@/shared/components/molecules/DhPagination.vue'
import { DhDataTable, DhTabs, type DhTableColumn, type DhTabItem } from '@/shared/components/molecules'
import { DhPageHeader, DhModal } from '@/shared/components/organisms'
import { useAuthStore } from '@/core/stores/authStore'
import { fetchClient } from '@/core/api/fetchConfig'
import { ApiError } from '@/core/api/apiErrorHandler'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'

const toast = useToastStore()

const { locale } = useI18n()
const es = computed(() => locale.value.startsWith('es'))
const tr = (spanish: string, english: string) => es.value ? spanish : english
type Page<T> = { items: T[]; total: number; page: number; pageSize: number }
type Row = { id: string; provider: string; product: string; authMethod?: string; enabled?: boolean; credentialsConfigured?: boolean; createdAt?: string; receivedAt?: string; status?: string; attempts?: number }
type Status = { ingressEnabled: boolean; version: string }
const root = '/api/integrations/webhooks'
const auth = useAuthStore()
const canReadStatus = computed(() => auth.hasScope('dhole.integrations.webhooks.status.view'))
const canReadSubscriptions = computed(() => auth.hasScope('dhole.integrations.webhooks.subscriptions.view'))
const canReadReceipts = computed(() => auth.hasScope('dhole.integrations.webhooks.receipts.view'))
const canReadCarrier = computed(() => auth.hasScope('dhole.integrations.carriers.status.view'))
const canRead = computed(() => canReadStatus.value || canReadSubscriptions.value || canReadReceipts.value || canReadCarrier.value)
const canCreateDraft = computed(() => canReadSubscriptions.value && auth.hasScope('dhole.integrations.webhooks.subscriptions.create'))
const canEditDraft = computed(() => canReadSubscriptions.value && auth.hasScope('dhole.integrations.webhooks.subscriptions.edit'))
const canIssueCredentials = computed(() => canReadSubscriptions.value && auth.hasScope('dhole.integrations.webhooks.oauth.credentials.issue'))
const canSetEnabled = computed(() => canReadSubscriptions.value && auth.hasScope('dhole.integrations.webhooks.subscriptions.set-enabled'))
const canEditCarrierCredentials = computed(() => canReadCarrier.value && auth.hasScope('dhole.integrations.carriers.credentials.edit'))
const canTestCarrier = computed(() => canReadCarrier.value && auth.hasScope('dhole.integrations.carriers.endpoints.test'))
const canConfigureWebhook = computed(() => canIssueCredentials.value || canSetEnabled.value)
const canDraft = computed(() => canCreateDraft.value || canEditDraft.value)
type CarrierStatus = { configured: boolean; enabled: boolean; keyReady: boolean; credentialsUsable: boolean; revision: number; updatedAt?: string; environment: string; commercialScheduleContract: string | null; maxCallsPerHour: number | null; maxCallsPerSecond: number | null; supportsProbe: boolean; provider: string; credentialKind: string }
type CarrierProbe = { connected: boolean; routeCount: number; checkedAt: string; operation?: string; carrierStatus?: number; elapsedMs?: number; responseFields?: string[] }
type CarrierOperation = 'point-to-point-routes' | 'vessel-schedules'
type EndpointRow = { id: string; product: string; method: string; path: string; available: boolean; note: string }
const activeCarrier = ref('hapag-lloyd')
const customCarrier = ref('')
const customCarrierOpen = ref(false)
const carrierCatalog = ref<CatalogItemSelectDto[]>([])
const catalogError = ref(false)
let catalogSequence = 0
const sectionTab = ref('credentials')
const sectionTabs = computed<DhTabItem[]>(() => [
  ...(canReadCarrier.value ? [{ key: 'credentials', label: tr('Credenciales', 'Credentials') }, { key: 'endpoints', label: tr('Endpoints API', 'API endpoints') }] : []),
  ...(canReadSubscriptions.value ? [{ key: 'subscriptions', label: tr('Webhooks', 'Webhooks') }] : []),
  ...(canReadReceipts.value ? [{ key: 'receipts', label: tr('Historial de eventos', 'Event history') }] : []),
])
const carrierRoot = computed(() => root + '/carriers/' + encodeURIComponent(activeCarrier.value))
const validCarrierSlug = (value: string) => /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/.test(value)
const carrierOptions = computed(() => {
  const options = new Map<string, string>([['hapag-lloyd', 'Hapag-Lloyd'], ['maersk', 'Maersk']])
  for (const item of carrierCatalog.value) {
    if (item.isActive === false) continue
    const label = item.label.trim()
    const slug = item.slug?.trim().toLowerCase() ?? ''
    const normalized = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const key = /hapag[ -]?lloyd/.test(normalized) ? 'hapag-lloyd' : /\bmaersk\b/.test(normalized) ? 'maersk' : slug
    if (label && validCarrierSlug(key) && !options.has(key)) options.set(key, label)
  }
  if (!options.has(activeCarrier.value)) options.set(activeCarrier.value, activeCarrier.value)
  return [...options].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, locale.value))
})
const carrierName = computed(() => carrierOptions.value.find(item => item.value === activeCarrier.value)?.label ?? activeCarrier.value)
async function loadCatalog() {
  if (disposed || (!canReadCarrier.value && !canReadSubscriptions.value)) return
  const id = ++catalogSequence
  catalogError.value = false
  try {
    const rows = await CatalogItemsService.select({ catalogGroupSlug: 'carriers' })
    if (!disposed && (canReadCarrier.value || canReadSubscriptions.value) && id === catalogSequence) carrierCatalog.value = rows
  } catch {
    if (!disposed && (canReadCarrier.value || canReadSubscriptions.value) && id === catalogSequence) catalogError.value = true
  }
}
function chooseCarrier(value: string | number) { selectCarrier(String(value)) }
function chooseSection(value: string) {
  if (!sectionTabs.value.some(tab => tab.key === value)) return
  sectionTab.value = value
  if (value === 'subscriptions' || value === 'receipts') changePanel(value)
}
function selectCarrier(value: string) {
  if (!validCarrierSlug(value) || value === activeCarrier.value || credentialSaving.value || carrierBusy.value || disposed) return
  closeCredentials()
  carrierSequence++; probeSequence++; credentialSequence++
  carrier.value = null; probe.value = null; probeError.value = false
  carrierError.value = false; receipt.value = ''; delivery.value = ''; port.value = ''; selectedOperation.value = null; endpointPage.value = 1; probeDiagnostic.value = ''
  activeCarrier.value = value
  customCarrierOpen.value = false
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
const canSaveCredentials = computed(() => canEditCarrierCredentials.value && carrier.value?.keyReady === true &&
  credentialId.value.trim().length > 0 && credentialId.value.length <= 512 &&
  credentialSecret.value.trim().length > 0 && credentialSecret.value.length <= 2048 && customerCodesValid.value)
function clearCredentials() { credentialId.value = ''; credentialSecret.value = ''; credentialCustomerCodes.value = '' }
function openCredentials() {
  if (!canEditCarrierCredentials.value || !carrier.value?.keyReady) return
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
    if (!disposed && canEditCarrierCredentials.value && id === credentialSequence) {
      toast.success(tr('Credenciales de la naviera guardadas', 'Carrier credentials saved'))
      credentialsOpen.value = false; probe.value = null; await loadCarrier()
    }
  } catch (cause) {
    if (!disposed && canEditCarrierCredentials.value && id === credentialSequence) { toast.backendError(cause, undefined, tr('No se pudieron guardar las credenciales de la naviera', 'Could not save carrier credentials')); credentialError.value = true; await loadCarrier() }
  } finally { if (id === credentialSequence) credentialSaving.value = false }
}
const receipt = ref('')
const delivery = ref('')
const port = ref('')
const selectedOperation = ref<CarrierOperation | null>(null)
const probeDiagnostic = ref('')
const endpointPage = ref(1)
const endpointSize = ref(10)
const endpointColumns = computed<DhTableColumn<EndpointRow>[]>(() => [
  { key: 'product', label: tr('Producto', 'Product') },
  { key: 'method', label: tr('Método', 'Method') },
  { key: 'path', label: 'Endpoint' },
  { key: 'available', label: tr('Disponibilidad', 'Availability') },
  { key: 'actions', label: tr('Acciones', 'Actions') },
])
const endpointRows = computed<EndpointRow[]>(() => activeCarrier.value === 'hapag-lloyd' ? [
  { id: 'point-to-point-routes', product: 'Commercial Schedules 1.0.2', method: 'GET', path: '/hlag/external/v1/point-to-point-routes', available: carrier.value?.supportsProbe === true, note: tr('Rutas entre origen y destino', 'Routes between origin and destination') },
  { id: 'vessel-schedules', product: 'Commercial Schedules 1.0.2', method: 'GET', path: '/hlag/external/v1/vessel-schedules', available: carrier.value?.supportsProbe === true, note: tr('Itinerarios de buques por puerto', 'Vessel schedules by port') },
  { id: 'tracking', product: 'Track and Trace', method: 'GET', path: tr('Contrato pendiente', 'Contract pending'), available: false, note: tr('Validar contrato oficial contratado', 'Verify subscribed official contract') },
  { id: 'ovs', product: 'Operational Vessel Schedules 3.0.7', method: 'GET', path: '/v3/service-schedules', available: false, note: tr('Servidor efectivo y acceso pendientes de verificar', 'Effective server and access pending verification') },
  { id: 'prices', product: 'Prices 2.1.4', method: 'POST', path: '/prices', available: false, note: tr('Acceso y operaciones con efectos pendientes de autorización', 'Access and mutation operations pending authorization') },
  { id: 'quotations', product: 'Prices 2.1.4', method: 'POST', path: '/quotations', available: false, note: tr('Acceso y operaciones con efectos pendientes de autorización', 'Access and mutation operations pending authorization') },
] : [])
const visibleEndpoints = computed(() => endpointRows.value.slice((endpointPage.value - 1) * endpointSize.value, endpointPage.value * endpointSize.value))
function changeEndpointSize(value: number) { endpointSize.value = value; endpointPage.value = 1 }
const selectedEndpoint = computed(() => endpointRows.value.find(row => row.id === selectedOperation.value))
function chooseEndpoint(row: EndpointRow) {
  if (!canTestCarrier.value || carrierBusy.value || !row.available || (row.id !== 'point-to-point-routes' && row.id !== 'vessel-schedules')) return
  selectedOperation.value = row.id
  probe.value = null; probeError.value = false; probeDiagnostic.value = ''
}
const probeBlockReason = computed(() => !canTestCarrier.value ? tr('Falta permiso de gestión.', 'Manage permission required.')
  : !carrier.value ? tr('Consulta el estado de la naviera.', 'Check carrier status.')
  : !carrier.value.configured ? tr('Configura las credenciales primero.', 'Configure credentials first.')
  : !carrier.value.credentialsUsable ? tr('Las credenciales no están disponibles.', 'Credentials are unavailable.')
  : !carrier.value.enabled ? tr('La ejecución real solo se permite en staging.', 'Live execution is staging-only.')
  : '')

let carrierSequence = 0
let probeSequence = 0
const locode = /^[A-Z]{2}[A-Z2-9]{3}$/
const canProbe = computed(() => canTestCarrier.value && carrier.value?.configured === true && carrier.value?.enabled === true && carrier.value?.supportsProbe === true
  && (selectedOperation.value === 'vessel-schedules' ? locode.test(port.value.trim().toUpperCase()) : selectedOperation.value === 'point-to-point-routes' && locode.test(receipt.value.trim().toUpperCase()) && locode.test(delivery.value.trim().toUpperCase())))
async function loadCarrier() {
  if (disposed || !canReadCarrier.value) return
  const id = ++carrierSequence
  carrierLoading.value = true
  carrierError.value = false
  try {
    const next = await fetchClient<CarrierStatus>(carrierRoot.value + '/status', { method: 'GET' })
    if (!disposed && canReadCarrier.value && id === carrierSequence) carrier.value = next
  } catch {
    if (!disposed && canReadCarrier.value && id === carrierSequence) {
      carrier.value = null; carrierError.value = true
    }
  } finally { if (id === carrierSequence) carrierLoading.value = false }
}
async function testCarrier() {
  if (!canProbe.value || carrierBusy.value || disposed) return
  const id = ++probeSequence
  carrierBusy.value = true; probeError.value = false; probe.value = null; probeDiagnostic.value = ''
  try {
    const next = await fetchClient<CarrierProbe>(carrierRoot.value + '/test', { method: 'POST',
      body: { operation: selectedOperation.value, receipt: receipt.value.trim().toUpperCase(), delivery: delivery.value.trim().toUpperCase(), port: port.value.trim().toUpperCase() } })
    if (!disposed && canTestCarrier.value && id === probeSequence) {
      probe.value = next
      if (next.connected) toast.success(tr('Prueba de conexión con la naviera completada', 'Carrier connection test completed'))
      else toast.warning(tr('La naviera no confirmó la conexión', 'The carrier did not confirm the connection'))
    }
  } catch (error) {
    if (!disposed && canTestCarrier.value && id === probeSequence) {
      probeError.value = true
      toast.backendError(error, undefined, tr('No se pudo probar la conexión con la naviera', 'Could not test the carrier connection'))
      if (error instanceof ApiError) {
        const code = error.code && /^(?:CARRIER_|INVALID_CARRIER_)[A-Z_]+$/.test(error.code) ? error.code : ''
        const data = error.data as { carrierStatus?: unknown } | null
        probeDiagnostic.value = [error.status ? 'HTTP ' + error.status : '', code, typeof data?.carrierStatus === 'number' ? 'Carrier HTTP ' + data.carrierStatus : ''].filter(Boolean).join(' · ')
      }
    }
  } finally { if (id === probeSequence) carrierBusy.value = false }
}
watch(canTestCarrier, allowed => {
  if (!allowed) { probeSequence++; probe.value = null; probeError.value = false; carrierBusy.value = false }
})
watch(canEditCarrierCredentials, allowed => {
  if (!allowed) { credentialSequence++; clearCredentials(); credentialsOpen.value = false; credentialSaving.value = false; credentialError.value = false }
})
function refreshConsole() { void load(); void loadCarrier(); void loadCatalog() }
const modalOpen = ref(false)
const editing = ref<string | null>(null)
const provider = ref('')
const product = ref('')
const saving = ref(false)
const saveError = ref(false)
const validSlug = (value: string) => /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/.test(value)
const canSaveDraftAction = computed(() => editing.value ? canEditDraft.value : canCreateDraft.value)
const canSave = computed(() => canSaveDraftAction.value && validSlug(provider.value) && validSlug(product.value))
watch(canSaveDraftAction, allowed => { if (!allowed) { modalOpen.value = false; saveError.value = false } })
function openDraft(row?: Row) {
  if (!(row ? canEditDraft.value : canCreateDraft.value) || (row && (row.enabled || row.credentialsConfigured || row.authMethod !== 'oauth2'))) return
  editing.value = row?.id ?? null
  provider.value = row?.provider ?? activeCarrier.value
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
    toast.success(toastText('actions.webhookSaved'))
    modalOpen.value = false
    if (page.value !== 1) page.value = 1
    else await load()
  } catch (cause) { saveError.value = true; toast.backendError(cause, undefined, toastText('actions.webhookSaveFailed')) }
  finally { saving.value = false }
}
type IssuedWebhookCredentials = { clientId: string; clientSecret: string; tokenPath: string; endpointPath: string; audience: string; sendBearerPrefix: boolean }
const webhookConfig = ref<Row | null>(null)
const issuedWebhook = ref<IssuedWebhookCredentials | null>(null)
const webhookBusy = ref(false)
const webhookError = ref('')
let webhookSequence = 0
const publicOrigin = computed(() => {
  const host = window.location.hostname
  if (host === 'dhole.customcodecr.com') return 'https://dhole-api.customcodecr.com'
  if (host === 'sistema.logisticacastrofallas.com') return 'https://api.logisticacastrofallas.com'
  return ''
})
const webhookTokenUrl = computed(() => publicOrigin.value + (issuedWebhook.value?.tokenPath ?? '/api/webhooks/oauth/token'))
const webhookEndpointUrl = computed(() => {
  const row = webhookConfig.value
  return row ? publicOrigin.value + (issuedWebhook.value?.endpointPath ?? '/api/webhooks/' + row.provider + '/' + row.product) : ''
})
function openWebhookConfig(row: Row) {
  if (!canConfigureWebhook.value || row.authMethod !== 'oauth2' || webhookBusy.value) return
  webhookSequence++; issuedWebhook.value = null; webhookError.value = ''; webhookConfig.value = { ...row }
}
function closeWebhookConfig() {
  if (webhookBusy.value) return
  webhookSequence++; issuedWebhook.value = null; webhookConfig.value = null; webhookError.value = ''
}
async function issueWebhookCredentials() {
  const row = webhookConfig.value
  if (!row || row.enabled || !canIssueCredentials.value || webhookBusy.value) return
  const seq = ++webhookSequence
  webhookBusy.value = true; webhookError.value = ''; issuedWebhook.value = null
  try {
    const result = await fetchClient<IssuedWebhookCredentials>(root + '/subscriptions/' + encodeURIComponent(row.id) + '/credentials', { method: 'POST' })
    if (disposed || !canIssueCredentials.value || seq !== webhookSequence) return
    toast.success(tr('Credenciales del webhook generadas', 'Webhook credentials issued'))
    issuedWebhook.value = result
    webhookConfig.value = { ...row, credentialsConfigured: true }
    await load()
  } catch (cause) {
    if (seq === webhookSequence && canIssueCredentials.value) toast.backendError(cause, undefined, tr('No se pudieron generar las credenciales del webhook', 'Could not issue webhook credentials'))
    if (seq === webhookSequence && canIssueCredentials.value) webhookError.value = tr('No se pudieron generar las credenciales. Consulta el estado antes de reintentar.', 'Could not issue credentials. Check status before retrying.')
  } finally { if (seq === webhookSequence) webhookBusy.value = false }
}
async function toggleWebhook() {
  const row = webhookConfig.value
  if (!row || !canSetEnabled.value || webhookBusy.value || (!row.enabled && (!row.credentialsConfigured || status.value?.ingressEnabled === false))) return
  const seq = ++webhookSequence
  webhookBusy.value = true; webhookError.value = ''
  try {
    const next = await fetchClient<{ id: string; enabled: boolean }>(root + '/subscriptions/' + encodeURIComponent(row.id) + '/enabled', { method: 'PUT', body: { enabled: !row.enabled } })
    if (disposed || !canSetEnabled.value || seq !== webhookSequence) return
    webhookConfig.value = { ...row, enabled: next.enabled }
    toast.success(next.enabled ? tr('Webhook activado', 'Webhook enabled') : tr('Webhook desactivado', 'Webhook disabled'))
    if (!next.enabled) issuedWebhook.value = null
    await load()
  } catch (cause) {
    if (seq === webhookSequence && canSetEnabled.value) toast.backendError(cause, undefined, tr('No se pudo actualizar el webhook', 'Could not update the webhook'))
    if (seq === webhookSequence && canSetEnabled.value) webhookError.value = tr('No se pudo cambiar el estado. Verifica la recepción y los permisos.', 'Could not change status. Check ingress and permissions.')
  } finally { if (seq === webhookSequence) webhookBusy.value = false }
}
async function copyWebhookValue(value: string) {
  try { await navigator.clipboard.writeText(value) }
  catch { webhookError.value = tr('No se pudo copiar al portapapeles.', 'Could not copy to clipboard.') }
}
watch([canIssueCredentials, canSetEnabled], ([issue, enable]) => {
  webhookSequence++; webhookBusy.value = false; issuedWebhook.value = null; webhookError.value = ''
  if (!issue && !enable) webhookConfig.value = null
})
const panel = ref('subscriptions')
const canReadPanel = computed(() => panel.value === 'subscriptions' ? canReadSubscriptions.value : canReadReceipts.value)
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
const draftProviderOptions = computed(() => carrierOptions.value.some(item => item.value === provider.value) || !provider.value ? carrierOptions.value : [...carrierOptions.value, { value: provider.value, label: provider.value }])
const columns = computed<DhTableColumn<Row>[]>(() => [
  { key: 'provider', label: tr('Naviera / proveedor', 'Carrier / provider') },
  { key: 'product', label: tr('Producto / evento', 'Product / event') },
  ...(panel.value === 'subscriptions'
    ? [{ key: 'authMethod', label: tr('Autenticación', 'Authentication') }, { key: 'enabled', label: tr('Estado', 'Status') }, { key: 'createdAt', label: tr('Creación', 'Created') }, ...(canEditDraft.value || canConfigureWebhook.value ? [{ key: 'actions', label: tr('Acciones', 'Actions') }] : [])]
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
    const requestedPanel = panel.value
    const [nextStatus, result] = await Promise.allSettled([
      canReadStatus.value ? fetchClient<Status>(root + '/status', { method: 'GET' }) : Promise.resolve(null),
      canReadPanel.value ? fetchClient<Page<Row>>(root + '/' + requestedPanel + '?page=' + page.value + '&pageSize=' + size.value, { method: 'GET' }) : Promise.resolve(null),
    ])
    if (disposed || !canRead.value || id !== sequence || requestedPanel !== panel.value) return
    status.value = canReadStatus.value && nextStatus.status === 'fulfilled' ? nextStatus.value : null
    const resultPage = canReadPanel.value && result.status === 'fulfilled' ? result.value : null
    rows.value = resultPage?.items ?? []
    total.value = resultPage?.total ?? 0
    checkedAt.value = new Date()
    error.value = result.status === 'rejected'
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
watch([canReadStatus, canReadSubscriptions, canReadReceipts, canReadCarrier], () => {
  sequence++; loading.value = false; rows.value = []; total.value = 0; status.value = null
  if (!canReadCarrier.value && !canReadSubscriptions.value) { catalogSequence++; carrierCatalog.value = []; catalogError.value = false }
  if (!canReadCarrier.value) { carrierSequence++; carrier.value = null; carrierLoading.value = false; carrierError.value = false }
  if (!sectionTabs.value.some(tab => tab.key === sectionTab.value)) {
    const first = sectionTabs.value[0]?.key
    if (first) chooseSection(String(first))
  }
  if (canRead.value) { refreshConsole(); return }
  catalogSequence++; carrierCatalog.value = []; catalogError.value = false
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
useRealtimeListRefresh({ prefixes: ['/api/config/catalog-items', '/api/config/catalog-groups'], refresh: loadCatalog })
function onVisibility() { if (!document.hidden) { void load(true); void loadCarrier(); void loadCatalog() } }
onMounted(() => {
  if (!sectionTabs.value.some(tab => tab.key === sectionTab.value)) {
    const first = sectionTabs.value[0]?.key
    if (first) chooseSection(String(first))
  }
  refreshConsole()
  // REST reconciliation for the read-only console while the carrier stream
  // is not publicly enabled; no full page reload and no hidden-tab requests.
  timer = window.setInterval(() => { void load(true) }, 30000)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onVisibility)
})
onBeforeUnmount(() => {
  disposed = true; webhookSequence++; issuedWebhook.value = null; webhookConfig.value = null; catalogSequence++; sequence++; carrierSequence++; probeSequence++; credentialSequence++; clearCredentials()
  if (timer !== undefined) window.clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('online', onVisibility)
})
</script>

<template>
  <section class="space-y-6">
    <DhPageHeader  :title="tr('Integraciones de navieras', 'Carrier integrations')" :subtitle="tr('Administra conexiones API, suscripciones y eventos recibidos.', 'Manage API connections, subscriptions and received events.')" :icon="Globe2">
      <template #actions>
        <DhButton v-if="canCreateDraft && sectionTab === 'subscriptions'" :icon="Plus" :label="tr('Preparar webhook', 'Prepare webhook')" @click="openDraft()" />
        <DhButton v-if="canRead" :icon="RefreshCcw" :label="tr('Refrescar', 'Refresh')" variant="secondary" :loading="loading" @click="refreshConsole()" />
      </template>
    </DhPageHeader>
    <DhCard v-if="!canRead" :title="tr('Acceso a Webhooks', 'Webhooks access')">
      <p role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('Solicita en Seguridad el permiso específico de consulta para el módulo que necesitas. Las acciones de escritura se asignan por separado.', 'Request the specific read permission for the module you need in Security. Write actions are assigned separately.') }}</p>
    </DhCard>
    <DhTabs v-if="sectionTabs.length" :model-value="sectionTab" :items="sectionTabs" aria-label="Integraciones" @update:model-value="chooseSection" />
    <DhCard v-if="canReadStatus && (!canReadCarrier || (sectionTab !== 'credentials' && sectionTab !== 'endpoints'))" :title="tr('Recepción de webhooks', 'Webhook ingress')">
      <div class="flex flex-wrap items-center gap-3">
        <DhBadge :label="status === null ? tr('Sin verificar', 'Unverified') : status.ingressEnabled ? tr('Habilitada', 'Enabled') : tr('Deshabilitada', 'Disabled')" :variant="status?.ingressEnabled ? 'success' : 'neutral'" />
        <span v-if="status" class="text-sm text-[var(--dh-text-muted)]">v{{ status.version }}</span>
        <span v-if="checkedAt && !error" class="text-xs text-[var(--dh-text-muted)]">{{ date(checkedAt.toISOString()) }}</span>
      </div>
      <p v-if="status && !status.ingressEnabled" class="mt-3 text-sm text-[var(--dh-text-muted)]">{{ tr('La recepción pública está deshabilitada. Puedes generar credenciales OAuth 2.0, pero la activación estará disponible cuando la recepción esté habilitada en este ambiente.', 'Public ingress is disabled. You can issue OAuth 2.0 credentials, but activation requires ingress to be enabled in this environment.') }}</p>
    </DhCard>
    <DhCard v-if="canReadCarrier && (sectionTab === 'credentials' || sectionTab === 'endpoints')" :title="sectionTab === 'credentials' ? tr('Credenciales de navieras', 'Carrier credentials') : tr('Seleccionar naviera', 'Select carrier')">
      <div class="space-y-4">
        <div class="grid gap-3 md:grid-cols-2">
          <DhSelect searchable :model-value="activeCarrier" :options="carrierOptions" :label="tr('Naviera', 'Carrier')" :disabled="credentialSaving || carrierBusy" @update:model-value="chooseCarrier" />
          <div class="flex flex-wrap items-end gap-2">
            <DhButton v-if="canEditCarrierCredentials || canTestCarrier" variant="secondary" :label="tr('Otro proveedor', 'Other provider')" @click="customCarrierOpen = !customCarrierOpen" />
            <DhButton variant="secondary" :icon="RefreshCcw" :label="tr('Actualizar catálogo', 'Refresh catalog')" @click="loadCatalog" />
          </div>
        </div>
        <p v-if="catalogError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ tr('No se pudo cargar el catálogo de Datos maestros. Puedes elegir una naviera conocida o introducir su identificador.', 'Could not load the master data catalog. Choose a known carrier or enter its identifier.') }}</p>
        <div v-if="(canEditCarrierCredentials || canTestCarrier) && customCarrierOpen" class="flex flex-wrap items-end gap-3">
          <div class="min-w-0 flex-1"><DhInput v-model="customCarrier" :label="tr('Otra naviera / identificador', 'Other carrier / identifier')" placeholder="msc" :disabled="credentialSaving || carrierBusy" /></div>
          <DhButton :label="tr('Seleccionar naviera', 'Select carrier')" variant="secondary" :disabled="!validCarrierSlug(customCarrier) || credentialSaving || carrierBusy" @click="selectCarrier(customCarrier)" />
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <DhBadge :label="carrierLoading ? tr('Consultando', 'Loading') : !carrier ? tr('Sin verificar', 'Unverified') : !carrier.configured ? tr('Sin credenciales', 'Credentials missing') : !carrier.credentialsUsable ? tr('No utilizable', 'Unavailable') : !carrier.supportsProbe ? tr('Credenciales guardadas · adaptador pendiente', 'Credentials saved · adapter pending') : !carrier.enabled ? tr('Prueba deshabilitada', 'Probe disabled') : tr('Prueba habilitada', 'Probe enabled')" :variant="carrier?.credentialsUsable && carrier.configured ? 'success' : 'neutral'" />
          <DhButton :icon="RefreshCcw" :label="tr('Consultar estado', 'Check status')" variant="secondary" :loading="carrierLoading" @click="loadCarrier" />
        </div>
        <p class="text-sm text-[var(--dh-text-muted)]">{{ carrierName }} · {{ activeCarrier }} · {{ tr('Credenciales cifradas en el ambiente actual. La prueba solo se permite en staging.', 'Credentials encrypted in the current environment. The probe is staging-only.') }}</p>
        <p v-if="carrier?.supportsProbe" class="text-sm text-[var(--dh-text-muted)]">{{ tr('Contrato', 'Contract') }} {{ carrier.commercialScheduleContract }} · {{ carrier.maxCallsPerHour }}/h · {{ carrier.maxCallsPerSecond }}/s</p>
        <p v-if="carrier" class="text-sm text-[var(--dh-text-muted)]">{{ carrier.environment }} · {{ tr('Última modificación', 'Last updated') }}: {{ date(carrier.updatedAt) }}</p>
        <p v-if="carrier && !carrier.keyReady" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('La clave de cifrado del servicio no está provisionada. No se pueden guardar credenciales.', 'The service encryption key is not provisioned. Credentials cannot be saved.') }}</p>
        <p v-else-if="carrier?.configured && !carrier.credentialsUsable" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('Credenciales no utilizables. Revisa la clave de cifrado.', 'Credentials unavailable. Check the encryption key.') }}</p>
        <div v-if="sectionTab === 'credentials'" class="flex flex-wrap gap-2">
        <DhButton v-if="canEditCarrierCredentials" :icon="Pencil" :label="carrier?.configured ? tr('Reemplazar credenciales', 'Replace credentials') : tr('Configurar credenciales', 'Configure credentials')" variant="secondary" :disabled="!carrier?.keyReady || carrierBusy" @click="openCredentials" />
        <DhButton variant="secondary" :label="tr('Ver endpoints API', 'View API endpoints')" @click="chooseSection('endpoints')" />
        </div>
        <p v-if="carrierError" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('No se pudo consultar la configuración.', 'Could not load configuration.') }}</p>
        <p v-if="carrier && !carrier.supportsProbe" class="text-sm text-[var(--dh-text-muted)]">{{ tr('Puedes guardar las credenciales. Las llamadas reales requieren el adaptador específico de esta naviera.', 'Credentials can be saved. Live calls require this carrier’s adapter.') }}</p>
      </div>
    </DhCard>
    <DhCard v-if="canReadCarrier && sectionTab === 'endpoints'" :title="tr('Catálogo de endpoints', 'Endpoint catalog')" :subtitle="carrierName">
      <div class="space-y-4">
        <DhDataTable :columns="endpointColumns" :rows="visibleEndpoints" :empty-text="tr('No hay endpoints verificados para esta naviera. El adaptador sigue pendiente.', 'No verified endpoints for this carrier. Adapter is pending.')">
          <template #cell-path="{ row }"><div class="break-all"><span>{{ row.path }}</span><p class="text-xs text-[var(--dh-text-muted)]">{{ row.note }}</p></div></template>
          <template #cell-available="{ row }"><DhBadge :label="row.available ? tr('Implementado', 'Implemented') : tr('Pendiente', 'Pending')" :variant="row.available ? 'success' : 'neutral'" /></template>
          <template #cell-actions="{ row }"><DhButton v-if="canTestCarrier && row.available" :label="tr('Abrir prueba', 'Open test')" size="sm" variant="secondary" :disabled="carrierBusy" @click="chooseEndpoint(row)" /></template>
        </DhDataTable>
        <DhPagination :page="endpointPage" :page-size="endpointSize" :total="endpointRows.length" @update:page="endpointPage = $event" @update:page-size="changeEndpointSize" />
      </div>
    </DhCard>
    <DhCard v-if="canReadCarrier && sectionTab === 'endpoints' && selectedEndpoint" :title="tr('Probar endpoint', 'Test endpoint')" :subtitle="selectedEndpoint.method + ' ' + selectedEndpoint.path">
      <div class="space-y-4">
        <p class="text-sm text-[var(--dh-text-muted)]">{{ selectedEndpoint.note }}</p>
        <p v-if="probeBlockReason" role="status" class="text-sm text-[var(--dh-text)]">{{ probeBlockReason }}</p>
        <div v-if="selectedOperation === 'point-to-point-routes'" class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <DhInput v-model="receipt" :label="tr('Origen UN/LOCODE', 'Origin UN/LOCODE')" placeholder="DEHAM" :disabled="carrierBusy" />
          <DhInput v-model="delivery" :label="tr('Destino UN/LOCODE', 'Destination UN/LOCODE')" placeholder="CRLIO" :disabled="carrierBusy" />
        </div>
        <DhInput v-else v-model="port" :label="tr('Puerto UN/LOCODE', 'Port UN/LOCODE')" placeholder="CRLIO" :disabled="carrierBusy" />
        <DhButton v-if="canTestCarrier" :label="tr('Ejecutar endpoint', 'Execute endpoint')" :loading="carrierBusy" :disabled="!canProbe || carrierBusy" @click="testCarrier" />
        <div v-if="canTestCarrier && probe?.connected" role="status" class="space-y-2 text-sm text-[var(--dh-text)]">
          <DhBadge :label="tr('Respuesta exitosa', 'Successful response')" variant="success" />
          <p>{{ probe.carrierStatus ? 'HTTP ' + probe.carrierStatus + ' · ' : '' }}{{ probe.elapsedMs != null ? probe.elapsedMs + ' ms · ' : '' }}{{ tr('Registros devueltos:', 'Returned records:') }} {{ probe.routeCount }} · {{ date(probe.checkedAt) }}</p>
          <p v-if="probe.responseFields?.length">{{ tr('Campos de la respuesta:', 'Response fields:') }} {{ probe.responseFields.join(', ') }}</p>
          <p class="text-[var(--dh-text-muted)]">{{ tr('Resumen seguro; no se exponen cabeceras ni payload completo.', 'Safe summary; headers and full payload are not exposed.') }}</p>
        </div>
        <p v-if="canTestCarrier && probeError" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('La ejecución falló.', 'Execution failed.') }} {{ probeDiagnostic || tr('Verifica conectividad, credenciales y permisos.', 'Check connectivity, credentials and access.') }}</p>
      </div>
    </DhCard>
    <DhCard v-if="canReadPanel && (sectionTab === 'subscriptions' || sectionTab === 'receipts')" :title="panel === 'subscriptions' ? tr('Suscripciones', 'Subscriptions') : tr('Historial de eventos', 'Event history')">
      <div class="space-y-4">
        <p v-if="panel === 'subscriptions'" class="text-sm text-[var(--dh-text-muted)]">{{ tr('Crea la suscripción, genera sus credenciales de recepción y copia la configuración al portal de la naviera.', 'Create a subscription, issue its inbound credentials and copy the configuration into the carrier portal.') }}</p>
        <p v-if="error" role="alert" class="text-sm font-semibold text-[var(--dh-text)]">{{ tr('No se pudo consultar Integrations. Verifica tu permiso o vuelve a intentar.', 'Could not load Integrations. Check your permission or retry.') }}</p>
        <DhDataTable :columns="columns" :rows="rows" :loading="loading && !rows.length" :empty-text="error ? tr('Información no disponible', 'Information unavailable') : tr('No hay registros', 'No records')">
          <template #cell-actions="{ row }">
            <div class="flex flex-wrap gap-2">
              <DhButton v-if="canEditDraft && !row.enabled && !row.credentialsConfigured && row.authMethod === 'oauth2'" :icon="Pencil" :label="tr('Editar', 'Edit')" size="sm" variant="secondary" @click="openDraft(row)" />
              <DhButton v-if="canConfigureWebhook && row.authMethod === 'oauth2'" :label="tr('Configurar', 'Configure')" size="sm" variant="secondary" @click="openWebhookConfig(row)" />
            </div>
          </template>
          <template #cell-enabled="{ row }"><DhBadge :label="row.enabled ? tr('Habilitada', 'Enabled') : row.credentialsConfigured ? tr('Credenciales listas', 'Credentials ready') : tr('Sin credenciales', 'Credentials missing')" :variant="row.enabled ? 'success' : 'neutral'" /></template>
          <template #cell-status="{ row }"><DhBadge :label="states[row.status ?? ''] ?? '—'" :variant="row.status === 'published' ? 'success' : row.status === 'failed' ? 'danger' : 'neutral'" /></template>
          <template #cell-createdAt="{ row }">{{ date(row.createdAt) }}</template>
          <template #cell-receivedAt="{ row }">{{ date(row.receivedAt) }}</template>
        </DhDataTable>
        <DhPagination :page="page" :page-size="size" :total="total" @update:page="page = $event" @update:page-size="changeSize" />
      </div>
    </DhCard>
    <DhModal :open="credentialsOpen && canEditCarrierCredentials" :title="tr('Credenciales de', 'Credentials for') + ' ' + carrierName" @close="closeCredentials">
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
    <DhModal :open="!!webhookConfig && canConfigureWebhook" :title="tr('Configurar webhook OAuth 2.0', 'Configure OAuth 2.0 webhook')" size="lg" @close="closeWebhookConfig">
      <div v-if="webhookConfig" class="space-y-4">
        <p class="text-sm text-[var(--dh-text-muted)]">{{ webhookConfig.provider }} · {{ webhookConfig.product }} · {{ publicOrigin || tr('Ambiente local', 'Local environment') }}</p>
        <p class="text-sm text-[var(--dh-text-muted)]">{{ tr('Estas credenciales son para que la naviera envíe eventos a DHOLE. Son independientes de las credenciales de su API.', 'These credentials allow the carrier to deliver events to DHOLE. They are independent of carrier API credentials.') }}</p>
        <div v-if="!publicOrigin" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('Este host no corresponde a un ambiente público conocido. No copies rutas relativas al portal.', 'This host is not a known public environment. Do not copy relative paths to the carrier portal.') }}</div>
        <div class="flex items-end gap-2"><div class="min-w-0 flex-1"><DhInput label="Client ID" :model-value="webhookConfig.id" disabled /></div><DhButton variant="secondary" :label="tr('Copiar', 'Copy')" @click="copyWebhookValue(webhookConfig.id)" /></div>
        <div v-if="issuedWebhook" class="flex items-end gap-2"><div class="min-w-0 flex-1"><DhInput label="Client Secret" :model-value="issuedWebhook.clientSecret" type="password" disabled /></div><DhButton variant="secondary" :label="tr('Copiar', 'Copy')" @click="copyWebhookValue(issuedWebhook.clientSecret)" /></div>
        <p v-if="issuedWebhook" role="status" class="text-sm font-semibold text-[var(--dh-text)]">{{ tr('Copia el secreto ahora. No se volverá a mostrar.', 'Copy the secret now. It will not be shown again.') }}</p>
        <p v-else-if="webhookConfig.credentialsConfigured" class="text-sm text-[var(--dh-text-muted)]">{{ tr('Secreto guardado como hash. Para obtener otro, deshabilita la suscripción y genera credenciales nuevas.', 'Secret stored as a hash. To obtain another, disable the subscription and issue new credentials.') }}</p>
        <div class="flex items-end gap-2"><div class="min-w-0 flex-1"><DhInput label="Token URL" :model-value="webhookTokenUrl" disabled /></div><DhButton variant="secondary" :label="tr('Copiar', 'Copy')" :disabled="!publicOrigin" @click="copyWebhookValue(webhookTokenUrl)" /></div>
        <div class="flex items-end gap-2"><div class="min-w-0 flex-1"><DhInput label="Endpoint URL" :model-value="webhookEndpointUrl" disabled /></div><DhButton variant="secondary" :label="tr('Copiar', 'Copy')" :disabled="!publicOrigin" @click="copyWebhookValue(webhookEndpointUrl)" /></div>
        <DhInput label="Audience (optional)" model-value="DholeWebhookIngress" disabled />
        <p class="text-sm text-[var(--dh-text-muted)]">{{ tr('Mantén activada la opción Send Bearer prefix. No se requieren headers personalizados.', 'Keep Send Bearer prefix enabled. Custom headers are not required.') }}</p>
        <p v-if="!status?.ingressEnabled" role="alert" class="text-sm text-[var(--dh-text)]">{{ tr('La recepción pública aún no está habilitada en este ambiente.', 'Public ingress is not enabled in this environment.') }}</p>
        <p v-if="webhookError" role="alert" class="text-sm text-[var(--dh-text)]">{{ webhookError }}</p>
      </div>
      <template #footer>
        <div v-if="webhookConfig" class="flex flex-wrap justify-end gap-2">
          <DhButton variant="secondary" :label="tr('Cerrar', 'Close')" :disabled="webhookBusy" @click="closeWebhookConfig" />
          <DhButton v-if="canIssueCredentials && !webhookConfig.enabled" variant="secondary" :label="webhookConfig.credentialsConfigured ? tr('Regenerar secreto (revoca el anterior)', 'Rotate secret (revokes previous)') : tr('Generar credenciales', 'Generate credentials')" :disabled="webhookBusy || !!issuedWebhook" :loading="webhookBusy" @click="issueWebhookCredentials" />
          <DhButton v-if="canSetEnabled" :label="webhookConfig.enabled ? tr('Deshabilitar', 'Disable') : tr('Habilitar', 'Enable')" :disabled="webhookBusy || (!webhookConfig.enabled && (!webhookConfig.credentialsConfigured || status?.ingressEnabled === false))" :loading="webhookBusy" @click="toggleWebhook" />
        </div>
      </template>
    </DhModal>
    <DhModal :open="modalOpen && canSaveDraftAction" :title="editing ? tr('Editar suscripción', 'Edit subscription') : tr('Nueva suscripción', 'New subscription')" @close="closeDraft">
      <div class="space-y-4">
        <DhSelect searchable :model-value="provider" :options="draftProviderOptions" :label="tr('Naviera / proveedor', 'Carrier / provider')" :disabled="saving || editing !== null" @update:model-value="provider = String($event)" />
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
