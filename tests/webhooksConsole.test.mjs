import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('webhooks console route and sidebar share API administration discovery scopes', () => {
  for (const path of ['src/core/router/index.ts', 'src/core/composables/useSidebarItems.ts']) {
    const source = read(path)
    assert.match(source, /integrations\/webhooks/)
    assert.match(source, /integrations\.webhooks\.read/)
    assert.match(source, /requiredAnyScopes: \['integrations\.webhooks\.read', 'integrations\.thirdparty\.manage', 'dynamics\.admin', 'dynamics\.security\.admin'\]/)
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

test('API administrators discover Webhooks without receiving unauthorized data or actions', () => {
  const source = read('src/modules/integrations/views/WebhooksView.vue')
  assert.ok(source.includes("const canRead = computed(() => auth.hasScope('integrations.webhooks.read'))"))
  assert.ok(source.includes("const canManage = computed(() => canRead.value && auth.hasScope('integrations.webhooks.manage'))"))
  assert.ok(source.includes('if (disposed || !canRead.value ||'))
  assert.ok(source.includes('v-if="!canRead"'))
  assert.ok(source.includes('watch(canRead,'))
})

test('the actual DhSidebar in MainLayout renders carrier Webhooks for every discovery scope', () => {
  const source = read('src/shared/components/layouts/MainLayout.vue')
  assert.match(source, /<DhSidebar[\s\S]*?:items="sidebarItems"/)
  const start = source.indexOf('const apiChildren: SidebarItem[] = []')
  const end = source.indexOf('const agentChildren:', start)
  assert.ok(start >= 0 && end > start)
  const block = source.slice(start, end).replace('const apiChildren: SidebarItem[]', 'const apiChildren')
  const render = new Function('canView', 't', 'Globe2', 'Database', 'Ship', 'items', block)
  const scopes = ['integrations.webhooks.read', 'integrations.thirdparty.manage', 'dynamics.admin', 'dynamics.security.admin']
  for (const scope of [...scopes, ...['dhole.gateway.third-party.endpoints.view', 'dhole.gateway.third-party.endpoints.create', 'dhole.gateway.third-party.keys.view'], 'pricing.rate.read', 'integrations.webhooks.manage']) {
    const items = []
    render(value => value === scope, key => key, 'globe', 'database', 'ship', items)
    const api = items.find(item => item.label === 'APIs')
    const webhook = api?.children.find(item => item.path === '/integrations/webhooks')
    assert.equal(Boolean(webhook), scopes.includes(scope), scope)
    if (webhook) assert.equal(webhook.label, 'Webhooks e integraciones de navieras')
    assert.equal(Boolean(api?.children.some(item => item.path === '/integrations/third-party')), ['dhole.gateway.third-party.endpoints.view', 'dhole.gateway.third-party.endpoints.create', 'dhole.gateway.third-party.keys.view'].includes(scope))
    assert.equal(Boolean(api?.children.some(item => item.path === '/dynamics')), scope === 'dynamics.admin' || scope === 'dynamics.security.admin')
  }
})

test('Hapag connectivity uses staff scopes, server state and explicit POST, not browser credentials', () => {
  const source = read('src/modules/integrations/views/WebhooksView.vue')
  for (const value of ["'/carriers/'", "carrierRoot.value + '/status'", "carrierRoot.value + '/test'", 'carrier.value?.configured === true', 'carrier.value?.enabled === true', 'watch(canManage', 'Credenciales de navieras', '@click="testCarrier"']) assert.ok(source.includes(value), value)
  assert.doesNotMatch(source, /X-IBM-Client-Secret|localStorage|sessionStorage/)
})
test('cross repository gate requests raw contents for large manifests without relaxing checks', () => {
  const source = read('scripts/verify_system_version.py')
  assert.match(source, /application\/vnd\.github\.raw\+json/)
  assert.match(source, /manifest\["releaseId"\] == metadata\["releaseId"\]/)
  assert.match(source, /versions\.get\("DholeWeb"\) == version/)
})

test('carrier credentials are write-only with shared DH password fields and optimistic revision', () => {
  const source = read('src/modules/integrations/views/WebhooksView.vue')
  for (const value of ["carrierRoot.value + '/credentials'", "method: 'PUT'", 'expectedRevision: credentialRevision.value', 'type="password"', 'clearCredentials()', 'carrier.value?.keyReady === true', 'credentialsOpen && canManage']) assert.ok(source.includes(value), value)
  assert.doesNotMatch(source, /credentialSecret\.value = (next|carrier)\./)
})

test('all carriers share one DH credential editor and future providers cannot use the Hapag probe', () => {
  const source = read('src/modules/integrations/views/WebhooksView.vue')
  for (const value of ["['maersk', 'Maersk']", "['hapag-lloyd', 'Hapag-Lloyd']", 'validCarrierSlug', 'selectCarrier(customCarrier)', 'customerCodes: customerCodes.value', 'API Key / Consumer Key', 'carrier.value?.supportsProbe === true', 'credentialCustomerCodes.value =']) assert.ok(source.includes(value), value)
})


test('carrier console uses Config master data and separates API credentials, drafts and receipts', () => {
  const source = read('src/modules/integrations/views/WebhooksView.vue')
  for (const value of ["CatalogItemsService.select({ catalogGroupSlug: 'carriers' })", 'DhSelect searchable', 'sectionTabs', "sectionTab === 'credentials'", "sectionTab !== 'credentials'", 'draftProviderOptions', 'provider.value = row?.provider ?? activeCarrier.value', 'catalogSequence++; carrierCatalog.value = []', 'Puedes generar credenciales OAuth 2.0', 'Preparar webhook']) assert.ok(source.includes(value), value)
  assert.doesNotMatch(source, /:items="carrierTabs"/)
})

test('inbound OAuth configuration is separate, scoped, ephemeral and uses DH components', () => {
  const source = read('src/modules/integrations/views/WebhooksView.vue')
  for (const value of ['IssuedWebhookCredentials', 'issueWebhookCredentials', 'toggleWebhook', 'credentialsConfigured', '/api/webhooks/oauth/token', 'issuedWebhook.value = null', 'openWebhookConfig(row)', 'Send Bearer prefix', 'https://dhole-api.customcodecr.com', 'https://api.logisticacastrofallas.com']) assert.ok(source.includes(value), value)
  assert.doesNotMatch(source, /localStorage|sessionStorage/)
})

test('endpoint explorer separates credentials, inbound subscriptions and operation-specific parameters', () => {
  const source = read('src/modules/integrations/views/WebhooksView.vue')
  for (const value of ["key: 'endpoints'", 'point-to-point-routes', 'vessel-schedules', 'visibleEndpoints', 'selectedOperation', 'probeDiagnostic', 'responseFields', 'operation: selectedOperation.value']) assert.ok(source.includes(value), value)
  assert.doesNotMatch(source, /@click="startWebhook"/)
})
