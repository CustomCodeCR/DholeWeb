import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOriginDetailsPatch, hydrateOriginDetails, originFieldGroups, openingEquipmentTypes, sharedOperationalCase, hydrateSharedOriginDetails, originRouteSeed, originShipmentSeed, originShipmentOptions, seedSingleFtlCargoDescription } from '../src/modules/operations/utils/originOperationalFields.ts'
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

test('live Origin applicability, conversions and rebase preserve pending edits', async () => {
  const { originCarrierApplicable, originVolumeEquivalence, originTransitPreview, originFieldsConflict, rebaseOriginFields } = await import('../src/modules/operations/utils/originOperationalFields.ts')
  assert.equal(originCarrierApplicable({transportType:'AIR',shipmentType:'AIR'},'OWN'), false)
  assert.equal(originCarrierApplicable({transportType:'MARITIME',shipmentType:'LCL'},'EXTERNAL'), false)
  assert.equal(originCarrierApplicable({transportType:'MARITIME',shipmentType:'LCL'},'OWN'), true)
  assert.equal(originCarrierApplicable({transportType:'MARITIME',shipmentType:'FCL'}), true)
  assert.deepEqual(originTransitPreview('2026-12-01','2026-12-04'), {state:'CALCULATED',days:3,calendar:true})
  assert.equal(originTransitPreview('2026-12-04','2026-12-01').state,'INVALID')
  assert.equal(originTransitPreview('2026-12-01T12:00:00Z','2026-12-04').state,'INVALID')
  assert.equal(originTransitPreview('2026-12-01T12:00:00Z','2026-12-02T00:00:00Z').days,0.5)
  assert.equal(originTransitPreview('2026-02-30','2026-03-03').state,'INVALID')
  assert.ok(Math.abs(originVolumeEquivalence('1','CBM').cft-35.3146667)<0.00001)
  assert.equal(originVolumeEquivalence('','CBM'),null)
  assert.equal(originFieldsConflict({ pickup: 'old', eta: 'new' }, { pickup: 'old', eta: 'old' }, { pickup: 'new', eta: 'old' }), false)
  assert.equal(originFieldsConflict({ pickup: 'server' }, { pickup: 'old' }, { pickup: 'draft' }), true)
  assert.equal(originFieldsConflict({ pickup: 'same' }, { pickup: 'old' }, { pickup: 'same' }), false)
  assert.deepEqual(rebaseOriginFields({etd:'server',eta:'saved'},{etd:'sent',eta:'sent'},{etd:'sent',eta:'new edit'}),{etd:'server',eta:'new edit'})
})

test('FCL booking request and cutoff facts share canonical fields with explicit offsets', () => {
  const raw = {bookingRequestedDate:'2026-12-08',cutoffSiAt:'2026-12-10T14:00+08:00'}
  const baseline = hydrateSharedOriginDetails(raw)
  const draft = hydrateSharedOriginDetails(raw)
  draft.values.siSentAt = '2026-12-10T12:00+08:00'
  assert.deepEqual(buildOriginDetailsPatch(draft,baseline,fields('FCL'),true),{siSentAt:'2026-12-10T12:00+08:00'})
  assert.ok(fields('LCL').some(f=>f.key==='cutoffSiAt'))
  draft.values.siSentAt='2026-12-10T12:00'
  assert.throws(()=>buildOriginDetailsPatch(draft,baseline,fields('FCL'),true))
})


test('LCL bento groups use shared persisted warehouse and consolidation keys', () => {
  const groups = originFieldGroups('LCL', true, false)
  assert.deepEqual(groups.map(g => g.title), ['Preparación LCL','Coordinación de bodega','Carga recibida y condiciones','Consolidación LCL','Buque y viaje','Documentación LCL','Control de cutoffs'])
  const base = hydrateSharedOriginDetails({ consolidationNumber: 42, warehouseReceivedPackageCount: 7, spaceConfirmed: false })
  const draft = structuredClone(base)
  draft.values.warehouseReceivedPackageCount = '8'
  draft.values.spaceConfirmed = 'true'
  assert.deepEqual(buildOriginDetailsPatch(draft, base, fields('LCL'), false), {warehouseReceivedPackageCount:8,spaceConfirmed:true})
  draft.values.warehouseReceivedPackageCount = '2.5'
  assert.throws(() => buildOriginDetailsPatch(draft, base, fields('LCL'), false))
  assert.ok(!fields('FCL').some(f => f.key === 'warehouseReceivedPackageCount'))
})


