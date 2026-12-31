<script setup lang="ts">
import { toastText, useToastStore } from '@/core/stores/toastStore'
import { normalizeToastError } from '@/core/api/toastError'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { DhModal } from '@/shared/components/organisms'
import { DhMultiSelect } from '@/shared/components/atoms'
import { useAuthStore } from '@/core/stores/authStore'
import { StorageService } from '@/core/services/storageService'
import CrmFileDropzone from './CrmFileDropzone.vue'
import CrmVisitMapPicker from './CrmVisitMapPicker.vue'
import { useCrmDraftAutosave } from '../utils/crmDraftAutosave'
import { ChevronLeft, ChevronRight, Clock3, Plus, RefreshCw, Search, X, NotebookPen } from 'lucide-vue-next'
import { crmList, crmPath, crmRequest, crmError, crmUuid, type CrmRow } from '../services/crmApi'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import { crmAgreementDrafts, crmVisibleAgreementDrafts, type CrmAgreementDraft } from '../model/crmAgreementParser'
import { hasCrmCalendarAdministratorRole } from '../model/crmCalendarAdministrator'
import { crmCalendarCoversDay, crmCalendarTimedBlock, crmCalendarWeekLayout } from '../model/crmCalendarIntervals'

type CalendarMode = 'month' | 'week' | 'day' | 'list'
type Source = 'activity' | 'followup'
const toast = useToastStore()
const props = withDefaults(defineProps<{
  accountId?: string; accountName?: string; leadId?: string; leadName?: string; view?: 'agenda' | 'log'
}>(), { accountId: '', accountName: '', leadId: '', leadName: '', view: 'agenda' })
const scopedAccount = computed(() => Boolean(props.accountId))
const scopedLead = computed(() => Boolean(props.leadId))
const scopedRecord = computed(() => scopedAccount.value || scopedLead.value)
const emit = defineEmits<{ changed: [] }>()
interface CalendarEvent {
  key: string
  source: Source
  id: string
  subject: string
  notes: string
  type: string
  status: string
  at: Date
  endsAt: Date | null
  accountId: string
  leadId: string
  ownerId: string
  rowVersion: number
  reminderLeadMinutes: number | null
  reminderChannelStrategy: string
  repeatEveryDays: number | null
  reminderRepeatMinutes: number | null
  scheduled: boolean
}
const router = useRouter()
const auth = useAuthStore()
const can = (scope: string) => auth.hasScope(scope)
const calendarAdmin = computed(() => hasCrmCalendarAdministratorRole(role => auth.hasRole(role)))
const hasBothGlobalCrmScopes = computed(() => can('crm.account.read-all') && can('crm.lead.read-all'))
const canManageAcrossUsers = computed(() => calendarAdmin.value || can('crm.activity.read-all') || hasBothGlobalCrmScopes.value)
const mode = ref<CalendarMode>('month')
// On phones, start with a readable agenda; the month view remains selectable.
onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 639px)').matches) mode.value = 'list'
})
const logFrom = ref('')
const logTo = ref('')
const logType = ref('')
const logClientQuery = ref('')
const logClientSelection = ref('')
const logClientOptions = ref<Array<{ value: string; label: string }>>([])
const logClientLoading = ref(false)
const logClientError = ref('')
const logPage = ref(1)
const logTotal = ref(0)
const logPageSize = 50
const canReadLog = computed(() => can('crm.bitacora.read') ||
  can('crm.bitacora.read-all') || can('crm.activity.read') ||
  can('crm.activity.read-all') || calendarAdmin.value)
const canSeeAllLogOwners = computed(() =>
  can('crm.bitacora.read-all') || canManageAcrossUsers.value)
function logDateBoundary(value: string, exclusive = false): string | undefined {
  if (!value) return undefined
  const date = new Date(value + 'T00:00:00')
  if (!Number.isFinite(date.getTime())) return undefined
  if (exclusive) date.setDate(date.getDate() + 1)
  return date.toISOString()
}
// Reconcile after SignalR data changes and reconnects, keeping REST authoritative.
function reconcileCrmCalendar(event: Event) {
  const detail = (event as CustomEvent<{ endpoint?: string; entityType?: string }>).detail
  const endpoint = String(detail?.endpoint ?? '').toLowerCase()
  const entityType = String(detail?.entityType ?? '').toLowerCase()
  if (event.type === 'dhole:notification:realtime-connected' ||
      event.type === 'dhole:notification:received' && ['activity', 'followup'].includes(entityType) ||
      event.type === 'dhole:data:changed' && /\/api\/crm\/(activities|followups|calendar)/.test(endpoint)) {
    void load()
  }
}
onMounted(() => {
  window.addEventListener('dhole:data:changed', reconcileCrmCalendar)
  window.addEventListener('dhole:notification:received', reconcileCrmCalendar)
  window.addEventListener('dhole:notification:realtime-connected', reconcileCrmCalendar)
})
onUnmounted(() => {
  window.removeEventListener('dhole:data:changed', reconcileCrmCalendar)
  window.removeEventListener('dhole:notification:received', reconcileCrmCalendar)
  window.removeEventListener('dhole:notification:realtime-connected', reconcileCrmCalendar)
})
const selected = ref(new Date())
const creationOpen = ref(false)
const inlineLogCreation = computed(() => props.view === 'log' && scopedRecord.value && can('crm.activity.create'))
const active = ref<CalendarEvent | null>(null)
const detailInviteeIds = ref<string[]>([])
const detailInviteesBusy = ref(false)
const detailInviteesReady = ref(false)
const detailInviteesLoadError = ref('')
// Keep persisted invitees visible when the Auth directory search is paginated.
const detailInviteeChoices = computed(() => {
  const available = inviteeChoices.value.filter(x => x.value !== active.value?.ownerId)
  const known = new Set(available.map(x => x.value))
  return [...available, ...detailInviteeIds.value
    .filter(id => id !== active.value?.ownerId && !known.has(id))
    .map(id => ({ value: id, label: 'Usuario invitado (' + id.slice(0, 8) + ')' }))]
})
watch(active, async item => {
  detailInviteeIds.value = []
  detailInviteesReady.value = false
  detailInviteesLoadError.value = ''
  if (!item || item.source !== 'followup') return
  void searchInvitees()
  try {
    const list = await crmRequest<Array<{ userId: string }>>(
      crmPath('followups', item.id, 'invitees'))
    if (active.value?.id === item.id) {
      detailInviteeIds.value = list.map(x => x.userId)
      detailInviteesReady.value = true
    }
  } catch (cause) {
    if (active.value?.id === item.id)
      detailInviteesLoadError.value = 'No se pudieron consultar los invitados. ' + crmError(cause)
  }
})
async function saveDetailInvitees() {
  const item = active.value
  if (!item || item.source !== 'followup' || detailInviteesBusy.value || !detailInviteesReady.value) return
  detailInviteesBusy.value = true
  error.value = ''
  try {
    const expected = [...new Set(detailInviteeIds.value.filter(id => id !== item.ownerId))]
    await crmRequest(crmPath('followups', item.id, 'invitees'), 'PUT', {
      userIds: expected,
    }, crmUuid())
    const verified = await crmRequest<Array<{ userId: string }>>(
      crmPath('followups', item.id, 'invitees'))
    const stored = verified.map(invitee => invitee.userId).sort()
    if (stored.length !== expected.length ||
      stored.some((id, index) => id !== [...expected].sort()[index]))
      throw new Error('CRM no confirmó todos los invitados. Revisá la lista antes de cerrar.')
    notice.value = 'Invitados guardados y verificados en CRM. Recordatorios sincronizados.'
    active.value = null
    toast.success(toastText('actions.crmInviteesSaved'))
    await load()
  } catch (cause) { const title = toastText('actions.crmInviteesSaveFailed')
    error.value = normalizeToastError(cause, title).message
    toast.backendError(cause, undefined, title) }
  finally { detailInviteesBusy.value = false }
}
const rows = ref<CalendarEvent[]>([])
const agreementDrafts = ref<CrmAgreementDraft[]>([])
const omittedAgreementKeys = ref<string[]>([])
const attachedDocuments = ref<File[]>([])
const pendingDocumentRecord = ref<{ kind: 'activity' | 'followup'; id: string } | null>(null)
const calendarLabels = ref<{
  accounts: Record<string, string>; leads: Record<string, string>; owners: Record<string, string>
}>({ accounts: {}, leads: {}, owners: {} })
const ownerFilter = ref('')
const clientFilter = ref('')
const isManagerCalendar = computed(() => !scopedRecord.value &&
  canManageAcrossUsers.value)
const sellerPalette = ['#047857', '#2563eb', '#7c3aed', '#c2410c', '#b45309',
  '#0891b2', '#be185d', '#4f46e5', '#65a30d', '#0f766e']
function sellerColor(userId: string): string {
  const owners = [...new Set(rows.value.map(item => item.ownerId).filter(Boolean))].sort()
  const index = owners.indexOf(userId)
  if (index < 0) return sellerPalette[0]!
  return index < sellerPalette.length
    ? sellerPalette[index]!
    : 'hsl(' + ((index * 137.508) % 360).toFixed(1) + ' 70% 43%)'
}
function ownerName(event: CalendarEvent): string {
  return calendarLabels.value.owners[event.ownerId] ||
    (event.ownerId === auth.userId ? 'Mi agenda' : 'Responsable asignado')
}
function clientName(event: CalendarEvent): string {
  return calendarLabels.value.accounts[event.accountId] ||
    calendarLabels.value.leads[event.leadId] || 'Cliente vinculado'
}
function clientKey(event: CalendarEvent): string {
  return event.accountId ? 'a:' + event.accountId : 'l:' + event.leadId
}
const calendarDirectory = ref<Array<{ id: string; displayName: string; userName: string }>>([])
const calendarDirectoryQuery = ref('')
const calendarDirectoryLoading = ref(false)
const calendarDirectoryError = ref('')
async function loadCalendarDirectory() {
  if (!(canManageAcrossUsers.value || (props.view === 'log' && canSeeAllLogOwners.value)) || calendarDirectoryLoading.value) return
  calendarDirectoryLoading.value = true
  calendarDirectoryError.value = ''
  try {
    const users: Array<{ id: string; displayName: string; userName: string }> = []
    for (let page = 1; page <= 50; page++) {
      const result = await crmRequest<{ items: Array<{ id: string; displayName: string; userName: string }>; total: number }>(
        crmPath('calendar/users') + '?page=' + page + '&pageSize=100&search=' + encodeURIComponent(calendarDirectoryQuery.value.trim()),
      )
      users.push(...(result.items ?? []))
      if (users.length >= result.total || !(result.items ?? []).length) break
    }
    calendarDirectory.value = users
  } catch {
    calendarDirectoryError.value = 'No se pudo consultar el directorio de usuarios de Auth.'
  } finally {
    calendarDirectoryLoading.value = false
  }
}
watch([canManageAcrossUsers, canSeeAllLogOwners, () => props.view],
  () => { if (canManageAcrossUsers.value || (props.view === 'log' && canSeeAllLogOwners.value)) void loadCalendarDirectory() },
  { immediate: true })
watch(calendarDirectory, users => {
  const owners = { ...calendarLabels.value.owners }
  for (const user of users) owners[user.id] = user.displayName || user.userName || 'Usuario'
  calendarLabels.value = { ...calendarLabels.value, owners }
})
const ownerChoices = computed(() => calendarDirectory.value.map(user => user.id)
  .sort((a,b) => (calendarDirectory.value.find(u => u.id === a)?.displayName || a)
    .localeCompare(calendarDirectory.value.find(u => u.id === b)?.displayName || b)))
const eventOwnerChoices = computed(() => {
  const sellers = new Set(calendarDirectory.value.map(user => user.id))
  return [...new Set(rows.value.map(x => x.ownerId).filter(id => sellers.has(id)))]
})
const clientChoices = computed(() => {
  const names = new Map<string, string>()
  for (const item of rows.value) names.set(clientKey(item), clientName(item))
  return [...names].sort((a,b) => a[1].localeCompare(b[1]))
})
const visibleRows = computed(() => rows.value.filter(row =>
  (!(isManagerCalendar.value || (props.view === 'log' && canSeeAllLogOwners.value)) || !ownerFilter.value || row.ownerId === ownerFilter.value) &&
  (!isManagerCalendar.value || !clientFilter.value || clientKey(row) === clientFilter.value)))
function sellerEventStyle(event: CalendarEvent) {
  const color = sellerColor(event.ownerId)
  return { borderLeftColor: color, borderLeftWidth: '5px',
    backgroundColor: color.startsWith('#') ? color + '15' :
      'color-mix(in srgb, ' + color + ' 9%, transparent)' }
}
const accounts = ref<CrmRow[]>([])
const leads = ref<CrmRow[]>([])
const contactRows = ref<CrmRow[]>([])
const selectedContactIds = ref<string[]>([])
const selectedInviteeIds = ref<string[]>([])
const inviteeDirectory = ref<Array<{ id: string; displayName: string; userName: string }>>([])
const inviteeQuery = ref('')
const inviteesBusy = ref(false)
const inviteesError = ref('')
const inviteeChoices = computed(() => inviteeDirectory.value
  .filter(user => user.id !== editor.value.ownerId)
  .map(user => ({ value: user.id, label: user.displayName || user.userName || user.id })))
