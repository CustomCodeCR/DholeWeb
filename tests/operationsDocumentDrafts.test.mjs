import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOperationsDraft, draftDocumentTypes } from '../src/modules/operations/utils/operationsDocumentDrafts.ts'

test('draft types never offer third-party issued MBL or customs declarations', () => {
  assert.ok(draftDocumentTypes.includes('HBL'))
  assert.ok(!draftDocumentTypes.includes('MBL'))
  assert.ok(!draftDocumentTypes.includes('CUSTOMS_DECLARATION'))
})
test('draft rendering separates user data from fixed template and labels nonofficial status', () => {
  const injection = '<script>alert(1)</script>'
  const p = buildOperationsDraft('Prealerta', [{ label: 'IDTRA', value: injection }], injection)
  assert.match(p.htmlContent, /BORRADOR INTERNO/)
  assert.ok(!p.htmlContent.includes(injection))
  assert.equal(JSON.parse(p.sampleDataJson).fields[0].value, injection)
})
