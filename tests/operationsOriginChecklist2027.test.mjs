import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checklistPhaseGroups } from '../src/modules/operations/utils/departmentChecklistGroups.ts'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('all four department checklists retain visibility, permissions and progress', () => {
  assert.match(view, /selectedTab.value === 'RESUMEN' \? 'APERTURAS'/)
  for (const code of ['APERTURAS','COORDINACION_ORIGEN','TRANSITO','DOCUMENTACION'])
    assert.match(view, new RegExp(code + ':'))
  assert.match(view, /const showDepartmentChecklist = computed\(\(\) => !!departmentChecklistLabels\[checklistDepartment.value\]\)/)
  assert.match(view, /taskTeam\(task\)\?\.departmentCode === checklistDepartment.value/)
  assert.match(view, /checklistPlans\?\.find\(plan => plan.departmentCode === checklistDepartment.value\)/)
  assert.match(view, /operationsChecklistProgress\(departmentChecklistTasks.value\)/)
  const start = view.indexOf('<DhCard v-if="showDepartmentChecklist"')
  assert.ok(start >= 0)
  const section = view.slice(start,view.indexOf('</DhCard>',start))
  assert.match(section, /v-for="row in group.pageRows"/)
  assert.match(section, /v-if="row.task && canCompleteTask\(row.task\)"/)
  assert.match(section, /@click="completeTask\(row.task\)"/)
  assert.match(section, /departmentChecklistProgress.percent/)
  assert.ok(section.includes("'Prevista'"))
  assert.match(view, /task: null, planned: true as const/)
  assert.match(section, /<details v-for="group in departmentChecklistGroups"/)
  assert.equal(view.split('<DhCard v-if="showDepartmentChecklist"').length,2)
})
test('workflow accordions use full phase progress and independent DH pagination', () => {
  const start = view.indexOf('<DhCard v-if="showDepartmentChecklist"')
  const section = view.slice(start, view.indexOf('</DhCard>', start))
  assert.match(section, /<details v-for="group in departmentChecklistGroups"/)
  assert.match(section, /group.progress.percent/)
  assert.match(section, /group.progress.completed/)
  assert.match(section, /group.plannedCount/)
  assert.match(section, /v-for="filter in departmentChecklistFilters"/)
  assert.match(section, /<DhPagination :page="group.page"/)
  assert.match(section, /row.task.completionSource === 'AUTOMATIC'/)
  assert.doesNotMatch(section, /xl:grid-cols-2/)
  assert.ok(view.includes('watch([checklistDepartment, caseId]'))
  assert.ok(view.includes('watch(departmentChecklistFilter'))
  assert.ok(view.includes('visible.slice((page - 1) * pageSize, page * pageSize)'))
})
test('known rules are ordered and custom or future tasks never disappear or duplicate', () => {
  const rows = [
    { id: '1', code: 'ORIGIN_DEPARTURE' }, { id: '2', code: 'ORIGIN_2027_CONTACT' },
    { id: '3', code: 'ORIGIN_BOOKING' }, { id: '4', code: null },
    { id: '5', code: 'ORIGIN_2027_NOMINATION' }, { id: '6', code: 'FUTURE_RULE' },
    { id: '7', code: 'ORIGIN_BOOKING' },
  ]
  const groups = checklistPhaseGroups('COORDINACION_ORIGEN', rows)
  assert.deepEqual(groups.map(g => g.key), ['preparation', 'booking', 'departure', 'other'])
  assert.deepEqual(groups.flatMap(g => g.rows.map(r => r.id)), ['5','2','3','7','1','4','6'])
  assert.equal(checklistPhaseGroups('APERTURAS', [{ code: 'SERVICE:INSURANCE' }])[0].key, 'services')
  assert.equal(checklistPhaseGroups('TRANSITO', [{ code: 'TRANSIT_2027_ARRIVAL_NOTICE' }])[0].key, 'arrival')
  assert.equal(checklistPhaseGroups('DOCUMENTACION', [{ code: 'DOC_2027_AIR_DRAFT' }])[0].key, 'drafts')
  assert.deepEqual(checklistPhaseGroups('TRANSITO', []), [])
})
test('department checklist is below operational content and keeps legacy tasks without duplicates', () => {
  const panel = view.indexOf('<DhCard v-if="showDepartmentChecklist"')
  const main = view.indexOf('<div v-if="selectedTab === \'RESUMEN\'" class="space-y-4">')
  const docs = view.indexOf('title="Documentos vinculados"')
  const itinerary = view.indexOf('title="Itinerario por tramo"')
  const side = view.indexOf('title="Acceso y responsabilidad"')
  assert.ok(main >= 0 && docs > main && itinerary > docs && side > itinerary && panel > side)
  assert.match(view, /ref="departmentChecklistAnchor"/)
  assert.match(view, /label="Ver checklist de Aperturas" @click="scrollToDepartmentChecklist"/)
  assert.match(view, /label="Ver checklist del departamento" @click="scrollToDepartmentChecklist"/)
  assert.match(view, /currentTasks.value.filter\(task => !visibleChecklistIds.has\(task.id\)\)/)
  assert.match(view, /v-if="!showDepartmentChecklist \|\| otherDepartmentTasks.length"/)
})
