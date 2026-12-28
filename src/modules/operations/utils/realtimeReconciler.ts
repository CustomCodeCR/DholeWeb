export type RealtimeChange = { version?: number; costOnly?: boolean; commercialOnly?: boolean; costLineId?: string }
export type RealtimeReason = 'change' | 'recovery' | 'revoked'

/** At most one authorized snapshot refresh in flight. Duplicate stream IDs are
 * bounded per socket generation; reconnect always requests reconciliation. */
export function createOperationsRealtimeReconciler(run: (reason: RealtimeReason, change?: RealtimeChange) => void | Promise<void>) {
  const seen = new Set<string>()
  let queued: RealtimeReason | null = null
  let queuedChange: RealtimeChange | undefined
  let active: Promise<void> | null = null
  let disposed = false
  function invalidate(reason: RealtimeReason, eventId?: string, change?: RealtimeChange): Promise<void> {
    if (disposed) return Promise.resolve()
    if (reason === 'change' && eventId && eventId.length <= 100) {
      if (seen.has(eventId)) return active ?? Promise.resolve()
      seen.add(eventId)
      if (seen.size > 256) {
        const oldest = seen.values().next().value
        if (oldest !== undefined) seen.delete(oldest)
      }
    }
    if (reason === 'change') {
      queuedChange = queued === 'change' ? {
        costOnly: !!queuedChange?.costOnly && !!change?.costOnly,
        ...(queuedChange?.commercialOnly && (change?.commercialOnly || change?.costOnly) ||
          change?.commercialOnly && queuedChange?.costOnly ? { commercialOnly: true } : {}),
        version: queuedChange?.version != null && change?.version != null
          ? Math.max(queuedChange.version, change.version) : undefined,
      } : change
    } else queuedChange = undefined
    if (queued !== 'revoked') queued = reason === 'change' && queued === 'recovery' ? queued : reason
    if (!active) {
      active = Promise.resolve().then(async () => {
        while (!disposed && queued !== null) {
          const next = queued
          const metadata = queuedChange
          queued = null; queuedChange = undefined
          try { await run(next, metadata) } catch { /* REST retry on next invalidation/reconnect. */ }
        }
      }).finally(() => {
        active = null
        // An invalidation can arrive between the final loop check and
        // this microtask; do not strand it until another event arrives.
        if (!disposed && queued !== null) void invalidate(queued, undefined, queuedChange)
      })
    }
    return active
  }
  function close() { disposed = true; queued = null; seen.clear() }
  return { invalidate, close }
}

export function reconnectDelay(attempt: number, random: number): number {
  const base = Math.min(30000, 1000 * 2 ** Math.min(Math.max(0, attempt), 5))
  return Math.min(30000, Math.round(base * (0.8 + Math.max(0, Math.min(1, random)) * 0.4)))
}
