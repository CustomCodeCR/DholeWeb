<script setup lang="ts">
import { useToastStore, toastText } from '@/core/stores/toastStore'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Boxes, RefreshCw } from 'lucide-vue-next'
import { DhBadge, DhButton, DhInput, DhSelect, DhTextarea } from '@/shared/components/atoms'
import { DhCard, DhDataTable, DhPagination, type DhTableColumn } from '@/shared/components/molecules'
import { DhModal, DhPageHeader } from '@/shared/components/organisms'
import DhDropZone from '@/shared/components/molecules/DhDropZone.vue'
import PricingCrmClientSelect from '@/modules/pricing/components/PricingCrmClientSelect.vue'
import { useAuthStore } from '@/core/stores/authStore'
import { StorageService } from '@/core/services/storageService'
import { operationsApi, type InventoryDetail, type InventoryRow, type InventoryMovement, type DestinationOption } from '../services/operationsApi'
import { useOperationsDashboardRealtime } from '../composables/useOperationsCaseRealtime'

const toast = useToastStore()
const auth=useAuthStore()
const canRead=computed(()=>auth.hasScope('operations.inventory.read')&&auth.hasScope('operations.case.read'))
const canWrite=computed(()=>canRead.value&&auth.hasScope('operations.inventory.write'))
const canReconcile=computed(()=>canRead.value&&auth.hasScope('operations.inventory.reconcile'))
const countries=[{value:'GT',label:'Guatemala'},{value:'SV',label:'El Salvador'},{value:'HN',label:'Honduras'},{value:'NI',label:'Nicaragua'},{value:'CO',label:'Colombia'},{value:'CW',label:'Curazao'},{value:'CR',label:'Costa Rica'},{value:'PA',label:'Panamá'}]
const country=ref(''), page=ref(1), size=ref(25), total=ref(0), rows=ref<InventoryRow[]>([])
const selected=ref(''), detail=ref<InventoryDetail|null>(null), movementPage=ref(1)
const loading=ref(false), busy=ref(false), error=ref(''), stale=ref(false)
const action=ref<''|'create'|'move'|'count'|'reconcile'>('')
const createCountry=ref('GT'), account=ref(''), warehouse=ref(''), reference=ref(''), warehouses=ref<DestinationOption[]>([])
const kind=ref('IN'), quantity=ref(''), reason=ref(''), occurred=ref(''), linkedCase=ref('')
const document=ref<File|null>(null), uploaded=ref(''), requestId=ref(''), expectedVersion=ref(0)
const currentCount=computed(()=>detail.value?.counts[0])
const countCurrent=computed(()=>!!currentCount.value&&!!detail.value&&
  (currentCount.value.countVersion===detail.value.item.version||!!currentCount.value.reconciledAtUtc&&currentCount.value.countVersion+1===detail.value.item.version))
const difference=computed(()=>currentCount.value?currentCount.value.physical-currentCount.value.registered:null)
const accuracy=computed(()=>{const c=currentCount.value;if(!c)return null;const max=Math.max(c.registered,c.physical);return max===0?100:100*(1-Math.abs(c.registered-c.physical)/max)})
const needsDocument=computed(()=>action.value==='move'||action.value==='count'||action.value==='reconcile'&&difference.value!==0)
const validQuantity=computed(()=>quantity.value.trim()!==''&&Number.isFinite(Number(quantity.value))&&Number(quantity.value)>=0&&/^[0-9]+(?:\.[0-9]{1,3})?$/.test(quantity.value))
const ready=computed(()=>!busy.value&&!stale.value&& (action.value==='create'?canWrite.value&&!!account.value&&!!warehouse.value&&!!reference.value.trim():
  !!detail.value&&(!needsDocument.value||!!document.value||!!uploaded.value)&&
  (action.value==='move'?canWrite.value&&validQuantity.value&&Number(quantity.value)>0&&Number.isFinite(Date.parse(occurred.value)):
   action.value==='count'?canWrite.value&&validQuantity.value:
   action.value==='reconcile'&&canReconcile.value&&countCurrent.value&&!!reason.value.trim())))
