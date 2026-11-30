import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../build/pricingFclUnitWeights20261015.ts', import.meta.url), 'utf8')
const special = readFileSync(new URL('../build/pricingPanamaFclOverweight.ts', import.meta.url), 'utf8')
const start = source.indexOf('const fclRegionalOverweight = computed(')
const end = source.indexOf('function fclGroupOverweightUnits(', start)
assert.ok(start >= 0 && end > start)
const runtime = source.slice(start, end).replace('kg: number', 'kg')

function check(poe, pod, mode, kg) {
  const scope = {
    selectedDestination: { value: poe }, selectedPod: { value: pod },
    shipmentModeForApi: { value: mode },
    computed: fn => ({ get value() { return fn() } }),
    displayValue: v => v,
    normalizeCatalogValue: v => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
    kg,
  }
  return vm.runInNewContext(runtime + '\nfclUnitIsOverweight(kg)', scope)
}

test('seller FCL Balboa to Colon Free Zone: 28,000 kg activates overweight', () => {
  assert.equal(check('Balboa, Panamá', 'Colon Free Zone, Panamá', 'Fcl', 28000), true)
  assert.equal(check('Balboa, Panamá', 'Colon Free Zone, Panamá', 'Fcl', 21500), false)
  assert.equal(check('Balboa, Panamá', 'Colon Free Zone, Panamá', 'Fcl', 21501), true)
  assert.equal(check('Balboa, Panamá', 'Colon Free Zone, Panamá', 'Fcl', 15000), false)
})

test('regional rule and separate Panama to Costa Rica rule remain intact', () => {
  assert.equal(check('Moín, Costa Rica', 'San José, Costa Rica', 'Fcl', 22000), true)
  assert.equal(check('Balboa, Panamá', 'San José, Costa Rica', 'Fcl', 28000), false)
  assert.equal(check('Balboa, Panamá', 'Colon Free Zone, Panamá', 'Ftl', 28000), false)
  assert.match(special, /isPanamaOverweightRoute\(\) \? Number\(kg\) > 19000/)
})

test('the same derived flag applies to seller hydration, edits and send', () => {
  assert.match(source, /shipmentModeForApi\.value, fclOverweightUnitCount\.value, form\.overweight/)
  assert.match(source, /if \(selected !== shouldApply\) form\.overweight = shouldApply/)
  assert.match(source, /sellerEquipment\?\.fclContainers/)
  assert.match(source, /unitWeightsKg: fclUnitWeightsFor\(row\.containerTypeId, row\.quantity\)/)
})
