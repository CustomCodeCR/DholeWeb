import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const calendar = readFileSync('src/modules/crm/components/CrmSalesCalendar.vue', 'utf8')
const account = readFileSync('src/modules/crm/components/CrmAccountHub.vue', 'utf8')
const lead = readFileSync('src/modules/crm/views/CrmRecordDetailView.vue', 'utf8')

test('commercial log is a separate read-only activity listing with server side filters', () => {
  assert.match(calendar, /crmList\('activities\/bitacora'/)
  assert.match(calendar, /from, to, page: logPage\.value, pageSize: logPageSize/)
  assert.match(calendar, /type: logType\.value \|\| undefined/)
  assert.match(calendar, /canSeeAllLogOwners\.value && ownerFilter\.value/)
  assert.match(calendar, /view === 'agenda' && \(item\.status === 'Completed'/)
  assert.match(calendar, /Abrir nota y documentos/)
  assert.match(calendar, /<component :is="inlineLogCreation \? 'section' : DhModal"/)
  assert.match(calendar, /<CrmFileDropzone/)
})
test('account and prospect display their own commercial log independently from agenda', () => {
  assert.match(account, /key: 'log' as const/)
  assert.match(account, /CrmSalesCalendar view="log" :account-id/)
  assert.match(account, /scheduledTimeline/)
  assert.match(lead, /key: 'log' as const/)
  assert.match(lead, /CrmSalesCalendar view="log" :lead-id/)
})

test('scoped logs show the existing editor immediately and preserve the global modal', () => {
  assert.match(calendar, /inlineLogCreation = computed\(\(\) => props.view === 'log' && scopedRecord.value && can\('crm.activity.create'\)\)/)
  assert.match(calendar, /watch\(inlineLogCreation, enabled => \{\s*if \(enabled\) openCreation\(\)/)
  assert.match(calendar, /can\('crm.activity.create'\) && !inlineLogCreation/)
  assert.match(calendar, /v-if="inlineLogCreation"[^>]*data-crm-inline-log-actions/)
  assert.match(calendar, /calendarDraft.commit\(\)[\s\S]*?if \(inlineLogCreation.value\) openCreation\(\)/)
  assert.match(calendar, /accountId: props.accountId, leadId: props.leadId/)
  assert.match(calendar, /@submit.prevent="create"/)
  assert.match(calendar, /emit\('changed'\)\s*await load\(\)/)
  assert.match(account, /:key="'account-log:' \+ account.id"/)
  assert.match(lead, /:key="'lead-log:' \+ id"/)
  assert.equal((calendar.match(/id="crm-agenda-create-form"/g) || []).length, 1)
})
