import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('administrative preferences are scoped and fetched through the shared user service', () => {
  const drawer = read('src/modules/users/components/UserDetailDrawer.vue')
  assert.match(drawer, /authStore\.hasScope\(AUTH_SCOPES\.users\.profileView\)/)
  assert.match(drawer, /!authStore\.isImpersonating/)
  assert.match(drawer, /UsersService\.getProfile\(localUser\.value\.id\)/)
  assert.match(drawer, /subscribeUniversalRealtime/)
  assert.match(drawer, /onBeforeUnmount\(clearProfile\)/)
  assert.match(read('src/core/auth/scopes.ts'), /auth\.users\.profile\.view/)
  assert.ok(read('src/core/composables/endpoints.ts').includes('/api/auth/users/{{userId}}/profile'))
})
