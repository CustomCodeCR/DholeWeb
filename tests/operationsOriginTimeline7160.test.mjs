import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { originTimelinePhases, checklistPhaseGroups } from '../src/modules/operations/utils/departmentChecklistGroups.ts'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('ten origin timeline phases are ordered and use exactly the same distinct checklist rules', () => {
  assert.equal(originTimelinePhases.length, 10)
  assert.deepEqual(originTimelinePhases.map(p => p.order), originTimelinePhases.map(p => p.order).sort((a,b) => a-b))
  const codes = originTimelinePhases.flatMap(p => p.codes)
  assert.equal(new Set(codes).size, codes.length)
  const groups = checklistPhaseGroups('COORDINACION_ORIGEN', codes.map(code => ({code})))
  assert.deepEqual(groups.map(g => g.key), originTimelinePhases.map(p => p.key))
  assert.equal(groups.flatMap(g => g.rows).length, codes.length)
  assert.match(view, /originTimelinePhases.map/)
  assert.match(view, /operationsChecklistProgress\(tasks\)/)
})
test('summary edits send only team IDs; realtime invalidation compares persisted version', () => {
  assert.match(view, /teams:associatedTeamsDraft.value.map\(\(\{teamId\}\) => \(\{teamId\}\)\)/)
  assert.doesNotMatch(view, /<DhSelect[^>]+label="Operativo responsable"/)
  assert.match(view, /canEditOriginAssignment && editableAssignmentStage/)
  assert.match(view, /snapshot.version !== base \|\| !snapshot.canManage/)
  assert.doesNotMatch(view, /patch.assignmentUserId =/)
})

test('equipment modal applies a copy to the parent draft and cancel keeps previously applied edits', async () => {
  const { runInNewContext } = await import('node:vm')
  const { stripTypeScriptTypes } = await import('node:module')
  const ref = value => ({ value })
  const parent = ref({ equipment: [{ containerNumber: 'ABCD123', cargoDescription: 'Original', weightValue: '10' }] })
  const scope = {
    ref, computed: fn => ({ get value() { return fn() } }),
    originDetailsDraft: parent, originEditing: ref(true), generalEditing: ref(false), originPlanningStale: ref(false)
  }
  const start = view.indexOf('const equipmentExtraIndex =')
  const end = view.indexOf('watch(originEditing', start)
  const api = runInNewContext(stripTypeScriptTypes(view.slice(start, end) +
    '\n;({openEquipmentExtra,closeEquipmentExtra,applyEquipmentExtra,equipmentExtraDraft})'), scope)
  api.openEquipmentExtra(0)
  api.equipmentExtraDraft.value.cargoDescription = 'Aplicado'
  assert.equal(parent.value.equipment[0].cargoDescription, 'Original')
  api.applyEquipmentExtra()
  assert.equal(parent.value.equipment[0].cargoDescription, 'Aplicado')
  api.openEquipmentExtra(0)
  api.equipmentExtraDraft.value.cargoDescription = 'Descartado'
  api.closeEquipmentExtra()
  assert.equal(parent.value.equipment[0].cargoDescription, 'Aplicado')
  api.openEquipmentExtra(0)
  api.equipmentExtraDraft.value.weightValue = '-1'
  api.applyEquipmentExtra()
  assert.equal(parent.value.equipment[0].weightValue, '10')
})
