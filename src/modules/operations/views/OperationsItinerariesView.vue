<script setup lang="ts">
import { originCutoffLocal, originCutoffValue } from '../utils/originOperationalFields'
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { CalendarClock, Plus, RefreshCw, Edit3, ArrowUpRight } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { DhButton, DhInput, DhSelect } from '@/shared/components/atoms'
import { DhCard, DhDataTable, DhPagination, DhSearchInput, type DhTableColumn } from '@/shared/components/molecules'
import { DhDrawer, DhModal, DhPageHeader } from '@/shared/components/organisms'
import { useToastStore } from '@/core/stores/toastStore'
import { OPERATIONS_SCOPES, PRICING_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { consolidationItineraryApi as api, type ScheduleRow, type LinkedCase, type LinkedCasesPage } from '../services/consolidationItineraryApi'
import { useOperationsDashboardRealtime } from '../composables/useOperationsCaseRealtime'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import PricingLocationSearchSelect from '@/modules/pricing/components/PricingLocationSearchSelect.vue'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'
import { type RouteTerminal, routeOptions, resolveRouteId } from '../utils/routeCatalog'
import { itineraryActionAllowed } from '../utils/consolidationItineraryPermissions'
import { operationsLabel } from '../utils/caseOverview'

const auth = useAuthStore()
const toast = useToastStore()
const { locale } = useI18n()
const canCreate = ref(false)
const canViewCases = ref(false)
const scopes = OPERATIONS_SCOPES.granular
const mayCreate = computed(() => itineraryActionAllowed(canCreate.value, auth.hasScope(scopes.consolidationItinerariesCreate)))
const mayViewCases = computed(() => itineraryActionAllowed(canViewCases.value, auth.hasScope(scopes.consolidationItinerariesViewCases)))
function mayEdit(row: ScheduleRow | null) {
  return row ? itineraryActionAllowed(row.canEdit, auth.hasScope(row.source === 'PRICING'
    ? PRICING_SCOPES.granularOwnLcl.ownLclSchedulesEdit : scopes.consolidationItinerariesEdit)) : mayCreate.value
}
function mayLink(row: ScheduleRow | null) {
  return row?.source === 'OPERATIONS' && itineraryActionAllowed(row.canLink, auth.hasScope(scopes.consolidationItinerariesLinkCase))
}
const rows = ref<ScheduleRow[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(25)
const search = ref('')
const loading = ref(false)
const listError = ref('')
const selected = ref<ScheduleRow | null>(null)
const details = ref<LinkedCasesPage | null>(null)
const detailPage = ref(1)
const detailSize = ref(25)
const country = ref('')
const detailLoading = ref(false)
const detailError = ref('')

const modal = ref(false)
const saving = ref(false)
const linking = ref(false)
const linkIdtra = ref('')
const editRow = ref<ScheduleRow | null>(null)
const formError = ref('')
const pendingPricing = new Map<string, {version: number; cutoff: string | null; etd: string | null}>()
const form = reactive({ name: '', modality: 'LTL', originId: '', destinationId: '', cutoff: '', etd: '', cargoCutoffAt: '', documentCutoffAt: '' })
const polItems = ref<CatalogItemSelectDto[]>([])
const poeItems = ref<CatalogItemSelectDto[]>([])
const catalogLoading = ref(false)
const catalogError = ref('')
let catalogGeneration = 0
const routeTerminal = computed<RouteTerminal>(() => form.modality === 'AIR' ? 'APT' :
  ['FTL', 'LTL'].includes(form.modality) ? 'SD' : 'CY')
const polOptions = computed(() => routeOptions(polItems.value, routeTerminal.value))
const poeOptions = computed(() => routeOptions(poeItems.value, routeTerminal.value))
const selectedPol = computed(() => polOptions.value.find(x => x.value === form.originId))
const selectedPoe = computed(() => poeOptions.value.find(x => x.value === form.destinationId))
async function loadRouteCatalogs(restore = false) {
  const generation = ++catalogGeneration
  catalogLoading.value = true
  catalogError.value = ''
  try {
    const [pol, poe] = await Promise.all([
      CatalogItemsService.select({ catalogGroupSlug: 'pol' }),
      CatalogItemsService.select({ catalogGroupSlug: 'poe' }),
    ])
    if (disposed || generation !== catalogGeneration || !modal.value) return
    polItems.value = pol; poeItems.value = poe
    if (restore && !form.originId) form.originId = resolveRouteId(pol, routeTerminal.value, editRow.value?.origin)
    if (restore && !form.destinationId) form.destinationId = resolveRouteId(poe, routeTerminal.value, editRow.value?.destination)
  } catch {
    if (disposed || generation !== catalogGeneration) return
    polItems.value = []; poeItems.value = []
    catalogError.value = 'No fue posible cargar POL y POE. Vuelva a intentar.'
  } finally { if (!disposed && generation === catalogGeneration) catalogLoading.value = false }
}
function changeModality(value: string | number) {
  const previous = routeTerminal.value
  form.modality = String(value)
  if (routeTerminal.value !== previous) { form.originId = ''; form.destinationId = '' }
}
function refreshRouteCatalogs() { if (modal.value && !isPricing.value) void loadRouteCatalogs() }
let authorizationGeneration = 0
let listGeneration = 0
let detailGeneration = 0
let searchTimer: ReturnType<typeof setTimeout> | undefined
let disposed = false
const columns: DhTableColumn<ScheduleRow>[] = [
  { key: 'name', group: 'Consolidado', label: 'Consolidado' },
  { key: 'modality', group: 'Consolidado', label: 'Modalidad', width: '120px' },
  { key: 'gcfMaster', group: 'Consolidado', label: 'GCF Master' },
  { key: 'route', label: 'Ruta' },
  { key: 'cutoff', group: 'Fechas', label: 'Fecha de corte', width: '140px' },
  { key: 'etd', group: 'Fechas', label: 'Fecha de salida (ETD)', width: '160px' },
  { key: 'actions', label: '', width: '90px', align: 'right' },
]
const caseColumns: DhTableColumn<LinkedCase>[] = [
  { key: 'idtra', group: 'Trámite', label: 'Trámite' },
  { key: 'gcf', group: 'Trámite', label: 'GCF Hijo' },
  { key: 'modalityCode', group: 'Trámite', label: 'Modalidad' },
  { key: 'status', label: 'Estado' },
  { key: 'actions', label: '', align: 'right' },
]
const modalities = ['LCL', 'LTL', 'FCL', 'FTL', 'AIR'].map(value => ({ value, label: value === 'AIR' ? 'Aéreo' : value }))
function countryLabel(code?: string | null) {
  if (!code || code === 'UNSPECIFIED') return 'Destino pendiente'
  try { return new Intl.DisplayNames([locale.value], { type: 'region' }).of(code) || code }
  catch { return code }
}
const countryOptions = computed(() => [
  { value: '', label: 'Todos los países' },
  ...(details.value?.countries ?? []).map(row => ({ value: row.countryCode || 'UNSPECIFIED',
    label: countryLabel(row.countryCode) + ' (' + row.count + ')' })),
])
const isPricing = computed(() => editRow.value?.source === 'PRICING')
const validForm = computed(() => Boolean(form.etd && (!form.cutoff || form.cutoff <= form.etd)
  && (isPricing.value || (form.name.trim() && !catalogLoading.value && !catalogError.value && selectedPol.value && selectedPoe.value))))
function formatDate(value: string | null) {
  if (!value) return '—'
  const [year, month, day] = value.slice(0, 10).split('-')
  return day && month && year ? day + '/' + month + '/' + year : value
}
function overlay(row: ScheduleRow): ScheduleRow {
  const pending = pendingPricing.get(row.id)
  if (!pending) return row
  if (row.version >= pending.version) { pendingPricing.delete(row.id); return row }
  return { ...row, ...pending }
}
async function loadList() {
  const generation = ++listGeneration
  loading.value = true; listError.value = ''
  try {
    const result = await api.list(page.value, pageSize.value, search.value.trim())
    if (disposed || generation !== listGeneration) return
    rows.value = result.items.map(overlay); total.value = result.total; canCreate.value = result.canCreate === true; canViewCases.value = result.canViewCases === true
    if (editRow.value) { const latest = rows.value.find(row => row.id === editRow.value?.id); editRow.value = { ...editRow.value, canEdit: latest?.canEdit === true, canLink: latest?.canLink === true } }
    if (selected.value) {
      const latest = rows.value.find(row => row.id === selected.value?.id)
      if (latest) selected.value = latest
      else selected.value = { ...selected.value, canEdit: false, canLink: false }
    }
  } catch {
    if (disposed || generation !== listGeneration) return
    rows.value = []; total.value = 0; canCreate.value = false; canViewCases.value = false
    if (selected.value) selected.value = { ...selected.value, canEdit: false, canLink: false }
    if (editRow.value) editRow.value = { ...editRow.value, canEdit: false, canLink: false }
    listError.value = 'No fue posible cargar los itinerarios. Verifique su acceso a Operaciones.'
  } finally { if (!disposed && generation === listGeneration) loading.value = false }
}
async function loadDetails() {
  const id = selected.value?.id
  if (!id || !mayViewCases.value) return
  const generation = ++detailGeneration
  detailLoading.value = true; detailError.value = ''
  try {
    const result = await api.cases(id, detailPage.value, detailSize.value, country.value)
    if (disposed || generation !== detailGeneration || selected.value?.id !== id) return
    details.value = result
  } catch {
    if (disposed || generation !== detailGeneration || selected.value?.id !== id) return
    details.value = null; detailError.value = 'No fue posible consultar los trámites asociados.'
  } finally { if (!disposed && generation === detailGeneration) detailLoading.value = false }
}
function openDetail(row: ScheduleRow) {
  selected.value = row; details.value = null; detailPage.value = 1; country.value = ''; linkIdtra.value = ''
  void loadDetails()
}
function closeDetail() { ++detailGeneration; selected.value = null; details.value = null; linkIdtra.value = '' }
function openEdit(row: ScheduleRow | null) {
  if (!mayEdit(row)) return
  editRow.value = row; formError.value = ''
  Object.assign(form, { name: row?.name ?? '', modality: row?.modality ?? 'LTL', originId: '',
    destinationId: '', cutoff: row?.cutoff ?? '', etd: row?.etd ?? '', cargoCutoffAt: row?.cargoCutoffAt ?? '', documentCutoffAt: row?.documentCutoffAt ?? '' })
  ++catalogGeneration
  catalogLoading.value = false; catalogError.value = ''
  polItems.value = []; poeItems.value = []
  modal.value = true
  if (row?.source !== 'PRICING') void loadRouteCatalogs(true)
}
async function save() {
  if (!mayEdit(editRow.value) || !validForm.value || saving.value) return
  const generation = authorizationGeneration
  saving.value = true; formError.value = ''
  const row = editRow.value
  try {
    const dates = { cutoff: form.cutoff || null, etd: form.etd || null }
    if (row?.source === 'PRICING') {
      const result = await api.updatePricingDates(row.id, { ...dates, expectedVersion: row.version })
      if (disposed || generation !== authorizationGeneration) return
      pendingPricing.set(row.id, result)
      rows.value = rows.value.map(item => item.id === row.id ? { ...item, ...result } : item)
      if (selected.value && selected.value.id === row.id) selected.value = { ...selected.value, ...result }
      toast.success('Fechas guardadas en Pricing', 'Los trámites vinculados se actualizan automáticamente.')
    } else {
      if (!selectedPol.value || !selectedPoe.value) return
      const body = { name: form.name.trim(), modality: form.modality, origin: selectedPol.value.label,
        destination: selectedPoe.value.label, ...dates, cargoCutoffAt: form.cargoCutoffAt, documentCutoffAt: form.documentCutoffAt, expectedVersion: row?.version }
      if (row) await api.update(row.id, body)
      else await api.create(body)
      if (disposed || generation !== authorizationGeneration) return
      toast.success('Itinerario guardado')
    }
    modal.value = false
    await loadList()
    if (selected.value) await loadDetails()
  } catch (error) {
    if (disposed || generation !== authorizationGeneration) return
    formError.value = 'No se guardó. Verifique el permiso, el equipo responsable de la ruta y las fechas, o actualice el itinerario si otro usuario lo modificó.'
    toast.backendError(error, formError.value)
  } finally { if (generation === authorizationGeneration) saving.value = false }
}
async function link() {
  const id = selected.value?.id
  if (!id || !mayLink(selected.value) || !linkIdtra.value.trim() || linking.value) return
  const generation = authorizationGeneration
  linking.value = true
  try {
    await api.link(id, linkIdtra.value.trim())
    if (disposed || generation !== authorizationGeneration) return
    linkIdtra.value = ''
    await loadDetails()
    toast.success('Trámite vinculado')
  } catch (error) { if (!disposed && generation === authorizationGeneration) toast.backendError(error, 'No fue posible vincular el trámite. Revise el IDTRA, la modalidad y el equipo responsable.') }
  finally { if (generation === authorizationGeneration) linking.value = false }
}
function setPage(value: number) { page.value = value; void loadList() }
function setSize(value: number) { pageSize.value = value; page.value = 1; void loadList() }
function setDetailPage(value: number) { detailPage.value = value; void loadDetails() }
function setDetailSize(value: number) { detailSize.value = value; detailPage.value = 1; void loadDetails() }
function setCountry(value: string | number) { country.value = String(value); detailPage.value = 1; void loadDetails() }
watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => { page.value = 1; void loadList() }, 250)
})
async function reconcile() { await loadList(); if (selected.value) await loadDetails() }
function resetAuthorizationContext() {
  ++authorizationGeneration; ++listGeneration; ++detailGeneration; ++catalogGeneration
  pendingPricing.clear(); loading.value = false; detailLoading.value = false; saving.value = false; linking.value = false
  canCreate.value = false; canViewCases.value = false
  rows.value = []; total.value = 0
  closeDetail(); modal.value = false; editRow.value = null
  if (auth.hasScope(scopes.consolidationItinerariesView)) void loadList()
}
watch(() => [auth.userId, auth.sessionId], resetAuthorizationContext)
function refreshAuthorization() { resetAuthorizationContext() }
useOperationsDashboardRealtime(reconcile)
useRealtimeListRefresh({ prefixes: ['/api/pricing/rates', '/api/pricing', '/api/operations/consolidation-itineraries'],
  refresh: reconcile, isEditing: () => modal.value })
