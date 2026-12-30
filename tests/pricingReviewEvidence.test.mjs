import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOperationsMeasurementDraft, parseReviewEvidence, parseLegacyReviewCosts, recoverLegacyCostEvidence, warehouseLabel, costDisplay } from '../src/modules/pricing/utils/pricingReviewEvidence.ts'
import { readFileSync } from 'node:fs'
const lineId = 'abcdef12-1234-1234-1234-123456789012'
test('confirmed evidence separates original and actual cost, signed delta, reason and currency', () => {
  const data = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 3,
    rows: [
      { Field: 'cost:' + lineId, Label: 'Costo · Flete', Quoted: 'Moneda registrada 5803', Current: 'Moneda registrada 5850 (diferencia +47; motivo: ajuste por booking)', Status: 'CHANGED' },
      { Field: 'pickupAddress', Label: 'Recolecta', Quoted: null, Current: 'Shanghai', Status: 'CHANGED' },
    ], costs: [{ lineId, CurrencyCode: 'CUR-2026-001', Quantity: 1, ChargeBasis: 'PerContainer', CostDetailType: 'Freight' }] }))
  assert.equal(data.revision, 3)
  assert.equal(data.rows[0].difference, '+47')
  assert.equal(data.rows[0].reason, 'ajuste por booking')
  assert.equal(data.rows[0].quantity, 1)
  assert.equal(costDisplay(data.rows[0].original, data.rows[0].currencyCode, { 'cur-2026-001': 'USD' }), 'USD 5803')
  assert.equal(costDisplay(data.rows[0].difference, data.rows[0].currencyCode, { 'cur-2026-001': 'USD' }), 'USD +47')
  assert.equal(data.rows[1].action, 'Agregar')
})
test('historical summary without exact data is not reconstructed from ambiguous free text', () => {
  assert.equal(parseReviewEvidence(null).structured, false)
  assert.equal(parseReviewEvidence('Cambiar flete a 100').rows.length, 0)
  assert.equal(costDisplay('Moneda registrada 100', '', {}), 'Moneda no identificada 100')
})
test('WHS displays catalog name, not UUID, and preserves ordinary labels', () => {
  assert.equal(warehouseLabel(lineId, { [lineId]: 'WHS Shanghai' }), 'WHS Shanghai')
  assert.equal(warehouseLabel(lineId, {}), 'WHS no identificado')
  assert.equal(warehouseLabel('WHS original', {}), 'WHS original')
  const resume = readFileSync(new URL('../src/modules/pricing/views/PricingRateRequestResumeView.vue', import.meta.url), 'utf8')
  assert.match(resume, /displayChangeValue\(change, 'original'\)/)
  assert.match(resume, /displayChangeValue\(change, 'requested'\)/)
})

test('historical Operations cost summary displays explicit before/after without inventing currency', () => {
  const rows = parseLegacyReviewCosts('Diferencias entre QUO aceptada y trámite: Costo · Carrusel: Moneda registrada 250 → Moneda registrada 150 (diferencia -100; motivo: carrusel mas barato); Costo · Flete internacional marítimo · 40HC: Moneda registrada 5803 → Moneda registrada 5850 (diferencia +47; motivo: ajuste por booking). Observación: cambios en la tarifa revisar')
  assert.equal(rows.length, 2)
  assert.equal(rows[0].original, 'Moneda registrada 250')
  assert.equal(rows[0].requested, 'Moneda registrada 150')
  assert.equal(rows[1].difference, '+47')
  assert.equal(rows[1].reason, 'ajuste por booking')
  assert.equal(rows[1].currencyCode, '')
  assert.equal(parseLegacyReviewCosts('Cambiar flete a 100').length, 0)
  assert.equal(parseLegacyReviewCosts('Diferencias entre QUO aceptada y trámite: Costo · Flete: Moneda registrada 20 → Moneda registrada 30 (diferencia +999; motivo: error)').length, 0)
})


test('legacy cost review uses the unique accepted historical detail and catalog currency, not current currency', () => {
  const rows = parseLegacyReviewCosts('Diferencias entre QUO aceptada y trámite: Costo · Carrusel: Moneda registrada 250 → Moneda registrada 150 (diferencia -100; motivo: ajuste)')
  const revisions = [{ revisionNumber: 1, status: 'AcceptedByClient', snapshotJson: JSON.stringify({ Details: [{ Id: lineId, Name: 'Carrusel', CostAmount: 250, Quantity: 1, CurrencyCode: 'CUR-2026-001' }] }) }]
  const labels = { 'cur-2026-001': 'USD' }
  const recovered = recoverLegacyCostEvidence(rows, revisions, labels)
  assert.equal(recovered.revision, 1)
  assert.equal(recovered.rows[0].field, 'cost:' + lineId)
  assert.equal(costDisplay(recovered.rows[0].requested, recovered.rows[0].currencyCode, labels), 'USD 150')
  assert.equal(recoverLegacyCostEvidence(rows, revisions, {}).revision, null)
  assert.equal(recoverLegacyCostEvidence(rows, [...revisions, { ...revisions[0], revisionNumber: 2 }], labels).revision, null)
  assert.equal(recoverLegacyCostEvidence(rows, [{ ...revisions[0], status: 'Open' }], labels).revision, null)
})

