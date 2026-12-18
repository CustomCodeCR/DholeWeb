import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue',import.meta.url),'utf8')
const api = readFileSync(new URL('../src/modules/operations/services/operationsApi.ts',import.meta.url),'utf8')
test('special instructions are shown once directly below the case header independently of the selected stage', () => {
  const card = view.indexOf('data-operations-special-instructions')
  assert.ok(card > view.indexOf('</DhPageHeader>'))
  assert.ok(card < view.indexOf('title="Editar expediente IDTRA"'))
  assert.equal(view.match(/data-operations-special-instructions/g).length,1)
  assert.doesNotMatch(view,/summaryDetail = 'instrucciones'/)
  assert.match(view,/Sin instrucciones especiales/)
  assert.match(view,/formatCaseLastUpdate\(instruction.updatedAtUtc\)/)
})
test('instruction mutations use versioned endpoints and server-authorized actions', () => {
  assert.match(view,/instruction.canManage === true/)
  assert.match(view,/editCollaborationInstruction\(id,target.id,\{expectedVersion:target.version,body\}/)
  assert.match(view,/deleteCollaborationInstruction\(id,target.id,target.version\)/)
  assert.match(api,/editCollaborationInstruction:.*'PUT'/)
  assert.match(api,/deleteCollaborationInstruction:.*'DELETE'/)
  assert.match(view,/collaborationRealtimePending/)
})
