import type { StudioQuery } from './studioModel'
export type WidgetKind = 'kpi' | 'bar' | 'table' | 'line' | 'doughnut' | 'horizontal' | 'area' | 'stacked' | 'pivot' | 'combo' | 'scatter' | 'funnel' | 'heatmap' | 'gauge' | 'waterfall' | 'treemap' | 'radar' | 'polarArea'
export type WidgetGroup = 'none' | 'month' | 'week' | 'day' | 'seller' | 'mode' | 'client' | 'status' | 'origin' | 'destination' | 'equipment' | 'currency' | 'priority' | 'stage'
export interface Widget extends Record<string, unknown> { id:string; metric:string; kind:WidgetKind; group:WidgetGroup; size:'compact'|'small'|'medium'|'wide'; title:string|null; filterGroup?:WidgetGroup|null; filterValue?:string|null; sort?:'label'|'asc'|'desc'|null; limit?:number|null; query?:StudioQuery|null; goal?:number|null; goalDirection?:'gte'|'lte'|null }
export interface Dashboard { id:string; name:string; from:string|null; to:string|null; widgets:Widget[] }
export interface Workspace { revision:number; document:{dashboards:Dashboard[];homeDashboardId?:string|null} }
export interface Metric { id:string; source:string; scopes:string[]; unit?:string; groupable?:boolean }
export const metrics:Metric[]=[
  {id:'pricing.sales.count',source:'pricing',scopes:['pricing.rate-request.view-all'],groupable:true},
  ...['usd','crc'].flatMap(currency=>[
    {id:'pricing.sales.'+currency,source:'pricing',scopes:['pricing.rate-request.view-all'],unit:currency.toUpperCase(),groupable:true},
    {id:'pricing.profit.'+currency,source:'pricing',scopes:['pricing.rate-request.view-all','pricing.cost.view'],unit:currency.toUpperCase(),groupable:true},
    {id:'pricing.margin.'+currency,source:'pricing',scopes:['pricing.rate-request.view-all','pricing.cost.view'],unit:'%',groupable:true},
  ]),
  ...['usd','crc'].map(currency=>({id:'pricing.cost.'+currency,source:'pricing',scopes:['pricing.rate-request.view-all','pricing.cost.view'],unit:currency.toUpperCase(),groupable:true})),
  ...['count','accepted','sent','rejected','conversion'].map(k=>({id:'pricing.quotes.'+k,source:'pricing',scopes:['pricing.rate-request.view-all'],unit:k==='conversion'?'%':undefined,groupable:true})),
  {id:'pricing.sales.containers',source:'pricing',scopes:['pricing.rate-request.view-all'],groupable:true},
  ...['total','completed','open','overdue','average','median','sla','modifications'].map(k=>({id:'pricing.requests.'+k,source:'requests',scopes:['pricing.rate-request.view-all'],unit:k==='sla'?'%':k==='average'||k==='median'?'h':undefined,groupable:true})),
  ...['total','receipt','client','expired'].map(k=>({id:'pricing.pending.'+k,source:'pending',scopes:['pricing.rate-request.view-all'],groupable:true})),
  ...['total','manual','automatic','awaiting'].map(k=>({id:'operations.'+k,source:'operations',scopes:['operations.case.read']})),
  {id:'crm.accounts',source:'crm',scopes:['crm.account.read','crm.account.read-all']},
  {id:'crm.leads',source:'crm',scopes:['crm.lead.read','crm.lead.read-all']},
  {id:'crm.opportunities',source:'crm',scopes:['crm.opportunity.read','crm.opportunity.read-all']},
  {id:'crm.activities',source:'crm',scopes:['crm.activity.read','crm.activity.read-all']},
  {id:'srm.suppliers',source:'srm',scopes:['srm.supplier.read']},
  {id:'srm.evaluations',source:'srm',scopes:['srm.performance.read']},
  {id:'srm.contracts',source:'srm',scopes:['srm.contract.read']},
]
export function allowedMetric(m:Metric,has:(s:string)=>boolean){return has('analytics.datasource.query')&&(m.source==='crm'?m.scopes.some(has):m.scopes.every(has))}
export interface PricingRow { id:string; status:string; currencyValue?:string|null; totalSaleAmount:number; totalUtilityAmount:number; totalCostAmount?:number; acceptedAtUtc?:string|null; createdAtUtc?:string|null; executiveName?:string|null; clientName?:string|null; shipmentMode?:string|null; polName?:string|null; podName?:string|null; containerTypeName?:string|null; containerQuantity?:number }
export interface RequestRow { id:string; status:string; priority:string; isModification:boolean; requestedAtUtc:string; dueAtUtc:string; completedAtUtc:string|null; sellerName:string; clientName:string; shipmentMode:string; originName:string; destinationName:string }
export interface PendingRow { rateId:string; status:string; pendingStage:string; sellerName:string; clientName:string; shipmentMode:string; createdAtUtc:string }
export interface OperationalReport { requests:RequestRow[]; pendingSellerRates:PendingRow[] }
export interface ResultRow extends Record<string,unknown>{label:string;value:number|null}
export function businessDate(utc?:string|null):string {
  if(!utc)return ''
  const date=new Date(utc);if(!Number.isFinite(date.getTime()))return ''
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Costa_Rica',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date)
  return ['year','month','day'].map(type=>parts.find(p=>p.type===type)?.value??'').join('-')
}
const commonGroups:WidgetGroup[]=['month','week','day','seller','mode','client','status']
export function groupsFor(metric:string):WidgetGroup[]{
  if(!metric.startsWith('pricing.'))return []
  return [...commonGroups,...(metric.startsWith('pricing.requests.')?['priority','origin','destination'] as const:metric.startsWith('pricing.pending.')?['stage'] as const:['origin','destination','equipment','currency'] as const)]
}
function dateGroup(day:string,group:WidgetGroup){
  if(!day)return '—'
  if(group==='day')return day
  if(group==='month')return day.slice(0,7)
  const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)
}
type AnalyticRow=PricingRow|RequestRow|PendingRow
function dateOf(row:AnalyticRow,metric:string){
  return businessDate('requestedAtUtc' in row?row.requestedAtUtc:'rateId' in row?row.createdAtUtc:metric.startsWith('pricing.quotes.')?row.createdAtUtc:row.acceptedAtUtc)
}
function dimension(row:AnalyticRow,metric:string,group:WidgetGroup):string {
  if(group==='none')return ''
  if(group==='month'||group==='week'||group==='day')return dateGroup(dateOf(row,metric),group)
  const fields:Partial<Record<WidgetGroup,unknown>>={seller:'executiveName' in row?row.executiveName:'sellerName' in row?row.sellerName:null,mode:row.shipmentMode,client:row.clientName,status:row.status,
    origin:'originName' in row?row.originName:'polName' in row?row.polName:null,destination:'destinationName' in row?row.destinationName:'podName' in row?row.podName:null,
    equipment:'containerTypeName' in row?row.containerTypeName:null,currency:'currencyValue' in row?row.currencyValue?.trim().toUpperCase():null,
    priority:'priority' in row?row.priority:null,stage:'pendingStage' in row?row.pendingStage:null}
  return String(fields[group]??'').trim()||'—'
}
function inRange(row:AnalyticRow,metric:string,from:string|null,to:string|null){
  const date=dateOf(row,metric)
  return !(from||to)||Boolean(date&&(!from||date>=from)&&(!to||date<=to))
}
function pricingBase(rows:PricingRow[],metric:string){
  const currency=metric.endsWith('.usd')?'USD':metric.endsWith('.crc')?'CRC':null
  return rows.filter(r=>(metric.startsWith('pricing.quotes.')||r.status==='AcceptedByClient')&&(!currency||r.currencyValue?.trim().toUpperCase()===currency))
}
function selectRows(rows:AnalyticRow[],w:Widget,from:string|null,to:string|null){
  return rows.filter(r=>inRange(r,w.metric,from,to)&&(!w.filterGroup||!w.filterValue||dimension(r,w.metric,w.filterGroup)===w.filterValue))
}
function aggregate<T extends AnalyticRow>(rows:T[],w:Widget,calc:(group:T[])=>number|null):ResultRow[]{
  const grouped=new Map<string,T[]>()
  for(const r of rows){const key=dimension(r,w.metric,w.group);const group=grouped.get(key)??[];group.push(r);grouped.set(key,group)}
  if(w.group==='none'&&!grouped.size)grouped.set('',[])
  const result=[...grouped].map(([label,group])=>({label,value:calc(group)}))
  const order=w.kind==='line'?'label':w.sort??'label'
  result.sort((a,b)=>order==='label'?a.label.localeCompare(b.label):a.value===null?b.value===null?0:1:b.value===null?-1:order==='asc'?a.value-b.value:b.value-a.value)
  return w.group==='none'?result:result.slice(0,w.limit??500)
}
function sum<T>(rows:T[],get:(r:T)=>number|undefined):number|null{
  return rows.every(r=>typeof get(r)==='number'&&Number.isFinite(get(r)))?rows.reduce((n,r)=>n+(get(r)??0),0):null
}
export function pricingValues(rows:PricingRow[],w:Widget,from:string|null,to:string|null):ResultRow[]{
  const selected=selectRows(pricingBase(rows,w.metric),w,from,to) as PricingRow[]
  return aggregate(selected,w,group=>{
    const m=w.metric
    if(m==='pricing.sales.count'||m==='pricing.quotes.count')return group.length
    if(m==='pricing.quotes.accepted'||m==='pricing.quotes.sent'||m==='pricing.quotes.rejected')return group.filter(r=>r.status===(m.endsWith('accepted')?'AcceptedByClient':m.endsWith('sent')?'Sent':'RejectedByClient')).length
    if(m==='pricing.quotes.conversion'){const decisions=group.filter(r=>r.status==='AcceptedByClient'||r.status==='RejectedByClient');return decisions.length?decisions.filter(r=>r.status==='AcceptedByClient').length*100/decisions.length:null}
    if(m==='pricing.sales.containers')return sum(group.filter(r=>r.shipmentMode?.toLowerCase()==='fcl'),r=>r.containerQuantity)
    const sales=sum(group,r=>r.totalSaleAmount),profit=sum(group,r=>r.totalUtilityAmount)
    return m.startsWith('pricing.margin.')?sales&&profit!==null?profit/sales*100:null:m.startsWith('pricing.profit.')?profit:m.startsWith('pricing.cost.')?sum(group,r=>r.totalCostAmount):sales
  })
}
function duration(row:RequestRow){const a=Date.parse(row.requestedAtUtc),b=Date.parse(row.completedAtUtc??'');return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?(b-a)/3600000:null}
export function operationalValues(report:OperationalReport,w:Widget,from:string|null,to:string|null,now=Date.now()):ResultRow[]{
  if(w.metric.startsWith('pricing.pending.')){
    // Pending workload is a current snapshot, not a historical balance.
    const rows=selectRows(report.pendingSellerRates,w,from,to) as PendingRow[]
    return aggregate(rows,w,g=>w.metric==='pricing.pending.total'?g.length:g.filter(r=>r.pendingStage===(w.metric.endsWith('receipt')?'AwaitingReceipt':w.metric.endsWith('client')?'AwaitingClient':'Expired')).length)
  }
  const rows=selectRows(report.requests,w,from,to) as RequestRow[]
  return aggregate(rows,w,g=>{
    const m=w.metric
    const completed=g.filter(r=>r.status==='Completed'&&duration(r)!==null)
    if(m==='pricing.requests.total')return g.length
    if(m==='pricing.requests.completed')return completed.length
    if(m==='pricing.requests.open')return g.filter(r=>r.status==='Open').length
    if(m==='pricing.requests.overdue')return g.filter(r=>r.status==='Open'&&Date.parse(r.dueAtUtc)<now).length
    if(m==='pricing.requests.modifications')return g.filter(r=>r.isModification).length
    if(m==='pricing.requests.sla')return completed.length?completed.filter(r=>Date.parse(r.completedAtUtc??'')<=Date.parse(r.dueAtUtc)).length*100/completed.length:null
    const hours=completed.map(r=>duration(r)!).sort((a,b)=>a-b)
    if(!hours.length)return null
    const mid=Math.floor(hours.length/2)
    return m==='pricing.requests.median'?(hours.length%2?hours[mid]!:(hours[mid-1]!+hours[mid]!)/2):hours.reduce((a,b)=>a+b,0)/hours.length
  })
}
export function filterOptions(metric:string,group:WidgetGroup,price:PricingRow[],report:OperationalReport|null,from:string|null,to:string|null):string[]{
  const rows:AnalyticRow[]=metric.startsWith('pricing.requests.')?report?.requests??[]:metric.startsWith('pricing.pending.')?report?.pendingSellerRates??[]:pricingBase(price,metric)
  return [...new Set(rows.filter(r=>inRange(r,metric,from,to)).map(r=>dimension(r,metric,group)))].sort((a,b)=>a.localeCompare(b))
}

export interface WorkspaceRevision {revision:number;savedAtUtc:string}
export type ShareAudienceKind='user'|'role'|'team'|'department'
export interface OperationsAudience {kind:'team'|'department';key:string;label:string}
export interface SharedDashboard {id:string;ownerId:string;audienceKind:ShareAudienceKind;audience:string;publishedAtUtc:string;dashboard:Dashboard;live?:boolean;available?:boolean;layoutRevision?:number|null}
