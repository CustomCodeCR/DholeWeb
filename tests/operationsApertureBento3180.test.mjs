import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/modules/operations/views/OperationsManualCreateView.vue', import.meta.url), 'utf8')
test('opening checklist stays beside every wizard step and reads server evidence', () => {
  assert.match(source, /data-testid="aperture-bento-workspace"/)
  assert.match(source, /xl:sticky xl:top-36/)
  assert.match(source, /completeness.value\?\.checklist/)
  assert.doesNotMatch(source, /if \(activeStep.value !== 3 \|\|/)
  assert.match(source, /item.pendingFields.map\(openingFieldLabel\)/)
  assert.match(source, /@click="goToStep\(item.step\)"/)
})