async function searchInvitees() {
  if (inviteesBusy.value) return
  inviteesBusy.value = true
  inviteesError.value = ''
  try {
    const result = await crmRequest<{ items: Array<{ id: string; displayName: string; userName: string }>; total: number }>(
      crmPath('calendar/invitees') + '?page=1&pageSize=100&search=' +
      encodeURIComponent(inviteeQuery.value.trim()))
    const merged = new Map(inviteeDirectory.value.map(x => [x.id, x]))
    for (const item of result.items ?? []) merged.set(item.id, item)
    inviteeDirectory.value = [...merged.values()].sort((a, b) =>
      (a.displayName || a.userName).localeCompare(b.displayName || b.userName, 'es'))
  } catch (cause) { inviteesError.value = crmError(cause) }
  finally { inviteesBusy.value = false }
}
const contactChoices = computed(() => contactRows.value.map(contact => ({
  value: String(contact.contactId ?? contact.id),
  label: String(contact.name ?? contact.fullName ?? contact.displayName ?? 'Contacto'),
})).filter(option => option.value && option.value !== 'undefined'))
const sellerDirectory = calendarDirectory
const sellerLoading = calendarDirectoryLoading
const sellerError = calendarDirectoryError
// Auth returns only active internal users holding an eligible effective CRM scope.
const currentUserCanOwnAgenda = computed(() =>
  ['crm.activity.read', 'crm.activity.read-all', 'crm.followup.manage']
    .some(scope => can(scope)))
const canAssignOtherSellers = computed(() =>
  (can('crm.activity.create') || can('crm.followup.manage')) && (can('crm.activity.read-all') || hasBothGlobalCrmScopes.value))
async function searchLogClients() {
  if (logClientLoading.value) return
  logClientLoading.value = true
  logClientError.value = ''
  try {
    const q = logClientQuery.value.trim()
    if (!q) {
      logClientOptions.value = []
      logClientSelection.value = ''
      return
    }
    const results = await Promise.allSettled([
      (can('crm.account.read') || can('crm.account.read-all'))
        ? crmList('accounts', { q, page: 1, pageSize: 50 }) : Promise.resolve(null),
      (can('crm.lead.read') || can('crm.lead.read-all'))
        ? crmList('leads', { q, page: 1, pageSize: 50 }) : Promise.resolve(null),
    ])
    const options: Array<{ value: string; label: string }> = []
    for (const [index, result] of results.entries()) {
      if (result.status !== 'fulfilled' || !result.value) continue
      const prefix = index === 0 ? 'a:' : 'l:'
      for (const item of result.value.items) {
        options.push({
          value: prefix + item.id,
          label: String(index === 0
            ? item.displayName ?? item.legalName ?? item.name ?? item.id
            : item.companyName ?? item.name ?? item.id),
        })
      }
    }
    logClientOptions.value = options.sort((a,b) => a.label.localeCompare(b.label, 'es'))
    if (logClientSelection.value && !options.some(item => item.value === logClientSelection.value))
      logClientSelection.value = ''
    if (!options.length) logClientError.value = 'No se encontraron clientes o prospectos autorizados con ese nombre.'
    else if (results.some(result => result.status === 'rejected'))
      logClientError.value = 'Algunos resultados no pudieron consultarse.'
  } catch (cause) { logClientError.value = crmError(cause) }
  finally { logClientLoading.value = false }
}
async function loadSellerDirectory() {
  if (canAssignOtherSellers.value && !sellerDirectory.value.length) await loadCalendarDirectory()
}
const subjectQuery = ref('')
const subjectBusy = ref(false)
const subjectError = ref('')
const accountQuery = ref('')
const leadQuery = ref('')
const leadSearchLoading = ref(false)
const leadSearchError = ref('')
const pending = ref(false)
const saving = ref(false)
const error = ref('')
const notice = ref('')
const partial = ref(false)
const draggedKey = ref('')
const dropKey = ref('')
const moving = ref(false)
const moveAt = ref('')
let loadGeneration = 0
const editor = ref({
  type: 'VISIT',
  subject: 'Visita comercial',
  accountId: '',
  leadId: '',
  contactId: '',
  ownerId: '',
  start: '',
  end: '',
  location: '',
  locationLatitude: null as number | null,
  locationLongitude: null as number | null,
  involved: '',
  minutes: '',
  agreements: '',
  nextCommitment: '',
  commitmentDue: '',
  reminderMinutes: 60,
  repeatEveryDays: 0,
  reminderRepeatMinutes: 0,
  channel: 'BOTH',
})
const draftHadAttachments = ref(false)
function captureCalendarDraft() {
  return { fields: editor.value, scheduleReminder: reminderMode.value, contacts: selectedContactIds.value,
    invitees: selectedInviteeIds.value,
    agreements: agreementDrafts.value, omittedAgreements: omittedAgreementKeys.value,
    pendingRecord: pendingDocumentRecord.value, hadAttachments: attachedDocuments.value.length > 0 }
}
const calendarDraft = useCrmDraftAutosave({
  scope: () => 'calendar-create:' + (props.view === 'log' ? 'bitacora:' : '') + (props.accountId ? 'account:' + props.accountId :
    props.leadId ? 'lead:' + props.leadId : 'global'),
  enabled: () => creationOpen.value,
  capture: captureCalendarDraft,
  apply: (snapshot: ReturnType<typeof captureCalendarDraft>) => {
    editor.value = { ...editor.value, ...snapshot.fields }
    reminderMode.value = Boolean(snapshot.scheduleReminder)
    selectedContactIds.value = snapshot.contacts ?? []
    selectedInviteeIds.value = snapshot.invitees ?? []
    agreementDrafts.value = snapshot.agreements ?? []
    omittedAgreementKeys.value = snapshot.omittedAgreements ?? []
    pendingDocumentRecord.value = snapshot.pendingRecord ?? null
    draftHadAttachments.value = Boolean(snapshot.hadAttachments)
  },
})
watch(creationOpen, open => { if (!open) calendarDraft.stop() })

function applyVisitLocation(value: { address: string; latitude: number | null; longitude: number | null }) {
  editor.value.location = value.address
  editor.value.locationLatitude = value.latitude
  editor.value.locationLongitude = value.longitude
}
function syncAgreementDrafts(text: string) {
  const reference = new Date(editor.value.start || Date.now())
  const parsed = crmAgreementDrafts(text, Number.isFinite(reference.getTime()) ? reference : new Date())
  agreementDrafts.value = crmVisibleAgreementDrafts(parsed, omittedAgreementKeys.value).map(row => {
    const previous = agreementDrafts.value.find(d => d.key === row.key)
    // Si la fecha es hoy y ya pasó la hora sugerida, proponer la próxima franja futura.
    const suggested = row.dueLocal && !row.hasExplicitTime &&
      new Date(row.dueLocal).toDateString() === new Date().toDateString() &&
      new Date(row.dueLocal).getTime() <= Date.now()
      ? localInput(new Date(Math.ceil((Date.now() + 15 * 60000) / (15 * 60000)) * 15 * 60000))
      : row.dueLocal
    return previous ? { ...row, title: previous.title, dueLocal: previous.dueLocal,
      hasExplicitTime: previous.hasExplicitTime } : { ...row, dueLocal: suggested }
  })
}
watch(() => editor.value.agreements, syncAgreementDrafts)

function removeAgreementDraft(key: string) {
  if (!omittedAgreementKeys.value.includes(key)) omittedAgreementKeys.value.push(key)
  agreementDrafts.value = agreementDrafts.value.filter(item => item.key !== key)
}

function restoreAgreementDrafts() {
  omittedAgreementKeys.value = []
  syncAgreementDrafts(editor.value.agreements)
}

const userEditedStart = ref(false)
const reminderMode = ref(false)
const creatingReminder = computed(() => reminderMode.value || editor.value.type === 'FOLLOWUP')
// Cada acuerdo con un vencimiento futuro genera un recordatorio vinculado a la bitácora.
// Acuerdos sin fecha o con fecha vencida quedan como texto, sin bloquear el guardado.
const agreementTasksToSave = computed(() => creatingReminder.value
  ? agreementDrafts.value
  : agreementDrafts.value.filter(item => {
      const due = new Date(item.dueLocal).getTime()
      return Boolean(item.dueLocal) && Number.isFinite(due) && due > Date.now()
    }))
const defaultSubjects: Record<string,string> = {
  VISIT: 'Visita comercial', CALL: 'Llamada comercial',
  MEETING: 'Reunión comercial', EMAIL: 'Correo comercial',
  FOLLOWUP: 'Seguimiento comercial', OTHER: 'Tarea comercial',
  COMMERCIAL_FOLLOWUP: 'Seguimiento comercial', WHATSAPP: 'WhatsApp',
  RECOMMENDATION: 'Recomendación', OFFER: 'Oferta'
}
watch(() => editor.value.type, (next,previous) => {
  if (next === 'FOLLOWUP') reminderMode.value = true
  if (!editor.value.subject.trim() ||
      editor.value.subject === defaultSubjects[previous]) {
    editor.value.subject = defaultSubjects[next] ?? 'Actividad comercial'
  }
})
const selectedSubject = computed<string>({
  get: () => editor.value.accountId ? 'account:' + editor.value.accountId
    : editor.value.leadId ? 'lead:' + editor.value.leadId : '',
  set: value => {
    if (value.startsWith('account:')) {
      editor.value.leadId = ''
      editor.value.accountId = value.slice(8)
    } else if (value.startsWith('lead:')) {
      editor.value.accountId = ''
      editor.value.leadId = value.slice(5)
    } else {
      editor.value.accountId = ''
      editor.value.leadId = ''
    }
  },
})
async function searchSubjects() {
  if (subjectBusy.value) return
  subjectBusy.value = true
  subjectError.value = ''
  accountQuery.value = subjectQuery.value
  leadQuery.value = subjectQuery.value
  const results = await Promise.allSettled([
    can('crm.account.read') || can('crm.account.read-all') ? searchAccounts() : Promise.resolve(),
    can('crm.lead.read') || can('crm.lead.read-all') ? searchLeads() : Promise.resolve(),
  ])
  if (results.some(result => result.status === 'rejected'))
    subjectError.value = 'No fue posible consultar clientes o prospectos.'
  subjectBusy.value = false
}
const eventTypes = [
  { value: 'VISIT', label: 'Visita' },
  { value: 'CALL', label: 'Llamada telefónica' },
  { value: 'MEETING', label: 'Reunión / Teams' },
  { value: 'EMAIL', label: 'Correo electrónico' },
  { value: 'COMMERCIAL_FOLLOWUP', label: 'Seguimiento comercial' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'RECOMMENDATION', label: 'Recomendación' },
  { value: 'OFFER', label: 'Oferta' },
  { value: 'FOLLOWUP', label: 'Seguimiento' },
  { value: 'OTHER', label: 'Tarea' },
] as const
const bitacoraTypeChoices = computed(() => eventTypes.filter(item => item.value !== 'FOLLOWUP'))
const configuredActivityTypes = ref<Array<{ value: string; label: string }>>([])
const activityTypesLoading = ref(false)
const activityTypesError = ref('')
let activityTypesFetched = false
// Validate against Config instead of sending static VISIT/CALL/MEETING values
// that the CRM API may reject as "Unknown activity type in Config".
async function loadConfiguredActivityTypes() {
  if (activityTypesLoading.value || (activityTypesFetched && configuredActivityTypes.value.length)) return
  activityTypesLoading.value = true
  activityTypesError.value = ''
  try {
    const groupSlugs = ['crm-activity-types', 'activity-types', 'crm-activities', 'activity-type']
    for (const catalogGroupSlug of groupSlugs) {
      const items = await CatalogItemsService.select({ catalogGroupSlug }).catch(() => [])
      if (!items.length) continue
      const values: Array<{ value: string; label: string }> = []
      for (const item of items) {
        if (item.isActive === false) continue
        // CRM checks the exact Config item CODE with GetCatalogItemByCode,
        // and CommercialRules only accepts the supported canonical codes.
        const code = String(item.code ?? '').trim().toUpperCase()
        const known = eventTypes.find(type => type.value === code && code !== 'FOLLOWUP')
        if (known) values.push({ value: code, label: known.label })
      }
      if (values.length) {
        configuredActivityTypes.value = Array.from(new Map(values.map(x => [x.value, x])).values())
        activityTypesFetched = true
        break
      }
    }
    if (!configuredActivityTypes.value.length) {
      activityTypesError.value = 'No hay tipos de actividad disponibles en Config. El administrador debe configurar Visita, Llamada telefónica y Reunión en el catálogo de tipos de actividad para poder registrarlos.'
      if (can('crm.followup.manage') || can('crm.task.manage')) editor.value.type = 'FOLLOWUP'
    } else if (!configuredActivityTypes.value.some(type => type.value === editor.value.type)) {
      editor.value.type = configuredActivityTypes.value[0]?.value ?? 'FOLLOWUP'
    }
  } finally { activityTypesLoading.value = false }
}
const selectableActivityTypes = computed(() => [
  ...configuredActivityTypes.value.filter(() => can('crm.activity.create')),
  ...(props.view === 'agenda' && (can('crm.followup.manage') || can('crm.task.manage'))
    ? [{ value: 'FOLLOWUP', label: 'Seguimiento' }] : []),
])
const reminderOptions = [
  { value: 0, label: 'Al comenzar' }, { value: 5, label: '5 minutos antes' },
  { value: 15, label: '15 minutos antes' }, { value: 30, label: '30 minutos antes' },
  { value: 60, label: '1 hora antes' }, { value: 1440, label: '1 día antes' },
  { value: 10080, label: '7 días antes' },
]
const activityRepeatOptions = [
  { value: 0, label: 'No repetir' }, { value: 1, label: 'Cada día' },
  { value: 7, label: 'Cada semana' }, { value: 14, label: 'Cada dos semanas' },
  { value: 30, label: 'Cada 30 días' },
]
const reminderRepeatOptions = [
  { value: 0, label: 'No repetir el aviso' },
  { value: 5, label: 'Cada 5 minutos' }, { value: 15, label: 'Cada 15 minutos' },
  { value: 30, label: 'Cada 30 minutos' }, { value: 60, label: 'Cada hora' },
  { value: 240, label: 'Cada 4 horas' }, { value: 1440, label: 'Cada día' },
]
function activityRepeatLabel(days: number | null): string {
  return activityRepeatOptions.find(item => item.value === (days ?? 0))?.label ?? 'No repetir'
}
function reminderRepeatLabel(minutes: number | null): string {
  return reminderRepeatOptions.find(item => item.value === (minutes ?? 0))?.label ?? 'Sin avisos extra'
}
const dateKey = (d: Date) => [
  d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0'),
].join('-')
function localInput(d: Date): string {
  return dateKey(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}
function dayOffset(date: Date, count: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  result.setDate(result.getDate() + count)
  return result
}
function weekStart(d: Date) { return dayOffset(d, -((d.getDay() + 6) % 7)) }
function normalizeTime(value: unknown): Date | null {
  if (typeof value !== 'string') return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
const monthFirst = computed(() => new Date(selected.value.getFullYear(), selected.value.getMonth(), 1))
const rangeStart = computed(() => mode.value === 'day'
  ? dayOffset(selected.value, 0) : mode.value === 'week'
    ? weekStart(selected.value) : weekStart(monthFirst.value))
const rangeEnd = computed(() => mode.value === 'day'
  ? dayOffset(rangeStart.value, 1) : mode.value === 'week'
    ? dayOffset(rangeStart.value, 7) : dayOffset(rangeStart.value, 42))
const rangeKey = computed(() => rangeStart.value.toISOString() + '|' + rangeEnd.value.toISOString())
const timeSlots = Array.from({ length: 28 }, (_, index) => ({
  hour: 7 + Math.floor(index / 2), minute: (index % 2) * 30,
  label: String(7 + Math.floor(index / 2)).padStart(2,'0') +
    ':' + (index % 2 ? '30' : '00'),
}))
function slotDate(day: Date, slot: { hour: number; minute: number }): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), slot.hour, slot.minute)
}
const visibleDays = computed(() => {
  const count = mode.value === 'day' ? 1 : mode.value === 'week' ? 7 : 42
  return Array.from({ length: count }, (_, i) => dayOffset(rangeStart.value, i))
})
const heading = computed(() => {
  if (mode.value === 'day') return selected.value.toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  if (mode.value === 'week') return rangeStart.value.toLocaleDateString('es-CR', { day: 'numeric', month: 'short' }) +
    ' – ' + dayOffset(rangeStart.value, 6).toLocaleDateString('es-CR', { day: 'numeric', month: 'short', year: 'numeric' })
  return selected.value.toLocaleDateString('es-CR', { month: 'long', year: 'numeric' })
})
const eventsByDay = computed(() => {
  const result: Record<string, CalendarEvent[]> = {}
  for (const day of visibleDays.value) {
    const events = visibleRows.value.filter(row => crmCalendarCoversDay(row, day))
    if (events.length) result[dateKey(day)] = events.sort((a,b) => a.at.getTime() - b.at.getTime())
  }
  return result
})
const monthWeeks = computed(() => Array.from({ length: 6 }, (_, index) =>
  crmCalendarWeekLayout(visibleDays.value.slice(index*7, index*7+7), visibleRows.value)))
