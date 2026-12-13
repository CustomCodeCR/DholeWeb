import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const realtime = read('../src/core/realtime/universalRealtime.ts')
const scopes = read('../src/core/auth/scopes.ts')

test('personal profile invalidations require independent permission and owner REST check', () => {
  assert.ok(scopes.includes("realtimeAccess: 'dhole.auth.users.realtime-access'"))
  assert.ok(scopes.includes("realtimeAccessOthers: 'dhole.auth.users.realtime-access.others'"))
  const profile = realtime.split('function syncProfileInvalidations()')[1].split('function syncCatalogInvalidations()')[0]
  assert.ok(profile.includes('!auth.isImpersonating && auth.hasScope(AUTH_SCOPES.users.realtimeAccess)'))
  assert.ok(profile.includes("'/api/auth/users/' + encodeURIComponent(userId) + '/realtime-access'"))
  assert.ok(profile.includes('stopProfileObserver?.()'))
  assert.ok(profile.includes('if (canRefresh())'))
  assert.ok(realtime.split('export function refreshUniversalRealtimeCredentials()')[1].includes('syncProfileInvalidations()'))
})

test('targeted security processing is separate from optional profile invalidations', () => {
  const security = realtime.split('function handleAuthSecuritySignal(')[1].split('let onNotification')[0]
  assert.ok(!security.includes('AUTH_SCOPES.users.realtimeAccess'))
  assert.ok(security.includes('forceLogout'))
  assert.ok(security.includes('refreshPermissions'))
})
