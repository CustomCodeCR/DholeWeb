import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('origin checklist reuses persisted collaboration tasks and authorized actions', () => {
  assert.match(view, /const originChecklistTasks = computed/)
  assert.match(view, /taskTeam\(task\)\?\.departmentCode === 'COORDINACION_ORIGEN'/)
  assert.match(view, /operationsChecklistProgress\(originChecklistTasks.value\)/)
  const section = view.slice(view.indexOf('title="Checklist de Coordinación de Origen"'), view.indexOf('title="Transferencia a Tránsito"'))
  assert.match(section, /v-for="task in originChecklistTasks"/)
  assert.match(section, /v-if="canCompleteTask\(task\)"/)
  assert.match(section, /@click="completeTask\(task\)"/)
  assert.match(section, /originChecklistProgress.percent/)
})