onMounted(() => { void loadList(); window.addEventListener('dhole:catalog:changed', refreshRouteCatalogs); window.addEventListener('dhole:auth:permissions-changed', refreshAuthorization) })
onBeforeUnmount(() => { window.removeEventListener('dhole:catalog:changed', refreshRouteCatalogs); window.removeEventListener('dhole:auth:permissions-changed', refreshAuthorization); ++catalogGeneration; disposed = true; ++listGeneration; ++detailGeneration; if (searchTimer) clearTimeout(searchTimer) })
</script>

<template>
  <div class="mx-auto w-full max-w-[1700px] space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
    <DhPageHeader title="Itinerarios" subtitle="Planificación de consolidados y trámites asociados." :icon="CalendarClock" :hide-excel-export="true">
      <template #actions>
        <DhButton label="Actualizar" variant="secondary" :icon="RefreshCw" :loading="loading" @click="reconcile" />
        <DhButton v-if="mayCreate" label="Crear itinerario" :icon="Plus" @click="openEdit(null)" />
      </template>
    </DhPageHeader>
    <DhCard padding="sm">
      <div class="mb-4 max-w-xl"><DhSearchInput v-model="search" placeholder="Buscar consolidado o ruta…" /></div>
      <p v-if="listError" role="alert" class="mb-4 text-sm text-red-500">{{ listError }}</p>
      <DhDataTable :columns="columns" :rows="rows" :loading="loading" empty-text="No hay itinerarios para los filtros seleccionados." @row-click="openDetail">
        <template #cell-name="{ row }">
          <div class="font-black">{{ row.name }}</div>
          <p class="text-xs text-[var(--dh-text-muted)]">{{ row.source === 'PRICING' ? 'Consolidado marítimo propio' : 'Operaciones' }}</p>
        </template>
        <template #cell-modality="{ row }">{{ row.modality === 'AIR' ? 'Aéreo' : row.modality }}</template>
        <template #cell-gcfMaster="{ row }">{{ row.gcfMaster || '—' }}</template>
        <template #cell-route="{ row }">{{ row.origin || 'Pendiente' }} → {{ row.destination || 'Pendiente' }}</template>
        <template #cell-cutoff="{ row }">{{ formatDate(row.cutoff) }}</template>
        <template #cell-etd="{ row }">{{ formatDate(row.etd) }}</template>
        <template #cell-actions="{ row }"><DhButton v-if="mayEdit(row)" label="Editar" variant="secondary" :icon="Edit3" @click="openEdit(row)" /></template>
      </DhDataTable>
      <DhPagination class="mt-4" :page="page" :page-size="pageSize" :total="total" @update:page="setPage" @update:page-size="setSize" />
    </DhCard>
    <DhDrawer :open="Boolean(selected)" :title="selected?.name || 'Itinerario'" size="xl" @close="closeDetail">
      <div v-if="selected" class="space-y-4">
        <DhCard title="Calendario del consolidado" padding="sm">
          <div class="grid gap-3 sm:grid-cols-2">
            <div><p class="text-xs text-[var(--dh-text-muted)]">Modalidad</p><p class="font-bold">{{ selected.modality }}</p></div>
            <div v-if="selected.gcfMaster"><p class="text-xs text-[var(--dh-text-muted)]">GCF Master</p><p class="font-bold">{{ selected.gcfMaster }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Ruta</p><p class="font-bold">{{ selected.origin || 'Pendiente' }} → {{ selected.destination || 'Pendiente' }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">Fecha de corte</p><p class="font-bold">{{ formatDate(selected.cutoff) }}</p></div>
            <div><p class="text-xs text-[var(--dh-text-muted)]">ETD</p><p class="font-bold">{{ formatDate(selected.etd) }}</p></div>
          </div>
          <template #actions><DhButton v-if="mayEdit(selected)" label="Editar" variant="secondary" :icon="Edit3" @click="openEdit(selected)" /></template>
        </DhCard>
        <DhCard title="Trámites asociados" subtitle="Agrupados por país de destino, según su alcance operativo." padding="sm">
          <div v-if="mayLink(selected)" class="mb-4 flex flex-wrap items-end gap-2">
            <div class="min-w-0 flex-1"><DhInput v-model="linkIdtra" label="IDTRA" placeholder="Número de trámite" :disabled="linking" /></div>
            <DhButton label="Vincular trámite" :disabled="!linkIdtra.trim()" :loading="linking" @click="link" />
          </div>
          <p v-if="!mayViewCases" class="text-sm text-[var(--dh-text-muted)]">No tiene permiso para consultar los trámites asociados.</p>
          <div v-if="mayViewCases" class="mb-4 max-w-sm"><DhSelect label="País de destino" :model-value="country" :options="countryOptions" @update:model-value="setCountry" /></div>
          <p v-if="mayViewCases && detailError" role="alert" class="text-sm text-red-500">{{ detailError }}</p>
          <p v-else-if="mayViewCases && detailLoading && !details" class="text-sm text-[var(--dh-text-muted)]">Cargando trámites…</p>
          <p v-else-if="mayViewCases && !details?.total" class="text-sm text-[var(--dh-text-muted)]">No hay trámites asociados visibles.</p>
          <div v-for="group in mayViewCases ? (details?.groups ?? []) : []" :key="group.countryCode" class="mb-4 space-y-2">
            <h3 class="font-black">{{ countryLabel(group.countryCode) }} <span class="text-xs text-[var(--dh-text-muted)]">({{ details?.countries.find(x => (x.countryCode || 'UNSPECIFIED') === group.countryCode)?.count ?? group.cases.length }})</span></h3>
            <p v-if="group.cases.find(row => row.gcfMasterCountry)?.gcfMasterCountry" class="text-sm text-[var(--dh-text-muted)]">Master país: {{ group.cases.find(row => row.gcfMasterCountry)?.gcfMasterCountry }}</p>
            <DhDataTable :columns="caseColumns" :rows="group.cases" :loading="detailLoading" @row-click="$router.push({name:'operations-case-detail',params:{id:$event.caseId}})">
              <template #cell-gcf="{ row }">{{ row.gcf || '—' }}</template>
              <template #cell-status="{ row }">{{ operationsLabel(row.status) }}</template>
              <template #cell-actions="{ row }"><RouterLink :to="{name:'operations-case-detail',params:{id:row.caseId}}" class="inline-flex items-center gap-1 font-semibold text-[var(--dh-primary)]">Abrir <ArrowUpRight class="h-4 w-4" /></RouterLink></template>
            </DhDataTable>
          </div>
          <DhPagination v-if="mayViewCases && details" :page="detailPage" :page-size="detailSize" :total="details.total" @update:page="setDetailPage" @update:page-size="setDetailSize" />
        </DhCard>
      </div>
    </DhDrawer>
    <DhModal :open="modal" :title="editRow ? 'Editar itinerario' : 'Crear itinerario'" size="lg" @close="!saving && (modal = false)">
      <div class="space-y-4">
        <p v-if="isPricing" class="text-sm text-[var(--dh-text-muted)]">Las fechas se guardan directamente en Pricing y se propagan a los trámites asociados.</p>
        <DhInput v-model="form.name" label="Nombre del consolidado" :disabled="isPricing || saving" />
        <DhSelect :model-value="form.modality" label="Modalidad" :options="modalities" :disabled="Boolean(editRow) || saving" @update:model-value="changeModality" />
        <div class="grid gap-3 sm:grid-cols-2">
          <template v-if="isPricing">
            <DhInput :model-value="editRow?.origin ?? ''" label="Origen (POL)" disabled />
            <DhInput :model-value="editRow?.destination ?? ''" label="Destino (POE)" disabled />
          </template>
          <template v-else>
            <div>
              <PricingLocationSearchSelect v-model="form.originId" label="Origen (POL)" placeholder="Buscar origen" search-placeholder="Ciudad, puerto, aeropuerto o código…" :options="polOptions" :terminal-type="routeTerminal" :disabled="saving || catalogLoading" />
              <p v-if="editRow?.origin && !selectedPol && !catalogLoading" class="mt-1 text-xs text-[var(--dh-text-muted)]">Origen registrado: {{ editRow.origin }}. Seleccione su ubicación del catálogo.</p>
            </div>
            <div>
              <PricingLocationSearchSelect v-model="form.destinationId" label="Destino (POE)" placeholder="Buscar destino" search-placeholder="Ciudad, puerto, aeropuerto o código…" :options="poeOptions" :terminal-type="routeTerminal" :disabled="saving || catalogLoading" />
              <p v-if="editRow?.destination && !selectedPoe && !catalogLoading" class="mt-1 text-xs text-[var(--dh-text-muted)]">Destino registrado: {{ editRow.destination }}. Seleccione su ubicación del catálogo.</p>
            </div>
            <div v-if="catalogLoading || catalogError || !polOptions.length || !poeOptions.length" class="sm:col-span-2 flex items-center gap-2">
              <p class="text-sm text-[var(--dh-text-muted)]" role="status">{{ catalogLoading ? 'Cargando ubicaciones…' : catalogError || 'No hay ubicaciones activas para esta modalidad.' }}</p>
              <DhButton v-if="!catalogLoading" label="Reintentar" variant="secondary" :disabled="saving" @click="loadRouteCatalogs()" />
            </div>
          </template>
          <DhInput v-model="form.cutoff" type="date" label="Fecha de corte" :max="form.etd || undefined" :disabled="saving" />
          <template v-if="editRow?.source !== 'PRICING'">
            <DhInput type="datetime-local" label="Cutoff de recepción (hora CR)" :model-value="originCutoffLocal(form.cargoCutoffAt)" :disabled="saving" @update:model-value="form.cargoCutoffAt = originCutoffValue(form.cargoCutoffAt, $event)" />
            <DhInput type="datetime-local" label="Cutoff documental (hora CR)" :model-value="originCutoffLocal(form.documentCutoffAt)" :disabled="saving" @update:model-value="form.documentCutoffAt = originCutoffValue(form.documentCutoffAt, $event)" />
          </template>
          <DhInput v-model="form.etd" type="date" label="Fecha de salida (ETD)" :min="form.cutoff || undefined" :disabled="saving" />
        </div>
        <p v-if="formError" role="alert" class="text-sm text-red-500">{{ formError }}</p>
      </div>
      <template #footer><div class="flex justify-end gap-2"><DhButton label="Cancelar" variant="secondary" :disabled="saving" @click="modal = false" /><DhButton label="Guardar" :disabled="!validForm || !mayEdit(editRow)" :loading="saving" @click="save" /></div></template>
    </DhModal>
  </div>
</template>