test('Operations handoff reference uses only the exact persisted revision and option', async () => {
  const { operationsHandoffReference } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const id = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revision = { revisionNumber: 1, snapshotJson: JSON.stringify({ Id: id, RevisionNumber: 1,
    ClientName: 'Original', PolName: 'Chennai', PoeName: 'Caldera', PodName: 'Alajuela', ShipmentMode: 1,
    ContainerQuantity: 1, TotalWeightKg: 18000, Services: [{ ServiceName: 'Transporte Internacional' }] }) }
  const newer = { revisionNumber: 6, snapshotJson: JSON.stringify({ Id: id, RevisionNumber: 6, ClientName: 'Nuevo' }) }
  const result = operationsHandoffReference([newer, revision], 1, id)
  assert.equal(result?.snapshot.clientName, 'Original')
  assert.equal(result?.snapshot.form.cargoWeightKg, 18000)
  assert.equal(result?.snapshot.form.shipmentMode, 'FCL')
  assert.equal(result?.serviceLabels, 'Transporte Internacional')
  assert.equal(operationsHandoffReference([newer], 1, id), null)
  assert.equal(operationsHandoffReference([revision, revision], 1, id), null)
  assert.equal(operationsHandoffReference([revision], 1, 'other'), null)
})

test('Operations cost draft verifies historical IDs, currency and quantities before applying any row', async () => {
  const { buildOperationsCostDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const currencyId = 'b7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions = [{ revisionNumber: 1, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 1,
    Details: [{ Id: lineId, CurrencyId: currencyId, CurrencyCode: 'USD', CostAmount: 125, Quantity: 2 }] }) }]
  const evidence = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 1,
    rows: [{ Field: 'cost:' + lineId, Label: 'Costo · Carrusel', Quoted: 'USD 250',
      Current: 'USD 150 (diferencia -100; motivo: ajuste)', Status: 'CHANGED' }],
    costs: [{ lineId, CurrencyCode: 'USD', Quantity: 2 }] }))
  const rows = evidence.rows
  assert.deepEqual(buildOperationsCostDraft(rows, revisions, 1, rateId, {}), [{ detailId: lineId, currencyId, quantity: 2, originalUnitCost: 125, requestedUnitCost: 75, requestedTotal: 150 }])
  assert.deepEqual(buildOperationsCostDraft([...rows, { ...rows[0], field: 'pickupAddress' }], revisions, 1, rateId, {}), [])
  assert.deepEqual(buildOperationsCostDraft([{ ...rows[0], currencyCode: 'CRC' }], revisions, 1, rateId, {}), [])
  assert.deepEqual(buildOperationsCostDraft([{ ...rows[0], quantity: 1 }], revisions, 1, rateId, {}), [])
  assert.deepEqual(buildOperationsCostDraft(rows, revisions, 2, rateId, {}), [])
})


test('Operations mixed weight and cost amendment verifies the exact historical weight and signed delta', async () => {
  const { buildOperationsWeightDraft, buildOperationsCostDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const currencyId = 'b7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions = [{ revisionNumber: 1, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 1,
    TotalWeightKg: 18000, ContainerQuantity: 1, Details: [{ Id: lineId, CurrencyId: currencyId, CurrencyCode: 'USD', CostAmount: 5803, Quantity: 1 }] }) }]
  const rows = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 1,
    rows: [{ Field: 'weightValue', Label: 'Peso (kg)', Quoted: '18000 kg', Current: '23000 kg', Status: 'CHANGED' },
      { Field: 'cost:' + lineId, Label: 'Costo · Flete', Quoted: 'USD 5803', Current: 'USD 5850 (diferencia +47; motivo: booking)', Status: 'CHANGED' }],
    costs: [{ lineId, CurrencyCode: 'USD', Quantity: 1 }] })).rows
  assert.equal(rows[0].difference, '+5000 kg')
  assert.deepEqual(buildOperationsWeightDraft(rows, revisions, 1, rateId), { originalWeightKg: 18000, requestedWeightKg: 23000 })
  assert.equal(buildOperationsCostDraft(rows.filter(row => row.field.startsWith('cost:')), revisions, 1, rateId, {})[0].requestedUnitCost, 5850)
  assert.equal(buildOperationsWeightDraft(rows, revisions, 2, rateId), null)
  assert.equal(buildOperationsWeightDraft([{ ...rows[0], original: '17000 kg' }], revisions, 1, rateId), null)
})


test('additional charge uses independent immutable evidence, not a historical rate line', () => {
  const data = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 3,
    rows: [{ Field: 'cost:' + lineId, Label: 'Cargo adicional · Demoras', Quoted: null,
      Current: 'USD 100 (diferencia +100; motivo: demora)', Status: 'CHANGED',
      AdditionalCost: { CurrencyCode: 'USD', CostDetailType: 'DestinationCharge', ChargeBasis: 'PerDay', Quantity: 2, UnitCost: 50, SupplierName: 'Proveedor A' } }], costs: [] }))
  assert.equal(data.rows[0].action, 'Agregar')
  assert.equal(data.rows[0].supplier, 'Proveedor A')
  assert.equal(data.rows[0].quantity, 2)
  assert.equal(data.rows[0].difference, '+100')
  assert.equal(data.rows[0].currencyCode, 'USD')
})

