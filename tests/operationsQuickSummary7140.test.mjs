import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { quickSummaryEquipment, latestQuickSummaryEntry } from '../src/modules/operations/utils/caseOverview.ts'
import { formatCaseLastUpdate } from '../src/modules/operations/utils/caseLastUpdate.ts'

test('full loads preserve each planned equipment type and quantity', () => {
  const equipment = [{ quantity: 2, equipmentType: "40' HC" }, { quantity: 1, equipmentName: "20' DV" }]
  assert.equal(quickSummaryEquipment('FCL', equipment), "2 × 40' HC + 1 × 20' DV")
  assert.equal(quickSummaryEquipment('FTL', [{ quantity: 1, equipmentType: '53 ft' }]), '1 × 53 ft')
  for (const modality of ['LCL','LTL','AIR']) assert.equal(quickSummaryEquipment(modality, equipment), null)
  assert.equal(quickSummaryEquipment('FCL', []), 'Por confirmar')
  assert.equal(quickSummaryEquipment('FCL', [{quantity: -1, equipmentType:'DV'}]), 'Por confirmar')
})
test('latest annotation uses the timestamp, not response order; Costa Rica clock', () => {
  const rows = [{ id: '1', date: '2026-12-18T17:00:00Z' },{ id: '2', date: '2026-12-18T18:30:15Z' }]
  const latest = latestQuickSummaryEntry(rows, row => row.date)
  assert.equal(latest.id, '2')
  assert.equal(rows[0].id, '1')
  assert.equal(formatCaseLastUpdate(latest.date), '18/12/2026 12:30:15')
  assert.equal(latestQuickSummaryEntry([], row => row.date), undefined)
})
test('drawer reads only the selected case, gates collaboration, and reconciles without a second endpoint', () => {
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCasesView.vue', import.meta.url), 'utf8')
  assert.match(view, /\['POL', 'POE', 'POD'\]/)
  assert.match(view, /title="Seguimiento operativo"/)
  assert.match(view, /canReadCollaboration.value \? operationsApi.collaboration\(id\)/)
  assert.match(view, /selectedCollaboration.value\?\.caseId === selectedCaseId.value/)
  assert.match(view, /canReadInternalLog \|\| !!latestInternalNote.value/)
  assert.match(view, /v-if="canShowInternalLog"/)
  assert.match(view, /selectedCaseId.value === id && current === detailSequence/)
  assert.match(view, /useOperationsCaseRealtime\(selectedCaseId/)
  assert.match(view, /await Promise.all\(\[load\(\), refreshSelected\(\)\]\)/)
  assert.match(view, /whitespace-pre-wrap break-words/)
  assert.doesNotMatch(view, /operationsApi\.caseInternalNotes\(/)
})
