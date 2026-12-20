import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cargoDocumentKinds,
  cargoDocumentTableRows,
  formatCargoDocumentAmount,
} from '../src/modules/operations/utils/documentCargoSnapshots.ts'

test('data contract covers the 11 documentary kinds and never interprets missing values as zero', () => {
  assert.equal(cargoDocumentKinds.length, 11)
  assert.equal(new Set(cargoDocumentKinds.map((k) => k.value)).size, 11)
  assert.equal(formatCargoDocumentAmount(null), '—')
  assert.equal(formatCargoDocumentAmount(0), '0')
})

test('document projection displays source units, marks and stable composite identity without adding dimensions', () => {
  const detail = {
    line: {
      id: 'same-line',
      equipmentId: 'equipment',
      cabysCode: '0012345678901',
      commercialDescription: 'Carga',
      packageName: 'Caja',
      quantity: 2,
      size: { length: 10, width: 20, height: 30, unit: 'IN' },
    },
    grossKg: 4.5,
    netKg: null,
    volumeCbm: 0.3,
  }
  const shipment = {
    caseId: 'case1',
    idtra: 'IDTRA1',
    country: 'CR',
    equipment: [{ id: 'equipment', number: 'ABC', seal: 'S1', type: '40HC' }],
    lines: [detail],
  }
  const rows = cargoDocumentTableRows({
    shipments: [shipment, { ...shipment, caseId: 'case2', idtra: 'IDTRA2' }],
  })
  assert.equal(rows.length, 2)
  assert.notEqual(rows[0].id, rows[1].id)
  assert.equal(rows[0].equipment, 'ABC · 40HC · S1')
  assert.equal(rows[0].cabys, '0012345678901')
  assert.equal(rows[0].net, '—')
  assert.equal(rows[0].dimensions, '10 × 20 × 30 IN')
  assert.equal(detail.line.size.length, 10)
})
