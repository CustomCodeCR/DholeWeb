import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolveRequestEquipmentLabel } from '../src/modules/pricing/utils/requestEquipmentLabel.ts'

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
