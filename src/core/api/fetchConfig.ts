import type { RequestOptions } from '@/core/api/interfaces/requestOptions'
import {
  clearTransientAccessToken,
  getTransientAccessToken,
  hasTransientAccessToken,
} from '@/core/auth/transientSession'
import {
  ApiError,
  MissingParameterError,
  NetworkError,
  handleApiResponse,
  safeJsonParse,
} from '@/core/api/apiErrorHandler'

import { unwrapApiResponse } from '@/core/api/apiResponse'
import { createRefreshCoordinator, isTerminalRefreshFailure, type RefreshSessionIdentity } from '@/core/auth/sessionRefreshCoordinator'
import { resolveGatewayBaseUrl } from '@/core/api/sameOriginGateway'

const BASE_URL = resolveGatewayBaseUrl(import.meta.env.VITE_API_URL as string | undefined)

const STORAGE_KEYS = {
  accessToken: 'auth.accessToken',
  refreshToken: 'auth.refreshToken',
  sessionId: 'auth.sessionId',
  accessTokenExpiresAt: 'auth.accessTokenExpiresAt',
  refreshTokenExpiresAt: 'auth.refreshTokenExpiresAt',
  userId: 'auth.userId',
  sessionUserId: 'auth.sessionUserId',
  userType: 'auth.userType',
  username: 'auth.username',
  displayName: 'auth.displayName',
  email: 'auth.email',
  mustChangePassword: 'auth.mustChangePassword',
  clientId: 'auth.clientId',
  clientCode: 'auth.clientCode',
  clientName: 'auth.clientName',
  roles: 'auth.roles',
  scopes: 'auth.scopes',
} as const

interface StoredRefreshResponse {
  accessToken: string
  refreshToken: string
  sessionId: string
  accessTokenExpiresAt: string
  refreshTokenExpiresAt: string
  displayName?: string | null
  userName?: string | null
  email?: string | null
  mustChangePassword?: boolean
  clientId?: string | null
  clientCode?: string | null
  clientName?: string | null
}

export function replaceEndpointParams(endpoint: string, params: Record<string, string>): string {
  return endpoint.replace(/{{(\w+)}}/g, (_fullMatch, paramName: string) => {
    const value = params[paramName]
    if (value !== undefined) {
      return value
    }

    throw new MissingParameterError(paramName)
  })
}

function isJsonContentType(contentType: string): boolean {
  const value = contentType.toLowerCase()
  return value.includes('application/json') || value.includes('+json')
}

function getAccessToken(): string | null {
  return getTransientAccessToken() ?? localStorage.getItem(STORAGE_KEYS.accessToken)
}

function getRefreshToken(): string | null {
  return localStorage.getItem(STORAGE_KEYS.refreshToken)
}

function parseJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null

    const payload = parts[1]
    if (!payload) return null

    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    const normalized = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')

    return JSON.parse(atob(normalized)) as Record<string, unknown>
  } catch {
    return null
  }
}

function getJwtExpiration(token: string): number | null {
  const payload = parseJwtPayload(token)
  const exp = payload?.exp
  return typeof exp === 'number' ? exp * 1000 : null
}

function readClaimString(payload: Record<string, unknown> | null, keys: string[]): string | null {
  if (!payload) return null

  for (const key of keys) {
    const value = payload[key]

    if (typeof value === 'string' && value.trim().length > 0) {
      return value
    }
  }

  return null
}

function persistString(key: string, value: string | null | undefined) {
  if (typeof value === 'string' && value.trim().length > 0) {
    localStorage.setItem(key, value.trim())
  }
}

function isTokenExpiredOrClose(token: string | null): boolean {
  if (!token) return true

  const expiration = getJwtExpiration(token)
  if (!expiration) return false

  return Date.now() >= expiration - 30_000
}

function isRefreshExpired(): boolean {
  const raw = localStorage.getItem(STORAGE_KEYS.refreshTokenExpiresAt)
  if (!raw) return !getRefreshToken()

  const expiresAt = new Date(raw).getTime()
  return Number.isNaN(expiresAt) ? false : Date.now() >= expiresAt
}

function isAuthEndpoint(endpoint: string): boolean {
  return endpoint === '/api/auth/login'
    || endpoint === '/api/auth/refresh'
    || endpoint.startsWith('/api/auth/impersonation')
}

function clearStoredSession() {
  Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key))
}

function emitSessionExpired() {
  window.dispatchEvent(new CustomEvent('dhole:auth:expired'))
}

function emitImpersonationExpired() {
  window.dispatchEvent(new CustomEvent('dhole:auth:impersonation-expired'))
}

function isMutationMethod(method: RequestOptions['method']): boolean {
  return method !== 'GET'
}

