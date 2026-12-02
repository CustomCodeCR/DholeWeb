import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOriginDetailsPatch, hydrateOriginDetails, originFieldGroups, openingEquipmentTypes, sharedOperationalCase, hydrateSharedOriginDetails, originRouteSeed, originShipmentSeed, originShipmentOptions } from '../src/modules/operations/utils/originOperationalFields.ts'
const fields = (mode, gcf = false, us = false) => originFieldGroups(mode, gcf, us).flatMap(group => group.fields)
test('fields respect modality and team', () => {
  const fcl = fields('FCL').map(f => f.key), lcl = fields('LCL', true, true).map(f => f.key)
  assert.ok(fcl.includes('estimatedLoadingDate')); assert.ok(!fcl.includes('warehouseEntryDate'))
  assert.ok(lcl.includes('warehouseEntryDate')); assert.ok(!lcl.includes('estimatedLoadingDate'))
  assert.ok(lcl.includes('tracking')); assert.ok(!fcl.includes('tracking'))
})
test('narrow patch preserves false, zero and explicit clear', () => {
  const base = hydrateOriginDetails({ departureVessel: 'Old', imo: true, packageCount: 2 })
  const next = hydrateOriginDetails({ departureVessel: '', imo: false, packageCount: 0 })
  assert.deepEqual(buildOriginDetailsPatch(next, base, fields('FCL'), true), { departureVessel: null, imo: false, packageCount: 0 })
  assert.deepEqual(buildOriginDetailsPatch(base, base, fields('FCL'), true), {})
})
test('equipment must have unique numbers', () => {
  const base = hydrateOriginDetails(null)
  const draft = hydrateOriginDetails({ equipment: [{ containerNumber: 'A' }, { containerNumber: 'a' }] })
  assert.throws(() => buildOriginDetailsPatch(draft, base, fields('FCL'), true))
  assert.deepEqual(buildOriginDetailsPatch(draft, base, fields('LCL'), false), {})
})

test('opening equipment quantity expands to fixed typed rows', () => {
  const types = openingEquipmentTypes([{ equipmentType: '40HC', quantity: 2 }, { equipmentName: '20GP', quantity: 1 }])
  assert.deepEqual(types, ['40HC', '40HC', '20GP'])
  assert.equal(openingEquipmentTypes([{ quantity: 0 }]), null)
  const base = hydrateOriginDetails(null, 3), next = hydrateOriginDetails(null, 3)
  next.equipment[0].containerNumber = 'A'
  assert.equal(buildOriginDetailsPatch(next, base, fields('FCL'), true).equipment.length, 3)
  next.equipment.pop()
  assert.throws(() => buildOriginDetailsPatch(next, base, fields('FCL'), true))
})

test('shared case hydration uses the same quantities and values as other teams', () => {
  const raw = { equipment: [{equipmentType:'40HC',quantity:2}], packageCount: 4, isImo: false, originDetails: { packageCount: 7, imo: true, equipment: [{ containerNumber:'A' }] } }
  const shared = sharedOperationalCase(raw)
  assert.equal(shared.packageCount, 7)
  assert.equal(shared.isImo, true)
  assert.equal(shared.equipment.length, 1)
  assert.equal(shared.originDetails, undefined)
  const draft = hydrateSharedOriginDetails(shared, 2)
  assert.equal(draft.values.packageCount, '7')
  assert.equal(draft.equipment.length, 2)
  assert.equal(draft.equipment[0].containerNumber, 'A')
})

test('legacy route without IDs and UUID-based Incoterm keep the visible case values', () => {
  const data = { pol: 'Chennai, India', poe: 'Puerto Caldera, Costa Rica', pod: 'Alajuela, Costa Rica', incoterm: 'legacy-catalog-uuid' }
  const labels = { pol: data.pol, poe: data.poe, pod: data.pod, incoterm: 'FOB' }
  assert.deepEqual(originRouteSeed(data, labels), { pol: 'saved:pol', poe: 'saved:poe', pod: 'saved:pod', incoterm: 'FOB' })
  assert.equal(originRouteSeed({ ...data, polCatalogId: 'port-id' }, labels).pol, 'port-id')
  assert.equal(originRouteSeed({}, { pol: '', poe: '', pod: '', incoterm: '' }).pol, '')
})

test('transport and shipment use the same supported combinations as Aperturas', () => {
  assert.deepEqual(originShipmentOptions('MARITIME').map(x=>x.value), ['FCL','LCL'])
  assert.deepEqual(originShipmentOptions('ROAD').map(x=>x.value), ['FTL','LTL'])
  assert.deepEqual(originShipmentOptions('AIR').map(x=>x.value), ['AIR'])
  assert.deepEqual(originShipmentSeed({shipmentType:'FCL',transportType:'Marítimo',carrierReference:'MAERSK',agentReference:'RS'},'FCL'), {shipmentType:'FCL',transportType:'MARITIME',carrier:'saved:carrier',agent:'saved:agent'})
})
