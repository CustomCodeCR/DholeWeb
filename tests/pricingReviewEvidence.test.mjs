import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReviewEvidence, warehouseLabel, costDisplay } from '../src/modules/pricing/utils/pricingReviewEvidence.ts'
import { readFileSync } from 'node:fs'
const lineId = 'abcdef12-1234-1234-1234-123456789012'
test('confirmed evidence separates original and actual cost, signed delta, reason and currency', () => {
  const data = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 3,
    rows: [
      { Field: 'cost:' + lineId, Label: 'Costo · Flete', Quoted: 'Moneda registrada 5803', Current: 'Moneda registrada 5850 (diferencia +47; motivo: ajuste por booking)', Status: 'CHANGED' },
      { Field: 'pickupAddress', Label: 'Recolecta', Quoted: null, Current: 'Shanghai', Status: 'CHANGED' },
    ], costs: [{ lineId, CurrencyCode: 'CUR-2026-001', Quantity: 1, ChargeBasis: 'PerContainer', CostDetailType: 'Freight' }] }))
  assert.equal(data.revision, 3)
  assert.equal(data.rows[0].difference, '+47')
  assert.equal(data.rows[0].reason, 'ajuste por booking')
  assert.equal(data.rows[0].quantity, 1)
  assert.equal(costDisplay(data.rows[0].original, data.rows[0].currencyCode, { 'cur-2026-001': 'USD' }), 'USD 5803')
  assert.equal(costDisplay(data.rows[0].difference, data.rows[0].currencyCode, { 'cur-2026-001': 'USD' }), 'USD +47')
  assert.equal(data.rows[1].action, 'Agregar')
})
test('historical summary without exact data is not reconstructed from ambiguous free text', () => {
  assert.equal(parseReviewEvidence(null).structured, false)
  assert.equal(parseReviewEvidence('Cambiar flete a 100').rows.length, 0)
  assert.equal(costDisplay('Moneda registrada 100', '', {}), 'Moneda no identificada 100')
})
test('WHS displays catalog name, not UUID, and preserves ordinary labels', () => {
  assert.equal(warehouseLabel(lineId, { [lineId]: 'WHS Shanghai' }), 'WHS Shanghai')
  assert.equal(warehouseLabel(lineId, {}), 'WHS no identificado')
  assert.equal(warehouseLabel('WHS original', {}), 'WHS original')
  const resume = readFileSync(new URL('../src/modules/pricing/views/PricingRateRequestResumeView.vue', import.meta.url), 'utf8')
  assert.match(resume, /displayChangeValue\(change, 'original'\)/)
  assert.match(resume, /displayChangeValue\(change, 'requested'\)/)
})
