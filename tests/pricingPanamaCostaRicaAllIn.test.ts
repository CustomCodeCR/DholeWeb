import test from 'node:test'
import assert from 'node:assert/strict'
import { savedAllInSummary, savedRateUsesAllIn, shouldUseFclPanamaCostaRicaAllIn } from '../src/modules/pricing/utils/pricingPanamaCostaRicaAllIn.ts'
import { readFileSync } from 'node:fs'

const port = (label: string, code = '', countryCode = '') => ({
  label, value: label, code, slug: '', metadataJson: countryCode ? JSON.stringify({ countryCode }) : null,
})
const panama = port('Balboa, Panamá', 'PABLB', 'PA')
const costaRica = port('San José, Costa Rica', 'CRSJO', 'CR')
const honduras = port('Puerto Cortés, Honduras', 'HNPCR', 'HN')
const multimodal = port('Multimodal Vía Panamá', 'MULTIMODAL_VIA_PANAMA')

test('mandatory ALL IN for FCL with a real Panama transshipment route only', () => {
  for (const [modality, shipmentMode] of [['Maritime', 'Fcl'], ['Maritime', 'Lcl'], ['Land', 'Ftl'], ['Land', 'Ltl'], ['Air', 'Air']]) {
    for (const pod of [honduras, costaRica, port('Cartagena, Colombia')]) {
      assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality, shipmentMode, poe: panama, pod }), shipmentMode === 'Fcl')
    }
  }
  assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Maritime', shipmentMode: 'Fcl', poe: port('Caldera', 'CRCAL'), pod: costaRica }), false)
})

test('direct FCL to Caldera, Moín and other destinations remains itemized even with a historical flag', () => {
  for (const poe of [port('Caldera, Costa Rica', 'CRCAL', 'CR'), port('Moín, Costa Rica', 'CRMOB', 'CR'), honduras]) {
    for (const pod of [costaRica, honduras, null]) {
      assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Maritime', shipmentMode: 'Fcl', poe, pod }), false)
      const rate = { useAllInPresentation: true, shipmentMode: 'Fcl', poeCode: poe.code, poeName: poe.label,
        podCode: pod?.code, podName: pod?.label, currencyCode: 'USD', currencyName: 'USD', rateDetails: [] } as unknown as Parameters<typeof savedAllInSummary>[0]
      assert.equal(savedRateUsesAllIn(rate), false)
      assert.equal(savedAllInSummary(rate), null)
    }
  }
})

test('only the country pair activates ALL IN, including the legacy synthetic Panama POE', () => {
  for (const poe of [panama, multimodal]) {
    for (const pod of [panama, null]) {
      assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Multimodal', shipmentMode: 'Fcl', poe, pod }), false)
    }
    assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Maritime', shipmentMode: 'Fcl', poe, pod: costaRica }), true)
  }
  for (const poe of [costaRica, honduras, null, port('Multimodal genérico')]) {
    assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Multimodal', shipmentMode: 'Fcl', poe, pod: costaRica }), false)
  }
  assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Multimodal', shipmentMode: 'Fcl', poe: port('Multimodal Vía Panamá', 'MULTIMODAL_VIA_PANAMA', 'CR'), pod: costaRica }), false)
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
  assert.ok(wizard.includes('v-if="screen09AllIn" label="ALL IN"'))
  const stable = readFileSync(new URL('../src/modules/pricing/components/PricingRateExistingWizardStable.vue', import.meta.url), 'utf8')
  assert.ok(stable.includes('useAllInPresentation: routeAllInPresentation.value'))
  const plugin = readFileSync(new URL('../build/pricingWizardMaritimePanamaFix.ts', import.meta.url), 'utf8')
  assert.ok(plugin.includes('shouldUseFclPanamaCostaRicaAllIn'))
})

