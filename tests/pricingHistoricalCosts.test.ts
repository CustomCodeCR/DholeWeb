import test from 'node:test'
import assert from 'node:assert/strict'
import { historicalCostBadge, readCostValidationIssues, costIssuesForLine } from '../src/modules/pricing/utils/pricingHistoricalCosts.ts'

const row = { detailId: 'detail-1', costId: 'cost-1', name: 'Advance Manifest' }
const saved = [{ id: 'detail-1', costId: 'cost-1' }]

test('history exception uses unchanged persisted row and cost identities', () => {
  assert.equal(historicalCostBadge(row, saved, null, null), 'Costo histórico')
  assert.equal(historicalCostBadge({ ...row, costId: 'new' }, saved, [], []), '')
  assert.equal(historicalCostBadge({ ...row, detailId: 'another' }, saved, [], []), '')
})

test('absence from active catalog is not evidence of inactivity', () => {
  assert.equal(historicalCostBadge(row, saved, [], []), 'No disponible en catálogo activo')
  assert.equal(historicalCostBadge(row, saved, [{ id: 'cost-1', isActive: false }], []), 'Inactivo en catálogo')
  assert.equal(historicalCostBadge(row, saved, [{ id: 'cost-1' }], []), 'No aplicable al contexto actual')
  assert.equal(historicalCostBadge(row, saved, [{ id: 'cost-1' }], [{ id: 'cost-1' }]), 'Costo histórico')
})

test('row errors do not leak to different persisted lines sharing a catalog cost', () => {
  const issues = readCostValidationIssues({ data: { costErrors: [{ code: 'Pricing.CostIsInactive',
    costId: 'cost-1', extraDetailId: 'detail-1', name: row.name, index: 0, field: 'costId', message: 'Inactivo' }] } })
  assert.deepEqual(costIssuesForLine(row, issues), ['Inactivo'])
  assert.deepEqual(costIssuesForLine({ ...row, detailId: 'other' }, issues), [])
  assert.deepEqual(readCostValidationIssues(new Error('offline')), [])
})

test('explicit database catalog state distinguishes deletion, absence and inactivity', () => {
  for (const [catalogStatus, label] of [
    ['Deleted', 'Eliminado del catálogo'],
    ['Inactive', 'Inactivo en catálogo'],
    ['Missing', 'No disponible en catálogo'],
  ]) {
    assert.equal(historicalCostBadge(row, [{ ...saved[0]!, catalogStatus }], [], []), label)
  }
})
