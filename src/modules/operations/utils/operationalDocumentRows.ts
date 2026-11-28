import type { OperationsDocumentsV2, OperationsDocumentVersionV2 } from '../services/operationsApi'

export interface OperationalDocumentRow extends OperationsDocumentVersionV2, Record<string, unknown> {
  documentId: string
  documentTypeCode: string
  ownerStageId: string
  departmentCode: string
}

/** The same registry supplies Documentation and Origin. Never substitute a
 * previous IDTRA's response or use a generic Storage URL for these rows. */
export function operationalDocumentRows(
  response: OperationsDocumentsV2 | null, caseId: string, department?: string,
): OperationalDocumentRow[] {
  if (!response?.enabled || response.caseId !== caseId) return []
  const seen = new Set<string>()
  const rows: OperationalDocumentRow[] = []
  for (const doc of response.items) {
    if (department && doc.departmentCode !== department) continue
    for (const version of doc.versions) {
      if (seen.has(version.id)) continue
      seen.add(version.id)
      rows.push({ ...version, documentId: doc.id, documentTypeCode: doc.documentTypeCode,
        ownerStageId: doc.ownerStageId, departmentCode: doc.departmentCode })
    }
  }
  return rows
}
