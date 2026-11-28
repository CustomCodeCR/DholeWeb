import test from 'node:test'
import assert from 'node:assert/strict'
import { carrierStatusPresentation } from '../src/modules/operations/utils/carrierStatusPresentation.ts'

const status = { caseId: 'case-a', caseVersion: 4, state: 'NOT_CONFIGURED',
  enabled: false, lastSuccessfulSyncAt: null, manualWorkflowUnchanged: true }

test('unconfigured carrier is never presented as synchronized', () => {
  const result = carrierStatusPresentation(status, 'case-a', 4)
  assert.equal(result.label, 'Sin configurar')
  assert.equal(result.variant, 'neutral')
})

test('wrong case and outdated revision never show carrier state', () => {
  assert.equal(carrierStatusPresentation(status, 'case-b', 4), null)
  assert.equal(carrierStatusPresentation(status, 'case-a', 5), null)
  assert.equal(carrierStatusPresentation(null, 'case-a', 4), null)
})

test('failed request is not a green success or a made-up timestamp', () => {
  const result = carrierStatusPresentation(null, 'case-a', 4, true)
  assert.equal(result.label, 'Estado no disponible')
  assert.equal(result.variant, 'warning')
})

test('ambiguous leg and unsupported mode stay distinct', () => {
  const review = carrierStatusPresentation({ ...status, state: 'REVIEW_REQUIRED' }, 'case-a', 4)
  const unavailable = carrierStatusPresentation({ ...status, state: 'CAPABILITY_NOT_AVAILABLE' }, 'case-a', 4)
  assert.equal(review.label, 'Revisión requerida')
  assert.equal(unavailable.label, 'Fuera del alcance actual')
})

test('unexpected enabled, timestamp or state fails closed', () => {
  for (const candidate of [{ ...status, enabled: true }, { ...status, lastSuccessfulSyncAt: '2026-11-28T00:00:00Z' },
    { ...status, state: 'UPDATED' }]) {
    const result = carrierStatusPresentation(candidate, 'case-a', 4)
    assert.equal(result.label, 'Estado pendiente de verificación')
    assert.equal(result.variant, 'warning')
  }
})
