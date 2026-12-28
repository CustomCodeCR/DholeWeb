import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { originTimelinePhases, checklistPhaseGroups } from '../src/modules/operations/utils/departmentChecklistGroups.ts'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('origin phases incorporate Cargue rules and retain their identities', () => {
  assert.equal(originTimelinePhases.length, 8)
  assert.ok(originTimelinePhases.find(phase => phase.key === 'preparation').codes.includes('ORIGIN_2027_MEASUREMENTS'))
  assert.ok(originTimelinePhases.find(phase => phase.key === 'documentation').codes.includes('ORIGIN_2027_STUFFING'))
  assert.ok(originTimelinePhases.find(phase => phase.key === 'preparation').codes.includes('ORIGIN_2027_FLIGHT'))
  assert.ok(!originTimelinePhases.some(phase => ['cargo', 'booking'].includes(phase.key)))
  assert.deepEqual(originTimelinePhases.map(p => p.order), originTimelinePhases.map(p => p.order).sort((a,b) => a-b))
  const codes = originTimelinePhases.flatMap(p => p.codes)
  assert.equal(new Set(codes).size, codes.length)
  const groups = checklistPhaseGroups('COORDINACION_ORIGEN', codes.map(code => ({code})))
  assert.deepEqual(groups.map(g => g.key), originTimelinePhases.map(p => p.key))
  assert.equal(groups.flatMap(g => g.rows).length, codes.length)
  assert.doesNotMatch(view, /originTimelinePhases.map|operationsChecklistProgress\(tasks\)/)
  assert.match(view, /stageChecklistGates/)
})
test('summary edits send only team IDs; realtime invalidation compares persisted version', () => {
  assert.match(view, /teams:associatedTeamsDraft.value.map\(\(\{teamId\}\) => \(\{teamId\}\)\)/)
  assert.doesNotMatch(view, /<DhSelect[^>]+label="Operativo responsable"/)
  assert.match(view, /canEditOriginAssignment && editableAssignmentStage/)
  assert.match(view, /snapshot.version !== base \|\| !snapshot.canManage/)
  assert.doesNotMatch(view, /patch.assignmentUserId =/)
})

test('historical equipment detail is read-only, and ordinary editing uses the cargo modal', () => {
  const modal=view.slice(view.indexOf('<DhModal :open="equipmentExtraIndex'),view.indexOf('</DhModal>',view.indexOf('<DhModal :open="equipmentExtraIndex')))
  assert.match(modal,/Peso histórico/)
  assert.doesNotMatch(modal,/DhInput|DhSelect|Aplicar cambios/)
  const cargo=view.slice(view.indexOf('title="Equipos y mercancías"'),view.indexOf('</DhCard>',view.indexOf('title="Equipos y mercancías"')))
  assert.match(cargo,/OperationsCargoDetail.*equipment-catalog/)
})
