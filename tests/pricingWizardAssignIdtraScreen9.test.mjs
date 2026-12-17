import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const root = new URL('../src/modules/pricing/components/', import.meta.url)
const active = readFileSync(new URL('PricingAlternativeWizardCrystal.vue', root), 'utf8')
const stable = readFileSync(new URL('PricingRateExistingWizardStable.vue', root), 'utf8')
const modal = readFileSync(new URL('PricingAcceptRateModal.vue', root), 'utf8')
const seller = readFileSync(new URL('../src/modules/dashboard/components/SellerRateDecisionModal.vue', import.meta.url), 'utf8')
test('active acceptance reserves only a compatible selected IDTRA, then submits the commercial decision separately', () => {
  const panel = active.slice(active.indexOf('<div v-if="commercialAction === \'accept\'"'), active.indexOf('<div v-if="commercialAction === \'reject\'"'))
  assert.match(panel, /pricing-acceptance-idtra/)
  assert.doesNotMatch(panel, /@update:model-value="linkExistingManualIdtra"/)
  assert.match(panel, /label="Quitar selección"/)
  assert.match(active, /if \(manualIdtraSelection\.value\) await linkExistingManualIdtra\(\)/)
  assert.match(active, /reservePricingIdtra\(identity.option, target, manualReservedIdtra.value \|\| manualLinkRate.value\?\.idtraNumber\)/)
  assert.match(panel, /manualLinkBusy/)
  assert.match(panel, /commercialOtherReferences/)
  assert.doesNotMatch(active, /title="Vincular IDTRA manual existente"/)
})
test('legacy wizard and drawer acceptance reuse the existing DH modal, without standalone assignment', () => {
  assert.match(stable, /component: PricingAcceptRateModal/)
  assert.doesNotMatch(stable, /openAssignIdtra|showAssignIdtra|canAssignIdtra/)
  assert.match(modal, /reservePricingIdtra\(props.rate.id, target, reserved.value \|\| existingIdtra.value\)/)
  assert.match(modal, /historicalIdtra\(props.rate.operationalIdtraOverride \? props.rate.operationalIdtraNumber : props.rate.idtraNumber\)/)
  assert.doesNotMatch(modal, /@update:model-value="reserveIdtra"/)
  assert.match(modal, /label="Quitar selección"/)
  assert.match(modal, /if \(selection\.value\) await reserveIdtra\(\)/)
  assert.doesNotMatch(modal, /idtraNumber:\s*idtraNumber/)
})
test('Sales acceptance sends only the commercial decision and observations', () => {
  assert.match(seller, /observations: isAccept.value/)
  assert.doesNotMatch(seller, /idtraNumber:|pricingIdtraCandidates|linkQuote\(/)
})

test('commercial decisions use distinct scopes independent of operational linkage', () => {
  const scopes = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
  const guard = readFileSync(new URL('../src/core/auth/granularPricingRequestScope.ts', import.meta.url), 'utf8')
  assert.match(scopes, /pricing\.rate\.client-decision/)
  assert.match(scopes, /pricing\.seller-rate\.client-decision/)
  assert.match(guard, /decisionScope && auth.hasScope\(decisionScope\)/)
})
