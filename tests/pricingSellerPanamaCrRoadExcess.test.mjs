import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const read = name => readFileSync(new URL('../build/' + name, import.meta.url), 'utf8')
const continuation = read('pricingWizardPanamaContinuation.ts')
const hydration = read('pricingSellerPodIntegrity.ts')
const p7 = read('pricingP7Reconcile391.ts')
const overweight = read('pricingPanamaFclOverweight.ts')
const assignment = continuation.split('\n').find(line => line.includes('if (ratePod && !panamaProductionNoSearchActive.value &&'))
assert.ok(assignment)
const statement = assignment.trim().slice(1, -2)
function selectedPod({ request = true, multimodal = false, shipmentMode = 'Fcl', podId = 'sjo' } = {}) {
  const form = { podId }
  runInNewContext(statement, { form, props: { rateRequestId: request ? 'request' : undefined }, ratePod: { id: 'cfz' }, shipmentModeForApi: { value: shipmentMode }, panamaProductionNoSearchActive: { value: multimodal } })
  return form.podId
}
test('seller FCL: imported maritime tariff cannot replace Costa Rica POD even before multimodal detection resolves', () => {
  assert.equal(selectedPod(), 'sjo')
  assert.equal(selectedPod({ multimodal: true }), 'sjo')
  assert.equal(selectedPod({ podId: 'cfz' }), 'cfz')
  assert.equal(selectedPod({ podId: '' }), 'cfz')
  assert.equal(selectedPod({ request: false }), 'cfz')
  assert.equal(selectedPod({ shipmentMode: 'Lcl' }), 'cfz')
})
test('seller route hydration resolves catalog IDs and falls back on legacy payload without inventing POD', () => {
  assert.match(hydration, /const candidates = ids.map/)
  assert.match(hydration, /const matched = candidates.find/)
  assert.match(hydration, /resolveRequestPort\(catalogs.pod, \[typedRoute.podId, routeContext\?\.podId, savedForm\?\.podId\]/)
  assert.match(hydration, /if \(podId\) form.podId = podId/)
})
test('P7 uses the same Panama-CR corridor as the excess rule and preserves the independent road leg', () => {
  assert.match(continuation, /&& isMultimodalViaPanama\(selectedDestination.value\)/)
  assert.doesNotMatch(continuation, /isMultimodalViaPanama\(selectedDestination.value\) \|\| multimodalAllInPresentation.value/)
  assert.match(p7, /if \(shipmentModeForApi.value === 'Fcl'\) return isMultimodalViaPanama\(selectedDestination.value\)/)
  assert.doesNotMatch(p7, /if \(multimodalAllInPresentation.value\) return true/)
  assert.match(p7, /isPanamaCostaRicaGamProductionRoute\(panamaProductionFinalDestination\(\)\)/)
  assert.match(p7, /costAmount: 2140, saleAmount: 2140/)
  assert.match(overweight, /const next = old.filter\(line => line.manual \|\| isPanamaOverweightSupplement\(line\)/)
  assert.match(overweight, /quote.missing.length \|\| quote.charges.length !== 4/)
})

test('Caldera to San Jose is direct; Balboa or synthetic Panama POE with San Jose is multimodal', () => {
  const plugin = read('pricingWizardMaritimePanamaFix.ts')
  const extract = name => {
    const prefix = 'const ' + name + ' = `'
    const start = plugin.indexOf(prefix)
    assert.ok(start >= 0, name)
    return plugin.slice(start + prefix.length, plugin.indexOf('`', start + prefix.length))
  }
  const runtime = [extract('panamaCatalogDetector'), extract('explicitMultimodalDetector'), extract('routeAwareMultimodalDetector')]
    .join('\n').replaceAll(': CatalogItemSelectDto | null | undefined', '')
  const scenario = (poe, pod, modality = 'Maritime') => runInNewContext(runtime + '\nisMultimodalViaPanama(poe)', {
    poe, form: { destinationId: poe.id, podId: pod.id, modality }, shipmentModeForApi: { value: 'Fcl' },
    catalogs: { pod: [pod] }, findById: (items, id) => items.find(item => item.id === id),
    metadata: item => item.metadata, displayValue: item => item.label,
    normalizeCatalogValue: value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
  })
  const caldera = { id: 'caldera', code: 'CRCAL', label: 'Puerto Caldera, Costa Rica', metadata: { countryCode: 'CR' } }
  const sanJose = { id: 'sjo', code: 'CRSJO', label: 'San José, Costa Rica', metadata: { countryCode: 'CR' } }
  const balboa = { id: 'balboa', code: 'PABLB', label: 'Balboa, Panama', metadata: { countryCode: 'PA' } }
  const synthetic = { id: 'synthetic', code: 'MULTIMODAL_VIA_PANAMA', label: 'Multimodal vía Panamá' }
  assert.equal(scenario(caldera, sanJose), false)
  assert.equal(scenario(caldera, sanJose, 'Multimodal'), false)
  assert.equal(scenario(balboa, sanJose), true)
  assert.equal(scenario(balboa, sanJose, 'Multimodal'), true)
  assert.equal(scenario(synthetic, sanJose), true)
  assert.equal(scenario(balboa, balboa), false)
})
