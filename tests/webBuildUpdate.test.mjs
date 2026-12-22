import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeWebBuild, requiresWebUpdate, webBuildKey } from '../src/core/version/webBuildUpdate.ts'

const installed = { version: '1.89.0', commit: 'ab1234' }

test('only valid semantic release manifests are accepted', () => {
  assert.deepEqual(normalizeWebBuild({ version: '1.89.1', commit: ' cd5678 ' }), { version: '1.89.1', commit: 'cd5678' })
  assert.equal(normalizeWebBuild('<html>SPA fallback</html>'), null)
  assert.equal(normalizeWebBuild({ version: 'nope' }), null)
})

test('a changed SemVer or deployment commit requires user-initiated refresh', () => {
  assert.equal(requiresWebUpdate(installed, { version: '1.89.1', commit: 'ab1234' }), true)
  assert.equal(requiresWebUpdate(installed, { version: '1.89.0', commit: 'cd5678' }), true)
  assert.equal(requiresWebUpdate(installed, { version: '1.89.0', commit: 'ab1234' }), false)
  assert.equal(requiresWebUpdate(installed, { version: '1.89.0' }), false)
  assert.equal(requiresWebUpdate(installed, {}), false)
  assert.equal(webBuildKey(installed), '1.89.0:ab1234')
})


test('update navigation keeps the current route and adds a unique document cache key', async () => {
  const { webUpdateUrl } = await import('../src/core/version/webBuildUpdate.ts')
  assert.equal(typeof webUpdateUrl, 'function', 'a plain reload cannot guarantee a fresh entrypoint')
  assert.equal(webUpdateUrl('https://erp.example/operations/cases?teamId=42#summary', 'attempt-1'), 'https://erp.example/operations/cases?teamId=42&__dhole_update=attempt-1#summary')
})

test('update verification compares both version and deployed commit and does not loop on failure', async () => {
  const { verifyWebUpdate } = await import('../src/core/version/webBuildUpdate.ts')
  assert.equal(typeof verifyWebUpdate, 'function')
  assert.equal(verifyWebUpdate({version:'7.26.1',commit:'new'}, {version:'7.26.1',commit:'old'}), false)
  assert.equal(verifyWebUpdate({version:'7.26.1',commit:'new'}, {version:'7.26.2',commit:'newer'}), false)
  assert.equal(verifyWebUpdate({version:'7.26.1',commit:'new'}, {version:'7.26.1',commit:'new'}), true)
})
