import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8')
test('Analytics route, active sidebar and visual builder use DH components',()=>{
  assert.match(read('src/core/router/index.ts'), /path: 'analytics',[\s\S]*?requiredScope: 'analytics.dashboard.view'/)
  assert.match(read('src/shared/components/layouts/MainLayout.vue'), /canView\('analytics.dashboard.view'\)[\s\S]*?path: '\/analytics'/)
  const v=read('src/modules/analytics/views/AnalyticsPreviewView.vue')
  for(const c of ['DhPageHeader','DhCard','DhBlockPicker','DhSortable','DhDataTable','DhSelect']) assert.ok(v.includes('<'+c))
  assert.match(v,/application\/dhole-metric/); assert.match(v,/saveWorkspace/); assert.match(v,/useRealtimeListRefresh/)
  assert.doesNotMatch(v,/previewAnalyticsFormula/)
  const api=read('src/modules/analytics/services/analyticsApi.ts')
  assert.match(api,/\/api\/pricing\/rates\/commercial-report/);assert.match(api,/operationsApi.dashboard/);assert.match(api,/crmList/);assert.match(api,/SrmApi.list/)
  for(const l of ['es','en'])assert.ok(JSON.parse(read('src/core/i18n/'+l+'.json')).analyticsBuilder.metrics.pricing_sales_count)
})
test('Analytics monitoring uses Gateway readiness',()=>assert.match(read('src/core/services/monitoringService.ts'),/key: 'analytics',[\s\S]*?url: buildGatewayHealthUrl\('analytics'\),\s*critical: true/))

test('Analytics extends DH sortable for optional resize and preserves advanced relationship controls',()=>{
 const v=read('src/modules/analytics/views/AnalyticsPreviewView.vue')
 const sortable=read('src/shared/components/organisms/DhSortable.vue')
 assert.match(v,/@resize="resizeWidget"/)
 assert.match(v,/duplicateWidget/)
 assert.match(v,/setJoinMode/)
 assert.match(sortable,/resizable\?: boolean/)
 assert.match(sortable,/setPointerCapture/)
 assert.match(sortable,/keyboardResize/)
})

test('Dashboard workbook includes coverage and current authorization',()=>{
 const v=read('src/modules/analytics/views/AnalyticsPreviewView.vue')
 assert.match(v,/function exportDashboardWorkbook/)
 assert.match(v,/if\(!studioAllowed\(w\)\)continue/)
 assert.match(v,/coverageSheet/)
 assert.match(v,/groupsLimited/)
 assert.match(v,/visualResultEligible/)
})
