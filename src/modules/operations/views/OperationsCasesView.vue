<script setup lang="ts">
import { useToastStore, toastText } from '@/core/stores/toastStore'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { FolderOpen, RefreshCw, Plus, ArrowUpRight, Clock, Ban, ChevronDown, ChevronUp } from 'lucide-vue-next'
import { DhBadge, DhButton, DhSelect, DhInput, DhTextarea, DhMultiSelect } from '@/shared/components/atoms'
import { DhCard, DhDataTable, DhPagination, DhSearchInput, type DhTableColumn } from '@/shared/components/molecules'
import { DhDrawer, DhPageHeader, DhModal } from '@/shared/components/organisms'
import { useAuthStore } from '@/core/stores/authStore'
import { ApiError } from '@/core/api/apiErrorHandler'
import { OPERATIONS_SCOPES } from '@/core/auth/scopes'
import { crmPath, crmRequest } from '@/modules/crm/services/crmApi'
import { operationsApi, readOperationsCaseSnapshot, type OperationsCaseRow, type OperationsCaseDetail, type OperationsCaseWorkspace, type OperationsCollaboration, type CrmAccountOption, type OperationsStatusDefinition } from '../services/operationsApi'
import { caseDateRanges, scheduleDateRanges, formatScheduleDate } from '../utils/caseCreationDates'
import { formatCaseLastUpdate } from '../utils/caseLastUpdate'
import { useOperationsCaseRealtime, useOperationsDashboardRealtime } from '../composables/useOperationsCaseRealtime'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { effectiveOperationsStatus, operationsStageState, operationsLabel, operationalStatusOptions, workspaceResponsibility, quickSummaryEquipment, latestQuickSummaryEntry } from '../utils/caseOverview'

import { mergeCommercialOpening, useCommercialLabels, sameRevisionCommercialData, readable } from '../utils/commercialPresentation'

const toast = useToastStore()

const route = useRoute()
const { openingField, serviceLabels } = useCommercialLabels()
const supplemental = ref<Record<string, unknown>>({})
const auth = useAuthStore()
const canCreate = computed(() => auth.hasScope('operations.case.create') && (auth.hasScope(OPERATIONS_SCOPES.granular.aperturesViewCreateContext) || auth.hasRole('SuperAdmin')))
const canConfigureIdtra = computed(() => ['SuperAdmin', 'SuperUsuario', 'SuperUser'].some(role => auth.hasRole(role)))
const sequenceOpen = ref(false)
const sequenceKind = ref<'IDTRA' | 'GCF'>('IDTRA')
const gcfYear = ref(new Date().getFullYear().toString())
const confirmedYear = ref<number | null>(null)
const sequenceLabel = computed(() => sequenceKind.value === 'GCF' ? 'GCF' : 'IDTRA')
const displaySequence = (number: number) => sequenceKind.value === 'GCF'
  ? `GCF-${confirmedYear.value ?? gcfYear.value}-${String(number).padStart(4, '0')}` : `IDTRA${number}`
function selectSequence(value: unknown) {
  sequenceKind.value = value === 'GCF' ? 'GCF' : 'IDTRA'
  void openSequence()
}
const sequenceBusy = ref(false)
const sequenceCurrent = ref<number | null>(null)
const sequenceNext = ref('')
const sequenceReason = ref('')
const sequenceError = ref('')
const sequenceSuccess = ref('')
const validSequence = computed(() => sequenceCurrent.value !== null
  && /^[0-9]+$/.test(sequenceNext.value)
  && Number.isSafeInteger(Number(sequenceNext.value))
  && Number(sequenceNext.value) >= sequenceCurrent.value
  && Number(sequenceNext.value) <= 999999999999
  && (sequenceKind.value === 'IDTRA' || confirmedYear.value === Number(gcfYear.value))
  && sequenceReason.value.trim().length >= 3
  && sequenceReason.value.trim().length <= 500)
async function openSequence() {
  if (!canConfigureIdtra.value) return
  sequenceOpen.value = true
  sequenceBusy.value = true
  sequenceError.value = ''
  sequenceSuccess.value = ''
  sequenceCurrent.value = null
  sequenceNext.value = ''
  sequenceReason.value = ''
  try {
    const result = sequenceKind.value === 'GCF'
      ? await operationsApi.gcfSequence(Number(gcfYear.value)) : await operationsApi.idtraSequence()
    confirmedYear.value = sequenceKind.value === 'GCF' ? Number(gcfYear.value) : null
    sequenceCurrent.value = result.nextNumber
    sequenceNext.value = String(result.nextNumber)
  } catch { sequenceError.value = 'No se pudo consultar el consecutivo. Verifique Operations.' }
  finally { sequenceBusy.value = false }
}
async function saveSequence() {
  if (!canConfigureIdtra.value || !validSequence.value || sequenceBusy.value || sequenceCurrent.value === null) return
  sequenceBusy.value = true
  sequenceError.value = ''
  sequenceSuccess.value = ''
  try {
    const result = sequenceKind.value === 'GCF'
      ? await operationsApi.configureGcfSequence(Number(gcfYear.value), Number(sequenceNext.value), sequenceCurrent.value, sequenceReason.value.trim())
      : await operationsApi.configureIdtraSequence(Number(sequenceNext.value), sequenceCurrent.value, sequenceReason.value.trim())
    sequenceCurrent.value = result.nextNumber
    sequenceNext.value = String(result.nextNumber)
    sequenceReason.value = ''
    toast.success(toastText('actions.sequenceSaved'))
    sequenceSuccess.value = 'Próximo ' + sequenceLabel.value + ' confirmado por Operations.'
  } catch (cause) { toast.backendError(cause, undefined, toastText('actions.sequenceFailed')); sequenceError.value = 'No se guardó el consecutivo. Es posible que se haya creado un trámite o que otro administrador lo haya cambiado. Consulte el valor actual.' }
  finally { sequenceBusy.value = false }
}
const page = ref(1)
const total = ref(0)
const rows = ref<OperationsCaseRow[]>([])
const selected = ref<OperationsCaseDetail | null>(null)
const selectedWorkspace = ref<OperationsCaseWorkspace | null>(null)
const selectedCollaboration = ref<OperationsCollaboration | null>(null)
const canReadCollaboration = computed(() => auth.hasScope(OPERATIONS_SCOPES.granular.collaborationView) || auth.hasRole('SuperAdmin'))
const collaborationSnapshot = computed(() => canReadCollaboration.value && selectedCollaboration.value?.caseId === selectedCaseId.value
  ? selectedCollaboration.value : null)
const customerStatus = computed(() => collaborationSnapshot.value?.customerStatus)
const latestStatus = computed(() => latestQuickSummaryEntry(customerStatus.value?.history || [], row => row.occurredAtUtc))
const latestInternalNote = computed(() => latestQuickSummaryEntry(collaborationSnapshot.value?.notes || [], row => row.createdAtUtc))
const canShowInternalLog = computed(() => !!collaborationSnapshot.value &&
  (collaborationSnapshot.value.canReadInternalLog || !!latestInternalNote.value))