const calendarSlotHeight = 52
const calendarOfficeHeight = timeSlots.length * calendarSlotHeight
function timedBlocks(day: Date) {
  return visibleRows.value.map(event => crmCalendarTimedBlock(event, day, 7, 21, calendarSlotHeight))
    .filter((block): block is NonNullable<typeof block> => block !== null)
}
function calendarIntervalLabel(event: CalendarEvent) {
  const start = event.at.toLocaleString('es-CR', { dateStyle: 'short', timeStyle: 'short' })
  const end = event.endsAt && event.endsAt > event.at
    ? event.endsAt.toLocaleString('es-CR', { dateStyle: 'short', timeStyle: 'short' }) : null
  return end ? 'Inicio: ' + start + ' · Finalización: ' + end : 'Fecha: ' + start
}
const outsideOfficeHours = computed(() => visibleRows.value.filter(item =>
  (item.at.getHours() < 7 || item.at.getHours() >= 21) &&
  item.at >= rangeStart.value && item.at < rangeEnd.value))
const listDays = computed(() => visibleDays.value
  .map(day => ({ day, events: eventsByDay.value[dateKey(day)] ?? [] }))
  .filter(item => item.events.length > 0))
const logRows = computed(() => [...visibleRows.value].sort((a, b) => b.at.getTime() - a.at.getTime()))
const pendingCount = computed(() => visibleRows.value.filter(x => x.status === 'Pending' || x.status === 'Scheduled' || x.status === 'Overdue').length)
const selectedAccount = computed(() => accounts.value.find(x => x.id === editor.value.accountId))
const selectedLead = computed(() => leads.value.find(x => x.id === editor.value.leadId))
const assignees = computed(() => canAssignOtherSellers.value
  ? sellerDirectory.value.map(user => user.id)
  : currentUserCanOwnAgenda.value ? [String(auth.userId ?? '')].filter(Boolean) : [])
function eligibleSeller(id: string): boolean {
  return sellerDirectory.value.some(user => user.id === id)
}
watch(sellerDirectory, users => {
  if (canAssignOtherSellers.value && users.length && !eligibleSeller(editor.value.ownerId))
    editor.value.ownerId = users[0]!.id
})
function assigneeLabel(id: string) {
  const user = sellerDirectory.value.find(x => x.id === id)
  return user?.displayName || user?.userName ||
    (id === auth.userId ? 'Mi agenda' :
      id === selectedAccount.value?.executiveUserId ? 'Responsable de la cuenta' :
      calendarLabels.value.owners[id] || id)
}
function labelFor(event: CalendarEvent) {
  return eventTypes.find(type => type.value === event.type)?.label ?? event.type
}
function effectiveStatus(event: CalendarEvent): string {
  if ((event.status === 'Scheduled' || event.status === 'Pending') &&
      (event.endsAt ?? event.at).getTime() < Date.now()) return 'Overdue'
  return event.status
}
const overdueCount = computed(() => visibleRows.value.filter(item => effectiveStatus(item) === 'Overdue').length)
const completedCount = computed(() => visibleRows.value.filter(item => item.status === 'Completed').length)
function statusLabel(status: string) {
  return ({ Pending: 'Pendiente', Scheduled: 'Programado', Overdue: 'Vencido',
    Completed: 'Completado', Cancelled: 'Cancelado' } as Record<string, string>)[status] ?? status
}
function eventTone(event: CalendarEvent) {
  const status = effectiveStatus(event)
  return status === 'Completed' ? 'border-emerald-500/30 bg-emerald-500/10'
    : status === 'Cancelled' ? 'border-[var(--dh-border)] opacity-60'
      : status === 'Overdue' ? 'border-amber-500/50 bg-amber-500/10'
        : event.type === 'VISIT' ? 'border-blue-500/30 bg-blue-500/10'
          : event.type === 'CALL' ? 'border-violet-500/30 bg-violet-500/10'
            : 'border-[var(--dh-border)] bg-[var(--dh-shell)]'
}
function navigate(step: number) {
  if (mode.value === 'day') selected.value = dayOffset(selected.value, step)
  else if (mode.value === 'week') selected.value = dayOffset(selected.value, 7 * step)
  else selected.value = new Date(selected.value.getFullYear(), selected.value.getMonth() + step, 1)
}
function setReminderMode(enabled: boolean) {
  if (saving.value || pendingDocumentRecord.value) return
  reminderMode.value = enabled
  if (!enabled && editor.value.type === 'FOLLOWUP')
    editor.value.type = configuredActivityTypes.value[0]?.value ?? 'COMMERCIAL_FOLLOWUP'
}
function openCreation(date?: Date, withReminder = false) {
  calendarDraft.stop()
  draftHadAttachments.value = false
  reminderMode.value = Boolean(date || withReminder)
  const now = new Date()
  const when = date
    ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), now.getHours(), now.getMinutes())
    : now
  when.setSeconds(0, 0)
  editor.value = {
    type: reminderMode.value ? 'VISIT' : 'COMMERCIAL_FOLLOWUP',
    subject: reminderMode.value ? 'Visita comercial' : 'Seguimiento comercial', accountId: props.accountId, leadId: props.leadId, contactId: '',
    ownerId: String(auth.userId ?? ''), start: localInput(when),
    end: localInput(new Date(when.getTime() + 60 * 60000)),
    location: '', locationLatitude: null, locationLongitude: null,
    involved: '', minutes: '', agreements: '', nextCommitment: '', commitmentDue: '',
    reminderMinutes: 60, repeatEveryDays: 0, reminderRepeatMinutes: 0,
    channel: 'BOTH',
  }
  agreementDrafts.value = []
  omittedAgreementKeys.value = []
  attachedDocuments.value = []
  pendingDocumentRecord.value = null
  selectedContactIds.value = []
  selectedInviteeIds.value = []
  inviteeDirectory.value = []
  inviteeQuery.value = ''
  if (reminderMode.value) void searchInvitees()
  void loadSellerDirectory()
  userEditedStart.value = false
  error.value = ''
  creationOpen.value = true
  calendarDraft.begin()
  void loadConfiguredActivityTypes()
  // Account-local calendars must preselect the real assigned commercial seller.
  if (props.accountId && (can('crm.account.read') || can('crm.account.read-all'))) {
    void crmRequest<CrmRow>(crmPath('accounts', props.accountId)).then(account => {
      if (!creationOpen.value || editor.value.accountId !== account.id) return
      accounts.value = [account]
      const assigned = String(account.executiveUserId ?? auth.userId ?? '')
      if (canAssignOtherSellers.value && eligibleSeller(assigned)) editor.value.ownerId = assigned
    }).catch(() => { /* Keep the form usable for an authorized account seller. */ })
  }
  if (!scopedRecord.value) {
    void searchSubjects()
  } else if (scopedLead.value && (can('crm.lead.read') || can('crm.lead.read-all'))) {
    void crmRequest<CrmRow>(crmPath('leads', props.leadId)).then(item => {
      if (editor.value.leadId === item.id) leads.value = [item]
    }).catch(() => { /* Keep the preselected prospect even if a refresh is denied. */ })
  }
}
function openFollowupCreation() {
  openCreation(undefined, true)
  editor.value.type = 'COMMERCIAL_FOLLOWUP'
  editor.value.subject = 'Seguimiento comercial'
}
function openReminderCreation() {
  openCreation(undefined, true)
  editor.value.type = 'FOLLOWUP'
  editor.value.subject = 'Seguimiento comercial'
}
defineExpose({ openCreation, openFollowupCreation, openReminderCreation })
watch(() => editor.value.start, value => {
  const when = new Date(value)
  if (Number.isFinite(when.getTime()))
    editor.value.end = localInput(new Date(when.getTime() + 60 * 60000))
})
async function searchAccounts() {
  try {
    const result = await crmList('accounts', { q: accountQuery.value.trim(), page: 1, pageSize: 100 })
    accounts.value = result.items
  } catch (cause) { error.value = crmError(cause) }
}
async function searchLeads() {
  if (!can('crm.lead.read') && !can('crm.lead.read-all')) return
  leadSearchLoading.value = true
  leadSearchError.value = ''
  try {
    const list = await crmList('leads', { q: leadQuery.value.trim() || undefined, page: 1, pageSize: 100 })
    leads.value = list.items
    if (!list.items.length) leadSearchError.value = 'No se encontraron prospectos asignados para esta búsqueda.'
    else if (list.total > list.items.length) leadSearchError.value = 'Mostrando los primeros 100 prospectos. Escribí parte del nombre para encontrar otro.'
  } catch (cause) { leadSearchError.value = crmError(cause); leads.value = [] }
  finally { leadSearchLoading.value = false }
}
async function loadContacts() {
  contactRows.value = []
  if (!editor.value.accountId || !can('crm.contact.read')) return
  try {
    const linked = await crmRequest<Array<CrmRow & { contact?: CrmRow }>>(
      crmPath('accounts', editor.value.accountId, 'contacts'))
    contactRows.value = linked.map(item => item.contact ?? item)
  } catch { contactRows.value = [] }
}
// Clear a previous client's saved point before querying the new entity.
watch([() => editor.value.accountId, () => editor.value.leadId],
  ([account, lead], [previousAccount, previousLead]) => {
    if (account === previousAccount && lead === previousLead) return
    editor.value.location = ''
    editor.value.locationLatitude = null
    editor.value.locationLongitude = null
  })
