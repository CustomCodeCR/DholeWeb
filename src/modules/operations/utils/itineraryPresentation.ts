import type { OperationsItinerary, OperationsItineraryLeg, OperationsLegEstimatePatch } from '../services/operationsApi'

export function currentItinerary(response: OperationsItinerary | null, caseId?: string, version?: number) {
  return response?.enabled && response.caseId === caseId && response.caseVersion === version ? response : null
}

/** Only server-authorized destination sections. Never derive one from the
 * transit route or a country name in an opening/quote. */
export function destinationSections(response: OperationsItinerary | null) {
  return [...(response?.destinations ?? [])].sort((a, b) => a.sequence - b.sequence)
}

export function formatLegEstimate(value: string | null, offset: number | null): string {
  if (!value) return ''
  const instant = Date.parse(value)
  if (!Number.isFinite(instant)) return ''
  if (offset == null || !Number.isInteger(offset) || Math.abs(offset) > 840) return new Date(instant).toISOString()
  const local = new Date(instant + offset * 60_000).toISOString().slice(0, -1)
  const magnitude = Math.abs(offset)
  return local + (offset < 0 ? '-' : '+') + String(Math.floor(magnitude / 60)).padStart(2, '0') + ':' + String(magnitude % 60).padStart(2, '0')
}

export interface LegEstimateDraft { legId: string; caseVersion: number; legVersion: number; etd: string; eta: string; initialEtd: string; initialEta: string }
export function estimateDraft(leg: OperationsItineraryLeg, caseVersion: number): LegEstimateDraft {
  const etd = formatLegEstimate(leg.estimatedDepartureAtUtc, leg.estimatedDepartureOffsetMinutes)
  const eta = formatLegEstimate(leg.estimatedArrivalAtUtc, leg.estimatedArrivalOffsetMinutes)
  return { legId: leg.id, caseVersion, legVersion: leg.version, etd, eta, initialEtd: etd, initialEta: eta }
}

const hasOffset = (value: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,7})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value))

export function buildLegEstimatePatch(response: OperationsItinerary | null, draft: LegEstimateDraft): OperationsLegEstimatePatch | null {
  const leg = response?.transit.find(x => x.id === draft.legId)
  if (!response?.enabled || !leg?.canEditEstimates || response.caseVersion !== draft.caseVersion ||
    leg.version !== draft.legVersion) return null
  const patch: OperationsLegEstimatePatch = { expectedCaseVersion: draft.caseVersion, expectedLegVersion: draft.legVersion }
  if (draft.etd !== draft.initialEtd) {
    if (!hasOffset(draft.etd)) return null
    patch.etd = draft.etd
  }
  if (draft.eta !== draft.initialEta) {
    if (!hasOffset(draft.eta)) return null
    patch.eta = draft.eta
  }
  if (draft.etd && draft.eta && Date.parse(draft.eta) < Date.parse(draft.etd)) return null
  return patch.etd !== undefined || patch.eta !== undefined ? patch : null
}