function annotationAuthor(id: string | null) {
  return id ? collaborationSnapshot.value?.people[id] || 'Autor pendiente de consulta' : 'Sin registro'
}
function readCollaboration(id: string) {
  return canReadCollaboration.value ? operationsApi.collaboration(id).catch(() => null) : Promise.resolve(null)
}
const cancelTarget = ref<OperationsCaseDetail | null>(null)
const cancelReason = ref('')
const cancelBusy = ref(false)
const cancelError = ref('')
const canCancel = computed(() => !!selected.value && selected.value.status !== 'CANCELLED' &&
  (['SuperAdmin','SuperUsuario','SuperUser'].some(role => auth.hasRole(role)) ||
    auth.hasScope(OPERATIONS_SCOPES.cases.cancel) &&
    ['Jefe Operaciones','Jefe de Operaciones','Supervisor Operaciones','Supervisor Operativo'].some(role => auth.hasRole(role))))
function openCancellation() {
  if (!canCancel.value || !selected.value) return
  cancelTarget.value = selected.value
  cancelReason.value = ''
  cancelError.value = ''
}
function closeCancellation() {
  if (!cancelBusy.value) cancelTarget.value = null
}
async function confirmCancellation() {
  const target = cancelTarget.value
  if (!target || target.id !== selected.value?.id || !canCancel.value || !cancelReason.value.trim() || cancelBusy.value) return
  cancelBusy.value = true
  cancelError.value = ''
  try {
    await operationsApi.cancelCase(target.id, cancelReason.value.trim())
    toast.success(toastText('actions.caseCancelled'))
    cancelTarget.value = null
    await Promise.all([load(), refreshSelected()])
  } catch (cause) {
    toast.backendError(cause, undefined, toastText('actions.caseCancelFailed'))
    cancelError.value = 'No se pudo cancelar el trámite. Consulte el estado e intente nuevamente.'
  } finally { cancelBusy.value = false }
}
const selectedCaseId = computed(() => selected.value?.id || '')
const selectedStage = computed(() => workspaceResponsibility(selectedWorkspace.value))
const selectedStatusLabel = computed(() => effectiveOperationsStatus(selected.value?.operationalStatusLabel, selected.value?.operationalStatusCode))
const clientName = ref('')
const accountDetails = ref<Record<string, unknown>>({})
const clientContacts = ref<import('../services/operationsApi').OperationsContact[]>([])
const contactsUnavailable = ref(false)
const contactsLoading = ref(false)
let drawerReadSequence = 0
async function loadCaseCommercialAndContacts(id: string, sequence: number) {
  contactsLoading.value = true
  const requestSequence = ++drawerReadSequence
  try {
    const contacts = await operationsApi.caseContacts(id)
    if (sequence !== detailSequence || requestSequence !== drawerReadSequence || selectedCaseId.value !== id) return
    clientContacts.value = Array.isArray(contacts) ? contacts : []
    contactsUnavailable.value = false
  } catch {
    if (sequence === detailSequence && requestSequence === drawerReadSequence && selectedCaseId.value === id) contactsUnavailable.value = true
  } finally {
    if (sequence === detailSequence && requestSequence === drawerReadSequence && selectedCaseId.value === id) contactsLoading.value = false
  }
}
const clientExecutiveName = ref('')
const resolvedAccounts = ref<Record<string, string>>({})
const caseClientNames = ref<Record<string, string | null>>({})
const resolvedPeople = ref<Record<string, string>>({})
const accountsChecked = new Set<string>()
function personName(id: string | null | undefined) {
  return id ? resolvedPeople.value[id] || 'Nombre pendiente de consulta' : 'Sin operativo asignado'
}
async function resolvePeople(ids: Array<string | null | undefined>) {
  const needed = [...new Set(ids.filter((id): id is string => Boolean(id && !resolvedPeople.value[id])))]
  if (!needed.length || !auth.hasScope('operations.audit.read')) return
  try {
    const result = await operationsApi.auditActors(needed)
    resolvedPeople.value = { ...resolvedPeople.value,
      ...Object.fromEntries(result.items.map(p => [p.id, p.displayName || p.userName])) }
  } catch { /* Case remains readable even if Auth names are temporarily unavailable. */ }
}
async function resolveAccountNames(ids: string[]) {
  const missing = [...new Set(ids)].filter(id => id && !resolvedAccounts.value[id] && !accountsChecked.has(id))
  if (!missing.length) return
  const actor = auth.userId
  try {
    // CRM applies the caller's account ACL in one SQL query: no per-row account requests.
    const result = await operationsApi.caseAccountLabels(missing)
    if (auth.userId !== actor) return
    for (const item of result.items) {
      const name = String(item.displayName || item.legalName || '').trim()
      if (name) resolvedAccounts.value = { ...resolvedAccounts.value, [item.id]: name }
    }
    missing.forEach(id => accountsChecked.add(id))
  } catch { /* Do not fall back to N individual CRM requests. The saved case label stays visible. */ }
}
const opening = computed<Record<string, unknown>>(() => {
  try {
    const value: unknown = JSON.parse(selected.value?.openingDataJson || '{}')
    return value && typeof value === 'object' && !Array.isArray(value)
      ? selected.value?.apertureType === 'MANUAL' ? value as Record<string, unknown> : mergeCommercialOpening(value as Record<string, unknown>, selectedWorkspace.value?.commercialData, supplemental.value) : {}
  } catch { return {} }
})
function openingText(key: string) { return openingField(key, opening.value) }
const openingServices = computed(() => serviceLabels(opening.value))
const equipmentSummary = computed(() => quickSummaryEquipment(selected.value?.modalityCode || '', opening.value.equipment))
const openingInstructions = computed(() => typeof opening.value.observations === 'string' ? opening.value.observations : '')

const search = ref('')
const statuses = ref<string[]>([])
const availableStatuses = ref<string[]>([])
const operationalStatusCatalog = ref<OperationsStatusDefinition[]>([])
const availableOperators = ref<Record<string, string>>({})
const filtersReady = ref(false)
const apertureType = ref('')
const operators = ref<string[]>([])
const quotePresence = ref('')
const accountIds = ref<string[]>([])
const clientSearch = ref('')
const crmOptions = ref<CrmAccountOption[]>([])
const fetchingClients = ref(false)
const selectedClients = ref<CrmAccountOption[]>([])
const clientLookupError = ref('')
const clientChoices = computed(() => {
  const options = new Map(crmOptions.value.map(x => [x.id, x]))
  for (const client of selectedClients.value) options.set(client.id, client)
  return [...options.values()].map(x => ({ label: x.displayName || x.legalName || 'Nombre pendiente de CRM', value: x.id,
    description: [x.legalName !== x.displayName ? x.legalName : '', x.taxId].filter(Boolean).join(' · ') }))
})
function selectClients(values: string[]) {
  const options = new Map([...selectedClients.value, ...crmOptions.value].map(x => [x.id, x]))
  selectedClients.value = values.flatMap(id => {
    const client = options.get(id)
    return client ? [client] : []
  })
  accountIds.value = selectedClients.value.map(x => x.id)
}
function accountLabel(id: string) { return resolvedAccounts.value[id] ||
  crmOptions.value.find(x => x.id === id)?.displayName || 'Cliente pendiente de consulta' }
