import { computed, onScopeDispose, watch, type Ref } from 'vue'
import { useAuthStore } from '@/core/stores/authStore'
import { GATEWAY_OPERATIONS_REALTIME_SCOPES } from '@/core/auth/scopes'
import { resolveGatewayBaseUrl } from '@/core/api/sameOriginGateway'
import { OperationsTicketError, requestOperationsSocketUrlWithRenewal } from '../utils/operationsRealtimeTicket'
import { createOperationsRealtimeReconciler, reconnectDelay, type RealtimeReason, type RealtimeChange } from '../utils/realtimeReconciler'

/**
 * Authorized SignalR JSON-protocol client for the Operations Hub.
 *
 * The server's JoinCase validates case access; notifications contain only
 * case identifiers and cause a new authorized REST read. On reconnect the
 * subscription is recreated. No documents, notes or JWTs are logged.
 */
export function useOperationsCaseRealtime(
  caseId: Ref<string>,
  onInvalidated: (id: string, reason: RealtimeReason, change?: RealtimeChange) => void | Promise<void>,
): void {
  useOperationsRealtime(caseId, onInvalidated, false)
}

/** Subscribe to the authorized company dashboard, including cases created after mount. */
export function useOperationsDashboardRealtime(onInvalidated: () => void | Promise<void>): void {
  const auth = useAuthStore()
  useOperationsRealtime(computed(() => auth.userId ?? ''), onInvalidated, true)
}

