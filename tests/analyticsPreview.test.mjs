import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('Analytics route, active sidebar and visual builder use DH components',()=>{
  assert.match(read('src/core/router/index.ts'), /path: 'analytics',[\s\S]*?requiredScope: 'dhole.analytics.workspace.view'/)
  assert.match(read('src/shared/components/layouts/MainLayout.vue'), /canView\('dhole.analytics.workspace.view'\)[\s\S]*?path: '\/analytics'/)
  const v=read('src/modules/analytics/views/AnalyticsPreviewView.vue')
  for(const c of ['DhPageHeader','DhCard','DhBlockPicker','DhSortable','DhDataTable','DhSelect']) assert.ok(v.includes('<'+c))
  assert.match(v,/application\/dhole-metric/); assert.match(v,/saveWorkspace/); assert.match(v,/useRealtimeListRefresh/)
  assert.doesNotMatch(v,/previewAnalyticsFormula/)
  const api=read('src/modules/analytics/services/analyticsApi.ts')
  assert.match(api,/\/api\/pricing\/rates\/commercial-report/);assert.match(api,/operationsApi.dashboard/);assert.match(api,/crmList/);assert.match(api,/SrmApi.list/)
  for(const l of ['es','en'])assert.ok(JSON.parse(read('src/core/i18n/'+l+'.json')).analyticsBuilder.metrics.pricing_sales_count)
})
test('Analytics monitoring uses Gateway readiness',()=>assert.match(read('src/core/services/monitoringService.ts'),/key: 'analytics',[\s\S]*?url: buildGatewayHealthUrl\('analytics'\),\s*critical: true/))

test('Analytics workspace mutations and Studio catalog/query require separate scopes',()=>{
  const v=read('src/modules/analytics/views/AnalyticsPreviewView.vue')
  for(const value of ["dhole.analytics.workspace.view","dhole.analytics.workspace.save","dhole.analytics.studio.datasets.view","dhole.analytics.studio.query.execute","const canSaveWorkspace=computed","canSaveWorkspace.value&&has('analytics.dashboard.create')","canSaveWorkspace.value&&has('analytics.dashboard.edit')","canSaveWorkspace.value&&has('analytics.dashboard.delete')","if(!canSaveWorkspace.value||saving.value","watch(permissionKey","await openWorkspace()"])assert.ok(v.includes(value),value)
})
