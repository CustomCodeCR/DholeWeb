import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('Operations Config action gates preserve general itinerary visibility', () => {
  const scopes = readFileSync('src/core/auth/scopes.ts', 'utf8')
  const view = readFileSync('src/modules/operations/views/OperationsCaseDetailView.vue', 'utf8')
  for (const [key, suffix] of Object.entries({destinationProfilesResolve:'destination-profiles.resolve',routeLocationsResolve:'route-locations.resolve',transitionRulesView:'transition-rules.view'})) {
    assert.ok(scopes.includes('dhole.config.operations.' + suffix))
    assert.ok(view.includes('auth.hasScope(OPERATIONS_CONFIG_SCOPES.' + key + ')'))
  }
  assert.ok(view.includes('canReadTransitionRules.value ? [operationsApi.originTransitionChecklist'))
  assert.ok(view.includes('canResolveDestinationProfiles.value && current.destinations.some'))
  assert.ok(view.includes('if (!canResolveRouteLocations.value || !current?.canPrepare'))
  assert.ok(view.includes("auth.hasScope('operations.transit.read') || auth.hasScope('operations.transit.manage') || auth.hasScope('operations.destination.read')"))
  assert.ok(view.includes('watch(canResolveDestinationProfiles'))
})
