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


test('historical no-effect evidence is scoped and never enables historical recovery', () => {
  const guard = source.match(/function canConfirmNoEffect\(issue: QuoteIssue\): boolean \{([\s\S]*?)\n\}/)?.[1]
  assert.ok(guard)
  const issue = { rateId: 'r', revisionNumber: 2, currentRevision: 3, currentRateStatus: 'AcceptedByClient', status: 'NeedsAttention', retryBlockReason: 'historical' }
  const ledger = { rateId: 'r', revisionNumber: 2, noPostExecuted: true, header: { recordId: null, status: 'ambiguous', operationId: 'op' }, total: { status: 'not_sent', recordId: null } }
  const allowed = (i, l, admin = true) => new Function('issue', 'ledgerByRate', 'issueKey', 'isHistoricalIssue', 'isAdministrator', guard)(i, { value: { key: l } }, () => 'key', x => x.revisionNumber < x.currentRevision, { value: admin })
  assert.equal(allowed(issue, ledger), true)
  assert.equal(allowed(issue, ledger, false), false)
  assert.equal(allowed(issue, { ...ledger, revisionNumber: 3 }), false)
  assert.equal(allowed(issue, { ...ledger, rateId: 'other' }), false)
  assert.equal(allowed(issue, { ...ledger, noPostExecuted: false }), false)
  assert.equal(allowed(issue, { ...ledger, header: { ...ledger.header, recordId: 'exists' } }), false)
  assert.equal(allowed(issue, { ...ledger, total: { status: 'succeeded', recordId: 'exists' } }), false)
  assert.equal(allowed({ ...issue, currentRateStatus: 'Open' }, ledger), false)
  assert.match(source, /async function recoverRejected\(issue: QuoteIssue\) \{[\s\S]*?issue\.retryBlockReason/)
  assert.match(source, /!noEffectEvidenceConfirmed\.value\[issueKey\(issue\)\]/)
})


test('historical closure is separate from successful delivery and never enqueues automatically', () => {
  const guard = source.match(/function canCloseHistoricalNoEffect\(issue: QuoteIssue\): boolean \{([\s\S]*?)\n\}/)?.[1]
  assert.ok(guard)
  const issue = { rateId: 'r', revisionNumber: 2, currentRateStatus: 'AcceptedByClient', status: 'NeedsAttention' }
  const ledger = { rateId: 'r', revisionNumber: 2, noPostExecuted: true, header: { status: 'reconciled', manuallyConfirmedNotApplied: true, recordId: null }, total: { status: 'not_sent', recordId: null } }
  const allowed = (i, l, historical = true) => new Function('issue','ledgerByRate','issueKey','isHistoricalIssue','isAdministrator',guard)(i,{value:{key:l}},()=> 'key',()=>historical,{value:true})
  assert.equal(allowed(issue,ledger),true)
  assert.equal(allowed(issue,ledger,false),false)
  assert.equal(allowed(issue,{...ledger,revisionNumber:3}),false)
  assert.equal(allowed(issue,{...ledger,header:{...ledger.header,manuallyConfirmedNotApplied:false}}),false)
  assert.equal(allowed(issue,{...ledger,total:{status:'succeeded',recordId:'x'}}),false)
  const handler = source.match(/async function closeHistoricalNoEffect\(issue: QuoteIssue\) \{([\s\S]*?)\n\}/)?.[1]
  assert.ok(handler)
  assert.match(handler,/close-superseded-revision/)
  assert.doesNotMatch(handler,/enqueueAccepted\(|\/retry|recoverRejected\(/)
})

test('eligible rates distinguish operational and Dynamics IDTRA; keep backend publication guard', () => {
  assert.match(source, /IDTRA operativo:.*rate\.idtraNumber/)
  assert.match(source, /IDTRA Dynamics:.*rate\.dynamicsIdtraNumber/)
  assert.match(source, /rate\.bindingVerification === 'ConfirmedByOperations'/)
  assert.match(source, /if \(rate\.publishBlockReason \|\| !rate\.idtraNumber\)/)
})

test('explicit reconciliation and reconnect refresh use the existing guarded eligible-rate request', () => {
  assert.match(source, /label="Reconciliar vinculación"/)
  assert.match(source, /@click="searchRatesForDynamics"/)
  assert.match(source, /watch\(universalRealtimeStatus/)
  assert.match(source, /status === 'connected' && previous !== 'connected'/)
  assert.match(source, /universalRealtimeStatus\.value !== 'connected'/)
})
