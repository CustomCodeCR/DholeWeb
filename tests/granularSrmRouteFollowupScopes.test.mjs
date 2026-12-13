import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('SRM route and followup APIs, controls and realtime refresh are independently scoped', () => {
  const api = readFileSync('src/modules/srm/services/srmApi.ts', 'utf8')
  const scopes = readFileSync('src/core/auth/scopes.ts', 'utf8')
  const routes = readFileSync('src/modules/srm/components/SrmSupplierRoutesPanel.vue', 'utf8')
  const followups = readFileSync('src/modules/srm/components/SrmSupplierFollowupsPanel.vue', 'utf8')
  for (const [key, suffix] of Object.entries({followupsView:'supplier-followups.view',followupsCreate:'supplier-followups.create',routesView:'supplier-routes.view',routesCreate:'supplier-routes.create',routesEdit:'supplier-routes.edit',routesDelete:'supplier-routes.delete'})) {
    assert.ok(scopes.includes('dhole.config.srm.' + suffix))
    assert.ok(api.includes('requireSrmScope(SRM_CONFIG_SCOPES.' + key + ')'))
    assert.ok((key.startsWith('routes') ? routes : followups).includes('auth.hasScope(SRM_CONFIG_SCOPES.' + key + ')'))
  }
  assert.ok(routes.includes('if (token !== loadToken || !canView.value) return'))
  assert.ok(routes.includes('v-if="canEdit"'))
  assert.ok(routes.includes('v-if="canDelete"'))
  assert.ok(routes.includes('if (!canSave.value'))
  assert.ok(followups.includes('token === loadToken && canView.value'))
  for (const panel of [routes, followups]) assert.ok(panel.includes('useRealtimeListRefresh({'))
})