test('verified EXW proposal requires exact accepted option, original term and pickup evidence', async () => {
  const { parseReviewEvidence, buildOperationsExwDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const id = '00000000-0000-4000-8000-000000000001'
  const revisions = [{ revisionNumber: 3, snapshotJson: JSON.stringify({ Id: id, RevisionNumber: 3, IncotermName: 'FOB', PickupAddress: null }) }]
  const data = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 3, rows: [
    { Field: 'incoterm', Label: 'Incoterm', Quoted: 'FOB', Current: 'EXW', Status: 'CHANGED' },
    { Field: 'pickupAddress', Label: 'Dirección', Quoted: null, Current: 'Fábrica A', Status: 'CHANGED' },
  ] }))
  assert.deepEqual(buildOperationsExwDraft(data.rows, revisions, 3, id),
    { originalIncoterm: 'FOB', originalAddress: '', requestedAddress: 'Fábrica A' })
  assert.equal(buildOperationsExwDraft(data.rows, revisions, 2, id), null)
  assert.equal(buildOperationsExwDraft(data.rows, revisions, 3, 'another'), null)
  assert.equal(buildOperationsExwDraft(data.rows.slice(0, 1), revisions, 3, id), null)
  assert.equal(buildOperationsExwDraft([{ ...data.rows[0], original: 'CIF' }, data.rows[1]], revisions, 3, id), null)
})

test('mixed Operations requests preserve verified existing lines without inventing additional charges', async () => {
  const { buildVerifiedOperationsCostDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const currencyId = 'b7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const additionalId = 'c7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions = [{ revisionNumber: 1, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 1,
    Details: [{ Id: lineId, CurrencyId: currencyId, CurrencyCode: 'USD', CostAmount: 125, Quantity: 2 }] }) }]
  const rows = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 1, rows: [
    { Field: 'cost:' + lineId, Label: 'Carrusel', Quoted: 'USD 250', Current: 'USD 150 (diferencia -100; motivo: ajuste)', Status: 'CHANGED' },
    { Field: 'cost:' + additionalId, Label: 'Recolecta', Quoted: null, Current: 'USD 100 (diferencia +100; motivo: recolecta)', Status: 'CHANGED',
      AdditionalCost: { CurrencyCode: 'USD', Quantity: 1, UnitCost: 100 } },
  ], costs: [{ lineId, CurrencyCode: 'USD', Quantity: 2 }] })).rows
  const draft = buildVerifiedOperationsCostDraft(rows, revisions, 1, rateId, {})
  assert.deepEqual(draft, [{ detailId: lineId, currencyId, quantity: 2, originalUnitCost: 125, requestedUnitCost: 75, requestedTotal: 150 }])
  assert.deepEqual(buildVerifiedOperationsCostDraft([...rows, rows[0]], revisions, 1, rateId, {}), [])
  assert.deepEqual(buildVerifiedOperationsCostDraft(rows, revisions, 2, rateId, {}), [])
  assert.deepEqual(buildVerifiedOperationsCostDraft([{ ...rows[0], currencyCode: 'CRC' }, rows[1]], revisions, 1, rateId, {}), [])
})
test('mixed proposal hydration does not suppress independent verified fields', () => {
  const wizard = readFileSync(new URL('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue', import.meta.url), 'utf8')
  const transform = readFileSync(new URL('../build/pricingSellerModificationWizard.ts', import.meta.url), 'utf8')
  const apply = wizard.slice(wizard.indexOf('function applyOperationsCostDraft()'), wizard.indexOf('watch(() => [props.operationsCostDraft'))
  assert.match(apply, /unresolved = true/)
  assert.match(apply, /operationsDraftApplied.value = !unresolved/)
  assert.match(apply, /match.line.costAmount = match.requested/)
  assert.doesNotMatch(apply, /match.line.saleAmount =/)
  const watch = transform.slice(transform.indexOf('let lastOperationsProposal'), transform.indexOf('applyOperationsCostDraft()', transform.indexOf('let lastOperationsProposal')))
  assert.doesNotMatch(watch, /operationsExpectedCostChanges !== props.operationsCostDraft.length/)
})


