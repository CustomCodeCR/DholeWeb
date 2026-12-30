import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const wizard = readFileSync(new URL('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue', import.meta.url), 'utf8')
const overview = readFileSync(new URL('../src/modules/pricing/views/PricingOverviewView.vue', import.meta.url), 'utf8')
test('saved group edit targets the option ID, not the parent or final selection', () => {
  const edit = wizard.slice(wizard.indexOf('async function editSavedAlternative('), wizard.indexOf('function editCurrentRate()'))
  assert.match(edit, /params: \{ rateId \}, query: \{ mode: 'edit' \}/)
  assert.match(edit, /await handleSaveRateClick\(isSavedDraft\.value\)/)
  assert.match(edit, /step.value !== 8/)
  assert.match(edit, /finally \{\s*nextSavedAlternativeId.value = null/)
  assert.doesNotMatch(edit, /selectRateGroup|createRateGroup/)
  assert.match(overview, /:key="rateId \?/)
})
test('only a verified save can switch to another editable option', () => {
  const guard = wizard.slice(wizard.indexOf('function canEditSavedAlternative('), wizard.indexOf('async function editSavedAlternative('))
  assert.match(guard, /!group.selectedRateId \|\| group.selectedRateId === rateId/)
  assert.match(guard, /canUpdateRateStatus.value/)
  const save = wizard.slice(wizard.indexOf('async function saveRate()'), wizard.indexOf('const saveButtonWorking'))
  const update = save.indexOf('await PricingService.updateRate(editingRate.value.id, updatePayload)')
  const verify = save.indexOf('await PricingService.getRate(editingRate.value.id)', update)
  const switchTo = save.indexOf('params: { rateId: nextAlternative }')
  assert.ok(update >= 0 && verify > update && switchTo > verify)
  assert.match(wizard, /@click="editSavedAlternative\(option.rateId\)"/)
  assert.match(wizard, /option.rateId === editingRate.id/)
})
