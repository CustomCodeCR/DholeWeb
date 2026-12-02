import test from 'node:test'
import assert from 'node:assert/strict'
import { submitCommercialReview } from '../src/modules/operations/utils/commercialReviewSubmission.ts'
import type { OperationsQuoteComparison } from '../src/modules/operations/services/operationsApi.ts'

const snapshot = (version: number, fingerprint = 'A'): OperationsQuoteComparison => ({
  hasSnapshot: true, fingerprint, version, severity: 'YELLOW', canRequest: true, currentReview: null, history: [],
  rows: [{ field: 'weight', label: 'Peso', quoted: '10', current: '20', status: 'CHANGED' }],
})
const success = { reviewId: 'review', status: 'PENDING_PRICING', duplicate: false }
const conflict = new Error('OPERATIONS_CASE_VERSION_CONFLICT')
const make = (reads: OperationsQuoteComparison[], fail = 0) => {
  const versions: number[] = []
  let index = 0
  const deps = {
    active: () => true,
    read: async () => reads[index++]!,
    send: async (selected: OperationsQuoteComparison) => {
      versions.push(selected.version)
      if (versions.length <= fail) throw conflict
      return success
    },
    isConflict: (error: unknown) => error === conflict,
  }
  return { deps, versions }
}
test('uses latest case version instead of stale version 17', async () => {
  const { deps, versions } = make([snapshot(18)])
  assert.equal((await submitCommercialReview(snapshot(17), deps)).kind, 'sent')
  assert.deepEqual(versions, [18])
})
test('retries exactly once if fingerprint remains unchanged', async () => {
  const { deps, versions } = make([snapshot(18), snapshot(19)], 1)
  assert.equal((await submitCommercialReview(snapshot(17), deps)).kind, 'sent')
  assert.deepEqual(versions, [18, 19])
})
test('requires a new confirmation for changed commercial evidence before sending or after conflict', async () => {
  for (const [reads, fail, expected] of [
    [[snapshot(18, 'B')], 0, []],
    [[snapshot(18), snapshot(19, 'B')], 1, [18]],
  ] as const) {
    const { deps, versions } = make([...reads], fail)
    assert.equal((await submitCommercialReview(snapshot(17), deps)).kind, 'changed')
    assert.deepEqual(versions, expected)
  }
})
test('does not create a duplicate or bypass permission', async () => {
  const existing = { ...snapshot(18), currentReview: { id: 'existing' } as NonNullable<OperationsQuoteComparison['currentReview']> }
  for (const [read, expected] of [[existing, 'existing'], [{ ...snapshot(18), canRequest: false }, 'blocked']] as const) {
    const { deps, versions } = make([read])
    assert.equal((await submitCommercialReview(snapshot(17), deps)).kind, expected)
    assert.deepEqual(versions, [])
  }
})
test('bounds repeated conflicts and aborts on lost context', async () => {
  const { deps, versions } = make([snapshot(18), snapshot(19), snapshot(20)], 3)
  assert.equal((await submitCommercialReview(snapshot(17), deps)).kind, 'contended')
  assert.deepEqual(versions, [18, 19])
  const next = make([snapshot(18)])
  let active = true
  const read = next.deps.read
  next.deps.active = () => active
  next.deps.read = async () => { const result = await read(); active = false; return result }
  assert.equal((await submitCommercialReview(snapshot(17), next.deps)).kind, 'aborted')
  assert.deepEqual(next.versions, [])
})
test('does not retry unrelated failures', async () => {
  const { deps } = make([snapshot(18)])
  deps.send = async () => { throw new Error('network') }
  await assert.rejects(submitCommercialReview(snapshot(17), deps), /network/)
})
