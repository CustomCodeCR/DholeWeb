import { ApiError, extractBackendCode, NetworkError } from './apiErrorHandler'
import { i18n } from '@/core/i18n'

export function safeFeedbackText(value: unknown): string | undefined {
  if (typeof value !== 'string') return
  const message = value.trim()
  if (!message || /^(?:null|undefined|error|success|ok|something went wrong|operation completed)\.?$/i.test(message)) return
  const technicalBody = /^[<{\[]|<\/?[a-z][\w-]*(?:\s[^>]*|\/?)>|\{\s*"[^"]+"\s*:|\bHTTP\s+[45]\d\d\b|\bstack\s*trace\b|\n\s+at\s|\b\w+(?:\.\w+)+Exception\b/i
  const secret = /\b(?:Bearer\s+[\w.-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+|(?:password|contraseña|api[_ -]?key|(?:access|refresh)[_ -]?token|client[_ -]?secret|authorization)\s*[:=])/i
  if (technicalBody.test(message) || secret.test(message) || /^[A-Z][A-Z0-9]+(?:_[A-Z0-9]+){1,}$/.test(message)) return
  return message.slice(0, 600)
}

export function normalizeToastError(cause: unknown, fallback?: string) {
  const t = (key: string) => i18n.global.t('toast.errors.' + key)
  const error = cause instanceof ApiError ? cause : undefined
  const data = error?.data as { traceId?: unknown; field?: unknown; correction?: unknown } | undefined
  const traceId = error?.traceId ?? data?.traceId
  const diagnostic = typeof traceId === 'string' && /^(?:[a-f\d]{16,32}|[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}|[\da-f]{2}-[\da-f]{32}-[\da-f]{16}-[\da-f]{2})$/i.test(traceId)
    ? traceId : undefined
  const code = error?.code ?? extractBackendCode(data)
  const knownCode: Record<string, string> = {
    OPERATIONS_ORIGIN_ROUTE_ITINERARY_REVIEW_REQUIRED: data?.field === 'pol' || data?.correction === 'POL_RECTIFICATION' ? 'polReview' : 'routeReview',
    OPERATIONS_ORIGIN_CLASSIFICATION_ITINERARY_REVIEW_REQUIRED: 'classificationReview',
    OPERATIONS_ORIGIN_ASSIGNMENT_INVALID: 'assignment',
    OPERATIONS_ORIGIN_ROUTE_COUNTRY_REVIEW_REQUIRED: 'countryReview',
    OPERATIONS_ORIGIN_CLASSIFICATION_EQUIPMENT_REVIEW_REQUIRED: 'equipmentReview',
    OPERATIONS_OCR_SOURCE_CHANGED: 'ocrChanged',
    OPERATIONS_STAGE_CHECKLIST_INCOMPLETE: 'checklistPending',
    OPERATIONS_BOOKING_REQUIRED: 'bookingRequired',
    DEPARTURE_ALREADY_CONFIRMED: 'departureConfirmed',
    DEPARTURE_DATE_INVALID: 'departureDate',
    srm_supplier_has_dependencies: 'supplierInUse',
    srm_system_supplier_cannot_be_deleted: 'supplierSystem',
    OPERATIONS_GCF_REFERENCE_CONFLICT: 'gcfConflict',
    OPERATIONS_GCF_REFERENCE_INVALID: 'gcfInvalid',
    ROUTING_PLAN_REVIEW_REQUIRED: 'routePlanReview',
  }
  const status = error?.status
  const original = cause instanceof NetworkError ? cause.cause : cause
  const timeout = original instanceof Error && original.name === 'TimeoutError'
  const statusKey = status && [400, 401, 403, 404, 408, 409, 422, 429, 500, 502, 503, 504].includes(status) ? String(status) : undefined
  const key = (code && Object.hasOwn(knownCode, code) ? knownCode[code] : undefined)
    ?? (status === 401 && error?.endpoint === '/api/auth/login' ? 'login' : statusKey) ?? (timeout ? '408' : cause instanceof NetworkError ? 'network' : undefined)

  return { message: key ? t(key) : safeFeedbackText(fallback) ?? t('fallback'), traceId: diagnostic }
}
