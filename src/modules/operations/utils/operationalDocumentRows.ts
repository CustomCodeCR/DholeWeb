import type { OperationsDocumentsV2, OperationsDocumentVersionV2 } from '../services/operationsApi'

export interface OperationalDocumentRow extends OperationsDocumentVersionV2, Record<string, unknown> {
  documentId: string
  documentTypeCode: string
  versioned: boolean
  ownerStageId: string
  effectiveOwnerStageId: string
  planStageId: string | null
  sequenceKey: string
  departmentCode: string
  documentStatus: string
  documentVersion: number
  canRemove: boolean
  canReplace: boolean
  canReview: boolean
  canComment: boolean
  canRemoveVersion: boolean
  storageOwnerStageId: string
  documentNumber: string | null
  masterDocumentId: string | null
  sourceCaseId: string
  linkedCaseIds: string[]
}

/** The same registry supplies Documentation and Origin. Never substitute a
 * previous IDTRA's response or use a generic Storage URL for these rows. */
export function operationalDocumentRows(
  response: OperationsDocumentsV2 | null, caseId: string, department?: string,
): OperationalDocumentRow[] {
  if (!response?.enabled || response.caseId !== caseId) return []
  const versionedTypes = new Set(response.documentCatalog?.filter(type => type.versioned).map(type => type.code))
  const seen = new Set<string>()
  const rows: OperationalDocumentRow[] = []
  for (const doc of response.items) {
    if (doc.status === 'REMOVED' || (department && doc.departmentCode !== department)) continue
    const versioned = versionedTypes.has(doc.documentTypeCode)
    for (const version of doc.versions) {
      if (seen.has(version.id) || version.removedAtUtc || (!versioned && (doc.status === 'ANNULLED' || version.reviewStatus === 'ANNULLED'))) continue
      seen.add(version.id)
      rows.push({ ...version, documentId: doc.id, documentTypeCode: doc.documentTypeCode, versioned,
        ownerStageId: doc.ownerStageId, effectiveOwnerStageId: doc.effectiveOwnerStageId || doc.ownerStageId,
        planStageId: doc.planStageId ?? null, sequenceKey: versioned ? JSON.stringify([doc.sourceCaseId || caseId, doc.documentTypeCode, doc.departmentCode, doc.planStageId ?? doc.ownerStageId]) : version.id,
        departmentCode: !versioned || version.sequenceNumber != null ? doc.departmentCode : version.departmentCode || doc.departmentCode, documentStatus: doc.status, documentVersion: doc.version, canRemove: doc.canRemove === true, canReplace: doc.canReplace === true, canReview: doc.canReview === true, canComment: doc.canComment === true,
        canRemoveVersion: version.canRemove === true, storageOwnerStageId: version.storageOwnerStageId || doc.ownerStageId, documentNumber: doc.documentNumber || null, masterDocumentId: doc.masterDocumentId || null, sourceCaseId: doc.sourceCaseId || caseId, linkedCaseIds: doc.linkedCaseIds || [] })
    }
  }
  return rows
}

/** The current revision must belong to the active case projection. */
export function isLatestOperationalDocumentVersion(response: OperationsDocumentsV2 | null, caseId: string, row: OperationalDocumentRow): boolean {
  if (!response?.enabled || response.caseId !== caseId) return false
  return response.items.some(doc => doc.id === row.documentId && doc.ownerStageId === row.ownerStageId &&
    doc.versions.some(v => v.id === row.id && v.versionNumber === row.versionNumber) &&
    (doc.currentVersionId !== undefined ? doc.currentVersionId === row.id : doc.versions.every(v => v.versionNumber <= row.versionNumber)))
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

/** Shared search and exact document-type filter for uploaded, generated and linked documents. */
export function matchesDocumentFilter(type: string, fields: string[], selected: string, search: string): boolean {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  if (selected !== 'ALL' && normalize(type) !== normalize(selected)) return false
  const query = normalize(search)
  return !query || [type, ...fields].some(value => normalize(value).includes(query))
}

/** Preserve typed metadata while recovering bare Storage IDs from the accepted snapshot. */
export function mergeQuoteDocumentReferences(source: unknown, storageIds?: string[]): Record<string, unknown>[] {
  const documents = new Map<string, Record<string, unknown>>()
  if (Array.isArray(source)) for (const value of source) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    const doc = value as Record<string, unknown>
    const id = String(doc.storageId || doc.id || '').trim()
    if (id) documents.set(id.toLowerCase(), doc)
  }
  for (const id of storageIds || []) {
    if (typeof id !== 'string' || !id.trim()) continue
    if (!documents.has(id.toLowerCase())) documents.set(id.toLowerCase(), { storageId: id, categoryLabel: 'Documento de cotización' })
  }
  return [...documents.values()]
}

