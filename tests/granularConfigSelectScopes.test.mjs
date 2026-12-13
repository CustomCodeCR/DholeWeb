import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('shared catalog reads and realtime use separate grants and clear stale data', () => {
  const scopes = readFileSync('src/core/auth/scopes.ts', 'utf8')
  const service = readFileSync('src/core/services/catalogItemsService.ts', 'utf8')
  const realtime = readFileSync('src/core/realtime/universalRealtime.ts', 'utf8')
  assert.ok(scopes.includes("select: 'dhole.config.catalog-items.select'"))
  assert.ok(scopes.includes("realtimeAccess: 'dhole.config.catalog-items.realtime-access'"))
  assert.ok(service.includes('auth.hasScope(CONFIG_SCOPES.catalogSelects.select)'))
  assert.ok(service.includes("dhole:auth:permissions-changed"))
  assert.ok(service.includes("identity !== catalogLookupKey('select')"))
  assert.ok(realtime.includes('auth.hasScope(CONFIG_SCOPES.catalogSelects.realtimeAccess)'))
  assert.ok(realtime.includes('stopCatalogObserver?.()'))
  assert.ok(realtime.includes('if (!canRefresh()) return'))
  assert.ok(realtime.includes('syncCatalogInvalidations()\n  syncSignatureInvalidations()\n  syncProfileInvalidations()\n  universalRealtimeManager.refreshAuthentication()'))
})
