import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/modules/pricing/views/PricingCommercialReportView.vue', import.meta.url), 'utf8')
const dateFn = source.slice(source.indexOf('function businessDateKey('), source.indexOf('// Missing or invalid acceptance dates'))
  .replace('value?: string | null): string', 'value)')
  .replace('(type: string)', '(type)')
const outsideFn = source.slice(source.indexOf('function outsideAcceptancePeriod('), source.indexOf('function startReconciliation('))
  .replace('row: Quote, from: string, to: string): boolean', 'row, from, to)')
const outside = new Function(dateFn + outsideFn + '; return outsideAcceptancePeriod')()
test('reconciles accepted rows outside the period and unallocated acceptances', () => {
  const from = '2026-10-01', to = '2026-11-30'
  const accepted = acceptedAtUtc => ({ status: 'AcceptedByClient', acceptedAtUtc })
  for (const date of [null, '', 'invalid', '2026-10-01T05:59:59Z', '2026-12-01T06:00:00Z']) assert.equal(outside(accepted(date), from, to), true)
  for (const date of ['2026-10-01T06:00:00Z', '2026-11-15T15:00:00Z', '2026-12-01T05:59:59Z']) assert.equal(outside(accepted(date), from, to), false)
  assert.equal(outside({status:'Sent',acceptedAtUtc:null}, from, to), false)
  assert.equal(outside({status:'RejectedByClient',acceptedAtUtc:null}, from, to), false)
})
test('diagnostic uses displayed rows for export and leaves REST report intact', () => {
  assert.ok(source.includes('...filtered.value.map(row =>'))
  assert.ok(source.includes('outsideAcceptancePeriod(row, dateFrom.value, dateTo.value)'))
  assert.ok(source.includes('/api/pricing/rates/commercial-report.xlsx'))
})
