<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown, Search, X } from 'lucide-vue-next'
import { crmError, crmPath, crmRequest } from '@/modules/crm/services/crmApi'

interface PricingCrmClient {
  kind?: 'account' | 'lead'
  id: string
  displayName: string
  legalName: string
  taxId?: string | null
  countryId?: string | null
  executiveUserId: string
  isCastroFallasExecutive: boolean
  executiveName: string
}
interface ClientPage {
  originPartyRole?: string
  items: PricingCrmClient[]
  total: number
  page: number
  pageSize: number
}
const props = withDefaults(defineProps<{
  modelValue: string
  mode: 'request' | 'create' | 'operations'
  sellerUserId?: string
  initialName?: string
  disabled?: boolean
  inlineResults?: boolean
  error?: string
  label?: string
  originPartyRole?: 'shipper' | 'consignee' | 'notify'
  excludedIds?: string[]
}>(), {sellerUserId:'',initialName:'',disabled:false,inlineResults:false,error:''})
const emit = defineEmits<{
  'update:modelValue': [id:string]
  selected: [client:PricingCrmClient|null]
}>()
const query = ref('')
const current = ref<PricingCrmClient|null>(null)
const items = ref<PricingCrmClient[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const failure = ref('')
const open = ref(false)
const rootRef = ref<HTMLDivElement | null>(null)
const anchorRef = ref<HTMLDivElement | null>(null)
const menuRef = ref<HTMLDivElement | null>(null)
const menuStyle = ref<Record<string, string>>({})
function positionMenu() {
  if (!open.value || props.inlineResults || !anchorRef.value) return
  const anchor = anchorRef.value.getBoundingClientRect()
  const topbar = document.querySelector('.dh-app-topbar')?.getBoundingClientRect().bottom ?? 0
  const top = Math.max(8, topbar + 8)
  if (anchor.bottom <= top || anchor.top >= window.innerHeight - 8 || anchor.width <= 0) { open.value = false; return }
  const width = Math.min(anchor.width, window.innerWidth - 24)
  const left = Math.max(12, Math.min(anchor.left, window.innerWidth - width - 12))
  const below = window.innerHeight - anchor.bottom - 16
  const above = anchor.top - top - 8
  const openAbove = below < 280 && above > below
  menuStyle.value = { left: `${left}px`, width: `${width}px`, maxHeight: `${Math.max(60, Math.min(288, openAbove ? above : below))}px`,
    ...(openAbove ? { bottom: `${window.innerHeight - anchor.top + 8}px`, top: 'auto' } : { top: `${anchor.bottom + 8}px`, bottom: 'auto' }) }
}
function handleOutsidePointer(event: PointerEvent) {
  const target = event.target
  if (open.value && target instanceof Node && !rootRef.value?.contains(target) && !menuRef.value?.contains(target)) open.value = false
}
watch(open, async visible => { if (visible) { await nextTick(); positionMenu() } })
watch(() => props.disabled, disabled => { if (disabled) open.value = false })
let requestId = 0
let linkedClientLookupId = 0

// Old QUOs populate only the CRM client ID and display name. Recover the
// authoritative seller from CRM instead of trusting the historical snapshot.
async function hydrateLinkedClient(id: string) {
  if (!id || current.value?.id === id) return
  const seq = ++linkedClientLookupId
  try {
    const params = new URLSearchParams({
      mode: props.mode,
      selectedClientId: id,
      ...(props.originPartyRole ? { originPartyRole: props.originPartyRole } : {}),
      pageSize: '1',
      ...(props.sellerUserId ? { sellerUserId: props.sellerUserId } : {}),
    })
    const result = await crmRequest<ClientPage>(crmPath('pricing-client-options') + '?' + params)
    if (seq !== linkedClientLookupId || props.modelValue !== id) return
    if (props.originPartyRole && result.originPartyRole !== props.originPartyRole) throw new Error('Filtro CRM no disponible.')
    const client = result.items.find(item => item.id.toLowerCase() === id.toLowerCase())
    if (!client) {
      failure.value = 'La cuenta vinculada no está disponible en CRM. Revise sus permisos o seleccione una cuenta vigente.'
      return
    }
    current.value = client
    query.value = client.displayName
    failure.value = ''
    emit('selected', client)
  } catch (cause) {
    if (seq === linkedClientLookupId && props.modelValue === id)
      failure.value = 'No se pudo verificar el ejecutivo de la cuenta en CRM: ' + crmError(cause)
  }
}
let searchTimer: ReturnType<typeof setTimeout> | undefined
const canLoadMore = computed(() => items.value.length < total.value)
async function load(reset=true) {
  if(reset)page.value=1
  const seq=++requestId
  loading.value=true
  failure.value=''
  try{
    const params=new URLSearchParams({
      mode:props.mode, page:String(page.value),
      ...(props.originPartyRole ? { originPartyRole: props.originPartyRole } : {}),
      ...(props.sellerUserId?{sellerUserId:props.sellerUserId}:{}),
      ...(query.value.trim()?{q:query.value.trim()}:{}),
    })
    const result=await crmRequest<ClientPage>(crmPath('pricing-client-options')+'?'+params)
    if(seq!==requestId)return
    if (props.originPartyRole && result.originPartyRole !== props.originPartyRole) throw new Error('Filtro CRM no disponible.')
    items.value=reset?result.items:[...items.value,...result.items.filter(x=>!items.value.some(y=>x.id===y.id))]
    total.value=result.total
  }catch(cause){
    if(seq!==requestId)return
    if(reset){items.value=[];total.value=0}
    failure.value=crmError(cause)
  }finally{
    if(seq===requestId)loading.value=false
  }
}
function debounceSearch(){
  if(searchTimer)clearTimeout(searchTimer)
  searchTimer=setTimeout(()=>{void load()},280)
}
const visibleItems = computed(() => items.value.filter(item => item.id === props.modelValue || !props.excludedIds?.includes(item.id)))
function choose(client:PricingCrmClient){
  if (props.excludedIds?.includes(client.id) && client.id !== props.modelValue) return
  current.value=client
  query.value=client.displayName
  emit('update:modelValue',client.id)
  emit('selected',client)
  open.value=false
}
function clear(){
  current.value=null
  query.value=''
  emit('update:modelValue','')
  emit('selected',null)
  open.value=true
  void load()
}
function typeSearch(value:string){
  query.value=value
  if(!props.originPartyRole && current.value && value!==current.value.displayName){
    current.value=null
    emit('update:modelValue','')
    emit('selected',null)
  }
  open.value=true
  debounceSearch()
}
async function nextPage(){
  if(loading.value || !canLoadMore.value)return
  page.value++
  await load(false)
}
watch(()=>[props.mode,props.sellerUserId,props.originPartyRole] as const,()=>{
  ++requestId
  if(searchTimer)clearTimeout(searchTimer)
  // Restore the saved commercial label even for legacy QUOs without a CRM ID.
  query.value = props.initialName
  items.value=[]
  current.value=null
  if (!props.originPartyRole) void load()
},{immediate:true})
watch(() => [props.modelValue, props.mode, props.sellerUserId, props.originPartyRole] as const, ([id]) => {
  ++linkedClientLookupId
  if (!id) {
    current.value = null
    // Do not make a historical quote look like it never had a client.
    // An ID-less name is display-only until a real CRM record is chosen.
    query.value = props.initialName
    return
  }
  if (current.value?.id !== id) void hydrateLinkedClient(id)
}, { immediate: true })
watch(() => [props.modelValue, props.initialName] as const, ([id, label]) => {
  if (id && current.value?.id !== id) query.value = label
  else if (!id && !current.value) query.value = label
})
function onCrmCollectionChanged(event: Event) {
  const detail = (event as CustomEvent<{ endpoint?: string }>).detail
  if (!detail?.endpoint?.startsWith('/api/crm/accounts') &&
      !detail?.endpoint?.startsWith('/api/crm/leads')) return
  // Refresh only visible choices, never reset an already selected client.
  if (open.value) void load()
}
onMounted(() => {
  window.addEventListener('dhole:data:changed', onCrmCollectionChanged)
  document.addEventListener('pointerdown', handleOutsidePointer, true)
  window.addEventListener('scroll', positionMenu, true)
  window.addEventListener('resize', positionMenu)
})
onBeforeUnmount(() => {
  window.removeEventListener('dhole:data:changed', onCrmCollectionChanged)
  document.removeEventListener('pointerdown', handleOutsidePointer, true)
  window.removeEventListener('scroll', positionMenu, true)
  window.removeEventListener('resize', positionMenu)
  ++requestId
  if (searchTimer) clearTimeout(searchTimer)
})
</script>
<template>
  <div ref="rootRef" class="relative min-w-0">
    <label class="mb-1.5 block text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
      {{ label || (mode === 'operations' ? 'Cuenta CRM *' : 'Cuenta o prospecto CRM *') }}
    </label>
    <div ref="anchorRef" class="relative">
      <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dh-primary)]"/>
      <input type="search" :value="query" :disabled="disabled"
        :aria-invalid="!!error" autocomplete="off" :placeholder="mode === 'operations' ? 'Buscar cuenta por nombre o cédula…' : 'Buscar cuenta o prospecto por nombre o cédula…'"
        class="h-11 w-full rounded-[18px] border border-[var(--dh-border)] bg-[var(--dh-input)] pl-10 pr-10 text-sm font-semibold outline-none dh-focus-primary disabled:opacity-60"
        @input="typeSearch(($event.target as HTMLInputElement).value)"
        @focus="open=true;void load()" @keydown.escape="open=false"/>
      <button v-if="modelValue&&!disabled" type="button" :aria-label="label ? 'Quitar ' + label : 'Quitar cliente'"
        class="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 hover:bg-[var(--dh-card-hover)]"
        @click="clear"><X class="h-4 w-4"/></button>
      <ChevronDown v-else class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dh-text-muted)]"/>
    </div>
    <p v-if="error" role="alert" class="mt-1 text-xs font-semibold text-red-500">{{error}}</p>
    <p v-if="failure" role="alert" class="mt-1 text-xs text-red-500">{{failure}}</p>
    <p v-if="!modelValue && initialName.trim()" role="status" class="mt-1 text-xs text-[var(--dh-text-muted)]">Esta QUO conserva el nombre histórico del cliente, pero no tiene un vínculo CRM. Seleccione una cuenta o prospecto para vincularla antes de guardar.</p>
    <Teleport to="body" :disabled="inlineResults">
    <div
      v-if="open && !disabled"
      ref="menuRef"
      class="w-full overflow-y-auto rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card-solid)] p-1.5 text-[var(--dh-text)] shadow-2xl"
      :class="inlineResults ? 'relative z-10 mt-2 max-h-60' : 'fixed z-[120] max-h-72'"
      :style="inlineResults ? undefined : menuStyle"
      @keydown.escape.stop="open = false"
    >
      <button v-for="client in visibleItems" :key="client.id" type="button"
        class="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-[var(--dh-card-hover)]"
        @click="choose(client)">
        <span class="min-w-0">
          <span class="flex items-center gap-2">
            <span class="truncate text-sm font-bold">{{client.displayName}}</span>
            <span class="shrink-0 rounded-md border border-[var(--dh-border)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--dh-text-muted)]">{{client.kind === 'lead' ? 'Prospecto' : 'Cuenta'}}</span>
          </span>
          <span class="block truncate text-xs text-[var(--dh-text-muted)]">
            {{client.taxId || client.legalName}}<template v-if="!originPartyRole"> · {{client.executiveName}}</template>
          </span>
        </span>
        <Check v-if="client.id===modelValue" class="h-4 w-4 shrink-0 text-[var(--dh-primary)]"/>
      </button>
      <p v-if="loading" class="p-3 text-center text-xs text-[var(--dh-text-muted)]">Buscando cuentas…</p>
      <p v-else-if="!items.length && !failure" class="p-3 text-center text-xs text-[var(--dh-text-muted)]">No hay cuentas o prospectos disponibles para esta búsqueda.</p>
      <button v-if="canLoadMore && !loading" type="button"
        class="w-full rounded-lg px-3 py-2 text-xs font-bold text-[var(--dh-primary)] hover:bg-[var(--dh-card-hover)]"
        @click="nextPage">Ver más resultados ({{items.length}} de {{total}})</button>
    </div>
    </Teleport>
  </div>
</template>