test('structured field and additional charge evidence preserve exact catalog identities', async () => {
  const { buildOperationsFieldDraft, buildOperationsAdditionalCostDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const sourceCostId = 'b7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const requestedId = 'c7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions = [{ revisionNumber: 2, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 2, PolId: sourceCostId }) }]
  const rows = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 2, rows: [
    { Field:'pol', Label:'POL', Quoted:'Puerto', Current:'Puerto (referencia diferente)', Status:'CHANGED', CatalogChange:{ OriginalId:sourceCostId, RequestedId:requestedId }, ConfirmedCostIds:[lineId] },
    { Field:'cost:'+lineId, Label:'Cargo adicional · Recolecta', Quoted:null, Current:'USD 700 (diferencia +700; motivo: recolecta)', Status:'CHANGED', SourceCostId:sourceCostId,
      AdditionalCost:{Description:'Recolecta', SupplierName:'Proveedor A', Area:'ORIGIN', CurrencyCode:'USD', CostDetailType:'InlandTransport', ChargeBasis:'PerContainer', Quantity:2, UnitCost:350} }
  ] })).rows
  assert.equal(buildOperationsFieldDraft(rows, revisions, 2, rateId)[0].catalogChange.requestedId, requestedId)
  assert.deepEqual(rows[0].confirmedCostIds, [lineId])
  const extra = buildOperationsAdditionalCostDraft(rows, revisions, 2, rateId)
  assert.equal(extra[0].sourceCostId, sourceCostId)
  assert.equal(extra[0].unitCost, 350)
  assert.equal(extra[0].quantity, 2)
  assert.deepEqual(buildOperationsAdditionalCostDraft(rows, revisions, 1, rateId), [])
  assert.deepEqual(buildOperationsAdditionalCostDraft([rows[0], {...rows[1], difference:'+100'}], revisions, 2, rateId), [])
  assert.deepEqual(buildOperationsFieldDraft([{...rows[0], catalogChange:{originalId:requestedId, requestedId:sourceCostId}}], revisions, 2, rateId), [])
})

test('operations service proposal uses exact catalog identity and accepted revision', async () => {
  const { buildOperationsFieldDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const existingId = 'b7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const requestedId = 'c7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions = [{ revisionNumber: 2, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 2, Services: [{ ServiceId: existingId, ServiceName: 'Flete' }] }) }]
  const rows = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 2, rows: [
    { Field:'service:'+requestedId, Label:'Servicio · Seguro', Quoted:null, Current:'Seguro', Status:'CHANGED' }
  ] })).rows
  assert.equal(buildOperationsFieldDraft(rows, revisions, 2, rateId)[0]?.field, 'service:'+requestedId)
  assert.deepEqual(buildOperationsFieldDraft(rows, revisions, 1, rateId), [])
  assert.deepEqual(buildOperationsFieldDraft([...rows, ...rows], revisions, 2, rateId), [])
  assert.deepEqual(buildOperationsFieldDraft([{...rows[0], field:'service:'+existingId}], revisions, 2, rateId), [])
})

test('dimensions and delivery are verified against the original accepted quote', async () => {
  const { buildOperationsFieldDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const id = 'abcdef12-1234-1234-1234-123456789012'
  const revision = { revisionNumber: 3, snapshotJson: JSON.stringify({ Id: id, RevisionNumber: 3,
    ShipmentMode: 'Lcl', TotalVolumeCbm: 0.72,
    CargoLinesJson: JSON.stringify([{ LengthCm: 100, WidthCm: 80, HeightCm: 90 }]),
    InlandServiceLocationsJson: JSON.stringify({ deliveries: [{ address: 'Bodega original' }] }) }) }
  const rows = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 3, rows: [
    { Field: 'cargoLengthCm', Label: 'Largo', Quoted: '100 cm', Current: '120 cm', Status: 'CHANGED' },
    { Field: 'volumeValue', Label: 'Volumen', Quoted: '0.72 CBM', Current: '0.864 CBM', Status: 'CHANGED' },
    { Field: 'destinationAddress', Label: 'Entrega', Quoted: 'Bodega original', Current: 'Bodega nueva', Status: 'CHANGED' },
  ] })).rows
  assert.deepEqual(buildOperationsFieldDraft(rows, [revision], 3, id).map(row => row.field),
    ['cargoLengthCm', 'volumeValue', 'destinationAddress'])
  assert.equal(buildOperationsFieldDraft([{ ...rows[0], original: '99 cm' }], [revision], 3, id).length, 0)
  assert.equal(buildOperationsFieldDraft([{ ...rows[2], original: 'Otra bodega' }], [revision], 3, id).length, 0)
})

 test('EXW recovery accepts unchanged pickup only if it matches the exact original revision', async () => {
  const { buildOperationsExwDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const id = '00000000-0000-4000-8000-000000000001'
  const revisions = [{ revisionNumber: 3, snapshotJson: JSON.stringify({ Id: id, RevisionNumber: 3, IncotermName: 'FOB', PickupAddress: 'Fábrica A' }) }]
  const data = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 3, rows: [
    { Field: 'incoterm', Label: 'Incoterm', Quoted: 'FOB', Current: 'EXW', Status: 'CHANGED', ConfirmedPickupAddress: 'Fábrica A' }
  ] }))
  assert.deepEqual(buildOperationsExwDraft(data.rows, revisions, 3, id),
    { originalIncoterm: 'FOB', originalAddress: 'Fábrica A', requestedAddress: 'Fábrica A' })
  assert.equal(buildOperationsExwDraft([{ ...data.rows[0], confirmedPickupAddress: 'Fábrica B' }], revisions, 3, id), null)
  assert.equal(buildOperationsExwDraft([{ ...data.rows[0], confirmedPickupAddress: undefined }], revisions, 3, id), null)
})

