import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReviewEvidence, parseLegacyReviewCosts, recoverLegacyCostEvidence, warehouseLabel, costDisplay } from '../src/modules/pricing/utils/pricingReviewEvidence.ts'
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
  assert.deepEqual(buildOperationsCostDraft(rows, revisions, 1, rateId, {}), [{ detailId: lineId, currencyId, quantity: 2, originalUnitCost: 125, requestedUnitCost: 75 }])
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

test('Operations additional costs use verified active currency and preserve the supplied total', async () => {
  const { buildOperationsCostDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const currencyId = 'b7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions = [{ revisionNumber: 1, snapshotJson: JSON.stringify({ Id: rateId, RevisionNumber: 1, Details: [] }) }]
  const rows = parseReviewEvidence(JSON.stringify({schemaVersion: 1, commercialRevision: 1, rows: [
    {Field:'cost:redestino:unquoted', Label:'Costo · Redestino', Quoted:null, Current:'USD 80 (diferencia +80; motivo: proveedor)', Status:'CHANGED'}
  ]})).rows
  assert.equal(buildOperationsCostDraft(rows, revisions, 1, rateId, {}) .length, 0)
  const draft = buildOperationsCostDraft(rows, revisions, 1, rateId, {[currencyId]:'USD'})
  assert.equal(draft[0].requestedUnitCost, 80)
  assert.equal(draft[0].additionalKind, 'redestino')
})

test('generic Operations additional charge keeps arbitrary name, stage, basis and unknown cost', async () => {
  const { buildOperationsCostDraft } = await import('../src/modules/pricing/utils/pricingReviewEvidence.ts')
  const rateId = 'a7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const extraId = 'c7a8fa3a-48c6-4c6c-b729-5dedc0cf495b'
  const revisions = [{revisionNumber: 1, snapshotJson: JSON.stringify({Id:rateId, RevisionNumber:1, Details:[]})}]
  const rows = parseReviewEvidence(JSON.stringify({schemaVersion:1, commercialRevision:1, rows:[{
    Field:'cost:'+extraId, Label:'Costo · Picking e inventario', Quoted:null, Current:'Pendiente de costo en Pricing', Status:'CHANGED',
    Additional:{Name:'Picking e inventario',Section:'origin_charges',ChargeBasis:'PerPackage',PendingCost:true,CurrencyCode:null,TotalCost:null,Reason:'Sin costo confirmado'}
  }]})).rows
  const draft = buildOperationsCostDraft(rows,revisions,1,rateId,{})
  assert.equal(draft.length,1)
  assert.equal(draft[0].additional.name,'Picking e inventario')
  assert.equal(draft[0].additional.pendingCost,true)
  assert.equal(draft[0].additional.totalCost,null)
})
