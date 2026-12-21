import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const wizard = readFileSync(new URL('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue', import.meta.url), 'utf8')
const remove = readFileSync(new URL('../build/pricingScreen7RemoveVariableLines.ts', import.meta.url), 'utf8')
const refresh = readFileSync(new URL('../build/pricingWizardScreen7CostChoice.ts', import.meta.url), 'utf8')
test('explicit removal passes the persisted ID to the backend removal reconciliation', () => {
  assert.match(remove, /line\.detailId\) explicitlyRemovedPersistedDetailIds\.value\.add\(line\.detailId\)/)
  assert.match(refresh, /explicitlyRemovedPersistedDetailIds\.value = new Set/)
  assert.match(refresh, /restored\.length !== originals\.length/)
  assert.match(refresh, /removedScreen7LineKeys\.value = \[\]/)
})
test('explicit refresh is not disabled by the saved quote guard', () => {
  assert.match(wizard, /allowCatalogRefreshForSavedQuote = ref\(false\)/)
  assert.match(wizard, /props\.rateId && !allowCatalogRefreshForSavedQuote\.value/)
  assert.match(refresh, /allowCatalogRefreshForSavedQuote\.value = true/)
  assert.match(refresh, /allowCatalogRefreshForSavedQuote\.value = false/)
  assert.doesNotMatch(refresh, /await loadAllApplicableOptionalCosts\(\)/)
})
test('navigating an existing editable quote recalculates only its generated insurance; never appends a charge', () => {
  const start = wizard.indexOf('function syncDeclaredCargoInsuranceOnEdit()')
  const end = wizard.indexOf('function mergeConfiguredOptionalCostsIntoRateLines', start)
  assert.ok(start >= 0 && end > start)
  const execute = new Function('props', 'editingRate', 'hydratingExistingRate', 'form', 'rateLines', 'number',
    'visibleSections', 'calculateCargoInsurance', 'isGeneratedCargoInsurance', 'catalogs',
    'canonicalCurrencyCode', 'displayValue', 'replaceCargoInsuranceNote', 'explicitlyRemovedPersistedDetailIds',
    wizard.slice(start, end) + '\nreturn syncDeclaredCargoInsuranceOnEdit')
  const props = { rateId: 'persisted', viewOnly: false }
  const rate = { value: { status: 'Draft' } }
  const existing = { detailId: 'insurance-1', costDetailType: 'Insurance', included: true, costAmount: 158.97, saleAmount: 675.61, notes: 'generated' }
  const lines = { value: [] as (typeof existing)[] }
  const run = execute(props, rate, { value: false }, { cargoValue: 72258.27, freightCost: 1000 }, lines, Number,
    { value: ['destination_charges'] }, () => ({ cost: 144.52, sale: 469.68 }), () => true,
    { currencies: [{ id: 'usd', code: 'USD' }] }, () => 'USD', () => 'USD', () => 'updated',
    { value: new Set() })
  run()
  assert.equal(lines.value.length, 0, 'view/navigation cannot append a new premium')
  lines.value = [existing]
  run()
  assert.equal(existing.costAmount, 144.52)
  assert.equal(existing.saleAmount, 469.68)
  assert.equal(existing.detailId, 'insurance-1')
  run()
  assert.equal(lines.value.length, 1)
  rate.value.status = 'AcceptedByClient'
  existing.saleAmount = 675.61
  run()
  assert.equal(existing.saleAmount, 675.61, 'accepted quote remains intact')
})
