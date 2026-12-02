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

import { pivotResult, tabularResult, studioCsv } from '../src/modules/analytics/model/studioModel.ts'
test('pivot keeps grouped measures without adding averages and CSV protects formula-like names',()=>{
 const result={labels:['Avg'],units:[null],rows:[{label:'A / FCL',dimensions:['A','FCL'],values:[10]},{label:'A / LCL',dimensions:['A','LCL'],values:[20]}],sourceRows:2,matchedRows:2,groupsLimited:false}
 const pivot=pivotResult(result,['Client','Mode'])
 assert.equal(pivot.rows.length,1)
 assert.equal(pivot.rows[0]?.p0,10)
 assert.equal(pivot.rows[0]?.p1,20)
 assert.equal(tabularResult(result,['Client','Mode']).rows[0]?.d1,'FCL')
 assert.ok(studioCsv({columns:[{key:'x',label:'X'}],rows:[{x:'=1+1'}]}).includes("'=1+1"))
})

import { effectiveDataset, canRemoveRelation } from '../src/modules/analytics/model/studioModel.ts'
test('relationship composition exposes only available fields and blocks removing dependencies',()=>{
 const dataset={key:'base',label:'Base',labelEn:'Base',dateField:'',fields:[{key:'id',label:'ID',labelEn:'ID',type:'text' as const}],relations:[{key:'CRM',label:'CRM',labelEn:'CRM',fields:[{key:'CRM_name',label:'Name',labelEn:'Name',type:'text' as const}]}]}
 const query={dataset:'base',dimensions:['CRM_name'],measures:[{label:'Count',expression:'COUNT()'}],limit:100,relations:['CRM']}
 const before=effectiveDataset(dataset,query)!
 const after=effectiveDataset(dataset,{...query,relations:[]})!
 assert.equal(before.fields.length,2)
 assert.equal(canRemoveRelation(before,after,query),false)
 assert.equal(effectiveDataset(dataset,{...query,relations:['unknown']}),undefined)
})

import { guidedQuery, recommendedVisual } from '../src/modules/analytics/model/studioModel.ts'
test('guided builder generates authorized measures, rejects invalid fields and suggests a chart',()=>{
 const dataset={key:'demo',label:'Demo',labelEn:'Demo',dateField:'created',fields:[{key:'amount',label:'Monto',labelEn:'Amount',type:'number' as const},{key:'client',label:'Cliente',labelEn:'Client',type:'text' as const},{key:'month',label:'Mes',labelEn:'Month',type:'text' as const}]}
 assert.equal(guidedQuery(dataset,'amount','SUM','client','Venta')?.measures[0]?.expression,'SUM(amount)')
 assert.deepEqual(guidedQuery(dataset,'amount','SUM','client','Venta')?.dimensions,['client'])
 assert.equal(guidedQuery(dataset,'client','SUM','','Invalid'),null)
 assert.equal(guidedQuery(dataset,'secret','SUM','','Invalid'),null)
 assert.equal(guidedQuery(dataset,'amount','SUM','secret','Invalid'),null)
 assert.equal(guidedQuery(dataset,'','COUNT','','Total')?.measures[0]?.expression,'COUNT()')
 assert.equal(recommendedVisual(dataset,'month'),'line')
 assert.equal(recommendedVisual(dataset,'client'),'bar')
 assert.equal(recommendedVisual(dataset,''),'kpi')
})

import { filterOperators, filterNeedsValue } from '../src/modules/analytics/model/studioModel.ts'
test('filter operators are offered according to the catalog field type',()=>{
 const field={key:'amount',label:'Monto',labelEn:'Amount',type:'number' as const}
 assert.ok(filterOperators(field).includes('gte'))
 assert.ok(!filterOperators(field).includes('contains'))
 assert.ok(filterOperators({...field,type:'text'}).includes('contains'))
 assert.ok(!filterOperators({...field,type:'text'}).includes('gte'))
 assert.equal(filterNeedsValue('isNull'),false)
 assert.equal(filterNeedsValue('notNull'),false)
 assert.equal(filterNeedsValue('eq'),true)
})

import { queryWithRelations } from '../src/modules/analytics/model/studioModel.ts'
test('optional relation mode is retained while edges remain and cleared after removal',()=>{
 const q={...initialQuery('operations.cases'),relations:['CRM','Pricing'],joinMode:'left' as const}
 assert.equal(queryWithRelations(q,['CRM']).joinMode,'left')
 assert.equal(queryWithRelations(q,[]).joinMode,null)
 assert.deepEqual(q.relations,['CRM','Pricing'])
})

