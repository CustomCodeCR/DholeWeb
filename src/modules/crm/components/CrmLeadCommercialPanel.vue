<script setup lang="ts">
import { toastText, useToastStore } from '@/core/stores/toastStore'
import { normalizeToastError } from '@/core/api/toastError'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/core/stores/authStore'
import CrmCatalogPicker from './CrmCatalogPicker.vue'
import CrmLegacyQuoteManager from './CrmLegacyQuoteManager.vue'
import { fetchClient } from '@/core/api/fetchConfig'
import CrmAccountQuotesDashboard from './CrmAccountQuotesDashboard.vue'
import { commercialRateStatusLabel } from '@/modules/pricing/utils/pricingFormat'
import { crmError, crmPath, crmRequest, crmUuid, type CrmPage, type CrmRow } from '../services/crmApi'
import { useCrmDraftAutosave } from '../utils/crmDraftAutosave'

const props = defineProps<{ lead: CrmRow; sellerName?: string; view?: 'analysis' | 'quotes' | 'history' }>()
const auth = useAuthStore()
const { locale } = useI18n()
const can = (scope: string) => auth.hasScope(scope)
const canReadAnalyses = computed(() => can('crm.analysis.read'))
const canManageAnalyses = computed(() => can('crm.analysis.manage'))
const canReadQuotes = computed(() => can('crm.quote.read'))
const canReadOpportunities = computed(() => can('crm.opportunity.read') || can('crm.opportunity.read-all'))
const canManageHistoricalQuoteLinks = computed(() =>
  ['SuperAdmin', 'SuperAdministrador', 'SuperUsuario', 'SuperUser'].some(role => auth.hasRole(role)))
const canLinkQuotes = computed(() => can('crm.quote.link') && can('crm.opportunity.update'))
const canCreateOpportunity = computed(() => can('crm.opportunity.create'))

const analyses = ref<CrmRow[]>([])
const selectedAnalysisId = ref('')
const analysisRoutes = ref<CrmRow[]>([])
const historyRoutes = ref<Array<{ route: CrmRow; analysis: CrmRow }>>([])
const historyLoading = ref(false)
const quotes = ref<CrmRow[]>([])
const quotedRoutes = ref<CrmRow[]>([])
const quotedRoutesLoading = ref(false)
const quotedRoutesTruncated = ref(false)
const legacyQuoteLinksExpanded = ref(false)
const quoteTotal = ref(0)
const quotePage = ref(1)
const quoteRefreshKey = ref(0)
const opportunities = ref<CrmRow[]>([])
const opportunityId = ref('')
const busy = ref(false)
const error = ref('')
const success = ref('')
const loadError = ref('')
const quoteError = ref('')
const analysisLoading = ref(false)
const quotesLoading = ref(false)
const newMarket = ref('')
const newObservations = ref('')
const newVolume = ref('')
const newVolumeUnit = ref('TEU')
const requiresCustoms = ref(false)
const routeDraft = reactive({
  polCode: '', poeCode: '', podCode: '',
  originCountryCode: '', destinationCountryCode: '', frequencyPerMonth: '', notes: '',
})
const opportunityTitle = ref('')
const opportunityCurrency = ref('USD')
const quoteId = ref('')
const requestId = ref('')
const analysisAutosave = useCrmDraftAutosave({
  scope: () => 'lead-commercial:' + props.lead.id + ':analysis',
  capture: () => ({ market: newMarket.value, observations: newObservations.value,
    volume: newVolume.value, unit: newVolumeUnit.value, customs: requiresCustoms.value }),
  apply: (snapshot) => {
    newMarket.value = snapshot.market; newObservations.value = snapshot.observations
    newVolume.value = snapshot.volume; newVolumeUnit.value = snapshot.unit
    requiresCustoms.value = snapshot.customs
  },
})
const routeAutosave = useCrmDraftAutosave({
  scope: () => 'lead-commercial:' + props.lead.id + ':route',
  capture: () => ({ analysisId: selectedAnalysisId.value, route: { ...routeDraft } }),
  apply: (snapshot) => {
    selectedAnalysisId.value = snapshot.analysisId
    Object.assign(routeDraft, snapshot.route)
  },
})
const opportunityAutosave = useCrmDraftAutosave({
  scope: () => 'lead-commercial:' + props.lead.id + ':opportunity',
  capture: () => ({ title: opportunityTitle.value, currency: opportunityCurrency.value }),
  apply: (snapshot) => {
    opportunityTitle.value = snapshot.title; opportunityCurrency.value = snapshot.currency
  },
})
const quoteAutosave = useCrmDraftAutosave({
  scope: () => 'lead-commercial:' + props.lead.id + ':quote',
  capture: () => ({ opportunityId: opportunityId.value, quoteId: quoteId.value, requestId: requestId.value }),
  apply: (snapshot) => {
    opportunityId.value = snapshot.opportunityId
    quoteId.value = snapshot.quoteId; requestId.value = snapshot.requestId
  },
})
function stopCommercialDrafts() {
  analysisAutosave.stop(); routeAutosave.stop()
  opportunityAutosave.stop(); quoteAutosave.stop()
}
function beginCommercialDrafts() {
  analysisAutosave.begin(); routeAutosave.begin()
  opportunityAutosave.begin(); quoteAutosave.begin()
}
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
let analysisGeneration = 0
let routesGeneration = 0
let quoteGeneration = 0
let opportunitiesGeneration = 0
const chosenAnalysis = computed(() => analyses.value.find(x => String(x.id) === selectedAnalysisId.value))
const selectedOpportunity = computed(() => opportunities.value.find(x => String(x.id) === opportunityId.value))
const quotePages = computed(() => Math.max(1, Math.ceil(quoteTotal.value / 25)))
const quoteRouteSummary = computed(() => {
  const groups = new Map<string, { pol: string; poe: string; pod: string; count: number; quoteId: string }>()
  for (const quote of quotedRoutes.value) {
    const pol = String(quote.polName || '').trim()
    const poe = String(quote.poeName || '').trim()
    const pod = String(quote.podName || '').trim()
    if (!pol && !poe && !pod) continue
    const key = [pol.toUpperCase(), poe.toUpperCase(), pod.toUpperCase()].join('|')
    const previous = groups.get(key)
    if (previous) previous.count++
    else groups.set(key, { pol, poe, pod, count: 1, quoteId: String(quote.pricingQuoteId || '') })
  }
  return [...groups.values()].sort((a, b) => b.count - a.count)
})
function refreshQuotesAfterLink() {
  quotePage.value = 1
  quoteRefreshKey.value++
  void loadQuotes()
  void loadQuotedRoutes()
}
const quoteLink = (id: unknown) => '/pricing/rates?rateId=' + encodeURIComponent(String(id || ''))

