// Contract for the server-owned maritime document preparation snapshot.
 // The generic generated-document HTML must not be used for an issued own BL.
export type HouseBillParty = {
  name: string | null
  address: string | null
  taxId: string | null
  phone: string | null
  email: string | null
}
export type HouseBillCargoLine = {
  containerNumber: string | null
  sealNumber: string | null
  marks: string | null
  equipmentType: string | null
  packages: number | null
  packageType: string | null
  description: string | null
  grossWeightKg: number | null
  measurementCbm: number | null
}
export type HouseBillChargeAmount = { currency: string; amount: number }
export type HouseBillDraft = {
  bookingNumber: string | null
  billNumber: string | null
  exportReferences: string | null
  shipper: HouseBillParty | null
  consignee: HouseBillParty | null
  notifyParty: HouseBillParty | null
  forwardingAgent: string | null
  deliveryAgent: string | null
  originCountry: string | null
  initialCarriage: string | null
  placeOfReceipt: string | null
  vessel: string | null
  voyage: string | null
  portOfLoading: string | null
  portOfDischarge: string | null
  placeOfDelivery: string | null
  freightPayableAt: string | null
  movementType: string | null
  freightPayment: 'Collect' | 'Prepaid' | null
  currency: string | null
  internationalFreight: number | null
  issueDate: string | null
  lines: HouseBillCargoLine[]
  originCharges?: HouseBillChargeAmount | null
  thcCharges?: HouseBillChargeAmount | null
  landFreight?: HouseBillChargeAmount | null
  includeExw?: boolean
  includeThc?: boolean
  panamaCostaRica?: boolean
}
export type HouseBillTotals = {
  packages: number | null
  grossWeightKg: number | null
  measurementCbm: number | null
}
export type HouseBillDocumentInputs = Pick<HouseBillDraft, 'forwardingAgent' | 'deliveryAgent' | 'initialCarriage' | 'freightPayableAt' | 'movementType' | 'freightPayment'> & {
  includeExw?: boolean
  includeThc?: boolean
  thcAmount?: number | null
  thcCurrency?: string | null
}
export type HouseBillSnapshot = {
  caseId: string
  caseVersion: number
  draftVersion: number
  canEdit: boolean
  issuanceEnabled: boolean
  draft: HouseBillDraft
  inputs?: HouseBillDocumentInputs
  totals: HouseBillTotals
  blockers: string[]
}
export type SaveHouseBillDraft = {
  expectedCaseVersion: number
  expectedDraftVersion: number
  inputs: HouseBillDocumentInputs
}

// No client arithmetic or substitution of a missing value with zero.
export function formatHouseBillTotal(value: number | null, unit = '', kind: 'packages' | 'weight' | 'volume' | 'money' = unit.toUpperCase() === 'CBM' ? 'volume' : ['KG', 'KGS'].includes(unit.toUpperCase()) ? 'weight' : 'packages'): string {
  if (value === null || !Number.isFinite(value)) return 'Pendiente'
  const digits = kind === 'packages' ? 0 : 2
  // Explicit dot grouping and decimal comma, matching the printed HBL.
  const number = new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: kind === 'volume' ? 3 : digits }).format(value)
  return [number, unit].filter(Boolean).join(' ')
}
export function houseBillCanPreview(snapshot: HouseBillSnapshot | null, dirty: boolean, stale: boolean): boolean {
  return snapshot !== null && snapshot.draftVersion > 0 && !dirty && !stale
}

export function houseBillSupportsPreparation(modality: string, openingJson: string | null | undefined, destinationCountryCode?: string | null): boolean {
  if (!['FCL','LCL'].includes(modality)) return false
  try {
    const raw = JSON.parse(openingJson || '{}')
    const mode = typeof raw?.transportType === 'string' ? raw.transportType.trim().toUpperCase() : ''
    return ['MARITIME','SEA','OCEAN'].includes(mode) ||
      (mode === 'MULTIMODAL' && destinationCountryCode?.trim().toUpperCase() === 'CR')
  } catch { return false }
}

export function houseBillChargeText(charge?: HouseBillChargeAmount | null): string {
  return charge ? formatHouseBillTotal(charge.amount, charge.currency, 'money') : 'Pendiente'
}
