import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const wizard = readFileSync('src/modules/pricing/components/PricingRateExistingWizardStable.vue', 'utf8')
const acceptanceStart = wizard.indexOf('async function submitCommercialDecision()')
const acceptanceEnd = wizard.indexOf('async function downloadCurrentQuote()', acceptanceStart)
const acceptance = wizard.slice(acceptanceStart, acceptanceEnd)
const panelStart = wizard.indexOf('<div v-if="commercialAction === \'accept\'"')
const panelEnd = wizard.indexOf('<div v-if="editingRate.status === \'QUOVinculada\'"', panelStart)
const panel = wizard.slice(panelStart, panelEnd)

test('legacy acceptance delegates to existing acceptance modal and never sends raw IDTRA', () => {
  assert.ok(acceptanceStart >= 0 && acceptanceEnd > acceptanceStart)
  assert.ok(panelStart >= 0 && panelEnd > panelStart)
  assert.match(wizard, /component: PricingAcceptRateModal/)
  assert.match(acceptance, /status: 'AcceptedByClient'/)
  assert.doesNotMatch(acceptance, /idtraNumber\s*:/)
  assert.doesNotMatch(panel, /v-model="commercialIdtra"|Números IDTRA \(separados/)
  assert.match(panel, /Operations.*crear la apertura|asignar automáticamente el IDTRA/s)
  assert.match(panel, /v-model="commercialOtherReferences"/)
})

test('IDTRA is selected through the authorized lookup and never raw free text', () => {
  assert.doesNotMatch(wizard, /v-model="form\.idtraNumber"/)
  assert.match(wizard, /IDTRA actual \(puede buscar otro expediente compatible si tiene permisos\)/)
  assert.match(wizard, /wizardIdtraIdentifiers/)
})
