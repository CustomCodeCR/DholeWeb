import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('the Sales handoff hides maritime-only destination and port handling for Air and Land', () => {
  const source = read('src/modules/pricing/components/PricingSellerHandoffPreview.vue')
  assert.match(source, /hasMaritimePod = computed/)
  assert.match(source, /'air', 'airconsol', 'aéreo', 'land', 'terrestre'/)
  assert.match(source, /v-if="hasMaritimePod && finalDestinationName/)
  assert.equal((source.match(/v-if="hasMaritimePod"/g) || []).length, 2)
})
test('legacy service labels are recovered from submitted IDs without using the old quote', () => {
  const source = read('src/modules/pricing/components/PricingSellerHandoffPreview.vue')
  assert.match(source, /snapshot\.form\.serviceIds/)
  assert.match(source, /catalogGroupSlug: 'pricing-services'/)
  assert.match(source, /entry\.id\.toLowerCase\(\) === id\.toLowerCase\(\)/)
  assert.match(source, /generation !== serviceGeneration/)
})
test('modification submit and hydrate normalize Air/Land POD and keep explicit service arrays', () => {
  const source = read('build/pricingSellerModificationWizard.ts')
  assert.match(source, /if \(withoutPod\) requestedForm\.podId = ''/)
  assert.match(source, /podName: withoutPod \? ''/)
  assert.match(source, /if \(!Array\.isArray\(proposal\.serviceIds\)\)/)
  assert.match(source, /workPayload\?\.requestContext\?\.serviceNames/)
  assert.ok((source.match(/includes\(form\.modality\)\) form\.podId = ''/g) || []).length >= 2)
})
