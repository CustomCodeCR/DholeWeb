import { computed, ref, watch } from 'vue'
import { operationsApi } from '@/modules/operations/services/operationsApi'
import { useAuthStore } from '@/core/stores/authStore'
import { PricingService } from '@/core/services/pricingService'
import { historicalIdtra } from '@/modules/pricing/utils/rateOperationsIdtras'

type Candidate = { id: string; idtra: string; modalityCode: string; version: number }

// The Operations 202 only means the outbox request is durable. Never accept
// a QUO against an old historical reference while Pricing is still processing.
export async function reservePricingIdtra(rateId: string, target: Candidate, previous?: string | null) {
  const expectedPrevious = historicalIdtra(previous)
  if (expectedPrevious.includes(',')) throw new Error('La QUO tiene múltiples IDTRA; seleccione la relación individual mediante el flujo autorizado.')
  const result = await operationsApi.linkQuote(target.id, rateId, target.version, true, expectedPrevious || undefined)
  if (result.status === 'ACCEPTED') return result
  for (let attempt = 0; attempt < 10; attempt++) {
    if (attempt) await new Promise<void>(resolve => setTimeout(resolve, 2000))
    const rate = await PricingService.getRate(rateId)
    if (historicalIdtra(rate.idtraNumber).toUpperCase() === target.idtra.trim().toUpperCase()) return result
  }
  throw new Error('El vínculo está en proceso o no fue confirmado. Verifique la QUO y reintente sin crear otro trámite.')
}

// A selected candidate is only local until the QUO is saved. The server owns
// tenant/customer/modality validation and the durable reservation.
export function usePricingIdtraLookup(context: () => { accountId?: string | null; modality?: string | null; allowed: boolean; previousIdtra?: string | null }) {
  const auth = useAuthStore()
  const search = ref('')
  const candidates = ref<Candidate[]>([])
  const selection = ref('')
  const busy = ref(false)
  const error = ref('')
  const key = computed(() => {
    const value = context()
    return JSON.stringify([value.accountId, value.modality, value.allowed, value.previousIdtra])
  })
  const allowed = computed(() => {
    const value = context()
    return value.allowed && !!value.accountId && !!value.modality && !historicalIdtra(value.previousIdtra).includes(',')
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
  async function lookup() {
    const value = context()
    if (!allowed.value || busy.value || !search.value.trim() || !value.accountId || !value.modality) return
    const request = ++generation
    busy.value = true; clear(); candidates.value = []
    try {
      const rows = await operationsApi.pricingIdtraCandidates(value.accountId, value.modality, search.value.trim())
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
