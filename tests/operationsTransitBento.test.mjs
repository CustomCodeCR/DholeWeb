import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('Transit reuses the single responsive sticky DH checklist', () => {
  assert.ok(view.includes("selectedTab === 'RESUMEN' || selectedTab === 'TRANSITO' || originBento ? 'grid items-start"))
  assert.ok(view.includes("originBento || selectedTab === 'TRANSITO' ? 'xl:sticky"))
  assert.equal(view.split('<DhCard v-if="showDepartmentChecklist"').length, 2)
  for (const title of ['1. Información del expediente', '2. Itinerario por tramo', '3. Hitos y seguimiento', '4. Documentación y comunicaciones']) assert.ok(view.includes(title))
  assert.ok(view.includes('leg.actualTransit?.state'))
  assert.ok(view.includes('leg.arrivalDeviationDays == null'))
  assert.doesNotMatch(view, /setInterval\(/)
})

test('Transit exposes stage status, authorized itinerary setup and transport-specific arrival actions', () => {
  for (const label of ['Estado operativo de Tránsito', 'Confirmar aterrizaje', 'Confirmar arribo', 'Confirmar llegada', 'Editar datos del tramo', 'El servicio de itinerarios está deshabilitado']) assert.ok(view.includes(label))
  assert.ok(view.includes('transitArrivalLabel(leg.transportCode)'))
  assert.ok(view.includes('v-if="itineraryCurrent?.canPrepare"'))
  const itinerary = view.slice(view.indexOf('title="2. Itinerario por tramo"'), view.indexOf("selectedTab === 'TRANSITO' ? '3. Hitos y seguimiento'"))
  assert.doesNotMatch(itinerary, /@click="prepareWorkflow"/)
  assert.ok(itinerary.includes('disponible en Resumen'))
})

test('Transit tracking uses versioned persisted observations and independent legacy arrival actions', () => {
  for (const label of ['Editar datos de Tránsito','Estado específico de Tránsito','Última ubicación','Cruce fronterizo','Cambio de conductor o equipo','Transferir a Destino']) assert.ok(view.includes(label))
  for (const call of ['operationsApi.caseTransitTracking','operationsApi.saveTransitTracking','operationsApi.confirmTransitArrival','operationsApi.transferTransitDestination']) assert.ok(view.includes(call))
  assert.ok(view.includes('transitFormStale'))
})

test('Transit edits inside its DH card, keeps stale drafts visible and never opens an editor modal', () => {
  assert.doesNotMatch(view, /<DhModal :open="transitFormOpen"/)
  const card = view.slice(view.indexOf('data-operations-tracking-card'), view.indexOf('title="2. Itinerario por tramo"'))
  for (const token of ['#actions', 'label="Modificar datos"', 'data-transit-inline-editor', 'Finalizar edición', 'Descartar pendientes', 'transitFormStale', 'transitArrivalValid', 'submitTransitForm']) assert.ok(card.includes(token), token)
  assert.ok(view.includes('Finalice o descarte los cambios de Tránsito antes de cambiar de sección.'))
  assert.ok(view.includes('if (transitFormOpen.value && !transitBusy.value)'))
})


test('Maritime routine ETA and status updates do not require location or evidence', () => {
  assert.ok(view.includes("transitTrackingCurrent.value?.transport === 'MARITIME' && transitForm.value?.kind === 'TRACKING'"))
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
  assert.ok(view.includes('const caseTabItems = computed(() => tabs.map'))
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