function emitDataChanged(endpoint: string, method: RequestOptions['method']) {
  // The completeness POST is a pure preview, not a mutation. Emitting a change
  // for it makes the opening checklist invalidate its own response indefinitely.
  if (!isMutationMethod(method) || isAuthEndpoint(endpoint) ||
      (method === 'POST' && endpoint.split('?')[0] === '/api/operations/apertures/drafts/completeness') ||
      (method === 'POST' && endpoint.split('?')[0] === '/api/config/operations/route-locations/resolve') ||
      (method === 'POST' && /^\/api\/operations\/cases\/[^/]+\/road-document-ocr$/.test(endpoint.split('?')[0] ?? ''))) return

  window.dispatchEvent(
    new CustomEvent('dhole:data:changed', {
      detail: { endpoint, method, occurredAt: new Date().toISOString() },
    }),
  )
}

function persistRefreshResponse(data: StoredRefreshResponse) {
  localStorage.setItem(STORAGE_KEYS.accessToken, data.accessToken)
  localStorage.setItem(STORAGE_KEYS.refreshToken, data.refreshToken)
  localStorage.setItem(STORAGE_KEYS.sessionId, data.sessionId)
  localStorage.setItem(STORAGE_KEYS.accessTokenExpiresAt, data.accessTokenExpiresAt)
  localStorage.setItem(STORAGE_KEYS.refreshTokenExpiresAt, data.refreshTokenExpiresAt)

  const payload = parseJwtPayload(data.accessToken)

  const tokenUserName = readClaimString(payload, [
    'userName',
    'username',
    'unique_name',
    'preferred_username',
  ])
  const tokenDisplayName = readClaimString(payload, [
    'displayName',
    'display_name',
    'fullName',
    'full_name',
    'name',
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name',
  ])
  const tokenEmail = readClaimString(payload, [
    'email',
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress',
  ])

  persistString(STORAGE_KEYS.username, data.userName ?? tokenUserName)
  persistString(STORAGE_KEYS.displayName, data.displayName ?? tokenDisplayName)
  persistString(STORAGE_KEYS.email, data.email ?? tokenEmail)
  persistString(STORAGE_KEYS.mustChangePassword, data.mustChangePassword ? 'true' : 'false')
  persistString(STORAGE_KEYS.clientId, data.clientId)
  persistString(STORAGE_KEYS.clientCode, data.clientCode)
  persistString(STORAGE_KEYS.clientName, data.clientName)

  window.dispatchEvent(new CustomEvent<StoredRefreshResponse>('dhole:auth:refreshed', { detail: data }))
}

function readStoredIdentity(): RefreshSessionIdentity {
  return {
    accessToken: localStorage.getItem(STORAGE_KEYS.accessToken),
    refreshToken: getRefreshToken(),
    sessionId: localStorage.getItem(STORAGE_KEYS.sessionId),
  }
}

function unchangedSession(expected: RefreshSessionIdentity): boolean {
  const current = readStoredIdentity()
  return current.sessionId === expected.sessionId && current.refreshToken === expected.refreshToken
    && current.accessToken === expected.accessToken
}

function newerUsableSession(expected: RefreshSessionIdentity): boolean {
  const current = readStoredIdentity()
  return current.sessionId === expected.sessionId && current.accessToken !== expected.accessToken
    && !isTokenExpiredOrClose(current.accessToken)
}

function expireStoredSession(expected: RefreshSessionIdentity): boolean {
  if (!unchangedSession(expected)) return newerUsableSession(expected)
  clearStoredSession()
  emitSessionExpired()
  return false
}

