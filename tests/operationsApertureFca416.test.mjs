import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const opening = readFileSync(new URL('../src/modules/operations/views/OperationsManualCreateView.vue', import.meta.url), 'utf8')
test('WHS applies to consolidated cargo and FCA regardless of equipment, including air', () => {
  assert.match(opening, /requiresWarehouse = computed\(\(\) => \['LCL', 'LTL'\]\.includes\(effectiveShipment\.value\)/)
  assert.match(opening, /selectedIncoterm\.value === 'FCA'\)/)
  assert.ok(opening.includes('label="WHS global"'))
  assert.ok(opening.includes('label="Dirección del WHS"'))
  assert.ok(opening.includes('if (requiresWarehouse.value && !(warehouse.value'))
})
test('EXW and inland stops share Pricing location component; contact and window are not opening fields', () => {
  assert.ok(opening.includes('PricingInlandServiceLocation'))
  assert.ok(opening.includes('v-model:locations="form.pickupLocations"'))
  assert.ok(opening.includes('v-model:locations="form.deliveryLocations"'))
  for (const field of ['pickupContact', 'pickupWindow']) {
    assert.ok(!opening.includes('v-model="form.' + field + '"'))
    assert.ok(!opening.includes('!form.value.' + field + '.trim()'))
  }
})

const inland = readFileSync(new URL('../src/modules/pricing/components/PricingInlandServiceLocation.vue', import.meta.url), 'utf8')
test('EXW automatically includes the active pickup catalog ID and requires a physical pickup', () => {
  assert.ok(opening.includes('item.isActive && isPickupService(item)'))
  assert.ok(opening.includes('!pickupServiceSelected.value && pickupCatalogOption.value'))
  assert.ok(opening.includes('new Set([...form.value.services, pickupCatalogOption.value.id])'))
  assert.ok(opening.includes('requiresExwPickup.value && !validPoints(form.value.pickupLocations)'))
  assert.equal((opening.match(/kind="pickup" operational/g) || []).length, 1)
  assert.ok(opening.includes(':single-point="requiresExwPickup"'))
})
test('single-point pickup does not create an extra editor or discard previously saved points', () => {
  assert.ok(inland.includes('props.singlePoint && current.length'))
  assert.ok(inland.includes('!props.singlePoint || !savedPoints.length || editingIndex != null'))
  assert.ok(inland.includes('current.splice(editingIndex.value, 1, nextPoint)'))
})
