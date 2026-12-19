import test from 'node:test'
import assert from 'node:assert/strict'
import { buildOperationsDocument, draftDocumentTypes, documentCaseFields, generatedDocumentDepartment } from '../src/modules/operations/utils/operationsDocumentDrafts.ts'

test('draft types never offer third-party issued MBL or customs declarations', () => {
  assert.ok(draftDocumentTypes.includes('HBL'))
  assert.ok(!draftDocumentTypes.includes('MBL'))
  assert.ok(!draftDocumentTypes.includes('CUSTOMS_DECLARATION'))
})
test('draft rendering separates user data from fixed template and labels nonofficial status', () => {
  const injection = '<script>alert(1)</script>'
  const p = buildOperationsDocument('Prealerta', [{ label: 'IDTRA', value: injection }], injection)
  assert.match(p.htmlContent, /BORRADOR OPERATIVO GENERADO.*NO EMITIDO/)
  assert.ok(!p.htmlContent.includes(injection))
  assert.equal(JSON.parse(p.sampleDataJson).fields[0].value, injection)
})

test('automatic generation uses persisted case fields and never exports arbitrary private data', () => {
  const fields = documentCaseFields({ bookingNumber:'B001', cargoDescription:'Carga', privateNote:'secret', costAmount:99 }, { idtra:'IDTRA1', modalityCode:'FCL' }, 'Cliente', 'QUO1')
  assert.equal(fields.find(x => x.label === 'Booking').value, 'B001')
  assert.ok(!JSON.stringify(fields).includes('secret'))
  assert.equal(generatedDocumentDepartment('DELIVERY_ORDER','CR'),'COSTA_RICA')
})

test('documents consume shared operational data, not stale quote labels', () => {
  const fields = documentCaseFields({pol:'Puerto actual',polName:'Puerto cotizado',departureVessel:'Nave real',equipmentUnits:[{containerNumber:'ABC123',sealNumber:'S1'}],originDetails:{packageCount:5}}, {idtra:'IDTRA1',modalityCode:'FCL'},'Cliente','QUO1')
  assert.equal(fields.find(x=>x.label==='Origen / POL').value,'Puerto actual')
  assert.equal(fields.find(x=>x.label==='Barco').value,'Nave real')
  assert.equal(fields.find(x=>x.label==='Contenedor').value,'Equipo 1: ABC123')
  assert.equal(fields.find(x=>x.label==='Bultos').value,'5')
})

test('destination documents follow POD country rather than a fixed country list', () => {
  assert.equal(generatedDocumentDepartment('ARRIVAL_NOTICE','DE'),'DESTINO_DE')
  assert.equal(generatedDocumentDepartment('ARRIVAL_NOTICE','CR','TRANSITO'),'TRANSITO')
  assert.equal(generatedDocumentDepartment('DELIVERY_ORDER','PA'),'PANAMA')
  assert.equal(generatedDocumentDepartment('DELIVERY_ORDER',null),'DOCUMENTACION')
})

test('own HBL preparation consumes protected registry and existing DH workspace', async () => {
  const { readFileSync } = await import('node:fs')
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
  const api = readFileSync(new URL('../src/modules/operations/services/operationsApi.ts', import.meta.url), 'utf8')
  assert.ok(api.includes('/documents/v2?prepareOwnHbl=true'))
  assert.ok(view.includes('<DhCard v-if="ownHblVisible"'))
  assert.ok(view.includes(':columns="ownHblColumns" :rows="ownHbl.draft.lines"'))
  assert.ok(view.includes('next.caseVersion !== version'))
  assert.ok(view.includes('ownHblSequence === seq'))
  assert.ok(view.includes("auth.userId === actor"))
  assert.ok(view.includes('Sin emisión'))
})


test('own HBL shows authoritative GCF and route/payment data rather than manual HBL overrides', async () => {
  const { readFileSync } = await import('node:fs')
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
  assert.ok(view.includes('Bill of lading no. (GCF)'))
  assert.ok(view.includes('Port of discharge (POE)'))
  assert.ok(view.includes('Place of delivery by carrier (POD)'))
  assert.ok(!view.includes('<DhCard v-if="ownHblForm" title="Datos propios del BL"'))
})

test('FCL origin saves individual cargo and HBL formats weight using decimal comma', async () => {
  const { hydrateOriginDetails, buildOriginDetailsPatch } = await import('../src/modules/operations/utils/originOperationalFields.ts')
  const { formatHouseBillTotal } = await import('../src/modules/operations/utils/operationsHouseBillDraft.ts')
  const base = hydrateOriginDetails({equipment:[{containerNumber:'A'},{containerNumber:'B'}]},2)
  const current = structuredClone(base)
  current.equipment[0].packageCount = '66'
  current.equipment[0].cargoDescription = 'PARTS A'
  current.equipment[1].packageCount = '89'
  current.equipment[1].cargoDescription = 'PARTS B'
  const patch = buildOriginDetailsPatch(current,base,[],true)
  assert.equal(patch.equipment[0].packageCount,'66')
  assert.equal(patch.equipment[1].cargoDescription,'PARTS B')
  assert.equal(formatHouseBillTotal(16471,'KG','weight'),'16.471,00 KG')
  assert.equal(formatHouseBillTotal(57.408,'CBM','volume'),'57,408 CBM')
  assert.equal(formatHouseBillTotal(155),'155')
})


test('FCL package type is selected per physical container and survives hydration and patch', async () => {
  const { hydrateOriginDetails, buildOriginDetailsPatch, packageTypeChoices } = await import('../src/modules/operations/utils/originOperationalFields.ts')
  const base = hydrateOriginDetails({equipment:[{containerNumber:'A',packageCount:'66'},{containerNumber:'B',packageCount:'89'}]},2)
  const draft = structuredClone(base)
  draft.equipment[0].packageType = 'Cajas'
  draft.equipment[1].packageType = 'Pallets'
  const patch = buildOriginDetailsPatch(draft,base,[],true)
  assert.equal(patch.equipment[0].packageType,'Cajas')
  assert.equal(patch.equipment[1].packageType,'Pallets')
  assert.equal(hydrateOriginDetails({equipment:patch.equipment},2).equipment[1].packageType,'Pallets')
  assert.ok(packageTypeChoices('CTNS').some(x => x.value === 'CTNS'))
})


test('own HBL has optional EXW and manual THC/D with verified server-side Panama road freight', async () => {
  const { houseBillSupportsPreparation, houseBillChargeText } = await import('../src/modules/operations/utils/operationsHouseBillDraft.ts')
  assert.equal(houseBillSupportsPreparation('FCL','{"transportType":"MARITIME"}','CR'),true)
  assert.equal(houseBillSupportsPreparation('FCL','{"transportType":"MULTIMODAL"}','CR'),true)
  assert.equal(houseBillSupportsPreparation('FCL','{"transportType":"MULTIMODAL"}','HN'),false)
  assert.equal(houseBillSupportsPreparation('FTL','{"transportType":"MULTIMODAL"}','CR'),false)
  assert.equal(houseBillChargeText({currency:'USD',amount:280}),'280,00 USD')
  assert.equal(houseBillChargeText(null),'Pendiente')
  const { readFileSync } = await import('node:fs')
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
  assert.ok(view.includes('label="Cargos EXW"'))
  assert.ok(view.includes('label="Cargos THC/D"'))
  assert.ok(view.includes('label="Monto THC/D"'))
  assert.ok(view.includes('v-if="ownHbl.draft.panamaCostaRica"'))
})
