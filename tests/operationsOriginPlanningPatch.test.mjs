import test from 'node:test'
import assert from 'node:assert/strict'
import { applicableOriginCoordinationFields, buildOriginPlanningPatch } from '../src/modules/operations/utils/originPlanningPatch.ts'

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

test('LTL retains reference-only compatibility; FCL never changes consolidation', () => {
  const current = { ...baseline, consolidationReference: 'NEW', consolidationId: 'new-id', consolidationNumber: 40 }
  assert.deepEqual(buildOriginPlanningPatch(current, baseline, 9, 'LTL', true),
    { expectedVersion: 9, consolidationReference: 'NEW' })
  assert.deepEqual(buildOriginPlanningPatch(current, baseline, 9, 'FCL', true), { expectedVersion: 9 })
})

test('FCL references change independently of planning and consolidation', () => {
  assert.deepEqual(buildOriginPlanningPatch({ ...baseline, invoiceReference: 'INV-2' }, baseline, 11, 'FCL', true),
    { expectedVersion: 11, invoiceReference: 'INV-2' })
})

test('maritime reference inputs use the authorized profile and only changed values are sent', () => {
  const fields = applicableOriginCoordinationFields([{ code: 'hbl' }, { code: 'booking' }, { code: 'shippingOrder' }, { code: 'departureVessel' }])
  assert.deepEqual(fields.map(field => field.key), ['shippingOrderDate', 'hbl', 'booking', 'departureVessel'])
  const saved = { ...baseline, coordination: { hbl: 'HBL-1', booking: 'B-1', warehouseEntryNumber: 'W-1' } }
  const edited = { ...saved, coordination: { ...saved.coordination, booking: 'B-2', hbl: '', warehouseEntryNumber: 'W-2' } }
  assert.deepEqual(buildOriginPlanningPatch(edited, saved, 7, 'FCL', true, fields),
    { expectedVersion: 7, coordination: { hbl: '', booking: 'B-2' } })
})
test('unknown profile fields or missing profile never send hidden reference updates', () => {
  const edited = { ...baseline, coordination: { booking: 'B-1', actualDeparture: 'fake' } }
  assert.deepEqual(buildOriginPlanningPatch(edited, baseline, 7, 'FCL', true, applicableOriginCoordinationFields([{ code: 'actualDeparture' }])), { expectedVersion: 7 })
  assert.deepEqual(buildOriginPlanningPatch(edited, baseline, 7, 'FCL', true), { expectedVersion: 7 })
})
test('LCL warehouse reference is sent only when authorized and changed', () => {
  const fields = applicableOriginCoordinationFields([{ code: 'warehouseEntryNumber' }])
  const edited = { ...baseline, coordination: { warehouseEntryNumber: 'W-1' } }
  assert.deepEqual(buildOriginPlanningPatch(edited, baseline, 9, 'LCL', false, fields), { expectedVersion: 9, coordination: { warehouseEntryNumber: 'W-1' } })
  assert.deepEqual(buildOriginPlanningPatch(edited, edited, 9, 'LCL', false, fields), { expectedVersion: 9 })
})