test('Operations summary uses requested values rather than original equipment, measurements and locations', async () => {
  const { operationsHandoffReference, projectOperationsHandoff } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const id = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revision = { revisionNumber: 2, snapshotJson: JSON.stringify({ Id: id, RevisionNumber: 2,
    ShipmentMode: 1, ContainerTypeName: '40 NOR', ContainerQuantity: 2, TotalPackages: 12, TotalWeightKg: 1000,
    Containers: [{ ContainerTypeName: '40 NOR', Quantity: 2 }],
    IncotermCode: 'FOB', PolName: 'Ningbo', TotalVolumeCbm: 8 }) }
  const original = operationsHandoffReference([revision], 2, id)
  const rows = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 2, rows: [
    { Field: 'equipment', Label: 'Equipos', Quoted: '2 × 40 NOR', Current: '1 × 40HC', Status: 'CHANGED' },
    { Field: 'packageCount', Label: 'Bultos', Quoted: '12 bultos', Current: '15 bultos', Status: 'CHANGED' },
    { Field: 'weightValue', Label: 'Peso', Quoted: '1000 kg', Current: '1200 kg', Status: 'CHANGED' },
    { Field: 'volumeValue', Label: 'Volumen', Quoted: '8 CBM', Current: '9 CBM', Status: 'CHANGED' },
    { Field: 'incoterm', Label: 'Incoterm', Quoted: 'FOB', Current: 'EXW', Status: 'CHANGED' },
    { Field: 'pickupAddress', Label: 'Recolecta', Quoted: null, Current: 'Fábrica A', Status: 'CHANGED' },
    { Field: 'destinationAddress', Label: 'Entrega', Quoted: 'A', Current: 'B', Status: 'CHANGED' }
  ]})).rows
  const result = projectOperationsHandoff(original, rows)
  assert.equal(result.equipmentLabel, '1 × 40HC')
  assert.equal(result.snapshot.form.equipmentQuantity, 1)
  assert.deepEqual(result.snapshot.context.containers, [])
  assert.equal(result.snapshot.form.cargoPackages, 15)
  assert.equal(result.snapshot.form.cargoWeightKg, 1200)
  assert.equal(result.snapshot.sellerContext.physicalVolumeCbm, 9)
  assert.equal(result.snapshot.form.inlandPickupLocation.address, 'Fábrica A')
  assert.equal(result.snapshot.form.inlandDeliveryLocation.address, 'B')
  assert.equal(result.incotermLabel, 'EXW')
  assert.equal(original.snapshot.form.equipmentQuantity, 2)
  assert.equal(original.snapshot.form.cargoWeightKg, 1000)
})

test('verified EXW unchanged pickup uses the historical inland location instead of an absent top-level field', async () => {
  const { operationsHandoffReference, buildOperationsExwDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const id = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions = [{ revisionNumber: 2, snapshotJson: JSON.stringify({ Id: id, RevisionNumber: 2, IncotermCode: 'FOB',
    InlandServiceLocationsJson: JSON.stringify({ pickups: [{ address: 'Fábrica A' }] }) }) }]
  const rows = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 2, rows: [
    { Field: 'incoterm', Label: 'Incoterm', Quoted: 'FOB', Current: 'EXW', Status: 'CHANGED', ConfirmedPickupAddress: 'Fábrica A' }
  ] })).rows
  assert.equal(operationsHandoffReference(revisions, 2, id).snapshot.form.pickupAddress, 'Fábrica A')
  assert.deepEqual(buildOperationsExwDraft(rows, revisions, 2, id), {
    originalIncoterm: 'FOB', originalAddress: 'Fábrica A', requestedAddress: 'Fábrica A'
  })
})


test('historical catalog Incoterm is resolved from the exact Pricing revision without changing the snapshot', async () => {
  const { operationsHandoffReference, buildOperationsExwDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const id = 'abcdef12-1234-1234-1234-123456789012'
  const snapshotJson = JSON.stringify({ Id: id, RevisionNumber: 3, IncotermCode: 'INC-2026-004', IncotermName: null })
  const revisions = [{ revisionNumber: 3, snapshotJson, resolvedIncotermCode: 'FOB' }]
  const data = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 3, rows: [
    { Field: 'incoterm', Label: 'Incoterm', Quoted: 'FOB', Current: 'EXW', Status: 'CHANGED' },
    { Field: 'pickupAddress', Label: 'Recolecta', Quoted: null, Current: 'Ningbo', Status: 'CHANGED' },
  ] }))
  assert.equal(operationsHandoffReference(revisions, 3, id).incotermLabel, 'FOB')
  assert.deepEqual(buildOperationsExwDraft(data.rows, revisions, 3, id), { originalIncoterm: 'FOB', originalAddress: '', requestedAddress: 'Ningbo' })
  assert.equal(operationsHandoffReference(revisions, 4, id), null)
  assert.equal(revisions[0].snapshotJson, snapshotJson)
})

