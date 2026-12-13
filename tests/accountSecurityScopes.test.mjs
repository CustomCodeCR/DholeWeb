import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
const service = readFileSync(new URL('../src/core/services/authService.ts', import.meta.url), 'utf8')
const account = service.split('async changeOwnPassword(')[1].split('async refreshToken(')[0]
test('ordinary password changes require a permission and mandatory changes remain reachable', () => {
  assert.ok(account.includes('auth.isImpersonating'))
  assert.ok(account.includes('!auth.mustChangePassword && !auth.hasScope('))
  assert.ok(account.includes('passwordEdit'))
})
test('session exit, login and refresh do not require ordinary account grants', () => {
  for (const name of ['login','stopImpersonation','refreshToken']) {
    const method = service.split('async ' + name + '(')[1].split('\n  },')[0]
    assert.ok(!method.includes('hasScope('))
  }
})
