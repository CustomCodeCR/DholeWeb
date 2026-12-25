<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { History, RefreshCw, ArrowUpRight } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { DhBadge, DhButton, DhInput, DhSelect } from '@/shared/components/atoms'
import { DhCard, DhDataTable, DhPagination, DhSearchInput, type DhTableColumn } from '@/shared/components/molecules'
import { DhDrawer, DhPageHeader } from '@/shared/components/organisms'
import { useAuthStore } from '@/core/stores/authStore'
import { operationsApi, type OperationsGcfRow } from '../services/operationsApi'
import { useOperationsDashboardRealtime } from '../composables/useOperationsCaseRealtime'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'

const auth = useAuthStore()
const router = useRouter()
const rows = ref<OperationsGcfRow[]>([])
const people = ref<Record<string, string>>({})
const total = ref(0)
const page = ref(1)
const pageSize = ref(25)
const search = ref('')
const year = ref('')
const kind = ref('')
const state = ref('')
const country = ref('')
const modality = ref('')
const loading = ref(false)
const error = ref('')
const selected = ref<OperationsGcfRow | null>(null)
const canRead = computed(() => auth.hasScope('operations.case.read'))
const canConfigure = computed(() => ['SuperAdmin','SuperUsuario','SuperUser'].some(role => auth.hasRole(role)))
const kindLabels: Record<string,string> = { MANUAL:'Manual', INDIVIDUAL:'Automático individual', MASTER:'Master', COUNTRY:'Master país', CHILD:'Hijo', LEGACY:'Histórico sin conciliar' }
const kindOptions = [{value:'',label:'Todos los tipos'}, ...Object.entries(kindLabels).map(([value,label]) => ({value,label}))]
const stateOptions = [{value:'',label:'Todos los estados'},{value:'ACTIVE',label:'Vigente'},{value:'RETIRED',label:'Retirado'}]
const modalityOptions = [{value:'',label:'Todas las modalidades'}, ...['FCL','LCL','FTL','LTL','AIR','AIRCONSOL','MULTIMODAL'].map(value => ({value,label:value === 'AIR' ? 'Aéreo' : value}))]
const columns: DhTableColumn<OperationsGcfRow>[] = [
  {key:'code',label:'GCF'}, {key:'kind',label:'Tipo'}, {key:'case',label:'IDTRA'},
  {key:'schedule',label:'Consolidado'}, {key:'country',label:'País'},
  {key:'state',label:'Estado'}, {key:'issuedAtUtc',label:'Fecha de registro'},
  {key:'issuedBy',label:'Registrado por'}, {key:'actions',label:'',align:'right'}
]
let generation = 0
let disposed = false
let timer: ReturnType<typeof setTimeout> | undefined
function formatDate(value?: string | null) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('es-CR', {dateStyle:'short',timeStyle:'short',timeZone:'America/Costa_Rica'}).format(new Date(value))
}
function person(id?: string | null) { return id ? people.value[id] || 'Usuario no disponible' : 'No registrado' }
function countryLabel(code?: string | null) {
  if (!code) return '—'
  try { return new Intl.DisplayNames(['es'], {type:'region'}).of(code) || code } catch { return code }
}
async function load() {
  if (!canRead.value || disposed) { rows.value = []; people.value = {}; total.value = 0; selected.value = null; return }
  const actor = auth.userId
  const request = ++generation
  loading.value = true; error.value = ''
  try {
    const result = await operationsApi.gcfHistory(page.value,pageSize.value,{
      q:search.value.slice(0,120),year:year.value,kind:kind.value,state:state.value,country:country.value.toUpperCase(),modality:modality.value
    })
    if (disposed || request !== generation || actor !== auth.userId || !canRead.value) return
    rows.value = result.items; total.value = result.total; people.value = result.people || {}
    if (selected.value) selected.value = rows.value.find(row => row.id === selected.value?.id) || null
    if (!rows.value.length && total.value && page.value > 1) {
      page.value = Math.max(1, Math.ceil(total.value / pageSize.value)); await load()
    }
  } catch {
    if (disposed || request !== generation) return
    rows.value = []; people.value = {}; total.value = 0; selected.value = null
    error.value = 'No se pudo cargar el histórico GCF. Verifique su acceso e intente nuevamente.'
  } finally { if (!disposed && request === generation) loading.value = false }
}
function setPage(value:number) { page.value = value; void load() }
function setSize(value:number) { pageSize.value = value; page.value = 1; void load() }
function showHierarchy(code:string) { selected.value = null; search.value = code; kind.value = ''; state.value = ''; country.value = ''; year.value = ''; modality.value = ''; page.value = 1 }
function openCase(id:string) { void router.push({name:'operations-case-detail',params:{id}}) }
watch([search,year,kind,state,country,modality], () => {
  if (timer) clearTimeout(timer)
  ++generation; selected.value = null
  timer = setTimeout(() => {
    if (year.value && (!/^\d{4}$/.test(year.value) || Number(year.value) < 1)) { loading.value = false; return }
    if (country.value && !/^[A-Za-z]{2}$/.test(country.value)) { loading.value = false; return }
    page.value = 1; void load()
  },250)
})
watch([() => auth.userId, canRead], () => { ++generation; rows.value = []; people.value = {}; total.value = 0; selected.value = null; page.value = 1; void load() })
useOperationsDashboardRealtime(load)
useRealtimeListRefresh({prefixes:['/api/operations/gcf-references','/api/operations/cases','/api/operations/consolidation-itineraries'],refresh:load,isEditing:()=>false})
onMounted(() => { void load() })
onBeforeUnmount(() => { disposed = true; ++generation; if(timer) clearTimeout(timer) })
</script>

