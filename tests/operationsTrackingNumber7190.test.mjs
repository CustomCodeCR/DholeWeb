import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
const field = readFileSync(new URL('../src/modules/operations/components/OperationsTrackingNumber.vue', import.meta.url), 'utf8')
const api = readFileSync(new URL('../src/modules/operations/services/operationsApi.ts', import.meta.url), 'utf8')
test('USA uses Origin without a separate tab, preserving routing and tracking permissions', () => {
  assert.match(view, /if \(key === 'USA'\) key = 'COORDINACION_ORIGEN'/)
  assert.doesNotMatch(view, /usaTabSelected|USA \(Estados Unidos\)/)
  assert.match(view, /selectedTab === 'COORDINACION_ORIGEN' && trackingSnapshot\.canEdit/)
  assert.match(view, /field\.key !== 'tracking'/)
})
test('manual save is explicit, supports deletion and preserves strings', () => {
  assert.match(field, /emit\('update:draft', \$event\)/)
  assert.match(field, /emit\('update:draft', ''\)/)
  assert.match(field, /@click="emit\('save'\)"/)
  assert.match(field, /navigator\.clipboard\.writeText\(props\.value\)/)
  assert.match(view, /expectedVersion: trackingVersion\.value/)
  assert.match(api, /trackingNumber: string \| null/)
})
test('consultation and realtime snapshots use the same case-wide value', () => {
  assert.match(view, /\['COORDINACION_ORIGEN','TRANSITO','DESTINO'\]\.includes\(selectedTab\)/)
  assert.match(view, /<OperationsTrackingNumber v-if="trackingSnapshot" :value="trackingPublished"/)
  assert.match(view, /void refreshTrackingSnapshot\(\)/)
  assert.match(view, /snapshot\.trackingNumber\.version >=/)
  assert.match(view, /trackingVersion\.value !== trackingSnapshot\.value\.version/)
})

import vm from 'node:vm'
import { stripTypeScriptTypes } from 'node:module'
test('shared tracking draft writes once only on save, retains leading zeros and handles conflicting updates', async () => {
  const block = view.slice(view.indexOf('const trackingSnapshot ='), view.indexOf("const customerStatusDraft = ref('')"))
  const ref = value => ({ value })
  const calls = [], watchers = []
  const initial = { caseId: 'id', trackingNumber: { value: null, version: 0, canEdit: true } }
  const ctx = { ref, computed: fn => ({ get value() { return fn() } }), watch: (source, fn) => watchers.push([source, fn]),
    caseId: ref('id'), collaboration: ref(initial), auth: { userId: 'u', sessionId: 's' },
    operationsApi: {
      async saveTrackingNumber(id, data) { calls.push({ id, ...data }); return { value: data.trackingNumber, version: 1 } },
      async collaboration() { return ctx.collaboration.value },
    },
  }
  vm.createContext(ctx)
  vm.runInContext(stripTypeScriptTypes(block) + '\nObject.assign(globalThis, { trackingDraft, trackingDirty, trackingPublished, saveTracking, discardTracking })', ctx)
  watchers[1][1](initial.trackingNumber)
  ctx.trackingDraft.value = '0000-#A/9'
  assert.equal(calls.length, 0)
  await ctx.saveTracking()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].trackingNumber, '0000-#A/9')
  assert.equal(ctx.trackingPublished.value, '0000-#A/9')
  assert.equal(ctx.trackingDirty.value, false)
  ctx.trackingDraft.value = 'draft'
  ctx.collaboration.value = { caseId: 'id', trackingNumber: { value: '0002', version: 2, canEdit: true } }
  watchers[1][1](ctx.collaboration.value.trackingNumber)
  await ctx.saveTracking()
  assert.equal(calls.length, 1)
  assert.equal(ctx.trackingPublished.value, '0002')
  assert.equal(ctx.trackingDraft.value, 'draft')
  ctx.discardTracking()
  assert.equal(ctx.trackingDraft.value, '0002')
})
