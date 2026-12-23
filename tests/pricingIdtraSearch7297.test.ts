import test from 'node:test'
import assert from 'node:assert/strict'
import { unresolvedIdtraSearch, pricingIdtraMode } from '../src/modules/pricing/utils/pricingIdtraSearchPolicy.ts'
test('explicit 13107 search cannot accept without a result selection', () => {
  for (const q of ['13107', '999.13107', 'IDTRA999.13107']) {
    assert.equal(unresolvedIdtraSearch(q, '', ''), true)
    assert.equal(unresolvedIdtraSearch(q, 'selected', ''), false)
  }
  assert.equal(unresolvedIdtraSearch('', '', ''), false)
})
test('legacy air LCL airport pair is air, maritime LCL is not', () => {
  assert.equal(pricingIdtraMode({ shipmentMode: 'Lcl', polCode: 'US_MIA_APT', poeCode: 'PA_PTY_APT' }), 'AirConsol')
  assert.equal(pricingIdtraMode({ shipmentMode: 'Lcl', polCode: 'US_MIA_CY', poeCode: 'PA_PTY_CY' }), 'Lcl')
  assert.equal(pricingIdtraMode({ shipmentMode: 'AirConsol' }), 'AirConsol')
  assert.equal(pricingIdtraMode({ shipmentMode: 'Lcl', polCode: 'US_MIA_APT', poeCode: 'PA_PTY_APT', rateDetails: [{ notes: 'LCL PROPIO', costDetailType: 'Freight', chargeBasis: 'PerKg', quantity: 1 }] }), 'Lcl')
})
