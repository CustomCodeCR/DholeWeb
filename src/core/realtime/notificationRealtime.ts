import { canConnectNotificationsHub } from './notificationHubPermissions'
import { useAuthStore } from '@/core/stores/authStore'
import { useToastStore, type ToastType } from '@/core/stores/toastStore'
import { shouldShowRealtimeDuplicateProspectAlert } from '@/modules/crm/model/crmDuplicateProspect'
import {
  UNIVERSAL_REALTIME_ENABLED,
  setUniversalRealtimeNotificationHandler,
} from '@/core/realtime/universalRealtime'

export interface SystemNotificationPush {
  notificationId: string
  recipientId: string
  userId: string
  notificationType: string
  subject?: string | null
  body?: string | null
  payloadJson: string
  entityType?: string | null
  entityId?: string | null
  occurredAtUtc: string
}

interface SignalRNegotiateResponse {
  connectionId?: string
  connectionToken?: string
  error?: string
}

interface SignalRHubTicketResponse {
  ticket?: string
}

interface SignalRInvocationMessage {
  type?: number
  target?: string
  arguments?: unknown[]
  error?: string
}

interface PricingVariationPayload {
  direction?: string
  previousAmount?: number
  currentAmount?: number
  delta?: number
  percentage?: number
  carrierName?: string
  polName?: string
  poeName?: string
  containerTypeName?: string
}

class SignalRAuthenticationError extends Error {}
class SignalRTicketRejected extends Error {}

const recordSeparator = '\u001e'
const reconnectDelays = [0, 2_000, 5_000, 10_000, 30_000]
let socket: WebSocket | null = null
let stopped = true
let reconnectAttempt = 0
let reconnectTimer: number | null = null
let connecting: Promise<void> | null = null
let lastFailureToastAt = 0

function apiGatewayBaseUrl(): URL | null {
  const configured = String(import.meta.env.VITE_API_URL ?? '').trim()
  if (!configured) return null

  try {
    const url = new URL(configured, window.location.origin)
    url.pathname = url.pathname.replace(/\/$/, '')
    url.search = ''
    url.hash = ''
    return url
  } catch {
    return null
  }
}

function hubHttpUrls(base: URL, path = '') {
  const basePath = base.pathname.replace(/\/$/, '')
  return ['/api/notifications/hub', '/notifications/hub'].map((hubPath) => {
    const url = new URL(base.toString())
    url.pathname = `${basePath}${hubPath}${path}`.replace(/\/+/g, '/')
    url.search = ''
    url.hash = ''
    return url
  })
}

async function negotiate(base: URL, accessToken: string) {
  let lastError: Error | null = null

  for (const url of hubHttpUrls(base, '/negotiate')) {
    url.searchParams.set('negotiateVersion', '1')

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'text/plain;charset=UTF-8',
      },
    })

    if (!response.ok) {
      const error = new Error(`SignalR negotiate failed (${response.status}) at ${url.toString()}.`)
      if (response.status === 401) {
        throw new SignalRAuthenticationError(error.message)
      }
      lastError = error
      continue
    }

    const result = (await response.json()) as SignalRNegotiateResponse
    if (result.error) {
      lastError = new Error(result.error)
      continue
    }

    if (!result.connectionToken && !result.connectionId) {
      lastError = new Error('SignalR negotiate did not return a connection token.')
      continue
    }

    return {
      result,
      hubUrl: new URL(url.toString().replace(/\/negotiate(?:\?.*)?$/, '')),
    }
  }

  throw lastError ?? new Error('SignalR negotiate failed.')
}

async function requestHubTicket(hubUrl: URL, accessToken: string): Promise<string> {
  const url = new URL(hubUrl.toString())
  url.pathname = `${url.pathname.replace(/\/$/, '')}/ticket`

  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type':'text/plain;charset=UTF-8' },
    body: '',
  })
  if (!response.ok) {
    const error = new Error(`SignalR ticket request failed (${response.status}).`)
    if (response.status === 401) throw new SignalRAuthenticationError(error.message)
    if (response.status === 400) throw new SignalRTicketRejected(error.message)
    throw error
  }

  const result = (await response.json()) as SignalRHubTicketResponse
  if (!result.ticket || result.ticket.length > 128) {
    throw new Error('SignalR ticket endpoint returned an invalid ticket.')
  }
  return result.ticket
}

function websocketUrl(hubUrl: URL, connectionToken: string, ticket: string) {
  const url = new URL(hubUrl.toString())
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('id', connectionToken)
  url.searchParams.set('ticket', ticket)
  return url.toString()
}

