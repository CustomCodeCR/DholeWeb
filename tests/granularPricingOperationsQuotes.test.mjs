import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const catalog = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
const guards = readFileSync(new URL('../src/core/auth/granularPricingRequestScope.ts', import.meta.url), 'utf8')
const client = readFileSync(new URL('../src/core/api/fetchConfig.ts', import.meta.url), 'utf8')
test('three operational quotation endpoints use distinct read scopes', () => {
  for (const scope of ["dhole.pricing.operations-quotes.search","dhole.pricing.operations-quotes.view-consolidations","dhole.pricing.operations-quotes.view-detail"]) assert.ok(catalog.includes(scope), scope)
  for (const gate of ["  ['GET', /^\\/api\\/pricing\\/operations-quotes\\/?$/, PRICING_SCOPES.granularOperationsQuotes.search],","  ['GET', /^\\/api\\/pricing\\/operations-quotes\\/consolidations\\/?$/, PRICING_SCOPES.granularOperationsQuotes.viewConsolidations],","  ['GET', /^\\/api\\/pricing\\/operations-quotes\\/[0-9a-fA-F-]{36}\\/?$/, PRICING_SCOPES.granularOperationsQuotes.viewDetail],"]) assert.ok(guards.includes(gate), gate)
  assert.ok(client.includes("/^\\/api\\/pricing\\/operations-quotes(?:\\/|\\?|$)/i.test(endpoint)"))
})
