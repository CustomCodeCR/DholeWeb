import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const scopes = readFileSync(new URL('../src/modules/dynamics/utils/dynamicsAdminScopes.ts', import.meta.url), 'utf8')
const client = readFileSync(new URL('../src/core/api/fetchConfig.ts', import.meta.url), 'utf8')
test('eight administrative write routes have independent guards', () => {
  const expected = [["GET","^connections\\/[^\\/]+\\/delete-policies\\/[^\\/]+\\/?$","dhole.dynamics.delete-policies.view"],["PUT","^connections\\/[^\\/]+\\/delete-policies\\/[^\\/]+\\/?$","dhole.dynamics.delete-policies.edit"],["GET","^connections\\/[^\\/]+\\/write-operations\\/[^\\/]+\\/?$","dhole.dynamics.write-operations.view"],["POST","^connections\\/[^\\/]+\\/write-operations\\/[^\\/]+\\/reconcile\\/?$","dhole.dynamics.write-operations.reconcile"],["POST","^connections\\/[^\\/]+\\/dhole\\/quotes\\/[^\\/]+\\/reconcile\\/?$","dhole.dynamics.quotes.reconcile"],["POST","^connections\\/[^\\/]+\\/quote-total-grants\\/[^\\/]+\\/?$","dhole.dynamics.quote-total-grants.create"],["GET","^connections\\/[^\\/]+\\/quote-sync-ledger\\/[^\\/]+\\/[^\\/]+\\/?$","dhole.dynamics.quote-sync-ledger.view"],["POST","^connections\\/[^\\/]+\\/quote-sync-ledger\\/[^\\/]+\\/[^\\/]+\\/link-legacy\\/?$","dhole.dynamics.quote-sync-ledger.link-legacy"]]
  for (const [method, pattern, scope] of expected) {
    assert.equal(scopes.split("'" + scope + "'").length - 1, 1, scope)
    assert.equal(scopes.split('"' + scope + '"').length - 1, 1, scope)
    assert.ok(scopes.includes("['" + method + "', /" + pattern + "/, '" + scope + "']"), scope)
  }
  assert.match(client, /await assertDynamicsAdminScope\(endpoint, options.method\)/)
})
