import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const catalog = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
const guards = readFileSync(new URL('../src/core/auth/granularPricingRequestScope.ts', import.meta.url), 'utf8')
const view = readFileSync(new URL('../src/modules/pricing/views/PricingRateComparisonView.vue', import.meta.url), 'utf8')
const router = readFileSync(new URL('../src/core/router/index.ts', import.meta.url), 'utf8')
test('comparison scopes and exact endpoint guards', () => {
  for (const scope of ["dhole.pricing.rate-comparisons.view","dhole.pricing.rate-comparisons.view-detail","dhole.pricing.rate-comparisons.create-rate","dhole.pricing.rate-comparisons.dismiss"]) assert.equal(catalog.split("'" + scope + "'").length - 1, 1, scope)
  for (const gate of ["  ['GET', /^\\/api\\/pricing\\/rate-comparisons\\/?$/, PRICING_SCOPES.rateComparisons.view],","  ['GET', /^\\/api\\/pricing\\/rate-comparisons\\/[0-9a-fA-F-]{36}\\/?$/, PRICING_SCOPES.rateComparisons.viewDetail],","  ['POST', /^\\/api\\/pricing\\/rate-comparisons\\/[0-9a-fA-F-]{36}\\/create-rate\\/?$/, PRICING_SCOPES.rateComparisons.createRate],","  ['POST', /^\\/api\\/pricing\\/rate-comparisons\\/[0-9a-fA-F-]{36}\\/dismiss\\/?$/, PRICING_SCOPES.rateComparisons.dismiss],"]) assert.ok(guards.includes(gate), gate)
  assert.ok(view.includes('PRICING_SCOPES.rateComparisons.createRate'))
  assert.ok(view.includes('PRICING_SCOPES.importFclRates.createAsRate'))
  assert.ok(view.includes('PRICING_SCOPES.rateComparisons.dismiss'))
  assert.ok(router.includes('requiredScope: PRICING_SCOPES.rateComparisons.viewDetail'))
})
