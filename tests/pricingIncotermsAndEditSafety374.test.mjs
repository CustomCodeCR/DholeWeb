import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const file = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const wizard = file('src/modules/pricing/components/PricingAlternativeWizardCrystal.vue')
const stable = file('src/modules/pricing/components/PricingRateExistingWizardStable.vue')

test('Incoterms are modal: maritime and multimodal include all, air and land reject 4 maritime only', () => {
  assert.match(wizard, /isMaritimeOnlyIncoterm\(code\)/)
  assert.match(wizard, /isMaritimeOnlyIncoterm\(selectedIncotermCode\.value\)/)
  assert.match(wizard, /form\.modality === 'Maritime' \|\| form\.modality === 'Multimodal'/)
  assert.match(wizard, /!isMaritimeOnlyIncoterm\(code\)/)
  assert.match(wizard, /props\.rateId && form\.incotermId === item\.id/)
})
test('Commercial direction is compact but manual override and automatic reset remain available', () => {
  assert.match(wizard, /showCommercialOperationControls/)
  assert.match(wizard, /Cambiar operación/)
  assert.match(wizard, /pricingQuoteOperationOverride \? '\(manual\)' : '\(automática\)'/)
  assert.match(wizard, /value: '', label: 'Automático según cliente y ruta'/)
})
test('Term-specific visual explanations do not create or silently remove charges', () => {
  const util = file('src/modules/pricing/utils/pricingIncotermPerspective.ts')
  for (const term of ['EXW','FCA','FAS','FOB','CFR','CIF','CPT','CIP','DAP','DPU','DDP']) {
    assert.match(util, new RegExp('    ' + term + ': \\{ name:'))
  }
  const panel = wizard.slice(wizard.indexOf('data-incoterm-route-panel'), wizard.indexOf('<PricingCrystalMultiSelect', wizard.indexOf('data-incoterm-route-panel')))
  assert.ok(panel.includes('incotermRoute.description'))
  assert.doesNotMatch(panel, /@click|@change|v-model|rateLines|serviceIds|rebuildRateLines/)
  assert.match(wizard, /applyIncotermAutomaticChargeGuard\(\)/)
  assert.match(util, /NEVER use this value to hide\/delete stored RateDetails/)
})
test('Both wizards fail closed when a persisted RateDetail ID is missing from the edit snapshot', () => {
  for(const src of [wizard,stable]) {
    assert.match(src, /const missingPersistedDetailIds = \[\.\.\.originalDetailIds\]/)
    assert.match(src, /if \(missingPersistedDetailIds\.length > 0\) \{/)
    assert.match(src, /const removedExtraDetailIds: string\[\] = \[\]/)
    assert.match(src, /replaceExtraDetails: true/)
    assert.match(src, /expectedRevisionNumber: editingRate\.value\.revisionNumber/)
  }
})