test('direct shipment and transport changes require a consistent pair and exact historical shipment mode', async () => {
  const { buildOperationsFieldDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions = [{ revisionNumber: 2, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 2, ShipmentMode: 1 }) }]
  const rows = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 2, rows: [
    { Field:'shipmentType', Label:'Embarque', Quoted:'FCL', Current:'FTL', Status:'CHANGED' },
    { Field:'transportType', Label:'Transporte', Quoted:'MARITIME', Current:'ROAD', Status:'CHANGED' }
  ] })).rows
  assert.deepEqual(buildOperationsFieldDraft(rows, revisions, 2, rateId).map(row => row.field), ['shipmentType','transportType'])
  assert.deepEqual(buildOperationsFieldDraft([rows[0]], revisions, 2, rateId), [])
  assert.deepEqual(buildOperationsFieldDraft([rows[0], {...rows[1], requested:'MULTIMODAL'}], revisions, 2, rateId), [])
  assert.deepEqual(buildOperationsFieldDraft([{...rows[0], original:'LCL'}, rows[1]], revisions, 2, rateId), [])
  assert.deepEqual(buildOperationsFieldDraft([{...rows[0], requested:'LCL'}], revisions, 2, rateId).map(row => row.field), ['shipmentType'])
})

test('FCL equipment changes verify the accepted groups and allow a replacement with two catalog labels', async () => {
  const { buildOperationsFieldDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revision = (Containers) => [{ revisionNumber: 2, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 2, ShipmentMode: 1, Containers }) }]
  const container = { ContainerTypeId: lineId, ContainerTypeName:'40HC', ContainerTypeCode:'CONT-2026-001', Quantity: 2 }
  const rows = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 2, rows: [
    { Field:'equipment', Label:'Equipos', Quoted:'2 × 40HC', Current:'3 × 20GP', Status:'CHANGED' }
  ] })).rows
  assert.deepEqual(buildOperationsFieldDraft(rows, revision([container]), 2, rateId)[0]?.fclEquipmentChange,
    { original: [{ id: lineId, quantity: 2 }], requested: [{ label: '20GP', quantity: 3 }] })
  assert.deepEqual(buildOperationsFieldDraft(rows, revision([container, container]), 2, rateId), [])
  assert.deepEqual(buildOperationsFieldDraft(rows, revision([{...container, Quantity: 3}]), 2, rateId), [])
  assert.deepEqual(buildOperationsFieldDraft([{...rows[0], requested:'1 × 20DV, 1 × 40NOR'}],
    revision([container]), 2, rateId)[0]?.fclEquipmentChange, {
    original: [{ id: lineId, quantity: 2 }],
    requested: [{ label: '20DV', quantity: 1 }, { label: '40NOR', quantity: 1 }],
  })
  assert.deepEqual(buildOperationsFieldDraft([{...rows[0], requested:'1 × 20DV, 3 × 20DV'}],
    revision([container]), 2, rateId), [])
})

test('consolidated cargo handoff requires exact accepted revision and complete independent physical evidence', async () => {
  const { buildVerifiedOperationsCargoDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId='a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions=[{revisionNumber:2,snapshotJson:JSON.stringify({Id:rateId,RevisionNumber:2,ShipmentMode:'Lcl',
    TotalPackages:1,TotalWeightKg:50,TotalVolumeCbm:1,CargoLinesJson:JSON.stringify([{packages:1,lengthCm:100,widthCm:100,heightCm:100,isStackable:true,weightKg:50}])})}]
  const raw={schemaVersion:1,commercialRevision:2,rows:[
    {Field:'packageCount',Label:'Bultos',Quoted:'1 bultos',Current:'2 bultos',Status:'CHANGED',
      CargoDraft:[{Quantity:2,GrossKg:100,LengthCm:100,WidthCm:100,HeightCm:100,IsStackable:true,UnitType:'Box'}]},
    {Field:'weightValue',Label:'Peso',Quoted:'50 kg',Current:'100 kg',Status:'CHANGED'},
    {Field:'volumeValue',Label:'Volumen',Quoted:'1 CBM',Current:'2 CBM',Status:'CHANGED'},
    {Field:'cargoDimensions',Label:'Dimensiones',Quoted:'1 × 100×100×100 cm',Current:'2 × 100×100×100 cm',Status:'CHANGED'},
  ]}
  const rows=parseReviewEvidence(JSON.stringify(raw)).rows
  assert.equal(buildVerifiedOperationsCargoDraft(rows,revisions,2,rateId).length,1)
  assert.deepEqual(buildVerifiedOperationsCargoDraft(rows,revisions,1,rateId),[])
  assert.deepEqual(buildVerifiedOperationsCargoDraft(rows.map(r=>r.field==='weightValue'?{...r,requested:'101 kg'}:r),revisions,2,rateId),[])
  assert.deepEqual(buildVerifiedOperationsCargoDraft(rows.map(r=>r.field==='weightValue'?{...r,original:'49 kg'}:r),revisions,2,rateId),[])
})

