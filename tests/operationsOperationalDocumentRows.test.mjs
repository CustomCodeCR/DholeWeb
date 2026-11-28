import test from 'node:test'
import assert from 'node:assert/strict'
import { operationalDocumentRows } from '../src/modules/operations/utils/operationalDocumentRows.ts'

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
