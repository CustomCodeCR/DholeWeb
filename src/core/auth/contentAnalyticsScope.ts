import { REPORTS_SCOPES } from '@/core/auth/scopes'
import { ApiError } from '@/core/api/apiErrorHandler'

const routes: ReadonlyArray<readonly [string, RegExp, string]> = [
  ['GET', /^\/api\/reports\/content-analytics\/summary\/?$/i, REPORTS_SCOPES.contentAnalytics.summary],
  ['GET', /^\/api\/reports\/content-analytics\/pages\/?$/i, REPORTS_SCOPES.contentAnalytics.pages],
  ['GET', /^\/api\/reports\/content-analytics\/campaigns\/?$/i, REPORTS_SCOPES.contentAnalytics.campaigns],
  ['GET', /^\/api\/reports\/content-analytics\/forms\/?$/i, REPORTS_SCOPES.contentAnalytics.forms],
  ['GET', /^\/api\/reports\/content-analytics\/interactions\/?$/i, REPORTS_SCOPES.contentAnalytics.interactions],
]
export function contentAnalyticsScope(method: string, path: string): string | undefined {
  const cleanPath = path.split('?', 1)[0] ?? path
  return routes.find(([verb, pattern]) => verb === method.toUpperCase() && pattern.test(cleanPath))?.[2]
}
export async function assertContentAnalyticsScope(method: string, path: string): Promise<void> {
  const required = contentAnalyticsScope(method, path)
  if (!required) return
  const { useAuthStore } = await import('@/core/stores/authStore')
  const auth = useAuthStore()
  if (!auth.hasScope(required) && !auth.hasRole('SuperAdmin')) {
    throw new ApiError('No tiene permiso para consultar este reporte.', path, method.toUpperCase(), 403, 'CONTENT_ANALYTICS_SCOPE_REQUIRED')
  }
}