test('FTL persists shared road reservations and fixed trailer rows without maritime references', () => {
  const groups = fields('FTL')
  assert.ok(groups.some(f => f.key === 'roadReservationReference'))
  assert.ok(!groups.some(f => f.key === 'hblNumber'))
  const base = hydrateSharedOriginDetails({ equipmentUnits: [{ containerNumber: 'TR-1' }] }, 1)
  const next = structuredClone(base)
  next.values.roadCapacityConfirmed = 'false'
  next.equipment[0].vehiclePlate = 'ABC123'
  const patch = buildOriginDetailsPatch(next, base, groups, false, true)
  assert.equal(patch.roadCapacityConfirmed, false)
  assert.equal(patch.equipment[0].vehiclePlate, 'ABC123')
  assert.equal(patch.equipment[0].containerNumber, 'TR-1')
})

test('LTL reuses road and warehouse fields without maritime or full truck equipment', () => {
  const ltl = fields('LTL')
  const keys = ltl.map(f => f.key)
  for (const key of ['roadCarrier','roadReservationReference','warehouseEntryDate','warehouseReceivedPackageCount','consolidationType','stackable','tracking','roadWaybillNumber']) assert.ok(keys.includes(key), key)
  for (const key of ['hblNumber','departureVessel','estimatedLoadingDate','containerNumber','cargoLengthCm','cargoWidthCm','cargoHeightCm']) assert.ok(!keys.includes(key), key)
  assert.equal(new Set(keys).size, keys.length)
  const base = hydrateOriginDetails({})
  const next = hydrateOriginDetails({ roadItinerary: 'Ruta terrestre', warehouseReceivedPackageCount: 3, stackable: false })
  assert.deepEqual(buildOriginDetailsPatch(next, base, ltl, false), { roadItinerary: 'Ruta terrestre', warehouseReceivedPackageCount: 3, stackable: false })
})


test('USA extends each active modality without duplicate or maritime carrier fields', () => {
  for (const mode of ['FCL', 'LCL', 'AIR', 'FTL', 'LTL']) {
    const keys = fields(mode, false, true).map(f => f.key)
    assert.equal(new Set(keys).size, keys.length)
    for (const key of ['tracking', 'proNumber', 'pickupReference', 'actualLocalDeliveryDate', 'roadWaybillNumber']) assert.ok(keys.includes(key), mode + ': ' + key)
    assert.ok(!fields(mode).some(f => f.key === 'proNumber'))
  }
  assert.ok(!originFieldGroups('FCL', false, true, false).flatMap(g => g.fields).some(f => f.key === 'proNumber'))
  const baseline = hydrateSharedOriginDetails({ proNumber: '123', actualLocalDeliveryDate: '2026-12-08' })
  const draft = structuredClone(baseline)
  draft.values.proNumber = '456'
  assert.deepEqual(buildOriginDetailsPatch(draft, baseline, fields('FCL', false, true), true), { proNumber: '456' })
})

test('cutoff calendar preserves foreign wall-clock and explicit offset', async () => {
  const { originInstantLocal, originInstantOffset, originInstantWithLocal, originInstantWithOffset, originInstantOffsetOptions } = await import('../src/modules/operations/utils/originOperationalFields.ts')
  const saved = '2026-12-10T14:00:35+08:00'
  assert.equal(originInstantLocal(saved), '2026-12-10T14:00')
  assert.equal(originInstantOffset(saved), '+08:00')
  assert.equal(originInstantWithLocal(saved, '2026-12-11T15:30'), '2026-12-11T15:30+08:00')
  assert.equal(originInstantWithOffset(saved, '-06:00'), '2026-12-10T14:00:35-06:00')
  assert.equal(originInstantWithLocal(saved, ''), '')
  assert.ok(originInstantOffsetOptions(saved).some(row => row.value === '+08:00'))
})

test('FCL cutoff displays Costa Rica clock and round-trips foreign instants without mutation', async () => {
  const { originCutoffLocal, originCutoffValue } = await import('../src/modules/operations/utils/originOperationalFields.ts')
  const original = '2026-12-10T14:00:35+08:00'
  assert.equal(originCutoffLocal(original), '2026-12-10T00:00')
  assert.equal(originCutoffValue(original, '2026-12-10T00:00'), original)
  assert.equal(originCutoffValue(original, '2026-12-10T01:00'), '2026-12-10T01:00-06:00')
  assert.equal(originCutoffValue(original, ''), '')
})

test('LCL inherits Pricing defaults without dimensions or replacing case facts', async () => {
  const { originLclPricingDefaults } = await import('../src/modules/operations/utils/originOperationalFields.ts')
  for (const key of ['cargoLengthCm','cargoWidthCm','cargoHeightCm','cargoValue','cargoValueCurrency']) assert.ok(!fields('LCL').some(f => f.key === key), key)
  const row = {booking:'B-1',etd:'2026-12-10',carrierId:'carrier-1'}
  assert.deepEqual(originLclPricingDefaults(row,{bookingNumber:'',etd:'',carrier:''},['carrier-1']),{bookingNumber:'B-1',etd:'2026-12-10',carrier:'carrier-1'})
  assert.deepEqual(originLclPricingDefaults(row,{bookingNumber:'B-2',etd:'2026-12-11',carrier:'carrier-2'},[]),{bookingNumber:'B-2',etd:'2026-12-11',carrier:'carrier-2'})
})


