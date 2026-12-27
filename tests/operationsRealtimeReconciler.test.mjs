import test from 'node:test'
import assert from 'node:assert/strict'
import { createOperationsRealtimeReconciler, reconnectDelay } from '../src/modules/operations/utils/realtimeReconciler.ts'

test('duplicates and a burst of distinct events coalesce into one refresh', async () => {
  const reasons = []
  const gate = createOperationsRealtimeReconciler(reason => { reasons.push(reason) })
  await Promise.all([gate.invalidate('change', 'A'), gate.invalidate('change', 'A'), gate.invalidate('change', 'B')])
  assert.deepEqual(reasons, ['change'])
  await gate.invalidate('change', 'A')
  assert.deepEqual(reasons, ['change'])
})

test('an event during a refresh schedules a trailing refresh, never overlaps', async () => {
  let release
  let count = 0
  let concurrent = 0
  let max = 0
  const gate = createOperationsRealtimeReconciler(async () => {
    count++
    concurrent++
    max = Math.max(max, concurrent)
    if (count === 1) await new Promise(resolve => { release = resolve })
    concurrent--
  })
  const first = gate.invalidate('change', 'A')
  await Promise.resolve()
  const trailing = gate.invalidate('change', 'B')
  gate.invalidate('change', 'C')
  release()
  await Promise.all([first, trailing])
  assert.equal(count, 2)
  assert.equal(max, 1)
})

test('reconnect recovery is not deduplicated and dominates queued changes', async () => {
  const reasons = []
  const gate = createOperationsRealtimeReconciler(reason => { reasons.push(reason) })
  await gate.invalidate('change', 'A')
  await Promise.all([gate.invalidate('recovery'), gate.invalidate('change', 'B')])
  await gate.invalidate('recovery')
  assert.deepEqual(reasons, ['change', 'recovery', 'recovery'])
})

test('revoked takes priority and disposal drops queued work', async () => {
  const reasons = []
  const gate = createOperationsRealtimeReconciler(reason => { reasons.push(reason) })
  await Promise.all([gate.invalidate('change', 'A'), gate.invalidate('revoked'), gate.invalidate('recovery')])
  assert.deepEqual(reasons, ['revoked'])
  const queued = gate.invalidate('change', 'B')
  gate.close()
  await queued
  await gate.invalidate('recovery')
  assert.deepEqual(reasons, ['revoked'])
})

test('failure does not poison later reconciliation', async () => {
  let count = 0
  const gate = createOperationsRealtimeReconciler(() => { if (++count === 1) throw Error('offline') })
  await gate.invalidate('change', 'A')
  await gate.invalidate('recovery')
  assert.equal(count, 2)
})

test('event dedup memory is bounded and reconnect delay includes capped jitter', async () => {
  let count = 0
  const gate = createOperationsRealtimeReconciler(() => { count++ })
  for (let i = 0; i <= 256; i++) await gate.invalidate('change', String(i))
  await gate.invalidate('change', '0')
  assert.equal(count, 258)
  assert.equal(reconnectDelay(1, 0), 1600)
  assert.equal(reconnectDelay(1, 1), 2400)
  assert.equal(reconnectDelay(100, 1), 30000)
})

test('cost invalidations coalesce without masking other case changes', async () => {
  const updates = []
  const gate = createOperationsRealtimeReconciler((_, change) => updates.push(change))
  await Promise.all([
    gate.invalidate('change', 'cost-3', { version: 3, costOnly: true }),
    gate.invalidate('change', 'cost-2', { version: 2, costOnly: true }),
  ])
  await Promise.all([
    gate.invalidate('change', 'case-4', { version: 4 }),
    gate.invalidate('change', 'cost-5', { version: 5, costOnly: true }),
  ])
  assert.deepEqual(updates, [{ version: 3, costOnly: true }, { version: 5, costOnly: false }])
})

test('commercial and cost invalidations stay scoped unless a general update arrives', async () => {
  const updates = []
  const gate = createOperationsRealtimeReconciler((_, change) => updates.push(change))
  await Promise.all([
    gate.invalidate('change', 'cost-1', { version: 1, costOnly: true }),
    gate.invalidate('change', 'commercial-2', { version: 2, commercialOnly: true }),
  ])
  await Promise.all([
    gate.invalidate('change', 'commercial-3', { version: 3, commercialOnly: true }),
    gate.invalidate('change', 'case-4', { version: 4 }),
  ])
  assert.deepEqual(updates, [
    { version: 2, costOnly: false, commercialOnly: true },
    { version: 4, costOnly: false },
  ])
})
