import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { costCategoryLabel, chargeBasisLabel } from '../src/modules/operations/utils/costCheckPresentation.ts'
test('translate categories and billing bases without inventing unknown labels', () => {
  assert.equal(costCategoryLabel('DestinationCharge'), 'Destino')
  assert.equal(costCategoryLabel('Flete'), 'Flete')
  assert.equal(costCategoryLabel('OriginCharge'), 'Origen')
  assert.equal(chargeBasisLabel('PerContainer'), 'Por contenedor')
  assert.equal(chargeBasisLabel('PerShipment'), 'Por embarque')
  assert.equal(chargeBasisLabel('PerDocument'), 'Por documento')
  assert.equal(chargeBasisLabel('PerChargeableCbm'), 'Por CBM cobrable')
  assert.equal(chargeBasisLabel('unknown'), 'Unidad por confirmar')
})
test('actions rely on server permission and save against snapshot revision', () => {
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
  assert.match(view, /row\.validation\?\.canValidate/)
  assert.match(view, /operationsApi\.saveCostCheck/)
  assert.match(view, /commercialRevision: draft\.commercialRevision/)
  assert.match(view, /label="Sí coincide"/)
  assert.match(view, /label="No coincide"/)
  assert.match(view, /label="No aplica"/)
  assert.match(view, /status: draft.status === 'NOT_APPLICABLE' \? 'CHANGED'/)
  assert.match(view, /:rows="group.rows"/)
  assert.match(view, /row.validation\.confirmedAmount/)
  assert.match(view, /row.validation\.requestedAmount/)
})

test('cost check modal uses same currency resolver as QUO table', () => {
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
  assert.match(view, /currencyName: row\.currencyName/)
  assert.ok((view.match(/currency\(checkDraft\.currencyCode, checkDraft\.currencyName\)/g) || []).length >= 2)
  assert.doesNotMatch(view, /\{\{ checkDraft\.currency \}\}/)
})

test('Origin refresh reconciles the editable baseline and the nested cargo revision independently', () => {
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
  assert.match(view, /originDraftVersion = record\.value\?\.version/)
  assert.match(view, /cargoEdit\.value\.expectedVersion !== detail\.version/)
  assert.match(view, /cargoUnchanged\(persistedCargo, cargoBase\)/)
  assert.match(view, /rebaseCargoVersion\(detail\.version\)/)
  const feedback = readFileSync(new URL('../src/modules/operations/utils/originPlanningFeedback.ts', import.meta.url), 'utf8')
  assert.match(feedback, /cause\.code === 'OPERATIONS_CASE_VERSION_CONFLICT' \|\| cause\.code === 'ORIGIN_VERSION_CONFLICT'/)
  assert.match(view, /originPlanningFailure\(cause, detailMessage\)/)
  assert.match(view, /if \(feedback\.type === 'warning'\) await refreshOriginSnapshot\(true\)/)
})