function useOperationsRealtime(
  caseId: Readonly<Ref<string>>,
  onInvalidated: (id: string, reason: RealtimeReason, change?: RealtimeChange) => void | Promise<void>,
  dashboard: boolean,
): void {
  // SSR has no browser transport. The hydrated client runs setup again and
  // joins SignalR under the same authorization checks.
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const auth = useAuthStore()
  let disposed = false
  let generation = 0
  let socket: WebSocket | null = null
  let reconnect: ReturnType<typeof setTimeout> | null = null
  let ping: ReturnType<typeof setInterval> | null = null
  let attempt = 0
  let fallback: ReturnType<typeof setInterval> | null = null
  let renewal = false
  let ticketBlocked = false
  const canSubscribe = () => auth.hasScope(GATEWAY_OPERATIONS_REALTIME_SCOPES.ticketCreate) && auth.hasScope('operations.case.read') && (dashboard || auth.hasScope('operations.realtime.read'))

  function clearTimers() {
    if (reconnect !== null) { clearTimeout(reconnect); reconnect = null }
    if (ping !== null) { clearInterval(ping); ping = null }
    if (fallback !== null) { clearInterval(fallback); fallback = null }
  }
  function stop() {
    ++generation
    ticketBlocked = false
    clearTimers()
    const current = socket
    socket = null
    if (current) {
      current.onclose = null
      current.onmessage = null
      current.onopen = null
      current.onerror = null
      current.close()
    }
  }
  function schedule(id: string, expected: number) {
    if (disposed || expected !== generation || !id || reconnect !== null || !canSubscribe()) return
    const delay = reconnectDelay(++attempt, Math.random())
    reconnect = setTimeout(() => {
      reconnect = null
      if (navigator.onLine && document.visibilityState !== 'hidden') void connect(id, expected)
      else schedule(id, expected)
    }, delay)
  }
  async function connect(id: string, expected: number) {
    if (!id || disposed || expected !== generation || !canSubscribe()) return
    try {
      const token = await auth.ensureValidAccessToken()
      if (disposed || expected !== generation) return
      if (!token) { schedule(id, expected); return }
      const base = resolveGatewayBaseUrl(import.meta.env.VITE_API_URL) || window.location.origin
      const socketUrl = await requestOperationsSocketUrlWithRenewal(base, token, async () => {
        renewal = true
        try { return await auth.refreshSession() ? auth.accessToken : null }
        finally { renewal = false }
      })
      if (disposed || expected !== generation || !canSubscribe()) return
      const ws = new WebSocket(socketUrl)
      socket = ws
      let buffer = ''
      let handshaken = false
      let joined = false
      let lastReceived = Date.now()
      let lastRecovery = lastReceived
      const gate = createOperationsRealtimeReconciler((reason, change) => {
        if (disposed || expected !== generation || socket !== ws) return
        return onInvalidated(id, reason, change)
      })
      const revoke = () => {
        gate.close()
        if (expected === generation && socket === ws)
          void Promise.resolve(onInvalidated(id, 'revoked')).catch(() => {})
        ws.close()
      }
      ping = setInterval(() => {
        if (expected !== generation || socket !== ws) { gate.close(); return }
        if (Date.now() - lastReceived > 45000) { ws.close(); return }
        if (handshaken && ws.readyState === WebSocket.OPEN) ws.send(frame({ type: 6 }))
        // A Redis relay can briefly disconnect while the browser socket survives.
        // Reconcile authorized REST projections on a bounded interval, not a page reload.
        if (joined && Date.now() - lastRecovery >= 60000 && document.visibilityState !== 'hidden') {
          lastRecovery = Date.now()
          void gate.invalidate('recovery')
        }
      }, 15000)
      const frame = (value: unknown) => JSON.stringify(value) + '\u001e'
      ws.onopen = () => {
        if (expected === generation) ws.send(frame({ protocol: 'json', version: 1 }))
      }
      ws.onmessage = event => {
        if (expected !== generation || socket !== ws || typeof event.data !== 'string') return
        lastReceived = Date.now()
        buffer += event.data
        if (buffer.length > 256000) { ws.close(); return }
        let separator = buffer.indexOf('\u001e')
        while (separator !== -1) {
          const packet = buffer.slice(0, separator)
          buffer = buffer.slice(separator + 1)
          if (packet) {
            try {
              const message = JSON.parse(packet) as {
                type?: number; target?: string; arguments?: Array<{ caseId?: string; eventId?: string; version?: number; costOnly?: boolean; commercialOnly?: boolean; costLineId?: string }>
                error?: string; invocationId?: string
              }
              if (!handshaken) {
                if (message.error) { ws.close(); return }
                handshaken = true
                ws.send(frame({ type: 1, target: dashboard ? 'JoinDashboard' : 'JoinCase',
                  arguments: dashboard ? [] : [id], invocationId: '1' }))
              } else if (message.type === 3 && message.invocationId === '1') {
                if (message.error) { revoke(); return }
                joined = true
                attempt = 0
                lastRecovery = Date.now()
                // Reconcile the REST snapshot after joining or reconnecting.
                // A Pub/Sub invalidation may have been missed while offline.
                void gate.invalidate('recovery')
              } else if (joined && dashboard && message.type === 1 &&
                         message.target?.toLowerCase() === 'operationsdashboardchanged') {
                void gate.invalidate('change', message.arguments?.[0]?.eventId)
              } else if (joined && !dashboard && message.type === 1 && message.target?.toLowerCase() === 'operationsChanged'.toLowerCase() &&
                         message.arguments?.[0]?.caseId?.toLowerCase() === id.toLowerCase()) {
                void gate.invalidate('change', message.arguments?.[0]?.eventId, message.arguments?.[0])
              } else if (joined && !dashboard && message.type === 1 &&
                         message.target?.toLowerCase() === 'operationsaccessrevoked') {
                revoke()
                return
              } else if (message.type === 7) {
                ws.close()
              }
            } catch {
              // Ignore malformed/unexpected invocation frames, never show data.
            }
          }
          separator = buffer.indexOf('\u001e')
        }
      }
      ws.onclose = () => {
        gate.close()
        if (expected !== generation || socket !== ws) return
        if (ping !== null) { clearInterval(ping); ping = null }
        if (socket === ws) socket = null
        schedule(id, expected)
      }
      ws.onerror = () => { ws.close() }
    } catch (error) {
      if (error instanceof OperationsTicketError && [400, 401, 403].includes(error.status)) {
        if (disposed || expected !== generation) return
        ticketBlocked = true
        // Do not repeatedly POST a rejected ticket; retain authorized REST recovery.
        const recover = () => {
          if (!disposed && expected === generation && navigator.onLine && document.visibilityState !== 'hidden')
            void Promise.resolve(onInvalidated(id, 'recovery')).catch(() => {})
        }
        recover()
        if (fallback === null) fallback = setInterval(recover, 60000)
        return
      }
      schedule(id, expected)
    }
  }
  function resume() {
    if (disposed || !caseId.value || !auth.userId || !canSubscribe() || !navigator.onLine || document.visibilityState === 'hidden') return
    // Rejoin on online/foreground recovery; a stale socket may not emit close.
    stop()
    attempt = 0
    void connect(caseId.value, generation)
  }
  function authRefreshed() { if (ticketBlocked && !renewal) resume() }
  window.addEventListener('dhole:auth:refreshed', authRefreshed)
  window.addEventListener('online', resume)
  document.addEventListener('visibilitychange', resume)
  const stopWatch = watch([caseId, () => auth.userId, canSubscribe, () => auth.hasScope('operations.case.read')],
    ([id, userId, permitted, caseRead], previous) => {
      stop()
      attempt = 0
      if (id && userId && permitted) void connect(id, generation)
      else if (!dashboard && id && userId && !caseRead && previous?.[3])
        void Promise.resolve(onInvalidated(id, 'revoked')).catch(() => {})
    }, { immediate: true })

  onScopeDispose(() => {
    disposed = true
    stopWatch()
    window.removeEventListener('dhole:auth:refreshed', authRefreshed)
    window.removeEventListener('online', resume)
    document.removeEventListener('visibilitychange', resume)
    stop()
  })
}
