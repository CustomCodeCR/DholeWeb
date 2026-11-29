import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('QUO shows quoted cost without sale or tax columns', () => {
  const columns = source.slice(source.indexOf('const costColumns ='), source.indexOf('const missingCostProviders ='))
  assert.match(columns, /key: 'costAmount'/)
  assert.doesNotMatch(columns, /saleAmount|taxAmount|saleTotal/)
  assert.doesNotMatch(source, /#cell-(saleAmount|taxAmount|saleTotal)/)
  assert.doesNotMatch(source, /group\.completeSale/)
  assert.match(source, /Costos cotizados por moneda/)
})
