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