watch(() => editor.value.accountId, () => {
  editor.value.contactId = ''
  selectedContactIds.value = []
  if (editor.value.accountId) {
    editor.value.leadId = ''
    const ownerId = selectedAccount.value?.isCastroFallasExecutive === true
      ? String(auth.userId ?? '') : String(selectedAccount.value?.executiveUserId ?? auth.userId ?? '')
    editor.value.ownerId = canAssignOtherSellers.value
      ? (eligibleSeller(ownerId) ? ownerId : sellerDirectory.value[0]?.id ?? '')
      : String(auth.userId ?? '')
  }
  void loadContacts()
})
watch(() => editor.value.leadId, leadId => {
  if (leadId) {
    editor.value.accountId = ''; editor.value.contactId = ''
    const executiveId = String(selectedLead.value?.executiveUserId ?? auth.userId ?? '')
    editor.value.ownerId = canAssignOtherSellers.value
      ? (eligibleSeller(executiveId) ? executiveId : sellerDirectory.value[0]?.id ?? '')
      : String(auth.userId ?? '')
  }
})
async function fetchAll(resource: string, from: string, to: string): Promise<{ items: CrmRow[]; truncated: boolean }> {
  const all: CrmRow[] = []
  let total = 0
  for (let page = 1; page <= 10; page++) {
    const response = await crmList(resource, { from, to, page, pageSize: 100,
      agendaOnly: resource === 'activities' ? 'true' : undefined,
      accountId: props.accountId || undefined,
      leadId: props.leadId || undefined,
      ownerId: !scopedRecord.value && isManagerCalendar.value && ownerFilter.value
        ? ownerFilter.value : undefined })
    total = response.total
    all.push(...response.items)
    if (all.length >= total || !response.items.length) break
  }
  return { items: all, truncated: all.length < total }
}
async function load() {
  const generation = ++loadGeneration
  pending.value = true
  error.value = ''
  const from = props.view === 'log' ? logDateBoundary(logFrom.value) : rangeStart.value.toISOString()
  const to = props.view === 'log' ? logDateBoundary(logTo.value, true) : rangeEnd.value.toISOString()
  const tasks: Promise<{ items: CrmRow[]; truncated: boolean }>[] = []
  const sources: Source[] = []
  if (props.view === 'log') {
    if (canReadLog.value) {
      tasks.push(crmList('activities/bitacora', {
        from, to, page: logPage.value, pageSize: logPageSize,
        accountId: props.accountId || (logClientSelection.value.startsWith('a:') ? logClientSelection.value.slice(2) : undefined),
        leadId: props.leadId || (logClientSelection.value.startsWith('l:') ? logClientSelection.value.slice(2) : undefined),
        ownerId: canSeeAllLogOwners.value && ownerFilter.value ? ownerFilter.value : undefined,
        type: logType.value || undefined,
      }).then(result => {
        logTotal.value = result.total
        return { items: result.items, truncated: false }
      }))
      sources.push('activity')
    } else {
      error.value = 'No contás con permiso para consultar la bitácora comercial.'
    }
  } else {
    // Shared activity membership is also valid for followup/task users without activity.read.
    if (canManageAcrossUsers.value || can('crm.activity.read') ||
        can('crm.followup.manage') || can('crm.task.manage')) {
      tasks.push(fetchAll('activities', from || '', to || '')); sources.push('activity')
    }
    if (can('crm.task.manage') || can('crm.followup.manage') ||
        can('crm.activity.read') || canManageAcrossUsers.value) {
      tasks.push(fetchAll('followups', from || '', to || '')); sources.push('followup')
    }
  }
  const results = await Promise.allSettled(tasks)
  if (generation !== loadGeneration) return
  partial.value = false
  const events: CalendarEvent[] = []
  for (let index = 0; index < results.length; index++) {
    const result = results[index]
    if (!result || result.status === 'rejected') {
      error.value = 'No se pudieron cargar todas las actividades. Revisá tus permisos e intentá actualizar.'
      continue
    }
    partial.value ||= result.value.truncated
    for (const item of result.value.items) {
      const source = sources[index]
      if (!source) continue
      if (props.view === 'agenda' && (item.status === 'Completed' || item.status === 'Cancelled')) continue
      // Followups API currently exposes accountId but not leadId as a query param.
      // Filter the authorized date-bounded results locally for the lead record.
      if (props.leadId && source === 'followup' && String(item.leadId ?? '') !== props.leadId) continue
      const at = normalizeTime(source === 'activity'
        ? (props.view === 'log' ? item.occurredAt ?? item.scheduledEndAt ?? item.createdAt
          : item.scheduledStartAt ?? item.occurredAt) : item.startAt ?? item.dueAt)
      if (!at) continue
      events.push({
        key: source + ':' + item.id, source, id: String(item.id),
        subject: String(item.subject || (source === 'followup' ? (item.policyId ? 'Seguimiento periódico' : 'Seguimiento comercial') : 'Actividad')),
        notes: String(item.minutes ?? item.agreements ?? ''),
        type: source === 'followup' ? 'FOLLOWUP' : String(item.type ?? 'OTHER'),
        status: String(item.status ?? ''), at,
        endsAt: source === 'activity' ? normalizeTime(item.scheduledEndAt)
          : item.startAt ? normalizeTime(item.dueAt) : null,
        accountId: String(item.accountId ?? ''), leadId: String(item.leadId ?? ''),
        ownerId: String(source === 'followup' ? item.assignedUserId ?? '' : item.ownerUserId ?? ''),
        rowVersion: Number(item.rowVersion ?? 0),
        reminderLeadMinutes: typeof item.reminderLeadMinutes === 'number' ? item.reminderLeadMinutes : null,
        reminderChannelStrategy: String(item.reminderChannelStrategy ?? 'BOTH'),
        repeatEveryDays: typeof item.repeatEveryDays === 'number' ? item.repeatEveryDays : null,
        reminderRepeatMinutes: typeof item.reminderRepeatMinutes === 'number' ? item.reminderRepeatMinutes : null,
        scheduled: source === 'followup' || Boolean(item.scheduledStartAt),
      })
    }
  }
  rows.value = events.sort((a, b) => a.at.getTime() - b.at.getTime())
  pending.value = false
  void loadCalendarLabels(events, generation)
}
async function loadCalendarLabels(events: CalendarEvent[], generation: number) {
  const accounts = [...new Set(events.map(e => e.accountId).filter(Boolean))]
  const leads = [...new Set(events.map(e => e.leadId).filter(Boolean))]
  const owners = [...new Set(events.map(e => e.ownerId).filter(Boolean))]
  const merged = { accounts: {} as Record<string,string>,
    leads: {} as Record<string,string>, owners: {} as Record<string,string> }
  const batches = Math.max(1, Math.ceil(accounts.length / 100),
    Math.ceil(leads.length / 100), Math.ceil(owners.length / 100))
  for (let i = 0; i < batches; i++) {
    if (generation !== loadGeneration) return
    const params = new URLSearchParams({
      accountIds: accounts.slice(i * 100, (i + 1) * 100).join(','),
      leadIds: leads.slice(i * 100, (i + 1) * 100).join(','),
      ownerIds: owners.slice(i * 100, (i + 1) * 100).join(','),
    })
    try {
      const result = await crmRequest<typeof merged>(crmPath('calendar/labels') + '?' + params.toString())
      Object.assign(merged.accounts, result.accounts ?? {})
      Object.assign(merged.leads, result.leads ?? {})
      Object.assign(merged.owners, result.owners ?? {})
    } catch { /* Calendar still works if a label provider is unavailable. */ }
  }
  if (generation === loadGeneration) {
    for (const user of calendarDirectory.value)
      merged.owners[user.id] = user.displayName || user.userName || 'Usuario'
    calendarLabels.value = merged
  }
}

