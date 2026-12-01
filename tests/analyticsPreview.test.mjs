import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('Analytics preview uses protected route and shared DH components', () => {
  assert.match(read('src/core/router/index.ts'), /path: 'analytics',[\s\S]*?requiredScope: 'analytics.dashboard.view'/)
  assert.match(read('src/core/composables/useSidebarItems.ts'), /to: '\/analytics',[\s\S]*?requiredScope: 'analytics.dashboard.view'/)
  const view = read('src/modules/analytics/views/AnalyticsPreviewView.vue')
  for (const c of ['DhPageHeader','DhCard','DhInput','DhButton','DhEmptyState']) assert.ok(view.includes('<'+c))
  assert.match(view,/analytics\.formula\.create/)
  assert.match(view,/response\.sampleData/)
  assert.match(view,/generation/)
  const service = read('src/modules/analytics/services/analyticsApi.ts')
  assert.match(service,/fetchClient/)
  assert.match(service,/\/api\/analytics\/preview\/formula/)
  for (const lang of ['es','en']) assert.ok(JSON.parse(read('src/core/i18n/'+lang+'.json')).analyticsPreview.formulaNote)
})