const columns:DhTableColumn<InventoryRow>[]=[{key:'reference',label:'Mercancía'},{key:'country',label:'País'},{key:'warehouse',label:'Bodega'},{key:'balance',label:'Existencia'},{key:'accuracy',label:'Exactitud último conteo'}]
const movementColumns:DhTableColumn<InventoryMovement>[]=[{key:'kind',label:'Movimiento'},{key:'delta',label:'Cantidad'},{key:'occurredAtUtc',label:'Fecha real'},{key:'idtra',label:'IDTRA'},{key:'reason',label:'Motivo'},{key:'documentName',label:'Evidencia'}]
const labelCountry=(code:string)=>countries.find(x=>x.value===code)?.label||code
const number=(v:number|null|undefined)=>v==null?'Pendiente':new Intl.NumberFormat('es-CR',{maximumFractionDigits:3}).format(v)
const date=(v:string)=>new Intl.DateTimeFormat('es-CR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Costa_Rica'}).format(new Date(v))
let sequence=0, catalogSequence=0, disposed=false
async function load(){
  const generation=++sequence, actor=auth.userId, id=selected.value
  if(!canRead.value){rows.value=[];detail.value=null;total.value=0;return}
  loading.value=true
  try{
    const [list,record]=await Promise.all([operationsApi.inventory(country.value,page.value,size.value),id?operationsApi.inventoryDetail(id,movementPage.value):Promise.resolve(null)])
    if(disposed||generation!==sequence||actor!==auth.userId||!canRead.value)return
    rows.value=list.items;total.value=list.total
    if(id===selected.value){detail.value=record;if(record&&action.value&&expectedVersion.value&&record.item.version!==expectedVersion.value)stale.value=true}
  }catch{
    if(generation===sequence&&!disposed){rows.value=[];detail.value=null;total.value=0;error.value='No fue posible consultar el inventario autorizado.'}
  }finally{if(generation===sequence&&!disposed)loading.value=false}
}
async function loadWarehouses(){
  const generation=++catalogSequence, actor=auth.userId
  warehouses.value=[];warehouse.value=''
  if(!canWrite.value)return
  try{const items=await operationsApi.inventoryOptions(createCountry.value);if(!disposed&&generation===catalogSequence&&actor===auth.userId&&canWrite.value)warehouses.value=items}
  catch{if(generation===catalogSequence&&!disposed)error.value='No se pudo consultar el catálogo de bodegas.'}
}
function resetAction(){action.value='';document.value=null;uploaded.value='';expectedVersion.value=0;stale.value=false;error.value=''}
function open(next:'create'|'move'|'count'|'reconcile'){
  if(busy.value)return
  resetAction();action.value=next;requestId.value=crypto.randomUUID();expectedVersion.value=detail.value?.item.version||0
  account.value='';reference.value='';quantity.value='';reason.value='';occurred.value='';linkedCase.value='';kind.value='IN'
  if(next==='create')void loadWarehouses()
}
function select(row:InventoryRow){if(action.value||busy.value)return;selected.value=row.item.id;movementPage.value=1;detail.value=null;void load()}
function queue(files:File[]){if(!busy.value&&!uploaded.value)document.value=files[0]||null}
async function save(){
  if(!ready.value)return
  const actor=auth.userId,id=selected.value,mode=action.value,version=expectedVersion.value,countId=currentCount.value?.id
  const current=()=>!disposed&&actor===auth.userId&&mode===action.value&&id===selected.value&&canRead.value
  busy.value=true;error.value=''
  try{
    if(mode==='create'){
      const item=await operationsApi.inventoryCreate({accountId:account.value,warehouseId:warehouse.value,country:createCountry.value,reference:reference.value})
      if(!current())return
      selected.value=item.id;movementPage.value=1
    }else{
      if(!uploaded.value&&needsDocument.value&&document.value){
        const file=await StorageService.uploadProtectedOperationsDocument(id,document.value)
        if(!current())return
        uploaded.value=file.id
      }
      if(!current()||stale.value)return
      if(mode==='move')await operationsApi.inventoryMove(id,{requestId:requestId.value,expectedVersion:version,kind:kind.value,quantity:Number(quantity.value),caseId:linkedCase.value.trim()||null,documentId:uploaded.value,occurredAt:new Date(occurred.value).toISOString(),reason:reason.value})
      else if(mode==='count')await operationsApi.inventoryCount(id,{requestId:requestId.value,expectedVersion:version,physical:Number(quantity.value),documentId:uploaded.value})
      else if(mode==='reconcile'&&countId)await operationsApi.inventoryReconcile(id,countId,{expectedVersion:version,documentId:uploaded.value||'00000000-0000-0000-0000-000000000000',resolution:reason.value})
      if(!current())return
    }
    toast.success(toastText('actions.inventorySaved'))
    resetAction();await load()
  }catch(cause){if(!disposed&&actor===auth.userId){error.value='No fue posible guardar. Verifique evidencia, permisos, versión y existencias.';toast.backendError(cause, error.value, toastText('actions.inventorySaveFailed'));await load()}}
  finally{busy.value=false}
}
async function download(fileId:string,name:string){try{await StorageService.downloadOperationsDocument(selected.value,fileId,name);toast.success(toastText('actions.documentDownload'))}catch(cause){toast.backendError(cause, undefined, toastText('actions.documentDownloadFailed'));error.value='No se pudo descargar el documento autorizado.'}}
watch([country,page,size],()=>{void load()})
watch(createCountry,()=>{if(action.value==='create')void loadWarehouses()})
watch([()=>auth.userId,canRead],()=>{++sequence;++catalogSequence;resetAction();selected.value='';detail.value=null;rows.value=[];total.value=0;void load()},{immediate:true})
useOperationsDashboardRealtime(()=>{if(!busy.value)return load();stale.value=true})
onBeforeUnmount(()=>{disposed=true;++sequence;++catalogSequence})
</script>
<template>
  <div class="mx-auto w-full max-w-[1700px] space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
    <DhPageHeader title="Inventario regional" subtitle="Control transversal de mercancía, movimientos y conciliaciones. Independiente del cierre de IDTRA." :icon="Boxes">
      <template #actions><DhButton variant="secondary" label="Actualizar" :icon="RefreshCw" :loading="loading" @click="load" /><DhButton v-if="canWrite" label="Registrar mercancía" @click="open('create')" /></template>
    </DhPageHeader>
    <p v-if="error" role="alert" class="text-sm">{{ error }}</p>
    <DhCard padding="sm">
      <DhSelect :model-value="country" label="País" :options="[{value:'',label:'Todos los países'},...countries]" @update:model-value="country=String($event);page=1" />
      <DhDataTable :sticky-actions="false" class="mt-3" :columns="columns" :rows="rows" :loading="loading" empty-text="Sin mercancías registradas." @row-click="select">
        <template #cell-reference="{row}"><span class="font-semibold">{{ row.item.reference }}</span></template>
        <template #cell-country="{row}">{{ labelCountry(row.item.country) }}</template>
        <template #cell-warehouse="{row}">{{ row.item.warehouseLabel }}</template>
        <template #cell-balance="{row}">{{ number(row.balance) }}</template>
        <template #cell-accuracy="{row}">{{ row.accuracy==null?'Sin conteo':number(row.accuracy)+' %' }}</template>
      </DhDataTable>
      <DhPagination class="mt-3" :page="page" :page-size="size" :total="total" @update:page="page=$event" @update:page-size="size=$event;page=1" />
    </DhCard>
    <div v-if="detail" class="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,22rem)]">
      <div class="grid min-w-0 gap-3 xl:grid-cols-2">
        <DhCard :title="detail.item.reference" padding="sm" class="xl:col-span-2">
          <p class="text-sm">{{ labelCountry(detail.item.country) }} · {{ detail.item.warehouseLabel }}</p>
          <p class="text-sm text-[var(--dh-text-muted)]">Cliente CRM: {{ detail.item.accountId }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <DhButton v-if="canWrite" label="Registrar movimiento" @click="open('move')" />
            <DhButton v-if="canWrite" variant="secondary" label="Registrar conteo físico" @click="open('count')" />
            <DhButton v-if="canReconcile&&currentCount&&!currentCount.reconciledAtUtc" variant="secondary" label="Conciliar conteo" :disabled="!countCurrent||currentCount.countedBy===auth.userId" @click="open('reconcile')" />
          </div>
        </DhCard>
        <DhCard title="Existencias" padding="sm"><p class="text-2xl font-semibold">{{ number(detail.balance) }}</p><p class="text-xs text-[var(--dh-text-muted)]">Suma de ingresos, salidas y ajustes autorizados.</p></DhCard>
        <DhCard title="Último conteo físico" padding="sm">
          <p class="text-sm">Registrada: {{ number(currentCount?.registered) }} · Física: {{ number(currentCount?.physical) }}</p>
          <p class="text-sm">Diferencia: {{ number(difference) }}</p>
          <DhBadge :variant="accuracy==null?'neutral':accuracy>=99?'success':'warning'">{{ accuracy==null?'Sin conteo':number(accuracy)+' % · meta ≥99 %' }}</DhBadge>
          <p class="mt-2 text-xs">{{ countCurrent?'Conteo vigente':'Sin conteo vigente' }} · {{ currentCount?.reconciledAtUtc?'Conciliado':'Pendiente de conciliación' }}</p>
          <DhButton v-if="currentCount" variant="secondary" size="sm" label="Descargar evidencia" @click="download(currentCount.documentId,currentCount.documentName)" />
        </DhCard>
        <DhCard title="Movimientos" padding="sm" class="xl:col-span-2">
          <DhDataTable :sticky-actions="false" :columns="movementColumns" :rows="detail.movements" :loading="loading" empty-text="Sin movimientos.">
            <template #cell-kind="{row}">{{ ({IN:'Ingreso',OUT:'Salida',ADJUSTMENT:'Ajuste autorizado'} as Record<string,string>)[row.kind] }}</template>
            <template #cell-delta="{row}">{{ number(row.delta) }}</template>
            <template #cell-occurredAtUtc="{row}">{{ date(row.occurredAtUtc) }}</template>
            <template #cell-idtra="{row}"><RouterLink v-if="row.caseId" :to="{name:'operations-case-detail',params:{id:row.caseId}}">{{ row.idtra }}</RouterLink><span v-else>—</span></template>
            <template #cell-documentName="{row}"><DhButton variant="secondary" size="sm" :label="row.documentName" @click="download(row.documentId,row.documentName)" /></template>
          </DhDataTable>
          <DhPagination :page="movementPage" :page-size="detail.pageSize" :total="detail.total" @update:page="movementPage=$event;load()" />
        </DhCard>
      </div>
      <DhCard title="Checklist de inventario" padding="sm" class="min-w-0 lg:sticky lg:top-4">
        <div v-for="check in detail.checklist" :key="check.code" class="flex items-start gap-2 py-2">
          <span class="mt-1 h-3 w-3 shrink-0 rounded-full border border-[var(--dh-border)]" :class="check.complete?'bg-[var(--dh-primary)]':''" />
          <p class="text-sm">{{ check.title }}</p>
        </div>
        <p class="text-xs text-[var(--dh-text-muted)]">No bloquea el avance de Destino.</p>
      </DhCard>
    </div>
    <DhModal :open="!!action" :title="action==='create'?'Identificar mercancía':action==='move'?'Registrar movimiento':action==='count'?'Conteo físico':'Conciliar discrepancias'" size="lg" surface="solid" @close="!busy&&resetAction()">
      <div class="space-y-3">
        <template v-if="action==='create'">
          <DhSelect v-model="createCountry" label="País" :options="countries" />
          <PricingCrmClientSelect v-model="account" mode="operations" :inline-results="true" :disabled="busy" />
          <DhSelect v-model="warehouse" searchable label="Bodega" :options="warehouses" />
          <DhInput v-model="reference" label="Referencia de mercancía" :maxlength="160" />
        </template>
        <template v-if="action==='move'">
          <DhSelect v-model="kind" label="Tipo" :options="[{value:'IN',label:'Ingreso'},{value:'OUT',label:'Salida'}]" />
          <DhInput v-model="quantity" label="Cantidad (hasta 3 decimales)" />
          <DhInput v-model="occurred" label="Fecha y hora ISO con zona (ej. 2026-12-12T09:00-06:00)" />
          <DhInput v-model="linkedCase" label="Identificador de expediente asociado (opcional)" />
        </template>
        <DhInput v-if="action==='count'" v-model="quantity" label="Existencia física (hasta 3 decimales)" />
        <DhTextarea v-if="action==='reconcile'||action==='move'" v-model="reason" :label="action==='reconcile'?'Resultado de conciliación':'Motivo'" :rows="3" />
        <template v-if="needsDocument">
          <DhDropZone title="Adjuntar documento" description="PDF o imagen" accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,application/pdf,image/png,image/jpeg,image/gif,image/webp" :disabled="busy||!!uploaded" @files="queue" @rejected="error='Archivo no admitido.'" />
          <p v-if="document" class="text-sm">{{ document.name }} <DhButton v-if="!busy&&!uploaded" variant="ghost" size="sm" label="Quitar" @click="document=null" /></p>
        </template>
        <p v-if="stale" role="alert" class="text-sm">El inventario cambió. Cierre y vuelva a consultar antes de guardar.</p>
        <p v-if="error" role="alert" class="text-sm">{{ error }}</p>
      </div>
      <template #footer><DhButton variant="secondary" label="Cancelar" :disabled="busy" @click="resetAction" /><DhButton label="Guardar" :disabled="!ready" :loading="busy" @click="save" /></template>
    </DhModal>
  </div>
</template>