watch([rangeKey, () => props.accountId, () => props.leadId, () => props.view], () => void load(), { immediate: true })
watch([logFrom, logTo, logType], () => {
  logPage.value = 1
  if (props.view === 'log') void load()
})
watch(logPage, () => { if (props.view === 'log') void load() })
watch(logClientSelection, () => {
  logPage.value = 1
  if (props.view === 'log') void load()
})
watch(ownerFilter, () => { if (isManagerCalendar.value || (props.view === 'log' && canSeeAllLogOwners.value)) void load() })
const historicalActivityDraft = computed(() =>
  creatingReminder.value && editor.value.type !== 'FOLLOWUP' &&
  Number.isFinite(new Date(editor.value.end).getTime()) &&
  new Date(editor.value.end).getTime() <= Date.now()
)
async function create() {
  const data = editor.value
  const requiresSchedule = creatingReminder.value
  const taskDrafts = agreementTasksToSave.value
  if (saving.value) return
  if (canAssignOtherSellers.value
    ? !eligibleSeller(data.ownerId)
    : !assignees.value.includes(data.ownerId)) {
    error.value = 'Seleccioná un responsable activo con crm.activity.read, crm.activity.read-all o crm.followup.manage antes de guardar.'
    return
  }
  if (activityTypesLoading.value) { error.value = 'Consultando los tipos de actividad de Config…'; return }
  if (data.type !== 'FOLLOWUP' && !configuredActivityTypes.value.some(item => item.value === data.type)) {
    error.value = activityTypesError.value || 'El tipo de actividad no existe en Config. Actualizá el catálogo y volvé a intentar.'
    return
  }
  if (!data.subject.trim() || (!data.accountId && !data.leadId)) {
    error.value = 'Ingresá un título y elegí un cliente o prospecto en el selector unificado.'; return
  }
  let start = new Date(data.start)
  let end = new Date(data.end)
  let adjustedStart = false
  // The initially suggested "now" must not expire while filling a long form.
  // Never silently override a date chosen manually by the seller.
  if (data.type === 'FOLLOWUP' && !userEditedStart.value && Number.isFinite(start.getTime()) &&
      start.getTime() < Date.now()) {
    const duration=Number.isFinite(end.getTime()) && end > start
      ? end.getTime() - start.getTime() : 60 * 60000
    start = new Date(Math.ceil(Date.now() / 60000) * 60000 + 60000)
    end = new Date(start.getTime() + duration)
    data.start = localInput(start)
    data.end = localInput(end)
    adjustedStart = true
  }
  const historicalActivity = requiresSchedule && data.type !== 'FOLLOWUP' &&
    Number.isFinite(end.getTime()) && end.getTime() <= Date.now()
  const commitmentDue = data.nextCommitment.trim() ? new Date(data.commitmentDue) : null
  if (data.type !== 'FOLLOWUP' && taskDrafts.some(item =>
      !item.title.trim() || !item.dueLocal ||
      !Number.isFinite(new Date(item.dueLocal).getTime()) ||
      new Date(item.dueLocal).getTime() < Date.now())) {
    error.value = 'Las tareas con vencimiento futuro necesitan un nombre; los demás acuerdos se conservan como notas.'
    return
  }
  if (requiresSchedule && data.type !== 'FOLLOWUP' && data.nextCommitment.trim() &&
      (!commitmentDue || !Number.isFinite(commitmentDue.getTime()) ||
       commitmentDue.getTime() <= end.getTime())) {
    error.value = 'Indicá una fecha límite posterior a la actividad para el compromiso.'; return
  }
  if (requiresSchedule && (!Number.isFinite(start.getTime()) ||
    (data.type === 'FOLLOWUP' && start.getTime() < Date.now() - 60000) ||
    (!Number.isFinite(end.getTime()) || end <= start))) {
    error.value = 'Ingresá fechas válidas: la finalización debe ser posterior al inicio.'; return
  }
  saving.value = true
  error.value = ''
  try {
    if (!pendingDocumentRecord.value) {
    const common = {
      accountId: data.accountId || null, leadId: data.leadId || null, opportunityId: null,
      reminderLeadMinutes: requiresSchedule || taskDrafts.length ? data.reminderMinutes : null,
      reminderChannelStrategy: requiresSchedule || taskDrafts.length ? 'BOTH' : null,
    }
    if (data.type === 'FOLLOWUP') {
      const createdFollowup = await crmRequest<CrmRow>(crmPath('followups'), 'POST', {
        ...common, subject: data.subject.trim(), channel: 'SYSTEM',
        assignedUserId: data.ownerId || auth.userId,
        startAt: start.toISOString(), dueAt: end.toISOString(),
        inviteeUserIds: selectedInviteeIds.value.filter(id => id !== data.ownerId),
      })
      pendingDocumentRecord.value = { kind: 'followup', id: String(createdFollowup.id) }
    } else {
      const createdActivity = await crmRequest<CrmRow>(crmPath('activities'), 'POST', {
        ...common, contactId: selectedContactIds.value[0] || null, ownerUserId: data.ownerId || auth.userId,
        type: data.type, subject: data.subject.trim(),
        scheduledStartAt: requiresSchedule ? start.toISOString() : null,
        scheduledEndAt: requiresSchedule ? end.toISOString() : null,
        // CRM determines actual occurrence using its UTC server clock (also for historical activities).
        // Browser clocks can be ahead and must not create a future actual occurrence.
        occurredAt: null,
        repeatEveryDays: requiresSchedule ? data.repeatEveryDays : null,
        reminderRepeatMinutes: requiresSchedule ? data.reminderRepeatMinutes : null,
        locationText: data.location.trim() || null,
        locationLatitude: data.type === 'VISIT' ? data.locationLatitude : null,
        locationLongitude: data.type === 'VISIT' ? data.locationLongitude : null,
        involved: selectedContactIds.value
          .map(id => contactChoices.value.find(contact => contact.value === id)?.label)
          .filter(Boolean).join(', ') || null,
        minutes: data.minutes.trim() || null,
        participantContactIds: selectedContactIds.value,
        participantUserIds: requiresSchedule ? selectedInviteeIds.value.filter(id => id !== data.ownerId) : [],
        agreements: data.agreements.trim() || null,
        nextCommitment: requiresSchedule ? data.nextCommitment.trim() || null : null,
        commitmentDueAt: requiresSchedule ? commitmentDue?.toISOString() ?? null : null,
        agreementCommitments: taskDrafts.map(item => ({
          subject: item.title.trim(), dueAt: new Date(item.dueLocal).toISOString(),
        })),
      })
      pendingDocumentRecord.value = { kind: 'activity', id: String(createdActivity.id) }
    }
    }
    if (attachedDocuments.value.length && pendingDocumentRecord.value) {
      const target = pendingDocumentRecord.value
      const access = await crmRequest<{ canUpload: boolean }>(crmPath('documents/' + target.kind, target.id, 'access'))
      if (!access.canUpload || !can('storage.files.create'))
        throw new Error('La actividad se guardó, pero no tenés permisos para adjuntar los documentos.')
      for (const file of [...attachedDocuments.value]) {
        if (file.size > 100 * 1024 * 1024)
          throw new Error('La actividad se guardó, pero ' + file.name + ' excede 100 MB.')
        await StorageService.uploadFile({ file, sourceService: 'DholeCRMService', entityType: 'crm.' + target.kind, entityId: target.id })
        attachedDocuments.value = attachedDocuments.value.filter(item => item !== file)
      }
    }
    calendarDraft.commit()
    pendingDocumentRecord.value = null
    creationOpen.value = false
    if (inlineLogCreation.value) openCreation()
    selected.value = requiresSchedule ? start : new Date()
    notice.value = !requiresSchedule
      ? 'Gestión registrada en bitácora, sin cita ni avisos para la gestión.' +
        (taskDrafts.length ? ' Se crearon ' + taskDrafts.length + ' recordatorio(s) vinculados a esta bitácora.' : ' Los acuerdos permanecen como notas.')
      : (adjustedStart ? 'Se actualizó la hora inicial al guardar. ' : '') +
        (historicalActivity
          ? 'Actividad histórica registrada como completada, con su fecha original y sin avisos retroactivos. '
          : 'Actividad guardada; los avisos aplicables fueron programados. ') +
        'Se registraron ' + (agreementDrafts.value.length + (data.nextCommitment.trim() ? 1 : 0)) +
        ' compromisos con fecha futura.'
    toast.success(toastText('actions.crmCalendarSaved'))
    emit('changed')
    await load()
  } catch (cause) { const title = toastText('actions.crmCalendarSaveFailed')
    error.value = normalizeToastError(cause, title).message
    toast.backendError(cause, undefined, title) }
  finally { saving.value = false }
}
function canMove(item: CalendarEvent): boolean {
  if (moving.value) return false
  if (item.source === 'activity')
    return item.status === 'Scheduled' && can('crm.activity.update')
  return (item.status === 'Pending' || item.status === 'Overdue') &&
    (can('crm.followup.manage') || can('crm.task.manage'))
}
function onDragStart(e: DragEvent, item: CalendarEvent) {
  if (!canMove(item) || !e.dataTransfer) { e.preventDefault(); return }
  draggedKey.value = item.key
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', item.key)
}
function onDragEnd() { draggedKey.value = ''; dropKey.value = '' }
function onSlotOver(e: DragEvent, slot: Date) {
  if (!draggedKey.value) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  dropKey.value = slot.toISOString()
}
function onSlotDrop(e: DragEvent, slot: Date) {
  e.preventDefault()
  const key = e.dataTransfer?.getData('text/plain') || draggedKey.value
  const item = rows.value.find(row => row.key === key)
  onDragEnd()
  if (item && canMove(item)) void reschedule(item, slot)
}
function onDragOver(e: DragEvent, day: Date) {
  if (!draggedKey.value) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  dropKey.value = dateKey(day)
}
async function reschedule(item: CalendarEvent, proposed: Date) {
  if (!canMove(item) || Number.isNaN(proposed.getTime())) return
  if (proposed.getTime() <= Date.now()) {
    error.value = 'La nueva fecha y hora debe estar en el futuro.'
    return
  }
  if (item.at.getTime() === proposed.getTime()) return
  moving.value = true
  error.value = ''; notice.value = ''
  try {
    if (item.source === 'activity') {
      const durationMs = item.endsAt ? item.endsAt.getTime() - item.at.getTime() : 30 * 60000
      await crmRequest(crmPath('activities', item.id, 'reschedule'), 'POST', {
        expectedVersion: item.rowVersion,
        scheduledStartAt: proposed.toISOString(),
        scheduledEndAt: new Date(proposed.getTime() + Math.max(60000, durationMs)).toISOString(),
        reason: 'Reprogramación desde el calendario CRM',
      })
    } else {
      await crmRequest(crmPath('followups', item.id, 'reschedule'), 'POST', {
        expectedVersion: item.rowVersion,
         startAt: item.endsAt ? proposed.toISOString() : null,
         dueAt: new Date(proposed.getTime() +
           (item.endsAt ? Math.max(60000, item.endsAt.getTime() - item.at.getTime()) : 0)).toISOString(),
        reason: 'Reprogramación desde el calendario CRM',
      })
    }
    active.value = null
    selected.value = proposed
    notice.value = 'Actividad reprogramada y guardada. Se actualizarán sus recordatorios.'
    toast.success(toastText('actions.crmAgendaRescheduled'))
    emit('changed')
    await load()
  } catch (cause) {
    const title = toastText('actions.crmCalendarMoveFailed')
    error.value = normalizeToastError(cause, title).message
    toast.backendError(cause, undefined, title)
    await load()
  } finally { moving.value = false; onDragEnd() }
}
function onDrop(e: DragEvent, day: Date) {
  e.preventDefault()
  const key = e.dataTransfer?.getData('text/plain') || draggedKey.value
  const item = rows.value.find(row => row.key === key)
  onDragEnd()
  if (!item || !canMove(item)) return
  const proposed = new Date(day.getFullYear(), day.getMonth(), day.getDate(),
    item.at.getHours(), item.at.getMinutes(), item.at.getSeconds())
  void reschedule(item, proposed)
}
function applyManualMove() {
  if (!active.value || !moveAt.value) return
  void reschedule(active.value, new Date(moveAt.value))
}
function detail(item: CalendarEvent) {
  void router.push({
    path: '/crm/' + (item.source === 'activity' ? 'activities' : 'followups') + '/' + encodeURIComponent(item.id),
    query: props.accountId ? { fromAccount: props.accountId } : undefined,
  })
}
function openEvent(item: CalendarEvent) {
  active.value = item; moveAt.value = localInput(item.at)
  error.value = ''; notice.value = ''
}
// Account and prospect log tabs share the same editor, but start directly in the page.
watch(inlineLogCreation, enabled => {
  if (enabled) openCreation()
  else if (props.view === 'log' && scopedRecord.value) creationOpen.value = false
}, { immediate: true })
</script>