const toast = useToastStore()

async function loadAnalyses() {
  const generation = ++analysisGeneration
  const leadId = String(props.lead.id)
  if (!canReadAnalyses.value) return
  analysisLoading.value = true
  loadError.value = ''
  try {
    const result = await crmRequest<CrmPage>(crmPath('analyses') +
      '?leadId=' + encodeURIComponent(leadId) + '&page=1&pageSize=100')
    if (generation !== analysisGeneration || leadId !== props.lead.id) return
    analyses.value = result.items ?? []
    if (!analyses.value.some(x => String(x.id) === selectedAnalysisId.value))
      selectedAnalysisId.value = String(analyses.value[0]?.id ?? '')
    if (props.view === 'history') await loadHistoryRoutes(analyses.value, generation)
    else if (selectedAnalysisId.value) await loadRoutes(selectedAnalysisId.value)
    else analysisRoutes.value = []
  } catch (cause) {
    if (generation === analysisGeneration) loadError.value = crmError(cause)
  } finally {
    if (generation === analysisGeneration) analysisLoading.value = false
  }
}
async function loadHistoryRoutes(list: CrmRow[], generation: number) {
  historyLoading.value = true
  historyRoutes.value = []
  try {
    const results = await Promise.all(list.map(async analysis => ({
      analysis,
      routes: await crmRequest<CrmRow[]>(crmPath('analyses', String(analysis.id), 'routes')),
    })))
    if (generation !== analysisGeneration) return
    historyRoutes.value = results.flatMap(({ analysis, routes }) =>
      routes.map(route => ({ analysis, route })))
  } catch (cause) {
    if (generation === analysisGeneration) loadError.value = crmError(cause)
  } finally {
    if (generation === analysisGeneration) historyLoading.value = false
  }
}
async function loadRoutes(analysisId: string) {
  const generation = ++routesGeneration
  analysisRoutes.value = []
  if (!analysisId || !canReadAnalyses.value) return
  try {
    const result = await crmRequest<CrmRow[]>(crmPath('analyses', analysisId, 'routes'))
    if (generation !== routesGeneration || analysisId !== selectedAnalysisId.value) return
    analysisRoutes.value = result
  } catch (cause) {
    if (generation === routesGeneration) loadError.value = crmError(cause)
  }
}
async function loadQuotes() {
  const generation = ++quoteGeneration
  const leadId = String(props.lead.id)
  if (!canReadQuotes.value) return
  quotesLoading.value = true
  quoteError.value = ''
  try {
    // Pricing RateHeaders use ClientLeadId; CRM opportunity links alone omit
    // historic QUO and quotations created without a CRM opportunity.
    const result = await fetchClient<CrmPage>(
      '/api/pricing/rates/crm-lead/' + encodeURIComponent(leadId) +
      '?page=' + quotePage.value + '&pageSize=25', { method: 'GET' })
    if (generation !== quoteGeneration || leadId !== String(props.lead.id)) return
    quotes.value = result.items ?? []
    quoteTotal.value = result.total ?? 0
  } catch (cause) {
    if (generation === quoteGeneration) quoteError.value = crmError(cause)
  } finally {
    if (generation === quoteGeneration) quotesLoading.value = false
  }
}
async function loadQuotedRoutes() {
  const leadId = String(props.lead.id)
  quotedRoutesLoading.value = true
  quotedRoutes.value = []
  quotedRoutesTruncated.value = false
  try {
    const result = await fetchClient<CrmPage>(
      '/api/pricing/rates/crm-lead/' + encodeURIComponent(leadId) +
      '?page=1&pageSize=100', { method: 'GET' })
    if (leadId !== String(props.lead.id)) return
    quotedRoutes.value = result.items ?? []
    quotedRoutesTruncated.value = result.total > 100
  } catch (cause) {
    if (leadId === String(props.lead.id)) quoteError.value = crmError(cause)
  } finally {
    if (leadId === String(props.lead.id)) quotedRoutesLoading.value = false
  }
}
async function loadOpportunities() {
  const generation = ++opportunitiesGeneration
  const leadId = String(props.lead.id)
  if (!canReadQuotes.value || !canReadOpportunities.value) return
  try {
    const list = await crmRequest<CrmRow[]>(crmPath('leads', leadId, 'opportunities'))
    if (generation !== opportunitiesGeneration || leadId !== props.lead.id) return
    opportunities.value = list
    if (!list.some(x => x.id === opportunityId.value))
      opportunityId.value = String(list[0]?.id ?? '')
  } catch (cause) {
    if (generation === opportunitiesGeneration) quoteError.value = crmError(cause)
  }
}
function resetAndLoad() {
  stopCommercialDrafts()
  newMarket.value = ''; newObservations.value = ''; newVolume.value = ''; newVolumeUnit.value = 'TEU'
  requiresCustoms.value = false
  Object.assign(routeDraft, { polCode: '', poeCode: '', podCode: '', originCountryCode: '',
    destinationCountryCode: '', frequencyPerMonth: '', notes: '' })
  opportunityTitle.value = ''; opportunityCurrency.value = 'USD'
  quoteId.value = ''; requestId.value = ''
  ++analysisGeneration; ++routesGeneration; ++quoteGeneration; ++opportunitiesGeneration
  analyses.value = []; selectedAnalysisId.value = ''; analysisRoutes.value = []; historyRoutes.value = []
  quotes.value = []; quoteTotal.value = 0; quotePage.value = 1
  quotedRoutes.value = []; quotedRoutesTruncated.value = false
  opportunities.value = []; opportunityId.value = ''
  loadError.value = ''; quoteError.value = ''; error.value = ''; success.value = ''
  void Promise.all([
    ...(props.view !== 'quotes' ? [loadAnalyses(), loadQuotedRoutes()] : []),
    ...(props.view === 'quotes' ? [loadQuotes(), ...(canReadOpportunities.value ? [loadOpportunities()] : [])] : []),
  ]).then(() => beginCommercialDrafts())
}
watch(() => props.lead.id, resetAndLoad, { immediate: true })
watch(selectedAnalysisId, value => { if (props.view === 'analysis') void loadRoutes(value) })

