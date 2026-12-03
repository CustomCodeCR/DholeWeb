import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const wizard = readFileSync(new URL('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue', import.meta.url), 'utf8')
const picker = readFileSync(new URL('../src/modules/pricing/components/PricingInlandServiceLocation.vue', import.meta.url), 'utf8')
test('EXW selects the real pickup service and shares its editor with other Incoterms', () => {
  assert.match(wizard, /requiredExwPickupService = computed/)
  assert.match(wizard, /form\.serviceIds\.push\(service\.id\)/)
  assert.match(wizard, /@update:locations="syncExwPickupFromService"/)
  assert.match(wizard, /<div v-if="showFcaWarehouseEditor" class="crystal-soft space-y-4/)
  assert.match(wizard, /const showFcaWarehouseEditor = computed\(\(\) => selectedIncotermCode\.value === 'FCA'\)/)
  assert.doesNotMatch(wizard, /<div v-if="selectedIncotermCode === 'EXW' \|\| selectedIncotermCode === 'FCA'"/)
  assert.match(picker, /const title = computed\(\(\) => isPickup\.value \? 'Ubicación de recolección' : 'Ubicación de entrega'\)/)
})
test('one set of stops feeds legacy EXW and current transport contracts', () => {
  assert.match(wizard, /pickupLocations\.value = legacy/)
  assert.match(wizard, /form\.inlandPickupLocations = inland/)
  assert.match(wizard, /for \(const old of pickupLocations\.value\)/)
  assert.match(wizard, /existing\.cargoCondition \?\?= old\.cargoCondition/)
  assert.match(picker, /!cargoCondition\.value && !props\.optionalCargoCondition/)
})
