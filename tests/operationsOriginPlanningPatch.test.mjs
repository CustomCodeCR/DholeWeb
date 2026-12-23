import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOriginPlanningPatch, requiresOriginPickupValidation, supportsOriginMaritimeBooking, supportsPersistedOriginMaritimeBooking } from '../src/modules/operations/utils/originPlanningPatch.ts'

const baseline = {
  etd: '2026-11-28', eta: '2026-12-03', consolidationReference: 'CNCA-032',
  consolidationId: 'existing-id', consolidationNumber: 32,
  clientPoReference: 'PO-1', invoiceReference: 'INV-1',
}

test('unchanged values never overwrite saved dates or references', () => {
  assert.deepEqual(buildOriginPlanningPatch({ ...baseline }, baseline, 7, 'FCL', true), { expectedVersion: 7 })
})

test('changing one date sends only that date and expected version', () => {
  assert.deepEqual(buildOriginPlanningPatch({ ...baseline, eta: '2026-12-04' }, baseline, 7, 'FCL', true),
    { expectedVersion: 7, eta: '2026-12-04' })
})

test('explicit clear is distinguishable from omitted value', () => {
  assert.deepEqual(buildOriginPlanningPatch({ ...baseline, etd: '' }, baseline, 7, 'FCL', true),
    { expectedVersion: 7, etd: '' })
})

test('LCL selection sends the complete existing consolidation identity and no hidden PO', () => {
  const current = { ...baseline, consolidationReference: 'NEW', consolidationId: 'new-id',
    consolidationNumber: 40, clientPoReference: '' }
  assert.deepEqual(buildOriginPlanningPatch(current, baseline, 9, 'LCL', false),
    { expectedVersion: 9, consolidationReference: 'NEW', consolidationId: 'new-id', consolidationNumber: 40 })
})

test('LTL sends manual consolidation reference without a catalog identity; FCL never changes consolidation', () => {
  const current = { ...baseline, consolidationReference: '  LTL-0040  ', consolidationId: 'new-id', consolidationNumber: 40 }
  assert.deepEqual(buildOriginPlanningPatch(current, baseline, 9, 'LTL', true),
    { expectedVersion: 9, consolidationReference: 'LTL-0040', consolidationId: '', consolidationNumber: null })
  assert.deepEqual(buildOriginPlanningPatch(baseline, baseline, 9, 'LTL', true), { expectedVersion: 9 })
  assert.deepEqual(buildOriginPlanningPatch(current, baseline, 9, 'FCL', true), { expectedVersion: 9 })
})

test('FCL references change independently of planning and consolidation', () => {
  assert.deepEqual(buildOriginPlanningPatch({ ...baseline, invoiceReference: 'INV-2' }, baseline, 11, 'FCL', true),
    { expectedVersion: 11, invoiceReference: 'INV-2' })
})

test('booking references use a narrow patch and do not leak into non-maritime profiles', () => {
  const current = { ...baseline, bookingNumber: 'BK-123', bookingConfirmedDate: '2026-12-01', shippingOrderDate: '2026-11-30' }
  assert.deepEqual(buildOriginPlanningPatch(current, baseline, 12, 'FCL', true),
    { expectedVersion: 12, bookingNumber: 'BK-123', bookingConfirmedDate: '2026-12-01', shippingOrderDate: '2026-11-30' })
  assert.deepEqual(buildOriginPlanningPatch(current, baseline, 12, 'LCL', false),
    { expectedVersion: 12, bookingNumber: 'BK-123', bookingConfirmedDate: '2026-12-01', shippingOrderDate: '2026-11-30' })
  assert.deepEqual(buildOriginPlanningPatch(current, baseline, 12, 'LTL', true), { expectedVersion: 12 })
  assert.deepEqual(buildOriginPlanningPatch(current, current, 12, 'FCL', true), { expectedVersion: 12 })
})

test('maritime booking visibility uses persisted modality and transport, including missing profile response', () => {
  for (const mode of ['FCL', 'LCL']) {
    for (const transport of [undefined, null, '', 'MARITIME', 'SEA', 'OCEAN', ' sea ']) assert.equal(supportsOriginMaritimeBooking(mode, transport), true)
    for (const transport of ['AIR', 'LAND', 'ROAD', 'MULTIMODAL']) assert.equal(supportsOriginMaritimeBooking(mode, transport), false)
  }
  for (const mode of ['FTL', 'LTL', 'AIR', 'MULTIMODAL', undefined]) assert.equal(supportsOriginMaritimeBooking(mode, 'SEA'), false)
})

test('legacy opening without persisted transport still exposes maritime fields', () => {
  assert.equal(supportsPersistedOriginMaritimeBooking('FCL', '{}'), true)
  assert.equal(supportsPersistedOriginMaritimeBooking('LCL', '{"transportType":"SEA"}'), true)
  assert.equal(supportsPersistedOriginMaritimeBooking('FCL', '{"transportType":"AIR"}'), false)
  assert.equal(supportsPersistedOriginMaritimeBooking('FCL', '{'), false)
})

test('shared itinerary selection sends only its identity for both LCL and LTL', () => {
  for (const mode of ['LCL','LTL']) {
    const before = { ...baseline, itineraryId: 'existing-itinerary' }
    const next = { ...before, itineraryId: 'new-itinerary', consolidationReference: 'Canonical schedule' }
    assert.deepEqual(buildOriginPlanningPatch(next, before, 9, mode, true), { expectedVersion: 9, itineraryId: 'new-itinerary' })
    assert.deepEqual(buildOriginPlanningPatch({ ...next, itineraryId: '' }, next, 10, mode, true), { expectedVersion: 10, itineraryId: '' })
  }
})


test('incomplete legacy EXW does not impose pickup on unrelated changes', () => {
  const base = { incoterm: 'EXW', pickupPointsJson: '[]', pickupServiceId: '' }
  assert.equal(requiresOriginPickupValidation({ ...base }, base), false)
  assert.equal(requiresOriginPickupValidation({ ...base, pickupPointsJson: '[{"address":"A"}]' }, base), true)
  assert.equal(requiresOriginPickupValidation({ ...base, pickupServiceId: 'service' }, base), true)
  assert.equal(requiresOriginPickupValidation(base, { ...base, incoterm: 'FOB' }), true)
  assert.equal(requiresOriginPickupValidation({ ...base, incoterm: 'FOB' }, base), false)
})

test('a booking number alone is a progressive save, including explicit clearing', () => {
  for (const mode of ['FCL', 'LCL']) {
    const previous = { ...baseline, bookingNumber: '', bookingConfirmedDate: '', shippingOrderDate: '' }
    const next = { ...previous, bookingNumber: 'BK-123' }
    assert.deepEqual(buildOriginPlanningPatch(next, previous, 15, mode, true), { expectedVersion: 15, bookingNumber: 'BK-123' })
    assert.deepEqual(buildOriginPlanningPatch(previous, next, 16, mode, true), { expectedVersion: 16, bookingNumber: '' })
  }
})
