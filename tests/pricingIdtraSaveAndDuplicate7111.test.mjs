import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const root = new URL('../src/modules/pricing/', import.meta.url)
const active = readFileSync(new URL('components/PricingAlternativeWizardCrystal.vue', root), 'utf8')
const duplicate = readFileSync(new URL('components/PricingDuplicateRateModal.vue', root), 'utf8')
const lookup = readFileSync(new URL('utils/usePricingIdtraLookup.ts', root), 'utf8')
const change = readFileSync(new URL('utils/operationalIdtraChange.ts', root), 'utf8')
test('saved quote and identical copy share an authorized lookup and reserve only after persistence', () => {
  assert.match(active, /data-testid="pricing-save-idtra-selector"/)
  assert.match(active, /await saveIdtra.reserve\(rateId, chosenIdtra\)/)
  assert.match(duplicate, /await duplicateIdtra.reserve\(duplicatedRateId, chosenIdtra\)/)
  assert.match(lookup, /operationsApi.pricingIdtraCandidates/)
  assert.match(lookup, /operationsApi.linkQuote\(selected.id, rateId, selected.version, false, undefined,/);
  assert.match(lookup, /expectedPreviousCaseId: previousId/);
  assert.match(change, /send\(selected, previous\[0\]\?\.id/)
  assert.match(lookup, /pricing.idtra.search/)
  assert.match(lookup, /pricing.idtra.link/)
  assert.match(lookup, /if \(request !== generation\) return/)
})

test('a single previously saved historical IDTRA does not hide the authorized search and replacement waits for Pricing', () => {
  assert.match(active, /previousIdtra: form\.idtraNumber/)
  assert.doesNotMatch(active, /&& !historicalIdtra\(form\.idtraNumber\)/)
  assert.match(active, /<div v-if="canLinkManualIdtra" data-testid="pricing-acceptance-idtra"/)
  assert.doesNotMatch(lookup, /historicalIdtra\(value.previousIdtra\)/)
  assert.match(lookup, /await PricingService.getRate\(rateId\)/)
  assert.match(change, /updated.operationalIdtraCaseId/);
  assert.match(change, /actual\[0\]\?\.id === target.id/)
})


test('P9 manages multiple confirmed and pending IDTRAs in one section', () => {
  const view = active.slice(active.indexOf('v-else-if="step === 9 && viewOnly && editingRate"'))
  assert.equal([...view.matchAll(/title="IDTRAs vinculados"/g)].length, 1)
  assert.doesNotMatch(view, /label="IDTRA vinculado"|persistedIdtraCurrent.length > 1/)
  assert.match(view, /savePersistedIdtra\(persistedIdtraChosen\)/)
  assert.match(view, /savePersistedIdtra\(linkedCase, true\)/)
  assert.match(view, /verifyPersistedIdtra\(reference\)/)
  assert.match(active, /await operationsApi.changeAcceptedQuoteLink\(target.id, rate.id, target.version, unlink, reconcile\)/)
})
