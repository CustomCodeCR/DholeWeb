import test from 'node:test'
import assert from 'node:assert/strict'
import { currentTransitionChecklist, transitionCheckStatus, buildOriginTransferRequest, transitionChecklistLabel } from '../src/modules/operations/utils/originTransitionChecklist.ts'

const pending = { code: 'PRICING_RESOLVED', requirement: 'PENDING_ALLOWED', state: 'PENDING',
  source: 'PRICING_REVIEW', reason: 'REGISTERED_REVIEW_OUTSTANDING', blocks: false }
const ready = {
  caseId: 'case-1', caseVersion: 7, stageVersion: 3, executionEnabled: true, canExecute: true,
  evaluation: { state: 'READY', ruleId: 'rule-1', ruleVersion: 2, ruleFingerprint: 'A'.repeat(64),
    mode: 'MANUAL', canTransfer: true, checks: [pending] },
}

test('stale case or stage versions cannot authorize transfer', () => {
  assert.equal(currentTransitionChecklist(ready, 'case-2', 7, 3), null)
  assert.equal(currentTransitionChecklist(ready, 'case-1', 6, 3), null)
  assert.equal(currentTransitionChecklist(ready, 'case-1', 7, 2), null)
  assert.equal(currentTransitionChecklist(ready, 'case-1', 7, 3), ready)
})
test('pending allowed remains yellow and does not block the request', () => {
  assert.equal(transitionCheckStatus(pending), 'PENDIENTE_PERMITIDO')
  assert.deepEqual(buildOriginTransferRequest(ready, 'request-1'), {
    requestId: 'request-1', expectedCaseVersion: 7, expectedStageVersion: 3,
    ruleId: 'rule-1', ruleVersion: 2, ruleFingerprint: 'A'.repeat(64),
  })
  assert.equal(pending.state, 'PENDING')
})
test('a blocking item prevents request even if other flags claim ready', () => {
  const check = { ...pending, requirement: 'BLOCKING', blocks: true }
  assert.equal(transitionCheckStatus(check), 'PENDIENTE_BLOQUEANTE')
  assert.equal(buildOriginTransferRequest({ ...ready, evaluation: { ...ready.evaluation, checks: [check] } }, 'request-1'), null)
})
test('feature flag, explicit authorization and manual mode are necessary', () => {
  assert.equal(buildOriginTransferRequest({ ...ready, executionEnabled: false }, 'request-1'), null)
  assert.equal(buildOriginTransferRequest({ ...ready, canExecute: false }, 'request-1'), null)
  assert.equal(buildOriginTransferRequest({ ...ready, evaluation: { ...ready.evaluation, mode: 'AUTOMATIC' } }, 'request-1'), null)
})
test('missing fingerprint, unknown rule, or a rule conflict never permits transfer', () => {
  assert.equal(buildOriginTransferRequest({ ...ready, evaluation: { ...ready.evaluation, ruleFingerprint: null } }, 'request-1'), null)
  assert.equal(buildOriginTransferRequest({ ...ready, evaluation: { ...ready.evaluation, ruleId: null } }, 'request-1'), null)
  assert.equal(buildOriginTransferRequest({ ...ready, evaluation: { ...ready.evaluation, state: 'RULE_CONFLICT' } }, 'request-1'), null)
  assert.match(transitionChecklistLabel('RULE_CONFLICT'), /conflicto/)
})
test('same request identity and reviewed revision generate the identical payload', () => {
  assert.deepEqual(buildOriginTransferRequest(ready, 'request-1'), buildOriginTransferRequest(ready, 'request-1'))
  assert.notDeepEqual(buildOriginTransferRequest(ready, 'request-1'), buildOriginTransferRequest({
    ...ready, evaluation: { ...ready.evaluation, ruleFingerprint: 'B'.repeat(64) },
  }, 'request-1'))
})
