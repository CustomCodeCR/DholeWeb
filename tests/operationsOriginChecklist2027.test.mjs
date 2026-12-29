import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { originLayoutGroup, originFieldGroups } from '../src/modules/operations/utils/originOperationalFields.ts'
import { checklistPhaseGroups, checklistDisplayTitle } from '../src/modules/operations/utils/departmentChecklistGroups.ts'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('known rules are ordered and custom or future tasks never disappear or duplicate', () => {
  const rows = [
    { id: '1', code: 'ORIGIN_DEPARTURE' }, { id: '2', code: 'ORIGIN_2027_CONTACT' },
    { id: '3', code: 'ORIGIN_BOOKING' }, { id: '4', code: null },
    { id: '5', code: 'ORIGIN_2027_NOMINATION' }, { id: '6', code: 'FUTURE_RULE' },
    { id: '7', code: 'ORIGIN_BOOKING' },
  ]
  const groups = checklistPhaseGroups('COORDINACION_ORIGEN', rows)
  assert.deepEqual(groups.map(g => g.key), ['nomination', 'preparation', 'departure', 'other'])
  assert.deepEqual(groups.flatMap(g => g.rows.map(r => r.id)), ['5','2','3','7','1','4','6'])
  assert.equal(checklistPhaseGroups('APERTURAS', [{ code: 'SERVICE:INSURANCE' }])[0].key, 'services')
  assert.equal(checklistPhaseGroups('TRANSITO', [{ code: 'TRANSIT_2027_ARRIVAL_NOTICE' }])[0].key, 'arrival')
  assert.equal(checklistPhaseGroups('DOCUMENTACION', [{ code: 'DOC_2027_AIR_DRAFT' }])[0].key, 'drafts')
  assert.deepEqual(checklistPhaseGroups('TRANSITO', []), [])
})
test('same revision realtime reconciliation retains the checklist and avoids resetting selected groups', () => {
  const load = view.slice(view.indexOf('async function load(quiet'),view.indexOf('async function saveEdit()'))
  assert.match(load,/const retain = quiet && record.value\?\.id === detail.id && record.value.version === detail.version/)
  assert.match(load,/if \(!retain\) collaboration.value = null/)
  assert.match(load,/if \(!retain\) completeness.value = null/)
  assert.match(load,/JSON.stringify\(collaboration.value\) !== JSON.stringify\(x\)/)
  assert.match(view,/if \(collaborationBusy.value\) \{ collaborationRealtimePending = true; return \}/)
  assert.match(view,/collaborationRealtimePending = false; collaboration.value = null; resetCollaborationForms\(\)/)
  assert.doesNotMatch(view,/setInterval\(/)
})

test('active checklist only uses exact assigned stage and gates handoff using authoritative server counts', () => {
  assert.match(view,/isActiveChecklistStage\(stage.status\)/)
  assert.match(view,/stageChecklistGates\?\.find/)
  assert.doesNotMatch(view,/departmentCanAdvance\('COORDINACION_ORIGEN'\)/)
  assert.match(view,/:approval-revision="openingApprovalRevision"/)
  assert.match(view,/stageChecklistGate\(openingReviewStageId.value\)/)
  assert.doesNotMatch(view,/:can-edit="canEditSummary"/)
  assert.match(view,/stageCanAdvance\(section.stageId\)/)
})

test('maritime Origin uses one sticky right rail and places transfer after operational data', () => {
  assert.match(view, /const originMaritimeBento = computed\(\(\) => selectedTab.value === 'COORDINACION_ORIGEN' && \['FCL', 'LCL'\]\.includes\(record.value\?\.modalityCode \|\| ''\) && originMaritimeProfile.value\)/)
  assert.match(view, /title="Transferencia operativa" class="order-\[99\]/)
  assert.match(view, /data-stage-route-card[^\n]*title="Ruta y participantes"[^\n]*order-\[0\]/)
})

test('FCL and LCL reuse DH cards within the chronological timeline', () => {
  assert.match(view, /:is="originBento \? 'div' : DhCard"/)
  assert.match(view, /data-origin-maritime-bento-fields/)
  assert.equal((view.match(/class: originMaritimeGroupClass\(group.title\)/g)||[]).length, 2)
  assert.match(originLayoutGroup('Control de cutoffs').cardClass, /order-\[50\] 2xl:col-span-2/)
  assert.match(view, /title: 'Participantes del embarque · CRM', padding: 'sm'/)
  assert.match(view, /<OperationsStageTimeline/)
  assert.match(readFileSync(new URL('../src/modules/operations/components/OperationsStageTimeline.vue', import.meta.url), 'utf8'), /'dh-operational-timeline'/)
  assert.match(view, /type="datetime-local"/)
  assert.match(view, /originInstantWithOffset/)
  assert.doesNotMatch(view, /<DhModal :open="originEditing && !generalEditing/);
  assert.match(view, /label="Guardar cambios"[^>]+@click="finishOriginEditing"/);
  assert.match(view, /:class="originBento \? 'contents' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'"/)
})


test('FTL uses the shared sticky Bento rail but not maritime booking', () => {
  assert.match(view, /const originBento = computed\(\(\) => selectedTab.value === 'COORDINACION_ORIGEN' && \(originMaritimeProfile.value \|\| originRoadProfile.value \|\| originAirProfile.value\)\)/)
  assert.match(view, /v-if="originMaritimeBento" :title="'Preparación y booking'"/)
})


test('all modalities share the server document catalog and single upload action', () => {
  assert.match(view,/data-unified-document-registry title="Documentación"/)
  assert.match(view,/documentCatalog\.value\.find/)
  assert.match(view,/Subir documento/)
  assert.doesNotMatch(view,/v-for="item in originDocumentTypes"/)
})
test('LTL uses the existing Bento checklist rail and terrestrial documents', () => {
  assert.match(view, /const originLtlProfile = computed/)
  assert.match(view, /originLtlBento.value/)
  const consolidation = originFieldGroups('LTL', false, false).find(group => group.title === 'Consolidación LTL')
  assert.ok(consolidation)
  assert.ok(consolidation.fields.some(field => field.key === 'consolidationType'))
  assert.equal(originLayoutGroup(consolidation.title).title, 'Control de consolidación')
  assert.match(originLayoutGroup(consolidation.title).cardClass, /2xl:col-span-2/)
})

test('LTL and LCL use the shared itinerary selector; LTL never queries the Pricing LCL catalog', () => {
  assert.ok(view.includes("!['LCL', 'LTL'].includes(mode)"))
  assert.ok(view.includes('consolidationItinerariesForModality(mode)'))
  assert.ok(view.includes("if (mode === 'LCL')"))
  assert.ok(view.includes(':model-value="originPlanning.itineraryId"'))
  assert.ok(view.includes("originPlanning.value.consolidationId = row?.source === 'PRICING' ? row.id : ''"))
  assert.doesNotMatch(view, /setManualLtlConsolidation/)
})

test('FCL equipment uses shared paginated DH table and one cutoff calendar per fact', () => {
  assert.match(view, /<DhDataTable :sticky-actions="false" compact :columns="originContainerColumns" :rows="originContainerPageRows"/);
  assert.match(view, /label="Ver datos"/);
  assert.doesNotMatch(view, /label="Datos históricos del equipo"/)
  const cargo = readFileSync(new URL('../src/modules/operations/components/OperationsCargoDetail.vue', import.meta.url), 'utf8')
  assert.match(view, /data-operational-cargo-card[^\n]*'Datos de mercancía'/)
  assert.doesNotMatch(view, /originDetailsDraft\.equipment\[row\.index\]!\.containerNumber/)
  assert.match(cargo, /:rows="pagedEquipment"/)
  assert.match(cargo, /#cell-loadedDate/)
  assert.match(cargo, /physicalEquipmentCargo/)
  assert.doesNotMatch(cargo, /measurementsByEquipment/)
  assert.match(view, /originFclBento && originInstantFields.includes\(field.key\)/)
  assert.match(view, /originCutoffValue\(/)
  assert.match(view, /'Preparación y booking'/)
})

test('FCL exposes date-only departure and automatic handoff', () => {
  assert.match(view, /:title="originMaritimeBento \? 'Confirmación de salida y zarpe' : 'Confirmación de salida'"/)
  assert.match(view, /type="date" :label="'Fecha real de ' \+ originDepartureLabel"/)
  assert.match(view, /operationsApi.confirmOriginDeparture\(/)
  assert.doesNotMatch(view, /originDepartureEvidenceOptions/)
  assert.match(view, /actualDepartureDate: originDepartureDate.value/)
  assert.match(view, /Transferencia operativa/)
  assert.doesNotMatch(view, /checklist operativo está completo|operationsApi\.originTransitionChecklist/)
  assert.match(view, /origin.commercialBlockingEnabled/)
  assert.doesNotMatch(view, /departmentCanAdvance\('COORDINACION_ORIGEN'\)/)
  assert.match(view, /patch.status = \{expectedVersion: origin.value.progress\?\.version \?\? 0,statusCode:originStatus.value\}/)
})

test('Origin shares the FCL layout and preserves a saved consolidation during catalog failures', () => {
  assert.match(view, /function originGroupTitle/)
  assert.match(view, /if \(value && !row\) return/)
  assert.match(view, /@click="loadConsolidationCatalog"/)
  assert.match(view, /Se conserva el consolidado registrado/)
})

test('all origin modes share full-width phases and common summary position in read and edit', () => {
  for (const mode of ['FCL','LCL','FTL','LTL','AIR','AIRCONSOL']) {
    for (const group of originFieldGroups(mode,true,true,true)) {
      assert.match(originLayoutGroup(group.title).cardClass, /2xl:col-span-2/)
    }
  }
  for (const title of ['Información real de mercancía','Carga recibida y condiciones']) {
    assert.equal(originLayoutGroup(title).title,'Información real de mercancía')
    assert.match(originLayoutGroup(title).cardClass,/order-\[14\]/)
    assert.equal(originLayoutGroup(title).fieldClass,'lg:grid-cols-3')
  }
  for (const title of ['Documentación LCL','Referencias documentales terrestres','Guías aéreas','Documentación y seguimiento']) assert.equal(originLayoutGroup(title).title,'Documentación y seguimiento')
  assert.match(view,/data-stage-identity-card[^\n]*order-\[1\] 2xl:col-span-2/)
  assert.doesNotMatch(view,/order-\[90\] 2xl:col-span-1/)
  assert.equal((view.match(/data-operational-cargo-card/g) || []).length, 1)
  assert.equal((view.match(/originLayoutGroup\(group.title\).fieldClass/g)||[]).length,2)
  assert.equal((view.match(/originInlineWeight && !originFullEquipmentMeasurements && originCargoGroup\(group.title\)/g)||[]).length,2)
})


test('FTL origin presents one editable source for cargo weight and shipping references', () => {
  assert.equal((view.match(/originHasShippingReferences && !originFclBento && !originFtlBento/g)||[]).length, 3)
  assert.match(view, /const originFtlEquipmentWeightKg = computed/)
  assert.match(view, /weights.some\(weight => weight == null\)/)
  assert.match(view, /if \(originFtlWeightFromEquipment.value\) \{\s*patch.actualWeightValue = pendingWeightKg.value\s*patch.actualWeightUnit = 'KG'/)
  assert.match(view, /<template v-if="!originFtlWeightFromEquipment">/)
  assert.match(view, /!originBento \|\| originProfileError \|\| originProfileCurrent\?\.profile.isProvisional/)
  const documentVisibility = view.match(/v-show="(\['DOCUMENTACION','DESTINO','RESUMEN'\]\.includes\(selectedTab\)[^"]*)"/)?.[1]
  assert.ok(documentVisibility, 'protected document card must have a visibility guard')
  const visibilityConditions = documentVisibility.split(' || ')
  for (const condition of ["['DOCUMENTACION','DESTINO','RESUMEN'].includes(selectedTab)", 'protectedDocumentsError', 'registryHasRows', 'canUploadCaseDocuments', 'documentAction', 'previewFile', 'protectedDownloadError']) {
    assert.ok(visibilityConditions.includes(condition), `protected document card must stay visible for ${condition}`)
  }
})


test('air omits POD, road can edit distinct destination, checklist titles omit display-only prefixes', () => {
  assert.match(view, /key !== 'pod' \|\| originRouteDraft.value.transportType !== 'AIR'/)
  assert.match(view, /Destino final \/ POD \(opcional\)/)
  assert.match(view, /seedSingleFtlCargoDescription\(originDetailsDraft.value\)/)
})


test('checklist titles strip technical prefixes without changing ordinary descriptions', () => {
  assert.equal(checklistDisplayTitle('TER-04 · Validar peso y volumen'), 'Validar peso y volumen')
  assert.equal(checklistDisplayTitle('AER-02: Confirmar vuelo'), 'Confirmar vuelo')
  assert.equal(checklistDisplayTitle('Confirmar peso real de la carga'), 'Confirmar peso real de la carga')
})


test('road and air departure reuse the same date-only command and road coordination is data-driven', () => {
  assert.match(view, /const canRecordOriginDeparture = computed\(\(\) => originBento.value/)
  assert.match(view, /v-if="originBento && origin" :title="originMaritimeBento/)
  assert.match(view, /actualDepartureDate: originDepartureDate.value/)
  assert.match(view, /originInternationalRoad.value/)
  assert.match(view, /originExportCoordinationRequired.value/)
  for (const mode of ['FTL','LTL']) {
    const fields = originFieldGroups(mode,false,false).flatMap(g=>g.fields)
    for (const key of ['roadDocumentsSentDate','roadExportConfirmedDate','roadBorderDate']) assert.equal(fields.filter(f=>f.key===key && f.type==='date').length,1)
  }
})

test('opening navigation and equipment rendering use operational state', () => {
  assert.match(view, /tab.code !== 'APERTURAS' \|\| !openingCompleted.value/)
  assert.match(view, /openingCompleted \? summaryDetail = 'validacion'/)
  assert.match(view, /:shipment="operationalShipment" :refresh-key="cargoRefreshKey"/)
  assert.match(view, /:stage-id="selectedTab === 'COORDINACION_ORIGEN' \? selectedOriginStageId : undefined"/)
  assert.match(view, /aria-label="Checklist del equipo"[\s\S]*?label="Añadir tarea"/)
})
