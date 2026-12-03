import test from 'node:test'
import assert from 'node:assert/strict'
import { operationalDocumentRows, operationalDocumentGroups, operationalDepartmentLabel, matchesDocumentFilter, mergeQuoteDocumentReferences } from '../src/modules/operations/utils/operationalDocumentRows.ts'

const version = { id: 'version-1', versionNumber: 1, storageFileId: 'file-1',
  fileName: 'hbl.pdf', mimeType: 'application/pdf', uploadedBy: 'operator-1',
  uploadedAtUtc: '2026-11-28T12:00:00Z', reviewStatus: 'PENDING' }
const origin = { id: 'document-1', documentTypeCode: 'HBL', ownerStageId: 'stage-origin',
  departmentCode: 'COORDINACION_ORIGEN', status: 'PENDING_REVIEW', version: 1,
  createdAtUtc: version.uploadedAtUtc, versions: [version] }
const transit = { ...origin, id: 'document-2', ownerStageId: 'stage-transit',
  departmentCode: 'TRANSITO', versions: [{ ...version, id: 'version-2', storageFileId: 'file-2' }] }
const response = { caseId: 'case-1', enabled: true, items: [origin, transit] }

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


import { operationsDocumentAccept, normalizeOperationsDocumentFile } from '../src/modules/operations/utils/operationsDocumentFormats.ts'
test('protected document selection permits Office and raster formats, not executable or macro formats', () => {
  for (const [name, mime] of [
    ['invoice.DOCX', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['list.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['invoice.pdf', 'application/pdf'], ['foto.png', 'image/png'], ['foto.jpeg', 'image/jpeg'],
    ['foto.gif', 'image/gif'], ['foto.webp', 'image/webp'],
  ]) {
    assert.equal(normalizeOperationsDocumentFile(new File(['content'], name, { type: mime }))?.type, mime)
    assert.equal(normalizeOperationsDocumentFile(new File(['content'], name))?.type, mime)
  }
  for (const name of ['x.exe','x.dll','x.js','x.ts','x.py','x.cs','x.sh','x.bat','x.zip','x.docm','x.xlsm','x.svg','x.html','x.pdf.exe','x.doc','x.xls']) {
    assert.equal(normalizeOperationsDocumentFile(new File(['content'], name)), null)
  }
  assert.equal(normalizeOperationsDocumentFile(new File(['content'], 'x.docx', {type:'text/javascript'})), null)
  assert.ok(operationsDocumentAccept.includes('.docx') && operationsDocumentAccept.includes('.xlsx'))
  assert.ok(!operationsDocumentAccept.includes('.xlsm'))
})
