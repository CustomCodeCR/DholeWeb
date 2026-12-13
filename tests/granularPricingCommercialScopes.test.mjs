import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const catalog = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
const guards = readFileSync(new URL('../src/core/auth/granularPricingRequestScope.ts', import.meta.url), 'utf8')
const blob = readFileSync(new URL('../src/core/api/fetchBlobClient.ts', import.meta.url), 'utf8')
const client = readFileSync(new URL('../src/core/api/callEndpoint.ts', import.meta.url), 'utf8')
test('commercial scope catalog and endpoint guards remain one-to-one', () => {
  const pairs = [["viewMine","dhole.pricing.seller-visibility.view-mine","GET","^\\/api\\/pricing\\/seller-visibility\\/me\\/?$"],["viewMineOptions","dhole.pricing.seller-visibility.view-mine-options","GET","^\\/api\\/pricing\\/seller-visibility\\/me\\/options\\/?$"],["viewAssignmentOptions","dhole.pricing.seller-visibility.view-assignment-options","GET","^\\/api\\/pricing\\/seller-visibility\\/options\\/?$"],["viewAssignments","dhole.pricing.seller-visibility.view-assignments","GET","^\\/api\\/pricing\\/seller-visibility\\/[0-9a-fA-F-]{36}\\/?$"],["editAssignments","dhole.pricing.seller-visibility.edit-assignments","PUT","^\\/api\\/pricing\\/seller-visibility\\/[0-9a-fA-F-]{36}\\/?$"],["viewRequestReport","dhole.pricing.rate-requests.view-report","GET","^\\/api\\/pricing\\/rate-requests\\/all\\/?$"],["exportRequestReport","dhole.pricing.rate-requests.export-report","GET","^\\/api\\/pricing\\/rate-requests\\/export\\.xlsx\\/?$"],["viewOperationalReport","dhole.pricing.rate-requests.view-operational-report","GET","^\\/api\\/pricing\\/rate-requests\\/operational-report\\/?$"],["viewBasicReport","dhole.pricing.quotation-reports.view-basic","GET","^\\/api\\/pricing\\/rates\\/basic-report\\/?$"],["exportBasicReport","dhole.pricing.quotation-reports.export-basic","GET","^\\/api\\/pricing\\/rates\\/basic-report\\.xlsx\\/?$"],["viewCommercialReport","dhole.pricing.quotation-reports.view-commercial","GET","^\\/api\\/pricing\\/rates\\/commercial-report\\/?$"],["exportCommercialReport","dhole.pricing.quotation-reports.export-commercial","GET","^\\/api\\/pricing\\/rates\\/commercial-report\\.xlsx\\/?$"]]
  for (const [key, scope, verb, pattern] of pairs) {
    assert.equal(catalog.split("'" + scope + "'").length - 1, 1, scope)
    assert.ok(guards.includes("['" + verb + "', /" + pattern + "/, PRICING_SCOPES.granularCommercial." + key + "]"), key)
  }
  assert.match(blob, /await assertGranularPricingRequestScope\(String\(options.method\), endpoint\)/)
  assert.match(client, /await assertGranularPricingRequestScope\(String\(endpoint.method\), finalPath\)/)
})
