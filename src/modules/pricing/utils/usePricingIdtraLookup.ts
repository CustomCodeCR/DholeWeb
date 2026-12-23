import { pricingIdtraMode } from '@/modules/pricing/utils/pricingIdtraSearchPolicy'
import { computed, ref, watch } from 'vue'
import { operationsApi } from '@/modules/operations/services/operationsApi'
import { useAuthStore } from '@/core/stores/authStore'
import { PricingService } from '@/core/services/pricingService'

import { executeOperationalIdtraChange, type OperationalIdtraCandidate as Candidate } from '@/modules/pricing/utils/operationalIdtraChange'

// Wait for both projections; a durable 202 alone is not confirmation.
export async function changePricingIdtra(rateId: string, target: Candidate | null) {
  const rate = await PricingService.getRate(rateId)
  if (!rate.clientAccountId) throw new Error('La QUO no tiene una cuenta CRM vinculada.')
  const current = () => operationsApi.pricingIdtraCandidates(rate.clientAccountId!, pricingIdtraMode(rate), '', rateId, true)
  return executeOperationalIdtraChange(target, current, () => PricingService.getRate(rateId),
    (selected, previousId, unlink) => operationsApi.linkQuote(selected.id, rateId, selected.version, false, undefined,
      { expectedPreviousCaseId: previousId, unlink }),
    () => new Promise<void>(resolve => setTimeout(resolve, 1500)))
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
  const allowed = computed(() => {
    const value = context()
    return value.allowed && !!value.accountId && !!value.modality
      && ['Pricing', 'SuperAdmin', 'SuperUsuario', 'SuperUser'].some(role => auth.hasRole(role))
      && auth.hasScope('pricing.idtra.search') && auth.hasScope('pricing.idtra.link')
      && auth.hasScope('operations.pricing.quote.link')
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
    } catch {
      if (request === generation) error.value = 'No se pudieron consultar los IDTRA autorizados.'
    } finally {
      if (request === generation) busy.value = false
    }
  }
  async function reserve(rateId: string, target: Candidate) {
    if (!allowed.value || !rateId) throw new Error('No se permite vincular el IDTRA.')
    return reservePricingIdtra(rateId, target, context().previousIdtra)
  }
  return { allowed, search, candidates, selection, chosen, busy, error, clear, lookup, reserve }
}