let crmController: AbortController | undefined
async function loadClients() {
  crmController?.abort()
  const controller = new AbortController()
  crmController = controller
  fetchingClients.value = true
  clientLookupError.value = ''
  try {
    const result = await operationsApi.caseCrmAccounts(clientSearch.value, controller.signal)
    if (controller.signal.aborted) return
    crmOptions.value = result.items
    resolvedAccounts.value = { ...resolvedAccounts.value,
      ...Object.fromEntries(crmOptions.value.filter(x => x.displayName).map(x => [x.id, x.displayName])) }
  } catch {
    if (!controller.signal.aborted) {
      crmOptions.value = []
      clientLookupError.value = 'No se pudo consultar CRM. Verifique el acceso o vuelva a intentar.'
    }
  } finally { if (!controller.signal.aborted) fetchingClients.value = false }
}
const createdFrom = ref('')
const createdTo = ref('')
const updatedFrom = ref('')
const updatedTo = ref('')
const createdSort = ref<'asc' | 'desc' | undefined>()
const updatedSort = ref<'asc' | 'desc' | undefined>()
const urgency = ref('')
const cargoReadyFrom = ref('')
const cargoReadyTo = ref('')
const urgencyOptions = [
  { label: 'Todas las prioridades', value: '' },
  { label: 'Solo urgentes', value: 'urgent' },
  { label: 'No urgentes', value: 'normal' },
]
const etdFrom = ref('')
const etdTo = ref('')
const etaFrom = ref('')
const etaTo = ref('')
const advancedFiltersOpen = ref(false)
const advancedFilterCount = computed(() => [
  quotePresence.value,
  createdFrom.value || createdTo.value,
  updatedFrom.value || updatedTo.value,
  etdFrom.value || etdTo.value,
  etaFrom.value || etaTo.value,
  cargoReadyFrom.value || cargoReadyTo.value,
].filter(Boolean).length)
const advancedFiltersLabel = computed(() => {
  const label = advancedFiltersOpen.value ? 'Ver menos filtros' : 'Ver más filtros'
  return advancedFilterCount.value ? `${label} (${advancedFilterCount.value})` : label
})
const etdSort = ref<'asc' | 'desc' | undefined>()
const etaSort = ref<'asc' | 'desc' | undefined>()
const dateRange = computed(() => {
  const existing = caseDateRanges(createdFrom.value, createdTo.value, updatedFrom.value, updatedTo.value)
  const schedule = scheduleDateRanges(etdFrom.value, etdTo.value, etaFrom.value, etaTo.value)
  const cargoReady = scheduleDateRanges(cargoReadyFrom.value, cargoReadyTo.value, '', '')
  return existing && schedule && cargoReady
    ? { ...existing, ...schedule, cargoReadyFrom: cargoReady.etdFrom, cargoReadyTo: cargoReady.etdTo }
    : null
})
function clearEtd() { etdFrom.value = ''; etdTo.value = '' }
function clearEta() { etaFrom.value = ''; etaTo.value = '' }
function clearCreation() { createdFrom.value = ''; createdTo.value = '' }
function clearUpdate() { updatedFrom.value = ''; updatedTo.value = '' }
function clearCargoReady() { cargoReadyFrom.value = ''; cargoReadyTo.value = '' }
function clearFilters() {
  urgency.value = ''; clearCargoReady()
  search.value = ''; statuses.value = []; apertureType.value = ''; operators.value = []; quotePresence.value = ''
  selectClients([]); clearCreation(); clearUpdate(); clearEtd(); clearEta(); selectDateSort('')
}
function sortDates(key: string) {
  if (key === 'createdAtUtc') selectDateSort(createdSort.value === 'asc' ? 'created-desc' : 'created-asc')
  else if (key === 'updatedAtUtc') selectDateSort(updatedSort.value === 'asc' ? 'updated-desc' : 'updated-asc')
  else if (key === 'etd') selectDateSort(etdSort.value === 'asc' ? 'etd-desc' : 'etd-asc')
  else if (key === 'eta') selectDateSort(etaSort.value === 'asc' ? 'eta-desc' : 'eta-asc')
}
function selectDateSort(value: unknown) {
  createdSort.value = value === 'created-asc' ? 'asc' : value === 'created-desc' ? 'desc' : undefined
  updatedSort.value = value === 'updated-asc' ? 'asc' : value === 'updated-desc' ? 'desc' : undefined
  etdSort.value = value === 'etd-asc' ? 'asc' : value === 'etd-desc' ? 'desc' : undefined
  etaSort.value = value === 'eta-asc' ? 'asc' : value === 'eta-desc' ? 'desc' : undefined
}
const loading = ref(false)
const loadingDetail = ref(false)
const error = ref('')
const detailError = ref('')
const refreshError = ref('')
const pageSize = ref(25)
const pages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))
const columns = computed<DhTableColumn<OperationsCaseRow>[]>(() => [
  { key: 'idtra', width: '15rem', group: 'IDTRA / cliente', label: 'IDTRA' },
  { key: 'accountId', group: 'IDTRA / cliente', label: 'Cliente' },
  { key: 'sourceQuoteId', group: 'IDTRA / cliente', label: 'Cotización' },
  { key: 'modalityCode', width: '10rem', group: 'Operación', label: 'Modalidad' },
  { key: 'departmentCode', group: 'Operación', label: 'Departamento' },
  { key: 'teamName', width: '13rem', group: 'Responsables', label: 'Equipo' },
  { key: 'assignedUserId', group: 'Responsables', label: 'Operativo' },
  { key: 'departmentStatus', label: 'Estado operativo', width: '13rem' },
  { key: 'cargoReady', label: 'Carga lista', width: '9rem' },
  { key: 'etd', label: 'ETD · Salida', width: '9rem', sort: etdSort.value === 'asc' ? 'ascending' : etdSort.value === 'desc' ? 'descending' : 'none' },
  { key: 'eta', label: 'ETA · Llegada', width: '9rem', sort: etaSort.value === 'asc' ? 'ascending' : etaSort.value === 'desc' ? 'descending' : 'none' },
  { key: 'openEta', label: 'ETA · Tramo abierto', width: '9rem' },
  { key: 'createdAtUtc', width: '13rem', group: 'Fechas administrativas', label: 'Fecha de creación', sort: createdSort.value === 'asc' ? 'ascending' : createdSort.value === 'desc' ? 'descending' : 'none' },
  { key: 'updatedAtUtc', group: 'Fechas administrativas', label: 'Actualizado', sort: updatedSort.value === 'asc' ? 'ascending' : updatedSort.value === 'desc' ? 'descending' : 'none' },
  { key: 'actions', label: 'Resumen', align: 'right' },
])
const typeOptions = [
  { label: 'Todas las procedencias', value: '' },
  { label: 'Apertura manual', value: 'MANUAL' },
  { label: 'Desde Pricing', value: 'AUTOMATIC' },
]
const statusOptions = computed(() => operationalStatusOptions(availableStatuses.value, statuses.value, operationalStatusCatalog.value))
const statusLabels = computed(() => new Map(operationalStatusCatalog.value.map(status => [status.code, status.label])))
const operatorOptions = computed(() => [
  { label: 'Sin operativo asignado', value: 'unassigned' },
  ...Object.entries({ ...Object.fromEntries(operators.value.filter(id => id !== 'unassigned').map(id => [id, 'Operativo no disponible'])), ...availableOperators.value }).map(([value, label]) => ({ label, value }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es')),
])
const quoteOptions = [{ label: 'Todos los trámites', value: '' }, { label: 'Con QUO', value: 'with' }, { label: 'Sin QUO', value: 'without' }]
let listController: AbortController | undefined
let filterTimer: ReturnType<typeof setTimeout> | undefined
async function load(background = false) {
  clearTimeout(filterTimer)
  filterTimer = undefined
  listController?.abort()
  const range = dateRange.value
  if (!range) { loading.value = false; return }
  const controller = new AbortController()
  listController = controller
  // Realtime is an invalidation, not an initial load: keep the rendered rows.
  // A pending foreground search still owns its visible loading state.
  if (!background) {
    loading.value = true
    error.value = ''
  }
  try {
    const result = await operationsApi.cases(page.value, {
      ...range, createdSort: createdSort.value, updatedSort: updatedSort.value, etdSort: etdSort.value, etaSort: etaSort.value, urgency: urgency.value,
      q: search.value, includeOperationalReferences: true, stageStatuses: statuses.value, operatorIds: operators.value.filter(id => id !== 'unassigned'), withoutOperator: operators.value.includes('unassigned'), quotePresence: quotePresence.value, includeFilterOptions: true, apertureType: apertureType.value, accountIds: accountIds.value, teamId: typeof route.query.teamId === 'string' ? route.query.teamId : undefined,
    }, pageSize.value, controller.signal)
    if (controller.signal.aborted) return
    error.value = ''
    rows.value = result.items
    total.value = result.total
    filtersReady.value = Array.isArray(result.availableStatuses) && !!result.availableOperators
    availableStatuses.value = result.availableStatuses || []
    operationalStatusCatalog.value = result.operationalStatusCatalog || []
    availableOperators.value = result.availableOperators || {}
    if (page.value > pages.value) { page.value = pages.value; await load(background); return }
    caseClientNames.value = result.clientNames || {}
    resolvedPeople.value = { ...resolvedPeople.value, ...(result.people || {}) }
    void resolveAccountNames(result.items.map(x => x.accountId))
    void resolvePeople(result.items.flatMap(x => [x.assignedUserId, ...(x.pendingValidatorIds || [])]))
  } catch (cause) {
    if (controller.signal.aborted) return
    // Transient background failures leave the last authorized snapshot visible.
    // Never retain data when access was explicitly denied or it was removed.
    if (!background || (cause instanceof ApiError && [401, 403, 404].includes(cause.status ?? 0))) {
      rows.value = []
      total.value = 0
      availableStatuses.value = []; operationalStatusCatalog.value = []; availableOperators.value = {}; filtersReady.value = false
    }
    error.value = cause instanceof Error ? cause.message : 'No se pudieron consultar los trámites.'
  } finally { if (!controller.signal.aborted) loading.value = false }
}
let detailSequence = 0
async function openCase(id: string) {
  const sequence = ++detailSequence
  loadingDetail.value = true
  detailError.value = ''
  refreshError.value = ''
  clientName.value = ''
  accountDetails.value = {}
  clientExecutiveName.value = ''
  selectedWorkspace.value = null
  selectedCollaboration.value = null
  clientContacts.value = []
  contactsUnavailable.value = false
  supplemental.value = {}
  selected.value = null
  try {
    const [{ detail, workspace }, collaboration] = await Promise.all([
      readOperationsCaseSnapshot(id), readCollaboration(id),
    ])
    if (sequence !== detailSequence) return
    selected.value = detail
    selectedWorkspace.value = workspace
    selectedCollaboration.value = canReadCollaboration.value ? collaboration : null
    void loadCaseCommercialAndContacts(id, sequence)
    resolvedPeople.value = { ...resolvedPeople.value, ...(workspace.people || {}) }
    void sameRevisionCommercialData(workspace).then(x => { if (sequence === detailSequence) supplemental.value = x })
    clientName.value = resolvedAccounts.value[detail.accountId] || readable(workspace.commercialData?.clientName) || readable(caseClientNames.value[detail.id])
    void resolvePeople([
      detail.createdBy, detail.executiveUserId,
      ...workspace.stages.map(s => s.assignedUserId),
      ...workspace.stages.flatMap(s => s.supervisorUserIds || []),
      ...(workspace.validators || []).map(v => v.userId),
    ])
    try {
      const account = await crmRequest<Record<string, unknown>>(crmPath('operations/accounts', detail.accountId))
      if (sequence === detailSequence) {
        accountDetails.value = account
        clientName.value = String(account.displayName || account.legalName || account.name || '').trim() || clientName.value
        clientExecutiveName.value = String(account.executiveName || '').trim()
        if (clientName.value) resolvedAccounts.value = { ...resolvedAccounts.value,
          [detail.accountId]: clientName.value }
        if (clientName.value && !crmOptions.value.some(x => x.id === detail.accountId))
          crmOptions.value.push({ id: detail.accountId, displayName: clientName.value })
      }
    } catch { /* CRM may be outside this user's scopes; never block the IDTRA. */ }
    if (!clientExecutiveName.value && detail.accountId) {
      try {
        const executive = await crmRequest<{ displayName?: string | null }>(
          crmPath('accounts', detail.accountId, 'assigned-executive'))
        if (sequence === detailSequence)
          clientExecutiveName.value = executive.displayName?.trim() || ''
      } catch { /* CRM is authoritative; the opening snapshot is the fallback. */ }
    }
  } catch (cause) {
    if (sequence === detailSequence)
      detailError.value = cause instanceof Error ? cause.message : 'No se pudo cargar el expediente.'
  } finally { if (sequence === detailSequence) loadingDetail.value = false }
}
async function refreshSelected() {
  const id = selectedCaseId.value
  if (!id) return
  const current = ++detailSequence
  try {
    const [{ detail, workspace: work }, collaboration] = await Promise.all([
      readOperationsCaseSnapshot(id), readCollaboration(id),
    ])
    if (selectedCaseId.value === id && current === detailSequence) {
      if (selected.value?.id === detail.id && selected.value.version > detail.version) return
      refreshError.value = ''
      selected.value = detail
      selectedWorkspace.value = work
      selectedCollaboration.value = canReadCollaboration.value ? collaboration : null
      void loadCaseCommercialAndContacts(id, detailSequence)
      resolvedPeople.value = { ...resolvedPeople.value, ...(work.people || {}) }
      void resolvePeople([
        detail.createdBy, detail.executiveUserId,
        ...work.stages.map(s => s.assignedUserId),
        ...work.stages.flatMap(s => s.supervisorUserIds || []),
        ...(work.validators || []).map(v => v.userId),
      ])
    }
  } catch (cause) {
    if (selectedCaseId.value !== id || current !== detailSequence) return
    if (cause instanceof ApiError && [401, 403, 404].includes(cause.status ?? 0)) closeDrawer()
    else {
      selectedCollaboration.value = null
      refreshError.value = 'No se pudo actualizar el expediente. Se conserva la última información disponible.'
    }
  }
}
function invalidateList() {
  window.dispatchEvent(new CustomEvent('dhole:data:changed', {
    detail: { endpoint: '/api/operations/cases', method: 'SIGNALR' },
  }))
}
useOperationsCaseRealtime(selectedCaseId, async (_id, reason) => {
  if (reason === 'revoked') { closeDrawer(); await load(); return }
  invalidateList()
  await refreshSelected()
})
useOperationsDashboardRealtime(invalidateList)
useRealtimeListRefresh({
  prefixes: ['/api/operations'],
  refresh: () => { if (filterTimer === undefined) return load(true) },
  isEditing: () => false,
})
function closeDrawer() {
  cancelTarget.value = null
  detailSequence++
  selected.value = null
  selectedWorkspace.value = null
  selectedCollaboration.value = null
  loadingDetail.value = false
  detailError.value = ''
  refreshError.value = ''
}
async function changePage(next: number) {
  page.value = Math.min(pages.value, Math.max(1, next))
  await load()
}
async function changePageSize(next: number) {
  pageSize.value = next
  page.value = 1
  await load()
}
watch(() => search.value.trim(), () => {
  listController?.abort()
  clearTimeout(filterTimer)
  page.value = 1
  filterTimer = setTimeout(() => {
    filterTimer = undefined
    void load(rows.value.length > 0)
  }, 250)
}, { flush: 'sync' })
watch([statuses, urgency, cargoReadyFrom, cargoReadyTo, apertureType, accountIds, operators, quotePresence, createdFrom, createdTo, updatedFrom, updatedTo, createdSort, updatedSort, etdFrom, etdTo, etaFrom, etaTo, etdSort, etaSort, () => route.query.teamId], () => {
  page.value = 1
  void load(rows.value.length > 0)
})
let crmTimer: ReturnType<typeof setTimeout> | undefined
watch(clientSearch, () => {
  crmController?.abort()
  crmOptions.value = []
  fetchingClients.value = true
  clearTimeout(crmTimer)
  crmTimer = setTimeout(() => { void loadClients() }, 250)
})
watch(() => [auth.userId, auth.sessionId], () => { closeDrawer(); crmController?.abort(); clearTimeout(crmTimer); crmOptions.value = []; resolvedAccounts.value = {}; accountsChecked.clear(); selectClients([]); urgency.value = ''; clearCargoReady(); statuses.value = []; operators.value = []; quotePresence.value = ''; availableStatuses.value = []; operationalStatusCatalog.value = []; availableOperators.value = {}; filtersReady.value = false; resolvedPeople.value = {}; rows.value = []; total.value = 0; page.value = 1; listController?.abort(); void loadClients() })
watch(canReadCollaboration, allowed => {
  if (!allowed) selectedCollaboration.value = null
  else if (selectedCaseId.value) void refreshSelected()
})
watch(() => route.query.sequence, value => { if (value === 'gcf' && canConfigureIdtra.value) selectSequence('GCF') })
onMounted(() => { void load(); void loadClients(); if (route.query.sequence === 'gcf' && canConfigureIdtra.value) selectSequence('GCF') })
onUnmounted(() => { clearTimeout(filterTimer); clearTimeout(crmTimer); crmController?.abort(); listController?.abort(); detailSequence++ })
</script>

<template>
  <div class="mx-auto w-full max-w-[1680px] space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
    <DhPageHeader title="Trámites" subtitle="Crea, busca y administra todos los expedientes operativos IDTRA a los que tienes acceso." :icon="FolderOpen" :hide-excel-export="true">
      <template #actions>
        <RouterLink v-if="auth.hasScope('operations.finance.manage') && auth.hasScope('operations.closure.financial.approve')" :to="{name:'operations-regional-tax'}"><DhButton variant="secondary" label="Impuestos regionales" /></RouterLink>
        <RouterLink v-if="auth.hasScope('operations.inventory.read')" :to="{name:'operations-inventory'}"><DhButton variant="secondary" label="Inventario regional" /></RouterLink>
        <DhButton v-if="canConfigureIdtra" variant="secondary" label="Consecutivos" @click="openSequence" />
        <DhButton variant="secondary" :icon="RefreshCw" label="Actualizar" :loading="loading" @click="load()" />
        <RouterLink v-if="canCreate" :to="{ name: 'operations-case-create' }"><DhButton :icon="Plus" label="Nuevo trámite" /></RouterLink>
      </template>
    </DhPageHeader>
    <div v-if="error" role="alert" class="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">{{ error }}</div>

    <DhDrawer :open="sequenceOpen && canConfigureIdtra" title="Configuración de consecutivos" size="lg" @close="sequenceOpen = false">
      <div class="space-y-4">
        <DhSelect label="Tipo de consecutivo" :model-value="sequenceKind" :options="[{ value: 'IDTRA', label: 'IDTRA' }, { value: 'GCF', label: 'GCF anual' }]" :disabled="sequenceBusy" @update:model-value="selectSequence" />
        <div v-if="sequenceKind === 'GCF'" class="flex items-end gap-2">
          <DhInput v-model="gcfYear" type="number" label="Año" :min="1" :max="9999" :disabled="sequenceBusy" />
          <DhButton variant="secondary" label="Consultar año" :disabled="!/^\d{4}$/.test(gcfYear)" :loading="sequenceBusy" @click="openSequence" />
        </div>
        <DhCard padding="sm" title="Migración y continuidad">
          <p class="text-sm text-[var(--dh-text-muted)]">El número ingresado corresponde a la siguiente referencia nueva. Los expedientes históricos conservan su identificador original. Nunca se reutilizan números emitidos ni se disminuye el consecutivo.</p>
          <div v-if="sequenceCurrent !== null" class="mt-3 space-y-1">
            <p class="text-xs text-[var(--dh-text-muted)]">Siguiente número confirmado</p>
            <p class="text-xl font-bold tabular-nums">{{ displaySequence(sequenceCurrent) }}</p>
          </div>
        </DhCard>
        <DhInput v-model="sequenceNext" type="number" :label="'Próximo consecutivo ' + sequenceLabel" :min="1" :max="999999999999" :step="1" :disabled="sequenceBusy || sequenceCurrent === null" />
        <DhTextarea v-model="sequenceReason" label="Motivo del cambio (obligatorio)" placeholder="Ej. continuidad de numeración" :disabled="sequenceBusy" />
        <p v-if="validSequence" class="text-sm text-[var(--dh-text-muted)]">La próxima referencia prevista es {{ displaySequence(Number(sequenceNext)) }}.</p>
        <p v-if="sequenceError" role="alert" class="text-sm text-red-500">{{ sequenceError }}</p>
        <DhBadge v-if="sequenceSuccess" variant="success">{{ sequenceSuccess }}</DhBadge>
        <DhButton variant="secondary" label="Consultar valor actual" :loading="sequenceBusy" @click="openSequence" />
      </div>
      <template #footer>
        <DhButton variant="secondary" label="Cerrar" @click="sequenceOpen = false" />
        <DhButton :label="'Guardar próximo ' + sequenceLabel" :disabled="!validSequence" :loading="sequenceBusy" @click="saveSequence" />
      </template>
    </DhDrawer>
    <DhModal :open="!!cancelTarget" priority title="Cancelar trámite" @close="closeCancellation">
      <p class="mb-3 text-sm">El expediente <strong>{{ cancelTarget?.idtra }}</strong> finalizará definitivamente su gestión operativa. Se conservará su historial.</p>
      <DhTextarea v-model="cancelReason" label="Motivo de cancelación" :rows="4" :disabled="cancelBusy" />
      <p v-if="cancelError" role="alert" class="mt-2 text-sm">{{ cancelError }}</p>
      <template #footer>
        <div class="flex justify-end gap-2">
          <DhButton variant="secondary" label="Volver" :disabled="cancelBusy" @click="closeCancellation" />
          <DhButton variant="danger" label="Confirmar cancelación" :loading="cancelBusy" :disabled="!cancelReason.trim() || cancelBusy || !canCancel" @click="confirmCancellation" />
        </div>
      </template>
    </DhModal>

    <DhCard v-if="route.query.openingApproved === 'assigned' || route.query.openingApproved === 'pending'" padding="sm" role="status">{{ route.query.openingApproved === 'assigned' ? 'Apertura aprobada y asignada a Coordinación Origen.' : 'Apertura aprobada. La asignación a Coordinación Origen está pendiente de confirmación del pool.' }}</DhCard>
    <DhCard v-if="route.query.manualSubmitted === '1'" padding="sm">Apertura manual registrada. Consulta el expediente para ver la asignación operativa.</DhCard>
    <DhCard padding="sm" title="Trámites operativos" subtitle="Selecciona un expediente autorizado o filtra las etapas pendientes de asignación.">
      <div class="mb-3">
        <DhSearchInput v-model="search" placeholder="Buscar IDTRA, QUO, modalidad, contenedor, GCF, Master, PO o Booking..." />
      </div>
      <div class="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div class="min-w-0">
          <DhMultiSelect :model-value="accountIds" :options="clientChoices" remote-search :loading="fetchingClients"
            label="Clientes" placeholder="Todos los clientes" search-placeholder="Buscar por nombre o identificación…" :empty-text="clientLookupError || 'No hay clientes disponibles.'"
            @search="clientSearch = $event" @update:model-value="selectClients" />
          <DhButton v-if="accountIds.length" size="sm" variant="secondary" label="Limpiar clientes" @click="selectClients([])" />
        </div>
        <DhSelect searchable v-model="apertureType" label="Procedencia" :options="typeOptions" />
        <DhMultiSelect v-model="statuses" label="Estado" :options="statusOptions" placeholder="Todos los estados" search-placeholder="Buscar estado…" clearable :disabled="!filtersReady" />
        <DhMultiSelect v-model="operators" label="Operativo" :options="operatorOptions" placeholder="Todos los operativos" search-placeholder="Buscar por nombre…" :disabled="!filtersReady" />
        <DhSelect v-model="urgency" label="Prioridad" placeholder="" :options="urgencyOptions" />
      </div>
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <DhButton variant="secondary" :label="advancedFiltersLabel" :icon="advancedFiltersOpen ? ChevronUp : ChevronDown"
          :aria-expanded="advancedFiltersOpen" aria-controls="operations-advanced-filters" @click="advancedFiltersOpen = !advancedFiltersOpen" />
        <DhButton variant="secondary" label="Limpiar filtros" @click="clearFilters" />
      </div>
      <Transition name="advanced-filters">
        <div v-show="advancedFiltersOpen" id="operations-advanced-filters" :inert="!advancedFiltersOpen"
          class="grid grid-rows-[1fr]">
          <div class="min-h-0 min-w-0">
            <div class="mb-4 grid gap-3 lg:grid-cols-2">
              <DhSelect v-model="quotePresence" label="Cotización (QUO)" :options="quoteOptions" :disabled="!filtersReady" />
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[var(--dh-text-muted)]">Fecha de creación</span>
                  <DhButton size="sm" variant="secondary" label="Limpiar" :disabled="!createdFrom && !createdTo" @click="clearCreation" />
                </div>
                <div class="grid gap-2 sm:grid-cols-2">
                  <DhInput v-model="createdFrom" type="date" label="Desde" :max="createdTo || undefined" />
                  <DhInput v-model="createdTo" type="date" label="Hasta" :min="createdFrom || undefined" />
                </div>
              </div>
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[var(--dh-text-muted)]">Fecha de actualización</span>
                  <DhButton size="sm" variant="secondary" label="Limpiar" :disabled="!updatedFrom && !updatedTo" @click="clearUpdate" />
                </div>
                <div class="grid gap-2 sm:grid-cols-2">
                  <DhInput v-model="updatedFrom" type="date" label="Desde" :max="updatedTo || undefined" />
                  <DhInput v-model="updatedTo" type="date" label="Hasta" :min="updatedFrom || undefined" />
                </div>
              </div>
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[var(--dh-text-muted)]">ETD · Salida estimada</span>
                  <DhButton size="sm" variant="secondary" label="Limpiar" :disabled="!etdFrom && !etdTo" @click="clearEtd" />
                </div>
                <div class="grid gap-2 sm:grid-cols-2">
                  <DhInput v-model="etdFrom" type="date" label="Desde" :max="etdTo || undefined" />
                  <DhInput v-model="etdTo" type="date" label="Hasta" :min="etdFrom || undefined" />
                </div>
              </div>
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[var(--dh-text-muted)]">ETA · Llegada estimada</span>
                  <DhButton size="sm" variant="secondary" label="Limpiar" :disabled="!etaFrom && !etaTo" @click="clearEta" />
                </div>
                <div class="grid gap-2 sm:grid-cols-2">
                  <DhInput v-model="etaFrom" type="date" label="Desde" :max="etaTo || undefined" />
                  <DhInput v-model="etaTo" type="date" label="Hasta" :min="etaFrom || undefined" />
                </div>
              </div>
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-[var(--dh-text-muted)]">Fecha de carga lista</span>
                  <DhButton size="sm" variant="secondary" label="Limpiar" :disabled="!cargoReadyFrom && !cargoReadyTo" @click="clearCargoReady" />
                </div>
                <div class="grid gap-2 sm:grid-cols-2">
                  <DhInput v-model="cargoReadyFrom" type="date" label="Desde" :max="cargoReadyTo || undefined" />
                  <DhInput v-model="cargoReadyTo" type="date" label="Hasta" :min="cargoReadyFrom || undefined" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>
      <p v-if="!loading && !filtersReady && !error" role="status" class="mb-3 text-sm text-[var(--dh-text-muted)]">Operations no entregó las opciones de estado y operativo. Actualiza para volver a consultarlas.</p>
      <p v-if="!dateRange" role="alert" class="mb-3 text-sm text-red-500">La fecha Desde no puede ser posterior a Hasta.</p>
      <DhSelect class="mb-3 sm:hidden" searchable :model-value="createdSort ? 'created-' + createdSort : updatedSort ? 'updated-' + updatedSort : etdSort ? 'etd-' + etdSort : etaSort ? 'eta-' + etaSort : ''"
        label="Ordenar por fecha" :options="[{label:'Orden operativo',value:''},{label:'Creación ascendente',value:'created-asc'},{label:'Creación descendente',value:'created-desc'},{label:'Actualización ascendente',value:'updated-asc'},{label:'Actualización descendente',value:'updated-desc'},{label:'ETD · Salida ascendente',value:'etd-asc'},{label:'ETD · Salida descendente',value:'etd-desc'},{label:'ETA · Llegada ascendente',value:'eta-asc'},{label:'ETA · Llegada descendente',value:'eta-desc'}]" @update:model-value="selectDateSort" />
      <DhDataTable v-if="dateRange" :sticky-actions="false" :columns="columns" :rows="rows" :loading="loading" empty-text="No hay trámites para los filtros seleccionados." @sort="sortDates" @row-click="openCase($event.id)">
        <template #cell-idtra="{ row }">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-sm font-black text-[var(--dh-primary)]">{{ row.idtra }}</strong>
            <DhBadge v-if="row.isUrgent" variant="danger">CARGA URGENTE</DhBadge>
          </div>
        </template>
        <template #cell-accountId="{ row }">
          <span class="block break-words text-sm font-semibold">{{ resolvedAccounts[row.accountId] || readable(caseClientNames[row.id]) || accountLabel(row.accountId) }}</span>
        </template>
        <template #cell-sourceQuoteId="{ row }">
          <template v-if="row.currentQuotes !== undefined">
            <div v-if="row.currentQuotes.length" class="flex flex-col gap-1">
              <RouterLink v-for="quote in row.currentQuotes" :key="quote.id" :to="`/pricing/rates/${quote.quoteOptionId || quote.quoteId}/wizard?mode=view`" class="font-semibold text-[var(--dh-primary)] hover:underline" @click.stop>{{ quote.quoteNumber || 'Número pendiente de consulta' }}</RouterLink>
            </div>
            <DhBadge v-else variant="neutral">Sin QUO</DhBadge>
          </template>
          <RouterLink v-else-if="row.currentQuoteId === undefined ? row.sourceQuoteId : row.currentQuoteId" :to="`/pricing/rates/${row.currentQuoteId === undefined ? row.sourceQuoteOptionId || row.sourceQuoteId : row.currentQuoteOptionId || row.currentQuoteId}/wizard?mode=view`" class="font-semibold text-[var(--dh-primary)] hover:underline" @click.stop>{{ (row.currentQuoteId === undefined ? row.quoteNumber : row.currentQuoteNumber) || 'Número pendiente de consulta' }}</RouterLink>
          <DhBadge v-else variant="neutral">Sin QUO</DhBadge>
        </template>
        <template #cell-modalityCode="{ row }"><DhBadge variant="neutral">{{ row.modalityCode }}</DhBadge></template>
        <template #cell-departmentCode="{ row }">{{ operationsLabel(row.departmentCode) }}</template>
        <template #cell-teamName="{ row }">{{ row.teamName || 'Sin equipo' }}</template>
        <template #cell-assignedUserId="{ row }">
          <div v-if="row.pendingValidatorIds?.length" class="space-y-1 text-xs">
            <p v-for="id in row.pendingValidatorIds" :key="id" class="break-words">{{ personName(id) }}</p>
          </div>
          <span v-else>{{ personName(row.assignedUserId) }}</span>
          <div v-if="row.unassignedDepartments?.length" class="mt-1 flex flex-wrap gap-1">
            <DhBadge v-for="department in [...new Set(row.unassignedDepartments)]" :key="department" variant="warning">{{ operationsLabel(department) }} · sin operativo</DhBadge>
          </div>
        </template>
        <template #cell-departmentStatus="{ row }">
          <DhBadge :variant="operationsStageState(row.departmentStatus).variant">{{ effectiveOperationsStatus(row.statusCode ? statusLabels.get(row.statusCode) : null, row.statusCode) }}</DhBadge>
          <p v-if="row.departmentStatus" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ operationsStageState(row.departmentStatus).label }}</p>
          <div v-if="row.managementValidationStatusCode" class="mt-1"><DhBadge variant="warning">{{ statusLabels.get(row.managementValidationStatusCode) ?? operationsLabel(row.managementValidationStatusCode) }}</DhBadge></div>
          <div v-if="row.financialStatusCode" class="mt-1"><DhBadge variant="neutral">Finanzas · {{ statusLabels.get(row.financialStatusCode) ?? operationsLabel(row.financialStatusCode) }}</DhBadge></div>
        </template>
        <template #cell-cargoReady="{ row }"><span class="whitespace-nowrap tabular-nums">{{ formatScheduleDate(row.cargoReady) }}</span></template>
        <template #cell-openEta="{ row }"><span class="whitespace-nowrap tabular-nums">{{ formatScheduleDate(row.openEta) }}</span></template>
        <template #cell-etd="{ row }"><span class="whitespace-nowrap font-semibold tabular-nums text-[var(--dh-text)]">{{ formatScheduleDate(row.etd) }}</span></template>
        <template #cell-eta="{ row }"><span class="whitespace-nowrap font-semibold tabular-nums text-[var(--dh-text)]">{{ formatScheduleDate(row.eta) }}</span></template>
        <template #cell-createdAtUtc="{ row }">{{ row.createdAtUtc && !row.createdAtUtc.startsWith('0001-') ? formatCaseLastUpdate(row.createdAtUtc) : '—' }}</template>
        <template #cell-updatedAtUtc="{ row }">{{ row.updatedAtUtc && !row.updatedAtUtc.startsWith('0001-') ? formatCaseLastUpdate(row.updatedAtUtc) : '—' }}</template>
        <template #cell-actions="{ row }">
          <RouterLink v-if="row.canReview === true" :to="{ name: 'operations-case-detail', params: { id: row.id } }" @click.stop><DhButton size="sm" label="Revisar apertura" /></RouterLink>
          <DhButton v-else variant="secondary" size="sm" label="Resumen" @click.stop="openCase(row.id)" />
        </template>
      </DhDataTable>
      <DhPagination v-if="dateRange" class="mt-4" :page="page" :page-size="pageSize" :total="total"
        @update:page="changePage" @update:page-size="changePageSize" />
    </DhCard>

    <DhDrawer :open="Boolean(selected) || loadingDetail || Boolean(detailError)" :title="selected ? 'Resumen · ' + selected.idtra : 'Resumen de trámite'" size="lg" @close="closeDrawer">
      <div v-if="loadingDetail" class="py-16 text-center text-sm text-[var(--dh-text-muted)]">Cargando expediente…</div>
      <div v-else-if="detailError" role="alert" class="rounded-xl bg-red-500/10 p-4 text-sm text-red-500">{{ detailError }}</div>
      <div v-else-if="selected" class="space-y-3 pb-2">
        <p v-if="refreshError" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ refreshError }}</p>
        <DhCard v-if="selected.status === 'CANCELLED'" padding="sm" title="Cancelación del trámite">
          <DhBadge variant="danger">Cancelado</DhBadge>
          <p class="mt-2 whitespace-pre-wrap break-words text-sm">{{ selected.cancellationReason || 'Motivo no registrado' }}</p>
          <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ selected.cancelledByName || 'Usuario no registrado' }} · {{ formatCaseLastUpdate(selected.cancelledAtUtc) }}</p>
        </DhCard>
        <DhCard padding="sm" title="Expediente operativo">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div><p class="text-xl font-bold">{{ selected.idtra }}</p><p class="text-xs text-[var(--dh-text-muted)]">{{ selected.apertureType === 'AUTOMATIC' ? 'Desde Pricing' : 'Manual' }}</p></div>
            <DhBadge :variant="['HOLD', 'ON_HOLD', 'CANCELLED'].includes(selected.status) ? 'danger' : selectedStage?.status === 'COMPLETED' ? 'success' : selectedStage?.status === 'PENDING' ? 'warning' : 'primary'">{{ selectedStatusLabel }}</DhBadge>
          </div>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <div><p class="text-xs text-[var(--dh-text-muted)]">QUO</p><p class="text-sm font-semibold">{{ selectedWorkspace?.quotes.filter(q => q.status === 'ACCEPTED' || q.status === 'LINKED').map(q => q.quoteNumber || 'Número pendiente de consulta').join(', ') || (selectedWorkspace ? 'Sin QUO' : 'Consultando QUO…') }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Referencia del cliente</p><p class="break-words text-sm font-semibold">{{ openingText('clientPoReference') || 'Sin referencia' }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Equipo</p><p class="text-sm font-semibold">{{ selectedStage ? selectedStage.teamName || 'Equipo sin asignar' : 'Sin etapa efectiva visible' }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Operativo</p><p class="text-sm font-semibold">{{ personName(selectedStage?.assignedUserId) }}</p></div>
            <div v-for="point in ['POL', 'POE', 'POD']" :key="point" class="min-w-0">
              <p class="text-xs text-[var(--dh-text-muted)]">{{ point }}</p>
              <p class="break-words text-sm font-semibold">{{ openingText(point.toLowerCase()) || 'Por confirmar' }}</p>
            </div>
            <div v-if="equipmentSummary !== null" class="min-w-0">
              <p class="text-xs text-[var(--dh-text-muted)]">{{ selected.modalityCode === 'FTL' ? 'Furgones' : 'Contenedores' }}</p>
              <p class="break-words text-sm font-semibold">{{ equipmentSummary }}</p>
            </div>
            <div class="min-w-0 sm:col-span-2">
              <p class="flex items-center gap-1 text-xs text-[var(--dh-text-muted)]"><Clock class="h-4 w-4 shrink-0" aria-hidden="true" />Última actualización</p>
              <p class="text-sm font-semibold tabular-nums"><time v-if="selected.updatedAtUtc" :datetime="selected.updatedAtUtc">{{ formatCaseLastUpdate(selected.updatedAtUtc) }}</time><span v-else>—</span></p>
            </div>
          </div>
          <div class="mt-3 border-t border-[var(--dh-border)] pt-3">
            <p class="mb-2 text-xs text-[var(--dh-text-muted)]">Servicios</p>
            <div class="flex flex-wrap gap-2"><DhBadge v-for="service in openingServices" :key="service" variant="neutral">{{ service }}</DhBadge><span v-if="!openingServices.length" class="text-sm text-[var(--dh-text-muted)]">Sin servicios registrados</span></div>
          </div>
        </DhCard>
        <DhCard padding="sm" title="Seguimiento operativo">
          <div class="space-y-3">
            <div v-if="customerStatus">
              <p class="text-xs font-semibold text-[var(--dh-text-muted)]">Status Cliente</p>
              <p class="whitespace-pre-wrap break-words text-sm">{{ customerStatus.body || 'Sin anotaciones registradas.' }}</p>
              <p v-if="latestStatus" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ annotationAuthor(latestStatus.actorUserId) }} · {{ formatCaseLastUpdate(latestStatus.occurredAtUtc) }}</p>
            </div>
            <div v-if="canShowInternalLog" class="border-t border-[var(--dh-border)] pt-3">
              <p class="text-xs font-semibold text-[var(--dh-text-muted)]">Bitácora interna</p>
              <p class="whitespace-pre-wrap break-words text-sm">{{ latestInternalNote?.body || 'Sin anotaciones registradas.' }}</p>
              <p v-if="latestInternalNote" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ annotationAuthor(latestInternalNote.createdBy) }} · {{ formatCaseLastUpdate(latestInternalNote.createdAtUtc) }}</p>
            </div>
            <div class="border-t border-[var(--dh-border)] pt-3">
              <p class="text-xs font-semibold text-[var(--dh-text-muted)]">Instrucciones especiales</p>
              <p v-if="openingInstructions.trim()" class="whitespace-pre-wrap break-words text-sm">{{ openingInstructions }}</p>
              <div v-for="instruction in collaborationSnapshot?.instructions || []" :key="instruction.id" class="mt-2">
                <p class="text-xs text-[var(--dh-text-muted)]">{{ collaborationSnapshot?.teams.find(team => team.id === instruction.teamId)?.name }}</p>
                <p class="whitespace-pre-wrap break-words text-sm">{{ instruction.body }}</p>
              </div>
              <p v-if="!openingInstructions.trim() && !collaborationSnapshot?.instructions.length" class="text-sm text-[var(--dh-text-muted)]">Sin instrucciones disponibles.</p>
            </div>
            <p v-if="canReadCollaboration && !collaborationSnapshot" class="text-xs text-[var(--dh-text-muted)]">No se pudo consultar el seguimiento operativo.</p>
          </div>
        </DhCard>
        <DhCard padding="sm" title="Cuenta y contactos">
          <p class="break-words text-base font-bold">{{ clientName || readable(opening.clientName) || accountLabel(selected.accountId) }}</p>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <div><p class="text-xs text-[var(--dh-text-muted)]">Ejecutivo</p><p class="text-sm font-semibold">{{ clientExecutiveName || openingText('executiveName') || personName(selected.executiveUserId) }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">División</p><p class="text-sm font-semibold">{{ openingText('crmDivisionName') || 'Sin división' }}</p></div>
            <div v-for="field in [{label:'Razón social', value:readable(accountDetails.legalName)}, {label:'Identificación', value:readable(accountDetails.taxId)}, {label:'Teléfono', value:readable(accountDetails.phone)}, {label:'Correo', value:readable(accountDetails.email)}, {label:'Dirección', value:readable(accountDetails.address)}].filter(x => x.value)" :key="field.label"><p class="text-xs text-[var(--dh-text-muted)]">{{ field.label }}</p><p class="break-words text-sm">{{ field.value }}</p></div>
          </div>
          <div class="mt-3 border-t border-[var(--dh-border)] pt-3">
            <p class="mb-2 text-sm font-semibold">Contactos operativos</p>
            <p v-if="contactsLoading" class="text-sm text-[var(--dh-text-muted)]">Consultando CRM…</p>
            <p v-else-if="contactsUnavailable" class="text-sm text-[var(--dh-text-muted)]">No se pudieron consultar los contactos.</p>
            <p v-else-if="!clientContacts.length" class="text-sm text-[var(--dh-text-muted)]">Sin contactos operativos registrados.</p>
            <div v-for="contact in clientContacts" :key="contact.id" class="border-b border-[var(--dh-border)] py-2">
              <div class="flex flex-wrap items-center gap-2"><p class="text-sm font-semibold">{{ contact.name || 'Nombre no registrado' }}</p><DhBadge v-if="contact.isPrimary" variant="neutral">Principal</DhBadge></div>
              <p v-if="contact.jobTitle" class="text-xs text-[var(--dh-text-muted)]">{{ contact.jobTitle }}</p>
              <p class="break-all text-sm">{{ contact.email || 'Sin correo' }}</p><p class="text-xs text-[var(--dh-text-muted)]">{{ contact.phone || 'Sin teléfono' }}</p>
            </div>
          </div>
        </DhCard>
        <DhCard padding="sm" title="Trámites vinculados">
          <p v-if="!selectedWorkspace?.relatedCases" class="text-sm text-[var(--dh-text-muted)]">Consulta de vínculos no disponible.</p>
          <p v-else-if="!selectedWorkspace.relatedCases.length" class="text-sm text-[var(--dh-text-muted)]">No hay otros trámites vinculados visibles.</p>
          <div v-for="item in selectedWorkspace?.relatedCases || []" :key="item.id" class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dh-border)] py-2">
            <DhButton variant="secondary" size="sm" :label="item.idtra" @click="openCase(item.id)" />
            <span class="text-xs text-[var(--dh-text-muted)]">{{ item.modalityCode }}</span><DhBadge variant="neutral">{{ operationsLabel(item.status) }}</DhBadge>
          </div>
        </DhCard>
      </div>
      <template #footer>
        <div v-if="selected" class="flex flex-wrap items-center justify-end gap-2">
          <DhButton v-if="canCancel" class="mr-auto" variant="danger" :icon="Ban" label="Cancelar trámite" @click="openCancellation" />
          <DhButton variant="secondary" label="Cerrar" @click="closeDrawer" />
          <RouterLink :to="{ name: 'operations-case-detail', params: { id: selected.id } }" @click="closeDrawer">
            <DhButton :icon="ArrowUpRight" label="Abrir expediente completo" />
          </RouterLink>
        </div>
      </template>
    </DhDrawer>
  </div>
</template>

<style scoped>
.advanced-filters-enter-active,
.advanced-filters-leave-active {
  transition: grid-template-rows 200ms ease-out, opacity 200ms ease-out;
}

.advanced-filters-enter-active > div,
.advanced-filters-leave-active > div {
  overflow: hidden;
}

.advanced-filters-enter-from,
.advanced-filters-leave-to {
  grid-template-rows: 0fr;
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .advanced-filters-enter-active,
  .advanced-filters-leave-active {
    transition: none;
  }
}
</style>
