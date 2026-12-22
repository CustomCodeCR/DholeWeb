import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('shared consolidation itinerary route and sidebar use dedicated scope and existing DH components', () => {
  const view = read('src/modules/operations/views/OperationsItinerariesView.vue')
  const layout = read('src/shared/components/layouts/MainLayout.vue')
  const router = read('src/core/router/index.ts')
  assert.match(layout,/dhole\.operations\.consolidation-itineraries\.view/)
  assert.match(router,/operations\/itineraries/)
  const route = router.slice(router.indexOf("name: 'operations-itineraries'"), router.indexOf("name: 'operations-itineraries'") + 400)
  assert.match(route, /requiredScope: 'dhole\.operations\.consolidation-itineraries\.view'/)
  assert.doesNotMatch(route.split('},')[0], /operations\.case\.read/)
  assert.doesNotMatch(layout, /canView\('operations\.case\.read'\) && canView\('dhole\.operations\.consolidation-itineraries\.view'\)/)
  for (const token of ['DhDataTable','DhPagination','DhDrawer','DhModal','useOperationsDashboardRealtime','countryLabel']) assert.ok(view.includes(token))
  assert.doesNotMatch(view,/setInterval\(/)
})
test('both modules use the same Pricing cutoff and ETD with optimistic version', () => {
  const api = read('src/modules/operations/services/consolidationItineraryApi.ts')
  const pricing = read('src/modules/pricing/views/PricingOwnLclView.vue')
  assert.ok(api.includes("root + '/' + encodeURIComponent(id) + '/dates'"))
  assert.doesNotMatch(api, /\/api\/pricing\/own-lcl-consolidations\/schedules/)
  const view = read('src/modules/operations/views/OperationsItinerariesView.vue')
  assert.doesNotMatch(view, /PRICING_SCOPES|ownLclSchedulesEdit/)
  assert.match(view, /itineraryActionAllowed\(row.canEdit, auth.hasScope\(scopes.consolidationItinerariesEdit\)\)/)
  assert.match(view, /itineraryActionAllowed\(row.canLink, auth.hasScope\(scopes.consolidationItinerariesLinkCase\)\)/)
  assert.ok(api.includes('expectedVersion'))
  assert.ok(pricing.includes('scheduleCutoff'))
  assert.ok(pricing.includes('expectedScheduleVersion'))
})

test('manual itinerary uses searchable POL and POE catalog selections instead of arbitrary route text', () => {
  const view = read('src/modules/operations/views/OperationsItinerariesView.vue')
  const helper = read('src/modules/operations/utils/routeCatalog.ts')
  assert.ok(view.includes("catalogGroupSlug: 'pol'"))
  assert.ok(view.includes("catalogGroupSlug: 'poe'"))
  assert.match(view,/PricingLocationSearchSelect v-model="form\.originId"/)
  assert.match(view,/PricingLocationSearchSelect v-model="form\.destinationId"/)
  assert.ok(view.includes("['FTL', 'LTL'].includes(form.modality) ? 'SD' : 'CY'"))
  assert.ok(view.includes('origin: selectedPol.value.label'))
  assert.ok(view.includes('destination: selectedPoe.value.label'))
  assert.ok(helper.includes("matches.length === 1"))
  assert.ok(helper.includes("item.isActive && routeTerminalType"))
  assert.doesNotMatch(view,/v-model="form\.(origin|destination)"/)
})

test('Origin and Aperturas select the same itineraries for both consolidation modalities', () => {
  const origin = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const opening = read('src/modules/operations/views/OperationsManualCreateView.vue')
  const api = read('src/modules/operations/services/consolidationItineraryApi.ts')
  for (const view of [origin, opening]) {
    assert.ok(view.includes('consolidationItinerariesForModality'))
    assert.ok(view.includes('Consolidado / itinerario'))
    assert.ok(view.includes('useOperationsDashboardRealtime'))
  }
  assert.ok(origin.includes('originPlanning.itineraryId'))
  assert.ok(opening.includes('itinerarySelectionId: form.value.itinerarySelectionId'))
  assert.ok(api.includes('row.modality === modality'))
  assert.doesNotMatch(origin,/Digite el número de consolidado/)
  assert.doesNotMatch(opening,/v-model="form\.consolidationReference"/)
})

test('each action requires its own scope and current resource capability, including revocation', async () => {
  const { itineraryActionAllowed } = await import('../src/modules/operations/utils/consolidationItineraryPermissions.ts')
  assert.equal(itineraryActionAllowed(true, true), true)
  assert.equal(itineraryActionAllowed(true, false), false)
  assert.equal(itineraryActionAllowed(false, true), false)
  assert.equal(itineraryActionAllowed(undefined, true), false)
})
