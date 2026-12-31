import test from 'node:test'
import assert from 'node:assert/strict'
import { currentDocumentRegistryRows, operationalDocumentRows, isLatestOperationalDocumentVersion, operationalDocumentGroups, operationalDepartmentLabel, matchesDocumentFilter, mergeQuoteDocumentReferences, roadEvidenceStatus, unifiedDocumentRows, filterDocumentRegistry } from '../src/modules/operations/utils/operationalDocumentRows.ts'

const version = { id: 'version-1', versionNumber: 1, storageFileId: 'file-1',
  fileName: 'hbl.pdf', mimeType: 'application/pdf', uploadedBy: 'operator-1',
  uploadedAtUtc: '2026-11-28T12:00:00Z', reviewStatus: 'PENDING' }
const origin = { id: 'document-1', documentTypeCode: 'HBL', ownerStageId: 'stage-origin',
  departmentCode: 'COORDINACION_ORIGEN', status: 'PENDING_REVIEW', version: 1,
  createdAtUtc: version.uploadedAtUtc, versions: [version] }
const transit = { ...origin, id: 'document-2', ownerStageId: 'stage-transit',
  departmentCode: 'TRANSITO', versions: [{ ...version, id: 'version-2', storageFileId: 'file-2' }] }
const response = { caseId: 'case-1', enabled: true, items: [origin, transit],
  documentCatalog: [{ code: 'HBL', versioned: true }, { code: 'COMMERCIAL_INVOICE', versioned: false }] }

test('both tabs reuse the identical document and Storage reference', () => {
  const all = operationalDocumentRows(response, 'case-1')
  const own = operationalDocumentRows(response, 'case-1', 'COORDINACION_ORIGEN')
  assert.equal(all.length, 2)
  assert.deepEqual(own, [all[0]])
  assert.equal(own[0].storageFileId, 'file-1')
  assert.equal(own[0].documentId, 'document-1')
  assert.equal(own[0].ownerStageId, 'stage-origin')
})
test('a stale response or disabled registry exposes no rows', () => {
  assert.deepEqual(operationalDocumentRows(response, 'case-2'), [])
  assert.deepEqual(operationalDocumentRows({ ...response, enabled: false }, 'case-1'), [])
  assert.deepEqual(operationalDocumentRows(null, 'case-1'), [])
})
test('multiple versions remain visible, duplicate versions are not repeated', () => {
  const replacement = { ...version, id: 'version-3', versionNumber: 2, storageFileId: 'file-3' }
  const items = [{ ...origin, versions: [replacement, version, version] }, transit]
  const rows = operationalDocumentRows({ ...response, items }, 'case-1', 'COORDINACION_ORIGEN')
  assert.deepEqual(rows.map(r => r.storageFileId), ['file-3', 'file-1'])
  assert.deepEqual(rows.map(r => r.versionNumber), [2, 1])
})

test('authorized documents group by owner, including each country, without changing references', () => {
  const country = { ...origin, id: 'document-3', ownerStageId: 'stage-hn',
    departmentCode: 'DESTINO_HN', versions: [{ ...version, id: 'version-3', storageFileId: 'file-3' }] }
  const rows = operationalDocumentRows({ ...response, items: [country, transit, origin] }, 'case-1')
  const groups = operationalDocumentGroups(rows)
  assert.deepEqual(groups.map(g => g.departmentCode), ['COORDINACION_ORIGEN', 'TRANSITO', 'DESTINO_HN'])
  assert.deepEqual(groups.flatMap(g => g.rows.map(r => r.storageFileId)), ['file-1', 'file-2', 'file-3'])
  assert.equal(operationalDepartmentLabel('DESTINO_HN'), 'Destino · Honduras')
  assert.equal(operationalDepartmentLabel('DESTINO_DE'), 'Destino · Alemania')
  assert.equal(operationalDepartmentLabel('PANAMA'), 'Destino · Panamá')
  assert.deepEqual(operationalDocumentGroups([]), [])
})

test('type filter and normalized text search apply together to all document sources', () => {
  assert.equal(matchesDocumentFilter('Factura comercial', ['Revisión de carga'], 'Factura comercial', 'revision'), true)
  assert.equal(matchesDocumentFilter('HBL', ['factura.pdf'], 'Factura comercial', 'factura'), false)
  assert.equal(matchesDocumentFilter('Documento de cotización', ['QUO'], 'ALL', 'quo'), true)
})
test('accepted quote storage IDs supplement existing typed attachments without duplicating', () => {
  const source = [{ storageId: 'abc', categoryLabel: 'Booking' }]
  assert.deepEqual(mergeQuoteDocumentReferences(source, ['ABC', 'def', 'def']), [
    source[0], { storageId: 'def', categoryLabel: 'Documento de cotización' },
  ])
  assert.deepEqual(mergeQuoteDocumentReferences(undefined), [])
})