function parsePricingPayload(payloadJson: string): PricingVariationPayload | null {
  if (!payloadJson) return null

  try {
    return JSON.parse(payloadJson) as PricingVariationPayload
  } catch {
    return null
  }
}

function showPricingVariation(notification: SystemNotificationPush) {
  const toast = useToastStore()
  const payload = parsePricingPayload(notification.payloadJson)
  const direction = String(payload?.direction ?? '').toLocaleLowerCase()
  const type: ToastType = direction.includes('baj') ? 'success' : 'warning'

  toast.show({
    title: notification.subject || 'Cambio en tarifa importada',
    message: notification.body || 'Pricing detectó una variación en una tarifa importada utilizada.',
    type,
    duration: 10_000,
  })
}

const recentPolicyEventIds = new Set<string>()

const recentProfileEventIds = new Set<string>()
function handleNotification(notification: SystemNotificationPush) {
  if (notification.notificationType === 'system.user-profile.changed') {
    const auth = useAuthStore()
    if (!auth.isAuthenticated || auth.isImpersonating ||
      notification.userId.toLowerCase() !== auth.userId?.toLowerCase()) return
    if (recentProfileEventIds.has(notification.notificationId)) return
    recentProfileEventIds.add(notification.notificationId)
    if (recentProfileEventIds.size > 128) {
      const oldest = recentProfileEventIds.values().next().value
      if (oldest) recentProfileEventIds.delete(oldest)
    }
    window.dispatchEvent(new CustomEvent('dhole:profile:changed'))
    return
  }
  if (notification.notificationType === 'system.version-update-policy.changed') {
    // An authenticated user-targeted invalidation, not a persistent inbox item.
    if (recentPolicyEventIds.has(notification.notificationId)) return
    recentPolicyEventIds.add(notification.notificationId)
    if (recentPolicyEventIds.size > 128) {
      const oldest = recentPolicyEventIds.values().next().value
      if (oldest) recentPolicyEventIds.delete(oldest)
    }
    window.dispatchEvent(new CustomEvent('dhole:version-update-policy:changed'))
    return
  }
  if (notification.notificationType === 'pricing.imported-rate.variation') {
    showPricingVariation(notification)

    window.dispatchEvent(
      new CustomEvent('dhole:data:changed', {
        detail: {
          endpoint: '/api/pricing/import-rates',
          method: 'SIGNALR',
          occurredAt: notification.occurredAtUtc,
        },
      }),
    )
  } else if (notification.notificationType === 'crm.lead.duplicate.v1') {
    if (shouldShowRealtimeDuplicateProspectAlert(notification.entityId)) {
      useToastStore().show({
        title: notification.subject || 'Prospecto ya registrado',
        message: notification.body || undefined,
        type: 'warning',
        duration: 8_000,
      })
    }
  } else {
    const toast = useToastStore()
    toast.show({
      title: notification.subject || 'Nueva notificación',
      message: notification.body || undefined,
      type: 'info',
      duration: 6_000,
    })
  }

  window.dispatchEvent(new CustomEvent('dhole:notification:received', { detail: notification }))
  // Update visible notification history from authenticated REST, not from
  // the untrusted toast payload. This does not replace the persistent inbox.
  window.dispatchEvent(new CustomEvent('dhole:data:changed', {
    detail: {
      endpoint: '/api/notifications/messages',
      method: 'SIGNALR',
      occurredAt: notification.occurredAtUtc,
    },
  }))
}

function processFrame(frame: string) {
  if (!frame.trim()) return

  let message: SignalRInvocationMessage
  try {
    message = JSON.parse(frame) as SignalRInvocationMessage
  } catch {
    return
  }

  if (message.type === 1 && message.target?.toLocaleLowerCase() === 'notificationreceived') {
    const notification = message.arguments?.[0] as SystemNotificationPush | undefined
    if (notification?.notificationId) handleNotification(notification)
    return
  }

  if (message.type === 7 && !stopped) {
    socket?.close()
  }
}

function scheduleReconnect() {
  if (stopped || !canConnectNotificationsHub() || reconnectTimer !== null) return
  const delay = reconnectDelays[Math.min(reconnectAttempt, reconnectDelays.length - 1)]
  reconnectAttempt += 1
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null
    void connect()
  }, delay)
}

