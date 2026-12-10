import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync('src/modules/operations/' + path, 'utf8')
test('GCF uses explicit generation and avoids sending a free text autosave for owned consolidations', () => {
  const view = read('views/OperationsCaseDetailView.vue')
  assert.match(view, /originGcfFromConsolidation/)
  assert.match(view, /patch\.gcfMode = gcfMode/)
  assert.match(view, /patch\.gcfValue = originGcfManual\.value\.trim\(\)/)
  assert.match(view, /@click="saveOriginPlanning\(originGcfMode\)"/)
})
test('GCF annual configuration and hierarchy retain existing DH components', () => {
  const cases = read('views/OperationsCasesView.vue')
  const itinerary = read('views/OperationsItinerariesView.vue')
  assert.match(cases, /operationsApi\.configureGcfSequence/)
  assert.match(cases, /confirmedYear\.value === Number\(gcfYear\.value\)/)
  assert.match(itinerary, /gcfMasterCountry/)
  assert.match(itinerary, /key: 'gcfMaster'/)
  assert.match(itinerary, /key: 'gcf'/)
})
