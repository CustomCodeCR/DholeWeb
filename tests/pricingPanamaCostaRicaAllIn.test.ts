import test from 'node:test'
import assert from 'node:assert/strict'
import { shouldUseFclPanamaCostaRicaAllIn } from '../src/modules/pricing/utils/pricingPanamaCostaRicaAllIn.ts'
import { readFileSync } from 'node:fs'

const port = (label: string, code = '', countryCode = '') => ({
  label, value: label, code, slug: '', metadataJson: countryCode ? JSON.stringify({ countryCode }) : null,
})
const panama = port('Balboa, Panamá', 'PABLB', 'PA')
const costaRica = port('San José, Costa Rica', 'CRSJO', 'CR')
const honduras = port('Puerto Cortés, Honduras', 'HNPCR', 'HN')
const multimodal = port('Multimodal Vía Panamá', 'MULTIMODAL_VIA_PANAMA')

test('mandatory ALL IN for final POD outside Panama irrespective of modality or shipment mode', () => {
  for (const [modality, shipmentMode] of [['Maritime', 'Fcl'], ['Maritime', 'Lcl'], ['Land', 'Ftl'], ['Land', 'Ltl'], ['Air', 'Air']]) {
    for (const pod of [honduras, costaRica, port('Cartagena, Colombia')]) {
      assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality, shipmentMode, poe: panama, pod }), true)
    }
  }
  assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Maritime', shipmentMode: 'Fcl', poe: port('Caldera', 'CRCAL'), pod: costaRica }), true)
})

test('explicit multimodal is mandatory even when final POD is Panama or not yet assigned', () => {
  assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Multimodal', shipmentMode: 'Fcl', poe: panama, pod: null }), true)
  assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Maritime', shipmentMode: 'Fcl', poe: multimodal, pod: panama }), true)
})

test('direct Panama and unknown POD are not mandatory, country metadata is authoritative', () => {
  for (const pod of [panama, port('Colón', 'PA-CLN'), port('Panamá'), null]) {
    assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Maritime', shipmentMode: 'Fcl', poe: panama, pod }), false)
  }
  assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Maritime', shipmentMode: 'Fcl', poe: panama, pod: port('Panama City, Florida', 'USPFN', 'US') }), true)
})

test('saved MultiQUO assigns ALL IN per route, with destination-neutral badges and stable wizard parity', () => {
  const wizard = readFileSync(new URL('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue', import.meta.url), 'utf8')
  assert.ok(wizard.includes('useAllInPresentation: shouldUseFclPanamaCostaRicaAllIn({'))
  assert.ok(wizard.includes('poe: targetPoe'))
  assert.ok(!wizard.includes('ALL IN · Panamá → Costa Rica'))
  assert.ok(wizard.includes('v-if="editingRate.useAllInPresentation" label="ALL IN"'))
  const stable = readFileSync(new URL('../src/modules/pricing/components/PricingRateExistingWizardStable.vue', import.meta.url), 'utf8')
  assert.ok(stable.includes('useAllInPresentation: routeAllInPresentation.value'))
  const plugin = readFileSync(new URL('../build/pricingWizardMaritimePanamaFix.ts', import.meta.url), 'utf8')
  assert.ok(plugin.includes('shouldUseFclPanamaCostaRicaAllIn'))
})
