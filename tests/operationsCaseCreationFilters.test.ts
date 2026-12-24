import assert from 'node:assert/strict'
import test from 'node:test'
import { caseDateRanges, creationDateRange } from '../src/modules/operations/utils/caseCreationDates.ts'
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
  assert.match(view, /:model-value="accountIds"[^\n]*remote-search/)
  assert.doesNotMatch(view, /single remote-search/)
  assert.match(view, /accountIds: accountIds.value/)
  assert.match(view, /selectClients\(\[\]\)/)
  assert.match(view, /updatedSort: updatedSort.value/)
  assert.match(view, /createdAtUtc.*Fecha de creación[\s\S]*updatedAtUtc.*Actualizado/)
  assert.match(view, /\.\.\.range, createdSort: createdSort.value/)
  for (const key of ['createdFrom', 'createdTo', 'createdSort', 'updatedFrom', 'updatedTo', 'updatedSort', 'accountIds']) assert.ok(api.includes("params.set('" + key + "'"))
})

test('independent open-ended ranges and invalid bounds', () => {
  assert.deepEqual(caseDateRanges('2026-12-01', '', '', '2026-12-18'),
    { createdFrom:'2026-12-01', createdTo:undefined, updatedFrom:undefined, updatedTo:'2026-12-18' })
  assert.equal(caseDateRanges('2026-12-19', '2026-12-18', '', ''), null)
  assert.equal(caseDateRanges('', '', '2026-12-19', '2026-12-18'), null)
  assert.deepEqual(caseDateRanges('', '', '', ''), {createdFrom:undefined, createdTo:undefined, updatedFrom:undefined, updatedTo:undefined})
})


test('ETD/ETA are independent date-only ranges and do not shift by timezone', async () => {
  const { scheduleDateRanges, formatScheduleDate } = await import('../src/modules/operations/utils/caseCreationDates.ts')
  assert.deepEqual(scheduleDateRanges('2027-01-01', '', '', '2027-01-31'), {
    etdFrom: '2027-01-01', etdTo: undefined, etaFrom: undefined, etaTo: '2027-01-31'
  })
  assert.equal(scheduleDateRanges('2027-01-02', '2027-01-01', '', ''), null)
  assert.equal(scheduleDateRanges('', '', '2027-01-02', '2027-01-01'), null)
  assert.equal(formatScheduleDate('2027-01-01'), '01/01/2027')
  assert.equal(formatScheduleDate(null), 'Por definir')
  assert.equal(formatScheduleDate(undefined), 'Por definir')
  assert.equal(formatScheduleDate(''), 'Por definir')
  assert.equal(formatScheduleDate('2027-01-01T00:00:00Z'), 'Por definir')
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCasesView.vue', import.meta.url), 'utf8')
  const api = readFileSync(new URL('../src/modules/operations/services/operationsApi.ts', import.meta.url), 'utf8')
  for (const key of ['etdFrom', 'etdTo', 'etdSort', 'etaFrom', 'etaTo', 'etaSort'])
    assert.ok(api.includes("params.set('" + key + "'"))
  for (const key of ['etd', 'eta']) {
    assert.ok(view.includes('#cell-' + key))
    assert.ok(view.includes("key: '" + key + "'"))
  }
  assert.match(view, /refresh: \(\) => \{ if \(filterTimer === undefined\) return load\(true\)/)
})

test('ETD and ETA have distinct clear DH headers, date-only slots and matching filter/sort labels', () => {
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCasesView.vue', import.meta.url), 'utf8')
  for (const [key, label] of [['etd', 'ETD · Salida'], ['eta', 'ETA · Llegada']]) {
    const column = view.split('\n').find(line => line.includes("key: '" + key + "'"))
    assert.ok(column)
    assert.ok(column.includes("label: '" + label + "'"))
    assert.ok(column.includes("width: '9rem'"))
    assert.ok(column.includes(key + 'Sort.value'))
    assert.doesNotMatch(column, /group:/)
    const slot = view.split('\n').find(line => line.includes('#cell-' + key))
    assert.ok(slot?.includes('whitespace-nowrap font-semibold tabular-nums text-[var(--dh-text)]'))
    assert.ok(slot?.includes('formatScheduleDate(row.' + key + ')'))
    assert.ok(view.includes(label + ' estimada'))
    assert.ok(view.includes(label + ' ascendente'))
    assert.ok(view.includes(label + ' descendente'))
    assert.ok(view.includes("else if (key === '" + key + "') selectDateSort(" + key + "Sort.value"))
  }
  for (const key of ['createdAtUtc', 'updatedAtUtc']) {
    assert.ok(view.split('\n').find(line => line.includes("key: '" + key + "'"))?.includes("group: 'Fechas administrativas'"))
  }
})
