import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('Transit reuses the single responsive sticky DH checklist', () => {
  assert.ok(view.includes("selectedTab === 'RESUMEN' || selectedTab === 'TRANSITO' || originBento || selectedTab === 'COORDINACION_ORIGEN' || selectedTab === 'APERTURAS' || selectedTab === 'FINANZAS' ? 'grid items-start"))
  assert.ok(view.includes("originBento || selectedTab === 'TRANSITO' || selectedTab === 'COORDINACION_ORIGEN' || selectedTab === 'APERTURAS' || selectedTab === 'FINANZAS' ? 'xl:sticky"))
  assert.equal(view.split('<DhCard v-if="showDepartmentChecklist"').length, 2)
  for (const title of ['Ruta y datos del embarque', 'Itinerario y referencias de Origen', 'Revisión de los datos de Origen', 'Itinerario por tramo', 'Estado operativo de Tránsito', 'Hitos y seguimiento', 'Documentación y comunicaciones']) assert.ok(view.includes(title))
  assert.ok(view.includes('leg.actualTransit?.state'))
  assert.ok(view.includes('leg.arrivalDeviationDays == null'))
  assert.doesNotMatch(view, /setInterval\(/)
})

test('Transit exposes stage status, authorized itinerary setup and transport-specific arrival actions', () => {
  for (const label of ['Estado operativo de Tránsito', 'Confirmar aterrizaje', 'Confirmar arribo', 'Confirmar llegada', 'Editar datos del tramo', 'El servicio de itinerarios está deshabilitado']) assert.ok(view.includes(label))
  assert.ok(view.includes('transitArrivalLabel(leg.transportCode)'))
  assert.ok(view.includes('v-if="itineraryCurrent?.canPrepare"'))
  const itinerary = view.slice(view.indexOf('data-transit-itinerary-card'), view.indexOf('data-operations-tracking-card'))
  assert.ok(itinerary.includes('data-transit-connection-plan'))
  assert.ok(itinerary.includes('@click="saveConnectionPlan"'))
  assert.ok(itinerary.includes('Registrar el itinerario no confirma ningún arribo.'))
})

test('Transit tracking uses versioned persisted observations and independent legacy arrival actions', () => {
  for (const label of ['Editar datos de Tránsito','Estado específico de Tránsito','Última ubicación','Cruce fronterizo','Cambio de conductor o equipo','Cerrar Tránsito y transferir a Destino']) assert.ok(view.includes(label))
  for (const call of ['operationsApi.caseTransitTracking','operationsApi.saveTransitTracking','operationsApi.confirmTransitArrival','operationsApi.transferTransitDestination']) assert.ok(view.includes(call))
  assert.ok(view.includes('transitFormStale'))
})

test('Transit edits inline and keeps stale drafts visible', () => {
  assert.doesNotMatch(view, /<DhModal :open="!!transitForm"/)
  const card = view.slice(view.indexOf('data-operations-tracking-card'), view.indexOf('data-operations-milestones'))
  for (const token of ['#actions', 'label="Modificar datos"', 'data-transit-inline-editor', 'Guardar cambios', 'Cancelar', 'transitFormStale', 'submitTransitForm']) assert.ok(card.includes(token), token)
  assert.ok(view.includes('Finalice o descarte los cambios de Tránsito antes de cambiar de sección.'))
  assert.ok(view.includes('if (transitFormOpen.value && !transitBusy.value)'))
})


test('Routine ETA and status updates are independent of evidence-required events', () => {
  assert.ok(view.includes("transitForm.value?.kind === 'TRACKING'"))
  assert.ok(view.includes("current.transport !== 'MARITIME'"))
  assert.ok(view.includes("!nextUpdateAt && !legacyEta"))
  assert.ok(view.includes('(!transitRoutineUpdate.value && (!form.location.trim() || !form.detail.trim()))'))
  assert.ok(view.includes('Última ubicación (opcional)'))
  assert.ok(view.includes('Observaciones (opcional)'))
  assert.ok(view.includes("openingField('eta', openingData) || 'Por confirmar'"))
})


test('Origin review reuses the inherited data card and a versioned server command', () => {
  for (const marker of ['operationsApi.reviewTransitOrigin', 'Confirmar revisión', 'Origen revisado', 'Motivo de la nueva revisión', 'transitReviewVersion !== transitTrackingCurrent']) assert.ok(view.includes(marker))
})


test('Transit review displays the persisted case-level consolidation without inventing a leg association', () => {
  assert.ok(view.includes('Consolidado del expediente · Origen'))
  assert.ok(view.includes('Referencia general, no asignada a un tramo'))
  assert.ok(view.includes('openingData.externalConsolidationReference'))
})


test('Direct land and air retain Transit tab and use the existing Origin assignment', () => {
  assert.ok(view.includes("ownerDepartment === 'COORDINACION_ORIGEN'"))
  assert.ok(view.includes("const caseTabItems = computed(() => tabs.filter(tab => !documentOnlyAccess.value || tab.code === 'DOCUMENTACION')"))
  assert.ok(view.includes("selectedTab.value === 'TRANSITO' && directOriginTracking.value ? 'COORDINACION_ORIGEN'"))
  assert.ok(view.includes(`v-if="selectedTab === 'TRANSITO'" data-operations-tracking-card`))
  assert.ok(view.includes('Gestionado por el mismo equipo y operativo de Origen, sin reasignación.'))
  assert.ok(view.includes('stage.departmentCode === selectedOwnerDepartment.value'))
  assert.ok(view.includes('s.departmentCode === selectedOwnerDepartment.value'))
  assert.ok(view.includes('selectedOwnerDepartment.value, currentResponsibility.value?.teamId'))
  assert.ok(!view.includes("selectedTab === 'COORDINACION_ORIGEN' && directOriginTracking"))
  assert.ok(view.includes("form.eta === form.initialEta"))
  assert.equal(view.split('data-operations-tracking-card').length, 2)
})


test('Documentation-only access removes every other case tab and refuses navigation', () => {
  assert.ok(view.includes("access.value.length === 1 && access.value[0]?.code === 'DOCUMENTACION'"))
  assert.ok(view.includes("tabs.filter(tab => !documentOnlyAccess.value || tab.code === 'DOCUMENTACION')"))
  assert.ok(view.includes("if (documentOnlyAccess.value && key !== 'DOCUMENTACION') return"))
  assert.ok(view.includes("if (documentOnlyAccess.value) selectedTab.value = 'DOCUMENTACION'"))
})

test('Transit matches Origin cards in process order, with separate arrival and same server guards', () => {
  const markers = ['data-transit-route-card', 'data-transit-reference-card', 'data-transit-road-card', 'data-transit-equipment-card', 'data-transit-review-card', 'data-transit-itinerary-card', 'data-operations-tracking-card', 'data-operations-milestones', 'data-transit-communications-card', 'data-transit-arrival-card']
  const orders = [0, 5, 6, 7, 8, 10, 20, 30, 40, 95]
  for (const [index, marker] of markers.entries()) {
    const position = view.indexOf(marker)
    assert.ok(position >= 0, marker)
    assert.ok(view.slice(position, view.indexOf('>', position)).includes('order-[' + orders[index] + ']'), marker)
    assert.equal(view.split(marker).length,2,marker)
  }
  const tracking = view.slice(view.indexOf('data-operations-tracking-card'), view.indexOf('data-operations-milestones'))
  let last = -1
  for (const marker of ['Estado del transporte', 'Salida real · Origen', 'ETA revisada · equipo responsable', 'Última ubicación', 'Último seguimiento', 'Próxima actualización']) {
    const position = tracking.indexOf(marker)
    assert.ok(position > last, marker)
    last = position
  }
  assert.doesNotMatch(tracking, /@click="openTransitArrival"|@click="openTransitHandoff"/)
  const arrival = view.slice(view.indexOf('data-transit-arrival-card'), view.indexOf('<div v-if="selectedTab !== \'DOCUMENTACION\'"', view.indexOf('data-transit-arrival-card')))
  for (const marker of ['Llegada real', 'Tiempo de tránsito real', 'transitTrackingCurrent.canConfirmArrival', 'transitTrackingCurrent.canHandoff', 'stageCanAdvance(transitTrackingCurrent.stageId)', 'transitHandoffReady', 'data-transit-arrival-editor', 'transitArrivalValid', 'transitFormStale', 'submitTransitForm']) assert.ok(arrival.includes(marker), marker)
})
test('Costa Rica destination renders export separately from arrival and keeps warehouse receipt calculation', () => {
  for (const marker of ['LOCAL_EXPORT','Gestión local de exportación','commonReceiptDifference','Bultos registrados en el expediente','Completar gestión local de exportación']) assert.ok(view.includes(marker), marker)
})

test('Destination shares the Origin responsive card grid and the existing sticky checklist', () => {
  assert.ok(view.includes("selectedTab === 'DESTINO' || selectedTab === 'RESUMEN' || selectedTab === 'TRANSITO' || originBento || selectedTab === 'COORDINACION_ORIGEN' || selectedTab === 'APERTURAS' || selectedTab === 'FINANZAS' ? 'grid items-start"))
  assert.ok(view.includes("selectedTab === 'DESTINO' || originBento || selectedTab === 'TRANSITO' || selectedTab === 'COORDINACION_ORIGEN' || selectedTab === 'APERTURAS' || selectedTab === 'FINANZAS' ? 'xl:sticky"))
  const destination = view.slice(view.indexOf('data-operations-destination-bento'), view.indexOf('<div v-else :class="selectedTab', view.indexOf('data-operations-destination-bento')))
  for (const marker of ['class="contents"', 'data-destination-stage-header', 'Requisitos del perfil operativo', 'Hitos y seguimiento', 'section.canComplete', 'destinationCanAdvance(section)']) assert.ok(destination.includes(marker), marker)
  assert.ok(view.includes('<OperationsStageTimeline nested :steps="destinationSteps(section)"'))
  assert.doesNotMatch(view, /<summary[^>]*>Información heredada del embarque/)
  assert.ok(view.includes("['COORDINACION_ORIGEN','TRANSITO','DESTINO'].includes(selectedTab) && showDepartmentChecklist"))
  assert.equal(view.split('<DhCard v-if="showDepartmentChecklist"').length, 2)
})

test('Transit recovers historical catalog references, prefers the latest saved observation on timestamp ties and exposes arrival notice actions', () => {
  for (const marker of ['role:\'pol\'', 'role:\'poe\'', 'role:\'pod\'', 'canonicalId', 'transitLatestLocation', '].reverse().sort', 'Generar aviso de arribo', 'Registrar aviso de arribo', 'transitNoticeGeneration']) assert.ok(view.includes(marker), marker)
})


test('Real movements retain offsets while itinerary estimates use DH date selectors', () => {
  for (const field of ['workflowAction.actualAt']) {
    assert.ok(view.includes(':model-value="originInstantLocal(' + field + ')" type="datetime-local"'), field)
    assert.ok(view.includes('originInstantWithLocal(' + field + ', $event)'), field)
    assert.ok(view.includes('originInstantWithOffset(' + field + ', String($event'), field)
  }
  assert.ok(view.includes('actualAt: originInstantWithLocal(\'\', localTransitDate(new Date().toISOString()))'))
  assert.doesNotMatch(view, /<DhInput v-model="workflowAction\.actualAt"/)
  for (const field of ['legDraft.etd', 'legDraft.eta', 'originPlanning.etd', 'originPlanning.eta']) {
    assert.ok(view.includes('v-model="' + field + '" type="date"'), field)
    assert.ok(!view.includes('originInstantWithOffset(' + field), field)
  }
  assert.ok(view.includes('action.evidence.trim().length < 10'))
  assert.ok(view.includes('actualAt: action.actualAt'))
})


test('Actual confirmation exposes authoritative blockers and normalizes the selected instant', () => {
  const api = readFileSync(new URL('../src/modules/operations/services/operationsApi.ts', import.meta.url), 'utf8')
  for (const marker of ['workflowActualScope', 'actualConfirmationBlockCode', 'workflowFailure(cause)', 'OPERATIONS_ORIGIN_NOT_COMPLETED', 'OPERATIONS_CASE_VERSION_CONFLICT', 'OPERATIONS_PREVIOUS_ARRIVAL_REQUIRED']) assert.ok(view.includes(marker), marker)
  assert.ok(api.includes('new Date(input.actualAt).toISOString()'))
  assert.doesNotMatch(view, /No se pudo confirmar\. Revisa los requisitos del servidor/)
})


test('Intermediate destination blocker exposes authorized destination navigation without bypassing ACL', () => {
  assert.ok(view.includes("section.kind === 'ENTRY_TRANSFER' && !section.destinationCompleted"))
  assert.ok(view.includes('v-if="previousDestination(leg)"'))
  assert.ok(view.includes('Ir a gestión intermedia'))
  assert.ok(view.includes("selectCaseTab('DESTINO')"))
  assert.ok(view.includes('La transferencia final se habilita al confirmar la llegada al último destino.'))
})


test('Panama owns the terrestrial leg and reuses the versioned workflow and tracking commands', () => {
  assert.ok(view.includes("leg.ownerDepartment === 'PANAMA'"))
  assert.ok(view.includes('data-panama-road-card'))
  assert.ok(view.includes('data-panama-tracking-card'))
  assert.ok(view.includes('Validar gestión local y habilitar salida terrestre'))
  assert.ok(view.includes('Confirmar llegada y transferir a destino'))
  assert.ok(view.includes("operationsApi.caseTransitTracking(detail.id, 'PANAMA')"))
  assert.ok(view.includes("transitTrackingCurrent.value?.ownerDepartment === 'PANAMA'"))
  assert.ok(view.includes('v-for="leg in sharedItineraryLegs"'))
  assert.ok(view.includes('v-if="selectedTab === \'TRANSITO\'" data-transit-arrival-card'))
  assert.ok(!view.includes('!itineraryCurrent?.panamaHandoff" data-transit-arrival-card'))
})


test('Destination handoff remains visible and uses the server-authorized Panama recovery action', () => {
  const arrival = view.slice(view.indexOf('data-transit-arrival-card'), view.indexOf('<div v-if="selectedTab !== \'DOCUMENTACION\'"', view.indexOf('data-transit-arrival-card')))
  assert.ok(arrival.includes('order-[95]'))
  assert.ok(view.includes('Cerrar Tránsito y transferir a Panamá'))
  assert.ok(arrival.includes('transitHandoffLabel'))
  assert.ok(arrival.includes('panamaHandoffPending'))
  assert.ok(arrival.includes('No hay una versión vigente del seguimiento'))
  assert.ok(view.includes('!(handoff && transitHandoffReady.value)'))
  assert.ok(view.includes("if (handoff && hasAuthorizedDestination.value) selectCaseTab('DESTINO')"))
  assert.ok(view.includes('OPERATIONS_PANAMA_HANDOFF_BLOCKED'))
})


test('Transit closure stays in the operational panel and outside the sticky checklist', () => {
  assert.equal(view.includes('data-transit-checklist-handoff'), false)
  assert.doesNotMatch(view.slice(view.indexOf('ref="departmentChecklistAnchor"')), /@click="openTransitHandoff"/)
  assert.ok(view.includes('title="Cierre de Tránsito y transferencia"'))
  assert.ok(view.includes(':open="!!transitHandoffForm"'))
  assert.ok(view.includes('label="Confirmar transferencia" @click="submitTransitForm"'))
  assert.ok(view.includes('transitTrackingCurrent.value?.stageStatus'))
  assert.ok(view.includes('transitTrackingCurrent.value?.handoffCompleted'))
  assert.ok(view.includes("transitHandoffStageStatus.value === 'COMPLETED'"))
  assert.ok(!view.includes('!itineraryCurrent?.panamaHandoff" data-transit-arrival-card'))
})


test('Unauthorized operational departments are omitted from the navigation', () => {
  assert.ok(view.includes(".filter(tab => ['READ_ONLY', 'EDITABLE'].includes(level(tab.code)))"))
  assert.ok(view.includes("if (!tab || level(tab.code) === 'LOCKED' || level(tab.code) === 'NOT_APPLICABLE') return"))
})

test('Shared HUB itinerary is rendered once in all authorized operational workspaces', () => {
  const card = view.slice(view.indexOf('data-transit-itinerary-card'), view.indexOf('data-operations-destination-bento'))
  assert.ok(card.includes('Ruta HUB prevista'))
  assert.ok(card.includes('standardHubDraft'))
  assert.ok(view.includes("['COORDINACION_ORIGEN','TRANSITO','DESTINO'].includes(selectedTab)"))
  assert.ok(card.includes('v-for="leg in sharedItineraryLegs"'))
})
test('Refreshing the case retains an edited estimate draft and prevents stale writes', () => {
  assert.ok(view.includes('if (legDirty.value || legSaving.value)'))
  assert.ok(view.includes('legStale.value = legStale.value || !retain'))
  assert.ok(view.includes('@click="cancelLegEstimates"'))
})

test('Shared planner estimates use the existing DH editor while execution remains owner-projected', () => {
  assert.ok(view.includes('const sharedItineraryLegs = computed'))
  assert.ok(view.includes('current.sharedPlanningLegs ?? []'))
  assert.ok(view.includes("selectedTab.value === 'TRANSITO' ? transitOwnedLegs.value : []"))
  assert.ok(view.includes('v-for="leg in sharedItineraryLegs"'))
})

test('HUB plan revision uses the same editor and an explicit optimistic replan contract',()=>{
  assert.ok(view.includes('current.canRevisePlan'))
  assert.ok(view.includes('Modificar planificación HUB'))
  assert.ok(view.includes('reviseExisting:d.reviseExisting'))
  assert.ok(view.includes('fixedEntryId'))
})


test('Transit identifies responsible department and exposes server checklist blockers', () => {
  assert.ok(view.includes('Responsable: {{ summaryDepartmentLabel(leg.ownerDepartment) }}'))
  assert.ok(view.includes("leg.canConfirmActuals && (!leg.ownerDepartment || leg.ownerDepartment === 'TRANSITO')"))
  assert.ok(view.includes('stageChecklistGate(id)?.pendingCodes'))
  assert.ok(view.includes('v-for="reason in checklistGateReasons"'))
})

 test('destination road card uses the actual authorized owner rather than a fixed country list', () => {
  assert.ok(view.includes("leg.ownerDepartment !== 'TRANSITO' && leg.ownerDepartment !== 'COORDINACION_ORIGEN'"))
  assert.ok(view.includes("summaryDepartmentLabel(leg.ownerDepartment || '') + ' · Continuación terrestre'"))
})

test('arrival notice is optional in transit UI and stage blockers remain authoritative', () => {
  assert.ok(view.includes('El aviso de arribo es opcional y no impide transferir a Destino.'))
  assert.ok(view.includes('Opcional · No bloqueante'))
  assert.ok(view.includes('stageChecklistGate(id)?.pendingCodes'))
})
