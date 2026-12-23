import test from 'node:test'
import assert from 'node:assert/strict'
import { executeOperationalIdtraChange } from '../src/modules/pricing/utils/operationalIdtraChange.ts'

const oldCase = { id: 'old-case-guid', idtra: 'IDTRA999.13060', modalityCode: 'Fcl', version: 4 }
const newCase = { id: 'new-case-guid', idtra: 'IDTRA999.13078', modalityCode: 'Fcl', version: 7 }

test('rebind waits for both persisted Pricing GUID and current Operations case', async () => {
  let reads = 0, sent = 0, delays = 0
  await executeOperationalIdtraChange(newCase, async () => ++reads < 3 ? [oldCase] : [newCase],
    async () => ({ operationalIdtraOverride: true, operationalIdtraCaseId: newCase.id }),
    async (candidate, previous, unlink) => {
      sent++
      assert.equal(candidate.id, newCase.id)
      assert.equal(previous, oldCase.id)
      assert.equal(unlink, false)
      return { status: 'PENDING_OPERATIONAL', duplicate: false }
    }, async () => { delays++ })
  assert.equal(sent, 1)
  assert.equal(delays, 1)
})

test('unlink waits for both projections to remove current relationship', async () => {
  let reads = 0
  await executeOperationalIdtraChange(null, async () => ++reads < 3 ? [oldCase] : [],
    async () => ({ operationalIdtraOverride: true, operationalIdtraCaseId: null }),
    async (candidate, previous, unlink) => {
      assert.equal(candidate.id, oldCase.id)
      assert.equal(previous, oldCase.id)
      assert.equal(unlink, true)
      return { status: 'PENDING_OPERATIONAL_UNLINK', duplicate: false }
    }, async () => {})
  assert.equal(reads, 3)
})

test('does not report success on partial synchronization or overwrite multiple links', async () => {
  await assert.rejects(executeOperationalIdtraChange(newCase, async () => [oldCase],
    async () => ({ operationalIdtraOverride: true, operationalIdtraCaseId: newCase.id }),
    async () => ({ status: 'PENDING_OPERATIONAL', duplicate: false }), async () => {}), /no fue confirmado/)
  await assert.rejects(executeOperationalIdtraChange(newCase, async () => [oldCase, newCase],
    async () => ({}), async () => { throw new Error('unexpected write') }, async () => {}), /múltiples vínculos/)
})

test('AIR 13107 legacy reservation cannot be reported confirmed by Operations alone', async () => {
  const candidate = { id: 'air-case-13107', idtra: 'IDTRA999.13107', modalityCode: 'AIR', version: 8 }
  await assert.rejects(executeOperationalIdtraChange(candidate, async () => [candidate], async () => ({}),
    async () => ({ status: 'ACCEPTED', duplicate: true }), async () => {}), /no fue confirmado/)
})

test('same AIR reservation repairs missing Pricing identity and uses fresh version', async () => {
  const candidate = { id: 'air-case-13107', idtra: 'IDTRA999.13107', modalityCode: 'AIR', version: 8 }
  let pricingReads = 0, sends = 0, requestReads = 0
  await executeOperationalIdtraChange({ ...candidate, version: 4 }, async () => [candidate],
    async () => ++pricingReads === 1 ? {} : { operationalIdtraOverride: true, operationalIdtraCaseId: candidate.id },
    async (selected, previous) => {
      sends++
      assert.equal(selected.version, 8)
      assert.equal(previous, candidate.id)
      return { status: 'PENDING_OPERATIONAL', duplicate: false, requestId: 'request' }
    }, async () => {}, async () => ({ status: ++requestReads === 1 ? 'PENDING_OPERATIONAL' : 'PENDING_LINK' }))
  assert.equal(sends, 1)
  assert.equal(requestReads, 2)
})

test('a rejected durable reservation stops acceptance; no extra request', async () => {
  await assert.rejects(executeOperationalIdtraChange(newCase, async () => [],
    async () => ({}), async () => ({ status: 'PENDING_OPERATIONAL', duplicate: false, requestId: 'request' }),
    async () => {}, async () => ({ status: 'LINK_REJECTED', reason: 'QUOTE_CUSTOMER_MISMATCH' })), /QUOTE_CUSTOMER_MISMATCH/)
})

test('same already confirmed reservation is idempotent', async () => {
  const result = await executeOperationalIdtraChange(newCase, async () => [newCase],
    async () => ({ operationalIdtraOverride: true, operationalIdtraCaseId: newCase.id }),
    async () => { throw new Error('unexpected write') }, async () => {})
  assert.equal(result.duplicate, true)
})

test('an in-flight same-case upgrade does not falsely return a confirmed legacy reservation', async () => {
  let reads = 0, writes = 0
  await executeOperationalIdtraChange(newCase, async () => [{ ...newCase, linkPending: ++reads < 3 }],
    async () => ({ operationalIdtraOverride: true, operationalIdtraCaseId: newCase.id }),
    async () => { writes++; return { status: 'PENDING_OPERATIONAL', duplicate: true, requestId: 'request' } },
    async () => {})
  assert.equal(reads, 3)
  assert.equal(writes, 1)
})
