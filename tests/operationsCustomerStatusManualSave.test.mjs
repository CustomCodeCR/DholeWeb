import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import vm from 'node:vm'

const source = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
const block = source.slice(source.indexOf("const customerStatusDraft = ref('')"), source.indexOf('const collaborationTasks'))
function fixture() {
  const calls = [], notifications = [], watchers = [], guards = {}, listeners = new Map()
  const ref = value => ({ value })
  const initial = { caseId: 'case', body: 'initial', version: 1, history: [], people: {} }
  const ctx = {
    ref, computed: fn => ({ get value() { return fn() } }), watch: (source, cb) => watchers.push([source, cb]),
    trackingBusy: ref(false), trackingDirty: ref(false), caseId: ref('case'), ApiError: class extends Error {}, record: ref({ id: 'case', version: 1, updatedAtUtc: '2026-12-17T00:00:00Z' }),
    toast: { success: title => notifications.push(['success', title]), error: title => notifications.push(['error', title]) },
    auth: { userId: 'actor', sessionId: 'session' }, sequence: 1,
    operationsApi: {
      async saveCustomerStatus(id, body) { calls.push(['save', id, body]); return { version: 2 } },
      async customerStatus() { calls.push(['history']); return { ...initial, body: 'changed', version: 2 } },
      async caseDetail() { calls.push(['detail']); return { id: 'case', version: 1, updatedAtUtc: '2026-12-18T00:00:00Z' } },
    },
    window: { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) },
    onBeforeRouteLeave: fn => guards.leave = fn, onBeforeRouteUpdate: fn => guards.update = fn,
    onMounted: fn => fn(), onBeforeUnmount: fn => guards.unmount = fn,
  }
  vm.createContext(ctx)
  vm.runInContext(stripTypeScriptTypes(block) + '\nObject.assign(globalThis, { updateCustomerStatusDraft, persistCustomerStatus, discardCustomerStatusDraft, customerStatusDraft, customerStatusDirty, customerStatusSaving, customerStatusError, resetCustomerStatus, resolveCustomerStatusLeave, customerStatusLeaveOpen, refreshCustomerStatus, statusSnapshot })', ctx)
  ctx.statusSnapshot.value = initial
  watchers[0][1](initial)
  return { ctx, calls, notifications, guards, listeners, watchers }
}
test('typing, reverting, navigation and unmount never persist', async () => {
  const { ctx, calls, guards, listeners } = fixture()
  ctx.updateCustomerStatusDraft('changed')
  assert.equal(ctx.customerStatusDirty.value, true)
  const leave = guards.leave()
  assert.equal(ctx.customerStatusLeaveOpen.value, true)
  ctx.resolveCustomerStatusLeave(false)
  assert.equal(await leave, false)
  const update = guards.update({ params: { id: 'other' } }, { params: { id: 'case' } })
  ctx.resolveCustomerStatusLeave(false)
  assert.equal(await update, false)
  let prevented = false
  listeners.get('beforeunload')({ preventDefault() { prevented = true } })
  assert.equal(prevented, true)
  ctx.updateCustomerStatusDraft('initial')
  assert.equal(ctx.customerStatusDirty.value, false)
  ctx.updateCustomerStatusDraft('changed')
  const confirmed = guards.leave()
  ctx.resolveCustomerStatusLeave(true)
  assert.equal(await confirmed, true)
  guards.unmount()
  assert.equal(listeners.size, 0)
  assert.equal(calls.length, 0)
})
test('one explicit save, no concurrent or automatic follow-up write; updates confirmed clock', async () => {
  const { ctx, calls, notifications } = fixture()
  ctx.updateCustomerStatusDraft('changed')
  const saving = ctx.persistCustomerStatus()
  assert.equal(ctx.customerStatusSaving.value, true)
  ctx.updateCustomerStatusDraft('new draft while saving')
  await ctx.persistCustomerStatus()
  await saving
  assert.deepEqual(notifications, [['success', 'Estado del cliente actualizado.']])
  assert.equal(calls.filter(c => c[0] === 'save').length, 1)
  assert.equal(ctx.customerStatusDirty.value, true)
  assert.equal(ctx.customerStatusDraft.value, 'new draft while saving')
  assert.equal(ctx.record.value.updatedAtUtc, '2026-12-18T00:00:00Z')
})
test('failed save keeps draft; retry is manual; no-op and denied save never send a request', async () => {
  const { ctx, calls, notifications } = fixture()
  await ctx.persistCustomerStatus()
  assert.equal(calls.length, 0)
  ctx.updateCustomerStatusDraft('changed')
  const save = ctx.operationsApi.saveCustomerStatus
  ctx.operationsApi.saveCustomerStatus = async () => { calls.push(['failed']); throw new Error('network') }
  await ctx.persistCustomerStatus()
  assert.equal(ctx.customerStatusDraft.value, 'changed')
  assert.equal(ctx.customerStatusDirty.value, true)
  assert.notEqual(ctx.customerStatusError.value, '')
  assert.deepEqual(notifications, [['error', ctx.customerStatusError.value]])
  ctx.operationsApi.saveCustomerStatus = save
  await ctx.persistCustomerStatus()
  assert.equal(ctx.customerStatusDirty.value, false)
  ctx.resetCustomerStatus()
  ctx.updateCustomerStatusDraft('denied')
  await ctx.persistCustomerStatus()
  assert.equal(calls.filter(c => c[0] === 'save').length, 1)
})
test('realtime reads preserve the draft and never regress status or history', async () => {
  const { ctx, watchers } = fixture()
  ctx.updateCustomerStatusDraft('local draft')
  const older = ctx.statusSnapshot.value
  const newer = { ...older, version: 3, body: 'concurrent edit', history: [{ id: 'audit' }] }
  ctx.operationsApi.customerStatus = async () => newer
  await ctx.refreshCustomerStatus('case')
  watchers[0][1](newer)
  ctx.operationsApi.customerStatus = async () => older
  await ctx.refreshCustomerStatus('case')
  assert.equal(ctx.statusSnapshot.value, newer)
  assert.equal(ctx.customerStatusDraft.value, 'local draft')
})
test('DH button is the only save trigger and is disabled for clean or saving drafts', () => {
  assert.equal((source.match(/persistCustomerStatus\(/g) || []).length, 1)
  assert.equal((source.match(/@click="persistCustomerStatus"/g) || []).length, 1)
  assert.match(source, /<DhButton[^>]+label="Guardar"[^>]+:disabled="!customerStatusDirty \|\| customerStatusSaving"[^>]+@click="persistCustomerStatus"/)
  assert.match(source, /Cambios sin guardar/)
  assert.doesNotMatch(block, /setTimeout|clearTimeout|window\.confirm/)
  assert.match(source, /<DhModal :open="customerStatusLeaveOpen"/)
})
