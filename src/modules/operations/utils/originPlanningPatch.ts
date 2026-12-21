import type { operationsApi } from '../services/operationsApi'

export interface OriginPlanningDraft {
  etd: string
  eta: string
  consolidationReference: string
  consolidationId: string
  itineraryId?: string
  consolidationNumber: number | null
  clientPoReference: string
  invoiceReference: string
  bookingNumber?: string
  bookingConfirmedDate?: string
  shippingOrderDate?: string
}

export type OriginPlanningPatch = Parameters<typeof operationsApi.updateOriginPlanning>[1]

/** Do not resend unchanged date-only input values: an existing timestamp may
 * have finer precision than the current legacy date input. */
export function buildOriginPlanningPatch(
  current: OriginPlanningDraft,
  baseline: OriginPlanningDraft,
  expectedVersion: number,
  modality: string,
  shippingReferencesApplicable: boolean,
): OriginPlanningPatch {
  const patch: OriginPlanningPatch = { expectedVersion }
  for (const key of ['etd', 'eta', 'clientPoReference', 'invoiceReference'] as const) {
    if (current[key] !== baseline[key] && (shippingReferencesApplicable || key === 'etd' || key === 'eta')) patch[key] = current[key]
  }
  if (modality === 'FCL' || modality === 'LCL') {
    for (const key of ['bookingNumber', 'bookingConfirmedDate', 'shippingOrderDate'] as const) {
      if (current[key] !== undefined && current[key] !== baseline[key]) patch[key] = current[key]
    }
  }
  const changed = current.consolidationId !== baseline.consolidationId || current.consolidationNumber !== baseline.consolidationNumber || current.consolidationReference !== baseline.consolidationReference
  if (['LCL', 'LTL'].includes(modality) && current.itineraryId !== undefined &&
      (current.itineraryId !== baseline.itineraryId || changed)) {
    patch.itineraryId = current.itineraryId
  } else if (modality === 'LTL' && changed) {
    patch.consolidationReference = current.consolidationReference.trim()
    patch.consolidationId = ''
    patch.consolidationNumber = null
  } else if (modality === 'LCL' && changed) {
    patch.consolidationReference = current.consolidationReference
    patch.consolidationId = current.consolidationId
    patch.consolidationNumber = current.consolidationNumber
  }
  return patch
}

/** Matches OperationsOriginBookingPolicy.Applies; independent of profile request freshness. */
export function supportsOriginMaritimeBooking(modality: unknown, transport: unknown): boolean {
  const mode = typeof modality === 'string' ? modality.trim().toUpperCase() : ''
  const kind = typeof transport === 'string' ? transport.trim().toUpperCase() : ''
  return (mode === 'FCL' || mode === 'LCL') && (kind === '' || ['MARITIME', 'SEA', 'OCEAN'].includes(kind))
}

/** Use persisted codes, not a synthesized localized label from commercial display data. */
export function supportsPersistedOriginMaritimeBooking(modality: unknown, openingDataJson: string | null | undefined): boolean {
  try {
    const raw: unknown = JSON.parse(openingDataJson || '{}')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
    return supportsOriginMaritimeBooking(modality, (raw as Record<string, unknown>).transportType)
  } catch { return false }
}

/** EXW requirements apply to a pickup/Incoterm edit, not an unrelated draft field. */
export function requiresOriginPickupValidation(
  current: { incoterm: string; pickupPointsJson: string; pickupServiceId: string },
  baseline: { incoterm: string; pickupPointsJson: string; pickupServiceId: string },
): boolean {
  return current.incoterm === 'EXW' && (current.incoterm !== baseline.incoterm ||
    current.pickupPointsJson !== baseline.pickupPointsJson || current.pickupServiceId !== baseline.pickupServiceId)
}