test('consolidated modes keep real volume and omit dimensions and air chargeable inputs', () => {
  for (const mode of ['LCL', 'LTL', 'AIRCONSOL']) {
    const keys = fields(mode).map(field => field.key)
    for (const key of ['packageCount', 'volumeValue', 'volumeUnit', 'cargoDescription']) assert.ok(keys.includes(key), mode + ' ' + key)
    for (const key of ['cargoLengthCm', 'cargoWidthCm', 'cargoHeightCm', 'airVolumetricDivisor', 'airChargeableWeightKg', 'airWeightBasis']) assert.ok(!keys.includes(key), mode + ' ' + key)
  }
})

test('single FTL inherits opening description only when unit description is absent', () => {
  const raw = {cargoDescription:'Mercancía de apertura', equipmentUnits:[{containerNumber:'TR-1'}]}
  const base = hydrateSharedOriginDetails(raw, 1)
  const draft = structuredClone(base)
  seedSingleFtlCargoDescription(draft)
  assert.equal(draft.equipment[0].cargoDescription, 'Mercancía de apertura')
  assert.equal(buildOriginDetailsPatch(draft,base,fields('FTL'),false,true).equipment[0].cargoDescription,'Mercancía de apertura')
  draft.equipment[0].cargoDescription = 'Descripción específica'
  seedSingleFtlCargoDescription(draft)
  assert.equal(draft.equipment[0].cargoDescription,'Descripción específica')
  const multiple = hydrateSharedOriginDetails({...raw,equipmentUnits:[{containerNumber:'TR-1'},{containerNumber:'TR-2'}]},2)
  seedSingleFtlCargoDescription(multiple)
  assert.ok(multiple.equipment.every(unit => !unit.cargoDescription))
})

test('every supported origin mode has one visible cutoff group; consolidation fields are unique', () => {
  for (const mode of ['FCL','LCL','FTL','LTL','AIR','AIRCONSOL']) {
    for (const us of [false, true]) {
      const groups = originFieldGroups(mode, false, us)
      const cutoffs = groups.filter(group => /cutoffs/i.test(group.title))
      assert.equal(cutoffs.length, 1, mode)
      assert.ok(cutoffs[0].fields.some(field => field.key === 'cutoffSiAt'))
      const keys = groups.flatMap(group => group.fields.map(field => field.key))
      assert.equal(keys.length, new Set(keys).size, mode)
    }
  }
  for (const mode of ['LCL','LTL','FTL']) {
    const base = hydrateSharedOriginDetails({})
    const draft = hydrateSharedOriginDetails({cargoCutoffAt:'2026-12-20T15:30-06:00',cutoffSiAt:'2026-12-20T12:30-06:00'})
    assert.deepEqual(buildOriginDetailsPatch(draft,base,fields(mode),false), {cargoCutoffAt:'2026-12-20T15:30-06:00',cutoffSiAt:'2026-12-20T12:30-06:00'})
    draft.values.cargoCutoffAt = '2026-12-20'
    assert.throws(() => buildOriginDetailsPatch(draft,base,fields(mode),false))
  }
})

test('progressive shipper add, replace, remove sends only changed participants', () => {
  const base = hydrateOriginDetails({ shippers: ['one'], volumeValue: 12, cargoValue: 100 })
  const draft = structuredClone(base)
  draft.parties.shippers.push('two')
  assert.deepEqual(buildOriginDetailsPatch(draft, base, fields('FCL'), true), { shippers: ['one', 'two'] })
  draft.parties.shippers = ['two']
  assert.deepEqual(buildOriginDetailsPatch(draft, base, fields('FCL'), true), { shippers: ['two'] })
  draft.parties.shippers = []
  assert.deepEqual(buildOriginDetailsPatch(draft, base, fields('FCL'), true), { shippers: [] })
})

test('air aliases use supported selection and never default to maritime LCL', () => {
  assert.deepEqual(originShipmentSeed({shipmentType:'AirConsol'}, 'AIRCONSOL'), {shipmentType:'AIR',transportType:'AIR',carrier:'',agent:''})
  assert.deepEqual(originShipmentSeed({shipmentType:'LCL',transportType:'Air'}, 'LCL'), {shipmentType:'AIR',transportType:'AIR',carrier:'',agent:''})
  assert.deepEqual(originShipmentSeed({shipmentType:'LCL',transportType:'Sea'}, 'LCL'), {shipmentType:'LCL',transportType:'MARITIME',carrier:'',agent:''})
  assert.equal(originShipmentSeed({}, 'airconsol').transportType, 'AIR')
})
