import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('all operational tabs share one route and cargo card, without duplicate cargo commands', () => {
  for (const marker of ['data-stage-identity-card','data-stage-route-card','data-operational-cargo-card','data-stage-equipment-card','<OperationsCargoDetail ']) {
    assert.equal(source.split(marker).length, 2, marker)
  }
  const card = source.slice(source.indexOf('data-stage-route-card'), source.indexOf('data-transit-itinerary-card'))
  for (const tab of ['COORDINACION_ORIGEN','DOCUMENTACION','TRANSITO','DESTINO','FINANZAS','APERTURAS']) assert.ok(source.includes(tab))
  assert.ok(card.includes('sharedStageRouteFields'))
  assert.ok(card.includes("selectedTab === 'COORDINACION_ORIGEN' && level('COORDINACION_ORIGEN') === 'EDITABLE'"))
  assert.ok(card.includes("selectedTab === 'DOCUMENTACION' && documentationCargoEditable"))
  assert.ok(card.includes('saveDocumentationEdit'))
  assert.ok(card.includes(':stage="selectedTab"'))
  assert.ok(card.includes('record.version'))
  assert.ok(card.includes('cargoRefreshKey'))
})
