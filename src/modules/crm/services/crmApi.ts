import { fetchClient } from '@/core/api/fetchConfig'
import { ApiError } from '@/core/api/apiErrorHandler'
import { CRM_GRANULAR_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'

export type CrmRow = Record<string, unknown> & { id: string; rowVersion?: number }
export interface CrmPage<T = CrmRow> {
  items: T[]
  total: number
  page: number
  pageSize: number
}
export type CrmMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

// CRM is an active workspace: authorize access with CRM scopes, not an absent
// build-time rollout flag. An explicit false flag can still disable the module.
export const crmEnabled = () => import.meta.env.VITE_CRM_ENABLED !== 'false'
const base = '/api/crm'
export function crmPath(resource: string, id?: string, action?: string) {
  const encoded = id ? '/' + encodeURIComponent(id) : ''
  return base + '/' + resource.replace(/^\/+/, '') + encoded + (action ? '/' + action : '')
}
const granularCrmRoutes: ReadonlyArray<readonly [CrmMethod, RegExp, string]> = [
  ['GET', /^\/api\/crm\/accounts\/[^\/]+\/followup-policy\/?$/, CRM_GRANULAR_SCOPES.followupPoliciesView],
  ['PUT', /^\/api\/crm\/accounts\/[^\/]+\/followup-policy\/?$/, CRM_GRANULAR_SCOPES.followupPoliciesUpsert],
  ['GET', /^\/api\/crm\/followups\/?$/, CRM_GRANULAR_SCOPES.followupsView],
  ['GET', /^\/api\/crm\/followups\/[^\/]+\/?$/, CRM_GRANULAR_SCOPES.followupsViewDetail],
  ['GET', /^\/api\/crm\/followups\/[^\/]+\/origin\/?$/, CRM_GRANULAR_SCOPES.followupsViewOrigin],
  ['POST', /^\/api\/crm\/followups\/?$/, CRM_GRANULAR_SCOPES.followupsCreate],
  ['GET', /^\/api\/crm\/followups\/[^\/]+\/invitees\/?$/, CRM_GRANULAR_SCOPES.followupsViewInvitees],
  ['PUT', /^\/api\/crm\/followups\/[^\/]+\/invitees\/?$/, CRM_GRANULAR_SCOPES.followupsEditInvitees],
  ['PUT', /^\/api\/crm\/followups\/[^\/]+\/details\/?$/, CRM_GRANULAR_SCOPES.followupsEditDetails],
  ['POST', /^\/api\/crm\/followups\/[^\/]+\/reschedule\/?$/, CRM_GRANULAR_SCOPES.followupsReschedule],
  ['POST', /^\/api\/crm\/followups\/[^\/]+\/complete\/?$/, CRM_GRANULAR_SCOPES.followupsComplete],
  ['POST', /^\/api\/crm\/followups\/[^\/]+\/reopen\/?$/, CRM_GRANULAR_SCOPES.followupsReopen],
  ['POST', /^\/api\/crm\/followups\/[^\/]+\/cancel\/?$/, CRM_GRANULAR_SCOPES.followupsCancel],
  ['POST', /^\/api\/crm\/followups\/[^\/]+\/archive\/?$/, CRM_GRANULAR_SCOPES.followupsArchive],
  ['GET', /^\/api\/crm\/followups\/[^\/]+\/history\/?$/, CRM_GRANULAR_SCOPES.followupsViewHistory],
  ['GET', /^\/api\/crm\/followups\/[^\/]+\/parent-activity\/?$/, CRM_GRANULAR_SCOPES.followupsViewParentActivity],
  ['GET', /^\/api\/crm\/reminders\/?$/, CRM_GRANULAR_SCOPES.remindersView],
  ['GET', /^\/api\/crm\/messaging\/outbox\/?$/, CRM_GRANULAR_SCOPES.messagingViewOutbox],
  ['POST', /^\/api\/crm\/reminders\/[^\/]+\/replay\/?$/, CRM_GRANULAR_SCOPES.remindersReplay],
  ['GET', /^\/api\/crm\/accounts\/filter-options\/?$/i, CRM_GRANULAR_SCOPES.accountsViewFilterOptions],
  ['GET', /^\/api\/crm\/accounts\/labels\/?$/i, CRM_GRANULAR_SCOPES.accountsViewLabels],
  ['GET', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.accountsViewDetail],
  ['GET', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/change-history\/?$/i, CRM_GRANULAR_SCOPES.accountsViewChangeHistory],
  ['PATCH', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/logo\/?$/i, CRM_GRANULAR_SCOPES.accountsEditLogo],
  ['GET', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/assignments\/?$/i, CRM_GRANULAR_SCOPES.accountsViewAssignments],
  ['GET', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/assigned-executive\/?$/i, CRM_GRANULAR_SCOPES.accountsViewAssignedExecutive],
  ['GET', /^\/api\/crm\/accounts\/assigned-executives\/?$/i, CRM_GRANULAR_SCOPES.accountsViewAssignedExecutives],
  ['GET', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/quote-delivery-preference\/?$/i, CRM_GRANULAR_SCOPES.accountsViewQuoteDeliveryPreference],
  ['PUT', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/quote-delivery-preference\/?$/i, CRM_GRANULAR_SCOPES.accountsEditQuoteDeliveryPreference],
  ['GET', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/business-activities\/?$/i, CRM_GRANULAR_SCOPES.accountsViewBusinessActivities],
  ['POST', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/business-activities\/?$/i, CRM_GRANULAR_SCOPES.accountsCreateBusinessActivity],
  ['GET', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/contacts\/?$/i, CRM_GRANULAR_SCOPES.contactsViewByAccount],
  ['GET', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/operations-contacts\/?$/i, CRM_GRANULAR_SCOPES.contactsViewOperations],
  ['PATCH', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/role-flags\/?$/i, CRM_GRANULAR_SCOPES.contactsEditRoleFlags],
  ['POST', /^\/api\/crm\/accounts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/link\/?$/i, CRM_GRANULAR_SCOPES.contactsLinkAccount],
  ['GET', /^\/api\/crm\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.contactsViewDetail],
  ['GET', /^\/api\/crm\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/accounts\/?$/i, CRM_GRANULAR_SCOPES.contactsViewLinkedAccounts],
  ['GET', /^\/api\/crm\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/preferences\/?$/i, CRM_GRANULAR_SCOPES.contactsViewPreferences],
  ['PUT', /^\/api\/crm\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/preferences\/?$/i, CRM_GRANULAR_SCOPES.contactsEditPreferences],
  ['GET', /^\/api\/crm\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/consents\/?$/i, CRM_GRANULAR_SCOPES.contactsViewConsents],
  ['GET', /^\/api\/crm\/opportunities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.opportunitiesViewDetail],
  ['POST', /^\/api\/crm\/opportunities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/move-stage\/?$/i, CRM_GRANULAR_SCOPES.opportunitiesMoveStage],
  ['GET', /^\/api\/crm\/opportunities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/stage-history\/?$/i, CRM_GRANULAR_SCOPES.opportunitiesViewStageHistory],
  ['GET', /^\/api\/crm\/opportunities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/contacts\/?$/i, CRM_GRANULAR_SCOPES.opportunitiesViewContacts],
  ['POST', /^\/api\/crm\/opportunities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/contacts\/?$/i, CRM_GRANULAR_SCOPES.opportunitiesAddContact],
  ['GET', /^\/api\/crm\/opportunities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/negotiations\/?$/i, CRM_GRANULAR_SCOPES.opportunitiesViewNegotiations],
  ['POST', /^\/api\/crm\/opportunities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/negotiations\/?$/i, CRM_GRANULAR_SCOPES.opportunitiesCreateNegotiation],
  ['GET', /^\/api\/crm\/leads\/?$/i, CRM_GRANULAR_SCOPES.leadsView],
  ['GET', /^\/api\/crm\/leads\/assigned-executives\/?$/i, CRM_GRANULAR_SCOPES.leadsViewAssignedExecutives],
  ['GET', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.leadsViewDetail],
  ['GET', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/change-history\/?$/i, CRM_GRANULAR_SCOPES.leadsViewChangeHistory],
  ['GET', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/opportunities\/?$/i, CRM_GRANULAR_SCOPES.leadsViewOpportunities],
  ['GET', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/quotes\/?$/i, CRM_GRANULAR_SCOPES.leadsViewQuotes],
  ['GET', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/contacts\/?$/i, CRM_GRANULAR_SCOPES.leadContactsView],
  ['POST', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/contacts\/?$/i, CRM_GRANULAR_SCOPES.leadContactsCreate],
  ['PATCH', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.leadContactsEdit],
  ['DELETE', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/contacts\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.leadContactsDelete],
  ['GET', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/addresses\/?$/i, CRM_GRANULAR_SCOPES.leadAddressesView],
  ['POST', /^\/api\/crm\/leads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/addresses\/?$/i, CRM_GRANULAR_SCOPES.leadAddressesCreate],
  ['PATCH', /^\/api\/crm\/lead-addresses\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.leadAddressesEdit],
  ['GET', /^\/api\/crm\/activities\/?$/i, CRM_GRANULAR_SCOPES.activitiesView],
  ['GET', /^\/api\/crm\/activities\/bitacora\/?$/i, CRM_GRANULAR_SCOPES.activitiesViewBitacora],
  ['GET', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.activitiesViewDetail],
  ['PATCH', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.activitiesEdit],
  ['PUT', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/details\/?$/i, CRM_GRANULAR_SCOPES.activitiesEditDetails],
  ['POST', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/complete\/?$/i, CRM_GRANULAR_SCOPES.activitiesComplete],
  ['POST', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/reschedule\/?$/i, CRM_GRANULAR_SCOPES.activitiesReschedule],
  ['POST', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/cancel\/?$/i, CRM_GRANULAR_SCOPES.activitiesCancel],
  ['GET', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/notes\/?$/i, CRM_GRANULAR_SCOPES.activitiesViewNotes],
  ['POST', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/notes\/?$/i, CRM_GRANULAR_SCOPES.activitiesCreateNote],
  ['POST', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/notes\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/commitments\/?$/i, CRM_GRANULAR_SCOPES.activitiesCreateNoteCommitments],
  ['GET', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/commitments\/?$/i, CRM_GRANULAR_SCOPES.activitiesViewCommitments],
  ['GET', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/participants\/?$/i, CRM_GRANULAR_SCOPES.activitiesViewParticipants],
  ['POST', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/participants\/?$/i, CRM_GRANULAR_SCOPES.activitiesAddParticipant],
  ['DELETE', /^\/api\/crm\/activities\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/participants\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i, CRM_GRANULAR_SCOPES.activitiesRemoveParticipant],
  ['GET', /^\/api\/crm\/activities\/report\/?$/i, CRM_GRANULAR_SCOPES.activitiesViewReport],
  ['GET', /^\/api\/crm\/calendar\/labels\/?$/i, CRM_GRANULAR_SCOPES.calendarViewLabels],
  ['GET', /^\/api\/crm\/calendar\/users\/?$/i, CRM_GRANULAR_SCOPES.calendarViewUsers],
  ['GET', /^\/api\/crm\/calendar\/invitees\/?$/i, CRM_GRANULAR_SCOPES.calendarViewInvitees],
]

export async function crmRequest<T>(path: string, method: CrmMethod = 'GET',
  body?: unknown, idempotencyKey?: string): Promise<T> {
  const scope = granularCrmRoutes.find(([verb, pattern]) => verb === method && pattern.test(path.split('?')[0] ?? ''))?.[2]
  if (scope && !useAuthStore().hasScope(scope))
    throw new ApiError('No tiene permiso para esta acción de CRM.', path, method, 403, 'CRM_SCOPE_REQUIRED')
  // The shared authenticated client refreshes JWTs and preserves temporary impersonation.
  // Never call CRM's private gRPC endpoint or an internal Docker hostname from the browser.
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
  return fetchClient<T>(path, { method, body, headers })
}
/** Authenticated, read-only POST via the SPA origin, with no tax ID in the URL. */
export async function crmHaciendaRequest<T>(params: URLSearchParams): Promise<T> {
  const endpoint = '/api/crm/hacienda/lookup'
  try {
    return await fetchClient<T>(endpoint, {
      method: 'POST',
      // The Gateway is authorized by Bearer JWT, not by browser cookies.
      credentials: 'omit',
      body: {
        identificacion: params.get('identificacion') ?? '',
        countryId: params.get('countryId') ?? '',
      },
      headers: { Accept: 'application/json' },
    }, '')
  } catch (error) {
    const failure = error as { status?: number; data?: unknown } | null
    // Mixed-version rollouts: only retry legacy GET if POST is not implemented.
    // Never retry valid fiscal JSON errors, authorization failures or Hacienda 429/5xx.
    if ((failure?.status !== 404 && failure?.status !== 405) ||
        (failure.data !== null && typeof failure.data === 'object'))
      throw error
    return fetchClient<T>(endpoint + '?' + params.toString(),
      { method: 'GET', credentials: 'omit', headers: { Accept: 'application/json' } }, '')
  }
}

export function crmList(resource: string, query: Record<string, string | number | undefined> = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const qs = params.size ? '?' + params.toString() : ''
  return crmRequest<CrmPage>(crmPath(resource) + qs)
}
export const crmGet = <T = CrmRow>(resource: string, id: string) =>
  crmRequest<T>(crmPath(resource, id))
export const crmCreate = <T = CrmRow>(resource: string, body: unknown, idempotencyKey?: string) =>
  crmRequest<T>(crmPath(resource), 'POST', body, idempotencyKey)
export const crmPatch = <T = CrmRow>(resource: string, id: string, body: unknown) =>
  crmRequest<T>(crmPath(resource, id), 'PATCH', body)
export const crmAction = <T = CrmRow>(resource: string, id: string,
  action: string, body: unknown, idempotencyKey?: string) =>
  crmRequest<T>(crmPath(resource, id, action), 'POST', body, idempotencyKey)

export function crmUuid() {
  return crypto.randomUUID()
}
export function toUtc(input: string | undefined) {
  return input ? new Date(input).toISOString() : null
}
export function fromUtc(input: unknown): string {
  if (typeof input !== 'string' || !input) return ''
  const date = new Date(input)
  if (!Number.isFinite(date.getTime())) return ''
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}
export function crmError(error: unknown): string {
  if (!error || typeof error !== 'object') return 'No se pudo completar la operación'
  const x = error as Record<string, unknown>
  // Preserve meaningful 403/409 results. Never log or expose bearer tokens.
  const status = x.statusCode ?? x.status
  if (status === 403) return 'No tiene permiso para este registro (403)'
  if (status === 404) return 'Registro no encontrado (404)'
  if (status === 409) {
    const reason = typeof x.message === 'string' ? x.message.trim() : ''
    // Not every database conflict is an optimistic-concurrency error.
    if (/stale|modified concurrently|record modified|concurrenc/i.test(reason))
      return 'El registro cambió mientras lo editabas. Recargá su detalle y volvé a intentar (409).'
    return reason
      ? 'No se pudo completar el guardado: ' + reason + ' (409).'
      : 'El servidor rechazó el guardado por un conflicto de datos (409). Tu borrador permanece disponible.'
  }
  return typeof x.message === 'string' ? x.message : 'No se pudo completar la operación'
}
