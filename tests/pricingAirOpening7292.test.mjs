import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const wizard = readFileSync(new URL('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue', import.meta.url), 'utf8')
test('air LCL persists canonical air, not maritime Lcl', () => {
  assert.ok(wizard.includes("if (form.modality === 'Air') return ['AIR', 'AEREO', 'AÉREO'].includes(value) ? 'Air' : 'AirConsol'"))
  assert.ok(wizard.includes("if (rate.shipmentMode === 'Air' || rate.shipmentMode === 'AirConsol') return 'Air'"))
  assert.ok(wizard.includes("form.shipmentMode = modality === 'Air' ? 'LCL'"))
})
