import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('P6/P7 wizard requests read-only alternatives without changing saved operational conditions', () => {
  for (const file of ['build/pricingFtlLandCostsFix.ts', 'build/pricingWizardBundleOnlyFinal.ts']) {
    const code = read(file)
    assert.match(code, /compareHaulageAlternatives: .*costShipmentModeForApi\(\) === 'Fcl'/)
    assert.match(code, /operationalConditions: quotationOperationalConditions\(\).join\(','\)/)
    assert.match(code, /bundle.applicable/)
  }
  const comparison = read('build/pricingWizardHaulageComparison20261008.ts')
  assert.match(comparison, /dholeHaulageOptionalAssociation\(cost\) === mode/)
  assert.match(comparison, /dholeHaulageOtherConditionsMatch\(cost\)/)
  assert.match(comparison, /line.included = Boolean\(selected && applicable\)/)
  assert.match(comparison, /new Map\(/)
  assert.match(read('src/core/services/pricingService.ts'), /compareHaulageAlternatives\?: boolean/)
})

import { inlandFullRateUnits } from '../src/modules/pricing/utils/pricingHaulageCosts.ts'
test('MAERSK Caldera full Inland variants charge each container exactly once', () => {
  for (const [destination, regularCost, heavyCost] of [['GAM', 505, 590], ['Cartago', 590, 690]] as const) {
    const standard = { id: 'normal', name: 'Inland Caldera a ' + destination + ' (Naviera)', chargeBasis: 'PerContainer', operationalConditions: ['CarrierHaulage'], cost: regularCost }
    const heavy = { id: 'heavy', name: standard.name + ' con Sobrepeso', chargeBasis: 'PerContainer', operationalConditions: ['CarrierHaulage', 'Overweight'], cost: heavyCost }
    const surcharge = { id: 'extra', name: 'Sobrepeso 3 ejes', chargeBasis: 'PerContainer', operationalConditions: ['Overweight'] }
    assert.equal(inlandFullRateUnits(standard, [standard, heavy], 2, 1), 1)
    assert.equal(inlandFullRateUnits(heavy, [standard, heavy], 2, 1), 1)
    assert.equal(inlandFullRateUnits(standard, [standard, heavy], 2, 2), 0)
    assert.equal(inlandFullRateUnits(heavy, [standard, heavy], 2, 2), 2)
    assert.equal(inlandFullRateUnits(standard, [standard], 2, 1), undefined)
    assert.equal(inlandFullRateUnits(surcharge, [standard, heavy, surcharge], 2, 1), undefined)
  }
})
