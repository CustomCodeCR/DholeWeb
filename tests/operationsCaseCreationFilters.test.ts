import assert from 'node:assert/strict'
import test from 'node:test'
import { creationDateRange } from '../src/modules/operations/utils/caseCreationDates.ts'
import { readFileSync } from 'node:fs'

const now = new Date('2026-12-18T05:59:59Z') // December 17 in Costa Rica
const range = (createdFrom: string, createdTo: string) => ({ createdFrom, createdTo })
test('calendar presets use Costa Rica, inclusive days and Monday-start weeks', () => {
  assert.deepEqual(creationDateRange('today', '', '', now), range('2026-12-17', '2026-12-17'))
  assert.deepEqual(creationDateRange('yesterday', '', '', now), range('2026-12-16', '2026-12-16'))
  assert.deepEqual(creationDateRange('week', '', '', now), range('2026-12-14', '2026-12-20'))
  assert.deepEqual(creationDateRange('previousWeek', '', '', now), range('2026-12-07', '2026-12-13'))
  assert.deepEqual(creationDateRange('month', '', '', now), range('2026-12-01', '2026-12-31'))
  assert.deepEqual(creationDateRange('previousMonth', '', '', now), range('2026-11-01', '2026-11-30'))
  assert.deepEqual(creationDateRange('last7', '', '', now), range('2026-12-11', '2026-12-17'))
  assert.deepEqual(creationDateRange('last30', '', '', now), range('2026-11-18', '2026-12-17'))
  assert.deepEqual(creationDateRange('specific', '2026-12-01', '', now), range('2026-12-01', '2026-12-01'))
  assert.deepEqual(creationDateRange('range', '2026-11-01', '2026-12-01', now), range('2026-11-01', '2026-12-01'))
  assert.equal(creationDateRange('range', '2026-12-02', '2026-12-01', now), null)
  assert.deepEqual(creationDateRange('', '', '', now), {})
})
test('case list sends server filters and uses cancellable remote picker', () => {
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCasesView.vue', import.meta.url), 'utf8')
  const api = readFileSync(new URL('../src/modules/operations/services/operationsApi.ts', import.meta.url), 'utf8')
  assert.match(view, /crmController\?\.abort\(\)/)
  assert.match(view, /caseCrmAccounts\(clientSearch.value, controller.signal\)/)
  assert.match(view, /single remote-search/)
  assert.match(view, /createdAtUtc.*Fecha de creación[\s\S]*updatedAtUtc.*Actualizado/)
  assert.match(view, /\.\.\.range, createdSort: createdSort.value/)
  for (const key of ['createdFrom', 'createdTo', 'createdSort']) assert.ok(api.includes("params.set('" + key + "'"))
})
