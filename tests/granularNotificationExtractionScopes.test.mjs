import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(path, 'utf8')
test('notification template actions require independent scopes', () => {
  const list = read('src/modules/notifications/views/NotificationTemplatesView.vue')
  const designer = read('src/modules/notifications/views/NotificationTemplateDesignerView.vue')
  for (const action of ['view','viewDetail','create','edit','setActive','delete'])
    assert.ok(list.includes('NOTIFICATIONS_SCOPES.templates.' + action), action)
  assert.ok(designer.includes('NOTIFICATIONS_SCOPES.templates.create'))
  assert.ok(designer.includes('NOTIFICATIONS_SCOPES.templates.edit'))
  assert.ok(!list.includes('templates.manage'))
  assert.ok(!designer.includes('templates.manage'))
})
test('extraction queue never uses AI cancellation permission for extraction retries', () => {
  const queue = read('src/modules/ai/views/QueueControlCenterView.vue')
  for (const action of ['viewJobs','viewOverview','retryJob'])
    assert.ok(queue.includes('DATA_EXTRACTION_SCOPES.queue.' + action), action)
  assert.ok(queue.includes("source === 'extraction' ? operation !== 'retry' || !canRetryExtraction.value"))
  assert.ok(queue.includes('v-if="canRetryExtraction &&'))
})

test('report UI separates list, detail, PDF, generation and mutations', () => {
  const list = read('src/modules/reports/views/ReportTemplatesView.vue')
  const designer = read('src/modules/reports/views/ReportTemplateDesignerView.vue')
  for (const action of ['view','viewDetail','downloadPreview','create','update','delete'])
    assert.ok(list.includes('REPORTS_SCOPES.templates.' + action), action)
  assert.ok(list.includes('REPORTS_SCOPES.reports.generate'))
  assert.ok(designer.includes('REPORTS_SCOPES.templates.downloadPreview'))
})

test('audit summary, detail and Pricing history require independent grants', () => {
  const view = read('src/modules/auditlogs/views/AuditLogsView.vue')
  const pricing = read('src/modules/pricing/components/PricingRateHistory.vue')
  for (const action of ['view','viewSummary','viewDetail']) assert.ok(view.includes('AUDITLOGS_SCOPES.events.' + action), action)
  assert.ok(view.includes('serial === detailSerial && canDetail.value'))
  assert.ok(pricing.includes('AUDITLOGS_SCOPES.pricingRateHistory.view'))
  assert.ok(pricing.includes("auth.hasScope('pricing.rate.view')"))
})