function waitForWebSocketOpen(ws: WebSocket, timeoutMs = 7_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup()
      try {
        ws.close()
      } catch {
        // Ignore close failures for a socket that never opened.
      }
      reject(new Error('SignalR WebSocket upgrade timed out.'))
    }, timeoutMs)

    const cleanup = () => {
      window.clearTimeout(timer)
      ws.onopen = null
      ws.onerror = null
      ws.onclose = null
    }

    ws.onopen = () => {
      cleanup()
      resolve()
    }

    ws.onerror = () => {
      cleanup()
      reject(new Error('SignalR WebSocket upgrade failed.'))
    }

    ws.onclose = () => {
      cleanup()
      reject(new Error('SignalR WebSocket closed before the connection was established.'))
    }
  })
}

async function openSignalRSocket(accessToken: string): Promise<WebSocket> {
  const base = apiGatewayBaseUrl()
  if (!base) {
    throw new Error('VITE_API_URL is not configured for realtime notifications.')
  }

  const negotiation = await negotiate(base, accessToken)
  const connectionToken = negotiation.result.connectionToken ?? negotiation.result.connectionId!
  const ticket = await requestHubTicket(negotiation.hubUrl, accessToken)
  const ws = new WebSocket(websocketUrl(negotiation.hubUrl, connectionToken, ticket))
  await waitForWebSocketOpen(ws)
  return ws
}

async function connect() {
  if (
    stopped || !canConnectNotificationsHub() ||
    socket?.readyState === WebSocket.OPEN ||
    socket?.readyState === WebSocket.CONNECTING
  )
    return
  if (connecting) return connecting

  connecting = (async () => {
    const authStore = useAuthStore()
    let accessToken = await authStore.ensureValidAccessToken()
    if (!accessToken || stopped || !canConnectNotificationsHub()) return

    try {
      let ws: WebSocket
      try {
        ws = await openSignalRSocket(accessToken)
      } catch (error) {
        if (!(error instanceof SignalRAuthenticationError || error instanceof SignalRTicketRejected)) throw error

        const refreshed = await authStore.refreshSession()
        accessToken = refreshed ? authStore.accessToken : null
        if (!accessToken || stopped || !canConnectNotificationsHub()) throw error

        ws = await openSignalRSocket(accessToken)
      }

      if (stopped || !canConnectNotificationsHub()) {
        ws.close(1000, 'Application stopped realtime notifications.')
        return
      }

      socket = ws
      reconnectAttempt = 0

      ws.onmessage = (event) => {
        String(event.data).split(recordSeparator).filter(Boolean).forEach(processFrame)
      }

      ws.onerror = () => {
        // onclose performs the reconnect; persistent notifications remain queryable via the API.
      }

      ws.onclose = () => {
        if (socket === ws) socket = null
        window.dispatchEvent(new CustomEvent('dhole:notification:realtime-disconnected'))
        scheduleReconnect()
      }

      ws.send(JSON.stringify({ protocol: 'json', version: 1 }) + recordSeparator)
      window.dispatchEvent(new CustomEvent('dhole:notification:realtime-connected'))
    } catch (error) {
      const now = Date.now()
      if (now - lastFailureToastAt > 60_000) {
        lastFailureToastAt = now
        useToastStore().warning(
          'Notificaciones en tiempo real desconectadas',
          'Se reintentará la conexión automáticamente. Las notificaciones siguen disponibles en el historial.',
        )
      }
      window.dispatchEvent(new CustomEvent('dhole:notification:realtime-error', { detail: error }))
      if (!(error instanceof SignalRTicketRejected)) scheduleReconnect()
    }
  })().finally(() => {
    connecting = null
  })

  return connecting
}

export async function startNotificationRealtime() {
  if (UNIVERSAL_REALTIME_ENABLED) {
    // One SignalR connection for both notificationReceived and resourceChanged.
    setUniversalRealtimeNotificationHandler(value => {
      const notification = value as Partial<SystemNotificationPush> | null
      if (notification?.notificationId && notification?.userId)
        handleNotification(notification as SystemNotificationPush)
    })
    return
  }
  if (!canConnectNotificationsHub()) { await stopNotificationRealtime(); return }
  stopped = false
  await connect()
}

export async function stopNotificationRealtime() {
  if (UNIVERSAL_REALTIME_ENABLED) {
    setUniversalRealtimeNotificationHandler(null)
    return
  }
  stopped = true
  reconnectAttempt = 0
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer)
    reconnectTimer = null
  }

  const current = socket
  socket = null
  if (current && current.readyState < WebSocket.CLOSING)
    current.close(1000, 'Application stopped realtime notifications.')
}
