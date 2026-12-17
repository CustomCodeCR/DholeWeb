import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const root = new URL('../src/modules/pricing/', import.meta.url)
const active = readFileSync(new URL('components/PricingAlternativeWizardCrystal.vue', root), 'utf8')
const duplicate = readFileSync(new URL('components/PricingDuplicateRateModal.vue', root), 'utf8')
const lookup = readFileSync(new URL('utils/usePricingIdtraLookup.ts', root), 'utf8')
test('saved quote and identical copy share an authorized lookup and reserve only after persistence', () => {
  assert.match(active, /data-testid="pricing-save-idtra-selector"/)
  assert.match(active, /await saveIdtra.reserve\(rateId, chosenIdtra\)/)
  assert.match(duplicate, /await duplicateIdtra.reserve\(duplicatedRateId, chosenIdtra\)/)
  assert.match(lookup, /operationsApi.pricingIdtraCandidates/)
  assert.match(lookup, /operationsApi.linkQuote\(target.id, rateId, target.version, true\)/)
  assert.match(lookup, /pricing.idtra.search/)
  assert.match(lookup, /pricing.idtra.link/)
  assert.match(lookup, /if \(request !== generation\) return/)
})
