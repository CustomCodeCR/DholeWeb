import test from 'node:test'
import assert from 'node:assert/strict'
import { orderCommercialRates } from '../src/modules/pricing/utils/commercialRateOrder.ts'
import type { RateDto } from '../src/core/interfaces/pricing.ts'
const row = (id: string, fields: Partial<RateDto> = {}) => ({ id, ...fields }) as RateDto
const date = (day: number) => `2026-12-${String(day).padStart(2, '0')}T00:00:00Z`
const old = row('old', { createdAtUtc: date(1), acceptedAtUtc: date(2), status: 'AcceptedByClient' })
const recent = row('recent', { createdAtUtc: date(10), acceptedAtUtc: date(11), status: 'AcceptedByClient', idtraNumber: 'IDTRA13001' })
test('technical changes never promote an accepted quote without an IDTRA', () => {
  for (const status of [[], ['AcceptedByClient']]) {
    assert.deepEqual(orderCommercialRates([old, recent], status).map(r => r.id), ['recent', 'old'])
    const binding = { ...old, idtraNumber: 'IDTRA13002', operationsBindingVersion: 9, updatedAtUtc: date(21) }
    assert.deepEqual(orderCommercialRates([binding, recent], status).map(r => r.id), ['recent', 'old'])
  }
})
test('commercial categories use independent dates and stable ties', () => {
  const a = row('a', { createdAtUtc: date(1), sentAtUtc: date(12), reapprovalRequestedAtUtc: date(3), commercialStatusChangedAtUtc: date(4), validTo: date(9), closedAtUtc: date(8) })
  const b = row('b', { createdAtUtc: date(2), sentAtUtc: date(6), reapprovalRequestedAtUtc: date(5), commercialStatusChangedAtUtc: date(1), validTo: date(11), closedAtUtc: date(2) })
  for (const [category, expected] of Object.entries({ PendingApproval: ['b','a'], Open: ['b','a'], Sent: ['a','b'], Expired: ['b','a'], PendingReapproval: ['a','b'], RejectedByClient: ['a','b'], QUOVinculada: ['a','b'], Cancelled: ['a','b'] })) {
    assert.deepEqual(orderCommercialRates([a,b], [category]).map(r => r.id), expected)
  }
  assert.deepEqual(orderCommercialRates([row('b'),row('a')], []).map(r => r.id), ['a','b'])
})
test('manual sort is applied before slicing and does not mutate source', () => {
  const rows = [row('c',{totalSaleUsd: 30}), row('a',{totalSaleUsd: 10}), row('b',{totalSaleUsd: 20})]
  const sorted = orderCommercialRates(rows, [], {key:'sale',direction:'asc'})
  assert.deepEqual(sorted.slice(0,2).map(r=>r.id), ['a','b'])
  assert.deepEqual(rows.map(r=>r.id), ['c','a','b'])
})
