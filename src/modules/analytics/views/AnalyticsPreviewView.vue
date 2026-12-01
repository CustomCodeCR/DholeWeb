<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { BarChart3, Plus, Save, RefreshCw, Trash2, ArrowUp, ArrowDown, Database, LayoutDashboard } from 'lucide-vue-next'
import { useAuthStore } from '@/core/stores/authStore'
import { DhButton, DhInput, DhSelect, DhEmptyState } from '@/shared/components/atoms'
import { DhCard, DhDataTable, type DhTableColumn } from '@/shared/components/molecules'
import { DhPageHeader, DhBlockPicker, DhSortable, DhModal, type DhBlockPickerItem, type DhSortableItem } from '@/shared/components/organisms'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { useOperationsDashboardRealtime } from '@/modules/operations/composables/useOperationsCaseRealtime'
import { createUuid } from '@/core/utils/id'
import { metrics, allowedMetric, pricingValues, type Dashboard, type Widget, type Workspace, type ResultRow, type PricingRow } from '../model/dashboardModel'
import { loadWorkspace, saveWorkspace, loadPricing, loadOperations, loadCount } from '../services/analyticsApi'
const {t,locale}=useI18n()
const auth=useAuthStore()
const has=(scope:string)=>auth.hasScope(scope)
const workspace=ref<Workspace>({revision:0,document:{dashboards:[]}})
const activeId=ref(''), selectedId=ref<string|null>(null), pendingDeleteId=ref<string|null>(null)
const loaded=ref(false), loading=ref(false), saving=ref(false), dirty=ref(false), error=ref(''), conflict=ref(false)
const dataBusy=ref(false), price=ref<PricingRow[]|null>(null), counts=ref<Record<string,number>>({}), failed=ref<string[]>([])
let identity=0, dataGeneration=0, editGeneration=0, timer:ReturnType<typeof setTimeout>|undefined
const dashboard=computed(()=>workspace.value.document.dashboards.find(d=>d.id===activeId.value))
const canCreate=computed(()=>loaded.value&&has('analytics.dashboard.create'))
const canEdit=computed(()=>loaded.value&&has('analytics.dashboard.edit'))
const canDelete=computed(()=>loaded.value&&has('analytics.dashboard.delete'))
const allowed=computed(()=>metrics.filter(m=>allowedMetric(m,has)))
const permissionKey=computed(()=>[auth.userId,...allowed.value.map(m=>m.id),has('analytics.dashboard.view')].join('|'))
const nameOf=(id:string)=>t('analyticsBuilder.metrics.'+id.replaceAll('.','_'))
const pickerItems=computed<DhBlockPickerItem[]>(()=>allowed.value.map(m=>({id:m.id,title:nameOf(m.id),category:m.source,icon:BarChart3,disabled:!canEdit.value||!dashboard.value})))
const categories=computed(()=>['pricing','operations','crm','srm'].map(key=>({key,label:t('analyticsBuilder.sources.'+key)})))
const choices=computed(()=>workspace.value.document.dashboards.map(d=>({value:d.id,label:d.name})))
const columns=computed<DhTableColumn<ResultRow>[]>(()=>[{key:'label',label:t('analyticsBuilder.group')},{key:'value',label:t('analyticsBuilder.value'),align:'right'}])
const kinds=computed(()=>['kpi','bar','table'].map(value=>({value,label:t('analyticsBuilder.kinds.'+value)})))
const groups=computed(()=>['month','seller','mode'].map(value=>({value,label:t('analyticsBuilder.groups.'+value)})))
const sizes=computed(()=>['small','wide'].map(value=>({value,label:t('analyticsBuilder.sizes.'+value)})))
const invalid=computed(()=>workspace.value.document.dashboards.some(d=>!d.name.trim()||Boolean(d.from&&d.to&&d.from>d.to)))
function clearTimer(){if(timer!==undefined){clearTimeout(timer);timer=undefined}}
function changed(){dirty.value=true;editGeneration++;clearTimer();if(!conflict.value)timer=setTimeout(()=>{void save()},700)}
async function openWorkspace(){
  const seq=++identity;++dataGeneration;clearTimer()
  workspace.value={revision:0,document:{dashboards:[]}};activeId.value='';selectedId.value=null;pendingDeleteId.value=null;loaded.value=false;dirty.value=false;conflict.value=false;saving.value=false;error.value='';price.value=null;counts.value={};failed.value=[];dataBusy.value=false
  if(!auth.userId||!has('analytics.dashboard.view'))return
  loading.value=true
  try{const r=await loadWorkspace();if(seq!==identity)return;workspace.value=r;activeId.value=r.document.dashboards[0]?.id??'';loaded.value=true;void refreshData()}
  catch{if(seq===identity)error.value=t('analyticsBuilder.loadError')}
  finally{if(seq===identity)loading.value=false}
}
async function save(){
  clearTimer()
  if(!loaded.value||saving.value||!dirty.value||conflict.value||invalid.value)return
  const seq=identity,edit=editGeneration
  const doc=JSON.parse(JSON.stringify(workspace.value.document)) as Workspace['document']
  saving.value=true;error.value=''
  try{const result=await saveWorkspace(workspace.value.revision,doc);if(seq!==identity)return;workspace.value.revision=result.revision;if(edit===editGeneration)dirty.value=false}
  catch(e){if(seq!==identity)return;const status=(e as {status?:number;statusCode?:number})?.status??(e as {statusCode?:number})?.statusCode;conflict.value=status===409;error.value=t(conflict.value?'analyticsBuilder.conflict':'analyticsBuilder.saveError')}
  finally{if(seq===identity){saving.value=false;if(dirty.value&&!error.value&&!conflict.value)timer=setTimeout(()=>{void save()},700)}}
}
function createDashboard(){
  if(!canCreate.value||workspace.value.document.dashboards.length>=30)return
  const d:Dashboard={id:createUuid(),name:t('analyticsBuilder.newName')+' '+(workspace.value.document.dashboards.length+1),from:null,to:null,widgets:[]}
  workspace.value.document.dashboards.push(d);activeId.value=d.id;changed()
}
function deleteDashboard(){
  if(!canDelete.value||!pendingDeleteId.value||pendingDeleteId.value!==activeId.value)return
  pendingDeleteId.value=null
  workspace.value.document.dashboards=workspace.value.document.dashboards.filter(d=>d.id!==activeId.value)
  activeId.value=workspace.value.document.dashboards[0]?.id??'';changed()
}
function addMetric(id:string){
  if(!canEdit.value||!dashboard.value||dashboard.value.widgets.length>=40||!allowed.value.some(m=>m.id===id))return
  dashboard.value.widgets.push({id:createUuid(),metric:id,kind:'kpi',group:'none',size:'small',title:null});changed();void refreshData()
}
function startDrag(event:DragEvent,item:DhBlockPickerItem){if(event.dataTransfer){event.dataTransfer.setData('application/dhole-metric',item.id);event.dataTransfer.effectAllowed='copy'}}
function dropMetric(event:DragEvent){const id=event.dataTransfer?.getData('application/dhole-metric');if(id)addMetric(id)}
function reorder(items:DhSortableItem[]){if(!dashboard.value||!canEdit.value)return;const byId=new Map(dashboard.value.widgets.map(w=>[w.id,w]));dashboard.value.widgets=items.map(i=>byId.get(i.id)!).filter(Boolean);changed()}
function widgetChange(w:Widget,key:'kind'|'group'|'size',value:string|number){
  if(!canEdit.value)return
  if(key==='kind'){if(value==='kpi'){w.kind='kpi';w.group='none'}else if((value==='bar'||value==='table')&&allowed.value.find(m=>m.id===w.metric)?.groupable){w.kind=value;w.group=w.group==='none'?'month':w.group}}
  if(key==='group'&&['month','seller','mode'].includes(String(value))&&w.kind!=='kpi')w.group=value as Widget['group']
  if(key==='size'&&(value==='small'||value==='wide'))w.size=value
  changed()
}
function removeWidget(id:string){if(!canEdit.value||!dashboard.value)return;dashboard.value.widgets=dashboard.value.widgets.filter(w=>w.id!==id);changed()}
function move(index:number,direction:number){if(!canEdit.value||!dashboard.value)return;const next=[...dashboard.value.widgets],target=index+direction;if(target<0||target>=next.length)return;const [item]=next.splice(index,1);if(item){next.splice(target,0,item);reorder(next)}}
function setName(value:string){if(dashboard.value&&canEdit.value){dashboard.value.name=value.slice(0,120);changed()}}
function setDate(key:'from'|'to',value:string){if(dashboard.value&&canEdit.value){dashboard.value[key]=value||null;changed()}}
const visibleWidgets=computed(()=>dashboard.value?.widgets??[])
const sortableItems=computed<DhSortableItem[]>(()=>visibleWidgets.value.map(w=>({...w,disabled:!canEdit.value})))
const currentMetrics=computed(()=>[...new Set(visibleWidgets.value.map(w=>w.metric))].filter(id=>allowed.value.some(m=>m.id===id)))
async function refreshData(){
  const seq=++dataGeneration;price.value=null;counts.value={};failed.value=[];dataBusy.value=true
  if(!loaded.value||!has('analytics.dashboard.view')){dataBusy.value=false;return}
  const ids=currentMetrics.value;const jobs:Array<Promise<void>>=[]
  if(ids.some(id=>id.startsWith('pricing.')))jobs.push(loadPricing().then(r=>{if(seq===dataGeneration)price.value=r}).catch(()=>{if(seq===dataGeneration)failed.value.push('pricing')}))
  if(ids.some(id=>id.startsWith('operations.')))jobs.push(loadOperations().then(r=>{if(seq===dataGeneration)counts.value={...counts.value,...r}}).catch(()=>{if(seq===dataGeneration)failed.value.push('operations')}))
  for(const id of ids.filter(id=>id.startsWith('crm.')||id.startsWith('srm.')))jobs.push(loadCount(id).then(r=>{if(seq===dataGeneration)counts.value={...counts.value,[id]:r}}).catch(()=>{if(seq===dataGeneration)failed.value.push(id)}))
  await Promise.all(jobs);if(seq===dataGeneration)dataBusy.value=false
}
function resultFor(w:Widget):ResultRow[]{
  if(!allowed.value.some(m=>m.id===w.metric))return []
  if(w.metric.startsWith('pricing.'))return price.value===null||invalid.value?[]:pricingValues(price.value,w,dashboard.value?.from??null,dashboard.value?.to??null)
  const value=counts.value[w.metric];return typeof value==='number'&&Number.isFinite(value)?[{label:'',value}]:[]
}
function display(value:unknown,w:Widget){if(typeof value!=='number'||!Number.isFinite(value))return '—';const unit=metrics.find(m=>m.id===w.metric)?.unit;return new Intl.NumberFormat(locale.value,{maximumFractionDigits:2,...(unit&&unit!=='%'?{style:'currency' as const,currency:unit}:{})}).format(value)+(unit==='%'?'%':'')}
function barWidth(row:ResultRow,w:Widget){const max=resultFor(w).reduce((n,r)=>Math.max(n,Math.abs(r.value??0)),0);return max?Math.abs(row.value??0)/max*100:0}
function widgetError(w:Widget){return failed.value.includes(w.metric)||failed.value.includes(w.metric.split('.')[0]??'')}
watch(()=>auth.userId,()=>{void openWorkspace()})
watch(permissionKey,()=>{void refreshData()})
watch(activeId,()=>{selectedId.value=null;pendingDeleteId.value=null;void refreshData()})
useRealtimeListRefresh({prefixes:['/api/pricing','/api/operations','/api/crm','/api/config/srm'],refresh:refreshData})
useOperationsDashboardRealtime(()=>{void refreshData()})
function onFocus(){void refreshData();if(!dirty.value&&!saving.value&&loaded.value){const seq=identity;void loadWorkspace().then(r=>{if(seq===identity&&!dirty.value&&!saving.value&&r.revision!==workspace.value.revision){workspace.value=r;if(!r.document.dashboards.some(d=>d.id===activeId.value))activeId.value=r.document.dashboards[0]?.id??'';void refreshData()}}).catch(()=>{})}}
onMounted(()=>{void openWorkspace();window.addEventListener('focus',onFocus)})
onBeforeUnmount(()=>{++identity;++dataGeneration;clearTimer();window.removeEventListener('focus',onFocus)})
</script>
<template>
  <section class="flex min-w-0 flex-col gap-4">
    <DhPageHeader :title="t('analyticsBuilder.title')" :subtitle="t('analyticsBuilder.subtitle')" :icon="LayoutDashboard" hide-excel-export>
      <template #actions>
        <DhButton :label="t('analyticsBuilder.newDashboard')" :icon="Plus" :disabled="!canCreate" @click="createDashboard"/>
        <DhButton :label="t('analyticsBuilder.save')" :icon="Save" variant="secondary" :disabled="!dirty||conflict||invalid" :loading="saving" @click="save"/>
        <DhButton :label="t('common.refresh')" :icon="RefreshCw" variant="secondary" :loading="dataBusy" @click="refreshData"/>
      </template>
    </DhPageHeader>
    <p v-if="loading" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ t('analyticsBuilder.loading') }}</p>
    <DhCard v-if="error" padding="sm"><p role="alert" class="text-sm text-[var(--dh-text)]">{{error}}</p><DhButton v-if="conflict||!loaded" class="mt-2" :label="t('analyticsBuilder.reload')" variant="secondary" @click="openWorkspace"/></DhCard>
    <template v-if="loaded">
      <DhEmptyState v-if="!dashboard" :icon="LayoutDashboard" :title="t('analyticsBuilder.empty')" :description="t('analyticsBuilder.emptyHint')" :action-label="canCreate?t('analyticsBuilder.newDashboard'):undefined" @action="createDashboard"/>
      <template v-else>
        <DhCard padding="sm">
          <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <DhSelect :model-value="activeId" :label="t('analyticsBuilder.myDashboards')" :options="choices" @update:model-value="activeId=String($event)"/>
            <DhInput :model-value="dashboard.name" :label="t('analyticsBuilder.name')" :disabled="!canEdit" @update:model-value="setName"/>
            <DhInput :model-value="dashboard.from" type="date" :label="t('analyticsBuilder.from')" :disabled="!canEdit" @update:model-value="setDate('from',$event)"/>
            <DhInput :model-value="dashboard.to" type="date" :label="t('analyticsBuilder.to')" :disabled="!canEdit" @update:model-value="setDate('to',$event)"/>
          </div>
          <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs text-[var(--dh-text-muted)]">{{ invalid?t('analyticsBuilder.invalid'):t('analyticsBuilder.dateHint') }} · {{ dirty?t('analyticsBuilder.unsaved'):t('analyticsBuilder.saved') }}</p>
            <DhButton v-if="canDelete" :label="t('analyticsBuilder.delete')" :icon="Trash2" variant="danger" size="sm" @click="pendingDeleteId=activeId"/>
          </div>
        </DhCard>
        <div class="grid min-w-0 gap-4 xl:grid-cols-[minmax(240px,1fr)_minmax(0,3fr)]">
          <DhCard :title="t('analyticsBuilder.library')" :subtitle="t('analyticsBuilder.libraryHint')" :icon="Database" padding="sm">
            <DhBlockPicker :model-value="selectedId" :categories="categories" :items="pickerItems" :search-placeholder="t('analyticsBuilder.search')" :empty-title="t('analyticsBuilder.noSources')" @update:model-value="selectedId=$event" @select="addMetric($event.id)" @dragstart="startDrag"/>
          </DhCard>
          <DhCard :title="dashboard.name" :subtitle="t('analyticsBuilder.canvasHint')" padding="sm" @dragover.prevent @drop.prevent="dropMetric">
            <DhEmptyState v-if="!visibleWidgets.length" :icon="BarChart3" :title="t('analyticsBuilder.dropHere')" :description="t('analyticsBuilder.libraryHint')"/>
            <DhSortable v-else :model-value="sortableItems" layout="grid" :item-label="item=>nameOf(String(item.metric))" @update:model-value="reorder">
              <template #item="{item,index}">
                <DhCard :title="nameOf(String(item.metric))" padding="sm">
                  <template #actions>
                    <div v-if="canEdit" class="flex flex-wrap gap-1">
                      <DhButton :icon="ArrowUp" size="sm" variant="ghost" :disabled="index===0" :aria-label="t('analyticsBuilder.up')" @click="move(index,-1)"/>
                      <DhButton :icon="ArrowDown" size="sm" variant="ghost" :disabled="index===visibleWidgets.length-1" :aria-label="t('analyticsBuilder.down')" @click="move(index,1)"/>
                      <DhButton :icon="Trash2" size="sm" variant="ghost" :aria-label="t('analyticsBuilder.remove')" @click="removeWidget(String(item.id))"/>
                    </div>
                  </template>
                  <template v-for="w in visibleWidgets.filter(w=>w.id===item.id)" :key="w.id">
                    <p v-if="!allowed.some(m=>m.id===w.metric)" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.denied')}}</p>
                    <p v-else-if="widgetError(w)" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.sourceError')}}</p>
                    <p v-else-if="dataBusy&&!resultFor(w).length" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.loading')}}</p>
                    <p v-else-if="w.kind==='kpi'" class="break-words text-3xl font-black text-[var(--dh-text)]">{{display(resultFor(w)[0]?.value,w)}}</p>
                    <div v-else-if="w.kind==='bar'" class="space-y-3">
                      <div v-for="row in resultFor(w)" :key="row.label">
                        <div class="flex flex-wrap justify-between gap-2 text-xs text-[var(--dh-text)]"><span>{{row.label}}</span><strong>{{display(row.value,w)}}</strong></div>
                        <div class="mt-1 h-2 overflow-hidden rounded-full bg-[var(--dh-border)]"><div class="h-full rounded-full bg-[var(--dh-primary)]" :style="{width:barWidth(row,w)+'%'}"/></div>
                      </div>
                      <p v-if="!resultFor(w).length" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.noRows')}}</p>
                    </div>
                    <DhDataTable v-else :columns="columns" :rows="resultFor(w)" :empty-text="t('analyticsBuilder.noRows')">
                      <template #cell-value="{value}">{{display(value,w)}}</template>
                    </DhDataTable>
                    <div v-if="canEdit" class="mt-4 grid gap-2 sm:grid-cols-2" @dragstart.stop>
                      <DhSelect :model-value="w.kind" :label="t('analyticsBuilder.visual')" :options="allowed.find(m=>m.id===w.metric)?.groupable?kinds:kinds.filter(k=>k.value==='kpi')" @update:model-value="widgetChange(w,'kind',$event)"/>
                      <DhSelect v-if="w.kind!=='kpi'" :model-value="w.group" :label="t('analyticsBuilder.group')" :options="groups" @update:model-value="widgetChange(w,'group',$event)"/>
                      <DhSelect :model-value="w.size" :label="t('analyticsBuilder.size')" :options="sizes" @update:model-value="widgetChange(w,'size',$event)"/>
                    </div>
                  </template>
                </DhCard>
              </template>
            </DhSortable>
          </DhCard>
        </div>
      </template>
    </template>
    <DhModal :open="pendingDeleteId!==null" :title="t('analyticsBuilder.delete')" size="sm" surface="solid" @close="pendingDeleteId=null">
      <p class="text-sm text-[var(--dh-text)]">{{t('analyticsBuilder.confirmDelete')}}</p>
      <template #footer>
        <div class="flex flex-wrap justify-end gap-2">
          <DhButton :label="t('common.cancel')" variant="secondary" @click="pendingDeleteId=null"/>
          <DhButton :label="t('analyticsBuilder.delete')" variant="danger" @click="deleteDashboard"/>
        </div>
      </template>
    </DhModal>
  </section>
</template>
