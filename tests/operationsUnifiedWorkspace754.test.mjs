import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('Destination uses full-width Origin-style cards for every authorized country and profile', () => {
  const destination = view.slice(view.indexOf('data-operations-destination-bento'), view.indexOf('<div v-else :class="selectedTab'))
  assert.ok(destination.indexOf('Ruta y datos de destino') < destination.indexOf('Consultar inventario regional'))
  assert.ok(!destination.includes('title="Inventario transversal"'))
  assert.match(destination, /data-destination-scope :data-destination-country="section.scope.country"/)
  assert.match(destination, /data-destination-profile :data-destination-country="section.countryCode"/)
  assert.match(destination, /data-destination-phase="phase"[^\n]*2xl:col-span-2/)
  assert.match(destination, /v-for="phase in destinationFieldGroups[^\n]*2xl:col-span-2/)
  assert.ok(destination.includes('commonEditing(section) ? \'\' : \'lg:grid-cols-3\''))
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
