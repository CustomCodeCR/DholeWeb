import type { OperationsQuoteComparison } from '../services/operationsApi'

type ReviewResponse = { reviewId: string; status: string; duplicate: boolean }
type SubmissionResult =
  | { kind: 'aborted' }
  | { kind: 'changed' | 'blocked' | 'existing' | 'contended' | 'open'; comparison: OperationsQuoteComparison }
  | { kind: 'sent'; comparison: OperationsQuoteComparison; response: ReviewResponse }

type Dependencies = {
  active: () => boolean
  read: () => Promise<OperationsQuoteComparison>
  send: (comparison: OperationsQuoteComparison) => Promise<ReviewResponse>
  isConflict: (cause: unknown) => boolean
  isAlreadyOpen?: (cause: unknown) => boolean
}

/** Legacy API fallback during coordinated rollout; the new API queries all open reviews. */
export function activeCommercialReview(comparison: OperationsQuoteComparison | null): NonNullable<OperationsQuoteComparison['openReview']> | null {
  if (!comparison) return null
  if (comparison.openReview !== undefined) return comparison.openReview
  const existing = comparison.history.find(review =>
    review.commercialRevision === comparison.costReferenceRevision &&
    ['PENDING_PRICING', 'REVIEWING'].includes(review.status))
  return existing ? {
    id: existing.id, status: existing.status, requestedAtUtc: existing.requestedAtUtc,
    commercialRevision: existing.commercialRevision,
    matchesCurrentComparison: existing.fingerprint === comparison.fingerprint,
    costOnly: false,
  } : null
}

/** The server fingerprint covers the quote revision and confirmed differences, not the case version.
 * Revalidate before sending; retry a concurrent case update once only if the same evidence is still valid.
 */
export async function submitCommercialReview(original: OperationsQuoteComparison, deps: Dependencies): Promise<SubmissionResult> {
  for (let attempt = 0; attempt <= 2; attempt++) {
    if (!deps.active()) return { kind: 'aborted' }
    const comparison = await deps.read()
    if (!deps.active()) return { kind: 'aborted' }
    const open = activeCommercialReview(comparison)
    if (comparison.pendingServiceReview || (!open && comparison.pricingPending)) return { kind: 'open', comparison }
    if (open && !comparison.draft?.rows.length)
      return { kind: open.matchesCurrentComparison && comparison.currentReview ? 'existing' : 'open', comparison }
    if (comparison.fingerprint !== original.fingerprint) return { kind: 'changed', comparison }
    const hasChanges = comparison.draft === undefined
      ? comparison.rows.some(row => row.status === 'CHANGED')
      : Boolean(comparison.draft?.rows.length)
    if (!comparison.hasSnapshot || !comparison.canRequest || comparison.costPermissionRequired || !hasChanges)
      return { kind: 'blocked', comparison }
    if (comparison.currentReview && !comparison.draft?.rows.length) return { kind: 'existing', comparison }
    if (attempt === 2) return { kind: 'contended', comparison }
    try {
      const response = await deps.send(comparison)
      return deps.active() ? { kind: 'sent', comparison, response } : { kind: 'aborted' }
    } catch (cause) {
      if (deps.isAlreadyOpen?.(cause)) {
        // Never resubmit against a competing open business request.
        const latest = await deps.read()
        if (!deps.active()) return { kind: 'aborted' }
        return { kind: (activeCommercialReview(latest) || latest.pricingPending) ? 'open' : 'changed', comparison: latest }
      }
      if (!deps.isConflict(cause)) throw cause
    }
  }
  return { kind: 'aborted' }
}
