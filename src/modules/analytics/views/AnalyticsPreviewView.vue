<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Chart from 'chart.js/auto'
import { BarChart3, Plus, Save, RefreshCw, Trash2, ArrowUp, ArrowDown, Database, LayoutDashboard } from 'lucide-vue-next'
import { useAuthStore } from '@/core/stores/authStore'
import { DhButton, DhInput, DhSelect, DhMultiSelect, DhEmptyState } from '@/shared/components/atoms'
import { DhCard, DhDataTable, type DhTableColumn } from '@/shared/components/molecules'
import { DhPageHeader, DhBlockPicker, DhSortable, DhModal, type DhBlockPickerItem, type DhSortableItem } from '@/shared/components/organisms'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { useOperationsDashboardRealtime } from '@/modules/operations/composables/useOperationsCaseRealtime'
import { createUuid } from '@/core/utils/id'
import { downloadExcelWorkbook } from '@/core/utils/excel'
import { UsersService } from '@/core/services/usersService'
import { RolesService } from '@/core/services/rolesService'
import { metrics, allowedMetric, pricingValues, operationalValues, groupsFor, filterOptions, type WidgetGroup, type OperationalReport, type Dashboard, type Widget, type Workspace, type ResultRow, type PricingRow, type WorkspaceRevision, type SharedDashboard } from '../model/dashboardModel'
import { loadWorkspace, saveWorkspace, loadPricing, loadOperations, loadCount, loadOperationalReport, loadStudioCatalog, runStudioQuery, loadHistory, loadRevision, loadLibrary, publishTemplate, revokeTemplate } from '../services/analyticsApi'
import { aggregationOptions, expressionFor, initialQuery, fieldVisible, formatStudioValue, pivotResult, tabularResult, studioCsv, previousRange, STUDIO_MAX_DIMENSIONS, STUDIO_MAX_MEASURES, type Aggregation, type StudioDataset, type StudioQuery, type StudioResult, type StudioMeasure } from '../model/studioModel'
const props=withDefaults(defineProps<{homeMode?:boolean}>(),{homeMode:false})
const {t,locale}=useI18n()
const auth=useAuthStore()
const has=(scope:string)=>auth.hasScope(scope)
const workspace=ref<Workspace>({revision:0,document:{dashboards:[]}})
const libraryOpen=ref(false),libraryBusy=ref(false),libraryError=ref(''),libraryItems=ref<SharedDashboard[]>([]),historyItems=ref<WorkspaceRevision[]>([]),selectedRevision=ref(''),revisionDashboards=ref<Dashboard[]>([]),audienceKind=ref<'user'|'role'>('user'),audience=ref(''),audienceOptions=ref<{value:string;label:string}[]>([]),libraryGeneration=ref(0)
const activeId=ref(''), selectedId=ref<string|null>(null), pendingDeleteId=ref<string|null>(null)
const loaded=ref(false), loading=ref(false), saving=ref(false), dirty=ref(false), error=ref(''), conflict=ref(false)
const catalog=ref<StudioDataset[]>([]), catalogError=ref(false), studioResults=ref<Record<string,StudioResult>>({}), studioErrors=ref<Record<string,string>>({}), studioLoading=ref<Record<string,boolean>>({})
const studioGeneration=new Map<string,number>()
const dashboardFilters=ref<{field:string;value:string}[]>([]), comparePrevious=ref(false), previousResults=ref<Record<string,StudioResult>>({})
let catalogGeneration=0,studioRefreshGeneration=0
const editing=ref(false), inspectorId=ref<string|null>(null), report=ref<OperationalReport|null>(null)
const dataBusy=ref(false), price=ref<PricingRow[]|null>(null), counts=ref<Record<string,number>>({}), failed=ref<string[]>([])
let identity=0, dataGeneration=0, editGeneration=0, timer:ReturnType<typeof setTimeout>|undefined
const dashboard=computed(()=>workspace.value.document.dashboards.find(d=>d.id===activeId.value))
const canCreate=computed(()=>loaded.value&&has('analytics.dashboard.create'))
const canEdit=computed(()=>loaded.value&&has('analytics.dashboard.edit'))
const canDelete=computed(()=>loaded.value&&has('analytics.dashboard.delete'))
const allowed=computed(()=>metrics.filter(m=>allowedMetric(m,has)))
const permissionKey=computed(()=>[auth.userId,...allowed.value.map(m=>m.id),has('analytics.dashboard.view'),has('analytics.datasource.query'),has('analytics.formula.create')].join('|'))
const nameOf=(id:string)=>id==='studio'?t('analyticsBuilder.studio.title'):t('analyticsBuilder.metrics.'+id.replaceAll('.','_'))
const localized=(value:{label:string;labelEn:string})=>locale.value.startsWith('en')?value.labelEn:value.label
const datasetFor=(w:Widget)=>catalog.value.find(d=>d.key===w.query?.dataset)
const studioAllowed=(w:Widget)=>has('analytics.datasource.query')&&!!w.query&&fieldVisible(datasetFor(w),w.query)
const widgetName=(w:Widget)=>w.title||(w.query?(datasetFor(w)?localized(datasetFor(w)!):w.query.dataset):nameOf(w.metric))
const pickerItems=computed<DhBlockPickerItem[]>(()=>[...catalog.value.map(d=>({id:'studio:'+d.key,title:localized(d),description:t('analyticsBuilder.studio.fields',{count:d.fields.length}),keywords:d.fields.flatMap(f=>[f.key,f.label,f.labelEn]),category:'studio',icon:Database,disabled:!canEdit.value||!dashboard.value})),...allowed.value.map(m=>({id:m.id,title:nameOf(m.id),category:m.source,icon:BarChart3,disabled:!canEdit.value||!dashboard.value}))])
const categories=computed(()=>['studio','pricing','requests','pending','operations','crm','srm'].map(key=>({key,label:t('analyticsBuilder.sources.'+key)})))
const choices=computed(()=>workspace.value.document.dashboards.map(d=>({value:d.id,label:d.name})))
const columns=computed<DhTableColumn<ResultRow>[]>(()=>[{key:'label',label:t('analyticsBuilder.group')},{key:'value',label:t('analyticsBuilder.value'),align:'right'}])
const kinds=computed(()=>['kpi','bar','table','line','doughnut'].map(value=>({value,label:t('analyticsBuilder.kinds.'+value)})))
const groupChoices=(w:Widget)=>groupsFor(w.metric).filter(value=>w.kind!=='line'||['month','week','day'].includes(value)).map(value=>({value,label:t('analyticsBuilder.groups.'+value)}))
const filtersFor=(w:Widget)=>[{value:'none',label:t('analyticsBuilder.noFilter')},...groupsFor(w.metric).map(value=>({value,label:t('analyticsBuilder.groups.'+value)}))]
const filterValues=(w:Widget)=>w.filterGroup?filterOptions(w.metric,w.filterGroup,price.value??[],report.value,dashboard.value?.from??null,dashboard.value?.to??null).map(value=>({value,label:value})):[]
const orderChoices=computed(()=>['label','desc','asc'].map(value=>({value,label:t('analyticsBuilder.sorts.'+value)})))
const limitChoices=[10,20,50,100,500].map(value=>({value:String(value),label:String(value)}))
const sizes=computed(()=>['compact','small','medium','wide'].map(value=>({value,label:t('analyticsBuilder.sizes.'+value)})))
const invalid=computed(()=>workspace.value.document.dashboards.some(d=>!d.name.trim()||Boolean(d.from&&d.to&&d.from>d.to)||d.widgets.some(w=>w.query?.measures.some(m=>!m.label.trim()||m.label.length>120||!m.expression.trim()||m.expression.length>4096))))
function resetStudio(){++catalogGeneration;++studioRefreshGeneration;catalog.value=[];catalogError.value=false;studioResults.value={};studioErrors.value={};studioLoading.value={};studioGeneration.clear();dashboardFilters.value=[];comparePrevious.value=false;previousResults.value={}}
async function refreshCatalog(){const seq=++catalogGeneration;catalogError.value=false;catalog.value=[];if(!loaded.value||!has('analytics.datasource.query'))return;try{const list=await loadStudioCatalog();if(seq===catalogGeneration)catalog.value=list}catch{if(seq===catalogGeneration)catalogError.value=true}}
function clearTimer(){if(timer!==undefined){clearTimeout(timer);timer=undefined}}
function changed(){dirty.value=true;editGeneration++;clearTimer();if(!conflict.value)timer=setTimeout(()=>{void save()},700)}
async function openWorkspace(){
  const seq=++identity;++dataGeneration;clearTimer();resetStudio();libraryOpen.value=false;libraryItems.value=[];historyItems.value=[];revisionDashboards.value=[];audience.value='';audienceOptions.value=[];++libraryGeneration.value
  workspace.value={revision:0,document:{dashboards:[]}};activeId.value='';selectedId.value=null;pendingDeleteId.value=null;loaded.value=false;dirty.value=false;conflict.value=false;saving.value=false;error.value='';price.value=null;report.value=null;counts.value={};failed.value=[];dataBusy.value=false;editing.value=false;inspectorId.value=null
  if(!auth.userId||!has('analytics.dashboard.view'))return
  loading.value=true
  try{const r=await loadWorkspace();if(seq!==identity)return;workspace.value=r;activeId.value=r.document.homeDashboardId??r.document.dashboards[0]?.id??'';loaded.value=true;await refreshCatalog();if(seq===identity)void refreshData()}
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
  workspace.value.document.dashboards.push(d);activeId.value=d.id;editing.value=true;changed()
}
function deleteDashboard(){
  if(!canDelete.value||!pendingDeleteId.value||pendingDeleteId.value!==activeId.value)return
  pendingDeleteId.value=null
  if(workspace.value.document.homeDashboardId===activeId.value)workspace.value.document.homeDashboardId=null
  workspace.value.document.dashboards=workspace.value.document.dashboards.filter(d=>d.id!==activeId.value)
  activeId.value=workspace.value.document.dashboards[0]?.id??'';changed()
}
function setHome(){if(!dashboard.value||!loaded.value)return;workspace.value.document.homeDashboardId=workspace.value.document.homeDashboardId===dashboard.value.id?null:dashboard.value.id;changed()}
async function openLibrary(){libraryOpen.value=true;selectedRevision.value='';revisionDashboards.value=[];await refreshLibrary();if(libraryOpen.value)void loadAudience()}
async function refreshLibrary(){
 const seq=++libraryGeneration.value,owner=identity;libraryBusy.value=true;libraryError.value=''
 try{const [items,history]=await Promise.all([loadLibrary(),loadHistory()]);if(seq!==libraryGeneration.value||owner!==identity)return;libraryItems.value=items;historyItems.value=history}
 catch{if(seq===libraryGeneration.value&&owner===identity)libraryError.value=t('analyticsBuilder.libraryError')}
 finally{if(seq===libraryGeneration.value&&owner===identity)libraryBusy.value=false}
}
async function loadAudience(){
 const owner=identity,kind=audienceKind.value;audience.value='';audienceOptions.value=[]
 try{if(kind==='user'&&has('auth.users.view')){
 const users=await UsersService.browse({pageNumber:1,pageSize:100,isActive:true});if(identity===owner&&audienceKind.value===kind)audienceOptions.value=users.map(u=>({value:u.id,label:u.displayName||u.userName}))
 }else if(kind==='role'&&has('auth.roles.view')){
 const roles=await RolesService.select();if(identity===owner&&audienceKind.value===kind)audienceOptions.value=roles.map(r=>({value:r.name,label:r.name}))
 }}catch{/* Authorized directory may be unavailable; explicit identifier fallback. */}
}
async function publish(){
 if(!dashboard.value||dirty.value||saving.value||!has('analytics.dashboard.share')||!audience.value.trim()||libraryBusy.value)return
 const owner=identity;libraryBusy.value=true;libraryError.value=''
 try{await publishTemplate(dashboard.value.id,audienceKind.value,audience.value.trim());if(owner===identity){audience.value='';await refreshLibrary()}}
 catch{if(owner===identity)libraryError.value=t('analyticsBuilder.libraryError')}
 finally{if(owner===identity)libraryBusy.value=false}
}
async function revoke(id:string){const owner=identity;libraryBusy.value=true;try{await revokeTemplate(id);if(owner===identity)await refreshLibrary()}catch{if(owner===identity)libraryError.value=t('analyticsBuilder.libraryError')}finally{if(owner===identity)libraryBusy.value=false}}
async function inspectRevision(value:string){
 selectedRevision.value=value;revisionDashboards.value=[];if(!value)return
 const owner=identity;try{const result=await loadRevision(Number(value));if(owner===identity&&selectedRevision.value===value)revisionDashboards.value=result.document.dashboards}catch{if(owner===identity)libraryError.value=t('analyticsBuilder.libraryError')}
}
function importDashboard(source:Dashboard){
 if(!canCreate.value||workspace.value.document.dashboards.length>=30)return
 const d=JSON.parse(JSON.stringify(source)) as Dashboard;d.id=createUuid();d.name=(source.name+' · '+t('analyticsBuilder.copy')).slice(0,120);d.widgets=d.widgets.map(w=>({...w,id:createUuid()}))
 workspace.value.document.dashboards.push(d);activeId.value=d.id;editing.value=true;libraryOpen.value=false;changed()
}
function addMetric(id:string){
  if(!editing.value||!canEdit.value||!dashboard.value||dashboard.value.widgets.length>=40)return
  const dataset=id.startsWith('studio:')?catalog.value.find(d=>d.key===id.slice(7)):undefined
  if(!dataset&&!allowed.value.some(m=>m.id===id))return
  const widget:Widget={id:createUuid(),metric:dataset?'studio':id,kind:'kpi',group:'none',size:'small',title:null,...(dataset?{query:initialQuery(dataset.key)}:{})};dashboard.value.widgets.push(widget);inspectorId.value=widget.id;changed();if(dataset)void queryStudio(widget);else void refreshData()
}
function startDrag(event:DragEvent,item:DhBlockPickerItem){if(event.dataTransfer){event.dataTransfer.setData('application/dhole-metric',item.id);event.dataTransfer.effectAllowed='copy'}}
function dropMetric(event:DragEvent){const id=event.dataTransfer?.getData('application/dhole-metric');if(id)addMetric(id)}
function reorder(items:DhSortableItem[]){if(!dashboard.value||!canEdit.value)return;const byId=new Map(dashboard.value.widgets.map(w=>[w.id,w]));dashboard.value.widgets=items.map(i=>byId.get(i.id)!).filter(Boolean);changed()}
function widgetChange(w:Widget,key:'kind'|'group'|'size',value:string|number){
  if(!canEdit.value)return
  if(w.query&&key==='kind'){const next=String(value) as Widget['kind'];if(!studioKindChoices(w).some(k=>k.value===next))return;if(next==='doughnut'&&w.query.measures.length!==1)return;w.kind=next;w.group='none';if(next==='kpi')w.query.dimensions=[];else if(!w.query.dimensions.length){const field=datasetFor(w)?.fields.find(f=>f.key==='month')??datasetFor(w)?.fields.find(f=>f.type==='text'||f.type==='boolean');if(!field){w.kind='kpi';return}w.query.dimensions=[field.key]}if(next==='pivot'&&w.query.dimensions.length<2){const second=datasetFor(w)?.fields.find(f=>f.type==='text'&&!w.query!.dimensions.includes(f.key));if(second)w.query.dimensions.push(second.key);else w.kind='table'}studioChanged(w);return}
  if(key==='kind'){if(value==='kpi'){w.kind='kpi';w.group='none'}else if((value==='bar'||value==='table'||value==='line'||value==='doughnut')&&allowed.value.find(m=>m.id===w.metric)?.groupable){w.kind=value;w.group=w.group==='none'||value==='line'&&!['month','week','day'].includes(w.group)?'month':w.group}}
  if(key==='group'&&groupChoices(w).some(g=>g.value===value)&&w.kind!=='kpi')w.group=value as WidgetGroup
  if(key==='size'&&(value==='compact'||value==='small'||value==='medium'||value==='wide'))w.size=value
  changed()
}
function setWidgetTitle(w:Widget,value:string){if(canEdit.value){w.title=value.trim().slice(0,120)||null;changed()}}
function setWidgetFilter(w:Widget,group:WidgetGroup,value:string|null){if(!canEdit.value)return;w.filterGroup=group==='none'||!value?null:group;w.filterValue=w.filterGroup?value:null;changed()}
const filterDraft=ref<Record<string,WidgetGroup>>({})
const measureDraft=ref<Record<string,string>>({})
const fieldOptions=(w:Widget)=>datasetFor(w)?.fields.map(f=>({value:f.key,label:localized(f)+' · '+f.key}))??[]
const measureFields=(w:Widget)=>[{value:'',label:t('analyticsBuilder.studio.records')},...fieldOptions(w)]
const measureFieldKey=(w:Widget,index:number)=>measureDraft.value[w.id+':'+index]??(/^(?:COUNT|COUNT_DISTINCT|SUM|AVG|MIN|MAX|MEDIAN)\(([A-Za-z_][A-Za-z_0-9]*)\)$/.exec(w.query?.measures[index]?.expression??'')?.[1]??'')
const fieldFor=(w:Widget,index:number)=>datasetFor(w)?.fields.find(f=>f.key===measureFieldKey(w,index))
const operationOptions=(w:Widget,index:number)=>aggregationOptions(fieldFor(w,index)).map(value=>({value,label:t('analyticsBuilder.studio.operations.'+value)}))
function setMeasure(w:Widget,index:number,op:Aggregation){
  if(!canEdit.value||!w.query)return
  const field=fieldFor(w,index),expression=expressionFor(field,op);if(!expression)return
  w.query.measures[index]={label:field?t('analyticsBuilder.studio.operations.'+op)+' · '+localized(field):t('analyticsBuilder.studio.records'),expression}
  studioChanged(w)
}
function updateMeasure(w:Widget,index:number,key:keyof StudioMeasure,value:string){if(!canEdit.value||!w.query)return;const m=w.query.measures[index];if(m){m[key]=value;studioChanged(w,false)}}
function addMeasure(w:Widget){if(!canEdit.value||!w.query||w.query.measures.length>=STUDIO_MAX_MEASURES||w.kind==='doughnut')return;w.query.measures.push({label:t('analyticsBuilder.studio.records'),expression:'COUNT()'});studioChanged(w)}
function removeMeasure(w:Widget,index:number){if(!canEdit.value||!w.query||w.query.measures.length<2)return;w.query.measures.splice(index,1);for(const key of Object.keys(measureDraft.value))if(key.startsWith(w.id+':'))delete measureDraft.value[key];studioChanged(w)}
function setDimensions(w:Widget,values:string[]){if(!canEdit.value||!w.query||values.length>STUDIO_MAX_DIMENSIONS)return;w.query.dimensions=values;if(!values.length)w.kind='kpi';else if(w.kind==='kpi'||w.kind==='pivot'&&values.length<2)w.kind='table';studioChanged(w)}
function addStudioFilter(w:Widget){if(!canEdit.value||!w.query||(w.query.filters??[]).length>=10)return;const field=datasetFor(w)?.fields[0];if(!field)return;w.query.filters=[...(w.query.filters??[]),{field:field.key,value:''}];studioChanged(w,false)}
function editStudioFilter(w:Widget,index:number,key:'field'|'value',value:string){const f=w.query?.filters?.[index];if(!canEdit.value||!f)return;f[key]=value;studioChanged(w,false)}
function removeStudioFilter(w:Widget,index:number){if(!canEdit.value||!w.query?.filters)return;w.query.filters.splice(index,1);studioChanged(w)}
function studioChanged(w:Widget,run=true){changed();delete studioResults.value[w.id];delete studioErrors.value[w.id];studioGeneration.set(w.id,(studioGeneration.get(w.id)??0)+1);studioLoading.value[w.id]=false;if(run)void queryStudio(w)}
function studioError(e:unknown){const err=e as {status?:number;statusCode?:number;data?:{code?:string};message?:string};return err?.data?.code||((err?.status??err?.statusCode)===403?'studio.field.forbidden':'studio.source.unavailable')}
async function queryStudio(w:Widget){
  if(!w.query||!studioAllowed(w)||!loaded.value||invalid.value)return
  const seq=(studioGeneration.get(w.id)??0)+1,owner=identity,refresh=studioRefreshGeneration;studioGeneration.set(w.id,seq)
  studioLoading.value[w.id]=true;delete studioErrors.value[w.id];delete studioResults.value[w.id]
  const q:StudioQuery=JSON.parse(JSON.stringify(w.query));q.from=dashboard.value?.from??null;q.to=dashboard.value?.to??null
  q.filters=[...(q.filters??[]),...dashboardFilters.value.filter(f=>datasetFor(w)?.fields.some(field=>field.key===f.field))];delete previousResults.value[w.id]
  const current=()=>identity===owner&&studioRefreshGeneration===refresh&&studioGeneration.get(w.id)===seq
  try{const result=await runStudioQuery(q);if(current())studioResults.value[w.id]=result;const range=comparePrevious.value&&datasetFor(w)?.dateField?previousRange(q.from,q.to):null;if(range){const prev=await runStudioQuery({...q,...range});if(current())previousResults.value[w.id]=prev}}catch(e){if(current())studioErrors.value[w.id]=studioError(e)}finally{if(current())studioLoading.value[w.id]=false}
}
async function refreshStudio(){
  const seq=++studioRefreshGeneration;studioResults.value={};studioErrors.value={};studioLoading.value={};previousResults.value={}
  const widgets=visibleWidgets.value.filter(w=>w.query&&studioAllowed(w))
  for(let i=0;i<widgets.length;i+=3){if(seq!==studioRefreshGeneration)return;await Promise.all(widgets.slice(i,i+3).map(queryStudio))}
}
const dimensionLabels=(w:Widget)=>w.query?.dimensions.map(key=>{const f=datasetFor(w)?.fields.find(x=>x.key===key);return f?localized(f):key})??[]
function studioTable(w:Widget){const r=studioResults.value[w.id];if(!r)return {columns:[],rows:[]};const labels=dimensionLabels(w);return w.kind==='pivot'?pivotResult(r,labels):tabularResult(r,labels)}
const studioRows=(w:Widget)=>{const r=studioResults.value[w.id];if(!r)return [];const table=studioTable(w);return table.rows.map(raw=>{const row:Record<string,unknown>=raw;const result:Record<string,unknown>={...row};for(const column of table.columns){if(column.key.startsWith('m')||column.key.startsWith('p')){const unit='unit' in column?column.unit:r.units[Number(column.key.slice(1))];result[column.key]=formatStudioValue(row[column.key],typeof unit==='string'?unit:null,locale.value)}}return result})}
const studioColumns=(w:Widget):DhTableColumn<Record<string,unknown>>[]=>studioTable(w).columns.map(c=>({key:c.key,label:c.label,align:c.key.startsWith('d')?'left':'right'}))
const studioKindChoices=(w:Widget)=>[...kinds.value,...['horizontal','area','stacked','pivot'].map(value=>({value,label:t('analyticsBuilder.kinds.'+value)}))].filter(k=>k.value!=='doughnut'||w.query?.measures.length===1)
function fieldPicker(w:Widget):DhBlockPickerItem[]{return (datasetFor(w)?.fields??[]).map(f=>({id:f.key,title:localized(f),description:f.key,category:'fields',icon:Database,keywords:[f.type,f.key]}))}
function dragField(event:DragEvent,w:Widget,item:DhBlockPickerItem){if(event.dataTransfer&&w.query){event.dataTransfer.setData('application/dhole-analytics-field',JSON.stringify({dataset:w.query.dataset,field:item.id}));event.dataTransfer.effectAllowed='copy'}}
function receiveField(event:DragEvent,w:Widget,role:'dimension'|'measure'){
  if(!canEdit.value||!w.query)return
  try{const payload=JSON.parse(event.dataTransfer?.getData('application/dhole-analytics-field')||'null') as {dataset:string;field:string}|null
    if(!payload||payload.dataset!==w.query.dataset)return
    const field=datasetFor(w)?.fields.find(f=>f.key===payload.field);if(!field)return
    if(role==='dimension'){if(!w.query.dimensions.includes(field.key))setDimensions(w,[...w.query.dimensions,field.key]);return}
    if(w.query.measures.length>=STUDIO_MAX_MEASURES||w.kind==='doughnut')return
    const op=field.type==='number'?'SUM':'COUNT_DISTINCT';const expression=expressionFor(field,op);if(!expression)return
    w.query.measures.push({label:t('analyticsBuilder.studio.operations.'+op)+' · '+localized(field),expression});studioChanged(w)
  }catch{/* Ignore untrusted drag payload. */}
}
function exportStudio(w:Widget,format:'csv'|'xlsx'){
  if(!has('analytics.export')||!studioAllowed(w)||!studioResults.value[w.id])return
  const table=studioTable(w);if(!table.columns.length)return
  const name=widgetName(w).replace(/[<>:"/\\|?*]/g,'-')
  if(format==='xlsx'){downloadExcelWorkbook({fileName:name,sheets:[{name,columns:table.columns,rows:table.rows}]});return}
  const url=URL.createObjectURL(new Blob([studioCsv(table)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name+'.csv';document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),0)
}
function setDashboardFilter(field:string,value:string){const existing=dashboardFilters.value.filter(f=>f.field!==field);dashboardFilters.value=value?[...existing,{field,value}]:existing;void refreshStudio()}
const globalFields=computed(()=>{const fields=new Map<string,string>();for(const w of visibleWidgets.value){if(!w.query)continue;for(const f of datasetFor(w)?.fields??[])if(['text','boolean'].includes(f.type))fields.set(f.key,localized(f))}return [...fields].map(([value,label])=>({value,label:label+' · '+value}))})
const globalField=ref(''),globalValue=ref('')
function crossFilter(w:Widget,index:number){const result=studioResults.value[w.id];const row=result?.rows[index];if(!row?.dimensions||!w.query)return;const field=w.query.dimensions[0],value=row.dimensions[0];if(field&&value&&globalFields.value.some(f=>f.value===field))setDashboardFilter(field,value)}
function previousValue(w:Widget,index:number){return previousResults.value[w.id]?.rows[0]?.values[index]}
function setStudioLimit(w:Widget,value:string|number){if(canEdit.value&&w.query){w.query.limit=Number(value);studioChanged(w)}}
function setStudioSort(w:Widget,value:string|number){if(canEdit.value&&w.query){w.query.sort=String(value) as StudioQuery['sort'];studioChanged(w)}}

function removeWidget(id:string){if(!canEdit.value||!dashboard.value)return;dashboard.value.widgets=dashboard.value.widgets.filter(w=>w.id!==id);studioGeneration.set(id,(studioGeneration.get(id)??0)+1);delete studioResults.value[id];delete studioErrors.value[id];delete studioLoading.value[id];changed()}
function move(index:number,direction:number){if(!canEdit.value||!dashboard.value)return;const next=[...dashboard.value.widgets],target=index+direction;if(target<0||target>=next.length)return;const [item]=next.splice(index,1);if(item){next.splice(target,0,item);reorder(next)}}
function setName(value:string){if(dashboard.value&&canEdit.value){dashboard.value.name=value.slice(0,120);changed()}}
function setDate(key:'from'|'to',value:string){if(dashboard.value&&canEdit.value){dashboard.value[key]=value||null;changed();void refreshStudio()}}
const visibleWidgets=computed(()=>dashboard.value?.widgets??[])
const sortableItems=computed<DhSortableItem[]>(()=>visibleWidgets.value.map(w=>({...w,disabled:!canEdit.value||!editing.value})))
const currentMetrics=computed(()=>[...new Set(visibleWidgets.value.map(w=>w.metric))].filter(id=>allowed.value.some(m=>m.id===id)))
async function refreshData(){
  const seq=++dataGeneration;price.value=null;report.value=null;counts.value={};failed.value=[];dataBusy.value=true
  if(!loaded.value||!has('analytics.dashboard.view')){dataBusy.value=false;return}
  const ids=currentMetrics.value;const jobs:Array<Promise<void>>=[]
  if(ids.some(id=>id.startsWith('pricing.')&&!id.startsWith('pricing.requests.')&&!id.startsWith('pricing.pending.')))jobs.push(loadPricing().then(r=>{if(seq===dataGeneration)price.value=r}).catch(()=>{if(seq===dataGeneration)failed.value.push('pricing')}))
  if(ids.some(id=>id.startsWith('pricing.requests.')||id.startsWith('pricing.pending.')))jobs.push(loadOperationalReport().then(r=>{if(seq===dataGeneration)report.value=r}).catch(()=>{if(seq===dataGeneration)failed.value.push('requests','pending')}))
  if(ids.some(id=>id.startsWith('operations.')))jobs.push(loadOperations().then(r=>{if(seq===dataGeneration)counts.value={...counts.value,...r}}).catch(()=>{if(seq===dataGeneration)failed.value.push('operations')}))
  for(const id of ids.filter(id=>id.startsWith('crm.')||id.startsWith('srm.')))jobs.push(loadCount(id).then(r=>{if(seq===dataGeneration)counts.value={...counts.value,[id]:r}}).catch(()=>{if(seq===dataGeneration)failed.value.push(id)}))
  jobs.push(refreshStudio());await Promise.all(jobs);if(seq===dataGeneration)dataBusy.value=false
}
function resultFor(w:Widget):ResultRow[]{
  if(!allowed.value.some(m=>m.id===w.metric))return []
  if(w.metric.startsWith('pricing.requests.')||w.metric.startsWith('pricing.pending.'))return report.value===null||invalid.value?[]:operationalValues(report.value,w,dashboard.value?.from??null,dashboard.value?.to??null)
  if(w.metric.startsWith('pricing.'))return price.value===null||invalid.value?[]:pricingValues(price.value,w,dashboard.value?.from??null,dashboard.value?.to??null)
  const value=counts.value[w.metric];return typeof value==='number'&&Number.isFinite(value)?[{label:'',value}]:[]
}
function display(value:unknown,w:Widget){if(typeof value!=='number'||!Number.isFinite(value))return '—';const unit=metrics.find(m=>m.id===w.metric)?.unit;return new Intl.NumberFormat(locale.value,{maximumFractionDigits:2,...(unit&&unit!=='%'&&unit!=='h'?{style:'currency' as const,currency:unit}:{})}).format(value)+(unit==='%'?'%':unit==='h'?' h':'')}
function barWidth(row:ResultRow,w:Widget){const max=resultFor(w).reduce((n,r)=>Math.max(n,Math.abs(r.value??0)),0);return max?Math.abs(row.value??0)/max*100:0}
function widgetError(w:Widget){return failed.value.includes(w.metric)||failed.value.includes(metrics.find(m=>m.id===w.metric)?.source??'')}
const chartNodes=new Map<string,HTMLCanvasElement>(),charts=new Map<string,Chart>()
function destroyChart(id:string){charts.get(id)?.destroy();charts.delete(id)}
function chartRef(id:string,element:unknown){if(element instanceof HTMLCanvasElement){chartNodes.set(id,element)}else{chartNodes.delete(id);destroyChart(id)}}
function renderCharts(){
  for(const w of visibleWidgets.value){
    const canvas=chartNodes.get(w.id);destroyChart(w.id)
    if(!canvas||(!w.query&&w.kind!=='line'&&w.kind!=='doughnut')||(w.query&&!['line','bar','doughnut','horizontal','area','stacked'].includes(w.kind)))continue
    const rows=resultFor(w),palette=['--dh-primary','--dh-success','--dh-warning','--dh-danger','--dh-text-muted'].map(key=>getComputedStyle(canvas).getPropertyValue(key).trim()).filter(Boolean)
    const primary=palette[0]||getComputedStyle(canvas).color
    if(w.query){const r=studioResults.value[w.id];if(!r||!r.rows.length||w.kind==='doughnut'&&r.rows.some(row=>(row.values[0]??0)<0))continue;const type=w.kind==='line'||w.kind==='area'?'line':w.kind==='doughnut'?'doughnut':'bar';charts.set(w.id,new Chart(canvas,{type,data:{labels:r.rows.map(row=>row.label),datasets:r.labels.map((label,i)=>({label:label+(r.units[i]?' · '+r.units[i]:''),data:r.rows.map(row=>row.values[i]??null),fill:w.kind==='area',borderColor:palette[i%Math.max(palette.length,1)]||primary,backgroundColor:type==='doughnut'?r.rows.map((_,j)=>palette[j%Math.max(palette.length,1)]||primary):palette[i%Math.max(palette.length,1)]||primary}))},options:{responsive:true,maintainAspectRatio:false,animation:false,onClick:(_event,items)=>{const item=items[0];if(item)crossFilter(w,item.index)},indexAxis:w.kind==='horizontal'?'y':'x',...(w.kind==='stacked'?{scales:{x:{stacked:true},y:{stacked:true}}}:{}),plugins:{legend:{display:true,labels:{color:getComputedStyle(canvas).color}}}}}));continue}
    const values=rows.map(row=>row.value)
    if(!rows.length||w.kind==='doughnut'&&values.some(v=>v!==null&&v<0))continue
    charts.set(w.id,new Chart(canvas,{type:w.kind==='line'?'line':'doughnut',data:{labels:rows.map(r=>r.label),datasets:[{label:w.title||nameOf(w.metric),data:values,borderColor:primary,backgroundColor:w.kind==='doughnut'?rows.map((_,i)=>palette[i%Math.max(palette.length,1)]||primary):primary}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:w.kind==='doughnut',labels:{color:getComputedStyle(canvas).color}}},...(w.kind==='line'?{scales:{x:{ticks:{color:getComputedStyle(canvas).color}},y:{ticks:{color:getComputedStyle(canvas).color}}}}:{})}}))
  }
}
watch([visibleWidgets,price,report,counts,studioResults,activeId,()=>dashboard.value?.from,()=>dashboard.value?.to,editing,locale],()=>{void nextTick().then(renderCharts)},{deep:true,flush:'post'})
watch(()=>auth.userId,()=>{void openWorkspace()})
watch(()=>props.homeMode,()=>{if(props.homeMode&&workspace.value.document.homeDashboardId)activeId.value=workspace.value.document.homeDashboardId})
watch(permissionKey,async()=>{resetStudio();await refreshCatalog();void refreshData()})
watch(activeId,()=>{selectedId.value=null;inspectorId.value=null;filterDraft.value={};measureDraft.value={};pendingDeleteId.value=null;dashboardFilters.value=[];globalField.value='';globalValue.value='';comparePrevious.value=false;void refreshData()})
useRealtimeListRefresh({prefixes:['/api/pricing','/api/operations','/api/crm','/api/config','/api/auth','/api/auditlogs','/api/storage','/api/notifications','/api/data-extraction','/api/ai'],refresh:refreshData})
useOperationsDashboardRealtime(()=>{void refreshData()})
function onFocus(){void refreshData();if(!dirty.value&&!saving.value&&loaded.value){const seq=identity;void loadWorkspace().then(r=>{if(seq===identity&&!dirty.value&&!saving.value&&r.revision!==workspace.value.revision){workspace.value=r;if(!r.document.dashboards.some(d=>d.id===activeId.value))activeId.value=r.document.dashboards[0]?.id??'';void refreshData()}}).catch(()=>{})}}
onMounted(()=>{void openWorkspace();window.addEventListener('focus',onFocus)})
onBeforeUnmount(()=>{++identity;++dataGeneration;clearTimer();resetStudio();window.removeEventListener('focus',onFocus);for(const chart of charts.values())chart.destroy();charts.clear();chartNodes.clear()})
</script>
<template>
  <section class="flex min-w-0 flex-col gap-4">
    <DhPageHeader :title="t('analyticsBuilder.title')" :subtitle="t('analyticsBuilder.subtitle')" :icon="LayoutDashboard" hide-excel-export>
      <template #actions>
        <DhButton :label="t('analyticsBuilder.sharedLibrary')" variant="secondary" :disabled="!loaded" @click="openLibrary"/>
        <DhButton :label="t('analyticsBuilder.newDashboard')" :icon="Plus" :disabled="!canCreate" @click="createDashboard"/>
        <DhButton v-if="dashboard&&canEdit" :label="t(editing?'analyticsBuilder.viewMode':'analyticsBuilder.editMode')" variant="secondary" @click="editing=!editing;inspectorId=null"/>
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
            <DhInput :model-value="dashboard.name" :label="t('analyticsBuilder.name')" :disabled="!canEdit||!editing" @update:model-value="setName"/>
            <DhInput :model-value="dashboard.from" type="date" :label="t('analyticsBuilder.from')" :disabled="!canEdit" @update:model-value="setDate('from',$event)"/>
            <DhInput :model-value="dashboard.to" type="date" :label="t('analyticsBuilder.to')" :disabled="!canEdit" @update:model-value="setDate('to',$event)"/>
          </div>
          <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs text-[var(--dh-text-muted)]">{{ invalid?t('analyticsBuilder.invalid'):t('analyticsBuilder.dateHint') }} · {{ dirty?t('analyticsBuilder.unsaved'):t('analyticsBuilder.saved') }}</p>
            <DhButton :label="t(workspace.document.homeDashboardId===dashboard.id?'analyticsBuilder.unsetHome':'analyticsBuilder.setHome')" variant="secondary" size="sm" @click="setHome"/>
            <DhButton v-if="canDelete" :label="t('analyticsBuilder.delete')" :icon="Trash2" variant="danger" size="sm" @click="pendingDeleteId=activeId"/>
          </div>
          <div v-if="globalFields.length" class="mt-3 grid gap-2 sm:grid-cols-3">
            <DhSelect searchable :model-value="globalField" :options="globalFields" :label="t('analyticsBuilder.studio.globalFilter')" @update:model-value="globalField=String($event)"/>
            <DhInput :model-value="globalValue" :label="t('analyticsBuilder.filterValue')" @update:model-value="globalValue=$event"/>
            <DhButton :label="t('analyticsBuilder.studio.applyFilter')" :disabled="!globalField||!globalValue" @click="setDashboardFilter(globalField,globalValue)"/>
            <DhButton v-for="filter in dashboardFilters" :key="filter.field" variant="secondary" size="sm" :label="filter.field+' = '+filter.value+' ×'" @click="setDashboardFilter(filter.field,'')"/>
            <DhButton v-if="dashboard.from&&dashboard.to" variant="secondary" :label="t(comparePrevious?'analyticsBuilder.studio.disableComparison':'analyticsBuilder.studio.compare')" @click="comparePrevious=!comparePrevious;void refreshStudio()"/>
          </div>
          <p v-if="globalFields.length" class="mt-2 text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.globalHint')}}</p>
        </DhCard>
        <div class="grid min-w-0 gap-4" :class="editing?'xl:grid-cols-[minmax(240px,1fr)_minmax(0,4fr)]':'grid-cols-1'">
          <DhCard v-if="editing&&canEdit" :title="t('analyticsBuilder.studio.library')" :subtitle="t('analyticsBuilder.studio.hint')" :icon="Database" padding="sm">
            <p v-if="catalogError" role="alert" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.catalogError')}}</p>
            <DhBlockPicker :model-value="selectedId" :categories="categories" :items="pickerItems" :search-placeholder="t('analyticsBuilder.search')" :empty-title="t('analyticsBuilder.noSources')" @update:model-value="selectedId=$event" @select="addMetric($event.id)" @dragstart="startDrag"/>
          </DhCard>
          <DhCard :title="dashboard.name" :subtitle="editing?t('analyticsBuilder.canvasHint'):undefined" padding="sm" @dragover.prevent @drop.prevent="dropMetric">
            <DhEmptyState v-if="!visibleWidgets.length" :icon="BarChart3" :title="t('analyticsBuilder.dropHere')" :description="t('analyticsBuilder.libraryHint')"/>
            <DhSortable v-else :model-value="sortableItems" layout="grid" :grid-columns="4" :hide-handles="!editing" :item-label="item=>nameOf(String(item.metric))" @update:model-value="reorder">
              <template #item="{item,index}">
                <DhCard :title="visibleWidgets.find(w=>w.id===item.id)?widgetName(visibleWidgets.find(w=>w.id===item.id)!):nameOf(String(item.metric))" padding="sm">
                  <template #actions>
                    <div v-if="canEdit&&editing" class="flex flex-wrap gap-1">
                      <DhButton :label="t('analyticsBuilder.configure')" size="sm" variant="ghost" @click="inspectorId=inspectorId===item.id?null:String(item.id)"/>
                      <DhButton :icon="ArrowUp" size="sm" variant="ghost" :disabled="index===0" :aria-label="t('analyticsBuilder.up')" @click="move(index,-1)"/>
                      <DhButton :icon="ArrowDown" size="sm" variant="ghost" :disabled="index===visibleWidgets.length-1" :aria-label="t('analyticsBuilder.down')" @click="move(index,1)"/>
                      <DhButton :icon="Trash2" size="sm" variant="ghost" :aria-label="t('analyticsBuilder.remove')" @click="removeWidget(String(item.id))"/>
                    </div>
                  </template>
                  <template v-for="w in visibleWidgets.filter(w=>w.id===item.id)" :key="w.id">
                    <template v-if="w.query">
                      <p v-if="!studioAllowed(w)" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.denied')}}</p>
                      <p v-else-if="studioErrors[w.id]" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.queryError')}} · {{studioErrors[w.id]}}</p>
                      <p v-else-if="studioLoading[w.id]" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.loading')}}</p>
                      <template v-else-if="studioResults[w.id]">
                        <div v-if="w.kind==='kpi'" class="grid gap-3 sm:grid-cols-2">
                          <div v-for="(label,i) in studioResults[w.id]?.labels" :key="i" class="min-w-0"><p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{label}}</p><p class="break-words text-2xl font-black text-[var(--dh-text)]">{{formatStudioValue(studioResults[w.id]?.rows[0]?.values[i],studioResults[w.id]?.units[i],locale)}}</p><p v-if="previousResults[w.id]" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.previous')}}: {{formatStudioValue(previousValue(w,i),studioResults[w.id]?.units[i],locale)}}</p></div>
                        </div>
                        <div v-else-if="w.kind!=='table'&&w.kind!=='pivot'&&studioResults[w.id]?.rows.length&&!(w.kind==='doughnut'&&studioResults[w.id]?.rows.some(r=>(r.values[0]??0)<0))" class="relative h-64 min-w-0"><canvas :ref="el=>chartRef(w.id,el)" role="img" :aria-label="widgetName(w)"/></div>
                        <DhDataTable v-else :columns="studioColumns(w)" :rows="studioRows(w)" :empty-text="t('analyticsBuilder.noRows')" @row-click="row=>{if(w.kind!=='pivot')crossFilter(w,Number(row.id))}"/>
                        <div v-if="has('analytics.export')" class="mt-2 flex flex-wrap gap-2"><DhButton variant="ghost" size="sm" :label="t('analyticsBuilder.studio.exportExcel')" @click="exportStudio(w,'xlsx')"/><DhButton variant="ghost" size="sm" :label="t('analyticsBuilder.studio.exportCsv')" @click="exportStudio(w,'csv')"/></div>
                        <p v-if="!datasetFor(w)?.dateField" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.snapshot')}}</p>
                        <p class="mt-2 text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.coverage',{matched:studioResults[w.id]?.matchedRows,total:studioResults[w.id]?.sourceRows})}} · {{studioResults[w.id]?.groupsLimited?t('analyticsBuilder.studio.limited'):''}}</p>
                      </template>
                      <p v-else class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.runHint')}}</p>
                      <div v-if="canEdit&&editing&&inspectorId===w.id&&studioAllowed(w)" class="mt-4 grid gap-3" @dragstart.stop>
                        <DhInput :model-value="w.title||''" :label="t('analyticsBuilder.widgetTitle')" @update:model-value="setWidgetTitle(w,$event)"/>
                        <div class="grid gap-2 sm:grid-cols-2"><DhSelect :model-value="w.kind" :label="t('analyticsBuilder.visual')" :options="studioKindChoices(w)" @update:model-value="widgetChange(w,'kind',$event)"/><DhSelect :model-value="w.size" :label="t('analyticsBuilder.size')" :options="sizes" @update:model-value="widgetChange(w,'size',$event)"/></div>
                        <DhBlockPicker :model-value="null" :categories="[{key:'fields',label:t('analyticsBuilder.studio.field')}]" :items="fieldPicker(w)" :search-placeholder="t('analyticsBuilder.search')" @dragstart="(event,item)=>dragField(event,w,item)"/>
                        <div class="grid gap-2 sm:grid-cols-2">
                          <DhCard padding="sm" @dragover.prevent @drop.stop.prevent="receiveField($event,w,'dimension')"><p class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.dropDimension')}}</p><DhMultiSelect :model-value="w.query.dimensions" :options="fieldOptions(w)" :label="t('analyticsBuilder.studio.dimensions')" @update:model-value="setDimensions(w,$event)"/></DhCard>
                          <DhCard padding="sm" @dragover.prevent @drop.stop.prevent="receiveField($event,w,'measure')"><p class="text-sm font-semibold text-[var(--dh-text)]">{{t('analyticsBuilder.studio.dropMeasure')}}</p><p class="text-xs text-[var(--dh-text-muted)]">{{w.query.measures.length}} / {{STUDIO_MAX_MEASURES}}</p></DhCard>
                        </div>
                        <DhCard v-for="(m,i) in w.query.measures" :key="i" padding="sm">
                          <div class="grid gap-2 sm:grid-cols-2">
                            <DhSelect searchable :model-value="measureFieldKey(w,i)" :options="measureFields(w)" :label="t('analyticsBuilder.studio.field')" @update:model-value="measureDraft[w.id+':'+i]=String($event);setMeasure(w,i,'COUNT')"/>
                            <DhSelect :model-value="m.expression.split('(')[0]||''" :options="operationOptions(w,i)" :label="t('analyticsBuilder.studio.aggregation')" @update:model-value="setMeasure(w,i,$event as Aggregation)"/>
                            <DhInput :model-value="m.label" :label="t('analyticsBuilder.widgetTitle')" @update:model-value="updateMeasure(w,i,'label',$event)"/>
                            <DhInput :model-value="m.expression" :disabled="!has('analytics.formula.create')" :label="t('analyticsBuilder.studio.formula')" @update:model-value="updateMeasure(w,i,'expression',$event)"/>
                          </div>
                          <DhButton v-if="w.query.measures.length>1" class="mt-2" size="sm" variant="ghost" :label="t('analyticsBuilder.remove')" @click="removeMeasure(w,i)"/>
                        </DhCard>
                        <DhButton v-if="w.query.measures.length<STUDIO_MAX_MEASURES&&w.kind!=='doughnut'" variant="secondary" :label="t('analyticsBuilder.studio.addMeasure')" @click="addMeasure(w)"/>
                        <div v-for="(f,i) in w.query.filters||[]" :key="i" class="grid gap-2 sm:grid-cols-2">
                          <DhSelect searchable :model-value="f.field" :options="fieldOptions(w)" :label="t('analyticsBuilder.filterBy')" @update:model-value="editStudioFilter(w,i,'field',String($event))"/>
                          <DhInput :model-value="f.value" :label="t('analyticsBuilder.filterValue')" @update:model-value="editStudioFilter(w,i,'value',$event)"/>
                          <DhButton variant="ghost" size="sm" :label="t('analyticsBuilder.remove')" @click="removeStudioFilter(w,i)"/>
                        </div>
                        <DhButton v-if="(w.query.filters||[]).length<10" variant="secondary" :label="t('analyticsBuilder.studio.addFilter')" @click="addStudioFilter(w)"/>
                        <div class="grid gap-2 sm:grid-cols-2"><DhSelect :model-value="w.query.sort||'label'" :options="orderChoices" :label="t('analyticsBuilder.sort')" @update:model-value="setStudioSort(w,$event)"/><DhSelect :model-value="String(w.query.limit)" :options="limitChoices" :label="t('analyticsBuilder.limit')" @update:model-value="setStudioLimit(w,$event)"/></div>
                        <p class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.formulaHint')}}</p>
                        <DhButton :label="t('analyticsBuilder.studio.run')" :loading="studioLoading[w.id]" @click="queryStudio(w)"/>
                      </div>
                    </template>
                    <template v-else>
                    <p v-if="!allowed.some(m=>m.id===w.metric)" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.denied')}}</p>
                    <p v-else-if="widgetError(w)" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.sourceError')}}</p>
                    <p v-else-if="dataBusy&&!resultFor(w).length" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.loading')}}</p>
                    <p v-else-if="w.kind==='kpi'" class="break-words text-3xl font-black text-[var(--dh-text)]">{{display(resultFor(w)[0]?.value,w)}}</p>
                    <div v-else-if="(w.kind==='line'||w.kind==='doughnut')&&resultFor(w).length&&!(w.kind==='doughnut'&&resultFor(w).some(r=>r.value!==null&&r.value<0))" class="relative h-64 min-w-0"><canvas :ref="el=>chartRef(w.id,el)" role="img" :aria-label="w.title||nameOf(w.metric)"/></div>
                    <div v-else-if="w.kind==='bar'||w.kind==='doughnut'" class="space-y-3">
                      <div v-for="row in resultFor(w)" :key="row.label">
                        <div class="flex flex-wrap justify-between gap-2 text-xs text-[var(--dh-text)]"><span>{{row.label}}</span><strong>{{display(row.value,w)}}</strong></div>
                        <div class="mt-1 h-2 overflow-hidden rounded-full bg-[var(--dh-border)]"><div class="h-full rounded-full bg-[var(--dh-primary)]" :style="{width:barWidth(row,w)+'%'}"/></div>
                      </div>
                      <p v-if="!resultFor(w).length" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.noRows')}}</p>
                    </div>
                    <DhDataTable v-else :columns="columns" :rows="resultFor(w)" :empty-text="t('analyticsBuilder.noRows')">
                      <template #cell-value="{value}">{{display(value,w)}}</template>
                    </DhDataTable>
                    <div v-if="canEdit&&editing&&inspectorId===w.id" class="mt-4 grid gap-2 sm:grid-cols-2" @dragstart.stop>
                      <DhInput :model-value="w.title||''" :label="t('analyticsBuilder.widgetTitle')" @update:model-value="setWidgetTitle(w,$event)"/>
                      <DhSelect :model-value="w.kind" :label="t('analyticsBuilder.visual')" :options="allowed.find(m=>m.id===w.metric)?.groupable?kinds:kinds.filter(k=>k.value==='kpi')" @update:model-value="widgetChange(w,'kind',$event)"/>
                      <DhSelect v-if="w.kind!=='kpi'" :model-value="w.group" :label="t('analyticsBuilder.group')" :options="groupChoices(w)" @update:model-value="widgetChange(w,'group',$event)"/>
                      <DhSelect :model-value="w.size" :label="t('analyticsBuilder.size')" :options="sizes" @update:model-value="widgetChange(w,'size',$event)"/>
                      <DhSelect v-if="groupsFor(w.metric).length" :label="t('analyticsBuilder.filterBy')" :model-value="filterDraft[w.id]||w.filterGroup||'none'" :options="filtersFor(w)" @update:model-value="filterDraft[w.id]=String($event) as WidgetGroup;setWidgetFilter(w,'none',null)"/>
                      <DhSelect v-if="(filterDraft[w.id]||w.filterGroup)&&filterDraft[w.id]!=='none'" :label="t('analyticsBuilder.filterValue')" :model-value="w.filterValue||''" :options="[{value:'',label:t('analyticsBuilder.noFilter')},...filterValues({...w,filterGroup:filterDraft[w.id]||w.filterGroup})]" @update:model-value="setWidgetFilter(w,(filterDraft[w.id]||w.filterGroup||'none'),String($event)||null)"/>
                      <DhSelect v-if="w.kind!=='kpi'&&w.kind!=='line'" :label="t('analyticsBuilder.sort')" :model-value="w.sort||'label'" :options="orderChoices" @update:model-value="w.sort=$event as Widget['sort'];changed()"/>
                      <DhSelect v-if="w.kind!=='kpi'" :label="t('analyticsBuilder.limit')" :model-value="String(w.limit??500)" :options="limitChoices" @update:model-value="w.limit=Number($event);changed()"/>
                    </div>
                    </template>
                  </template>
                </DhCard>
              </template>
            </DhSortable>
          </DhCard>
        </div>
      </template>
    </template>
    <DhModal :open="libraryOpen" :title="t('analyticsBuilder.sharedLibrary')" size="xl" surface="solid" @close="libraryOpen=false">
      <div class="grid gap-4">
        <p v-if="libraryError" role="alert" class="text-sm text-[var(--dh-text)]">{{libraryError}}</p>
        <DhCard v-if="dashboard&&has('analytics.dashboard.share')" :title="t('analyticsBuilder.publishTemplate')" padding="sm">
          <p class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.shareNotice')}}</p>
          <div class="grid gap-2 sm:grid-cols-2">
            <DhSelect :model-value="audienceKind" :options="[{value:'user',label:t('analyticsBuilder.shareUser')},...(has('analytics.dashboard.publish')?[{value:'role',label:t('analyticsBuilder.shareRole')}]:[])]" @update:model-value="audienceKind=$event==='role'?'role':'user';void loadAudience()"/>
            <DhSelect v-if="audienceOptions.length" searchable :model-value="audience" :options="audienceOptions" @update:model-value="audience=String($event)"/>
            <DhInput v-else :model-value="audience" :label="t(audienceKind==='user'?'analyticsBuilder.userIdentifier':'analyticsBuilder.roleIdentifier')" @update:model-value="audience=$event"/>
          </div>
          <DhButton class="mt-2" :label="t('analyticsBuilder.publishTemplate')" :disabled="dirty||saving||!audience.trim()" :loading="libraryBusy" @click="publish"/>
        </DhCard>
        <DhCard :title="t('analyticsBuilder.availableTemplates')" padding="sm">
          <p v-if="!libraryItems.length" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.noRows')}}</p>
          <div v-for="item in libraryItems" :key="item.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
            <div><p class="text-sm font-semibold text-[var(--dh-text)]">{{item.dashboard.name}}</p><p class="text-xs text-[var(--dh-text-muted)]">{{item.dashboard.widgets.length}} · {{t(item.audienceKind==='role'?'analyticsBuilder.shareRole':'analyticsBuilder.shareUser')}}</p></div>
            <div class="flex gap-2"><DhButton size="sm" variant="secondary" :disabled="!canCreate" :label="t('analyticsBuilder.copy')" @click="importDashboard(item.dashboard)"/><DhButton v-if="item.ownerId===auth.userId" size="sm" variant="danger" :label="t('analyticsBuilder.revoke')" @click="revoke(item.id)"/></div>
          </div>
        </DhCard>
        <DhCard :title="t('analyticsBuilder.revisionHistory')" padding="sm">
          <DhSelect :model-value="selectedRevision" :options="historyItems.map(r=>({value:String(r.revision),label:'#'+r.revision+' · '+new Date(r.savedAtUtc).toLocaleString(locale)}))" @update:model-value="inspectRevision(String($event))"/>
          <div v-for="item in revisionDashboards" :key="item.id" class="flex justify-between gap-2 py-2"><span>{{item.name}}</span><DhButton size="sm" variant="secondary" :disabled="!canCreate" :label="t('analyticsBuilder.copy')" @click="importDashboard(item)"/></div>
        </DhCard>
      </div>
    </DhModal>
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