async function createAnalysis() {
  if (!canManageAnalyses.value || busy.value) return
  if (!newMarket.value) { error.value = 'Seleccioná el mercado desde Config.'; return }
  busy.value = true; error.value = ''; success.value = ''
  try {
    const created = await crmRequest<CrmRow>(crmPath('analyses'), 'POST', {
      accountId: null, leadId: props.lead.id, opportunityId: null, ownerUserId: null,
      marketCode: newMarket.value, customsNationalizationRequired: requiresCustoms.value,
      observations: newObservations.value.trim() || null,
      estimatedMonthlyVolume: newVolume.value ? Number(newVolume.value) : null,
      volumeUnit: newVolume.value ? newVolumeUnit.value : null,
    }, crmUuid())
    analysisAutosave.commit()
    selectedAnalysisId.value = String(created.id)
    newMarket.value = ''; newObservations.value = ''; newVolume.value = ''
    await loadAnalyses()
    analysisAutosave.begin()
    success.value = toastText('actions.crmLeadAnalysisCreated')
    toast.success(success.value)
  } catch (cause) { error.value = normalizeToastError(cause, toastText('actions.crmLeadAnalysisFailed')).message; toast.backendError(cause, undefined, toastText('actions.crmLeadAnalysisFailed')) }
  finally { busy.value = false }
}
async function addRoute() {
  if (!canManageAnalyses.value || busy.value || !selectedAnalysisId.value) return
  if (![routeDraft.polCode, routeDraft.poeCode, routeDraft.podCode,
        routeDraft.originCountryCode, routeDraft.destinationCountryCode].some(Boolean)) {
    error.value = 'Seleccioná al menos un puerto o país para registrar la ruta.'
    return
  }
  busy.value = true; error.value = ''; success.value = ''
  try {
    await crmRequest(crmPath('analyses', selectedAnalysisId.value, 'routes'), 'POST', {
      polCode: routeDraft.polCode || null, poeCode: routeDraft.poeCode || null,
      podCode: routeDraft.podCode || null,
      originCountryCode: routeDraft.originCountryCode || null,
      destinationCountryCode: routeDraft.destinationCountryCode || null,
      frequencyPerMonth: routeDraft.frequencyPerMonth ? Number(routeDraft.frequencyPerMonth) : null,
      notes: routeDraft.notes.trim() || null,
    }, crmUuid())
    routeAutosave.commit()
    Object.assign(routeDraft, { polCode: '', poeCode: '', podCode: '',
      originCountryCode: '', destinationCountryCode: '', frequencyPerMonth: '', notes: '' })
    await loadRoutes(selectedAnalysisId.value)
    routeAutosave.begin()
    success.value = toastText('actions.crmLeadRouteLinked')
    toast.success(success.value)
  } catch (cause) { error.value = normalizeToastError(cause, toastText('actions.crmLeadRouteFailed')).message; toast.backendError(cause, undefined, toastText('actions.crmLeadRouteFailed')) }
  finally { busy.value = false }
}
async function createOpportunity() {
  if (!canCreateOpportunity.value || busy.value || !opportunityTitle.value.trim()) return
  if (!opportunityCurrency.value) { error.value = 'Seleccioná la moneda de Config.'; return }
  busy.value = true; error.value = ''; success.value = ''
  try {
    const created = await crmRequest<CrmRow>(crmPath('opportunities'), 'POST', {
      accountId: null, leadId: props.lead.id, title: opportunityTitle.value.trim(),
      executiveUserId: null, pipelineId: null, stageId: null,
      amountEstimated: 0, currencyCode: opportunityCurrency.value,
      expectedCloseAt: null, description: null,
    }, crmUuid())
    opportunityAutosave.commit()
    opportunityId.value = String(created.id)
    opportunityTitle.value = ''
    await loadOpportunities()
    opportunityAutosave.begin()
    success.value = toastText('actions.crmLeadOpportunityCreated')
    toast.success(success.value)
  } catch (cause) { error.value = normalizeToastError(cause, toastText('actions.crmLeadOpportunityFailed')).message; toast.backendError(cause, undefined, toastText('actions.crmLeadOpportunityFailed')) }
  finally { busy.value = false }
}
async function linkQuote() {
  if (!canLinkQuotes.value || busy.value) return
  if (!opportunityId.value) { error.value = 'Primero seleccioná o creá una oportunidad.'; return }
  if (!uuidPattern.test(quoteId.value) || (requestId.value && !uuidPattern.test(requestId.value))) {
    error.value = 'Ingresá un UUID válido de la cotización de Pricing y, si corresponde, de su solicitud.'
    return
  }
  busy.value = true; error.value = ''; success.value = ''
  try {
    await crmRequest(crmPath('opportunities', opportunityId.value, 'quotes'), 'POST', {
      pricingQuoteId: quoteId.value,
      pricingRequestId: requestId.value || null,
    }, crmUuid())
    quoteAutosave.commit()
    quoteId.value = ''; requestId.value = ''
    quotePage.value = 1
    refreshQuotesAfterLink()
    quoteAutosave.begin()
    success.value = toastText('actions.crmLeadQuoteLinked')
    toast.success(success.value)
  } catch (cause) { error.value = normalizeToastError(cause, toastText('actions.crmLeadQuoteLinkFailed')).message; toast.backendError(cause, undefined, toastText('actions.crmLeadQuoteLinkFailed')) }
  finally { busy.value = false }
}
function quotePageChange(delta: number) {
  const next = quotePage.value + delta
  if (next < 1 || next > quotePages.value) return
  quotePage.value = next
  void loadQuotes()
}
</script>

