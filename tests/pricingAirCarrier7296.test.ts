import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { withoutMaritimeCarrier } from '../src/modules/pricing/utils/airCarrierPayload.ts'

for (const shipmentMode of ['Air', 'AirConsol', 'Fcl', 'Lcl', 'Ftl', 'Ltl']) {
  test(shipmentMode + ': sanitize only maritime fields in save payload', () => {
    for (const carrierId of [null, 'historical-inactive-carrier']) {
      const payload = { shipmentMode, carrierId, carrierName: 'Legacy carrier', carrierCode: 'OLD',
        agentId: 'agent', freeDays: 0, details: [{ id: 'freight', costAmount: 100, saleAmount: 125 }] }
      const original = structuredClone(payload)
      const saved = withoutMaritimeCarrier(payload)
      const isAir = shipmentMode === 'Air' || shipmentMode === 'AirConsol'
      assert.deepEqual(saved, isAir ? { ...payload, carrierId: null, carrierName: null, carrierCode: null } : payload)
      assert.deepEqual(payload, original)
    }
  })
}
test('POST and PUT both apply carrier policy at HTTP boundary', () => {
  const source = readFileSync(new URL('../src/core/services/pricingService.ts', import.meta.url), 'utf8')
  assert.match(source, /Endpoints\.createRate, \{\s*body: withoutMaritimeCarrier\(payload\)/)
  assert.match(source, /Endpoints\.updateRate, \{\s*params: \{ rateId \},\s*body: withoutMaritimeCarrier\(body\)/)
})
