import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('shared consolidation itinerary route and sidebar use dedicated scope and existing DH components', () => {
  const view = read('src/modules/operations/views/OperationsItinerariesView.vue')
  const layout = read('src/shared/components/layouts/MainLayout.vue')
  const router = read('src/core/router/index.ts')
  assert.match(layout,/operations\.consolidation-itinerary\.read/)
  assert.match(router,/operations\/itineraries/)
  for (const token of ['DhDataTable','DhPagination','DhDrawer','DhModal','useOperationsDashboardRealtime','countryLabel']) assert.ok(view.includes(token))
  assert.doesNotMatch(view,/setInterval\(/)
})
test('both modules use the same Pricing cutoff and ETD with optimistic version', () => {
  const api = read('src/modules/operations/services/consolidationItineraryApi.ts')
  const pricing = read('src/modules/pricing/views/PricingOwnLclView.vue')
  assert.ok(api.includes('/api/pricing/own-lcl-consolidations/schedules'))
  assert.ok(api.includes('expectedVersion'))
  assert.ok(pricing.includes('scheduleCutoff'))
  assert.ok(pricing.includes('expectedScheduleVersion'))
})