test('air quote draft uses independently measured chargeable weight and exact historical freight', async () => {
  const { buildVerifiedOperationsCargoDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId='a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions=[{revisionNumber:2,snapshotJson:JSON.stringify({Id:rateId,RevisionNumber:2,ShipmentMode:'AirConsol',
    TotalPackages:1,TotalWeightKg:50,TotalVolumeCbm:1,Details:[{CostDetailType:1,ChargeBasis:20,Quantity:50}],
    CargoLinesJson:JSON.stringify([{packages:1,lengthCm:100,widthCm:100,heightCm:100,isStackable:true,weightKg:50}])})}]
  const raw={schemaVersion:1,commercialRevision:2,rows:[
    {Field:'cargoChargeableKg',Label:'Peso cobrable',Quoted:'50 kg',Current:'166.6667 kg',Status:'CHANGED',
      CargoDraft:[{Quantity:1,GrossKg:50,LengthCm:100,WidthCm:100,HeightCm:100,IsStackable:true,UnitType:'Box',AirFactor:6000}]},
  ]}
  const rows=parseReviewEvidence(JSON.stringify(raw)).rows
  assert.equal(buildVerifiedOperationsCargoDraft(rows,revisions,2,rateId)[0]?.airFactor,6000)
  assert.deepEqual(buildVerifiedOperationsCargoDraft(rows.map(r=>({...r,requested:'50 kg'})),revisions,2,rateId),[])
  assert.deepEqual(buildVerifiedOperationsCargoDraft(rows.map(r=>({...r,original:'49 kg'})),revisions,2,rateId),[])
})

test('full equipment overweight draft verifies each group against accepted quote and never divides aggregate weight', async () => {
  const { buildVerifiedOperationsEquipmentWeightDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId='a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b', equipment='2afe0d34-48c6-4c6c-b729-5dedc0cf495b'
  const revisions=[{revisionNumber:2,snapshotJson:JSON.stringify({Id:rateId,RevisionNumber:2,ShipmentMode:'Fcl',
    PoeName:'Costa Rica',TotalWeightKg:40000,Containers:[{ContainerTypeId:equipment,Quantity:2,UnitWeightsKg:[20000,20000]}]})}]
  const raw={schemaVersion:1,commercialRevision:2,rows:[
    {Field:'cargoOverweightUnits',Label:'Sobrepeso',Quoted:'0 equipos',Current:'1 equipos',Status:'CHANGED',
      EquipmentWeightDraft:[{EquipmentTypeId:equipment,UnitWeightsKg:[18000,23000]}]},
  ]}
  const rows=parseReviewEvidence(JSON.stringify(raw)).rows
  assert.deepEqual(buildVerifiedOperationsEquipmentWeightDraft(rows,revisions,2,rateId),[{equipmentTypeId:equipment,unitWeightsKg:[18000,23000]}])
  assert.deepEqual(buildVerifiedOperationsEquipmentWeightDraft(rows.map(r=>({...r,requested:'2 equipos'})),revisions,2,rateId),[])
  assert.deepEqual(buildVerifiedOperationsEquipmentWeightDraft(rows.map(r=>({...r,equipmentWeightDraft:[{equipmentTypeId:equipment,unitWeightsKg:[41000]}]})),revisions,2,rateId),[])
})


test('verified weights follow the requested equipment counts without distributing shipment weight', async () => {
  const { buildVerifiedOperationsEquipmentWeightDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const dv = 'c1300000-0000-4000-8000-000000000001', nor = 'c1300000-0000-4000-8000-000000000015'
  const revisions = [{ revisionNumber: 2, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 2, ShipmentMode: 'Fcl',
    TotalWeightKg: 18000, Containers: [{ ContainerTypeId: lineId, ContainerTypeCode: '40HC', Quantity: 1, UnitWeightsKg: [18000] }] }) }]
  const evidence = { schemaVersion: 1, commercialRevision: 2, rows: [
    { Field: 'equipment', Label: 'Equipo', Quoted: '1 × 40HC', Current: '1 × 20DV, 1 × 40NOR', Status: 'CHANGED' },
    { Field: 'weightValue', Label: 'Peso', Quoted: '18000 kg', Current: '31000 kg', Status: 'CHANGED',
      EquipmentWeightDraft: [{ EquipmentTypeId: dv, UnitWeightsKg: [8000] }, { EquipmentTypeId: nor, UnitWeightsKg: [23000] }] },
  ] }
  const { rows } = parseReviewEvidence(JSON.stringify(evidence))
  assert.deepEqual(buildVerifiedOperationsEquipmentWeightDraft(rows, revisions, 2, rateId),
    [{ equipmentTypeId: dv, unitWeightsKg: [8000] }, { equipmentTypeId: nor, unitWeightsKg: [23000] }])
  assert.deepEqual(buildVerifiedOperationsEquipmentWeightDraft(rows.slice(1), revisions, 2, rateId), [])
})

test('FOB to EXW can enter the draft before Pricing decides on the Ningbo pickup address', async () => {
  const { parseReviewEvidence, buildOperationsFieldDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = '749b311c-f5d1-442a-b985-c8b9015ce142'
  const revisions = [{ revisionNumber: 2, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 2,
    ShipmentMode: 'Fcl', IncotermCode: 'FOB', TotalVolumeCbm: 8 }) }]
  const { rows } = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 2, rows: [
    { Field: 'incoterm', Label: 'Incoterm', Quoted: 'FOB', Current: 'EXW', Status: 'CHANGED' },
    { Field: 'pickupAddress', Label: 'Recolecta', Quoted: null, Current: 'Ningbo', Status: 'CHANGED' },
    { Field: 'volumeValue', Label: 'Volumen', Quoted: '8 CBM', Current: '9 CBM', Status: 'CHANGED' },
  ] }))
  assert.deepEqual(buildOperationsFieldDraft([rows[0]], revisions, 2, rateId).map(row => row.requested), ['EXW'])
  assert.deepEqual(buildOperationsFieldDraft(rows, revisions, 2, rateId).map(row => row.requested), ['EXW', 'Ningbo', '9 CBM'])
})

