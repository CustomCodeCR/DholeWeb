import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('Pricing dashboard loads persisted operations review requests and links to the existing inbox', () => {
  const view = read('src/modules/dashboard/components/PricingRoleDashboard.vue')
  assert.match(view, /\/api\/pricing\/operations-reviews/)
  assert.match(view, /Solicitudes de modificación desde Operations/)
  assert.match(view, /pricing-operations-reviews/)
  assert.match(view, /useRealtimeListRefresh\(\{ prefixes: \['\/api\/pricing', '\/api\/pricing\/rates'\]/)
  assert.match(view, /dhole:notification:realtime-connected/)
  assert.match(view, /opsReviewError/)
})
test('Inbox refreshes following SignalR without replacing a review being edited', () => {
  const view = read('src/modules/pricing/views/PricingOperationsReviewsView.vue')
  assert.match(view, /useRealtimeListRefresh/)
  assert.match(view, /isEditing: \(\) => Boolean\(selected.value\) \|\| saving.value/)
  assert.match(view, /dhole:notification:realtime-connected/)
  assert.match(view, /generation !== loadSequence/)
})
test('Operations retries existing business review rather than creating a new request', () => {
  const view = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.match(view, /retryQuoteReviewDelivery\(id, review.id\)/)
  assert.match(api, /commercial\/comparison\/review\/\$\{reviewId\}\/retry/)
  assert.match(view, /No se creó otra/)
})