<template>
  <section class="min-w-0 space-y-4" data-crm-sales-calendar>
    <template v-if="view === 'agenda'">
    <div class="relative z-10 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 shadow-sm sm:sticky sm:top-[112px] sm:z-30 sm:p-4">
      <div>
        <p class="text-xs font-bold uppercase tracking-wide text-[var(--dh-primary)]">Agenda comercial</p>
        <h2 class="mt-1 break-words text-lg font-extrabold capitalize sm:text-xl">{{ heading }}</h2>
        <p v-if="scopedAccount" class="mt-1 text-xs font-bold text-[var(--dh-primary)]">Calendario de {{ accountName || 'esta cuenta' }}</p>
        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ pendingCount }} actividades pendientes en este período · Fechas en tu zona horaria</p>
      </div>
      <div class="grid w-full grid-cols-4 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
        <button type="button" class="calendar-btn" @click="selected=new Date()">Hoy</button>
        <button type="button" class="calendar-btn" aria-label="Período anterior" @click="navigate(-1)"><ChevronLeft class="h-4 w-4" /></button>
        <button type="button" class="calendar-btn" aria-label="Período siguiente" @click="navigate(1)"><ChevronRight class="h-4 w-4" /></button>
        <button type="button" class="calendar-btn" :disabled="pending" @click="load"><RefreshCw class="h-4 w-4" /></button>
        <button v-if="can('crm.activity.create')" type="button" class="calendar-btn col-span-2 sm:col-auto"
          @click="openCreation()"><Plus class="h-4 w-4" /> Nueva actividad</button>
        <button v-if="can('crm.activity.create') || can('crm.followup.manage') || can('crm.task.manage')"
          type="button" class="calendar-btn calendar-primary col-span-2 sm:col-auto"
          @click="openCreation(undefined, true)"><Clock3 class="h-4 w-4" /> Crear recordatorio</button>
      </div>
    </div>
    <div v-if="isManagerCalendar" class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3">
      <p class="mb-3 text-sm font-bold">Vista general de compromisos · Todos los clientes y vendedores autorizados</p>
      <div class="grid gap-3 sm:grid-cols-2">
        <div v-if="calendarAdmin" class="sm:col-span-2 flex flex-wrap items-end gap-2">
          <label class="calendar-label min-w-[220px] flex-1">Buscar usuario en Auth
            <input v-model.trim="calendarDirectoryQuery" type="search" class="calendar-input"
              placeholder="Nombre del usuario (incluye agendas sin actividades)"
              @keyup.enter.prevent="loadCalendarDirectory" />
          </label>
          <button type="button" class="calendar-btn" :disabled="calendarDirectoryLoading"
            @click="loadCalendarDirectory">{{ calendarDirectoryLoading ? 'Buscando…' : 'Buscar responsables' }}</button>
          <p v-if="calendarDirectoryError" role="alert" class="w-full text-xs text-amber-600">{{ calendarDirectoryError }}</p>
        </div>
        <label class="calendar-label">Filtrar por vendedor
          <select v-model="ownerFilter" class="calendar-input">
            <option value="">Todos los vendedores</option>
            <option v-for="ownerId in ownerChoices" :key="ownerId" :value="ownerId">
              {{ calendarDirectory.find(u => u.id === ownerId)?.displayName || calendarLabels.owners[ownerId] || (ownerId===auth.userId?'Mi agenda':'Responsable asignado') }}
            </option>
          </select>
        </label>
        <label class="calendar-label">Filtrar por cliente
          <select v-model="clientFilter" class="calendar-input">
            <option value="">Todos los clientes</option>
            <option v-for="[key, name] in clientChoices" :key="key" :value="key">{{ name }}</option>
          </select>
        </label>
      </div>
      <div class="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        <span v-for="ownerId in eventOwnerChoices" :key="ownerId"
          class="inline-flex items-center gap-2 text-xs text-[var(--dh-text-muted)]">
          <span class="h-2.5 w-2.5 rounded-full" :style="{backgroundColor:sellerColor(ownerId)}"></span>
          {{ calendarDirectory.find(u => u.id === ownerId)?.displayName || calendarLabels.owners[ownerId] || (ownerId===auth.userId?'Mi agenda':'Responsable asignado') }}
        </span>
      </div>
    </div>
    <div class="grid grid-cols-3 gap-2 sm:gap-3">
      <div class="min-w-0 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-2 sm:p-3">
        <p class="text-xs text-[var(--dh-text-muted)]">Compromisos pendientes</p>
        <strong class="mt-1 block text-xl">{{ pendingCount }}</strong>
      </div>
      <div class="min-w-0 rounded-xl border border-amber-500/30 bg-[var(--dh-card)] p-2 sm:p-3">
        <p class="text-xs text-[var(--dh-text-muted)]">Sin atender / vencidos</p>
        <strong class="mt-1 block text-xl text-amber-600">{{ overdueCount }}</strong>
      </div>
      <div class="min-w-0 rounded-xl border border-emerald-500/30 bg-[var(--dh-card)] p-2 sm:p-3">
        <p class="text-xs text-[var(--dh-text-muted)]">Completados</p>
        <strong class="mt-1 block text-xl text-emerald-600">{{ completedCount }}</strong>
      </div>
    </div>
    <div class="grid grid-cols-4 gap-1 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-2 sm:flex sm:flex-wrap sm:gap-2">
      <button v-for="item in [{id:'month',label:'Mes'},{id:'week',label:'Semana'},{id:'day',label:'Día'},{id:'list',label:'Lista'}]"
        :key="item.id" type="button" class="calendar-btn" :aria-pressed="mode===item.id"
        :class="mode===item.id?'bg-[var(--dh-primary)]/15 text-[var(--dh-primary)]':''"
        @click="mode=item.id as CalendarMode">{{ item.label }}</button>
      <span v-if="pending" role="status" class="ml-auto self-center text-xs text-[var(--dh-text-muted)]">Cargando agenda…</span>
    </div>
    <p v-if="error && !creationOpen" role="alert" class="rounded-xl border border-red-500/30 px-4 py-3 text-sm text-red-500">{{ error }}</p>
    <p v-if="notice" role="status" class="rounded-xl border border-emerald-500/30 px-4 py-3 text-sm text-emerald-600">{{ notice }}</p>
    <p v-if="partial" role="status" class="text-sm text-amber-500">Hay más de 1000 registros en este período; afiná las fechas para consultar el resto.</p>
    <p class="hidden text-xs text-[var(--dh-text-muted)] sm:block">Arrastrá una visita, llamada o seguimiento pendiente a otro día para reprogramarlo. También podés elegir fecha y hora desde el detalle.</p>
    <p v-if="moving" role="status" class="text-sm text-[var(--dh-primary)]">Guardando nueva fecha en CRM…</p>
    <p v-if="mode==='month'" class="text-xs text-[var(--dh-text-muted)] sm:hidden">Deslizá el calendario horizontalmente para consultar los siete días.</p>
    <div v-if="mode==='month'"
      class="w-full max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)]" data-crm-month-scroll>
      <div class="min-w-[700px] sm:min-w-0">
      <div class="grid grid-cols-7">
        <div v-for="day in visibleDays.slice(0,7)" :key="'header'+dateKey(day)"
          class="border-b border-[var(--dh-border)] p-3 text-center text-xs font-bold capitalize text-[var(--dh-text-muted)]">
          {{ day.toLocaleDateString('es-CR',{weekday:'short'}) }}
        </div>
      </div>
      <div v-for="(week, weekIndex) in monthWeeks" :key="'week-'+weekIndex"
        class="border-b border-[var(--dh-border)] last:border-b-0">
        <div class="grid grid-cols-7">
          <div v-for="day in week.days" :key="dateKey(day)"
            class="min-w-0 border-r border-[var(--dh-border)] px-1.5 pt-1.5 sm:px-2"
            :class="dropKey===dateKey(day)?'bg-[var(--dh-primary)]/15 ring-2 ring-inset ring-[var(--dh-primary)]':''"
            @dragover="onDragOver($event,day)" @dragenter.prevent="onDragOver($event,day)"
            @dragleave="dropKey=''" @drop="onDrop($event,day)">
            <button type="button" :aria-label="'Crear actividad el '+dateKey(day)"
              class="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold"
              :class="[dateKey(day)===dateKey(new Date())?'bg-[var(--dh-primary)] text-white':'hover:bg-[var(--dh-shell)]',
                day.getMonth()!==selected.getMonth()?'opacity-40':'']"
              @click="selected=day;openCreation(day)">{{ day.getDate() }}</button>
          </div>
        </div>
        <div class="relative grid grid-cols-7 gap-y-1 py-1"
          :style="{ gridTemplateRows: 'repeat(' + week.lanes + ', minmax(28px,auto))' }">
          <div v-for="(day, dayIndex) in week.days" :key="'drop-'+dateKey(day)"
            class="z-0 min-h-[28px] border-r border-[var(--dh-border)] hover:bg-[var(--dh-shell)]"
            :style="{ gridColumn: String(dayIndex+1), gridRow: '1 / span '+week.lanes }"
            :class="dropKey===dateKey(day)?'bg-[var(--dh-primary)]/15':''"
            @dragover="onDragOver($event,day)" @dragenter.prevent="onDragOver($event,day)"
            @dragleave="dropKey=''" @drop="onDrop($event,day)"
            @click="selected=day;openCreation(day)"></div>
          <button v-for="bar in week.bars" :key="bar.event.key" type="button"
            class="z-10 min-w-0 truncate border-y px-2 py-1 text-left text-[11px] font-semibold"
            :class="[eventTone(bar.event), bar.begins ? 'rounded-l-md border-l' : 'border-l-0',
              bar.finishes ? 'rounded-r-md border-r' : 'border-r-0']"
            :style="{ ...sellerEventStyle(bar.event),
              gridColumn: (bar.from+1)+' / span '+bar.span, gridRow: String(bar.lane+1) }"
            :title="bar.event.subject + ' · ' + calendarIntervalLabel(bar.event)"
            :aria-label="bar.event.subject + ' · ' + calendarIntervalLabel(bar.event)"
            :draggable="canMove(bar.event)"
            @dragstart="onDragStart($event,bar.event)" @dragend="onDragEnd" @click="openEvent(bar.event)">
            <span v-if="bar.begins">{{ bar.event.at.toLocaleTimeString('es-CR',{hour:'2-digit',minute:'2-digit'}) }} · </span>
            <span v-else>Continúa · </span>{{ bar.event.subject }}
            <span v-if="bar.finishes && bar.event.endsAt"> · Fin {{ bar.event.endsAt.toLocaleTimeString('es-CR',{hour:'2-digit',minute:'2-digit'}) }}</span>
            <span v-if="isManagerCalendar"> · {{ clientName(bar.event) }} · {{ ownerName(bar.event) }}</span>
          </button>
        </div>
        <div class="grid grid-cols-7 pb-2">
          <div v-for="(day, dayIndex) in week.days" :key="'extra-'+dateKey(day)" class="min-w-0 px-1">
            <button v-if="week.extra[dayIndex]" type="button"
              class="text-xs font-bold text-[var(--dh-primary)]"
              @click="selected=day;mode='day'">+{{ week.extra[dayIndex] }} más</button>
          </div>
        </div>
      </div>
      </div>
    </div>
    <div v-else-if="mode==='week' || mode==='day'"
      class="max-h-[680px] overflow-auto rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)]">
      <div :class="mode==='week'?'min-w-[900px]':'min-w-[300px]'">
        <div class="sticky top-0 z-20 grid border-b border-[var(--dh-border)] bg-[var(--dh-card)]"
          :style="{ gridTemplateColumns: '70px repeat(' + (mode==='week'?7:1) + ', minmax(0,1fr))' }">
          <div class="border-r border-[var(--dh-border)] p-3 text-xs font-bold text-[var(--dh-text-muted)]">Hora</div>
          <div v-for="day in visibleDays" :key="dateKey(day)"
            class="border-r border-[var(--dh-border)] p-3 text-center text-xs font-bold capitalize">
            {{ day.toLocaleDateString('es-CR',{weekday:'short',day:'numeric',month:'short'}) }}
          </div>
        </div>
        <div class="grid" :style="{ gridTemplateColumns: '70px repeat(' + (mode==='week'?7:1) + ', minmax(0,1fr))' }">
          <div>
            <div v-for="slot in timeSlots" :key="slot.label"
              class="box-border border-b border-r border-[var(--dh-border)] p-2 text-right text-[11px] tabular-nums text-[var(--dh-text-muted)]"
              :style="{ height: calendarSlotHeight + 'px' }">{{ slot.label }}</div>
          </div>
          <div v-for="day in visibleDays" :key="dateKey(day)"
            class="relative min-w-0 border-r border-[var(--dh-border)]"
            :style="{ height: calendarOfficeHeight + 'px' }">
            <div v-for="slot in timeSlots" :key="slot.label"
              class="box-border border-b border-[var(--dh-border)] p-1"
              :style="{height: calendarSlotHeight + 'px'}"
              :class="dropKey===slotDate(day,slot).toISOString()?'bg-[var(--dh-primary)]/15 ring-2 ring-inset ring-[var(--dh-primary)]':''"
              @dragover="onSlotOver($event,slotDate(day,slot))"
              @dragenter.prevent="onSlotOver($event,slotDate(day,slot))"
              @dragleave="dropKey=''" @drop="onSlotDrop($event,slotDate(day,slot))"
              @click.self="openCreation(slotDate(day,slot))"></div>
            <button v-for="block in timedBlocks(day)" :key="block.event.key" type="button"
              class="absolute left-1 right-1 z-10 overflow-hidden rounded-lg border p-1.5 text-left text-xs font-semibold shadow-sm"
              :class="eventTone(block.event)" :style="{ ...sellerEventStyle(block.event),
                top: block.top + 'px', height: block.height + 'px' }"
              :title="block.event.subject + ' · ' + calendarIntervalLabel(block.event)"
              :aria-label="block.event.subject + ' · ' + calendarIntervalLabel(block.event)"
              :draggable="canMove(block.event)"
              @dragstart="onDragStart($event,block.event)" @dragend="onDragEnd"
              @click="openEvent(block.event)">
              <span class="block truncate">{{ block.startsHere ? block.event.at.toLocaleTimeString('es-CR',{hour:'2-digit',minute:'2-digit'}) : 'Continúa' }} · {{ block.event.subject }}</span>
              <span v-if="block.height > 40" class="block text-[10px] opacity-80">
                {{ block.finishesHere && block.event.endsAt ? 'Finaliza ' + block.event.endsAt.toLocaleTimeString('es-CR',{hour:'2-digit',minute:'2-digit'}) : calendarIntervalLabel(block.event) }}
              </span>
              <span v-if="isManagerCalendar && block.height > 60" class="block truncate text-[10px] opacity-80">
                {{ clientName(block.event) }} · {{ ownerName(block.event) }}
              </span>
            </button>
          </div>
        </div>
        <div v-if="outsideOfficeHours.length" class="space-y-2 border-t border-[var(--dh-border)] p-3">
          <p class="text-xs font-bold">Eventos que empiezan fuera del horario de 07:00 a 21:00</p>
          <button v-for="item in outsideOfficeHours" :key="item.key" type="button"
            class="calendar-btn mr-2" @click="openEvent(item)">
            {{ calendarIntervalLabel(item) }} · {{ item.subject }}
          </button>
        </div>
      </div>
    </div>
    <div v-else class="space-y-3">
      <p v-if="!listDays.length" class="rounded-xl border border-dashed border-[var(--dh-border)] p-8 text-center text-sm text-[var(--dh-text-muted)]">Sin actividades programadas en este período.</p>
      <section v-for="item in listDays" :key="dateKey(item.day)" class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
        <h3 class="mb-3 text-sm font-extrabold capitalize">{{ item.day.toLocaleDateString('es-CR',{weekday:'long',day:'numeric',month:'long'}) }}</h3>
        <button v-for="event in item.events" :key="event.key" type="button" @click="openEvent(event)"
          class="mb-2 flex w-full items-center gap-3 rounded-lg border p-3 text-left last:mb-0" :class="eventTone(event)" :style="sellerEventStyle(event)">
          <Clock3 class="h-4 w-4 shrink-0" />
          <span class="min-w-0 flex-1"><strong class="block truncate text-sm">{{ event.subject }}</strong>
            <span class="text-xs text-[var(--dh-text-muted)]">
              {{ labelFor(event) }} · {{ statusLabel(effectiveStatus(event)) }} · {{ clientName(event) }} · {{ ownerName(event) }}
            </span>
          </span>
          <span class="text-xs tabular-nums">{{ event.at.toLocaleTimeString('es-CR',{hour:'2-digit',minute:'2-digit'}) }}</span>
        </button>
      </section>
    </div>
    </template>
    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
        <div>
          <p class="text-xs font-bold uppercase tracking-wide text-[var(--dh-primary)]">Historial comercial</p>
          <h2 class="mt-1 text-xl font-extrabold">Bitácora comercial</h2>
          <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Gestiones realizadas, sin citas ni recordatorios. Conserva contactos, notas y documentos.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="calendar-btn" :disabled="pending" @click="load"><RefreshCw class="h-4 w-4" /> Actualizar</button>
          <button v-if="can('crm.activity.create') && !inlineLogCreation" type="button" class="calendar-btn calendar-primary" @click="openCreation()">
            <Plus class="h-4 w-4" /> Registrar gestión
          </button>
        </div>
      </div>
    </template>
    <component :is="inlineLogCreation ? 'section' : DhModal"
      v-if="!inlineLogCreation || creationOpen"
      v-bind="inlineLogCreation
        ? { class: 'rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4', 'aria-label': 'Registrar gestión' }
        : { open: creationOpen, title: creatingReminder ? 'Nueva actividad comercial' : 'Nueva bitácora comercial', size: 'lg', surface: 'solid' }"
      @close="creationOpen=false">
      <div class="space-y-4">
      <h3 v-if="inlineLogCreation" class="text-base font-bold">Nueva gestión</h3>
      <p v-if="inlineLogCreation && notice" role="status" class="rounded-xl border border-emerald-500/30 p-3 text-sm text-emerald-600">{{ notice }}</p>
      <div v-if="!inlineLogCreation" class="grid grid-cols-2 gap-2 rounded-xl border border-[var(--dh-border)] p-2" data-crm-calendar-activity-mode>
        <button type="button" class="calendar-btn calendar-mode-choice" :class="[{ 'calendar-primary': !creatingReminder }, view !== 'agenda' ? 'col-span-2' : '']"
          :disabled="saving || Boolean(pendingDocumentRecord) || !can('crm.activity.create')"
          @click="setReminderMode(false)">Registrar en bitácora</button>
        <button v-if="view === 'agenda'" type="button" class="calendar-btn calendar-mode-choice" :class="{ 'calendar-primary': creatingReminder }"
          :disabled="saving || Boolean(pendingDocumentRecord)"
          @click="setReminderMode(true)">Crear recordatorio</button>
      </div>
      <p v-if="!creatingReminder" class="text-xs text-[var(--dh-text-muted)]">Registrá una cotización enviada, una solicitud del cliente, la entrega de documentos u otra gestión. Se guardará completada sin cita. Podés convertir acuerdos específicos en tareas con fecha y avisos, sin agendar esta gestión.</p>
      <p v-else class="text-xs text-[var(--dh-text-muted)]">Definí cuándo realizar la actividad y sus recordatorios. Las actividades pasadas se guardan completadas sin avisos retroactivos.</p>
      <div v-if="activityTypesLoading" role="status" class="text-xs text-[var(--dh-text-muted)]">Consultando tipos de actividades en Config…</div>
      <div v-if="activityTypesError" role="alert" class="rounded-xl border border-amber-500/40 p-3 text-xs text-amber-600">
        {{ activityTypesError }}
        <button type="button" class="ml-2 font-bold underline" @click="loadConfiguredActivityTypes">Reintentar consulta</button>
      </div>
      <form id="crm-agenda-create-form" class="grid gap-4 sm:grid-cols-2" @submit.prevent="create">
        <p v-if="calendarDraft.status.value !== 'idle'" role="status" class="sm:col-span-2 text-xs text-[var(--dh-text-muted)]">
          {{ calendarDraft.status.value === 'restored' ? 'Se recuperó tu actividad pendiente.' :
            calendarDraft.status.value === 'saved' ? 'Actividad guardada como borrador en este navegador.' :
            'No se pudo conservar el borrador local.' }}
        </p>
        <p v-if="draftHadAttachments" role="alert" class="sm:col-span-2 text-xs text-amber-600">
          Volvé a seleccionar los documentos adjuntos: el navegador no permite restaurar archivos después de cerrar la página.
        </p>
        <label class="calendar-label">Tipo de actividad
          <select v-model="editor.type" class="calendar-input" required>
            <option v-if="!selectableActivityTypes.some(item => item.value === editor.type)" :value="editor.type" disabled>Seleccionar tipo disponible</option>
            <option v-for="item in selectableActivityTypes" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </label>
        <label class="calendar-label">Asunto o motivo
          <input v-model.trim="editor.subject" class="calendar-input" required maxlength="250" placeholder="Ej. Visita de seguimiento comercial" />
        </label>
        <div v-if="!scopedRecord" class="sm:col-span-2 space-y-2">
          <label class="calendar-label">Cliente o prospecto
            <div class="flex gap-2">
              <input v-model.trim="subjectQuery" type="search" class="calendar-input min-w-0 flex-1"
                placeholder="Buscar cliente o prospecto por nombre..." @keyup.enter.prevent="searchSubjects" />
              <button type="button" class="calendar-btn" :disabled="subjectBusy" @click="searchSubjects">
                <Search class="h-4 w-4" /> {{ subjectBusy ? 'Buscando…' : 'Buscar' }}
              </button>
            </div>
          </label>
          <select v-model="selectedSubject" class="calendar-input" required aria-label="Seleccionar cliente o prospecto">
            <option value="" disabled>Seleccionar cliente o prospecto</option>
            <optgroup v-if="accounts.length" label="Clientes">
              <option v-for="item in accounts" :key="'account:'+item.id" :value="'account:'+item.id">
                {{ item.displayName || item.legalName }}
              </option>
            </optgroup>
            <optgroup v-if="leads.length" label="Prospectos">
              <option v-for="item in leads" :key="'lead:'+item.id" :value="'lead:'+item.id">
                {{ item.companyName || item.name }}
              </option>
            </optgroup>
          </select>
          <p v-if="subjectError || (leadSearchError && !accounts.length && !leads.length)"
            role="alert" class="text-xs text-amber-600">
            {{ subjectError || leadSearchError }}
          </p>
        </div>
        <div v-if="scopedLead" class="sm:col-span-2 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-shell)] p-3 text-xs">
          Prospecto: <strong>{{ leadName || selectedLead?.name || 'Prospecto actual' }}</strong>. 
        </div>
        <DhMultiSelect v-if="editor.accountId && editor.type!=='FOLLOWUP' && can('crm.contact.read')"
          v-model="selectedContactIds" class="sm:col-span-2"
          label="Personas involucradas · contactos de la cuenta"
          :options="contactChoices" placeholder="Seleccionar contactos"
          search-placeholder="Buscar contactos de esta cuenta..."
          empty-text="No hay contactos disponibles en esta cuenta." />
        <label class="calendar-label">Responsable
          <select v-model="editor.ownerId" class="calendar-input" required>
            <option v-for="owner in assignees" :key="owner" :value="owner">
              {{ assigneeLabel(owner) }}
            </option>
          </select>
        </label>
        <p v-if="canAssignOtherSellers && sellerLoading" class="text-xs text-[var(--dh-text-muted)] sm:col-span-2">Cargando responsables disponibles…</p>
        <p v-if="canAssignOtherSellers && sellerError" role="status" class="text-xs text-amber-600 sm:col-span-2">{{ sellerError }}</p>
        <p v-if="!assignees.length && !sellerLoading" role="alert" class="text-xs text-amber-600 sm:col-span-2">No hay responsables activos con los scopes requeridos para esta actividad.</p>
        <section v-if="creatingReminder" class="sm:col-span-2 space-y-2 rounded-xl border border-[var(--dh-border)] p-3" data-crm-internal-invitees>
          <div>
            <p class="text-sm font-bold">Invitar usuarios internos</p>
            <p class="text-xs text-[var(--dh-text-muted)]">Agregá asistentes o compañeros. La misma actividad aparecerá en sus agendas y cada uno recibirá avisos por sistema y correo.</p>
          </div>
          <div class="flex gap-2">
            <input v-model.trim="inviteeQuery" type="search" class="calendar-input min-w-0 flex-1"
              placeholder="Buscar asistentes o usuarios por nombre…" @keyup.enter.prevent="searchInvitees" />
            <button type="button" class="calendar-btn" :disabled="inviteesBusy" @click="searchInvitees">
              <Search class="h-4 w-4" /> {{ inviteesBusy ? 'Buscando…' : 'Buscar' }}
            </button>
          </div>
          <DhMultiSelect v-model="selectedInviteeIds" label="Usuarios invitados"
            :options="inviteeChoices" placeholder="Seleccionar uno o varios usuarios"
            search-placeholder="Buscar personas disponibles…" empty-text="No hay usuarios disponibles. Buscá por nombre." />
          <p v-if="inviteesError" role="alert" class="text-xs text-amber-600">{{ inviteesError }}</p>
          <p v-if="selectedInviteeIds.includes(editor.ownerId)" class="text-xs text-[var(--dh-text-muted)]">El responsable principal ya está incluido en esta actividad.</p>
        </section>
        <label v-if="creatingReminder" class="calendar-label">Inicio
          <input v-model="editor.start" type="datetime-local" class="calendar-input" required
            @input="userEditedStart=true" />
        </label>
        <p v-if="historicalActivityDraft" class="sm:col-span-2 rounded-lg border border-[var(--dh-border)] p-3 text-xs">Esta actividad ya ocurrió: se guardará como completada, conservando la fecha ingresada y sin crear recordatorios atrasados.</p>
        <label v-if="creatingReminder" class="calendar-label">Finalización
          <input v-model="editor.end" type="datetime-local" class="calendar-input" required />
        </label>
        <div v-if="editor.type === 'VISIT'" class="sm:col-span-2">
          <CrmVisitMapPicker :model-value="{ address: editor.location, latitude: editor.locationLatitude, longitude: editor.locationLongitude }"
            :account-id="editor.accountId" :lead-id="editor.leadId"
            @update:model-value="applyVisitLocation" />
        </div>
        <label v-else-if="editor.type!=='FOLLOWUP'" class="calendar-label">Lugar o enlace
          <input v-model="editor.location" class="calendar-input" maxlength="500" placeholder="Oficina, cliente o videollamada" />
        </label>
        <label v-if="creatingReminder" class="calendar-label">Recordar
          <select v-model.number="editor.reminderMinutes" class="calendar-input">
            <option v-for="item in reminderOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </label>
        <div v-if="creatingReminder" class="calendar-label">
          Canal obligatorio
          <p class="calendar-input flex items-center text-sm">Sistema y correo electrónico</p>
        </div>
        <div v-if="creatingReminder && editor.type!=='FOLLOWUP'"
          class="sm:col-span-2 grid gap-4 rounded-xl border border-[var(--dh-border)] p-3 sm:grid-cols-2">
          <label class="calendar-label">¿Cada cuánto repetir esta actividad?
            <select v-model.number="editor.repeatEveryDays" class="calendar-input">
              <option v-for="item in activityRepeatOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label class="calendar-label">¿Cada cuánto volver a recordar?
            <select v-model.number="editor.reminderRepeatMinutes" class="calendar-input">
              <option v-for="item in reminderRepeatOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <p class="sm:col-span-2 text-xs text-[var(--dh-text-muted)]">
            El primer aviso llega antes según «Recordar»; siempre habrá otro al inicio.
            Los avisos adicionales se repiten desde el inicio hasta completar o cancelar la actividad.
          </p>
        </div>
        <template v-if="editor.type!=='FOLLOWUP'">
          <p v-if="editor.accountId && !can('crm.contact.read')" class="sm:col-span-2 text-xs text-amber-600">Necesitás permiso de lectura de contactos para seleccionar participantes.</p>
          <label class="calendar-label sm:col-span-2">{{ creatingReminder ? 'Minuta de la actividad' : 'Detalle de la gestión / bitácora' }}
            <textarea v-model="editor.minutes" rows="9" maxlength="20000"
              class="calendar-input min-h-48 resize-y"
               :placeholder="inlineLogCreation ? 'Escribí aquí la gestión realizada con el cliente o prospecto…' : 'Escribí la minuta completa: asistentes, temas tratados, decisiones y próximos pasos.'" />
          </label>
          <label class="calendar-label sm:col-span-2">Acuerdos alcanzados
            <textarea v-model.trim="editor.agreements" class="calendar-input min-h-24" maxlength="6000" placeholder="Resumen de acuerdos de la llamada, visita, correo o reunión" />
          </label>
          <div v-if="agreementDrafts.length" class="sm:col-span-2 rounded-xl border border-[var(--dh-border)] p-3">
            <p class="text-sm font-bold">{{ creatingReminder ? 'Compromisos detectados' : 'Recordatorios desde acuerdos' }} ({{ agreementDrafts.length }})</p>
            <p class="mb-3 text-xs text-[var(--dh-text-muted)]">
              {{ creatingReminder ? 'Revisá cada compromiso antes de guardar.' : 'Cada acuerdo con fecha y hora futura crea automáticamente un recordatorio vinculado a esta bitácora. Sin fecha futura permanece como nota.' }}
              Cuando no se indicó hora, se propone 09:00 (o la siguiente franja disponible si hoy ya pasó), editable.
            </p>
            <div v-for="(item, index) in agreementDrafts" :key="item.key"
              class="mb-3 grid gap-2 rounded-lg border border-[var(--dh-border)] p-2 last:mb-0 sm:grid-cols-[1fr_210px]">
              <label class="calendar-label">Acuerdo {{ index + 1 }}
                <input v-model.trim="item.title" class="calendar-input" maxlength="250"
                  :required="creatingReminder || Boolean(item.dueLocal)" />
              </label>
              <label class="calendar-label">Fecha límite
                <input v-model="item.dueLocal" type="datetime-local" class="calendar-input"
                  :required="creatingReminder" />
              </label>
              <div v-if="creatingReminder" class="sm:col-span-2 flex justify-end">
                <button type="button" class="inline-flex items-center gap-1 rounded-lg border border-[var(--dh-border)] px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--dh-surface-hover)]"
                  :aria-label="'Quitar compromiso de la lista: ' + item.title" @click="removeAgreementDraft(item.key)">
                  <X class="h-3.5 w-3.5" aria-hidden="true" /> Quitar de la lista
                </button>
              </div>
              <p v-if="creatingReminder && !item.dueLocal" class="text-xs text-amber-600 sm:col-span-2">
                No se detectó una fecha. Seleccioná cuándo debe cumplirse este acuerdo.
              </p>
              <p v-else-if="item.dueLocal && new Date(item.dueLocal).getTime() <= Date.now()" class="text-xs text-amber-600 sm:col-span-2">
                La fecha ya pasó: este acuerdo quedará como nota hasta que asignés una fecha futura.
              </p>
              <p v-else-if="!creatingReminder && !item.dueLocal" class="text-xs text-[var(--dh-text-muted)] sm:col-span-2">
                Sin fecha: este acuerdo se conservará como nota, sin recordatorio.
              </p>
              <p v-else-if="!item.hasExplicitTime" class="text-xs text-[var(--dh-text-muted)] sm:col-span-2">
                Hora sugerida, no confirmada por el cliente.
              </p>
            </div>
          </div>
          <div v-if="creatingReminder && omittedAgreementKeys.length" class="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--dh-border)] p-2 text-xs">
            <span>Los compromisos quitados no se programarán. El texto se conserva en «Acuerdos alcanzados».</span>
            <button type="button" class="font-semibold underline" @click="restoreAgreementDrafts">Restaurar compromisos</button>
          </div>
          <label v-if="!creatingReminder && agreementTasksToSave.length" class="calendar-label sm:col-span-2">Avisar antes del vencimiento de las tareas
            <select v-model.number="editor.reminderMinutes" class="calendar-input">
              <option v-for="item in reminderOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
            <span class="text-xs font-normal">Cada tarea avisará por sistema y correo. La bitácora no crea recordatorios propios.</span>
          </label>
          <label v-if="creatingReminder" class="calendar-label sm:col-span-2">Próximo compromiso
            <input v-model.trim="editor.nextCommitment" class="calendar-input" maxlength="250" placeholder="Ej. Enviar propuesta y confirmar recepción" />
          </label>
          <label v-if="creatingReminder && editor.nextCommitment" class="calendar-label sm:col-span-2">Fecha límite del compromiso
            <input v-model="editor.commitmentDue" type="datetime-local" class="calendar-input" required />
          </label>
          <p v-if="creatingReminder" class="sm:col-span-2 text-xs text-[var(--dh-text-muted)]">
            Cada acuerdo con fecha confirmada se registra por separado en el calendario del cliente y del vendedor.
            El campo «Próximo compromiso» permite agregar una tarea adicional, independiente de los acuerdos.
            Los pendientes vencidos activan recordatorios por sistema y correo y su escalamiento a jmesen.
          </p>
        </template>
        <div class="sm:col-span-2 space-y-2 rounded-xl border border-[var(--dh-border)] p-3">
          <CrmFileDropzone v-model="attachedDocuments" :disabled="saving || !can('storage.files.create')"
            label="Documentos de la actividad (opcional)" />
          <p class="text-xs text-[var(--dh-text-muted)]">Se guardarán vinculados a la actividad o seguimiento. Sin límite de cantidad; máximo 100 MB por archivo.</p>
          <p v-if="!can('storage.files.create')" class="text-xs text-amber-600">Necesitás storage.files.create para adjuntar.</p>
          <p v-if="pendingDocumentRecord" class="text-xs text-amber-600">El registro ya está guardado; reintentá para adjuntar los archivos pendientes sin duplicarlo.</p>
        </div>
        <p v-if="creatingReminder" class="sm:col-span-2 text-xs text-[var(--dh-text-muted)]">
          Los avisos de actividades futuras se activan al guardar. Si ya pasó la hora del recordatorio anticipado,
          se enviará al procesarse la actividad guardada, siempre que el inicio no haya vencido.
        </p>
        <div v-if="inlineLogCreation" class="sm:col-span-2 space-y-2" data-crm-inline-log-actions>
          <p v-if="inlineLogCreation && error" role="alert" class="text-xs font-semibold text-red-500">{{ error }}</p>
          <div class="flex flex-wrap justify-end">
            <button type="submit" class="calendar-btn calendar-primary calendar-create-submit"
              :disabled="saving || activityTypesLoading || !editor.ownerId || !selectableActivityTypes.some(item => item.value === editor.type)">
              {{ saving ? 'Guardando…' : 'Guardar en bitácora' }}
            </button>
          </div>
        </div>
      </form>
      </div>
      <template #footer>
        <div v-if="!inlineLogCreation" class="w-full space-y-2">
          <p v-if="error" role="alert" class="text-xs font-semibold text-red-500">{{ error }}</p>
          <div class="grid w-full grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end" data-crm-calendar-create-actions>
            <button type="button" class="calendar-btn" @click="creationOpen=false">Cancelar</button>
            <button type="submit" form="crm-agenda-create-form" class="calendar-btn calendar-primary calendar-create-submit"
              :disabled="saving || activityTypesLoading || !editor.ownerId || !selectableActivityTypes.some(item => item.value === editor.type)">
              {{ saving ? 'Guardando…' : !creatingReminder ? 'Guardar en bitácora' : historicalActivityDraft ? 'Registrar actividad realizada' : 'Guardar actividad y activar avisos' }}
            </button>
          </div>
        </div>
      </template>
    </component>
    <template v-if="view === 'log'">
      <div class="grid gap-3 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:grid-cols-2 xl:grid-cols-4">
        <label class="calendar-label">Desde
          <input v-model="logFrom" type="date" class="calendar-input" aria-label="Bitácora desde" />
        </label>
        <label class="calendar-label">Hasta
          <input v-model="logTo" type="date" class="calendar-input" aria-label="Bitácora hasta" />
        </label>
        <label class="calendar-label">Tipo de gestión
          <select v-model="logType" class="calendar-input">
            <option value="">Todos los tipos</option>
            <option v-for="item in bitacoraTypeChoices" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </label>
        <label class="calendar-label">Responsable
          <select v-model="ownerFilter" class="calendar-input" :disabled="!canSeeAllLogOwners">
            <option value="">{{ canSeeAllLogOwners ? 'Todos los responsables' : 'Mis registros' }}</option>
            <option v-for="ownerId in ownerChoices" :key="ownerId" :value="ownerId">
              {{ calendarDirectory.find(x => x.id === ownerId)?.displayName || calendarLabels.owners[ownerId] || ownerId }}
            </option>
          </select>
        </label>
      </div>
      <div v-if="!scopedRecord" class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
        <div class="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <label class="calendar-label">Buscar cliente o prospecto
            <input v-model="logClientQuery" type="search" class="calendar-input"
              placeholder="Nombre del cliente o prospecto…" @keyup.enter.prevent="searchLogClients" />
          </label>
          <button type="button" class="calendar-btn" :disabled="logClientLoading" @click="searchLogClients">
            {{ logClientLoading ? 'Buscando…' : 'Buscar clientes' }}
          </button>
          <label class="calendar-label">Filtrar notas por cliente
            <select v-model="logClientSelection" class="calendar-input">
              <option value="">Todos los clientes y prospectos</option>
              <option v-for="item in logClientOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
        </div>
        <p v-if="logClientError" class="mt-2 text-xs text-[var(--dh-text-muted)]" role="status">{{ logClientError }}</p>
      </div>
      <p v-if="logFrom && logTo && logFrom > logTo" role="alert" class="text-sm text-amber-600">La fecha inicial debe ser anterior a la final.</p>
      <p v-if="pending" role="status" class="text-sm text-[var(--dh-text-muted)]">Consultando bitácora…</p>
      <p v-if="error && !creationOpen" role="alert" class="rounded-xl border border-red-500/30 p-3 text-sm text-red-500">{{ error }}</p>
      <p v-if="notice && !inlineLogCreation" role="status" class="rounded-xl border border-emerald-500/30 p-3 text-sm text-emerald-600">{{ notice }}</p>
      <div class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
        <div class="mb-3 flex items-center justify-between gap-2">
          <strong class="text-sm">Registros completados ({{ logTotal }})</strong>
          <span class="text-xs text-[var(--dh-text-muted)]">Página {{ logPage }}</span>
        </div>
        <p v-if="!pending && !logRows.length" class="rounded-xl border border-dashed border-[var(--dh-border)] p-6 text-sm text-[var(--dh-text-muted)]">
          No hay gestiones registradas con estos filtros.
        </p>
        <div class="grid gap-3 lg:grid-cols-2" data-crm-commercial-notes>
          <article v-for="event in logRows" :key="event.key"
            class="flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-shell)] p-4 shadow-sm">
            <div class="flex items-start gap-3">
              <span class="rounded-xl bg-[var(--dh-primary)]/10 p-2 text-[var(--dh-primary)]"><NotebookPen class="h-5 w-5" /></span>
              <div class="min-w-0 flex-1">
                <span class="text-[11px] font-semibold uppercase tracking-wide text-[var(--dh-text-muted)]">
                  {{ event.scheduled ? 'Gestión realizada' : 'Nota de bitácora' }} · {{ labelFor(event) }}
                </span>
                <h3 class="mt-1 break-words text-base font-extrabold">{{ event.subject }}</h3>
              </div>
            </div>
            <p class="line-clamp-5 min-h-8 whitespace-pre-wrap break-words text-sm text-[var(--dh-text)]">
              {{ event.notes || 'Sin descripción adicional. Abrí el detalle para revisar el registro y sus documentos.' }}
            </p>
            <div class="mt-auto space-y-1 border-t border-[var(--dh-border)] pt-3 text-xs text-[var(--dh-text-muted)]">
              <p v-if="!scopedRecord" class="font-semibold text-[var(--dh-text)]">{{ clientName(event) }}</p>
              <p>{{ ownerName(event) }} · {{ event.at.toLocaleString('es-CR') }}</p>
            </div>
            <button type="button" class="calendar-btn self-start" @click="detail(event)">Abrir nota y documentos</button>
          </article>
        </div>
        <div v-if="logTotal > logPageSize" class="mt-4 flex items-center justify-end gap-2">
          <button type="button" class="calendar-btn" :disabled="pending || logPage<=1" @click="logPage--">Anterior</button>
          <span class="text-xs text-[var(--dh-text-muted)]">{{ logPage }} / {{ Math.max(1, Math.ceil(logTotal / logPageSize)) }}</span>
          <button type="button" class="calendar-btn" :disabled="pending || logPage * logPageSize >= logTotal" @click="logPage++">Siguiente</button>
        </div>
      </div>
    </template>
    <DhModal :open="Boolean(active)" title="Detalle de actividad comercial" size="lg" @close="active=null">
      <div v-if="active" class="space-y-3">
      <div class="flex justify-between gap-3">
        <div><h3 class="font-extrabold">{{ active.subject }}</h3>
          <p class="mt-1 text-sm text-[var(--dh-text-muted)]">{{ labelFor(active) }} · {{ statusLabel(effectiveStatus(active)) }} · {{ active.at.toLocaleString('es-CR') }}</p>
          <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Cliente: {{ clientName(active) }} · Responsable: {{ ownerName(active) }}</p>
          <p v-if="active.scheduled" class="mt-1 text-xs text-[var(--dh-text-muted)]">
            Recordatorios: 24 horas y 1 hora antes, {{ active.reminderLeadMinutes ?? 60 }} minutos antes y al inicio.
            {{ active.reminderRepeatMinutes ? reminderRepeatLabel(active.reminderRepeatMinutes) + ' mientras esté pendiente.' : 'Cada 24 horas si vence.' }}
            Sistema y correo electrónico.
          </p>
          <p v-else class="mt-1 text-xs text-[var(--dh-text-muted)]">Registro en bitácora · Sin recordatorios.</p>
          <p v-if="active.source==='activity' && active.scheduled" class="mt-1 text-xs text-[var(--dh-text-muted)]">
            Repetición de actividad: {{ activityRepeatLabel(active.repeatEveryDays) }}.
          </p>
        </div>
        <button type="button" aria-label="Cerrar detalle" @click="active=null"><X class="h-4 w-4" /></button>
      </div>
      <div v-if="active.source==='followup' && (active.ownerId===auth.userId || canManageAcrossUsers)"
        class="space-y-2 rounded-xl border border-[var(--dh-border)] p-3">
        <p class="text-sm font-semibold">Usuarios invitados</p>
        <div class="flex gap-2">
          <input v-model.trim="inviteeQuery" class="calendar-input min-w-0 flex-1"
            placeholder="Buscar asistentes…" @keyup.enter.prevent="searchInvitees" />
          <button type="button" class="calendar-btn" @click="searchInvitees" :disabled="inviteesBusy">Buscar</button>
        </div>
        <DhMultiSelect v-model="detailInviteeIds" label="Usuarios internos"
          :options="detailInviteeChoices"
          placeholder="Seleccionar invitadas" search-placeholder="Buscar…" empty-text="Buscá usuarios activos." />
        <div v-if="detailInviteesLoadError" role="alert" class="text-xs text-amber-600">
          {{ detailInviteesLoadError }}
        </div>
        <p v-if="detailInviteesReady" role="status" class="text-xs text-[var(--dh-text-muted)]">
          {{ detailInviteeIds.length }} invitados guardados en CRM
        </p>
        <div v-if="error" role="alert" class="text-xs text-amber-600">{{ error }}</div>
        <button type="button" class="calendar-btn calendar-primary"
          :disabled="detailInviteesBusy || !detailInviteesReady"
          @click="saveDetailInvitees">Actualizar invitados</button>
      </div>
      <div v-if="canMove(active)" class="mt-3 flex flex-wrap items-end gap-2">
        <label class="calendar-label">Cambiar fecha y hora
          <input v-model="moveAt" class="calendar-input" type="datetime-local" />
        </label>
        <button type="button" class="calendar-btn calendar-primary" :disabled="moving || !moveAt"
          @click="applyManualMove">Reprogramar</button>
      </div>
      <div class="mt-3 flex flex-wrap gap-2">
        <button type="button" class="calendar-btn" @click="detail(active)">Abrir y gestionar actividad</button>
        <button v-if="active.accountId" type="button" class="calendar-btn"
          @click="router.push('/crm/accounts/'+encodeURIComponent(active.accountId))">Volver a la cuenta</button>
      </div>
      </div>
    </DhModal>

  </section>
</template>

<style scoped>
.calendar-btn{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;white-space:nowrap;border:1px solid var(--dh-border);border-radius:.7rem;padding:.6rem .8rem;font-size:.8rem;font-weight:750;min-height:38px;transition:background .15s}
.calendar-btn:hover:not(:disabled){background:var(--dh-card-hover)}
.calendar-btn:disabled{opacity:.55}
.calendar-mode-choice{min-width:0;min-height:44px;white-space:normal;overflow-wrap:anywhere;text-align:center}
.calendar-create-submit{min-width:0;white-space:normal;overflow-wrap:anywhere}
.calendar-primary{background:var(--dh-primary);border-color:var(--dh-primary);color:white}
.calendar-primary:hover:not(:disabled){filter:brightness(1.12);background:var(--dh-primary)}
.calendar-label{display:flex;flex-direction:column;gap:.4rem;font-size:.75rem;font-weight:700;color:var(--dh-text-muted)}
.calendar-input{width:100%;min-width:0;border:1px solid var(--dh-border);border-radius:.7rem;padding:.7rem .8rem;color:var(--dh-text);background:var(--dh-input);font-size:.85rem}
.calendar-input:focus{outline:2px solid var(--dh-primary);outline-offset:1px}
</style>