<template>
  <div class="mx-auto w-full max-w-[1700px] space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
    <DhPageHeader title="Histórico GCF" subtitle="Referencias emitidas, vigentes y retiradas; trámites y consolidados vinculados." :icon="History">
      <template #actions>
        <DhButton v-if="canConfigure" label="Configurar consecutivo" variant="secondary" @click="router.push({name:'operations-cases',query:{sequence:'gcf'}})" />
        <DhButton label="Actualizar" variant="secondary" :icon="RefreshCw" :loading="loading" @click="load" />
      </template>
    </DhPageHeader>
    <DhCard padding="sm">
      <div class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div class="sm:col-span-2 lg:col-span-3"><DhSearchInput v-model="search" placeholder="Buscar GCF, IDTRA o consolidado…" /></div>
        <DhInput v-model="year" label="Año" type="number" :min="1" :max="9999" placeholder="Todos" />
        <DhSelect label="Tipo" :model-value="kind" :options="kindOptions" @update:model-value="kind = String($event)" />
        <DhSelect label="Estado" :model-value="state" :options="stateOptions" @update:model-value="state = String($event)" />
        <DhInput v-model="country" label="País (ISO de 2 letras)" :maxlength="2" placeholder="Ej. HN" />
        <DhSelect label="Modalidad" :model-value="modality" :options="modalityOptions" @update:model-value="modality = String($event)" />
      </div>
      <p v-if="error" role="alert" class="mb-4 text-sm text-red-500">{{ error }}</p>
      <p class="mb-3 text-xs text-[var(--dh-text-muted)]">{{ total }} referencias autorizadas · Fechas de Costa Rica · Excel exporta la página visible.</p>
      <DhDataTable :sticky-actions="false" :columns="columns" :rows="rows" :loading="loading" empty-text="No hay referencias GCF para los filtros seleccionados." @row-click="selected = $event">
        <template #cell-code="{row}"><div class="font-bold break-words">{{ row.code }}</div><p v-if="row.parentCode" class="text-xs text-[var(--dh-text-muted)]">{{ row.parentCode }}</p></template>
        <template #cell-kind="{row}">{{ kindLabels[row.kind] || row.kind }}</template>
        <template #cell-case="{row}">{{ row.case?.idtra || '—' }}</template>
        <template #cell-schedule="{row}">{{ row.schedule?.name || '—' }}</template>
        <template #cell-country="{row}">{{ countryLabel(row.country) }}</template>
        <template #cell-state="{row}"><DhBadge :variant="row.retiredAtUtc ? 'neutral' : 'success'">{{ row.retiredAtUtc ? 'Retirado' : 'Vigente' }}</DhBadge></template>
        <template #cell-issuedAtUtc="{row}">{{ formatDate(row.issuedAtUtc) }}</template>
        <template #cell-issuedBy="{row}">{{ person(row.issuedBy) }}</template>
        <template #cell-actions="{row}"><DhButton v-if="row.case" variant="secondary" size="sm" label="Abrir trámite" :icon="ArrowUpRight" @click="openCase(row.case.id)" /><DhButton v-else-if="row.kind === 'MASTER' || row.kind === 'COUNTRY'" variant="secondary" size="sm" label="Ver referencias" @click="showHierarchy(row.code)" /></template>
      </DhDataTable>
      <DhPagination class="mt-4" :page="page" :page-size="pageSize" :total="total" @update:page="setPage" @update:page-size="setSize" />
    </DhCard>
    <DhDrawer :open="Boolean(selected)" :title="selected?.code || 'GCF'" size="lg" @close="selected = null">
      <DhCard v-if="selected" title="Trazabilidad de la referencia" padding="sm">
        <dl class="grid gap-3 sm:grid-cols-2">
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Tipo</dt><dd class="font-semibold">{{ kindLabels[selected.kind] || selected.kind }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Estado</dt><dd>{{ selected.retiredAtUtc ? 'Retirado' : 'Vigente' }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Registrado el</dt><dd>{{ formatDate(selected.issuedAtUtc) }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Registrado por</dt><dd>{{ person(selected.issuedBy) }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Retirado el</dt><dd>{{ formatDate(selected.retiredAtUtc) }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Retirado por</dt><dd>{{ person(selected.retiredBy) }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Referencia padre</dt><dd>{{ selected.parentCode || '—' }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">País</dt><dd>{{ countryLabel(selected.country) }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Trámite</dt><dd>{{ selected.case?.idtra || '—' }}</dd></div>
          <div><dt class="text-xs text-[var(--dh-text-muted)]">Consolidado</dt><dd>{{ selected.schedule?.name || '—' }}</dd></div>
        </dl>
        <p v-if="!selected.issuedBy" class="mt-3 text-xs text-[var(--dh-text-muted)]">Registro previo o migrado: la identidad de emisión no se ha registrado en el índice histórico.</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <DhButton v-if="selected.case" label="Abrir trámite" :icon="ArrowUpRight" @click="openCase(selected.case.id)" />
          <DhButton v-if="selected.parentCode" variant="secondary" label="Ver familia GCF" @click="showHierarchy(selected.parentCode)" />
          <DhButton v-else-if="selected.kind === 'MASTER'" variant="secondary" label="Ver referencias hijas" @click="showHierarchy(selected.code)" />
        </div>
      </DhCard>
    </DhDrawer>
  </div>
</template>
