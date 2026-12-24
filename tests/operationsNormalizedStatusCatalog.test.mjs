import { test } from 'node:test'
import assert from 'node:assert/strict'
import { operationalStatusOptions } from '../src/modules/operations/utils/caseOverview.ts'

test('operational states preserve backend order and stage grouping', () => {
  assert.deepEqual(operationalStatusOptions(['IN_TRANSIT', 'ORIGIN_COORDINATION', 'PENDING'], ['IN_TRANSIT'], [
    { code: 'ORIGIN_COORDINATION', label: 'Coordinación en Origen', stage: 'Origen' },
    { code: 'IN_TRANSIT', label: 'En tránsito', stage: 'Tránsito' },
    { code: 'FIN_BILLING', label: 'Facturación', stage: 'Finanzas' },
  ]), [
    { value: 'ORIGIN_COORDINATION', label: 'Coordinación en Origen', group: 'Origen' },
    { value: 'IN_TRANSIT', label: 'En tránsito', group: 'Tránsito' },
    { value: 'PENDING', label: 'Pendiente', group: 'Estados anteriores' },
  ])
})

test('older API remains filterable without inventing new states', () => {
  assert.deepEqual(operationalStatusOptions(['READY'], ['READY'], []), [
    { value: 'READY', label: 'Listo para iniciar', group: undefined },
  ])
})