test('commercial decisions ignore formatting and cost evidence property order', async () => {
  const { commercialDecisionValue } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const cargo = { Field: 'volumeValue', Quoted: '101 CBM', Current: '119.408 CBM' }
  assert.equal(commercialDecisionValue(cargo), commercialDecisionValue({ ...cargo, Current: ' 119,4080 m³ ' }))
  assert.notEqual(commercialDecisionValue(cargo), commercialDecisionValue({ ...cargo, Current: '119.409 CBM' }))
  const cost = { Field: 'cost:freight-40NOR', CostValue: { CurrencyCode: 'USD', Quoted: 9100, Actual: 9250 } }
  assert.equal(commercialDecisionValue(cost), commercialDecisionValue({
    ...cost, CostValue: { Actual: 9250, Quoted: 9100, CurrencyCode: 'usd' }, Change: { AtUtc: '2026-12-26' },
  }))
})

test('confirmed cargo retains separate merchandise and totals for 40NOR and 20DV', async () => {
  const { verifiedEquipmentWeights, operationsEquipmentCargoLines } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const units = [[12896, 589, 35.5], [15862.8, 25, 65]]
  const groups = verifiedEquipmentWeights(units.map(([grossKg, quantity, volumeCbm]) => ({
    EquipmentTypeId: crypto.randomUUID(), UnitWeightsKg: [grossKg],
    Units: [{ Id: crypto.randomUUID(), GrossKg: grossKg, VolumeCbm: volumeCbm,
      Goods: [{ Id: crypto.randomUUID(), Quantity: quantity, GrossKg: grossKg, VolumeCbm: volumeCbm }] }],
  })))
  assert.ok(groups)
  const lines = operationsEquipmentCargoLines(groups)
  assert.deepEqual(lines.map(line => [line.weightKg, line.packages, line.recordedVolumeCbm]), units)
  assert.notEqual(lines[0].operationsCargo.id, lines[1].operationsCargo.id)
  assert.equal(lines.reduce((sum, line) => sum + line.weightKg, 0), 28758.8)
})

test('weight-only evidence keeps separate IDs and saves each FCL or FTL weight without creating merchandise', async () => {
  const { operationsEquipmentCargoLines, verifiedEquipmentWeights } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const equipmentTypeId = crypto.randomUUID()
  const weights = [14000, 22500, 14000, 16000]
  const units = weights.map((GrossKg, index) => ({ Id: crypto.randomUUID(), GrossKg, WeightUnit: 'KG',
    Type: '40HC', Size: '40', Overweight: index === 1, Goods: [] }))
  const groups = verifiedEquipmentWeights([{ EquipmentTypeId: equipmentTypeId, UnitWeightsKg: weights, Units: units }])
  assert.ok(groups)
  const lines = operationsEquipmentCargoLines(groups)
  assert.deepEqual(lines.map(line => line.weightKg), weights)
  assert.deepEqual(lines.map(line => line.operationsCargo.id), units.map(unit => unit.Id))
  assert.deepEqual(lines.map(line => line.operationsCargo.overweight), [false, true, false, false])
  assert.ok(lines.every(line => line.packages === 0 && line.operationsCargo.equipmentOnly && line.operationsCargo.weightUnit === 'KG'))
  const { readFileSync } = await import('node:fs')
  const wizard = readFileSync(new URL('../build/pricingFclUnitWeights20261015.ts', import.meta.url), 'utf8')
  assert.match(wizard, /if \(cargo.length && !cargo.some\(line => line.operationsCargo.equipmentOnly\)\)\s+form.cargoPackages/)
})

test('passes the confirmed operational reserve to the LCL volume draft', async () => {
  const { buildOperationsMeasurementDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const evidence = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 2, rows: [
    { Field: 'volumeValue', Label: 'Volumen', Quoted: '1.28 CBM', Current: '1.35 CBM', Status: 'CHANGED',
      MeasurementManual: false, MeasurementValue: 1.35,
      CargoVolumes: { PhysicalCbm: 1.35, ChargeableCbm: 1.35, ReservedExtraCbm: 0 } },
  ] }))
  assert.deepEqual(buildOperationsMeasurementDraft(evidence.rows), [
    { field: 'volumeValue', key: 'physicalVolumeCbm', value: 1.35, manual: false, reservedExtraCbm: 0 },
  ])
})

test('legacy LCL evidence keeps the submitted physical volume and ignores the old billed total', () => {
  const { rows } = parseReviewEvidence(JSON.stringify({ schemaVersion: 1, commercialRevision: 1, rows: [{
    Field: 'volumeValue', Label: 'Volumen (CBM)', Status: 'CHANGED', Quoted: '1,280 CBM', Current: '1,350 CBM',
    CargoVolumes: { PhysicalCbm: 1.35, ChargeableCbm: 1.28 },
  }] }))
  assert.deepEqual(buildOperationsMeasurementDraft(rows), [{
    field: 'volumeValue', key: 'physicalVolumeCbm', value: 1.35, manual: false, reservedExtraCbm: 0,
  }])
})
