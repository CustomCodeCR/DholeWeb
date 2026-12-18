import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { departmentStatusLabel, operationsLabel } from '../src/modules/operations/utils/caseOverview.ts'

test('cancelled case status wins over active origin or transit', () => {
  assert.equal(operationsLabel('CANCELLED'), 'Cancelado')
  assert.equal(departmentStatusLabel('COORDINACION_ORIGEN', 'IN_PROGRESS', 'CANCELLED', 'IN_TRANSIT'), 'Cancelado')
  assert.equal(departmentStatusLabel('TRANSITO', 'IN_PROGRESS', 'CANCELLED'), 'Cancelado')
})
test('drawer uses existing confirmation modal, mandatory reason and authorization', () => {
  const source = readFileSync(new URL('../src/modules/operations/views/OperationsCasesView.vue', import.meta.url), 'utf8')
  assert.match(source, /auth\.hasScope\(OPERATIONS_SCOPES\.cases\.cancel\)/)
  assert.match(source, /<DhModal :open="!!cancelTarget"/)
  assert.match(source, /:disabled="!cancelReason\.trim\(\) \|\| cancelBusy/)
  assert.match(source, /operationsApi\.cancelCase\(target\.id, cancelReason\.value\.trim\(\)\)/)
  assert.match(source, /selected\.status !== 'CANCELLED'|selected\.value\.status !== 'CANCELLED'/)
})