test('saved Honduras quote screen 9 groups the canonical commercial amounts and excludes zero-sale internal rows', () => {
  const line = (subtotal: number, tax: number, showOnClientPdf = true, currencyCode = 'USD') =>
    ({ currencyCode, currencyName: currencyCode, commercialSaleSubtotal: subtotal, commercialTaxAmount: tax, showOnClientPdf })
  const rate = { useAllInPresentation: false, shipmentMode: 'Fcl', poeCode: 'PABLB', poeName: 'Balboa, Panamá',
    podCode: 'HNPCR', podName: 'Puerto Cortés, Honduras', currencyCode: 'USD', currencyName: 'USD',
    exchangeRateApplied: 447.41, rateDetails: [line(9000, 0), line(995, 0), line(0, 0, false)] }
  const saved = rate as unknown as Parameters<typeof savedAllInSummary>[0]
  assert.equal(savedRateUsesAllIn(saved), true)
  assert.deepEqual(savedAllInSummary(saved), { currency: 'USD', subtotal: 9995, tax: 0, total: 9995 })
  const mixed = { ...rate, rateDetails: [line(100, 13), line(447.41, 0, true, 'CRC')] }
  assert.deepEqual(savedAllInSummary(mixed as unknown as typeof saved), { currency: 'USD', subtotal: 101, tax: 13, total: 114 })
  assert.equal(savedAllInSummary({ ...mixed, exchangeRateApplied: null } as unknown as typeof saved), null)
  for (const name of ['PricingAlternativeWizardCrystal.vue', 'PricingRateExistingWizardStable.vue']) {
    const source = readFileSync(new URL('../src/modules/pricing/components/' + name, import.meta.url), 'utf8')
    assert.ok(source.includes('data-testid="screen09-all-in"'))
    assert.ok(source.includes('v-show="!screen09AllIn || showAllInInternalLines"'))
    assert.ok(source.includes('savedAllInSummary(editingRate.value)'))
  }
})

test('existing non-FCL flags never activate ALL IN in the commercial view', () => {
  for (const shipmentMode of ['Lcl', 'Ftl', 'Ltl', 'Air', 'AirConsol']) {
    const rate = { useAllInPresentation: true, shipmentMode, poeCode: 'PABLB', poeName: 'Balboa, Panamá',
      podCode: 'CRSJO', podName: 'San José, Costa Rica', currencyCode: 'USD', currencyName: 'USD', rateDetails: [] } as unknown as Parameters<typeof savedAllInSummary>[0]
    assert.equal(savedRateUsesAllIn(rate), false)
    assert.equal(savedAllInSummary(rate), null)
    assert.equal(shouldUseFclPanamaCostaRicaAllIn({ modality: 'Multimodal', shipmentMode, poe: multimodal, pod: costaRica }), false)
  }
})


test('manual ALL IN enables LTL, preserves historical flags and can override the automatic default', () => {
  const line = (amount: number) => ({ currencyCode: 'USD', currencyName: 'USD', commercialSaleSubtotal: amount, commercialTaxAmount: 0, showOnClientPdf: true })
  const rate = { useAllInPresentation: false, manualAllInPresentation: true, shipmentMode: 'Ltl', poeCode: 'CRSJO', poeName: 'San José, Costa Rica', currencyCode: 'USD', currencyName: 'USD', rateDetails: [line(1930), line(476), line(55), line(165)] } as unknown as NonNullable<Parameters<typeof savedAllInSummary>[0]>
  assert.equal(savedRateUsesAllIn(rate), true)
  assert.deepEqual(savedAllInSummary(rate), { currency: 'USD', subtotal: 2626, tax: 0, total: 2626 })
  assert.equal(savedRateUsesAllIn({ ...rate, manualAllInPresentation: false }), false)
  assert.equal(savedRateUsesAllIn({ ...rate, manualAllInPresentation: null, useAllInPresentation: true }), false)
  assert.equal(savedRateUsesAllIn({ ...rate, shipmentMode: 'Fcl', poeCode: 'PABLB', poeName: 'Balboa, Panamá', podCode: 'CRSJO', podName: 'San José, Costa Rica', manualAllInPresentation: false }), false)
  for (const name of ['PricingAlternativeWizardCrystal.vue', 'PricingRateExistingWizardStable.vue']) {
    const source = readFileSync(new URL('../src/modules/pricing/components/' + name, import.meta.url), 'utf8')
    assert.ok(source.includes('Activar ALL IN'))
    assert.ok(source.includes('manualAllInPresentation: form.manualAllInPresentation'))
    assert.ok(source.includes('Configurar ALL IN'))
  }
})
