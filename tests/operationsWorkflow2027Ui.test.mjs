import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('workflow commands are based on returned capabilities and current versions', () => {
  const view = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  for (const action of ['prepareWorkflow','createItineraryDraft','confirmLegActual','completeDestination','completeDocumentation']) {
    assert.ok(view.includes('operationsApi.' + action))
    assert.ok(api.includes(action + ':'))
  }
  assert.ok(view.includes('action.caseVersion !== current.caseVersion'))
  assert.ok(view.includes('section.canComplete'))
  assert.ok(view.includes('leg.canConfirmActuals'))
  assert.ok(view.includes('entry && entry !== to'))
})

test('destination shows a single sticky checklist and saves progress without requiring stage completion', () => {
  const view = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  const groups = read('src/modules/operations/utils/itineraryPresentation.ts')
  assert.ok(view.includes('operationsApi.saveDestinationDraft'))
  assert.ok(api.includes('/destination/draft'))
  assert.ok(view.includes('destinationDraftCurrent'))
  assert.ok(view.includes('destinationFieldGroups(section.destinationCompleted'))
  assert.ok(view.includes('ETA · itinerario compartido'))
  assert.ok(view.includes('ETD · itinerario compartido'))
  assert.ok(!view.includes('originInstantOffset(legDraft.'))
  assert.ok(view.includes('xl:sticky'))
  for (const title of ['Arribo y descarga','Días libres y devolución de equipo','Aduanas y liberaciones','Transporte local y entrega']) assert.ok(groups.includes(title))
})

test('destination date fields use DH date inputs in draft and completion', () => {
  const view=read('src/modules/operations/views/OperationsCaseDetailView.vue')
  assert.ok(view.includes("destinationFieldType(field.code) === 'date'"))
  assert.ok(view.includes(':type="destinationFieldType(field.code)"'))
})

test('destination common workflow has versioned API, evidence-backed fields and fixed shared checklist',()=>{
  const view=read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const api=read('src/modules/operations/services/operationsApi.ts')
  for(const method of ['caseDestinationCommon','destinationCommonOptions','saveDestinationCommon','completeLegacyDestination']) {
    assert.ok(view.includes('operationsApi.'+method))
    assert.ok(api.includes(method+':'))
  }
  for(const marker of ['commonDraftCurrent','commonPhases(section)','commonDayStatus(section,unit)','section.documentaryRelease.confirmed','destinationCanAdvance(section)','Validar gestiones','xl:sticky']) assert.ok(view.includes(marker),marker)
  assert.ok(view.includes('!stageCanAdvance(section.scope.stageId)'))
})
