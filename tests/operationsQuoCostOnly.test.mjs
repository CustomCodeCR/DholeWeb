import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('QUO shows quoted cost without sale or tax columns', () => {
  const columns = source.slice(source.indexOf('const costColumns ='), source.indexOf('const collapsedCostGroups ='))
  assert.match(columns, /key: 'costAmount'/)
  assert.doesNotMatch(columns, /saleAmount|taxAmount|saleTotal/)
  assert.doesNotMatch(source, /#cell-(saleAmount|taxAmount|saleTotal)/)
  assert.doesNotMatch(source, /group\.completeSale/)
  assert.match(source, /Costos cotizados por moneda/)
})

test('QUO uses responsive DH bento without losing actions or permissions', () => {
  const quo = source.slice(source.indexOf('data-quo-bento'), source.indexOf("selectedTab === 'DESTINO'", source.indexOf('data-quo-bento')))
  assert.match(quo, /grid-cols-1.*lg:grid-cols-2.*2xl:grid-cols-3/)
  assert.match(quo, /<DhCard v-for="group in quoteFieldGroups"/)
  assert.match(quo, /data-quo-commercial-summary/)
  assert.match(quo, /title="Comparación comercial".*col-span-full/)
  assert.match(quo, /title="Costos de la QUO"/)
  assert.match(quo, /auth.hasScope\('operations.cost.read'\) && quoteTotals.length/)
  assert.match(quo, /auth.hasScope\('operations.cost.read'\) && auth.hasScope\('operations.finance.manage'\) && commercialConditions/)
  assert.match(quo, /lg:grid-cols-3/)
  for (const action of ['requestQuoteLink', 'requestCommercialReview', 'openCostCheck', 'downloadQuoteDocument']) assert.ok(quo.includes(action))
  assert.match(quo, /:rows="visibleComparisonRows"/)
  assert.match(quo, /:rows="group\.rows"/)
  const groups = source.slice(source.indexOf('const quoteFieldGroups ='), source.indexOf('const quoteOverviewFields ='))
  const keys = Array.from(groups.matchAll(/\['[^']+', '([^']+)'\]/g), match => match[1])
  assert.equal(keys.length, 31)
  assert.equal(new Set(keys).size, 31)
})

test('QUO defaults to actionable differences and separates cost and optional details', () => {
  assert.match(source, /const comparisonFilter = ref\('ATTENTION'\)/)
  assert.match(source, /\['UNCONFIRMED', 'CHANGED'\]\.includes\(row.status\)/)
  assert.match(source, /<DhTabs v-model="quoSection"/)
  assert.match(source, /quoSection === 'costs'/)
  assert.match(source, /quoSection === 'detail'/)
  assert.match(source, /filter\(field => field.value !== ''\)/)
  assert.match(source, /readable\(row.validation\?\.supplierName \?\? row.supplierName\)/)
})


test('cost workspace keeps real values, extra registration and Pricing submission accessible', () => {
  assert.match(source, /label: 'Validación de costos'/)
  assert.match(source, /label="Registrar cargo adicional"/)
  assert.match(source, /supplierName: draft.status === 'CHANGED' \? checkSupplier.value.trim\(\) : undefined/)
  assert.match(source, /row.validation\?\.stageId === costWorkspaceStageId.value/)
  assert.match(source, /operationsApi\.saveAdditionalCost/)
  assert.match(source, /extraAreaOptions\.value\.some/)
  for (const label of ['Confirmado', 'Solicitado', 'Diferencia']) assert.ok(source.includes(label))
  assert.match(source, /Enviar cambios a Pricing/)
  assert.match(source, /@click="requestCommercialReview\(\)"/)
  assert.match(source, /:rows="costReviewRows"/)
  assert.match(source, /:rows="additionalCostRows"/)
  assert.match(source, /crypto\.randomUUID\(\)/)
})


test('cost validation supports individual confirmation and explicit batch save', () => {
  assert.match(source, /<DhCheckbox[^>]+label="Marcar todos los pendientes"/)
  assert.match(source, /<DhCheckbox[^>]+label="Sí coincide"/)
  assert.match(source, /@click="saveSelectedCostChecks"/)
  assert.match(source, /openCostCheck\(row, row.validation, 'MATCH'\)/)
  const selection = source.slice(source.indexOf('function toggleCostMatch'), source.indexOf('async function saveSelectedCostChecks'))
  assert.doesNotMatch(selection, /operationsApi\.|load\(/)
  assert.match(source, /canSelectMatch\(row\) && row.validation\?\.status === 'PENDING'/)
  assert.match(source, /!\['MATCH', 'UPDATED'\]\.includes\(row\.validation\.status\)/)
  assert.match(source, /row.validation\?\.canValidate/)
})
test('cost validations are offered on allocated rows and unresolved ownership stays read-only', () => {
  const cell = source.match(/<template #cell-validation="\{ row \}">([\s\S]*?)<\/template>/)[1]
  assert.match(cell, /v-if="row\.validation\.canValidate"/)
  assert.match(cell, /label="Coincide"/)
  assert.match(cell, /label="No coincide"/)
  assert.match(cell, /Sin asignación a este IDTRA/)
  assert.doesNotMatch(cell, /label="Asignar a este IDTRA"/)
  const eligibility = source.match(/const canSelectMatch = .*?(?=\nconst costWorkspaceRows)/s)[0]
  assert.doesNotMatch(eligibility, /costChecks\.value\?\.state/)
})

test('batch confirmations chain server versions and coalesce realtime invalidations', () => {
  const batch = source.slice(source.indexOf('async function saveSelectedCostChecks'), source.indexOf('function amountLabel'))
  const writes = batch.slice(batch.indexOf('for (const lineId of ids)'), batch.indexOf('} catch (cause)'))
  assert.match(writes, /expectedVersion: version/)
  assert.match(writes, /version = result.version/)
  assert.match(writes, /result.duplicate \? result.version !== version : result.version <= version/)
  assert.match(writes, /status: 'MATCH', actualAmount: null, reason: null/)
  assert.doesNotMatch(writes, /load\(/)
  assert.match(batch, /generation === costBatchGeneration/)
  assert.match(batch, /costChecks.value\?\.commercialRevision !== revision/)
  assert.match(batch, /await finishCostMutation\(failure \? \[\] : \[\.\.\.savedIds\], version\)/)
  assert.doesNotMatch(batch, /await load\(/)
  assert.match(batch, /saved \+ ' de ' \+ ids.length/)
  assert.match(source, /if \(costBatchBusy.value\) \{ costBatchRealtimePending = true; return \}/)
  assert.match(source, /\+\+costBatchGeneration; selectedMatchIds.value = \[\]/)
  assert.match(source, /openCostCheck\(row, row.validation, 'CHANGED'\)/)
})

test('stage workspaces share commercial cost validation, EXW pickup and equipment measurements', () => {
  assert.match(source, /title="Costos y revisión comercial"/)
  assert.match(source, /\['COORDINACION_ORIGEN','DESTINO','PANAMA','COSTA_RICA','FINANZAS'\]\.includes\(selectedTab\)/)
  assert.match(source, /label="Validar costos \/ registrar diferencias"/)
  assert.match(source, /label="Moneda del costo informado"/)
  assert.match(source, /:sticky-actions="false" :columns="costColumns"/)
  assert.match(source, /<PricingInlandServiceLocation[^>]*kind="pickup"/)
  assert.match(source, /patch\.pickupLocations = originPickupPoints\.value/)
  assert.match(source, /patch\.pickupServiceId = originPickupServiceSelection\.value/)
  assert.match(source, /!originPickupChanged\.value \|\| originExwPickupReady\.value/)
  assert.match(source, /!originPickupSaveReady\.value/)
  assert.match(source, /:disabled="!originCanSave"/)
  assert.match(source, /originEquipmentVolumeCbm/)
  assert.match(source, /equipmentExtraIndex.*originDetailsDraft\.equipment/);
  const cargo = readFileSync(new URL('../src/modules/operations/components/OperationsCargoDetail.vue', import.meta.url), 'utf8')
  assert.match(cargo, /key: 'weightUnit', label: 'Unidad de peso'/)
  assert.match(cargo, /key: 'volumeUnit', label: 'Unidad de volumen'/)
  const destinationEquipment = source.slice(source.indexOf('data-destination-equipment-card'), source.indexOf('</DhCard>', source.indexOf('data-destination-equipment-card')))
  assert.match(destinationEquipment, /Furgones y marchamos.*Contenedores y marchamos/)
  assert.match(destinationEquipment, /:columns="originContainerColumns"/)
  assert.match(destinationEquipment, /:rows="originContainerPageRows"/)
  assert.match(destinationEquipment, /originFtlEquipmentWeightKg/)
  assert.match(destinationEquipment, /originEquipmentVolumeCbm/)
  assert.match(source, /<DhModal :open="equipmentExtraIndex !== null/);
  assert.match(source, /title="Detalle histórico del equipo"/)
  assert.match(source, /label:'Peso histórico'/)
  assert.match(source, /label:'Volumen histórico'/)
  assert.match(source, /value === 'TRANSIT' \? 'Tránsito'/)
})


test('additional cost modal supports multiple contextual items and independent costs', () => {
  assert.match(source, /<DhMultiSelect v-if="!extraDraft.editing" v-model="extraSelection"/)
  assert.match(source, /v-for="form in extraForms" :key="form.lineId"/)
  assert.match(source, /v-model="form.unitCost"/)
  assert.match(source, /v-model="form.reason"/)
  assert.match(source, /extraForms.value.every\(validExtraForm\)/)
  const writes = source.slice(source.indexOf('for (const form of forms)'), source.indexOf('} catch (cause)', source.indexOf('for (const form of forms)')))
  assert.match(writes, /expectedVersion: version/)
  assert.match(writes, /version = result.version/)
  assert.doesNotMatch(writes, /load\(/)
  assert.match(source, /extraForms.value.filter\(form => !saved.has\(form.key\)\)/)
  assert.match(source, /costBatchBusy.value = true; costBatchRealtimePending.value = false|costBatchBusy.value = true; costBatchRealtimePending = false/)
})


test('additional charges reject administrative currency IDs and allow SRM selection only for unassigned suppliers', () => {
  assert.match(source, /validExtraCurrency = \(value: string\) => \/\^\[A-Z\]\{3\}\$\//)
  assert.match(source, /validExtraCurrency\(form.currencyCode\)/)
  assert.match(source, /supplierNeedsSelection: !selected.supplierName\?\.trim\(\)/)
  assert.match(source, /SrmApi.pricingSuppliers\(\)/)
  assert.match(source, /form.supplierNeedsSelection && canSelectExtraSupplier/)
  assert.match(source, /item.name === form.supplierName/)
  assert.match(source, /Justificación obligatoria/)
})

test('the consolidated draft uses its send guard and the Currency Value with the monetary formatter', () => {
  const button = source.match(/<DhButton :label="`Enviar cambios a Pricing[^>]+>/)[0]
  assert.match(button, /:disabled="!!reviewSubmissionBlocked"/)
  const guard = source.slice(source.indexOf('const reviewSubmissionBlocked'), source.indexOf('function draftCostDifference'))
  assert.doesNotMatch(guard, /originEditing|cargoEdit|selectedMatchIds|commercialReady/)
  const display = source.slice(source.indexOf('function draftCostDifference'), source.indexOf('const draftQuoteNumber'))
  assert.match(display, /currencyValue\(cost.currencyCode/)
  assert.match(display, /\(delta > 0 \? '\+' : ''\) \+ amountLabel\(delta\)/)
})
