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

test('Actual MainLayout sidebar and command palette include Analytics with its scope', () => {
  const layout = read('src/shared/components/layouts/MainLayout.vue')
  assert.match(layout, /if \(canView\('analytics\.dashboard\.view'\)\) \{\s*items\.push\(\{ label: t\('analyticsPreview\.title'\), path: '\/analytics'/)
  assert.match(layout, /:items="sidebarItems"/)
  assert.match(layout, /for \(const item of sidebarItems\.value\)/)
})
test('Analytics monitoring uses the Gateway readiness route and localized labels', () => {
  const monitor = read('src/core/services/monitoringService.ts')
  assert.match(monitor, /key: 'analytics',[\s\S]*?url: buildGatewayHealthUrl\('analytics'\),\s*critical: true/)
  for (const lang of ['es','en']) assert.ok(JSON.parse(read('src/core/i18n/'+lang+'.json')).monitoring.services.analytics.description)
})
