import assert from 'node:assert/strict'
import test from 'node:test'
import { pricingValues,businessDate,allowedMetric,metrics,operationalValues,groupsFor,filterOptions } from '../src/modules/analytics/model/dashboardModel.ts'
test('official accepted-date CR and independent currencies',()=>{
  const rows=[{id:'a',status:'AcceptedByClient',currencyValue:'USD',totalSaleAmount:100,totalUtilityAmount:25,acceptedAtUtc:'2026-12-01T03:00:00Z'},{id:'b',status:'AcceptedByClient',currencyValue:'USD',totalSaleAmount:300,totalUtilityAmount:75,acceptedAtUtc:'2026-11-20T12:00:00Z'},{id:'c',status:'AcceptedByClient',currencyValue:'CRC',totalSaleAmount:9999,totalUtilityAmount:1,acceptedAtUtc:'2026-11-20T12:00:00Z'},{id:'d',status:'Sent',currencyValue:'USD',totalSaleAmount:900,totalUtilityAmount:1,acceptedAtUtc:'2026-11-20T12:00:00Z'}]
  const w={id:'x',metric:'pricing.margin.usd',kind:'kpi' as const,group:'none' as const,size:'small' as const,title:null}
  assert.equal(businessDate(rows[0]!.acceptedAtUtc),'2026-11-30')
  assert.equal(pricingValues(rows,w,'2026-11-01','2026-11-30')[0]?.value,25)
  assert.equal(pricingValues(rows,{...w,metric:'pricing.sales.usd'},null,null)[0]?.value,400)
  assert.equal(allowedMetric(metrics.find(m=>m.id==='pricing.margin.usd')!,s=>s!=='pricing.cost.view'),false)
})

test('grouped reports, filters, costs and SLA use actual source rows',()=>{
 const rows=[{id:'a',status:'AcceptedByClient',currencyValue:'USD',totalSaleAmount:100,totalUtilityAmount:25,totalCostAmount:75,acceptedAtUtc:'2026-11-20T12:00:00Z',createdAtUtc:'2026-11-01T12:00:00Z',clientName:'A'},{id:'b',status:'AcceptedByClient',currencyValue:'USD',totalSaleAmount:200,totalUtilityAmount:30,totalCostAmount:170,acceptedAtUtc:'2026-11-21T12:00:00Z',clientName:'B'}]
 const w={id:'x',metric:'pricing.cost.usd',kind:'table' as const,group:'client' as const,size:'wide' as const,title:null,sort:'desc' as const,limit:1}
 assert.deepEqual(pricingValues(rows,w,null,null),[{label:'B',value:170}])
 assert.deepEqual(pricingValues(rows,{...w,filterGroup:'client',filterValue:'A'},null,null),[{label:'A',value:75}])
 assert.deepEqual(filterOptions(w.metric,'client',rows,null,null,null),['A','B'])
 assert.ok(groupsFor('pricing.requests.sla').includes('priority'))
 const report={requests:[{id:'r',status:'Completed',priority:'Red',isModification:false,requestedAtUtc:'2026-11-20T12:00:00Z',dueAtUtc:'2026-11-20T13:00:00Z',completedAtUtc:'2026-11-20T14:00:00Z',sellerName:'A',clientName:'C',shipmentMode:'Fcl',originName:'O',destinationName:'D'}],pendingSellerRates:[]}
 assert.deepEqual(operationalValues(report,{...w,metric:'pricing.requests.average',group:'priority'},null,null),[{label:'Red',value:2}])
 assert.deepEqual(operationalValues(report,{...w,metric:'pricing.requests.sla',group:'priority'},null,null),[{label:'Red',value:0}])
})

import { aggregationOptions, expressionFor, initialQuery, fieldVisible } from '../src/modules/analytics/model/studioModel.ts'
test('dynamic fields generate expressions without predefined metrics',()=>{
 const field={key:'amount',label:'Monto',labelEn:'Amount',type:'number' as const}
 assert.ok(aggregationOptions(field).includes('SUM'))
 assert.equal(expressionFor(field,'SUM'),'SUM(amount)')
 assert.equal(expressionFor({...field,type:'text'},'SUM'),null)
 const q=initialQuery('crm.opportunities.usd')
 assert.equal(q.measures[0]?.expression,'COUNT()')
 assert.equal(fieldVisible({key:q.dataset,label:'x',labelEn:'x',dateField:'date',fields:[field]},{...q,dimensions:['secret']}),false)
})

import { filterOperators, filterNeedsValue } from '../src/modules/analytics/model/studioModel.ts'
test('typed filters only offer compatible operators',()=>{
 const field={key:'amount',label:'Monto',labelEn:'Amount',type:'number' as const}
 assert.ok(filterOperators(field).includes('gte'))
 assert.ok(!filterOperators(field).includes('contains'))
 assert.ok(filterOperators({...field,type:'text'}).includes('contains'))
 assert.ok(!filterOperators({...field,type:'text'}).includes('gte'))
 assert.equal(filterNeedsValue('isNull'),false)
 assert.equal(filterNeedsValue(null),true)
})

import { duplicateDashboard, duplicateWidget } from '../src/modules/analytics/model/dashboardModel.ts'
test('duplicate dashboard and widget definitions have independent IDs and filters',()=>{
 let n=0;const id=()=>String(++n)
 const widget={id:'old-w',metric:'studio',kind:'kpi' as const,group:'none' as const,size:'small' as const,title:null,query:{...initialQuery('pricing.quotes'),filters:[{field:'status',value:'Sent'}]}}
 const original={id:'old-d',name:'X'.repeat(120),from:'2026-12-01',to:'2026-12-31',widgets:[widget]}
 const copy=duplicateDashboard(original,id,'(copia)')
 assert.notEqual(copy.id,original.id)
 assert.notEqual(copy.widgets[0]?.id,widget.id)
 assert.equal(copy.name.length,120)
 assert.ok(copy.name.endsWith('(copia)'))
 assert.equal(copy.from,original.from)
 copy.widgets[0]!.query!.filters![0]!.value='AcceptedByClient'
 assert.equal(widget.query.filters[0]!.value,'Sent')
 assert.notEqual(duplicateWidget(widget,id).id,copy.widgets[0]?.id)
})
