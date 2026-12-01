export type WidgetKind = 'kpi' | 'bar' | 'table'
export type WidgetGroup = 'none' | 'month' | 'seller' | 'mode'
export interface Widget extends Record<string, unknown> { id:string; metric:string; kind:WidgetKind; group:WidgetGroup; size:'small'|'wide'; title:string|null }
export interface Dashboard { id:string; name:string; from:string|null; to:string|null; widgets:Widget[] }
export interface Workspace { revision:number; document:{dashboards:Dashboard[]} }
export interface Metric { id:string; source:string; scopes:string[]; unit?:string; groupable?:boolean }
export const metrics:Metric[]=[
  {id:'pricing.sales.count',source:'pricing',scopes:['pricing.rate-request.view-all'],groupable:true},
  ...['usd','crc'].flatMap(currency=>[
    {id:'pricing.sales.'+currency,source:'pricing',scopes:['pricing.rate-request.view-all'],unit:currency.toUpperCase(),groupable:true},
    {id:'pricing.profit.'+currency,source:'pricing',scopes:['pricing.rate-request.view-all','pricing.cost.view'],unit:currency.toUpperCase(),groupable:true},
    {id:'pricing.margin.'+currency,source:'pricing',scopes:['pricing.rate-request.view-all','pricing.cost.view'],unit:'%',groupable:true},
  ]),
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
export interface PricingRow { id:string; status:string; currencyValue?:string|null; totalSaleAmount:number; totalUtilityAmount:number; acceptedAtUtc?:string|null; executiveName?:string|null; shipmentMode?:string|null }
export interface ResultRow extends Record<string,unknown>{label:string;value:number|null}
export function businessDate(utc?:string|null):string {
  if(!utc)return ''
  const date=new Date(utc);if(!Number.isFinite(date.getTime()))return ''
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Costa_Rica',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date)
  return ['year','month','day'].map(type=>parts.find(p=>p.type===type)?.value??'').join('-')
}
export function pricingValues(rows:PricingRow[],w:Widget,from:string|null,to:string|null):ResultRow[]{
  const currency=w.metric.endsWith('.usd')?'USD':w.metric.endsWith('.crc')?'CRC':null
  const grouped=new Map<string,PricingRow[]>()
  for(const r of rows){
    if(r.status!=='AcceptedByClient'||currency&&r.currencyValue?.trim().toUpperCase()!==currency)continue
    const date=businessDate(r.acceptedAtUtc)
    if((from||to)&&(!date||from&&date<from||to&&date>to))continue
    const key=w.group==='month'?date.slice(0,7)||'—':w.group==='seller'?r.executiveName?.trim()||'—':w.group==='mode'?r.shipmentMode||'—':''
    const group=grouped.get(key)??[];group.push(r);grouped.set(key,group)
  }
  if(!grouped.size&&w.group==='none')grouped.set('',[])
  return [...grouped].sort(([a],[b])=>a.localeCompare(b)).map(([label,group])=>{
    if(w.metric==='pricing.sales.count')return {label,value:group.length}
    const sales=group.every(r=>typeof r.totalSaleAmount==='number'&&Number.isFinite(r.totalSaleAmount))?group.reduce((s,r)=>s+r.totalSaleAmount,0):null
    const profit=group.every(r=>typeof r.totalUtilityAmount==='number'&&Number.isFinite(r.totalUtilityAmount))?group.reduce((s,r)=>s+r.totalUtilityAmount,0):null
    return {label,value:w.metric.startsWith('pricing.margin.')?sales&&profit!==null?profit/sales*100:null:w.metric.startsWith('pricing.profit.')?profit:sales}
  })
}
