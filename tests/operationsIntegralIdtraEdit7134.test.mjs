import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
const detail = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
const opening = readFileSync(new URL('../src/modules/operations/views/OperationsManualCreateView.vue', import.meta.url), 'utf8')

test('changing transport resets incompatible terminals and shipment without retaining maritime Incoterm', () => {
  const draft = { transportType: 'MARITIME', shipmentType: 'FCL', pol:'sea1', poe:'sea2', pod:'land1', incoterm:'FOB', equipmentJson:'[{}]' }
  const source = detail.slice(detail.indexOf('function originTerminalFor('), detail.indexOf('const originRouteReady'))
  const selectTransport = runInNewContext(stripTypeScriptTypes(source + '\nselectOriginTransport'), {
    originRouteDraft:{value:draft},
    originShipmentOptions: value => value === 'ROAD' ? [{value:'FTL'}, {value:'LTL'}] : [{value:'FCL'}],
    selectOriginShipment(value) { draft.shipmentType = value; draft.equipmentJson = '[]' },
    originIncotermOptions:{value:[{value:'FCA'}]}
  })
  selectTransport('ROAD')
  assert.deepEqual([draft.pol, draft.poe, draft.incoterm, draft.shipmentType], ['', '', '', ''])
  assert.equal(draft.pod, 'land1')
  assert.equal(draft.equipmentJson, '[]')
})

test('existing opening selection updates label and canonical catalog identity in the same payload', () => {
  const form = { value: { pol: 'Old', polCatalogId:'old', polCatalogCode:'old-code', polTerminalType:'CY' } }
  const source = opening.slice(opening.indexOf('function syncSelectedRoute('), opening.indexOf('watch(selectedPol, id => syncSelectedRoute'))
  const sync = runInNewContext(stripTypeScriptTypes(source + '\nsyncSelectedRoute'), {
    form, lookupLabel:()=>'New', catalogCode:()=>'NEW_SD', selectedRouteType:()=>'SD', restoringOpening:false
  })
  sync('pol','new-id')
  assert.deepEqual(form.value, {pol:'New',polCatalogId:'new-id',polCatalogCode:'NEW_SD',polTerminalType:'SD'})
})

test('route, classification, equipment and assignment changes are confirmed together through the existing versioned endpoint', () => {
  const autosave = detail.slice(detail.indexOf('function queueOriginAutosave()'), detail.indexOf('watch([() => originRouteDraft.value.transportType'))
  assert.doesNotMatch(autosave, /setTimeout|saveOriginPlanning\(/)
  const finish = detail.slice(detail.indexOf('async function finishOriginEditing()'), detail.indexOf('function discardOriginEditing()'))
  assert.match(finish, /await saveOriginPlanning\(\)/);assert.match(finish, /await commitStageCargo\(version\)/); assert.match(finish, /const version = ownSavedVersion/); assert.match(finish, /record.value\?\.version !== version/)
  const save = detail.slice(detail.indexOf('async function saveOriginPlanning('), detail.indexOf('const weightUnitOptions'))
  for (const field of ['route','incoterm','transportType','shipmentType','equipment','assignmentStageId','assignmentTeamId']) {
    assert.ok(save.includes('patch.' + field), 'missing patch field ' + field)
  }
  assert.doesNotMatch(save,/patch\.(?:originUserId|assignmentUserId|originTeamId)\s*=/)
  assert.match(save,/isGeneral && originAssignmentChanged.value && canEditOriginAssignment.value/)
  assert.match(save,/operationsApi.updateOriginPlanning\(detail.id, patch\)/)
  assert.match(save,/refreshOriginSnapshot\(saved.version, submitted\)/)
})
