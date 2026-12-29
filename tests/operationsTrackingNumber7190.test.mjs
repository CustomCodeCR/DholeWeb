import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
const field = readFileSync(new URL('../src/modules/operations/components/OperationsTrackingNumber.vue', import.meta.url), 'utf8')
const api = readFileSync(new URL('../src/modules/operations/services/operationsApi.ts', import.meta.url), 'utf8')
test('USA uses Origin without a separate tab, preserving routing and tracking permissions', () => {
  assert.match(view, /if \(key === 'USA'\) key = 'COORDINACION_ORIGEN'/)
  assert.doesNotMatch(view, /usaTabSelected|USA \(Estados Unidos\)/)
  assert.match(view, /selectedTab === 'COORDINACION_ORIGEN' && currentStage/)
  assert.match(view, /field\.key !== 'tracking'/)
})
test('manual save is explicit, supports deletion and preserves strings', () => {
  assert.match(field, /emit\('update:draft', \$event\)/)
  assert.match(field, /emit\('update:draft', ''\)/)
  assert.match(field, /@click="emit\('save'\)"/)
  assert.match(field, /navigator\.clipboard\.writeText\(props\.value\)/)
  assert.match(view, /originDetails\.tracking = originDetailsDraft\.value\.values\.tracking \|\| null/)
  assert.match(api, /trackingNumber: string \| null/)
})
test('consultation and realtime snapshots use the same case-wide value', () => {
  assert.match(view, /Número de tracking<\/span> · {{ trackingPublished/)
  assert.match(view, /<OperationsTrackingNumber v-else-if="trackingSnapshot" :value="trackingPublished"/)
  assert.match(view, /void refreshTrackingSnapshot\(\)/)
  assert.match(view, /snapshot\.trackingNumber\.version >=/)
  assert.match(view, /snapshot.version > trackingVersion.value/)
})

test('tracking remains in the parent Origin draft and uses the single versioned save', () => {
  const save = view.slice(view.indexOf('async function saveOriginPlanning('), view.indexOf('const weightUnitOptions'))
  assert.match(view, /@update:model-value="originDetailsDraft.values.tracking = String/)
  assert.match(save, /originDetails.tracking = originDetailsDraft.value.values.tracking/)
  assert.match(save, /operationsApi.updateOriginPlanning\(detail.id, patch, selectedOriginStageId.value\)/)
  assert.doesNotMatch(view, /operationsApi.saveTrackingNumber\(/)
  assert.match(view, /originPlanningStale.value/)
})