test('linked QUO invoice and packing list are received without fabricating approval', () => {
  const links = [{ source: 'QUO', item: { storageVerified: true, label: 'Invoice' } },
    { source: 'QUO', item: { storageVerified: true, label: 'Packing List (PL)' } }]
  assert.equal(roadEvidenceStatus('COMMERCIAL_INVOICE', false, false, links), 'Recibido · QUO')
  assert.equal(roadEvidenceStatus('PACKING_LIST', false, false, links), 'Recibido · QUO')
  assert.equal(roadEvidenceStatus('LOADING_ORDER', false, false, links), 'Pendiente')
  assert.equal(roadEvidenceStatus('COMMERCIAL_INVOICE', true, false, links), 'Aprobado')
  assert.equal(roadEvidenceStatus('COMMERCIAL_INVOICE', false, true, []), 'Recibido · por revisar')
  assert.equal(roadEvidenceStatus('COMMERCIAL_INVOICE', false, false, [{ source: 'QUO', item: { storageVerified: false, label: 'Invoice' } }]), 'Pendiente')
  assert.equal(roadEvidenceStatus('COMMERCIAL_INVOICE', false, false, [{ source: 'QUO', item: { storageVerified: true, label: 'Supplier Invoice' } }]), 'Pendiente')
})

test('only the latest registered version of the current case can be replaced', () => {
  const latest = { ...version, id: 'v2', versionNumber: 2, storageFileId: 'file-v2' }
  const current = { ...response, items: [{ ...origin, versions: [latest, version] }] }
  const [newest, historical] = operationalDocumentRows(current, 'case-1')
  assert.equal(isLatestOperationalDocumentVersion(current, 'case-1', newest), true)
  assert.equal(isLatestOperationalDocumentVersion(current, 'case-1', historical), false)
  assert.equal(isLatestOperationalDocumentVersion(current, 'other-case', newest), false)
  assert.equal(isLatestOperationalDocumentVersion(current, 'case-1', { ...newest, id: 'forged' }), false)
  assert.equal(isLatestOperationalDocumentVersion(current, 'case-1', { ...newest, ownerStageId: 'other-stage' }), false)
})

test('removed documents are absent from all active department projections', () => {
  const removed = { ...origin, status: 'REMOVED', version: 2, canRemove: false }
  const current = { ...response, items: [removed, transit] }
  const all = operationalDocumentRows(current, 'case-1')
  assert.equal(all.length, 1)
  assert.equal(all[0].documentId, transit.id)
  assert.deepEqual(operationalDocumentRows(current, 'case-1', 'COORDINACION_ORIGEN'), [])
})


test('linked and uploaded invoices share one canonical type filter and preserve provenance', () => {
  const stored = operationalDocumentRows({...response, items: [{...origin, documentTypeCode:'COMMERCIAL_INVOICE'}]}, 'case-1')
  const linked = [
    {source:'QUO',item:{id:'a',storageId:'A',fileName:'factura.xls',label:'Invoice',storageVerified:true}},
    {source:'Apertura',item:{id:'a',storageId:'a',fileName:'factura.xls',label:'Invoice',storageVerified:true}},
    {source:'QUO',item:{id:'b',storageId:'FILE-1',fileName:'duplicate.pdf',label:'Invoice',storageVerified:true}},
    {source:'Apertura',item:{id:'c',storageId:'c',fileName:'packing.pdf',label:'Packing List (PL)',storageVerified:false}},
  ]
  const label = code => ({COMMERCIAL_INVOICE:'Factura comercial',PACKING_LIST:'Lista de empaque'})[code] || code
  const rows = unifiedDocumentRows(stored, linked, label)
  assert.equal(rows.length, 3)
  assert.equal(filterDocumentRegistry(rows,'Factura comercial','').length, 2)
  assert.equal(filterDocumentRegistry(rows,'Factura comercial','invoice').length, 1)
  assert.equal(filterDocumentRegistry(rows,'ALL','quo')[0].linked.source,'QUO')
  assert.equal(rows[1].operational,null)
  assert.equal(rows[1].linked.item.storageVerified,true)
  assert.equal(rows[2].linked.item.storageVerified,false)
  assert.equal(filterDocumentRegistry(rows,'Lista de empaque','packing').length,1)
})
test('linked-only records appear even if the protected registry is unavailable', () => {
  const rows = unifiedDocumentRows([], [{source:'QUO',item:{id:'a',storageId:'a',fileName:'test.pdf',label:'Invoice',storageVerified:true}}], ()=>'Factura comercial')
  assert.equal(filterDocumentRegistry(rows,'Factura comercial','test').length,1)
})


