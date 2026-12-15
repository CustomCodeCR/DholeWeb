import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { orderDestinationFormPhases } from '../src/modules/operations/utils/departmentChecklistGroups.ts'
import { originLayoutGroup } from '../src/modules/operations/utils/originOperationalFields.ts'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('Destination uses full-width Origin-style cards for every authorized country and profile', () => {
  const destination = view.slice(view.indexOf('data-operations-destination-bento'), view.indexOf('<div v-else :class="selectedTab'))
  assert.ok(destination.indexOf('Ruta y datos del embarque') < destination.indexOf('Consultar inventario regional'))
  assert.ok(!destination.includes('title="Inventario transversal"'))
  assert.match(destination, /data-destination-scope :data-destination-country="section.scope.country"/)
  assert.match(destination, /data-destination-profile :data-destination-country="section.countryCode"/)
  assert.match(destination, /data-destination-phase="phase"[^\n]*2xl:col-span-2/)
  assert.match(destination, /v-for="phase in destinationFieldGroups[^\n]*2xl:col-span-2/)
  assert.ok(destination.includes('grid gap-3 sm:grid-cols-2 lg:grid-cols-3'))
  assert.ok(destination.includes('label="Iniciar gestión"'))
  assert.ok(destination.includes('@click="startDestinationCommon(section)"'))
  assert.ok(destination.indexOf('label="Guardar avance"') < destination.indexOf('v-for="phase in commonPhases(section)"'))
  assert.ok(view.includes('operationsApi.startDestinationCommon(snapshot.caseId'))
  assert.ok(destination.includes('Editable según permisos'))
  assert.ok(destination.includes('section.checks.every(c=>c.complete)'))
  assert.ok(destination.includes('destinationCanAdvance(section)'))
})
test('QUO and Documentation prioritize grouped information and retain cost and document actions', () => {
  const quo = view.slice(view.indexOf('data-quo-bento'), view.indexOf('data-operations-destination-bento'))
  assert.match(quo, /title="Ruta cotizada"[^\n]*col-span-full[^\n]*lg:grid-cols-3/)
  assert.match(quo, /data-quo-field-group/)
  assert.ok(quo.includes('saveSelectedCostChecks'))
  assert.ok(quo.includes('Registrar cargo adicional'))
  assert.ok(view.indexOf("'4. Registro documental y versiones'") < view.indexOf('title="Documentación terrestre"'))
  assert.ok(view.includes('label="Completar documentación"'))
  assert.match(view, /data-transit-route-card[^\n]*padding="compact"/)
  assert.equal(view.split('<DhCard v-if="showDepartmentChecklist"').length, 2)
  assert.doesNotMatch(view, /setInterval\(/)
})

test('Destination uses the existing protected upload flow and conditional reexport fields', () => {
  assert.ok(view.includes('owner.stageId===section.scope.stageId'))
  assert.ok(view.includes("selectCaseTab('DOCUMENTACION')"))
  assert.ok(view.includes("openDocumentAction('upload')"))
  assert.ok(view.includes('documentUploadOwner.value=owner.departmentCode'))
  assert.ok(view.includes('label="Registrar documentos"'))
  assert.ok(view.includes("values?.PA_EXIT_REEXPORT_APPLIES==='YES'"))
  for (const code of ['PA_DMC_EXIT','DUCA_T','DUCA_F','REEXPORT_CERTIFICATE','CR_DUA_ANTICIPATED','CR_DUA_REDESTINATION']) assert.ok(view.includes(code+':'))
})

test('Future Transit and Destination checklists reuse generic read-only summary rules', () => {
  assert.ok(view.includes('snapshot.checklistSummary?.plannedActivities'))
  assert.ok(view.includes("stageId: 'reference:' + plan.departmentCode, teamId: ''"))
  assert.ok(view.includes("if (checklistTeam.value || !['TRANSITO','DESTINO'].includes(selectedTab.value)) return teamPlans"))
  assert.ok(view.includes('row.task && canCompleteTask(row.task)'))
  assert.ok(view.includes('plan:reference:'))
  assert.match(view, /data-transit-arrival-card[^\n]*order-\[95\]/)
  assert.match(view, /data-operations-tracking-card[^\n]*order-\[20\]/)
  assert.match(view, /data-destination-route-card[^\n]*padding="compact"/)
  const destination = view.slice(view.indexOf('data-operations-destination-bento'), view.indexOf('<div v-else :class="selectedTab'))
  assert.ok(destination.includes('v-for="field in originRouteFields"'))
  assert.ok(destination.includes(':columns="originContainerColumns"'))
})

test('Destination forms follow the same country checklist phase order without adding or losing fields', () => {
  assert.deepEqual(orderDestinationFormPhases('COSTA_RICA', [2,5,7,4,3,6,1]), [1,6,7,3,4,2,5])
  assert.deepEqual(orderDestinationFormPhases('PANAMA', [14,2,13,12,4,3,11,10,9,1,5]), [1,9,3,10,11,4,12,13,2,5,14])
  assert.deepEqual(orderDestinationFormPhases('REGIONAL', [5,2,18,4,17,19,3,1,16,15]), [15,16,1,3,19,17,4,18,2,5])
  assert.deepEqual(orderDestinationFormPhases('REGIONAL', [15,3,4,8,5]), [15,3,4,5,8])
  assert.deepEqual(orderDestinationFormPhases('COSTA_RICA', []), [])
  assert.match(view, /const commonPhases = .*orderDestinationFormPhases/)
})
test('Origin preparation and cargo confirmation precede booking and consolidation', () => {
  for (const name of ['Preparación LCL','Preparación y reserva terrestre','Preparación y reserva aérea']) assert.match(originLayoutGroup(name).cardClass, /order-\[10\]/)
  for (const name of ['Información real de mercancía','Carga recibida y condiciones','Mercancía y dimensiones']) assert.match(originLayoutGroup(name).cardClass, /order-\[15\]/)
  for (const name of ['Consolidación LCL','Consolidación LTL']) assert.match(originLayoutGroup(name).cardClass, /order-\[46\]/)
  assert.equal(view.split('title="Preparación · Carga lista"').length, 3)
})
