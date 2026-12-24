export const cargoDocumentKinds = [
  { value: 'MANIFEST_MASTER', label: 'Manifiesto master' },
  { value: 'MANIFEST_COUNTRY', label: 'Manifiesto master por país' },
  { value: 'MANIFEST_CHILD', label: 'Manifiesto hijo' },
  { value: 'CARTA_PORTE', label: 'Carta Porte' },
  { value: 'BL', label: 'BL' },
  { value: 'HBL', label: 'HBL' },
  { value: 'MAWB', label: 'MAWB' },
  { value: 'HAWB', label: 'HAWB' },
  { value: 'PACKING_LIST', label: 'Packing List' },
  { value: 'PRE_ALERT', label: 'Prealerta' },
  { value: 'CARGO_DECLARATION', label: 'Declaración de mercancías' },
]
export interface CargoDocumentAmounts {
  packages: number | null
  grossKg: number | null
  netKg: number | null
  volumeCbm: number | null
  volumetricKg: number | null
  chargeableKg: number | null
}
interface CargoDocumentLine {
  line: {
    id: string
    equipmentId: string | null
    cabysCode: string | null
    cabysDescription: string | null
    commercialDescription: string | null
    packageCode: string | null
    packageName: string | null
    quantity: number
    size: { length: number; width: number; height: number; unit: string } | null
    stackable: boolean | null
  }
  grossKg: number | null
  netKg: number | null
  volumeCbm: number | null
}
export interface CargoDocumentProjection {
  kind: string
  consolidationId: string | null
  country: string | null
  totals: CargoDocumentAmounts
  blockers: string[]
  shipments: {
    caseId: string
    idtra: string
    country: string | null
    modality: string
    confirmed: boolean
    totals: CargoDocumentAmounts
    lines: CargoDocumentLine[]
    equipment: {
      id: string
      position: number
      number: string | null
      seal: string | null
      type: string | null
      catalogCode: string | null
      vehiclePlate: string | null
    }[]
  }[]
}
export interface CargoDocumentHistory extends Record<string, unknown> {
  id: string
  versionNumber: number
  createdBy: string
  createdAtUtc: string
  templateVersion: string | null
  scopeKey: string
  potentiallyOutdated: boolean
  payloadSha256: string
}
export interface CargoDocumentPreparation {
  cargo: CargoDocumentProjection | null
  fingerprint: string | null
  latestVersion: number
  issuanceEnabled: false
  history: CargoDocumentHistory[]
}
export interface CargoDocumentEnvelope {
  schemaVersion: number
  userId: string
  createdAtUtc: string
  version: number
  templateVersion: string | null
  cargo: CargoDocumentProjection
}
export const formatCargoDocumentAmount = (value: number | null | undefined) =>
  value == null ? '—' : value.toLocaleString('es-CR', { maximumFractionDigits: 8 })
export function cargoDocumentTableRows(cargo: CargoDocumentProjection | null) {
  return (cargo?.shipments ?? []).flatMap((shipment) =>
    shipment.lines.map((row) => {
      const equipment = shipment.equipment.find((item) => item.id === row.line.equipmentId)
      const size = row.line.size
      return {
        id: shipment.caseId + ':' + row.line.id,
        idtra: shipment.idtra,
        country: shipment.country ?? '—',
        equipment: equipment
          ? [equipment.number || equipment.vehiclePlate, equipment.type, equipment.seal]
              .filter(Boolean)
              .join(' · ') || '—'
          : '—',
        cabys: row.line.cabysCode || '—',
        description: row.line.commercialDescription || '—',
        package: row.line.packageName || row.line.packageCode || '—',
        quantity: formatCargoDocumentAmount(row.line.quantity),
        gross: formatCargoDocumentAmount(row.grossKg),
        net: formatCargoDocumentAmount(row.netKg),
        volume: formatCargoDocumentAmount(row.volumeCbm),
        dimensions: size
          ? [size.length, size.width, size.height].map(formatCargoDocumentAmount).join(' × ') +
            ' ' +
            (size.unit || '')
          : '—',
      }
    }),
  )
}
