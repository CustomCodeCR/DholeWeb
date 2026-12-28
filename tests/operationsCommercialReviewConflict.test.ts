import test from 'node:test'
import assert from 'node:assert/strict'
import { activeCommercialReview, submitCommercialReview } from '../src/modules/operations/utils/commercialReviewSubmission.ts'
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
test('does not send when the server reports an empty draft', async () => {
  const { deps, versions } = make([{ ...snapshot(18), draft: null }])
  assert.equal((await submitCommercialReview(snapshot(17), deps)).kind, 'blocked')
  assert.deepEqual(versions, [])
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

test('open review with a different fingerprint prevents a second POST and preserves the pending state', async () => {
  const openReview = { id: 'older-review', status: 'PENDING_PRICING', requestedAtUtc: '2026-12-02', commercialRevision: 2, matchesCurrentComparison: false }
  const { deps, versions } = make([{ ...snapshot(18, 'B'), openReview }])
  assert.equal((await submitCommercialReview(snapshot(17), deps)).kind, 'open')
  assert.deepEqual(versions, [])
})
test('already-open race refreshes once without resubmitting', async () => {
  const openReview = { id: 'older-review', status: 'REVIEWING', requestedAtUtc: '2026-12-02', commercialRevision: 2, matchesCurrentComparison: false }
  const { deps, versions } = make([snapshot(18), { ...snapshot(19), openReview }], 1)
  const result = await submitCommercialReview(snapshot(17), { ...deps, isAlreadyOpen: e => e === conflict })
  assert.equal(result.kind, 'open')
  assert.deepEqual(versions, [18])
})
test('legacy response finds pending review by commercial revision, not fingerprint', () => {
  const current = { ...snapshot(18), costReferenceRevision: 2, history: [{ id: 'existing', status: 'PENDING_PRICING', commercialRevision: 2, fingerprint: 'OLD' } as NonNullable<OperationsQuoteComparison['currentReview']>] }
  assert.equal(activeCommercialReview(current)?.id, 'existing')
  assert.equal(activeCommercialReview(current)?.matchesCurrentComparison, false)
  assert.equal(activeCommercialReview({ ...current, openReview: null }), null)
})

test('sends all seven persisted changes once with superseded history and incomplete operational work', async () => {
  const initial = snapshot(17)
  const rows = ['incoterm', 'equipment', 'pickupAddress', 'service:a', 'service:b', 'service:c', 'cost:freight']
    .map(field => ({ field, label: field, quoted: null, current: field, status: 'CHANGED' as const }))
  const current = {
    ...snapshot(18), rows, commercialReady: false, pendingServices: 3, pricingPending: false,
    draft: { idtra: 'IDTRA1', quoteId: 'quote', acceptedOptionId: 'option', commercialRevision: 1, rows },
    history: [{ id: 'past', status: 'SUPERSEDED', commercialRevision: 1 } as OperationsQuoteComparison['history'][number]],
  }
  const { deps, versions } = make([current])
  const send = deps.send
  deps.send = async selected => {
    assert.deepEqual(selected.draft?.rows, rows)
    return send(selected)
  }
  assert.equal((await submitCommercialReview(initial, deps)).kind, 'sent')
  assert.deepEqual(versions, [18])
  const activeService = make([{ ...current, pricingPending: true, pendingServiceReview: true }])
  assert.equal((await submitCommercialReview(initial, activeService.deps)).kind, 'open')
  assert.deepEqual(activeService.versions, [])
  const hiddenCosts = make([{ ...current, costPermissionRequired: true }])
  assert.equal((await submitCommercialReview(initial, hiddenCosts.deps)).kind, 'blocked')
  assert.deepEqual(hiddenCosts.versions, [])
})

test('sends the new draft to the same open review and retries a concurrent amendment', async () => {
  const initial = snapshot(18)
  const current = {
    ...initial,
    pricingPending: true,
    openReview: { id: 'open', status: 'REVIEWING', requestedAtUtc: '2026-12-27', commercialRevision: 2,
      matchesCurrentComparison: false, amendmentVersion: 3 },
    draft: { idtra: 'IDTRA12971', quoteId: 'quote', acceptedOptionId: 'option', commercialRevision: 2, rows: initial.rows },
  }
  const next = { ...current, version: 19, openReview: { ...current.openReview, amendmentVersion: 4 } }
  const { deps, versions } = make([current, next], 1)
  const amendments: (number | undefined)[] = []
  const send = deps.send
  deps.send = comparison => {
    amendments.push(comparison.openReview?.amendmentVersion)
    return send(comparison)
  }
  assert.equal((await submitCommercialReview(current, deps)).kind, 'sent')
  assert.deepEqual(versions, [18, 19])
  assert.deepEqual(amendments, [3, 4])
})
