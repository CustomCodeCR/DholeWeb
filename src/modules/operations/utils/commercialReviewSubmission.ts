import type { OperationsQuoteComparison } from '../services/operationsApi'

type ReviewResponse = { reviewId: string; status: string; duplicate: boolean }
type SubmissionResult =
  | { kind: 'aborted' }
  | { kind: 'changed' | 'blocked' | 'existing' | 'contended'; comparison: OperationsQuoteComparison }
  | { kind: 'sent'; comparison: OperationsQuoteComparison; response: ReviewResponse }

type Dependencies = {
  active: () => boolean
  read: () => Promise<OperationsQuoteComparison>
  send: (comparison: OperationsQuoteComparison) => Promise<ReviewResponse>
  isConflict: (cause: unknown) => boolean
}

/** The server fingerprint covers the quote revision and confirmed differences, not the case version.
 * Revalidate before sending; retry a concurrent case update once only if the same evidence is still valid.
 */
export async function submitCommercialReview(original: OperationsQuoteComparison, deps: Dependencies): Promise<SubmissionResult> {
  for (let attempt = 0; attempt <= 2; attempt++) {
    if (!deps.active()) return { kind: 'aborted' }
    const comparison = await deps.read()
    if (!deps.active()) return { kind: 'aborted' }
    if (comparison.fingerprint !== original.fingerprint) return { kind: 'changed', comparison }
    if (!comparison.hasSnapshot || !comparison.canRequest || !comparison.rows.some(row => row.status === 'CHANGED'))
      return { kind: 'blocked', comparison }
    if (comparison.currentReview) return { kind: 'existing', comparison }
    if (attempt === 2) return { kind: 'contended', comparison }
    try {
      const response = await deps.send(comparison)
      return deps.active() ? { kind: 'sent', comparison, response } : { kind: 'aborted' }
    } catch (cause) {
      if (!deps.isConflict(cause)) throw cause
    }
  }
  return { kind: 'aborted' }
}
