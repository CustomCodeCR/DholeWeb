import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('workflow commands are based on returned capabilities and current versions', () => {
  const view = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  for (const action of ['prepareWorkflow','createItineraryDraft','confirmLegActual','completeDestination','completeDocumentation']) {
    assert.ok(view.includes('operationsApi.' + action))
    assert.ok(api.includes(action + ':'))
  }
  assert.ok(view.includes('action.caseVersion !== current.caseVersion'))
  assert.ok(view.includes('section.canComplete'))
  assert.ok(view.includes('leg.canConfirmActuals'))
  assert.ok(view.includes('entry && entry !== to'))
})
