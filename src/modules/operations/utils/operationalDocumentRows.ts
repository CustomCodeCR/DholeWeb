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

/** Group only already-authorized, deduplicated operational rows by owning area. */
export function operationalDocumentGroups(rows: OperationalDocumentRow[]) {
  const groups = new Map<string, OperationalDocumentRow[]>()
  for (const row of rows) {
    const group = groups.get(row.departmentCode) ?? []
    group.push(row)
    groups.set(row.departmentCode, group)
  }
  const order = ['APERTURAS', 'DOCUMENTACION', 'COORDINACION_ORIGEN', 'TRANSITO']
  const position = (code: string) => order.includes(code) ? order.indexOf(code) : order.length
  return [...groups].sort(([a], [b]) => position(a) - position(b) || a.localeCompare(b))
    .map(([departmentCode, rows]) => ({ departmentCode, rows }))
}

export function operationalDepartmentLabel(code: string): string {
  const labels: Record<string, string> = {
    APERTURAS: 'Aperturas', DOCUMENTACION: 'Documentación', COORDINACION_ORIGEN: 'Origen',
    TRANSITO: 'Tránsito',
  }
  const country = code === 'COSTA_RICA' ? 'CR' : code === 'PANAMA' ? 'PA' : /^DESTINO_[A-Z]{2}$/.test(code) ? code.slice(8) : ''
  if (country) {
    const name = new Intl.DisplayNames(['es'], { type: 'region', fallback: 'none' }).of(country)
    return 'Destino · ' + (name || country)
  }
  return labels[code] ?? code
}
