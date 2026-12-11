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
  assert.ok(view.includes('v-if="itineraryCurrent.canPrepare"'))
})
