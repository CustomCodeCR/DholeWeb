import { pricingIdtraMode } from '@/modules/pricing/utils/pricingIdtraSearchPolicy'
import { computed, ref, watch } from 'vue'
import { operationsApi } from '@/modules/operations/services/operationsApi'
import { useAuthStore } from '@/core/stores/authStore'
import { PricingService } from '@/core/services/pricingService'

import { executeOperationalIdtraChange, type OperationalIdtraCandidate as Candidate } from '@/modules/pricing/utils/operationalIdtraChange'

// Wait for both projections; a durable 202 alone is not confirmation.
export async function changePricingIdtra(rateId: string, target: Candidate | null) {
  const rate = await PricingService.getRate(rateId)
  const accountId = rate.operationsLinkAccountId ?? rate.clientAccountId
  if (!accountId) throw new Error('La QUO no tiene una cuenta CRM vinculada.')
  const current = () => operationsApi.pricingIdtraCandidates(accountId, pricingIdtraMode(rate), '', rateId, true)
  return executeOperationalIdtraChange(target, current, () => PricingService.getRate(rateId),
    (selected, previousId, unlink) => operationsApi.linkQuote(selected.id, rateId, selected.version, false, undefined,
      { expectedPreviousCaseId: previousId, unlink }),
    () => new Promise<void>(resolve => setTimeout(resolve, 1500)),
    requestId => operationsApi.pricingQuoteLinkStatus(requestId, rateId))
}

export async function reservePricingIdtra(rateId: string, target: Candidate, _previous?: string | null) {
  return changePricingIdtra(rateId, target)
}

// A selected candidate is only local until the QUO is saved. The server owns
// tenant/customer/modality validation and the durable reservation.
export function usePricingIdtraLookup(context: () => { accountId?: string | null; modality?: string | null; allowed: boolean; previousIdtra?: string | null; rateId?: string | null }) {
  const auth = useAuthStore()
  const search = ref('')
  const candidates = ref<Candidate[]>([])
  const selection = ref('')
  const busy = ref(false)
  const error = ref('')
  const key = computed(() => {
    const value = context()
    return JSON.stringify([value.accountId, value.modality, value.allowed, value.rateId])
  })
  const authorized = computed(() => ['Pricing', 'SuperAdmin', 'SuperUsuario', 'SuperUser'].some(role => auth.hasRole(role))
    && auth.hasScope('pricing.idtra.search') && auth.hasScope('pricing.idtra.link')
    && auth.hasScope('operations.pricing.quote.link'))
  const allowed = computed(() => {
    const value = context()
    return authorized.value && value.allowed && !!value.accountId && !!value.modality
  })
  const chosen = computed(() => candidates.value.find(row => row.id === selection.value))
  let generation = 0
  function clear() {
    selection.value = ''; error.value = ''
  }
  watch(key, () => {
    generation++; search.value = ''; candidates.value = []; clear(); busy.value = false
  }, { flush: 'sync' })
  watch(search, () => {
    generation++; candidates.value = []; clear(); busy.value = false
  }, { flush: 'sync' })
  async function lookup() {
    const value = context()
    if (!allowed.value || busy.value || !search.value.trim() || !value.accountId || !value.modality) return
    const request = ++generation
    busy.value = true; clear(); candidates.value = []
    try {
      const rows = await operationsApi.pricingIdtraCandidates(value.accountId, value.modality, search.value.trim(), value.rateId ?? undefined)
      if (request !== generation) return
      candidates.value = rows
      if (!rows.length) error.value = 'No se encontraron expedientes compatibles.'
    } catch (cause) {
      if (request === generation) error.value = pricingIdtraLinkError(cause)
    } finally {
      if (request === generation) busy.value = false
    }
  }
  async function reserve(rateId: string, target: Candidate) {
    if (!allowed.value || !rateId) throw new Error('No se permite vincular el IDTRA.')
    return reservePricingIdtra(rateId, target, context().previousIdtra)
  }
  return { authorized, allowed, search, candidates, selection, chosen, busy, error, clear, lookup, reserve }
}