test('explicit current version, cross-department provenance, user name and authorization remain intact', () => {
  const latest = {...version, id:'v2',versionNumber:2,storageFileId:'file-v2',storageOwnerStageId:'stage-transit',departmentCode:'TRANSITO',uploadedByName:'Operador autorizado',canRemove:true}
  const current = {...response, items:[{...origin,currentVersionId:version.id,canReplace:true,documentNumber:'HBL-1',versions:[latest,version]}]}
  const [newer, older] = operationalDocumentRows(current,'case-1')
  assert.equal(isLatestOperationalDocumentVersion(current,'case-1',newer),false)
  assert.equal(isLatestOperationalDocumentVersion(current,'case-1',older),true)
  assert.equal(newer.storageOwnerStageId,'stage-transit')
  assert.equal(newer.departmentCode,'TRANSITO')
  assert.equal(newer.canRemoveVersion,true)
  assert.equal(newer.documentNumber,'HBL-1')
  const [row, old] = unifiedDocumentRows([newer,older],[],code=>code)
  assert.equal(row.uploadedBy,'Operador autorizado')
  assert.equal(old.uploadedBy,'operator-1')
})

test('registry shows server-selected version and independent unlimited documents', () => {
  const next = {...version,id:'v2',versionNumber:2,storageFileId:'file-v2'}
  const first = {...origin,currentVersionId:version.id,versions:[next,version]}
  const invoice = {...transit,documentTypeCode:'COMMERCIAL_INVOICE'}
  const invoice2 = {...invoice,id:'invoice-2',versions:[{...version,id:'invoice-v2',storageFileId:'invoice-file-2'}]}
  const snapshot = {...response,items:[first,invoice,invoice2]}
  const all = operationalDocumentRows(snapshot,'case-1')
  const current = currentDocumentRegistryRows(snapshot,'case-1',all)
  assert.deepEqual(current.map(row=>row.id),['version-1','version-2','invoice-v2'])
  assert.equal(all.length,4)
  assert.deepEqual(currentDocumentRegistryRows(snapshot,'case-other',all),[])
})

test('historical comments are searchable for an authorized current document',()=>{
 const row={id:'operational:v2',area:'Origen',type:'Información contacto Shipper',fileName:'contacto.doc',uploadedBy:'Operador',operational:{comment:'Actual',sequenceKey:'doc-1'},linked:null};
 const history=[{sequenceKey:'doc-1',comment:'Teléfono anterior'},{sequenceKey:'other',comment:'Confidencial ajeno'}];
 assert.equal(filterDocumentRegistry([row],'ALL','telefono anterior',history).length,1);
 assert.equal(filterDocumentRegistry([row],'ALL','confidencial ajeno',history).length,0);
});

test('legacy families share the current version across owner regeneration, with isolated areas and planned stages', () => {
  const first = { ...origin, planStageId: 'leg-a', versions: [{ ...version, sequenceNumber: 1, sequenceActive: true, comment: 'Reserva original' }] }
  const newer = { ...first, id: 'new-family', ownerStageId: 'regenerated-owner',
    versions: [{ ...version, id: 'new-version', storageFileId: 'another-file', sequenceNumber: 2, sequenceActive: true, comment: 'Reserva vigente' }] }
  const otherLeg = { ...transit, departmentCode: first.departmentCode, planStageId: 'leg-b',
    versions: [{ ...transit.versions[0], sequenceNumber: 1, sequenceActive: true }] }
  const snapshot = { ...response, items: [first, newer, otherLeg] }
  const rows = operationalDocumentRows(snapshot, 'case-1')
  const current = currentDocumentRegistryRows(snapshot, 'case-1', rows)
  assert.deepEqual(current.map(row => row.id), ['new-version', 'version-2'])
  const registry = unifiedDocumentRows(current, [], () => 'Booking')
  assert.equal(registry[0].operational.comment, 'Reserva vigente')
  assert.equal(filterDocumentRegistry(registry, 'ALL', 'reserva original', rows).length, 1)
  assert.deepEqual(currentDocumentRegistryRows(snapshot, 'case-1', rows.filter(row => row.id !== 'new-version')).map(row => row.id),
    ['version-1', 'version-2'])
})

test('unlimited historical files remain separate and never include deleted revisions', () => {
  const historical = { ...version, id: 'historic', storageFileId: 'historic-file', comment: 'Sólo esta imagen' }
  const deleted = { ...historical, id: 'deleted', removedAtUtc: version.uploadedAtUtc }
  const snapshot = { ...response, items: [{ ...origin, documentTypeCode: 'IMAGES', versions: [version, historical, deleted] }],
    documentCatalog: [{ code: 'IMAGES', versioned: false }] }
  const projected = operationalDocumentRows(snapshot, 'case-1')
  const rows = currentDocumentRegistryRows(snapshot, 'case-1', projected)
  assert.deepEqual(rows.map(row => row.id), ['version-1', 'historic'])
  assert.ok(rows.every(row => !row.versioned))
  const registry = unifiedDocumentRows(rows, [], () => 'Imágenes')
  assert.deepEqual(filterDocumentRegistry(registry, 'ALL', 'sólo esta imagen', projected).map(row => row.id), ['operational:historic'])
})
