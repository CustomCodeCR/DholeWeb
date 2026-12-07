import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('webhooks console route and sidebar require the same explicit scope', () => {
  for (const path of ['src/core/router/index.ts', 'src/core/composables/useSidebarItems.ts']) {
    const source = read(path)
    assert.match(source, /integrations\/webhooks/)
    assert.match(source, /integrations\.webhooks\.read/)
  }
})
test('console reads real data using existing DH components and server pagination', () => {
  const source = read('src/modules/integrations/views/WebhooksView.vue')
  for (const value of ['fetchClient<Status>', 'fetchClient<Page<Row>>', 'DhDataTable', 'DhPagination', 'DhTabs', 'DhPageHeader', 'useRealtimeListRefresh', 'document.hidden']) assert.ok(source.includes(value), value)
  for (const value of ['integrations.webhooks.manage', 'DhModal', 'DhInput', "method: 'POST'", "method: 'PUT'", "authMethod: 'oauth2'"]) assert.ok(source.includes(value), value)
})

test('stale privileged sessions refresh actual webhook staff scopes instead of bypassing authorization', () => {
  const source = read('src/core/stores/authStore.ts')
  const check = source.slice(source.indexOf('const webhookStaffNeedsScopeRefresh'), source.indexOf('// Do not rewrite credentials'))
  assert.match(check, /hasRole\('Administrador'\)/)
  assert.match(check, /integrations\.webhooks\.read/)
  assert.match(check, /integrations\.webhooks\.manage/)
  assert.match(check, /scopeRefreshCheckedAccessToken !== accessToken\.value/)
  assert.match(check, /await refreshSession\(\)/)
})