export function pricingIdtraLinkError(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code ?? '') : ''
  const labels: Record<string, string> = {
    QUOTE_NOT_FOUND: 'No se encontró la cotización.',
    QUOTE_NOT_ACCEPTED: 'La revisión vigente de la cotización debe estar aceptada.',
    QUOTE_ACCEPTANCE_DATE_MISSING: 'La cotización figura como aceptada y requiere verificar su fecha de aceptación.',
    QUOTE_NOT_AVAILABLE_FOR_ACCOUNT: 'No hay una cotización disponible con esa referencia para el cliente del expediente.',
    QUOTE_COMPANY_MISMATCH: 'La cotización pertenece a otro contexto operativo.',
    CRM_ACCOUNT_REFERENCE_MISSING: 'Falta una referencia de cuenta CRM verificable.',
    CRM_ACCOUNT_NOT_FOUND: 'CRM no encontró una cuenta activa para esta referencia.',
    CRM_ACCOUNT_IDENTITY_AMBIGUOUS: 'CRM encontró referencias de cuenta contradictorias.',
    CRM_IDENTITY_UNAVAILABLE: 'No se pudo verificar la identidad en CRM. Intente nuevamente.',
    CRM_CANONICAL_MATCH: 'CRM confirmó que ambas referencias pertenecen a la misma cuenta.',
    CRM_LEGACY_REFERENCE_VERIFIED: 'CRM verificó la equivalencia de la referencia histórica.',
    CRM_CUSTOMER_SNAPSHOT_STALE: 'CRM confirmó la cuenta. La ficha histórica está desactualizada.',
    QUOTE_CUSTOMER_MISMATCH: 'El cliente CRM de la cotización no coincide con el expediente.',
    QUOTE_MODALITY_MISMATCH: 'La modalidad o el tipo de embarque de la cotización no coincide con el expediente.',
    QUOTE_OPTION_NOT_SELECTED: 'La opción comercial de la cotización no fue seleccionada.',
    IDTRA_NOT_FOUND: 'El expediente no existe en Operations.',
    IDTRA_REPAIRABLE: 'El expediente existe y su vínculo puede conciliarse.',
    IDTRA_UNLINKED: 'El expediente existe y está disponible para vincular.',
    IDTRA_BINDING_INCONSISTENT: 'La referencia operativa requiere revisión antes de vincular.',
    IDTRA_PREVIOUSLY_UNLINKED: 'Este vínculo se desvinculó anteriormente.',
    IDTRA_REFERENCE_NOT_REGISTERED: 'La referencia no está registrada en esta cotización.',
    IDTRA_REFERENCE_AMBIGUOUS: 'La referencia figura en más de una cotización. Requiere revisión.',
    IDTRA_REFERENCE_INVALID: 'Ingrese un consecutivo IDTRA válido.',
    QUOTE_IDTRA_REPLACEMENT_CONFLICT: 'La asociación actual cambió. Actualice la QUO y seleccione nuevamente el IDTRA.',
    OPERATIONS_CASE_VERSION_CONFLICT: 'El trámite se modificó durante la búsqueda. Busque nuevamente el IDTRA.',
    QUOTE_LINK_IN_PROGRESS: 'Hay una solicitud de vínculo en proceso. Espere su confirmación.',
    IDTRA_ALREADY_LINKED: 'El IDTRA está vinculado a otra QUO.',
    IDTRA_NOT_AVAILABLE: 'El IDTRA no está disponible para esta QUO.',
    'Pricing.RateOperationalIdtraNotConfirmed': 'El vínculo aún no está confirmado en Pricing. No se creará otro IDTRA.',
  }
  return labels[code] ?? (error instanceof Error ? error.message : 'No se pudo registrar el vínculo.') + (code ? ` (${code})` : '')
}
