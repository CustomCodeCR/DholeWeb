import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const cases = readFileSync(new URL('../src/modules/operations/views/OperationsCasesView.vue', import.meta.url), 'utf8')
const scopes = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
const detail = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('global review uses the role grant without requiring personal assignment', () => {
  assert.match(scopes, /editAll: 'operations\.case\.edit-all'/)
  assert.match(cases, /v-if="row.canReview === true"/)
  assert.doesNotMatch(cases, /canReviewAcrossTeams|pendingValidatorIds\?\.includes/)
  assert.match(detail, /canEditGeneral\.value = detail.status !== 'CANCELLED' && tabResponse\.canEditGeneral === true/)
})