<template>
  <section v-if="props.view !== 'quotes' && props.view !== 'history' && canReadAnalyses" class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5 space-y-4" data-crm-lead-analyses>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-base font-extrabold">Análisis comercial del prospecto</h2>
        <p class="text-xs text-[var(--dh-text-muted)]">Registrá mercados, volumen previsto y rutas POL / POE / POD antes de convertirlo en cliente.</p>
      </div>
      <span class="text-xs text-[var(--dh-text-muted)]">{{ analyses.length }} análisis</span>
    </div>
    <p v-if="analysisAutosave.status.value !== 'idle' || routeAutosave.status.value !== 'idle'" role="status" class="text-xs text-[var(--dh-text-muted)]">Autoguardado de análisis y rutas activo. Los borradores se recuperan al volver a este prospecto.</p>
    <p v-if="loadError" role="alert" class="text-sm text-red-500">{{ loadError }}</p>
    <p v-if="analysisLoading" class="text-xs text-[var(--dh-text-muted)]">Cargando análisis…</p>
    <form v-if="canManageAnalyses" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" @submit.prevent="createAnalysis">
      <CrmCatalogPicker v-model="newMarket" label="Mercado (Config) *" catalog-group-slug="crm-markets" value-kind="code" />
      <label class="crm-lead-field">Volumen mensual previsto
        <input v-model="newVolume" class="crm-lead-input" type="number" min="0" step="any" />
      </label>
      <label class="crm-lead-field">Unidad
        <select v-model="newVolumeUnit" class="crm-lead-input">
          <option v-for="unit in ['TEU','CBM','CFT','KG','LB']" :key="unit">{{ unit }}</option>
        </select>
      </label>
      <label class="flex items-center gap-2 text-xs font-semibold text-[var(--dh-text)]">
        <input v-model="requiresCustoms" type="checkbox" /> Requiere nacionalización
      </label>
      <label class="crm-lead-field sm:col-span-2 xl:col-span-3">Observaciones
        <textarea v-model="newObservations" rows="2" class="crm-lead-input" />
      </label>
      <button class="crm-lead-action self-end" type="submit" :disabled="busy || !newMarket">Agregar análisis</button>
    </form>
    <div v-if="canReadQuotes" class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-shell)] p-4 space-y-3" data-crm-lead-pricing-analysis>
      <h3 class="text-sm font-extrabold">Rutas cotizadas en Pricing</h3>
      <p class="text-xs text-[var(--dh-text-muted)]">Estas rutas se alimentan automáticamente de QUO vinculadas por ID al prospecto, sin registro manual ni coincidencia de nombres.</p>
      <p v-if="quotedRoutesLoading" class="text-xs text-[var(--dh-text-muted)]">Consultando rutas de cotizaciones…</p>
      <p v-else-if="!quoteRouteSummary.length" class="text-sm text-[var(--dh-text-muted)]">Sin rutas cotizadas vinculadas a este prospecto.</p>
      <div v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <RouterLink v-for="route in quoteRouteSummary" :key="[route.pol,route.poe,route.pod].join('|')"
          :to="quoteLink(route.quoteId)"
          class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 hover:border-[var(--dh-primary)]">
          <p class="text-sm font-bold">{{ route.pol || 'Origen pendiente' }} → {{ route.poe || 'Entrada pendiente' }} → {{ route.pod || 'Destino pendiente' }}</p>
          <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ route.count }} QUO vinculada(s) · Abrir tarifa</p>
        </RouterLink>
      </div>
      <p v-if="quotedRoutesTruncated" class="text-xs text-amber-600">Se muestran rutas de las últimas 100 QUO; consultá la pestaña Cotizaciones para revisar las demás.</p>
    </div>
    <p v-if="!analyses.length && !analysisLoading" class="text-sm text-[var(--dh-text-muted)]">Sin análisis comercial registrado manualmente.</p>
    <template v-if="analyses.length">
      <label class="crm-lead-field max-w-xl">Análisis registrado
        <select v-model="selectedAnalysisId" class="crm-lead-input">
          <option v-for="analysis in analyses" :key="String(analysis.id)" :value="String(analysis.id)">
            {{ String(analysis.marketCode || 'Mercado') }} · {{ String(analysis.estimatedMonthlyVolume ?? '—') }} {{ String(analysis.volumeUnit || '') }}
          </option>
        </select>
      </label>
      <p v-if="chosenAnalysis?.observations" class="whitespace-pre-wrap text-sm">{{ chosenAnalysis.observations }}</p>
      <div class="space-y-2">
        <h3 class="text-sm font-bold">Rutas de este análisis ({{ analysisRoutes.length }})</h3>
        <p v-if="!analysisRoutes.length" class="text-sm text-[var(--dh-text-muted)]">Aún no se han añadido rutas.</p>
        <div v-for="route in analysisRoutes" :key="String(route.id)" class="rounded-xl border border-[var(--dh-border)] p-3 text-sm">
          <strong>{{ String(route.polCode || 'POL —') }} → {{ String(route.poeCode || 'POE —') }} → {{ String(route.podCode || 'POD —') }}</strong>
          <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ String(route.originCountryCode || 'Origen —') }} · {{ String(route.destinationCountryCode || 'Destino —') }} · {{ String(route.frequencyPerMonth ?? '—') }} movimientos/mes</p>
          <p v-if="route.notes" class="mt-1 whitespace-pre-wrap text-xs">{{ route.notes }}</p>
        </div>
      </div>
      <form v-if="canManageAnalyses" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" @submit.prevent="addRoute">
        <CrmCatalogPicker v-model="routeDraft.polCode" label="POL · Puerto origen" catalog-group-slug="pol" value-kind="code" />
        <CrmCatalogPicker v-model="routeDraft.poeCode" label="POE · Puerto entrada" catalog-group-slug="poe" value-kind="code" />
        <CrmCatalogPicker v-model="routeDraft.podCode" label="POD · Puerto destino" catalog-group-slug="pod" value-kind="code" />
        <CrmCatalogPicker v-model="routeDraft.originCountryCode" label="País origen" catalog-group-slug="countries" value-kind="code" />
        <CrmCatalogPicker v-model="routeDraft.destinationCountryCode" label="País destino" catalog-group-slug="countries" value-kind="code" />
        <label class="crm-lead-field">Movimientos por mes
          <input v-model="routeDraft.frequencyPerMonth" class="crm-lead-input" type="number" min="0" step="any" />
        </label>
        <label class="crm-lead-field sm:col-span-2">Notas de la ruta
          <textarea v-model="routeDraft.notes" rows="2" class="crm-lead-input" />
        </label>
        <button type="submit" class="crm-lead-action self-end" :disabled="busy">Añadir ruta</button>
      </form>
    </template>
  </section>

  <section v-if="props.view === 'history' && canReadAnalyses"
    class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5 space-y-4"
    data-crm-lead-route-history>
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 class="text-base font-extrabold">Historial de rutas del prospecto</h2>
        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Rutas registradas en los análisis comerciales de este prospecto, sin confundirlas con trayectos de cotizaciones o visitas.</p>
      </div>
      <span class="text-xs text-[var(--dh-text-muted)]">{{ historyRoutes.length }} rutas registradas</span>
    </div>
    <p v-if="loadError" role="alert" class="text-sm text-red-500">{{ loadError }}</p>
    <p v-if="analysisLoading || historyLoading" class="text-sm text-[var(--dh-text-muted)]">Consultando rutas…</p>
    <p v-if="!historyRoutes.length && !analysisLoading && !historyLoading" class="text-sm text-[var(--dh-text-muted)]">Todavía no hay rutas documentadas en los análisis del prospecto.</p>
    <div v-if="canReadQuotes" class="space-y-2 rounded-xl border border-[var(--dh-border)] p-3">
      <h3 class="text-sm font-bold">Historial de rutas en cotizaciones de Pricing</h3>
      <p v-if="quotedRoutesLoading" class="text-xs text-[var(--dh-text-muted)]">Cargando QUO…</p>
      <p v-else-if="!quotedRoutes.length" class="text-xs text-[var(--dh-text-muted)]">No hay rutas documentadas por cotizaciones.</p>
      <div v-for="quote in quotedRoutes" :key="String(quote.pricingQuoteId)"
        class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dh-border)] py-2 last:border-0">
        <div class="min-w-0">
          <p class="text-sm font-semibold">{{ String(quote.polName || 'Origen por definir') }} → {{ String(quote.poeName || 'Entrada por definir') }} → {{ String(quote.podName || 'Destino por definir') }}</p>
          <p class="text-xs text-[var(--dh-text-muted)]">{{ String(quote.quoteNumberSnapshot || 'QUO') }} · {{ commercialRateStatusLabel(quote.commercialStatusSnapshot, locale) }}</p>
        </div>
        <RouterLink :to="quoteLink(quote.pricingQuoteId)" class="text-xs font-bold text-[var(--dh-primary)] hover:underline">Abrir tarifa</RouterLink>
      </div>
      <p v-if="quotedRoutesTruncated" class="text-xs text-amber-600">Se muestran hasta 100 QUO recientes; el historial completo está paginado en Cotizaciones.</p>
    </div>
    <div v-if="historyRoutes.length" class="grid gap-3 md:grid-cols-2">
      <article v-for="item in historyRoutes" :key="String(item.analysis.id) + ':' + String(item.route.id)"
        class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-shell)] p-4">
        <p class="text-sm font-bold">
          {{ String(item.route.polName || item.route.polCode || 'Origen por definir') }}
          → {{ String(item.route.poeName || item.route.poeCode || 'Puerto de entrada por definir') }}
          → {{ String(item.route.podName || item.route.podCode || 'Destino por definir') }}
        </p>
        <p class="mt-2 text-xs text-[var(--dh-text-muted)]">
          Mercado: {{ String(item.analysis.marketCode || 'No definido') }}
          · {{ String(item.route.frequencyPerMonth ?? '—') }} movimientos/mes
        </p>
        <p v-if="item.route.notes" class="mt-2 whitespace-pre-wrap text-xs">{{ item.route.notes }}</p>
      </article>
    </div>
  </section>

  <section v-if="props.view !== 'analysis' && props.view !== 'history' && canReadQuotes" class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5 space-y-4" data-crm-lead-quotes>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-base font-extrabold">Cotizaciones del prospecto</h2>
        <p class="text-xs text-[var(--dh-text-muted)]">Todas las QUO asociadas directamente por ID a este prospecto en Pricing, incluso sin oportunidades CRM.</p>
      </div>
      <span class="text-xs text-[var(--dh-text-muted)]">{{ quoteTotal }} cotizaciones</span>
    </div>
    <CrmAccountQuotesDashboard :lead-id="String(lead.id)" :refresh-key="quoteRefreshKey" />
    <p v-if="quoteError" role="alert" class="text-sm text-red-500">{{ quoteError }}</p>
    <p v-if="quotesLoading" class="text-xs text-[var(--dh-text-muted)]">Cargando cotizaciones…</p>
    <p v-if="!quotes.length && !quotesLoading" class="text-sm text-[var(--dh-text-muted)]">No hay QUO vinculadas por ID. Si existen tarifas históricas sin asignar, un superadministrador puede vincularlas en la sección inferior.</p>
    <div v-for="quote in quotes" :key="String(quote.pricingQuoteId)" class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dh-border)] p-3">
      <div class="min-w-0">
        <RouterLink :to="quoteLink(quote.pricingQuoteId)" class="text-sm font-bold text-[var(--dh-primary)] hover:underline">{{ String(quote.quoteNumberSnapshot || 'Cotización') }}</RouterLink>
        <p class="text-xs text-[var(--dh-text-muted)]">{{ commercialRateStatusLabel(quote.commercialStatusSnapshot, locale) }} · {{ quote.shipmentModeSnapshot }}</p>
        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ String(quote.polName || 'Origen por definir') }} → {{ String(quote.poeName || 'Entrada por definir') }} → {{ String(quote.podName || 'Destino por definir') }}</p>
        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ String(quote.clientName || lead.name || 'Prospecto') }} · Ejecutivo: {{ String(quote.executiveName || 'No disponible') }}</p>
      </div>
    </div>
    <div v-if="quoteTotal > 25" class="flex items-center justify-end gap-3 text-xs">
      <button type="button" class="crm-lead-action" :disabled="quotePage <= 1" @click="quotePageChange(-1)">Anterior</button>
      <span>{{ quotePage }} / {{ quotePages }}</span>
      <button type="button" class="crm-lead-action" :disabled="quotePage >= quotePages" @click="quotePageChange(1)">Siguiente</button>
    </div>
    <details v-if="canManageHistoricalQuoteLinks" class="space-y-3 border-t border-[var(--dh-border)] pt-4"
      :open="legacyQuoteLinksExpanded" @toggle="legacyQuoteLinksExpanded = ($event.target as HTMLDetailsElement).open">
      <summary class="cursor-pointer text-sm font-bold text-[var(--dh-primary)]">Vincular QUO históricas · Superadministración</summary>
      <CrmLegacyQuoteManager v-if="legacyQuoteLinksExpanded" :lead-id="String(lead.id)"
        :client-name="String(lead.companyName || lead.name || '')"
        :executive-name="sellerName || String(lead.executiveName || '')" view="quotes"
        @changed="refreshQuotesAfterLink" />
    </details>
    <div v-if="(canLinkQuotes || canCreateOpportunity) && canReadOpportunities" class="space-y-3 border-t border-[var(--dh-border)] pt-4">
      <h3 class="text-sm font-bold">Gestionar oportunidades CRM (opcional)</h3>
      <p class="text-xs text-[var(--dh-text-muted)]">Las QUO se muestran desde Pricing sin necesidad de oportunidad. Esta sección solo crea vínculos adicionales para el seguimiento comercial.</p>
      <form v-if="canCreateOpportunity" class="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]" @submit.prevent="createOpportunity">
        <label class="crm-lead-field">Nueva oportunidad
          <input v-model="opportunityTitle" class="crm-lead-input" required maxlength="250" placeholder="Nombre de la oportunidad" />
        </label>
        <CrmCatalogPicker v-model="opportunityCurrency" label="Moneda" catalog-group-slug="currencies" value-kind="value" />
        <button class="crm-lead-action self-end" type="submit" :disabled="busy || !opportunityTitle.trim()">Crear oportunidad</button>
      </form>
      <form v-if="canLinkQuotes" class="grid gap-3 sm:grid-cols-2" @submit.prevent="linkQuote">
        <label class="crm-lead-field sm:col-span-2">Oportunidad a la que se vincula la cotización
          <select v-model="opportunityId" class="crm-lead-input" required>
            <option value="">Seleccionar oportunidad</option>
            <option v-for="opportunity in opportunities" :key="String(opportunity.id)" :value="String(opportunity.id)">
              {{ String(opportunity.title || opportunity.id) }}
            </option>
          </select>
        </label>
        <label class="crm-lead-field">UUID de cotización de Pricing
          <input v-model.trim="quoteId" class="crm-lead-input" required placeholder="ID de la QUO" />
        </label>
        <label class="crm-lead-field">UUID de solicitud de Pricing (opcional)
          <input v-model.trim="requestId" class="crm-lead-input" placeholder="ID de solicitud" />
        </label>
        <p class="text-xs text-[var(--dh-text-muted)] sm:col-span-2">
          La cotización debe existir en Pricing. CRM valida la cotización y los permisos comerciales antes de vincularla.
          {{ selectedOpportunity ? 'Oportunidad seleccionada: ' + String(selectedOpportunity.title) : '' }}
        </p>
        <button type="submit" class="crm-lead-action justify-self-start sm:col-span-2" :disabled="busy || !opportunityId || !quoteId">Vincular cotización</button>
      </form>
    </div>
  </section>
  <p v-if="error" role="alert" class="text-sm text-red-500">{{ error }}</p>
  <p v-if="success" role="status" class="text-sm text-emerald-600">{{ success }}</p>
</template>

<style scoped>
.crm-lead-field{display:flex;flex-direction:column;gap:.45rem;font-size:.78rem;font-weight:700;color:var(--dh-text-muted)}
.crm-lead-input{min-width:0;width:100%;min-height:42px;background:var(--dh-input);color:var(--dh-text);border:1px solid var(--dh-border);border-radius:.75rem;padding:.6rem;font-size:.9rem;font-weight:500}
.crm-lead-action{border:1px solid var(--dh-border);border-radius:.75rem;padding:.65rem .95rem;font-size:.82rem;font-weight:700;min-height:42px;color:var(--dh-text)}
.crm-lead-action:disabled{opacity:.45}
</style>
