import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const scopes = readFileSync(new URL('../src/modules/dynamics/utils/dynamicsAdminScopes.ts', import.meta.url), 'utf8')
const client = readFileSync(new URL('../src/core/api/fetchConfig.ts', import.meta.url), 'utf8')
test('all fifteen administrative saved query and key routes have independent guards', () => {
  const expected = [["GET","^connections\\/[^\\/]+\\/saved-queries\\/?$","dhole.dynamics.saved-queries.view"],["POST","^connections\\/[^\\/]+\\/saved-queries\\/?$","dhole.dynamics.saved-queries.upsert"],["PUT","^connections\\/[^\\/]+\\/saved-queries\\/[^\\/]+\\/enabled\\/?$","dhole.dynamics.saved-queries.set-enabled"],["GET","^connections\\/[^\\/]+\\/integration-keys\\/?$","dhole.dynamics.integration-keys.view"],["POST","^connections\\/[^\\/]+\\/integration-keys\\/?$","dhole.dynamics.integration-keys.create"],["PUT","^connections\\/[^\\/]+\\/integration-keys\\/[^\\/]+\\/access\\/?$","dhole.dynamics.integration-keys.edit-access"],["DELETE","^connections\\/[^\\/]+\\/integration-keys\\/[^\\/]+\\/?$","dhole.dynamics.integration-keys.revoke"],["GET","^connections\\/[^\\/]+\\/crud-keys\\/?$","dhole.dynamics.crud-keys.view"],["POST","^connections\\/[^\\/]+\\/crud-keys\\/?$","dhole.dynamics.crud-keys.create"],["PUT","^connections\\/[^\\/]+\\/crud-keys\\/[^\\/]+\\/rebind\\/?$","dhole.dynamics.crud-keys.rebind"],["DELETE","^connections\\/[^\\/]+\\/crud-keys\\/[^\\/]+\\/?$","dhole.dynamics.crud-keys.revoke"],["GET","^connections\\/[^\\/]+\\/legacy-migration\\/inventory\\/?$","dhole.dynamics.legacy-migration.view-inventory"],["GET","^connections\\/[^\\/]+\\/legacy-migration\\/preview\\/?$","dhole.dynamics.legacy-migration.view-preview"],["GET","^connections\\/[^\\/]+\\/legacy-migration\\/history\\/?$","dhole.dynamics.legacy-migration.view-history"],["POST","^connections\\/[^\\/]+\\/legacy-migration\\/import\\/?$","dhole.dynamics.legacy-migration.import"]]
  for (const [method, pattern, scope] of expected) {
    assert.equal(scopes.split("'" + scope + "'").length - 1, 1, scope)
    assert.equal(scopes.split('"' + scope + '"').length - 1, 1, scope)
    assert.ok(scopes.includes("['" + method + "', /" + pattern + "/, '" + scope + "']"), scope)
  }
  assert.match(client, /await assertDynamicsAdminScope\(endpoint, options.method\)/)
})
