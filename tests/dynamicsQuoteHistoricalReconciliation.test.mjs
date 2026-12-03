import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

const source = readFileSync(new URL('../src/modules/dynamics/views/DynamicsQuoteSyncIssues.vue', import.meta.url), 'utf8')

test('historical ledger and confirmation state are isolated by rate and revision', () => {
  assert.match(source, /return ledgerKey\(issue\.rateId, issue\.revisionNumber\)/)
  assert.match(source, /ledgerByRate\.value = \{ \.\.\.ledgerByRate\.value, \[issueKey\(issue\)\]: result \}/)
  assert.match(source, /result\.revisionNumber !== issue\.revisionNumber/)
  assert.doesNotMatch(source, /ledgerByRate(?:\.value)?\[issue\.rateId\]/)
  assert.match(source, /noEffectEvidenceConfirmed\.value\[issueKey\(issue\)\]/)
})

test('historical reconciliation uses fail-closed revision-aware endpoints', () => {
  assert.match(source, /reconcile-existing-revision\?revisionNumber=/)
  assert.match(source, /reconcile-confirmed-revision\?revisionNumber=/)
  assert.match(source, /historicalLedger = isHistoricalIssue\(issue\) \? await verifyQuoteLedger\(issue\)/)
})
