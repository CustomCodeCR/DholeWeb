import assert from 'node:assert/strict'
import test from 'node:test'
import { pricingValues,businessDate,allowedMetric,metrics } from '../src/modules/analytics/model/dashboardModel.ts'
test('official accepted-date CR and independent currencies',()=>{
  const rows=[{id:'a',status:'AcceptedByClient',currencyValue:'USD',totalSaleAmount:100,totalUtilityAmount:25,acceptedAtUtc:'2026-12-01T03:00:00Z'},{id:'b',status:'AcceptedByClient',currencyValue:'USD',totalSaleAmount:300,totalUtilityAmount:75,acceptedAtUtc:'2026-11-20T12:00:00Z'},{id:'c',status:'AcceptedByClient',currencyValue:'CRC',totalSaleAmount:9999,totalUtilityAmount:1,acceptedAtUtc:'2026-11-20T12:00:00Z'},{id:'d',status:'Sent',currencyValue:'USD',totalSaleAmount:900,totalUtilityAmount:1,acceptedAtUtc:'2026-11-20T12:00:00Z'}]
  const w={id:'x',metric:'pricing.margin.usd',kind:'kpi' as const,group:'none' as const,size:'small' as const,title:null}
  assert.equal(businessDate(rows[0]!.acceptedAtUtc),'2026-11-30')
  assert.equal(pricingValues(rows,w,'2026-11-01','2026-11-30')[0]?.value,25)
  assert.equal(pricingValues(rows,{...w,metric:'pricing.sales.usd'},null,null)[0]?.value,400)
  assert.equal(allowedMetric(metrics.find(m=>m.id==='pricing.margin.usd')!,s=>s!=='pricing.cost.view'),false)
})
