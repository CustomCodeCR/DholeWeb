import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolveRequestEquipmentLabel, resolveRequestFclAllocation } from '../src/modules/pricing/utils/requestEquipmentLabel.ts'

const id = 'c2110000-0000-4000-8000-000000000053'
const rows = [{ id, name: 'Etiqueta', value: 'Furgón de prueba', code: 'FTL' }]
test('resolves terrestrial UUID to configured value, including uppercase', () => {
  assert.equal(resolveRequestEquipmentLabel([id.toUpperCase()], rows), 'Furgón de prueba')
})
test('preserves existing labels and uses alternatives for unresolved IDs', () => {
  assert.equal(resolveRequestEquipmentLabel(['40 high-cube'], rows), '40 high-cube')
  assert.equal(resolveRequestEquipmentLabel([id, 'Equipo histórico'], []), 'Equipo histórico')
})
test('never renders unknown UUIDs or malformed labels', () => {
  assert.equal(resolveRequestEquipmentLabel([id, {}, null], []), 'Sin definir')
  assert.equal(resolveRequestEquipmentLabel([id], [{ id, name: id, value: id, code: id }]), 'Sin definir')
  assert.equal(resolveRequestEquipmentLabel([id], [{ id, name: 'Equipo', value: '', code: 'X' }]), 'Equipo')
})
test('dashboard uses shared catalogs and preserves consolidated labels', () => {
  const source = readFileSync(new URL('../src/modules/pricing/components/PricingRateRequestsPanel.vue', import.meta.url), 'utf8')
  assert.match(source, /resolveRequestEquipmentLabel\(/)
  assert.match(source, /pricingCatalogs\.landEquipmentSizes\.value/)
  assert.match(source, /pricingCatalogs\.containerTypes\.value/)
  assert.match(source, /LTL · Consolidado terrestre/)
})

test('mixed FCL request preserves two 40HC and one 20DV, without double counting', () => {
  const containers = [
    { containerTypeCode: '40HC', quantity: 2 },
    { containerTypeCode: '20DV', quantity: 1 },
  ]
  const expected = [{ label: '40HC', quantity: 2 }, { label: '20DV', quantity: 1 }]
  assert.deepEqual(resolveRequestFclAllocation({ containers, equipmentQuantity: 3 }, { fclContainers: containers, equipmentQuantity: 2 }), expected)
  assert.deepEqual(resolveRequestFclAllocation({}, { fclContainers: containers }), expected)
  assert.deepEqual(resolveRequestFclAllocation({ containers: [] }, { fclContainers: containers }), expected)
  assert.equal(expected.reduce((total, row) => total + row.quantity, 0), 3)
})
test('legacy requests without a breakdown and invalid allocations do not invent equipment', () => {
  assert.deepEqual(resolveRequestFclAllocation({ equipmentQuantity: 3 }, { equipmentQuantity: 2 }), [])
  assert.deepEqual(resolveRequestFclAllocation({ containers: [{ containerTypeCode: '40HC', quantity: -1 }] }, {}), [])
})
test('both seller handoff and dashboard use the same FCL allocation resolver', () => {
  const panel = readFileSync(new URL('../src/modules/pricing/components/PricingRateRequestsPanel.vue', import.meta.url), 'utf8')
  const handoff = readFileSync(new URL('../src/modules/pricing/components/PricingSellerHandoffPreview.vue', import.meta.url), 'utf8')
  assert.match(panel, /resolveRequestFclAllocation\(request\.payload\?\.requestContext, request\.payload\?\.form/)
  assert.match(handoff, /resolveRequestFclAllocation\(props\.snapshot\.context, props\.snapshot\.form/)
  assert.match(handoff, /fclAllocation\.reduce/)
})
