<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Chart from 'chart.js/auto'
import type { ChartConfiguration } from 'chart.js'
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
import { metrics, allowedMetric, pricingValues, operationalValues, groupsFor, filterOptions, type WidgetGroup, type OperationalReport, type Dashboard, type Widget, type Workspace, type ResultRow, type PricingRow, type WorkspaceRevision, type SharedDashboard, type ShareAudienceKind, type OperationsAudience } from '../model/dashboardModel'
import { loadWorkspace, saveWorkspace, loadPricing, loadOperations, loadCount, loadOperationalReport, loadStudioCatalog, runStudioQuery, loadHistory, loadRevision, loadLibrary, publishTemplate, revokeTemplate, loadSharedDashboard, loadOperationsAudiences } from '../services/analyticsApi'
import { conditionalExpression, conditionalComparisons, type ConditionalComparison, drillQuery, windowChoices, visualResultEligible, queryWithRelations, filterOperators, filterNeedsValue, type StudioFilterOperator, guidedQuery, recommendedVisual, aggregationOptions, expressionFor, initialQuery, fieldVisible, formatStudioValue, pivotResult, tabularResult, studioCsv, previousRange, effectiveDataset, canRemoveRelation, visualEligible, waterfallValues, treemapCells, STUDIO_MAX_DIMENSIONS, STUDIO_MAX_MEASURES, type Aggregation, type StudioDataset, type StudioQuery, type StudioResult, type StudioWindow } from '../model/studioModel'
const props=withDefaults(defineProps<{homeMode?:boolean}>(),{homeMode:false})
const {t,locale}=useI18n()
const auth=useAuthStore()
const has=(scope:string)=>auth.hasScope(scope)
const workspace=ref<Workspace>({revision:0,document:{dashboards:[]}})
const libraryOpen=ref(false),libraryBusy=ref(false),libraryError=ref(''),libraryItems=ref<SharedDashboard[]>([]),historyItems=ref<WorkspaceRevision[]>([]),selectedRevision=ref(''),revisionDashboards=ref<Dashboard[]>([]),audienceKind=ref<ShareAudienceKind>('user'),audience=ref(''),audienceOptions=ref<{value:string;label:string}[]>([]),libraryGeneration=ref(0)
const operationsAudiences=ref<OperationsAudience[]>([])
const shareMode=ref('copy'),liveItem=ref<SharedDashboard|null>(null),liveId=ref<string|null>(null)
let liveGeneration=0,liveTimer:number|undefined
const activeId=ref(''), selectedId=ref<string|null>(null), pendingDeleteId=ref<string|null>(null)
const loaded=ref(false), loading=ref(false), saving=ref(false), dirty=ref(false), error=ref(''), conflict=ref(false)
const catalog=ref<StudioDataset[]>([]), catalogError=ref(false), studioResults=ref<Record<string,StudioResult>>({}), studioErrors=ref<Record<string,string>>({}), studioLoading=ref<Record<string,boolean>>({})
const studioGeneration=new Map<string,number>()
const dashboardFilters=ref<{field:string;value:string}[]>([]), comparePrevious=ref(false), previousResults=ref<Record<string,StudioResult>>({})
const exploreId=ref<string|null>(null),exploreDimension=ref(''),exploreScope=ref(''),exploreGroups=ref<{value:string;label:string}[]>([]),exploreResult=ref<StudioResult|null>(null),exploreBusy=ref(false),exploreError=ref('')
let exploreGeneration=0
let catalogGeneration=0,studioRefreshGeneration=0
const editing=ref(false), inspectorId=ref<string|null>(null), report=ref<OperationalReport|null>(null)
const dataBusy=ref(false), price=ref<PricingRow[]|null>(null), counts=ref<Record<string,number>>({}), failed=ref<string[]>([])
let identity=0, dataGeneration=0, editGeneration=0, timer:ReturnType<typeof setTimeout>|undefined
const dashboard=computed(()=>liveId.value?liveItem.value?.dashboard:workspace.value.document.dashboards.find(d=>d.id===activeId.value))
const canCreate=computed(()=>loaded.value&&has('analytics.dashboard.create'))
const canEdit=computed(()=>loaded.value&&!liveId.value&&has('analytics.dashboard.edit'))
const audienceLabel=(kind:ShareAudienceKind)=>t('analyticsBuilder.'+({user:'shareUser',role:'shareRole',team:'shareTeam',department:'shareDepartment'}[kind]))
const audienceKindChoices=computed(()=>{const kinds:ShareAudienceKind[]=['user'];if(has('analytics.dashboard.publish')){kinds.push('role');if(operationsAudiences.value.some(a=>a.kind==='team'))kinds.push('team');if(operationsAudiences.value.some(a=>a.kind==='department'))kinds.push('department')}return kinds.map(value=>({value,label:audienceLabel(value)}))})
const canDelete=computed(()=>loaded.value&&!liveId.value&&has('analytics.dashboard.delete'))
const allowed=computed(()=>metrics.filter(m=>allowedMetric(m,has)))
const permissionKey=computed(()=>[auth.userId,...allowed.value.map(m=>m.id),has('analytics.dashboard.view'),has('analytics.datasource.query'),has('analytics.formula.create')].join('|'))
const nameOf=(id:string)=>id==='studio'?t('analyticsBuilder.studio.title'):t('analyticsBuilder.metrics.'+id.replaceAll('.','_'))
const localized=(value:{label:string;labelEn:string})=>locale.value.startsWith('en')?value.labelEn:value.label
const baseDatasetFor=(w:Widget)=>catalog.value.find(d=>d.key===w.query?.dataset)
const datasetFor=(w:Widget)=>effectiveDataset(baseDatasetFor(w),w.query)
const relationChoices=(w:Widget)=>(baseDatasetFor(w)?.relations??[]).map(r=>({value:r.key,label:localized(r)}))
const studioAllowed=(w:Widget)=>has('analytics.datasource.query')&&!!w.query&&fieldVisible(datasetFor(w),w.query)
const widgetName=(w:Widget)=>w.title||(w.query?(datasetFor(w)?localized(datasetFor(w)!):w.query.dataset):nameOf(w.metric))
const pickerItems=computed<DhBlockPickerItem[]>(()=>[...catalog.value.map(d=>({id:'studio:'+d.key,title:localized(d),description:t('analyticsBuilder.studio.fields',{count:d.fields.length}),keywords:d.fields.flatMap(f=>[f.key,f.label,f.labelEn]),category:'studio',icon:Database,disabled:!canEdit.value||!dashboard.value})),...allowed.value.map(m=>({id:m.id,title:nameOf(m.id),category:m.source,icon:BarChart3,disabled:!canEdit.value||!dashboard.value}))])
const quickSource=ref(''),quickField=ref(''),quickOperation=ref<Aggregation>('COUNT'),quickDimension=ref('')
const quickConditionField=ref(''),quickConditionOp=ref<ConditionalComparison>('eq'),quickConditionValue=ref('')
const quickDataset=computed(()=>catalog.value.find(d=>d.key===quickSource.value))
const quickSources=computed(()=>catalog.value.map(d=>({value:d.key,label:localized(d)})))
const quickFields=computed(()=>[{value:'',label:t('analyticsBuilder.studio.records')},...(quickDataset.value?.fields??[]).map(f=>({value:f.key,label:localized(f)}))])
const quickDimensions=computed(()=>[{value:'',label:t('analyticsBuilder.quick.noGroup')},...(quickDataset.value?.fields??[]).map(f=>({value:f.key,label:localized(f)}))])
const quickOperations=computed(()=>aggregationOptions(quickDataset.value?.fields.find(f=>f.key===quickField.value)).map(value=>({value,label:t('analyticsBuilder.studio.operations.'+value)})))
const quickConditionalFields=computed(()=>[{value:'',label:t('analyticsBuilder.conditional.none')},...(quickDataset.value?.fields??[]).filter(f=>conditionalComparisons(f).length>0).map(f=>({value:f.key,label:localized(f)}))])
const quickConditionType=computed(()=>quickDataset.value?.fields.find(f=>f.key===quickConditionField.value))
const quickConditionChoices=computed(()=>conditionalComparisons(quickConditionType.value).map(value=>({value,label:t('analyticsBuilder.filterOps.'+value)})))
function selectQuickCondition(value:unknown){quickConditionField.value=String(value??'');quickConditionOp.value='eq';quickConditionValue.value=''}
function selectQuickSource(value:unknown){quickSource.value=String(value??'');quickField.value='';quickDimension.value='';quickOperation.value='COUNT';selectQuickCondition('')}
function selectQuickField(value:unknown){quickField.value=String(value??'');quickOperation.value=quickDataset.value?.fields.find(f=>f.key===quickField.value)?.type==='number'?'SUM':quickField.value?'COUNT_DISTINCT':'COUNT'}
const quickQuery=computed(()=>{
  const field=quickDataset.value?.fields.find(f=>f.key===quickField.value)
  const label=field?t('analyticsBuilder.studio.operations.'+quickOperation.value)+' · '+localized(field):t('analyticsBuilder.studio.records')
  const q=guidedQuery(quickDataset.value,quickField.value,quickOperation.value,quickDimension.value,label)
  if(!q||!quickConditionField.value)return q
  if(!has('analytics.formula.create'))return null
  const expression=conditionalExpression(quickDataset.value,quickField.value,quickOperation.value,quickConditionField.value,quickConditionOp.value,quickConditionValue.value)
  if(!expression)return null
  return {...q,measures:[{label:(label+' · '+t('analyticsBuilder.conditional.label')).slice(0,120),expression}]}
})
const quickKind=computed(()=>recommendedVisual(quickDataset.value,quickDimension.value))
function addGuidedWidget(){
  const d=dashboard.value,q=quickQuery.value
  if(!canEdit.value||!editing.value||!d||!q||!has('analytics.datasource.query')||d.widgets.length>=40)return
  const widget:Widget={id:createUuid(),metric:'studio',kind:quickKind.value,group:'none',size:quickKind.value==='kpi'?'small':'medium',title:null,query:JSON.parse(JSON.stringify(q)) as StudioQuery}
  d.widgets.push(widget);inspectorId.value=null;changed();void queryStudio(widget)
}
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
function resetStudio(){closeExplore();selectQuickSource('');++catalogGeneration;++studioRefreshGeneration;catalog.value=[];catalogError.value=false;studioResults.value={};studioErrors.value={};studioLoading.value={};studioGeneration.clear();dashboardFilters.value=[];comparePrevious.value=false;previousResults.value={}}
async function refreshCatalog(){const seq=++catalogGeneration;catalogError.value=false;catalog.value=[];if(!loaded.value||!has('analytics.datasource.query'))return;try{const list=await loadStudioCatalog();if(seq===catalogGeneration)catalog.value=list}catch{if(seq===catalogGeneration)catalogError.value=true}}
function clearTimer(){if(timer!==undefined){clearTimeout(timer);timer=undefined}}
function changed(){dirty.value=true;editGeneration++;clearTimer();if(!conflict.value)timer=setTimeout(()=>{void save()},700)}
async function openWorkspace(){
  const seq=++identity;++dataGeneration;clearTimer();resetStudio();++liveGeneration;liveItem.value=null;liveId.value=null;libraryOpen.value=false;libraryItems.value=[];historyItems.value=[];revisionDashboards.value=[];audience.value='';audienceKind.value='user';audienceOptions.value=[];operationsAudiences.value=[];++libraryGeneration.value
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
  closeLive(false)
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
function setHome(){if(!dashboard.value||!loaded.value||liveId.value)return;workspace.value.document.homeDashboardId=workspace.value.document.homeDashboardId===dashboard.value.id?null:dashboard.value.id;changed()}
async function openLibrary(){libraryOpen.value=true;selectedRevision.value='';revisionDashboards.value=[];await refreshLibrary();if(libraryOpen.value)void loadAudience()}
async function refreshLibrary(){
 const seq=++libraryGeneration.value,owner=identity;libraryBusy.value=true;libraryError.value=''
 try{const [items,history,audiences]=await Promise.all([loadLibrary(),loadHistory(),loadOperationsAudiences().catch(()=>[] as OperationsAudience[])]);if(seq!==libraryGeneration.value||owner!==identity)return;libraryItems.value=items;historyItems.value=history;operationsAudiences.value=audiences;if(!audienceKindChoices.value.some(k=>k.value===audienceKind.value)){audienceKind.value='user';audience.value='';audienceOptions.value=[]}}
 catch{if(seq===libraryGeneration.value&&owner===identity)libraryError.value=t('analyticsBuilder.libraryError')}
 finally{if(seq===libraryGeneration.value&&owner===identity)libraryBusy.value=false}
}
function chooseAudienceKind(value:unknown){const next=audienceKindChoices.value.find(k=>k.value===value);if(!next)return;audienceKind.value=next.value;void loadAudience()}
async function loadAudience(){
 const owner=identity,kind=audienceKind.value;audience.value='';audienceOptions.value=[]
 if(kind==='team'||kind==='department'){audienceOptions.value=operationsAudiences.value.filter(a=>a.kind===kind).map(a=>({value:a.key,label:a.label}));return}
 try{if(kind==='user'&&has('auth.users.view')){
 const users=await UsersService.browse({pageNumber:1,pageSize:100,isActive:true});if(identity===owner&&audienceKind.value===kind)audienceOptions.value=users.map(u=>({value:u.id,label:u.displayName||u.userName}))
 }else if(kind==='role'&&has('auth.roles.view')){
 const roles=await RolesService.select();if(identity===owner&&audienceKind.value===kind)audienceOptions.value=roles.map(r=>({value:r.name,label:r.name}))
 }}catch{/* Authorized directory may be unavailable; explicit identifier fallback. */}
}
async function publish(){
 if(!dashboard.value||liveId.value||dirty.value||saving.value||!has('analytics.dashboard.share')||!audience.value.trim()||libraryBusy.value)return
 if((audienceKind.value==='team'||audienceKind.value==='department')&&!operationsAudiences.value.some(a=>a.kind===audienceKind.value&&a.key===audience.value))return
 const owner=identity;libraryBusy.value=true;libraryError.value=''
 try{await publishTemplate(dashboard.value.id,audienceKind.value,audience.value.trim(),shareMode.value==='live');if(owner===identity){audience.value='';await refreshLibrary()}}
 catch{if(owner===identity)libraryError.value=t('analyticsBuilder.libraryError')}
 finally{if(owner===identity)libraryBusy.value=false}
}
async function revoke(id:string){const owner=identity;libraryBusy.value=true;try{await revokeTemplate(id);if(owner===identity)await refreshLibrary()}catch{if(owner===identity)libraryError.value=t('analyticsBuilder.libraryError')}finally{if(owner===identity)libraryBusy.value=false}}
async function inspectRevision(value:string){
 selectedRevision.value=value;revisionDashboards.value=[];if(!value)return
 const owner=identity;try{const result=await loadRevision(Number(value));if(owner===identity&&selectedRevision.value===value)revisionDashboards.value=result.document.dashboards}catch{if(owner===identity)libraryError.value=t('analyticsBuilder.libraryError')}
}
function closeLive(refresh=true){closeExplore();++liveGeneration;liveId.value=null;liveItem.value=null;editing.value=false;inspectorId.value=null;if(refresh)void refreshData()}
async function openLive(id:string){if(!loaded.value||dirty.value||saving.value)return;liveId.value=id;liveItem.value=null;libraryOpen.value=false;editing.value=false;inspectorId.value=null;dashboardFilters.value=[];comparePrevious.value=false;await refreshLive()}
async function refreshLive(){
 const id=liveId.value;if(!id)return;const owner=identity,seq=++liveGeneration
 try{const item=await loadSharedDashboard(id);if(owner!==identity||seq!==liveGeneration||liveId.value!==id)return;if(!item.live||item.available===false){closeLive();error.value=t('analyticsBuilder.liveUnavailable');return}const changedLayout=!liveItem.value||item.layoutRevision!==liveItem.value.layoutRevision;liveItem.value=item;if(changedLayout){closeExplore();dashboardFilters.value=[];comparePrevious.value=false;void refreshData()}}
 catch{if(owner===identity&&seq===liveGeneration&&liveId.value===id){closeLive();error.value=t('analyticsBuilder.liveUnavailable')}}
}
function importDashboard(source:Dashboard){
 if(!canCreate.value||workspace.value.document.dashboards.length>=30)return
 closeLive(false);const d=JSON.parse(JSON.stringify(source)) as Dashboard;d.id=createUuid();d.name=(source.name+' · '+t('analyticsBuilder.copy')).slice(0,120);d.widgets=d.widgets.map(w=>({...w,id:createUuid()}))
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
  if(w.query&&key==='kind'){
    const next=String(value) as Widget['kind'];if(!studioKindChoices(w).some(k=>k.value===next))return
    if(next==='gauge'&&!has('analytics.goal.manage')&&!(w.goal&&w.goal>0))return
    w.kind=next;w.group='none'
    if(next==='kpi'||next==='gauge')w.query.dimensions=[]
    else if(!w.query.dimensions.length){const field=datasetFor(w)?.fields.find(f=>f.key==='month')??datasetFor(w)?.fields.find(f=>f.type==='text'||f.type==='boolean');if(!field){w.kind='kpi';return}w.query.dimensions=[field.key]}
    if(['pivot','heatmap'].includes(next)&&w.query.dimensions.length<2){const second=datasetFor(w)?.fields.find(f=>f.type==='text'&&!w.query!.dimensions.includes(f.key));if(second)w.query.dimensions.push(second.key);else w.kind='table'}
    if(next==='heatmap')w.query.dimensions=w.query.dimensions.slice(0,2)
    if(next==='gauge'){w.goal=w.goal&&w.goal>0?w.goal:100;w.goalDirection='gte'}else if(next!=='kpi'){w.goal=null;w.goalDirection=null}
    normalizeVisual(w);studioChanged(w);return
  }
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
function updateMeasure(w:Widget,index:number,key:'label'|'expression',value:string){if(!canEdit.value||!w.query)return;const m=w.query.measures[index];if(m){m[key]=value;if(m.window&&!windowChoices(w.query.dimensions,m.expression).includes(m.window)){m.window=null;m.windowSize=null}studioChanged(w,false)}}
function normalizeVisual(w:Widget){if(!w.query)return;if(!visualEligible(w.kind,w.query.dimensions.length,w.query.measures.length)){w.kind=w.query.dimensions.length?'table':'kpi'}if(w.kind!=='kpi'&&w.kind!=='gauge'||w.query.measures.length!==1){w.goal=null;w.goalDirection=null}for(const m of w.query.measures){if(m.window&&!windowChoices(w.query.dimensions,m.expression).includes(m.window)){m.window=null;m.windowSize=null}}}
function addMeasure(w:Widget){if(!canEdit.value||!w.query||w.query.measures.length>=STUDIO_MAX_MEASURES)return;w.query.measures.push({label:t('analyticsBuilder.studio.records'),expression:'COUNT()'});normalizeVisual(w);studioChanged(w)}
function removeMeasure(w:Widget,index:number){if(!canEdit.value||!w.query||w.query.measures.length<2)return;w.query.measures.splice(index,1);normalizeVisual(w);for(const key of Object.keys(measureDraft.value))if(key.startsWith(w.id+':'))delete measureDraft.value[key];studioChanged(w)}
function setRelations(w:Widget,values:string[]){if(!canEdit.value||!w.query)return;const base=baseDatasetFor(w),before=datasetFor(w),after=effectiveDataset(base,{...w.query,relations:values});if(!after||!before)return;if(!canRemoveRelation(before,after,w.query)){error.value=t('analyticsBuilder.studio.relationInUse');return}w.query=queryWithRelations(w.query,values);error.value='';studioChanged(w)}
function setJoinMode(w:Widget,value:unknown){if(!canEdit.value||!w.query||!(w.query.relations?.length)||!['inner','left'].includes(String(value)))return;w.query.joinMode=value==='left'?'left':'inner';studioChanged(w)}
function setDimensions(w:Widget,values:string[]){if(!canEdit.value||!w.query||values.length>STUDIO_MAX_DIMENSIONS)return;w.query.dimensions=values;normalizeVisual(w);studioChanged(w)}
function addStudioFilter(w:Widget){if(!canEdit.value||!w.query||(w.query.filters??[]).length>=10)return;const field=datasetFor(w)?.fields[0];if(!field)return;w.query.filters=[...(w.query.filters??[]),{field:field.key,value:''}];studioChanged(w,false)}
function editStudioFilter(w:Widget,index:number,key:'field'|'value',value:string){const f=w.query?.filters?.[index];if(!canEdit.value||!f)return;f[key]=value;if(key==='field'){f.op='eq';f.value=''}studioChanged(w,false)}
const studioFilterOptions=(w:Widget,field:string)=>filterOperators(datasetFor(w)?.fields.find(f=>f.key===field)).map(value=>({value,label:t('analyticsBuilder.filterOps.'+value)}))
function setStudioFilterOperator(w:Widget,index:number,value:unknown){const f=w.query?.filters?.[index];const op=String(value) as StudioFilterOperator;if(!canEdit.value||!f||!filterOperators(datasetFor(w)?.fields.find(x=>x.key===f.field)).includes(op))return;f.op=op;f.value='';studioChanged(w,false)}
function removeStudioFilter(w:Widget,index:number){if(!canEdit.value||!w.query?.filters)return;w.query.filters.splice(index,1);studioChanged(w)}
function studioChanged(w:Widget,run=true){if(exploreId.value===w.id)closeExplore();changed();delete studioResults.value[w.id];delete studioErrors.value[w.id];studioGeneration.set(w.id,(studioGeneration.get(w.id)??0)+1);studioLoading.value[w.id]=false;if(run)void queryStudio(w)}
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
  const seq=++studioRefreshGeneration;const exploreActive=!!exploreId.value;if(exploreActive){++exploreGeneration;exploreResult.value=null;exploreBusy.value=true}studioResults.value={};studioErrors.value={};studioLoading.value={};previousResults.value={}
  const widgets=visibleWidgets.value.filter(w=>w.query&&studioAllowed(w))
  for(let i=0;i<widgets.length;i+=3){if(seq!==studioRefreshGeneration)return;await Promise.all(widgets.slice(i,i+3).map(queryStudio))}
  if(seq===studioRefreshGeneration&&exploreId.value)void runExplore()
}
const dimensionLabels=(w:Widget)=>w.query?.dimensions.map(key=>{const f=datasetFor(w)?.fields.find(x=>x.key===key);return f?localized(f):key})??[]
function studioTable(w:Widget){const r=studioResults.value[w.id];if(!r)return {columns:[],rows:[]};const labels=dimensionLabels(w);return w.kind==='pivot'||w.kind==='heatmap'?pivotResult(r,labels):tabularResult(r,labels)}
const studioRows=(w:Widget)=>{const r=studioResults.value[w.id];if(!r)return [];const table=studioTable(w);return table.rows.map(raw=>{const row:Record<string,unknown>=raw;const result:Record<string,unknown>={...row};for(const column of table.columns){if(column.key.startsWith('m')||column.key.startsWith('p')){const unit='unit' in column?column.unit:r.units[Number(column.key.slice(1))];result[column.key]=formatStudioValue(row[column.key],typeof unit==='string'?unit:null,locale.value)}}return result})}
const studioColumns=(w:Widget):DhTableColumn<Record<string,unknown>>[]=>studioTable(w).columns.map(c=>({key:c.key,label:c.label,align:c.key.startsWith('d')?'left':'right'}))
const studioKindChoices=(w:Widget)=>[...kinds.value,...['horizontal','area','stacked','pivot','combo','scatter','funnel','heatmap','gauge','waterfall','treemap','radar','polarArea'].map(value=>({value,label:t('analyticsBuilder.kinds.'+value)}))].filter(k=>!w.query||(['combo','scatter'].includes(k.value)?w.query.measures.length===2:['doughnut','polarArea','funnel','treemap','waterfall','heatmap','gauge'].includes(k.value)?w.query.measures.length===1:true)).filter(k=>k.value!=='gauge'||has('analytics.goal.manage')||Boolean(w.goal))
function fieldPicker(w:Widget):DhBlockPickerItem[]{return (datasetFor(w)?.fields??[]).map(f=>({id:f.key,title:localized(f),description:f.key,category:'fields',icon:Database,keywords:[f.type,f.key]}))}
function dragField(event:DragEvent,w:Widget,item:DhBlockPickerItem){if(event.dataTransfer&&w.query){event.dataTransfer.setData('application/dhole-analytics-field',JSON.stringify({dataset:w.query.dataset,field:item.id}));event.dataTransfer.effectAllowed='copy'}}
function receiveField(event:DragEvent,w:Widget,role:'dimension'|'measure'){
  if(!canEdit.value||!w.query)return
  try{const payload=JSON.parse(event.dataTransfer?.getData('application/dhole-analytics-field')||'null') as {dataset:string;field:string}|null
    if(!payload||payload.dataset!==w.query.dataset)return
    const field=datasetFor(w)?.fields.find(f=>f.key===payload.field);if(!field)return
    if(role==='dimension'){if(!w.query.dimensions.includes(field.key))setDimensions(w,[...w.query.dimensions,field.key]);return}
    if(w.query.measures.length>=STUDIO_MAX_MEASURES)return
    const op=field.type==='number'?'SUM':'COUNT_DISTINCT';const expression=expressionFor(field,op);if(!expression)return
    w.query.measures.push({label:t('analyticsBuilder.studio.operations.'+op)+' · '+localized(field),expression});normalizeVisual(w);studioChanged(w)
  }catch{/* Ignore untrusted drag payload. */}
}
function setGoal(w:Widget,value:string){if(!canEdit.value||!has('analytics.goal.manage'))return;const goal=value.trim()?Number(value):null;if(goal!==null&&!Number.isFinite(goal))return;if(w.kind==='gauge'&&(goal===null||goal<=0))return;w.goal=goal;w.goalDirection=goal===null?null:(w.goalDirection??'gte');changed()}
function goalMet(w:Widget){const value=studioResults.value[w.id]?.rows[0]?.values[0];return typeof value==='number'&&typeof w.goal==='number'?(w.goalDirection==='lte'?value<=w.goal:value>=w.goal):null}
function goalProgress(w:Widget){const value=studioResults.value[w.id]?.rows[0]?.values[0];return typeof value==='number'&&typeof w.goal==='number'&&w.goal>0?Math.max(0,Math.min(100,value/w.goal*100)):0}
function windowOptions(w:Widget,index:number){
 const m=w.query?.measures[index];const keys=['none',...(m&&w.query?windowChoices(w.query.dimensions,m.expression):[])]
 return keys.map(value=>({value,label:t('analyticsBuilder.studio.windows.'+value)}))
}
function setWindow(w:Widget,index:number,value:string){const m=w.query?.measures[index];if(!canEdit.value||!m||!w.query?.dimensions.length||value!=='none'&&!windowChoices(w.query.dimensions,m.expression).includes(value as StudioWindow))return;m.window=value==='none'?null:value as StudioWindow;m.windowSize=m.window==='movingAverage'?3:null;studioChanged(w)}
function setWindowSize(w:Widget,index:number,value:string){const m=w.query?.measures[index],n=Number(value);if(!canEdit.value||!m||m.window!=='movingAverage'||!Number.isInteger(n)||n<2||n>365)return;m.windowSize=n;studioChanged(w)}
function heatColor(w:Widget,key:string,raw:unknown){const result=studioResults.value[w.id];if(!result||!key.startsWith('p'))return 'transparent';const value=typeof raw==='number'?raw:null;const nums=result.rows.flatMap(r=>r.values).filter((v):v is number=>v!==null);const max=Math.max(0,...nums.map(Math.abs));return value!==null&&max>0?'color-mix(in srgb, var(--dh-primary) '+Math.round(8+72*Math.abs(value)/max)+'%, transparent)':'transparent'}
function heatValue(w:Widget,row:Record<string,unknown>,key:string){const found:Record<string,unknown>|undefined=studioTable(w).rows.find(r=>r.id===row.id);return found?.[key]}
function treeCells(w:Widget){const result=studioResults.value[w.id];return result?treemapCells(result.rows):[]}
function printDashboard(){
 if(!has('analytics.export')||!dashboard.value)return
 const widgets=visibleWidgets.value.filter(w=>w.query&&studioAllowed(w)&&studioResults.value[w.id]&&!studioErrors.value[w.id]&&!studioLoading.value[w.id])
 if(!widgets.length)return
 const popup=window.open('','_blank','width=980,height=740');if(!popup)return;popup.opener=null
 const doc=popup.document;doc.title=dashboard.value.name
 const style=doc.createElement('style');style.textContent='body{font:12px Arial,sans-serif;margin:24px;color:#111}h1{font-size:22px}h2{font-size:16px}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #bbb;padding:5px;text-align:left;overflow-wrap:anywhere}th{background:#eee}img{max-width:100%;max-height:360px}section{break-inside:avoid-page;margin:18px 0}@page{size:A4 landscape;margin:12mm}';doc.head.appendChild(style)
 const add=(parent:HTMLElement,tag:string,text:string)=>{const el=doc.createElement(tag);el.textContent=text;parent.appendChild(el);return el}
 add(doc.body,'h1',dashboard.value.name);add(doc.body,'p',[dashboard.value.from,dashboard.value.to].filter(Boolean).join(' – '))
 for(const w of widgets){const section=doc.createElement('section');doc.body.appendChild(section);add(section,'h2',widgetName(w));const canvas=chartNodes.get(w.id);if(canvas){try{const image=doc.createElement('img');image.src=canvas.toDataURL('image/png');section.appendChild(image)}catch{/* Table remains available. */}}const report=studioTable(w),table=doc.createElement('table');section.appendChild(table);const head=doc.createElement('tr');table.appendChild(head);for(const col of report.columns)add(head,'th',col.label);for(const row of report.rows){const tr=doc.createElement('tr');table.appendChild(tr);const record:Record<string,unknown>=row;for(const col of report.columns)add(tr,'td',record[col.key]==null?'':String(record[col.key]))}if(studioResults.value[w.id]?.groupsLimited)add(section,'p',t('analyticsBuilder.studio.limited'))}
 popup.focus();window.setTimeout(()=>{if(!popup.closed)popup.print()},300)
}
function exportDashboardWorkbook(){
 const d=dashboard.value;if(!d||!has('analytics.export'))return
 const sheets:Parameters<typeof downloadExcelWorkbook>[0]['sheets']=[]
 const coverage:Record<string,unknown>[]=[]
 for(const w of visibleWidgets.value){
   if(w.query){
     if(!studioAllowed(w))continue
     const r=studioResults.value[w.id]
     const status=studioLoading.value[w.id]?'loading':studioErrors.value[w.id]?'error':!r?'notReady':r.groupsLimited?'limited':'ready'
     coverage.push({widget:widgetName(w),source:w.query.dataset,status:t('analyticsBuilder.exportStates.'+status),sourceRows:r?.sourceRows??null,matchedRows:r?.matchedRows??null,groups:r?.rows.length??null,from:d.from,to:d.to})
     if(!r||studioLoading.value[w.id]||studioErrors.value[w.id])continue
     const table=studioTable(w)
     if(table.columns.length)sheets.push({name:widgetName(w),columns:table.columns,rows:table.rows})
   }else{
     if(!allowed.value.some(metric=>metric.id===w.metric))continue
     const status=widgetError(w)?'error':dataBusy.value?'loading':'legacy'
     coverage.push({widget:widgetName(w),source:w.metric,status:t('analyticsBuilder.exportStates.'+status),from:d.from,to:d.to})
     if(status==='legacy')sheets.push({name:widgetName(w),columns:[{key:'label',label:t('analyticsBuilder.group')},{key:'value',label:t('analyticsBuilder.value')}],rows:resultFor(w)})
   }
 }
 if(!coverage.length)return
 const keys=['widget','source','status','sourceRows','matchedRows','groups','from','to']
 downloadExcelWorkbook({fileName:d.name.replace(/[<>:"/\\|?*]/g,'-'),sheets:[{name:t('analyticsBuilder.layoutTools.coverageSheet'),columns:keys.map(key=>({key,label:t('analyticsBuilder.exportColumns.'+key)})),rows:coverage},...sheets]})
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
const exploreWidget=computed(()=>dashboard.value?.widgets.find(w=>w.id===exploreId.value))
const exploreFields=computed(()=>{const w=exploreWidget.value;return w?(datasetFor(w)?.fields??[]).map(f=>({value:f.key,label:localized(f)})):[]})
function canExplore(w:Widget){return studioAllowed(w)&&!!w.query&&!w.query.measures.some(m=>m.window)&&!!datasetFor(w)?.fields.length}
function closeExplore(){++exploreGeneration;exploreId.value=null;exploreDimension.value='';exploreScope.value='';exploreGroups.value=[];exploreResult.value=null;exploreBusy.value=false;exploreError.value=''}
function openExplore(w:Widget){
 if(!canExplore(w)||!w.query)return
 closeExplore();exploreId.value=w.id
 exploreGroups.value=[{value:'',label:t('analyticsBuilder.explore.all')},...(studioResults.value[w.id]?.rows??[]).filter(r=>r.dimensions?.length===w.query!.dimensions.length&&w.query!.dimensions.length>0).map(r=>({value:JSON.stringify(r.dimensions),label:r.label}))]
 const fields=datasetFor(w)?.fields??[]
 exploreDimension.value=fields.find(f=>!w.query!.dimensions.includes(f.key)&&f.type==='text'&&!f.key.toLowerCase().endsWith('id'))?.key??fields[0]?.key??''
 void runExplore()
}
function changeExplore(dimension:string,scope:string){exploreDimension.value=dimension;exploreScope.value=scope;void runExplore()}
async function runExplore(){
 const w=exploreWidget.value
 const seq=++exploreGeneration,owner=identity
 exploreResult.value=null;exploreError.value='';exploreBusy.value=false
 if(!w?.query||!canExplore(w)){closeExplore();return}
 const group=exploreScope.value?exploreGroups.value.find(g=>g.value===exploreScope.value):undefined
 if(exploreScope.value&&!group){exploreError.value=t('analyticsBuilder.explore.invalid');return}
 const query=drillQuery(datasetFor(w),w.query,exploreDimension.value,group?JSON.parse(group.value) as string[]:null,dashboardFilters.value)
 if(!query){exploreError.value=t('analyticsBuilder.explore.invalid');return}
 query.from=dashboard.value?.from??null;query.to=dashboard.value?.to??null
 exploreBusy.value=true
 const current=()=>seq===exploreGeneration&&owner===identity&&exploreId.value===w.id&&canExplore(w)
 try{const result=await runStudioQuery(query);if(current())exploreResult.value=result}
 catch(e){if(current())exploreError.value=studioError(e)}
 finally{if(current())exploreBusy.value=false}
}
const exploreTable=computed(()=>exploreResult.value?tabularResult(exploreResult.value,[exploreFields.value.find(f=>f.value===exploreDimension.value)?.label??exploreDimension.value]):{columns:[],rows:[]})
const exploreColumns=computed<DhTableColumn<Record<string,unknown>>[]>(()=>exploreTable.value.columns.map(c=>({key:c.key,label:c.label,align:c.key.startsWith('d')?'left':'right'})))
const exploreRows=computed(()=>exploreTable.value.rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key,key.startsWith('m')?formatStudioValue(value,exploreResult.value?.units[Number(key.slice(1))],locale.value):value]))))
function previousValue(w:Widget,index:number){return previousResults.value[w.id]?.rows[0]?.values[index]}
function setStudioLimit(w:Widget,value:string|number){if(canEdit.value&&w.query){w.query.limit=Number(value);studioChanged(w)}}
function setStudioSort(w:Widget,value:string|number){if(canEdit.value&&w.query){w.query.sort=String(value) as StudioQuery['sort'];studioChanged(w)}}

function resizeWidget(id:string,size:string){const w=dashboard.value?.widgets.find(item=>item.id===id);if(w&&editing.value)widgetChange(w,'size',size)}
function duplicateWidget(id:string){const d=dashboard.value;if(!canEdit.value||!editing.value||!d||d.widgets.length>=40)return;const index=d.widgets.findIndex(w=>w.id===id);const source=d.widgets[index];if(!source)return;const copy=JSON.parse(JSON.stringify(source)) as Widget;copy.id=createUuid();d.widgets.splice(index+1,0,copy);inspectorId.value=copy.id;changed();if(copy.query)void queryStudio(copy);else void refreshData()}
function removeWidget(id:string){if(!canEdit.value||!dashboard.value)return;if(exploreId.value===id)closeExplore();dashboard.value.widgets=dashboard.value.widgets.filter(w=>w.id!==id);studioGeneration.set(id,(studioGeneration.get(id)??0)+1);delete studioResults.value[id];delete studioErrors.value[id];delete studioLoading.value[id];changed()}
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
    if(!canvas||(!w.query&&w.kind!=='line'&&w.kind!=='doughnut')||(w.query&&!['line','bar','doughnut','horizontal','area','stacked','combo','scatter','funnel','waterfall','radar','polarArea'].includes(w.kind)))continue
    const rows=resultFor(w),palette=['--dh-primary','--dh-success','--dh-warning','--dh-danger','--dh-text-muted'].map(key=>getComputedStyle(canvas).getPropertyValue(key).trim()).filter(Boolean)
    const primary=palette[0]||getComputedStyle(canvas).color
    if(w.query){
      const r=studioResults.value[w.id];if(!r||!r.rows.length)continue
      const color=(i:number)=>palette[i%Math.max(palette.length,1)]||primary
      const options={responsive:true,maintainAspectRatio:false,animation:false as const,onClick:(_event:unknown,items:{index:number}[])=>{const item=items[0];if(item)crossFilter(w,item.index)},plugins:{legend:{display:true,labels:{color:getComputedStyle(canvas).color}}}}
      if(w.kind==='scatter'){
        const points=r.rows.map(row=>({x:row.values[0],y:row.values[1]}))
        charts.set(w.id,new Chart(canvas,{type:'scatter',data:{datasets:[{label:r.labels.join(' / '),data:points as {x:number;y:number}[],backgroundColor:primary}]},options:{...options,scales:{x:{title:{display:true,text:r.labels[0]}},y:{title:{display:true,text:r.labels[1]}}}}} as ChartConfiguration));continue
      }
      if(w.kind==='waterfall'||w.kind==='funnel'){
        const values=r.rows.map(row=>row.values[0]??null),data=w.kind==='waterfall'?waterfallValues(values):values.map(v=>v===null||v<0?null:[-v/2,v/2] as [number,number])
        charts.set(w.id,new Chart(canvas,{type:'bar',data:{labels:r.rows.map(row=>row.label),datasets:[{label:r.labels[0],data,backgroundColor:values.map((v,i)=>w.kind==='waterfall'&&v!==null&&v<0?(palette[3]||primary):color(i))}]},options:{...options,indexAxis:w.kind==='funnel'?'y':'x'}} as ChartConfiguration));continue
      }
      if(w.kind==='combo'){
        charts.set(w.id,new Chart(canvas,{type:'bar',data:{labels:r.rows.map(row=>row.label),datasets:[{type:'bar',label:r.labels[0],data:r.rows.map(row=>row.values[0]),backgroundColor:color(0),yAxisID:'y'},{type:'line',label:r.labels[1],data:r.rows.map(row=>row.values[1]),borderColor:color(1),backgroundColor:color(1),yAxisID:'y1'}]},options:{...options,scales:{y:{position:'left',title:{display:true,text:r.units[0]??r.labels[0]}},y1:{position:'right',grid:{drawOnChartArea:false},title:{display:true,text:r.units[1]??r.labels[1]}}}}} as ChartConfiguration));continue
      }
      if(!visualResultEligible(w.kind,r))continue
      const type=w.kind==='line'||w.kind==='area'?'line':w.kind==='doughnut'?'doughnut':w.kind==='radar'?'radar':w.kind==='polarArea'?'polarArea':'bar'
      charts.set(w.id,new Chart(canvas,{type,data:{labels:r.rows.map(row=>row.label),datasets:r.labels.map((label,i)=>({label:label+(r.units[i]?' · '+r.units[i]:''),data:r.rows.map(row=>row.values[i]??null),fill:w.kind==='area',borderColor:color(i),backgroundColor:type==='doughnut'||type==='polarArea'?r.rows.map((_,j)=>color(j)):color(i)}))},options:{...options,indexAxis:w.kind==='horizontal'?'y':'x',...(w.kind==='stacked'?{scales:{x:{stacked:true},y:{stacked:true}}}:{})}} as ChartConfiguration));continue
    }
    const values=rows.map(row=>row.value)
    if(!rows.length||w.kind==='doughnut'&&values.some(v=>v!==null&&v<0))continue
    charts.set(w.id,new Chart(canvas,{type:w.kind==='line'?'line':'doughnut',data:{labels:rows.map(r=>r.label),datasets:[{label:w.title||nameOf(w.metric),data:values,borderColor:primary,backgroundColor:w.kind==='doughnut'?rows.map((_,i)=>palette[i%Math.max(palette.length,1)]||primary):primary}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:w.kind==='doughnut',labels:{color:getComputedStyle(canvas).color}}},...(w.kind==='line'?{scales:{x:{ticks:{color:getComputedStyle(canvas).color}},y:{ticks:{color:getComputedStyle(canvas).color}}}}:{})}}))
  }
}
watch([visibleWidgets,price,report,counts,studioResults,activeId,()=>dashboard.value?.from,()=>dashboard.value?.to,editing,locale],()=>{void nextTick().then(renderCharts)},{deep:true,flush:'post'})
watch(()=>auth.userId,()=>{void openWorkspace()})
watch(()=>props.homeMode,()=>{if(props.homeMode&&workspace.value.document.homeDashboardId)activeId.value=workspace.value.document.homeDashboardId})
watch(permissionKey,async()=>{resetStudio();await refreshCatalog();if(liveId.value)await refreshLive();void refreshData()})
watch(activeId,()=>{closeExplore();selectedId.value=null;inspectorId.value=null;filterDraft.value={};measureDraft.value={};pendingDeleteId.value=null;dashboardFilters.value=[];globalField.value='';globalValue.value='';comparePrevious.value=false;void refreshData()})
useRealtimeListRefresh({prefixes:['/api/pricing','/api/operations','/api/crm','/api/config','/api/auth','/api/auditlogs','/api/storage','/api/notifications','/api/data-extraction','/api/ai'],refresh:refreshData})
useOperationsDashboardRealtime(()=>{void refreshData()})
useRealtimeListRefresh({prefixes:['/api/analytics'],refresh:async()=>{if(libraryOpen.value)await refreshLibrary();if(liveId.value)await refreshLive()}})
function onFocus(){if(liveId.value){void refreshLive();void refreshData();return}void refreshData();if(!dirty.value&&!saving.value&&loaded.value){const seq=identity;void loadWorkspace().then(r=>{if(seq===identity&&!dirty.value&&!saving.value&&r.revision!==workspace.value.revision){workspace.value=r;if(!r.document.dashboards.some(d=>d.id===activeId.value))activeId.value=r.document.dashboards[0]?.id??'';void refreshData()}}).catch(()=>{})}}
onMounted(()=>{void openWorkspace();window.addEventListener('focus',onFocus);liveTimer=window.setInterval(()=>{if(liveId.value&&document.visibilityState==='visible')void refreshLive()},15000)})
onBeforeUnmount(()=>{++identity;++dataGeneration;++liveGeneration;if(liveTimer!==undefined)window.clearInterval(liveTimer);clearTimer();resetStudio();window.removeEventListener('focus',onFocus);for(const chart of charts.values())chart.destroy();charts.clear();chartNodes.clear()})
</script>
<template>
  <section class="flex min-w-0 flex-col gap-4">
    <DhPageHeader :title="t('analyticsBuilder.title')" :subtitle="t('analyticsBuilder.subtitle')" :icon="LayoutDashboard" hide-excel-export>
      <template #actions>
        <DhButton v-if="dashboard&&has('analytics.export')" :label="t('analyticsBuilder.layoutTools.exportDashboard')" variant="secondary" @click="exportDashboardWorkbook"/>
        <DhButton v-if="dashboard&&has('analytics.export')" :label="t('analyticsBuilder.studio.exportPdf')" variant="secondary" @click="printDashboard"/>
        <DhButton :label="t('analyticsBuilder.sharedLibrary')" variant="secondary" :disabled="!loaded" @click="openLibrary"/>
        <DhButton :label="t('analyticsBuilder.newDashboard')" :icon="Plus" :disabled="!canCreate" @click="createDashboard"/>
        <DhButton v-if="dashboard&&canEdit" :label="t(editing?'analyticsBuilder.viewMode':'analyticsBuilder.editMode')" variant="secondary" @click="editing=!editing;inspectorId=null"/>
        <DhButton v-if="!liveId" :label="t('analyticsBuilder.save')" :icon="Save" variant="secondary" :disabled="!dirty||conflict||invalid" :loading="saving" @click="save"/>
        <DhButton :label="t('common.refresh')" :icon="RefreshCw" variant="secondary" :loading="dataBusy" @click="refreshData"/>
      </template>
    </DhPageHeader>
    <p v-if="loading" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ t('analyticsBuilder.loading') }}</p>
    <DhCard v-if="error" padding="sm"><p role="alert" class="text-sm text-[var(--dh-text)]">{{error}}</p><DhButton v-if="conflict||!loaded" class="mt-2" :label="t('analyticsBuilder.reload')" variant="secondary" @click="openWorkspace"/></DhCard>
    <template v-if="loaded">
      <DhCard v-if="liveId&&!dashboard" padding="sm"><p>{{t('analyticsBuilder.loading')}}</p><DhButton :label="t('analyticsBuilder.closeLive')" @click="closeLive()"/></DhCard>
      <DhEmptyState v-else-if="!dashboard" :icon="LayoutDashboard" :title="t('analyticsBuilder.empty')" :description="t('analyticsBuilder.emptyHint')" :action-label="canCreate?t('analyticsBuilder.newDashboard'):undefined" @action="createDashboard"/>
      <template v-else>
        <DhCard padding="sm">
          <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <DhButton v-if="liveId" variant="secondary" :label="t('analyticsBuilder.closeLive')" @click="closeLive()"/>
            <DhSelect v-else :model-value="activeId" :label="t('analyticsBuilder.myDashboards')" :options="choices" @update:model-value="activeId=String($event)"/>
            <DhInput :model-value="dashboard.name" :label="t('analyticsBuilder.name')" :disabled="!canEdit||!editing" @update:model-value="setName"/>
            <DhInput :model-value="dashboard.from" type="date" :label="t('analyticsBuilder.from')" :disabled="!canEdit" @update:model-value="setDate('from',$event)"/>
            <DhInput :model-value="dashboard.to" type="date" :label="t('analyticsBuilder.to')" :disabled="!canEdit" @update:model-value="setDate('to',$event)"/>
          </div>
          <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs text-[var(--dh-text-muted)]">{{ liveId?t('analyticsBuilder.liveReadOnly'):invalid?t('analyticsBuilder.invalid'):t('analyticsBuilder.dateHint') }} · {{ liveId?t('analyticsBuilder.live'):dirty?t('analyticsBuilder.unsaved'):t('analyticsBuilder.saved') }}</p>
            <DhButton v-if="!liveId" :label="t(workspace.document.homeDashboardId===dashboard.id?'analyticsBuilder.unsetHome':'analyticsBuilder.setHome')" variant="secondary" size="sm" @click="setHome"/>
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
            <DhCard v-if="catalog.length" :title="t('analyticsBuilder.quick.title')" padding="sm">
              <div class="grid gap-2">
                <p class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.quick.hint')}}</p>
                <DhSelect searchable :model-value="quickSource" :options="quickSources" :label="t('analyticsBuilder.quick.source')" @update:model-value="selectQuickSource"/>
                <template v-if="quickDataset">
                  <DhSelect searchable :model-value="quickField" :options="quickFields" :label="t('analyticsBuilder.quick.measure')" @update:model-value="selectQuickField"/>
                  <DhSelect :model-value="quickOperation" :options="quickOperations" :label="t('analyticsBuilder.studio.aggregation')" @update:model-value="quickOperation=$event as Aggregation"/>
                  <DhSelect searchable :model-value="quickDimension" :options="quickDimensions" :label="t('analyticsBuilder.quick.group')" @update:model-value="quickDimension=String($event??'')"/>
                  <template v-if="has('analytics.formula.create')">
                    <DhSelect searchable :model-value="quickConditionField" :options="quickConditionalFields" :label="t('analyticsBuilder.conditional.field')" @update:model-value="selectQuickCondition"/>
                    <template v-if="quickConditionField">
                      <DhSelect :model-value="quickConditionOp" :options="quickConditionChoices" :label="t('analyticsBuilder.filterOps.operator')" @update:model-value="quickConditionOp=$event as ConditionalComparison"/>
                      <DhSelect v-if="quickConditionType?.type==='boolean'" :model-value="quickConditionValue" :options="[{value:'true',label:t('analyticsBuilder.conditional.yes')},{value:'false',label:t('analyticsBuilder.conditional.no')}]" :label="t('analyticsBuilder.filterValue')" @update:model-value="quickConditionValue=String($event??'')"/>
                      <DhInput v-else :model-value="quickConditionValue" :type="quickConditionType?.type==='date'?'date':'text'" :label="t('analyticsBuilder.filterValue')+(quickConditionType?.unit?' ('+quickConditionType.unit+')':'')" @update:model-value="quickConditionValue=$event"/>
                      <p class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.conditional.hint')}}</p>
                      <p v-if="!quickQuery" role="status" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.conditional.invalid')}}</p>
                      <p v-else class="break-all text-xs text-[var(--dh-text-muted)]">{{quickQuery.measures[0]?.expression}}</p>
                    </template>
                  </template>
                  <p class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.visual')}}: {{t('analyticsBuilder.kinds.'+quickKind)}}</p>
                  <DhButton :label="t('analyticsBuilder.quick.add')" :icon="Plus" :disabled="!quickQuery||dashboard.widgets.length>=40" @click="addGuidedWidget"/>
                </template>
              </div>
            </DhCard>
            <DhBlockPicker :model-value="selectedId" :categories="categories" :items="pickerItems" :search-placeholder="t('analyticsBuilder.search')" :empty-title="t('analyticsBuilder.noSources')" @update:model-value="selectedId=$event" @select="addMetric($event.id)" @dragstart="startDrag"/>
          </DhCard>
          <DhCard :title="dashboard.name" :subtitle="editing?t('analyticsBuilder.canvasHint'):undefined" padding="sm" @dragover.prevent @drop.prevent="dropMetric">
            <DhEmptyState v-if="!visibleWidgets.length" :icon="BarChart3" :title="t('analyticsBuilder.dropHere')" :description="t('analyticsBuilder.libraryHint')"/>
            <DhSortable v-else :model-value="sortableItems" layout="grid" :grid-columns="4" :hide-handles="!editing" :resizable="editing&&canEdit" :resize-label="t('analyticsBuilder.layoutTools.resize')" @resize="resizeWidget" :item-label="item=>nameOf(String(item.metric))" @update:model-value="reorder">
              <template #item="{item,index}">
                <DhCard :title="visibleWidgets.find(w=>w.id===item.id)?widgetName(visibleWidgets.find(w=>w.id===item.id)!):nameOf(String(item.metric))" padding="sm">
                  <template #actions>
                    <div v-if="canEdit&&editing" class="flex flex-wrap gap-1">
                      <DhButton :label="t('analyticsBuilder.configure')" size="sm" variant="ghost" @click="inspectorId=inspectorId===item.id?null:String(item.id)"/>
                      <DhButton :icon="ArrowUp" size="sm" variant="ghost" :disabled="index===0" :aria-label="t('analyticsBuilder.up')" @click="move(index,-1)"/>
                      <DhButton :icon="ArrowDown" size="sm" variant="ghost" :disabled="index===visibleWidgets.length-1" :aria-label="t('analyticsBuilder.down')" @click="move(index,1)"/>
                      <DhButton :label="t('analyticsBuilder.layoutTools.duplicate')" size="sm" variant="ghost" :disabled="dashboard.widgets.length>=40" @click="duplicateWidget(String(item.id))"/>
                      <DhButton :icon="Trash2" size="sm" variant="ghost" :aria-label="t('analyticsBuilder.remove')" @click="removeWidget(String(item.id))"/>
                    </div>
                  </template>
                  <template v-for="w in visibleWidgets.filter(w=>w.id===item.id)" :key="w.id">
                    <template v-if="w.query">
                      <p v-if="!studioAllowed(w)" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.denied')}}</p>
                      <p v-else-if="studioErrors[w.id]" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.queryError')}} · {{studioErrors[w.id]}}</p>
                      <p v-else-if="studioLoading[w.id]" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.loading')}}</p>
                      <template v-else-if="studioResults[w.id]">
                        <div v-if="w.kind==='kpi'||w.kind==='gauge'" class="grid gap-3 sm:grid-cols-2">
                          <div v-for="(label,i) in studioResults[w.id]?.labels" :key="i" class="min-w-0"><p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{label}}</p><p class="break-words text-2xl font-black text-[var(--dh-text)]">{{formatStudioValue(studioResults[w.id]?.rows[0]?.values[i],studioResults[w.id]?.units[i],locale)}}</p><p v-if="previousResults[w.id]" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.previous')}}: {{formatStudioValue(previousValue(w,i),studioResults[w.id]?.units[i],locale)}}</p></div>
                          <div v-if="w.goal!=null" class="col-span-full"><p class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.goal')}}: {{formatStudioValue(w.goal,studioResults[w.id]?.units[0],locale)}} · <span :class="goalMet(w)===true?'text-[var(--dh-success)]':goalMet(w)===false?'text-[var(--dh-danger)]':'text-[var(--dh-text-muted)]'">{{goalMet(w)===null?'—':t(goalMet(w)?'analyticsBuilder.studio.goalMet':'analyticsBuilder.studio.goalNotMet')}}</span></p><div v-if="w.kind==='gauge'" class="mt-2 h-3 overflow-hidden rounded-full bg-[var(--dh-border)]"><div class="h-full bg-[var(--dh-primary)]" :style="{width:goalProgress(w)+'%'}"/></div></div>
                        </div>
                        <div v-else-if="w.kind==='treemap'&&treeCells(w).length" class="flex min-h-40 overflow-hidden rounded-xl"><button v-for="cell in treeCells(w)" :key="cell.index" class="min-w-0 overflow-hidden border border-[var(--dh-border)] bg-[var(--dh-primary)] p-2 text-xs font-semibold text-white" :style="{width:cell.width+'%',opacity:0.6+0.4*cell.width/100}" :title="cell.label+' · '+cell.value" @click="crossFilter(w,cell.index)">{{cell.label}}</button></div>
                        <div v-else-if="w.kind!=='table'&&w.kind!=='pivot'&&w.kind!=='heatmap'&&w.kind!=='treemap'&&studioResults[w.id]?.rows.length&&visualResultEligible(w.kind,studioResults[w.id]!)" class="relative h-64 min-w-0"><canvas :ref="el=>chartRef(w.id,el)" role="img" :aria-label="widgetName(w)"/></div>
                        <DhDataTable v-else :columns="studioColumns(w)" :rows="studioRows(w)" :empty-text="t('analyticsBuilder.noRows')" @row-click="row=>{if(w.kind!=='pivot'&&w.kind!=='heatmap')crossFilter(w,Number(row.id))}"><template v-for="col in w.kind==='heatmap'?studioColumns(w).filter(c=>String(c.key).startsWith('p')):[]" :key="String(col.key)" #[`cell-${String(col.key)}`]="{row,value}"><span class="block rounded-lg p-2" :style="{background:heatColor(w,String(col.key),heatValue(w,row,String(col.key)))}">{{value}}</span></template></DhDataTable>
                        <p v-if="!visualResultEligible(w.kind,studioResults[w.id]!)" class="mt-2 text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.layoutTools.incompatibleVisual')}}</p>
                        <div v-if="has('analytics.export')" class="mt-2 flex flex-wrap gap-2"><DhButton variant="ghost" size="sm" :label="t('analyticsBuilder.studio.exportExcel')" @click="exportStudio(w,'xlsx')"/><DhButton variant="ghost" size="sm" :label="t('analyticsBuilder.studio.exportCsv')" @click="exportStudio(w,'csv')"/></div>
                        <DhButton v-if="canExplore(w)" class="mt-2" variant="secondary" size="sm" :label="t('analyticsBuilder.explore.open')" @click="openExplore(w)"/>
                        <p v-if="!datasetFor(w)?.dateField" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.snapshot')}}</p>
                        <p class="mt-2 text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.coverage',{matched:studioResults[w.id]?.matchedRows,total:studioResults[w.id]?.sourceRows})}} · {{studioResults[w.id]?.groupsLimited?t('analyticsBuilder.studio.limited'):''}}</p><p v-if="studioResults[w.id]?.unmatchedRows" class="text-xs text-[var(--dh-text-muted)]">{{t(w.query.joinMode==='left'?'analyticsBuilder.layoutTools.preserved':'analyticsBuilder.studio.unmatched',{count:studioResults[w.id]?.unmatchedRows})}}</p>
                      </template>
                      <p v-else class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.runHint')}}</p>
                      <div v-if="canEdit&&editing&&inspectorId===w.id&&studioAllowed(w)" class="mt-4 grid gap-3" @dragstart.stop>
                        <DhInput :model-value="w.title||''" :label="t('analyticsBuilder.widgetTitle')" @update:model-value="setWidgetTitle(w,$event)"/>
                        <div class="grid gap-2 sm:grid-cols-2"><DhSelect :model-value="w.kind" :label="t('analyticsBuilder.visual')" :options="studioKindChoices(w)" @update:model-value="widgetChange(w,'kind',$event)"/><DhSelect :model-value="w.size" :label="t('analyticsBuilder.size')" :options="sizes" @update:model-value="widgetChange(w,'size',$event)"/></div>
                        <div v-if="has('analytics.goal.manage')&&(w.kind==='kpi'||w.kind==='gauge')&&w.query.measures.length===1" class="grid gap-2 sm:grid-cols-2"><DhInput type="number" :model-value="w.goal==null?'':String(w.goal)" :label="t('analyticsBuilder.studio.goal')" @update:model-value="setGoal(w,$event)"/><DhSelect v-if="w.kind==='kpi'&&w.goal!=null" :model-value="w.goalDirection||'gte'" :options="[{value:'gte',label:t('analyticsBuilder.studio.atLeast')},{value:'lte',label:t('analyticsBuilder.studio.atMost')}]" @update:model-value="w.goalDirection=$event==='lte'?'lte':'gte';changed()"/></div>
                        <DhCard v-if="relationChoices(w).length" padding="sm"><DhMultiSelect :model-value="w.query.relations??[]" :options="relationChoices(w)" :label="t('analyticsBuilder.studio.relations')" @update:model-value="setRelations(w,$event)"/><DhSelect v-if="w.query.relations?.length" class="mt-2" :model-value="w.query.joinMode||'inner'" :label="t('analyticsBuilder.layoutTools.joinMode')" :options="[{value:'inner',label:t('analyticsBuilder.layoutTools.inner')},{value:'left',label:t('analyticsBuilder.layoutTools.left')}]" @update:model-value="setJoinMode(w,$event)"/><p class="mt-2 text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.relationsHint')}}</p></DhCard>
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
                            <DhInput :model-value="m.expression" :disabled="!has('analytics.formula.create')" :label="t('analyticsBuilder.studio.formula')" @update:model-value="updateMeasure(w,i,'expression',$event)"/><DhSelect v-if="w.query.dimensions.length" :model-value="m.window||'none'" :label="t('analyticsBuilder.studio.window')" :options="windowOptions(w,i)" @update:model-value="setWindow(w,i,String($event))"/><DhInput v-if="m.window==='movingAverage'" type="number" :model-value="String(m.windowSize||3)" :label="t('analyticsBuilder.studio.windowSize')" @update:model-value="setWindowSize(w,i,$event)"/>
                          </div>
                          <DhButton v-if="w.query.measures.length>1" class="mt-2" size="sm" variant="ghost" :label="t('analyticsBuilder.remove')" @click="removeMeasure(w,i)"/>
                        </DhCard>
                        <DhButton v-if="w.query.measures.length<STUDIO_MAX_MEASURES" variant="secondary" :label="t('analyticsBuilder.studio.addMeasure')" @click="addMeasure(w)"/>
                        <div v-for="(f,i) in w.query.filters||[]" :key="i" class="grid gap-2 sm:grid-cols-2">
                          <DhSelect searchable :model-value="f.field" :options="fieldOptions(w)" :label="t('analyticsBuilder.filterBy')" @update:model-value="editStudioFilter(w,i,'field',String($event))"/>
                          <DhSelect :model-value="f.op||'eq'" :options="studioFilterOptions(w,f.field)" :label="t('analyticsBuilder.filterOps.operator')" @update:model-value="setStudioFilterOperator(w,i,$event)"/>
                          <DhInput v-if="filterNeedsValue(f.op)" :model-value="f.value" :type="datasetFor(w)?.fields.find(x=>x.key===f.field)?.type==='date'?'date':'text'" :label="t('analyticsBuilder.filterValue')" @update:model-value="editStudioFilter(w,i,'value',$event)"/>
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
    <DhModal :open="exploreId!==null" :title="t('analyticsBuilder.explore.title')" size="xl" surface="solid" @close="closeExplore">
      <div v-if="exploreWidget" class="grid gap-3">
        <p class="text-sm font-semibold text-[var(--dh-text)]">{{widgetName(exploreWidget)}}</p>
        <p class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.explore.hint')}}</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <DhSelect searchable :model-value="exploreScope" :options="exploreGroups" :label="t('analyticsBuilder.explore.scope')" @update:model-value="changeExplore(exploreDimension,String($event??''))"/>
          <DhSelect searchable :model-value="exploreDimension" :options="exploreFields" :label="t('analyticsBuilder.explore.dimension')" @update:model-value="changeExplore(String($event??''),exploreScope)"/>
        </div>
        <p v-if="exploreError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{exploreError}}</p>
        <p v-else-if="exploreBusy" role="status" class="text-sm text-[var(--dh-text-muted)]">{{t('analyticsBuilder.loading')}}</p>
        <template v-else-if="exploreResult">
          <DhDataTable :columns="exploreColumns" :rows="exploreRows" :empty-text="t('analyticsBuilder.noRows')"/>
          <p class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.studio.coverage',{matched:exploreResult.matchedRows,total:exploreResult.sourceRows})}} · {{exploreResult.groupsLimited?t('analyticsBuilder.studio.limited'):''}}</p>
        </template>
      </div>
    </DhModal>
    <DhModal :open="libraryOpen" :title="t('analyticsBuilder.sharedLibrary')" size="xl" surface="solid" @close="libraryOpen=false">
      <div class="grid gap-4">
        <p v-if="libraryError" role="alert" class="text-sm text-[var(--dh-text)]">{{libraryError}}</p>
        <DhCard v-if="dashboard&&!liveId&&has('analytics.dashboard.share')" :title="t('analyticsBuilder.publishTemplate')" padding="sm">
          <DhSelect :model-value="shareMode" :options="[{value:'copy',label:t('analyticsBuilder.publishTemplate')},{value:'live',label:t('analyticsBuilder.live')}]" @update:model-value="shareMode=String($event)"/>
          <p class="text-xs text-[var(--dh-text-muted)]">{{t(shareMode==='live'?'analyticsBuilder.liveNotice':'analyticsBuilder.shareNotice')}}</p>
          <div class="grid gap-2 sm:grid-cols-2">
            <DhSelect :model-value="audienceKind" :options="audienceKindChoices" @update:model-value="chooseAudienceKind($event)"/>
            <DhSelect v-if="audienceOptions.length" searchable :model-value="audience" :options="audienceOptions" @update:model-value="audience=String($event)"/>
            <DhInput v-else-if="audienceKind==='user'||audienceKind==='role'" :model-value="audience" :label="t(audienceKind==='user'?'analyticsBuilder.userIdentifier':'analyticsBuilder.roleIdentifier')" @update:model-value="audience=$event"/>
          </div>
          <DhButton class="mt-2" :label="t(shareMode==='live'?'analyticsBuilder.live':'analyticsBuilder.publishTemplate')" :disabled="dirty||saving||!audience.trim()" :loading="libraryBusy" @click="publish"/>
        </DhCard>
        <DhCard :title="t('analyticsBuilder.availableTemplates')" padding="sm">
          <p v-if="!libraryItems.length" class="text-xs text-[var(--dh-text-muted)]">{{t('analyticsBuilder.noRows')}}</p>
          <div v-for="item in libraryItems" :key="item.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
            <div><p class="text-sm font-semibold text-[var(--dh-text)]">{{item.dashboard.name}}</p><p class="text-xs text-[var(--dh-text-muted)]">{{item.dashboard.widgets.length}} · {{audienceLabel(item.audienceKind)}} · {{item.live?t('analyticsBuilder.live'):t('analyticsBuilder.publishTemplate')}} {{item.available===false?t('analyticsBuilder.liveUnavailable'):''}}</p></div>
            <div class="flex gap-2"><DhButton v-if="item.live" size="sm" variant="secondary" :disabled="item.available===false||dirty||saving" :label="t('analyticsBuilder.openLive')" @click="openLive(item.id)"/><DhButton v-else size="sm" variant="secondary" :disabled="!canCreate" :label="t('analyticsBuilder.copy')" @click="importDashboard(item.dashboard)"/><DhButton v-if="item.ownerId===auth.userId" size="sm" variant="danger" :label="t('analyticsBuilder.revoke')" @click="revoke(item.id)"/></div>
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
