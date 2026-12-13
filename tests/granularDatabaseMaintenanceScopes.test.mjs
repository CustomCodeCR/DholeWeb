import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('database maintenance controls require distinct permissions and existing system role', () => {
  const catalog = read('src/core/auth/scopes.ts')
  const maintenance = read('src/modules/settings/views/DatabaseMaintenanceView.vue')
  const recovery = read('src/modules/settings/views/EnvironmentRecoveryView.vue')
  const settings = read('src/modules/settings/views/SettingsView.vue')
  for (const scope of ['catalog.view', 'truncate', 'reseed-environment'])
    assert.ok(catalog.includes('dhole.auth.database-maintenance.' + scope))
  assert.ok(maintenance.includes('AUTH_SCOPES.databaseMaintenance.catalogView'))
  assert.ok(maintenance.includes('if (!canTruncate.value || !confirmationMatches.value'))
  assert.ok(recovery.includes('if (!canReseed.value || !confirmationMatches.value'))
  assert.ok(settings.includes('AUTH_SCOPES.databaseMaintenance.reseedEnvironment'))
  assert.ok(maintenance.includes("authStore.hasRole('SuperUsuario')"))
  assert.ok(recovery.includes("authStore.hasRole('SuperUsuario')"))
})
