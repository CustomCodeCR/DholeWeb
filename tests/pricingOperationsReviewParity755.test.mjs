import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const operations = read('src/modules/pricing/views/PricingOperationsReviewsView.vue')
const sales = read('src/modules/pricing/views/PricingRateRequestResumeView.vue')
const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
test('both modification views retain the same handoff and quote editor', () => {
  for (const view of [operations, sales]) {
    assert.match(view, /<PricingSellerHandoffPreview/)
    assert.match(view, /<PricingAlternativeWizardCrystal/)
    assert.match(view, /Estado visible para/)
    assert.match(view, /Nadie más puede trabajar esta solicitud mientras esté activa/)
  }
})
test('legacy service requests link to the authorized commercial comparison without fabricating historical evidence or opening an invalid lease', () => {
  assert.match(operations, /:comparison-only="!originalReference"/)
  assert.match(operations, /query: \{ commercialReview: '1' \}/)
  assert.match(operations, /review\?\.serviceCode === 'QUOTE_DISCREPANCY'/)
  assert.match(operations, /requestedFields = computed\(\(\) => new Map\(evidence.value.structured/)
  assert.match(detail, /route.query.commercialReview === '1' \? 'QUO'/)
})
