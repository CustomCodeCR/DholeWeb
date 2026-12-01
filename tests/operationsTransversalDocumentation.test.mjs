import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('Documentation is not a stage and uses protected upload and registration', () => {
  assert.ok(view.includes("selectedTab !== 'DOCUMENTACION'"))
  assert.ok(view.includes('StorageService.uploadProtectedOperationsDocument(ownerId, documentFile.value)'))
  assert.ok(view.includes('operationsApi.registerDocumentV2(id'))
  assert.ok(view.includes('documentPending.value'))
  assert.ok(view.includes('resetDocumentUpload()'))
})
