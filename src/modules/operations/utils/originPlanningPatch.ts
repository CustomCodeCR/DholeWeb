import type { operationsApi } from '../services/operationsApi'

export interface OriginPlanningDraft {
  etd: string
  eta: string
  consolidationReference: string
  consolidationId: string
  consolidationNumber: number | null
  clientPoReference: string
  invoiceReference: string
  coordination?: Record<string, string>
}

export type OriginPlanningPatch = Parameters<typeof operationsApi.updateOriginPlanning>[1]

export const originCoordinationFields = [
  { key: 'shippingOrderDate', profileCode: 'shippingOrder', label: 'Fecha Shipping Order', type: 'date' },
  { key: 'cargoReadyDate', profileCode: 'cargoReadyDate', label: 'Fecha de carga lista', type: 'date' },
  { key: 'hbl', profileCode: 'hbl', label: 'Número HBL', type: 'text' },
  { key: 'booking', profileCode: 'booking', label: 'Número de booking', type: 'text' },
  { key: 'mbl', profileCode: 'mbl', label: 'Número MBL', type: 'text' },
  { key: 'departureVessel', profileCode: 'departureVessel', label: 'Barco de salida', type: 'text' },
  { key: 'departureVoyage', profileCode: 'departureVoyage', label: 'Viaje de salida', type: 'text' },
  { key: 'warehouseEntryNumber', profileCode: 'warehouseEntryNumber', label: 'Número de WHS', type: 'text' },
] as const

export function applicableOriginCoordinationFields(fields: ReadonlyArray<{ code: string }>) {
  const codes = new Set(fields.map(field => field.code))
  return originCoordinationFields.filter(field => codes.has(field.profileCode))
}


/** Do not resend unchanged date-only input values: an existing timestamp may
 * have finer precision than the current legacy date input. */
export function buildOriginPlanningPatch(
  current: OriginPlanningDraft,
  baseline: OriginPlanningDraft,
  expectedVersion: number,
  modality: string,
  shippingReferencesApplicable: boolean,
  coordinationFields: ReadonlyArray<{ key: string }> = [],
): OriginPlanningPatch {
  const patch: OriginPlanningPatch = { expectedVersion }
  for (const key of ['etd', 'eta', 'clientPoReference', 'invoiceReference'] as const) {
    if (current[key] !== baseline[key] && (shippingReferencesApplicable || key === 'etd' || key === 'eta')) patch[key] = current[key]
  }
  const changed = current.consolidationId !== baseline.consolidationId || current.consolidationNumber !== baseline.consolidationNumber || current.consolidationReference !== baseline.consolidationReference
  if ((modality === 'LCL' || modality === 'LTL') && changed) {
    patch.consolidationReference = current.consolidationReference
    if (modality === 'LCL') {
      patch.consolidationId = current.consolidationId
      patch.consolidationNumber = current.consolidationNumber
    }
  }
  const coordination: Record<string, string> = {}
  for (const { key } of coordinationFields) {
    const value = current.coordination?.[key] ?? ''
    if (value !== (baseline.coordination?.[key] ?? '')) coordination[key] = value
  }
  if (Object.keys(coordination).length) patch.coordination = coordination
  return patch
}
