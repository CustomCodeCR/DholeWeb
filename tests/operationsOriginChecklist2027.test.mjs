import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('each department reuses persisted collaboration tasks and authorized actions', () => {
  assert.match(view, /const departmentChecklistTasks = computed/)
  assert.match(view, /selectedTab.value === 'RESUMEN' \? 'APERTURAS'/)
  for (const code of ['APERTURAS','COORDINACION_ORIGEN','TRANSITO','DOCUMENTACION'])
    assert.match(view, new RegExp(code + ':'))
  assert.match(view, /taskTeam\(task\)\?\.departmentCode === checklistDepartment.value/)
  assert.match(view, /operationsChecklistProgress\(departmentChecklistTasks.value\)/)
  const start = view.indexOf('<DhCard v-if="showDepartmentChecklist"')
  assert.ok(start >= 0)
  const section = view.slice(start,view.indexOf('</DhCard>',start))
  assert.match(section, /v-for="task in departmentChecklistTasks"/)
  assert.match(section, /v-if="canCompleteTask\(task\)"/)
  assert.match(section, /@click="completeTask\(task\)"/)
  assert.match(section, /departmentChecklistProgress.percent/)
  assert.match(view, /team.departmentCode === checklistDepartment.value && team.stageIds.length > 0/)
  assert.equal(view.split('<DhCard v-if="showDepartmentChecklist"').length,2)
})
