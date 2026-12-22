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
