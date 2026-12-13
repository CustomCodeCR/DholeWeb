import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const catalog = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
const guards = readFileSync(new URL('../src/core/auth/granularPricingRequestScope.ts', import.meta.url), 'utf8')
const client = readFileSync(new URL('../src/core/api/fetchConfig.ts', import.meta.url), 'utf8')
test('seven Pricing dashboard and auxiliary endpoints have independent request gates', () => {
  for (const scope of ["dhole.pricing.seller-rates.view-dashboard","dhole.pricing.rate-requests.view-dashboard","dhole.pricing.lcl.view-route-rules","dhole.pricing.lcl.calculate-cargo","dhole.pricing.config.view-catalog","dhole.pricing.config.view-health","dhole.pricing.seller-visibility.view-rate-options"]) assert.ok(catalog.includes(scope), scope)
  for (const gate of ["  ['GET', /^\\/api\\/pricing\\/seller-rates\\/dashboard\\/?$/, PRICING_SCOPES.granularDashboardLookups.sellerRatesDashboard],","  ['GET', /^\\/api\\/pricing\\/rate-requests\\/dashboard\\/?$/, PRICING_SCOPES.granularDashboardLookups.rateRequestsDashboard],","  ['GET', /^\\/api\\/pricing\\/lcl\\/route-rules\\/?$/, PRICING_SCOPES.granularDashboardLookups.lclRouteRules],","  ['POST', /^\\/api\\/pricing\\/lcl\\/calculate-cargo\\/?$/, PRICING_SCOPES.granularDashboardLookups.lclCalculateCargo],","  ['GET', /^\\/api\\/pricing\\/config\\/catalogs\\/[^/?]+\\/?$/, PRICING_SCOPES.granularDashboardLookups.configCatalog],","  ['GET', /^\\/api\\/pricing\\/config\\/health\\/?$/, PRICING_SCOPES.granularDashboardLookups.configHealth],","  ['GET', /^\\/api\\/pricing\\/seller-visibility\\/rate-options\\/?$/, PRICING_SCOPES.granularDashboardLookups.sellerRateOptions],"]) assert.ok(guards.includes(gate), gate)
  assert.ok(client.includes("/^\\/api\\/pricing\\/(?:seller-rates\\/dashboard|rate-requests\\/dashboard|lcl\\/(?:route-rules|calculate-cargo)|config\\/(?:catalogs\\/[^/?]+|health)|seller-visibility\\/rate-options)\\/?(?:\\?|$)/i.test(endpoint)"))
})