async function performStoredRefresh(expected: RefreshSessionIdentity): Promise<boolean> {
  if (!expected.refreshToken || isRefreshExpired()) return expireStoredSession(expected)

  const response = await fetch(`${BASE_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: expected.refreshToken }),
  })
  if (!unchangedSession(expected)) return newerUsableSession(expected)
  // Network errors, gateway failures, throttling and malformed replies must
  // not destroy durable credentials. Only a definitive auth rejection may.
  if (!response.ok) {
    const body: unknown = response.status === 400 ? await response.json().catch(() => null) : null
    if (isTerminalRefreshFailure(response.status, body)) return expireStoredSession(expected)
    throw new Error('Refresh temporarily unavailable (HTTP ' + response.status + ')')
  }
  const session = unwrapApiResponse<StoredRefreshResponse>(await response.json())
  if (!unchangedSession(expected)) return newerUsableSession(expected)
  if (!session?.accessToken || !session.refreshToken || !session.sessionId
    || !session.accessTokenExpiresAt || !session.refreshTokenExpiresAt) {
    throw new Error('Incomplete refresh response')
  }
  if (session.sessionId !== expected.sessionId) throw new Error('Unexpected refresh session identity')
  persistRefreshResponse(session)
  return true
}

const coordinatedRefresh = createRefreshCoordinator(
  readStoredIdentity,
  token => !isTokenExpiredOrClose(token),
  performStoredRefresh,
  task => typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('dhole:auth:refresh:v1', task)
    : task(),
)

export function refreshStoredSession(
  expectedAccessToken = localStorage.getItem(STORAGE_KEYS.accessToken),
  expectedSessionId = localStorage.getItem(STORAGE_KEYS.sessionId),
): Promise<boolean> {
  return coordinatedRefresh(expectedSessionId, expectedAccessToken)
}

async function getUsableAccessToken(endpoint: string): Promise<string | null> {
  if (endpoint === '/api/auth/login') return null
  const token = getAccessToken()

  if (isAuthEndpoint(endpoint)) return token

  // Impersonation tokens are intentionally non-refreshable. Never replace one
  // silently with the administrator token because that could execute an action
  // with broader privileges than the screen currently represents.
  if (hasTransientAccessToken()) return token

  if (!isTokenExpiredOrClose(token)) return token

  const refreshed = await refreshStoredSession(token)
  return refreshed ? getAccessToken() : null
}

function buildRequestConfig(options: RequestOptions, token: string | null): RequestInit {
  const headers: HeadersInit = {
    // A bodyless GET must not advertise Content-Type: the Gateway would create
    // a StreamContent for the forwarded request, triggering unnecessary preflight/body handling.
    ...(options.isFormData || options.method === 'GET' ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers ?? {}),
  }

  return {
    method: options.method,
    signal: options.signal,
    headers,
    ...(options.credentials ? { credentials: options.credentials } : {}),
    body:
      options.body === undefined
        ? undefined
        : options.isFormData
          ? (options.body as BodyInit)
          : JSON.stringify(options.body),
  }
}

async function assertDynamicsAdminScope(endpoint: string, method: RequestOptions['method']): Promise<void> {
  if (!endpoint.startsWith('/api/dynamics-admin/')) return
  const { dynamicsAdminEndpointScope } = await import('@/modules/dynamics/utils/dynamicsAdminScopes')
  const scope = dynamicsAdminEndpointScope(endpoint, method)
  if (!scope) return
  const { useAuthStore } = await import('@/core/stores/authStore')
  if (!useAuthStore().hasScope(scope)) {
    throw new ApiError('No tenés el permiso específico de esta acción de Dynamics.', endpoint, method, 403, 'DYNAMICS_SCOPE_REQUIRED')
  }
}

export async function fetchClient<T>(
  endpoint: string,
  options: RequestOptions,
  baseUrl: string = BASE_URL,
): Promise<T> {
  const startedWithTransientToken = hasTransientAccessToken()
  try {
    await assertDynamicsAdminScope(endpoint, options.method)
    if (String(options.method).toUpperCase() === 'POST' && /^\/api\/reports\/tabular\/generate\/?$/i.test(endpoint.split('?', 1)[0] ?? endpoint)) {
      const { REPORTS_SCOPES } = await import('@/core/auth/scopes')
      const { useAuthStore } = await import('@/core/stores/authStore')
      const auth = useAuthStore()
      if (!auth.hasScope(REPORTS_SCOPES.tabular.generate) && !auth.hasRole('SuperAdmin')) {
        throw new ApiError('No tiene permiso para generar este reporte.', endpoint, options.method, 403, 'TABULAR_REPORT_SCOPE_REQUIRED')
      }
    }
    if (/^\/api\/reports\/content-analytics\//i.test(endpoint)) {
      const { assertContentAnalyticsScope } = await import('@/core/auth/contentAnalyticsScope')
      await assertContentAnalyticsScope(String(options.method), endpoint)
    }
    if (/^\/api\/ai\//i.test(endpoint)) {
      const { assertGranularAiScope } = await import('@/core/auth/granularAiScope')
      await assertGranularAiScope(String(options.method), endpoint)
    }
    if (/^\/api\/data-extraction\//i.test(endpoint)) {
      const { assertGranularDataExtractionScope } = await import('@/core/auth/granularDataExtractionScope')
      await assertGranularDataExtractionScope(String(options.method), endpoint)
    }
    if (/^\/api\/pricing\/(?:rates\/[0-9a-f-]{36}\/(?:status|expired-update-approval)|lcl\/(?:rate-sources|own-consolidations|coloader-rates(?:\/[0-9a-f-]{36}\/approve)?)|expired-rate-updates\/(?:pending|[0-9a-f-]{36}\/decision))\/?(?:\?|$)/i.test(endpoint) || /^\/api\/pricing\/(?:seller-rates\/dashboard|rate-requests\/dashboard|lcl\/(?:route-rules|calculate-cargo)|config\/(?:catalogs\/[^/?]+|health)|seller-visibility\/rate-options)\/?(?:\?|$)/i.test(endpoint) || /^\/api\/pricing\/operations-quotes(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/(costs|logistics-news|carrier-free-day-rules|rate-term-blocks|commercial-terms|ftl-tariffs)(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/(competitor-analyses|competitor-tariffs)(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/import-rates(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/(own-lcl-consolidations|own-lcl-route-matrix|own-lcl-automation)(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/(rate-term-items|lcl-rate-sources|panama-continuation|cabys)(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/rates\/[0-9a-f-]{36}\/(comments|update-eligibility)(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/rates\/[0-9a-f-]{36}\/(idtra|expired-update-approval)(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/operations-reviews(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/rates\/(?:[0-9a-f-]{36}\/)?dynamics-sync(?:\/|\?|$)/i.test(endpoint) || /^\/api\/pricing\/rates(?:\/(?:realtime-access|crm-account\/[0-9a-f-]{36}(?:\/(?:dashboard|sync-client))?|crm-lead\/[0-9a-f-]{36}(?:\/dashboard)?|crm-legacy-(?:lead-reconcile|catalog|candidates|reconcile)|[0-9a-f-]{36}(?:\/(?:documents|margin\/approve))?))?\/?(?:\?|$)/i.test(endpoint)) {
      const { assertGranularPricingRequestScope } = await import('@/core/auth/granularPricingRequestScope')
      await assertGranularPricingRequestScope(String(options.method), endpoint)
    }
    let token = await getUsableAccessToken(endpoint)
    const requestSession = localStorage.getItem(STORAGE_KEYS.sessionId)
    let config = buildRequestConfig(options, token)
    let response = await fetch(`${baseUrl}${endpoint}`, config)

    if (response.status === 401 && !isAuthEndpoint(endpoint) && startedWithTransientToken) {
      clearTransientAccessToken()
      emitImpersonationExpired()
    } else if (response.status === 401 && !isAuthEndpoint(endpoint) && token && requestSession) {
      const refreshed = await refreshStoredSession(token, requestSession)

      if (refreshed) {
        token = getAccessToken()
        config = buildRequestConfig(options, token)
        response = await fetch(`${baseUrl}${endpoint}`, config)
      }
    }

    // A resource-specific 401 is not proof that the refresh token was revoked.
    if (response.status === 204) {
      emitDataChanged(endpoint, options.method)
      return {} as T
    }

    if (!response.ok) {
      await handleApiResponse(response, endpoint, options.method)
    }

    const contentType = response.headers.get('content-type') ?? ''

    if (isJsonContentType(contentType)) {
      const data = await safeJsonParse(response)
      emitDataChanged(endpoint, options.method)
      return (data ?? {}) as T
    }

    const text = await response.text()
    emitDataChanged(endpoint, options.method)
    return text as T
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new NetworkError(endpoint, options.method, error as Error)
  }
}

/**
 * Download an authenticated binary document without putting bearer tokens in a URL.
 * Uses the same token refresh rules as fetchClient, including impersonation isolation.
 */
/** Authenticated media access for marketing editor; never embeds tokens in URLs. */
export async function downloadFile(endpoint: string, _fileName: string): Promise<{ blob: Blob }> {
  return { blob: await fetchProtectedBlob(endpoint) }
}

export async function fetchProtectedBlob(endpoint: string): Promise<Blob> {
  await assertDynamicsAdminScope(endpoint, 'GET')
  const startedWithTransientToken = hasTransientAccessToken()
  let token = await getUsableAccessToken(endpoint)
  const requestSession = localStorage.getItem(STORAGE_KEYS.sessionId)
  const request = (bearer: string | null) => fetch(`${BASE_URL}${endpoint}`, {
    method: 'GET',
    headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
  })

  let response = await request(token)
  if (response.status === 401 && startedWithTransientToken) {
    clearTransientAccessToken()
    emitImpersonationExpired()
  } else if (response.status === 401 && token && requestSession && await refreshStoredSession(token, requestSession)) {
    token = getAccessToken()
    response = await request(token)
  }

  if (!response.ok) {
    // Only expose allowlisted machine codes for road previews; never raw server bodies.
    let roadCode = ''
    if (/^\/api\/operations\/(?:cases\/[^/]+\/road-document-preview\/[^/?]+|consolidation-itineraries\/[^/]+\/road-manifest-preparation)(?:\?|$)/.test(endpoint)) {
      const body: unknown = await response.json().catch(() => null)
      if (body && typeof body === 'object' && 'code' in body && typeof body.code === 'string' &&
          /^OPERATIONS_ROAD_[A-Z_]{1,70}$/.test(body.code)) roadCode = ' ' + body.code
    }
    throw new Error(`No se pudo descargar el archivo (HTTP ${response.status}).${roadCode}`)
  }

  return response.blob()
}
