import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateCargoInsurance, replaceCargoInsuranceNote } from '../src/modules/pricing/services/cargoInsurancePricing.ts'
const settings = { costPercentage: .20, costMinimumAmount: 35, salePercentage: .65, saleMinimumAmount: 95 }
test('reported quote, configured minima, changed amount and percentages', () => {
  assert.deepEqual(calculateCargoInsurance(72258.27, settings), { insuredValue: 72258.27, cost: 144.52, sale: 469.68 })
  assert.deepEqual(calculateCargoInsurance(1000, settings), { insuredValue: 1000, cost: 35, sale: 95 })
  assert.deepEqual(calculateCargoInsurance(20000, settings), { insuredValue: 20000, cost: 40, sale: 130 })
  assert.equal(calculateCargoInsurance(20000, { ...settings, salePercentage: 1 }).sale, 200)
})
test('automatic note replacement is idempotent and preserves manual text', () => {
  const old = 'Seguro de carga · valor FOB USD 10000 · flete USD 500 · valor asegurado 110% USD 11550 · tasa 0.85% · mínimo USD 125'
  let note = replaceCargoInsuranceNote(old + ' · Observación manual · ' + old, 72258.27, settings)
  for (let i = 0; i < 10; i++) assert.equal(replaceCargoInsuranceNote(note, 72258.27, settings), note)
  assert.equal(note.match(/Seguro de carga/g)?.length, 1)
  assert.match(note, /Observación manual/)
  assert.doesNotMatch(note, /110%|flete/)
})
