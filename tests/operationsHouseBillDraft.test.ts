import test from 'node:test'
import assert from 'node:assert/strict'
import { formatHouseBillTotal, houseBillCanPreview, type HouseBillSnapshot } from '../src/modules/operations/utils/operationsHouseBillDraft.ts'

test('unconfirmed totals do not become zero', () => {
  assert.equal(formatHouseBillTotal(null, 'KG'), 'Pendiente')
  assert.equal(formatHouseBillTotal(155), '155')
  assert.match(formatHouseBillTotal(119.408, 'CBM'), /119,408 CBM/)
})
test('preview is blocked until a current draft is saved', () => {
  const saved = { draftVersion: 1 } as HouseBillSnapshot
  assert.equal(houseBillCanPreview(null, false, false), false)
  assert.equal(houseBillCanPreview({ ...saved, draftVersion: 0 }, false, false), false)
  assert.equal(houseBillCanPreview(saved, true, false), false)
  assert.equal(houseBillCanPreview(saved, false, true), false)
  assert.equal(houseBillCanPreview(saved, false, false), true)
})
