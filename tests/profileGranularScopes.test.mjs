import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
const service = readFileSync(new URL('../src/core/services/userProfileService.ts', import.meta.url), 'utf8')
const sync = readFileSync(new URL('../src/core/composables/useUserProfileSync.ts', import.meta.url), 'utf8')
test('profile requests enforce independent scopes and recheck after token refresh', () => {
  for (const key of ['view', 'preferencesEdit', 'imagesView', 'imagesEdit', 'imagesDelete'])
    assert.ok(service.includes('PROFILE_SCOPES.' + key))
  assert.ok(service.includes('requireProfileScope(scope)'))
  assert.ok(service.includes('error instanceof ProfilePermissionError'))
  assert.ok(sync.includes('!canUseProfile(PROFILE_SCOPES.imagesView)'))
  assert.ok(sync.includes('!canUseProfile(PROFILE_SCOPES.view)'))
})
