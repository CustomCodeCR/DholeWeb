import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const editor = read('src/modules/operations/views/OperationsManualCreateView.vue')
const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
test('persisted IDTRA saves through versioned PATCH without clearing creation draft or navigating', () => {
  const fn = editor.slice(editor.indexOf('function persistExistingOpening'), editor.indexOf('watch(existingEditFingerprint'))
  assert.match(fn, /if \(editWrite\) return editWrite/)
  assert.match(fn, /expectedVersion: existingVersion\.value/)
  assert.match(fn, /existingVersion\.value = saved\.version/)
  assert.match(fn, /savedEditFingerprint\.value = fingerprint/)
  assert.doesNotMatch(fn, /clearLocalDraft|router\.push|saveManualOpeningDraft/)
  assert.match(editor, /onBeforeRouteLeave\(async/)
  assert.match(editor, /beforeunload/)
})
test('detail stays mounted after saves and displays scoped historical cargo', () => {
  assert.match(detail, /<template v-if="record && workspace">/)
  assert.match(detail, /await load\(true\)/)
  assert.match(detail, /:columns="quoteCargoColumns" :rows="quoteCargoRows"/)
  assert.match(detail, /quoteDocuments/)
  assert.doesNotMatch(detail, /location\.reload/)
})

test('Aperturas never echoes the read-only originDetails projection in a PATCH', () => {
  const payload = editor.slice(editor.indexOf('function buildOpeningData()'), editor.indexOf('const completeness ='))
  assert.match(payload, /\.\.\.form\.value/)
  assert.match(payload, /originDetails: undefined/)
  assert.match(payload, /actualWeightKg: undefined/)
  assert.match(payload, /volumeValue: editingId\.value && Number\(form\.value\.volumeValue\) === 0 \? null/)
})


test('explicit opening save reports validation and already-persisted changes', () => {
  assert.match(editor, /const saveValidationIssues = computed/)
  assert.match(editor, /const valid = computed\(\(\) => saveValidationIssues.value.length === 0\)/)
  assert.match(editor, /const result: string\[\] = \[\.\.\.\(editingId.value \? saveValidationIssues.value : \[\]\)\]/)
  assert.equal((editor.match(/:disabled="editingId \? existingSaveDisabled :/g) || []).length, 2)
  const save = editor.slice(editor.indexOf('async function save()'), editor.indexOf('watch(selectedPol'))
  assert.match(save, /saveValidationIssues.value.join/)
  assert.match(save, /await persistExistingOpening\(\)/)
  assert.match(save, /saved && !existingEditDirty.value && editReady.value/)
  assert.match(save, /Todas las modificaciones ya están guardadas/)
})
