<script setup lang="ts">
import { useToastStore, toastText } from '@/core/stores/toastStore'
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { Receipt, RefreshCw } from 'lucide-vue-next'
import { DhBadge, DhButton, DhInput, DhSelect } from '@/shared/components/atoms'
import { DhCard, DhDataTable, DhPagination, type DhTableColumn } from '@/shared/components/molecules'
import { DhModal, DhPageHeader } from '@/shared/components/organisms'
import { useAuthStore } from '@/core/stores/authStore'
import { StorageService } from '@/core/services/storageService'
import { operationsApi, type RegionalTaxRow } from '../services/operationsApi'
import { useOperationsDashboardRealtime } from '../composables/useOperationsCaseRealtime'

const toast = useToastStore()
const auth=useAuthStore()
const allowed=computed(()=>auth.hasScope('operations.finance.manage')&&auth.hasScope('operations.closure.financial.approve'))
const rows=ref<RegionalTaxRow[]>([]), search=ref(''),page=ref(1),total=ref(0),loading=ref(false),busy=ref(false),error=ref('')
const selected=ref<RegionalTaxRow|null>(null), paidAt=ref(''), reference=ref(''), documentId=ref(''), stale=ref(false)
const columns:DhTableColumn<RegionalTaxRow>[]=[{key:'idtra',label:'IDTRA'},{key:'country',label:'País'},{key:'reference',label:'Impuesto'},{key:'amount',label:'Monto solicitado'},{key:'requestedAt',label:'Fecha solicitud'},{key:'tax',label:'Estado'},{key:'actions',label:'Gestión'}]
let sequence=0,disposed=false
async function load(){
  const n=++sequence, actor=auth.userId
  if(!allowed.value){rows.value=[];total.value=0;return}
  loading.value=true;error.value=''
  try{const r=await operationsApi.regionalTaxes(search.value,page.value);if(disposed||n!==sequence||actor!==auth.userId||!allowed.value)return;rows.value=r.items;total.value=r.total
    if(selected.value){const prev=selected.value, fresh=r.items.find(x=>x.caseId===prev.caseId&&x.stageId===prev.stageId&&x.scopeKey===prev.scopeKey);if(!fresh||fresh.stageVersion!==prev.stageVersion||fresh.caseVersion!==prev.caseVersion)stale.value=true}
  }catch{if(n===sequence&&!disposed){rows.value=[];total.value=0;error.value='No se pudo consultar la bandeja autorizada de Finanzas.'}}
  finally{if(n===sequence&&!disposed)loading.value=false}
}
function open(row:RegionalTaxRow){selected.value=row;paidAt.value='';reference.value='';documentId.value='';stale.value=false;error.value=''}
function close(){selected.value=null;paidAt.value='';reference.value='';documentId.value='';stale.value=false}
async function download(){const row=selected.value,d=row?.documents.find(x=>x.value===documentId.value);if(!row||!d?.fileId)return;try{await StorageService.downloadOperationsDocument(row.stageId,d.fileId,d.label);toast.success(toastText('actions.documentDownload'))}catch(cause){toast.backendError(cause, undefined, toastText('actions.documentDownloadFailed'));error.value='No fue posible descargar el comprobante.'}}
async function confirm(){const row=selected.value;if(!row||!allowed.value||!row.canConfirm||busy.value||stale.value||!paidAt.value||!reference.value.trim()||!documentId.value)return;busy.value=true;error.value='';try{await operationsApi.regionalTaxConfirm(row,{paidAt:paidAt.value,paymentReference:reference.value.trim(),documentId:documentId.value});toast.success(toastText('actions.taxPaymentConfirmed'));close();await load()}catch(cause){toast.backendError(cause, undefined, toastText('actions.taxPaymentFailed'));error.value='No se confirmó el pago. Verifica la evidencia y actualiza las versiones del expediente.';stale.value=true}finally{busy.value=false}}
watch(page,()=>void load())
watch([()=>auth.userId,allowed],()=>{++sequence;close();rows.value=[];total.value=0;void load()},{immediate:true})
useOperationsDashboardRealtime(()=>{if(!busy.value)return load();stale.value=true})
onBeforeUnmount(()=>{disposed=true;++sequence})
</script>
<template>
  <div class="mx-auto w-full max-w-[1680px] space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
    <DhPageHeader title="Impuestos regionales" subtitle="Confirmación financiera independiente con comprobante aprobado." :icon="Receipt"><template #actions><DhButton variant="secondary" :icon="RefreshCw" label="Actualizar" :loading="loading" @click="load" /></template></DhPageHeader>
    <p v-if="error" role="alert" class="text-sm">{{error}}</p>
    <DhCard padding="sm">
      <div class="flex flex-wrap items-end gap-2"><DhInput v-model="search" label="IDTRA exacto" /><DhButton label="Buscar" @click="page===1?load():page=1" /></div>
      <DhDataTable :sticky-actions="false" class="mt-3" :columns="columns" :rows="rows" :loading="loading" empty-text="No hay solicitudes en esta página.">
        <template #cell-amount="{row}">{{row.amount.toLocaleString('es-CR')}} {{row.currency}}</template>
        <template #cell-tax="{row}"><DhBadge :variant="row.tax?'success':'warning'">{{row.tax?'Confirmado por Finanzas':'Pendiente'}}</DhBadge></template>
        <template #cell-actions="{row}"><DhButton size="sm" variant="secondary" :label="row.canConfirm?'Revisar pago':'Consultar'" @click.stop="open(row)" /></template>
      </DhDataTable>
      <DhPagination class="mt-3" :page="page" :page-size="25" :total="total" @update:page="page=$event" />
    </DhCard>
    <DhModal :open="!!selected" title="Comprobante de pago regional" size="lg" surface="solid" @close="!busy&&close()">
      <div v-if="selected" class="space-y-3">
        <p>{{selected.idtra}} · {{selected.reference}} · {{selected.amount}} {{selected.currency}}</p>
        <template v-if="selected.tax"><p>Pago: {{selected.tax.paidAt}} · {{selected.tax.paymentReference}}</p></template>
        <template v-else-if="selected.canConfirm">
          <DhInput v-model="paidAt" type="date" label="Fecha real del pago" />
          <DhInput v-model="reference" label="Referencia financiera del pago" />
          <DhSelect :model-value="documentId" label="Comprobante aprobado" :options="selected.documents" @update:model-value="documentId=String($event||'')" />
          <DhButton v-if="documentId" variant="secondary" label="Revisar comprobante" @click="download" />
          <p v-if="!selected.documents.length" class="text-sm">Solicita el comprobante aprobado al equipo de Destino antes de confirmar.</p>
        </template>
        <p v-if="stale" role="alert" class="text-sm">El expediente cambió. Cierra y vuelve a abrir la solicitud.</p>
        <p v-if="error" role="alert" class="text-sm">{{error}}</p>
      </div>
      <template #footer><DhButton variant="secondary" label="Cerrar" :disabled="busy" @click="close" /><DhButton v-if="selected?.canConfirm" label="Confirmar pago" :loading="busy" :disabled="!allowed||stale||!paidAt||!reference.trim()||!documentId" @click="confirm" /></template>
    </DhModal>
  </div>
</template>