/** Only exact, Storage-verified categories count as received; never infer from filenames. */
export function linkedRoadDocumentType(label: string): string | undefined {
  const category = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[_-]/g, ' ')
  if (['invoice', 'commercial invoice', 'factura comercial'].includes(category)) return 'COMMERCIAL_INVOICE'
  if (['packing list', 'packing list (pl)', 'lista de empaque'].includes(category)) return 'PACKING_LIST'
  if (['loading order', 'orden de carga'].includes(category)) return 'LOADING_ORDER'
}

export function roadEvidenceStatus(type: string, approved: boolean, registered: boolean, links: { source: string; item: { storageVerified: boolean; label: string } }[]): string {
  if (approved) return 'Aprobado'
  if (registered) return 'Recibido · por revisar'
  const link = links.find(({ item }) => item.storageVerified && linkedRoadDocumentType(item.label) === type)
  return link ? 'Recibido · ' + link.source : 'Pendiente'
}


export interface LinkedRegistryEntry {
  source: 'QUO' | 'Apertura'
  item: { id: string; storageId: string | null; fileName: string; label: string; storageVerified: boolean }
}
export interface DocumentRegistryRow extends Record<string, unknown> {
  id: string
  area: string
  type: string
  fileName: string
  uploadedBy: string
  uploadedAtUtc: string
  operational: OperationalDocumentRow | null
  linked: LinkedRegistryEntry | null
}
/** Unified display without inventing a protected version or permission for inherited files. */
export function unifiedDocumentRows(
  operational: OperationalDocumentRow[], linked: LinkedRegistryEntry[], label: (code: string) => string,
): DocumentRegistryRow[] {
  const seen = new Set(operational.map(row => row.storageFileId.toLowerCase()))
  const rows: DocumentRegistryRow[] = operational.map(row => ({
    id: 'operational:' + row.id, area: operationalDepartmentLabel(row.departmentCode),
    type: label(row.documentTypeCode), fileName: row.fileName, uploadedBy: row.uploadedByName || row.uploadedBy || 'No registrado', uploadedAtUtc: row.uploadedAtUtc, operational: row, linked: null,
  }))
  for (const entry of linked) {
    const key = (entry.item.storageId || entry.item.id).toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const code = linkedRoadDocumentType(entry.item.label)
    rows.push({ id: 'linked:' + key, area: entry.source === 'QUO' ? 'QUO' : 'Aperturas',
      type: code ? label(code) : entry.item.label, fileName: entry.item.fileName, uploadedBy: 'No registrado', uploadedAtUtc: '', operational: null, linked: entry })
  }
  return rows
}
export function filterDocumentRegistry(rows: DocumentRegistryRow[], selected: string, search: string, history: Pick<OperationalDocumentRow, 'sequenceKey' | 'comment'>[] = []): DocumentRegistryRow[] {
  const historicalComments = new Map<string, string[]>()
  for (const version of history) {
    if (!version.comment) continue
    const comments = historicalComments.get(version.sequenceKey) || []
    comments.push(version.comment)
    historicalComments.set(version.sequenceKey, comments)
  }
  return rows.filter(row => matchesDocumentFilter(row.type, [
    row.fileName, row.area, row.uploadedBy, row.operational?.comment || '', ...(row.operational ? historicalComments.get(row.operational.sequenceKey) || [] : []), row.linked?.item.label || '', row.linked?.source || '',
  ], selected, search))
}

/** Only the newest active revision visible to this caller represents a sequence. */
export function currentDocumentRegistryRows(response: OperationsDocumentsV2 | null, caseId: string, rows: OperationalDocumentRow[]): OperationalDocumentRow[] {
  if (!response?.enabled || response.caseId !== caseId) return []
  const current = new Map<string, OperationalDocumentRow>()
  for (const row of rows) {
    if (!row.versioned) {
      current.set(row.id, row)
    } else if (row.sequenceNumber == null) {
      if (isLatestOperationalDocumentVersion(response, caseId, row)) current.set(row.documentId, row)
    } else if (row.sequenceActive && row.sequenceNumber > (current.get(row.sequenceKey)?.sequenceNumber ?? 0)) {
      current.set(row.sequenceKey, row)
    }
  }
  return [...current.values()]
}

export const documentaryVersion = (row: OperationalDocumentRow) => row.sequenceNumber ?? row.versionNumber
