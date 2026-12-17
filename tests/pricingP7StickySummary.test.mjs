import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const wizard = read('src/modules/pricing/components/PricingAlternativeWizardCrystal.vue')
const css = read('src/assets/responsive-polish.css')
const topbar = read('src/shared/components/organisms/DhTopbar.vue')

test('P7 financial card is outside the descriptive header and before all cost groups', () => {
  const stage = wizard.indexOf('<div v-else-if="step === 7" class="crystal-lines-stage space-y-6">')
  const bar = wizard.indexOf('data-testid="pricing-p7-financial-summary"')
  const heading = wizard.indexOf('class="crystal-lines-header', stage)
  assert.ok(stage >= 0 && stage < bar && bar < heading)
  assert.equal(wizard.match(/data-testid="pricing-p7-financial-summary"/g)?.length, 1)
  const summary = wizard.slice(bar, wizard.indexOf('</div>', bar))
  for (const value of ['totalCostUsd', 'totalSaleBeforeTaxUsd', 'totalUtilityUsd', 'totalMarginPercentage',
    'totalCostCrc', 'totalSaleBeforeTaxCrc', 'totalUtilityCrc', 'totalTaxUsd', 'totalTaxCrc',
    'totalSaleUsd', 'totalSaleCrc']) assert.ok(summary.includes(value), value)
  assert.match(wizard, /\.crystal-lines-header \{[\s\S]*?position: relative;\s*top: auto;/)
})

test('summary wraps within its scrollport and respects the measured topbar offset', () => {
  assert.match(css, /\.crystal-lines-stage > \.crystal-total-card--sticky \{\s*position: sticky;\s*top: var\(--dh-sticky-header-offset, 0\.5rem\);\s*z-index: 20;/)
  assert.match(css, /\.crystal-total-card--sticky \{[^}]*flex-wrap: wrap;[^}]*overflow: visible;/)
  assert.match(css, /\.crystal-total-card--sticky \.crystal-total-card__metric \{[^}]*min-width: 0;[^}]*white-space: normal;/)
  assert.match(css, /:where\(\.overflow-y-auto, \.overflow-auto\)[^{]*\.crystal-total-card--sticky \{\s*top: 0\.5rem;/)
  assert.match(topbar, /getBoundingClientRect\(\)\.height/)
  assert.match(topbar, /new ResizeObserver\(updateStickyHeaderOffset\)/)
  assert.match(topbar, /removeProperty\('--dh-sticky-header-offset'\)/)
})

test('Pricing, Sales and Operations use the same active wizard', () => {
  for (const file of ['PricingOverviewView', 'PricingSellerRateRequestView',
    'PricingRateRequestResumeView', 'PricingOperationsReviewsView']) {
    assert.match(read('src/modules/pricing/views/' + file + '.vue'), /<PricingAlternativeWizardCrystal\b/)
  }
})
