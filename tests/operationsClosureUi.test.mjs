import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('IDTRA summary no longer renders or loads the closure panel; backend contract is preserved', () => {
  const view = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.doesNotMatch(view, /Cierre del IDTRA|Validar cierre del IDTRA|currentClosure|closureDraft|operationsApi\.(caseClosure|approveClosure)/i)
  assert.ok(view.includes('summaryLifecycleSteps'))
  assert.ok(view.includes('useOperationsCaseRealtime'))
  assert.ok(api.includes('caseClosure:'))
  assert.ok(api.includes('approveClosure:'))
  assert.ok(api.includes('/closure/approvals'))
})
