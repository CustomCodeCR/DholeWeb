import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const source = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('Pricing separates duplicate and margin rejection controls', () => {
  const scopes = source('src/core/auth/scopes.ts')
  for (const action of ["view-dashboard","view-detail","view-revisions","view-report-template","view-usd-crc","view-eur-usd","create-group","view-group","select-group","duplicate","reject-margin","resend-revision","retry-acceptance-email","resend-acceptance-email"]) assert.ok(scopes.includes('dhole.pricing.rates.' + action))
  const list = source('src/modules/pricing/views/PricingRatesView.vue')
  const drawer = source('src/modules/pricing/components/PricingRateDetailDrawer.vue')
  assert.ok(list.includes('PRICING_SCOPES.granularRates.duplicate'))
  assert.ok(drawer.includes('PRICING_SCOPES.granularRates.rejectMargin'))
  assert.ok(drawer.includes('v-if="canRejectMargin"'))
})