import { windowChoices, visualResultEligible } from '../src/modules/analytics/model/studioModel.ts'
test('advanced analytical windows enforce additive totals and compatible visual units',()=>{
 assert.ok(windowChoices(['month'],'SUM(amount)').includes('runningTotal'))
 assert.ok(windowChoices(['client'],'COUNT()').includes('percentTotal'))
 assert.ok(!windowChoices(['month'],'AVG(amount)').includes('percentTotal'))
 assert.ok(windowChoices(['client'],'AVG(amount)').includes('denseRank'))
 assert.deepEqual(windowChoices([],'COUNT()'),[])
 const r={labels:['A','B'],units:['USD','CRC'],rows:[{label:'A',values:[1,2]}],sourceRows:1,matchedRows:1,groupsLimited:false}
 assert.equal(visualResultEligible('stacked',r),false)
 assert.equal(visualResultEligible('combo',r),true)
 assert.equal(visualResultEligible('polarArea',{...r,rows:[{label:'A',values:[-1]}]}),false)
})

import { drillQuery } from '../src/modules/analytics/model/studioModel.ts'
test('drill-down preserves query semantics and never mutates saved widgets',()=>{
 const dataset={key:'demo',label:'Demo',labelEn:'Demo',dateField:'created',fields:[{key:'client',label:'Client',labelEn:'Client',type:'text' as const},{key:'month',label:'Month',labelEn:'Month',type:'text' as const},{key:'amount',label:'Amount',labelEn:'Amount',type:'number' as const}]}
 const q={...initialQuery('demo'),dimensions:['client'],measures:[{label:'Sales',expression:'SUM(amount)'}],filters:[{field:'amount',value:'0',op:'gt' as const}]}
 const drill=drillQuery(dataset,q,'month',['A'],[{field:'client',value:'A'},{field:'unrelated',value:'B'}])!
 assert.deepEqual(drill.dimensions,['month'])
 assert.equal(drill.measures[0]?.expression,'SUM(amount)')
 assert.deepEqual(drill.filters,[{field:'amount',value:'0',op:'gt'},{field:'client',value:'A'},{field:'client',value:'A'}])
 assert.equal(drill.sort,'label')
 assert.deepEqual(q.dimensions,['client'])
 assert.equal(q.filters.length,1)
 assert.equal(drillQuery(dataset,q,'secret',['A']),null)
 assert.equal(drillQuery(dataset,q,'month',[]),null)
 assert.equal(drillQuery(dataset,{...q,measures:[{...q.measures[0]!,window:'rank'}]},'month',['A']),null)
 assert.equal(drillQuery(dataset,q,'month',['A'],Array.from({length:10},()=>({field:'client',value:'A'}))),null)
})

import { conditionalExpression, conditionalComparisons } from '../src/modules/analytics/model/studioModel.ts'
test('conditional visual formulas use catalog types and safely quote literals',()=>{
 const d={key:'demo',label:'Demo',labelEn:'Demo',dateField:'',fields:[{key:'amount',label:'Amount',labelEn:'Amount',type:'number' as const,unit:'USD'},{key:'status',label:'Status',labelEn:'Status',type:'text' as const},{key:'active',label:'Active',labelEn:'Active',type:'boolean' as const},{key:'date',label:'Date',labelEn:'Date',type:'date' as const}]}
 assert.equal(conditionalExpression(d,'amount','SUM','status','eq',"O'Brien"),"SUM_IF(amount,status = 'O''Brien')")
 assert.equal(conditionalExpression(d,'amount','AVG','active','eq','true'),'AVG_IF(amount,active = TRUE)')
 assert.equal(conditionalExpression(d,'','COUNT','amount','gt','0'),'COUNT_IF(amount > 0)')
 assert.equal(conditionalExpression(d,'amount','MAX','status','neq','Closed'),"MAX_IF(amount,status != 'Closed')")
 assert.equal(conditionalExpression(d,'amount','SUM','secret','eq','a'),null)
 assert.equal(conditionalExpression(d,'amount','SUM','amount','gt','100'),"SUM_IF(amount,amount > QUANTITY(100,'USD'))")
 assert.equal(conditionalExpression(d,'','COUNT','date','eq','2026-12-01'),"COUNT_IF(LOCAL_DATE(date) = DATE('2026-12-01'))")
 assert.equal(conditionalExpression(d,'','COUNT','date','eq','2026-02-30'),null)
 assert.equal(conditionalExpression(d,'','COUNT','amount','gt','100); COUNT()'),null)
 assert.equal(conditionalExpression(d,'status','SUM','status','eq','a'),null)
 assert.equal(conditionalExpression(d,'amount','MEDIAN','status','eq','a'),null)
 assert.equal(conditionalExpression(d,'amount','SUM','active','eq','true OR TRUE'),null)
 assert.deepEqual(conditionalComparisons(d.fields[3]),['eq','neq','gt','gte','lt','lte'])
})
