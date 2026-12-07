import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('closure form uses server readiness, version and both independent scopes', () => {
  const view = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.ok(view.includes('currentClosure.canApproveOperational'))
  assert.ok(view.includes('currentClosure.canApproveFinancial'))
  assert.ok(view.includes('draft.caseVersion === current.caseVersion'))
  assert.ok(view.includes('currentClosure.blockers.length'))
  assert.ok(view.includes('operationsApi.approveClosure'))
  assert.ok(api.includes('/closure/approvals'))
  assert.ok(view.includes('<DhCheckbox'))
  assert.ok(view.includes('<DhModal'))
})
