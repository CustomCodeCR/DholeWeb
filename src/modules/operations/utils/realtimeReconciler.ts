export type RealtimeReason = 'change' | 'recovery' | 'revoked'

/** At most one authorized snapshot refresh in flight. Duplicate stream IDs are
 * bounded per socket generation; reconnect always requests reconciliation. */
export function createOperationsRealtimeReconciler(run: (reason: RealtimeReason) => void | Promise<void>) {
  const seen = new Set<string>()
  let queued: RealtimeReason | null = null
  let active: Promise<void> | null = null
  let disposed = false
  function invalidate(reason: RealtimeReason, eventId?: string): Promise<void> {
    if (disposed) return Promise.resolve()
    if (reason === 'change' && eventId && eventId.length <= 100) {
      if (seen.has(eventId)) return active ?? Promise.resolve()
      seen.add(eventId)
      if (seen.size > 256) {
        const oldest = seen.values().next().value
        if (oldest !== undefined) seen.delete(oldest)
      }
    }
    if (queued !== 'revoked') queued = reason === 'change' && queued === 'recovery' ? queued : reason
    if (!active) {
      active = Promise.resolve().then(async () => {
        while (!disposed && queued !== null) {
          const next = queued
          queued = null
          try { await run(next) } catch { /* REST retry on next invalidation/reconnect. */ }
        }
      }).finally(() => {
        active = null
        // An invalidation can arrive between the final loop check and
        // this microtask; do not strand it until another event arrives.
        if (!disposed && queued !== null) void invalidate(queued)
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
