import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8')
const opening = read('src/modules/operations/views/OperationsManualCreateView.vue')
const fetchConfig = read('src/core/api/fetchConfig.ts')
test('read-only completeness POST cannot invalidate its own response', () => {
  assert.match(fetchConfig, /method === 'POST' && endpoint.split\('\?'\)\[0\] === '\/api\/operations\/apertures\/drafts\/completeness'/)
  assert.match(opening, /watch\(\[previewFingerprint, editingId, canEdit, retryCompleteness\]/)
  assert.match(opening, /endpoint.startsWith\(\x60\/api\/operations\/cases\/\$\{editingId.value\}\//)
})
test('editable openings add catalog services through versioned commercial command', () => {
  assert.match(opening, /label="Agregar servicio"/)
  assert.match(opening, /operationsApi.addCaseService\(id, \{ idempotencyKey: openingServiceRequestKey/)
  assert.match(opening, /catalogServiceId: item.id, expectedVersion: existingVersion.value/)
  assert.match(opening, /detail.version !== result.version/)
  assert.match(opening, /form.value.services = persisted.services/)
})


test('opening manual checklist uses only active Aperturas tasks and versioned completion', () => {
  assert.match(opening, /team\?\.departmentCode === 'APERTURAS'/)
  assert.match(opening, /snapshot\.stageChecklistGates\?\.some/)
  assert.match(opening, /!task\.automaticTrigger && task\.ruleCode !== 'OPENING_REVIEW'/)
  assert.match(opening, /snapshot\.editableStages\.includes\(task\.caseStageId\)/)
  assert.match(opening, /operationsApi\.completeCollaborationTask\(id, task\.id, \{ expectedVersion: task\.version, completed: task\.status !== 'COMPLETED' \}\)/)
  assert.match(opening, /@click="toggleOpeningTask\(task\)"/)
  assert.match(opening, /useOperationsCaseRealtime\(editingId/)
  assert.match(opening, /await loadOpeningManualChecklist\(\)/)
})
