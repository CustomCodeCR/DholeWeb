import type { Plugin } from 'vite'

// Merchant/Naviera belongs to pricing-provider decisions, not cargo conditions.
const WIZARD_PATH = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'
const MARKER = '// dhole-haulage-choice-screen6-20261008'

const HELPERS = `// dhole-haulage-choice-screen6-20261008
import { inlandFullRateUnits } from '@/modules/pricing/utils/pricingHaulageCosts'

type DholeHaulageChoice = 'merchant' | 'carrier'

const dholeHaulageVisible = computed(() =>
  ['Maritime', 'Multimodal'].includes(String(form.modality))
  && shipmentModeForApi.value === 'Fcl'
  && !props.sellerRequestMode,
)
const dholeHaulagePending = ref(false)
const dholeHaulageLoadedContext = ref('')
let dholeHaulageRequestVersion = 0

// The Screen 7 Optional selector validates route/provider/port associations,
// but applicableConfiguredCosts() also enforces the pricing-band resolver.
// An Optional with a valid CostId (including Balboa -> Colon Free Zone Merchant)
// must not vanish from Screen 6 just because its amount is resolved later.
const dholeHaulageScreen7OptionCosts = ref<CostSelectDto[]>([])
const dholeHaulageScreen7OptionContext = ref('')
// Each provider alternative retains its own P6 optional catalogue until P7.
const dholeHaulageOptionsByContext = ref<Record<string, CostSelectDto[]>>({})
const dholeHaulageContextCosts = computed(() => {
  const contextKey = currentCostContextKey()
  const fixedAndVariable = applicableConfiguredCosts().filter((cost) =>
    cost.isActive !== false && cost.costType !== 'Optional'
    && costResolvedByBackendContext(cost),
  )
  // Match the SAME eligible Optional options shown by Screen 7. Avoid the
  // second legacy applicability/price-band check from the fixed-charge builder.
  const optionalFromContext = costs.value.filter((cost) =>
    cost.isActive !== false && cost.costType === 'Optional'
    && costResolvedByBackendContext(cost)
    && finalOptionalMatchesCurrentContext(cost),
  )
  const optionalFromScreen7 = dholeHaulageScreen7OptionContext.value === contextKey
    ? dholeHaulageScreen7OptionCosts.value
    : []
  const savedOptions = step.value === 7 && !props.rateId
    ? (dholeHaulageOptionsByContext.value[contextKey] ?? []).filter(finalOptionalMatchesCurrentContext)
    : []
  return [...new Map(
    [...savedOptions, ...optionalFromScreen7, ...fixedAndVariable, ...optionalFromContext]
      .filter((cost) => cost.isActive !== false)
      .map((cost) => [cost.id, cost] as const),
  ).values()]
})

// The imported Maersk/MSC/etc. rate determines the REAL Panama POE.
 // An inland named for Rodman/Manzanillo cannot be selected for Balboa.
function dholeHaulageMatchesSelectedTerminal(cost: { name: string }) {
  const label = normalizeCatalogValue(String(cost.name ?? ''))
  const terminals = ['balboa', 'manzanillo', 'rodman', 'cristobal']
    .map((value) => ({ value, index: label.indexOf(value) }))
    .filter((item) => item.index >= 0)
    .sort((left, right) => left.index - right.index)
  if (!terminals.length) return true

  const poe = findById(catalogs.poe, costContextPoeId())
  const routeLabel = normalizeCatalogValue([
    poe?.code,
    poe ? displayValue(poe) : '',
    selectedImportRate.value?.poe,
  ].filter(Boolean).join(' '))

  // A generic "Multimodal vía Panamá" has no precise inland origin yet.
  return Boolean(routeLabel && routeLabel.includes(terminals[0].value))
}

// Solo los costos de tipo Optional pueden seleccionar el responsable del
// inland. "Cargos en destino Línea Naviera" (Fixed) nunca es Carrier Haulage.
function dholeHaulageOptionalAssociation(cost: {
  costType?: CostType | null
  costDetailType?: CostDetailType | null
  carrierId?: string | null
  carriers?: Array<{ id: string }> | null
  name: string
  notes?: string | null
  operationalConditions?: string[] | null
}): DholeHaulageChoice | null {
  if (isPanamaOverweightSupplement(cost)) return null
  const conditions = cost.operationalConditions ?? []
  const merchant = conditions.includes('MerchantHaulage')
  const carrier = conditions.includes('CarrierHaulage')
  // Contradictory conditions cannot select a transport provider.
  if (merchant && carrier) return null

  const name = normalizeCatalogValue(String(cost.name ?? ''))
  // International road freight is a separate leg, never a Merchant/Carrier
  // destination option. Otherwise sync can hide its historical RateDetail.
  if (!merchant && !carrier && /^(flete (?:terrestre internacional|internacional terrestre)|land freight)(?: |$)/.test(name)) return null
  const isInland = cost.costDetailType === 'InlandTransport'
    || ['inland', 'transporte interno', 'transporte terrestre', 'flete terrestre']
      .some((term) => name.includes(term))
  const explicitlyHaulage = merchant || carrier
    || name.includes('merchant haulage') || name.includes('carrier haulage')

  // A fixed/variable destination fee (e.g. Cargos Línea Naviera) is shared.
  // An actual inland can be priced as Fixed, Variable OR Optional in Config.
  if (cost.costType !== 'Optional' && !isInland && !explicitlyHaulage) return null
  if (merchant) return 'merchant'
  if (carrier) return 'carrier'
  if (name.includes('merchant')) return 'merchant'
  if (name.includes('carrier haulage') || (isInland && name.includes('naviera'))) return 'carrier'

  // Legacy carrier-linked InlandTransport has no explicit condition; a
  // non-carrier inland is Merchant Haulage (including agent/payee providers).
  // The actual route and destination are still checked by costs/select.
  const belongsToCarrier = Boolean(cost.carrierId)
    || (Array.isArray(cost.carriers) && cost.carriers.length > 0)
  if (isInland) return belongsToCarrier ? 'carrier' : 'merchant'

  // Legacy Gate optional charges complement Merchant, but never make a
  // Panama transport alternative available without an Inland charge.
  if (cost.costType === 'Optional' && name === 'gate') return 'merchant'
  return null
}

function dholeHaulageOtherConditionsMatch(cost: CostSelectDto) {
  return (cost.operationalConditions ?? [])
    .filter((condition) => condition !== 'MerchantHaulage' && condition !== 'CarrierHaulage')
    .every((condition) => operationalConditionSelected(condition))
}

function dholeHaulageCostsFor(mode: DholeHaulageChoice) {
  const rows = dholeHaulageContextCosts.value.filter((cost) =>
    dholeHaulageOptionalAssociation(cost) === mode
    && dholeHaulageOtherConditionsMatch(cost)
    && dholeHaulageMatchesSelectedTerminal(cost),
  )
  // Do not offer a Panama haulage alternative that has only a Gate/other
  // surcharge but no configured transport to/from the selected terminal.
  if (isMultimodalViaPanama(selectedDestination.value) && !rows.some((cost) => {
    const label = normalizeCatalogValue(cost.name)
    return cost.costDetailType === 'InlandTransport'
      || label.includes('inland')
      || label.includes('flete terrestre')
      || label.includes('transporte interno')
      || label.includes('transporte terrestre')
  })) return []
  return rows.filter(cost => dholeFullInlandQuantity(cost, rows) !== 0)
}

// Use the same quantity for P6 estimates, P7 included rows and saved totals.
// Historical quotes retain their established detail quantities.
function dholeFullInlandQuantity(cost: CostSelectDto, rows: readonly CostSelectDto[]) {
  if (shipmentModeForApi.value !== 'Fcl') return undefined
  return inlandFullRateUnits(cost, rows, quantityForChargeBasis('PerContainer'),
    fclOverweightUnitCount.value)
    ?? (cost.chargeBasis === 'PerContainer' && cost.operationalConditions?.includes('Overweight')
      ? fclOverweightUnitCount.value : undefined)
}

function dholeFullInlandLineQuantity(line: RateLine) {
  if ((props.rateId && !props.operationsReviewId) || shipmentModeForApi.value !== 'Fcl' || !line.costId
    || String(line.key ?? '').startsWith('fcl-inland:')) return undefined
  const cost = dholeHaulageContextCosts.value.find(item => item.id === line.costId)
  if (!cost || !dholeHaulageOptionalAssociation(cost)) return undefined
  const mode = dholeHaulageOptionalAssociation(cost)
  const rows = dholeHaulageContextCosts.value.filter(item =>
    dholeHaulageOptionalAssociation(item) === mode
    && dholeHaulageOtherConditionsMatch(item)
    && dholeHaulageMatchesSelectedTerminal(item))
  return dholeFullInlandQuantity(cost, rows)
}

const dholeMerchantCosts = computed(() => dholeHaulageCostsFor('merchant'))
const dholeCarrierCosts = computed(() => dholeHaulageCostsFor('carrier'))
const dholeMerchantAvailable = computed(() => dholeMerchantCosts.value.length > 0)
const dholeCarrierAvailable = computed(() => dholeCarrierCosts.value.length > 0)
const dholeCurrentChoice = computed<DholeHaulageChoice | null>(() =>
  form.merchantHaulage && dholeMerchantAvailable.value ? 'merchant'
  : form.carrierHaulage && dholeCarrierAvailable.value ? 'carrier'
  : null,
)
const dholeHaulageCurrency = computed<'USD' | 'CRC'>(() =>
  String(selectedCurrency.value?.code ?? '').trim().toUpperCase() === 'CRC' ? 'CRC' : 'USD',
)

function dholeHaulageConverted(value: number, currencyCode: string) {
  const source = String(currencyCode || '').trim().toUpperCase()
  if (source !== 'USD' && source !== 'CRC') return Number.NaN
  if (source !== dholeHaulageCurrency.value && number(exchangeRateSale.value) <= 0) {
    return Number.NaN
  }
  return convertUsdCrc(value, source, dholeHaulageCurrency.value)
}

function dholeEnsureSelectedHaulageLines() {
  if (props.viewOnly || !multiCarrierSelectionMode.value || step.value !== 7) return
  // Existing quotes reconcile historical details through the edit delta.
  if (props.rateId) return
  // Screen 6 and 7 must use the SAME eligible CostIds for the active route.
  // This also covers a configured Inland classified as delivery_destination
  // that the generic Incoterm line builder would otherwise omit.
  for (const cost of dholeSelectedHaulageCosts.value) {
    const price = resolvedConditionalCost(cost)
    if (!price) continue
    const existing = rateLines.value.find((line) => line.costId === cost.id)
    if (existing) {
      existing.included = true
      if (number(existing.costAmount) === 0 && number(existing.saleAmount) === 0
        && (number(price.costAmount) > 0 || number(price.saleAmount) > 0)) {
        existing.costAmount = number(price.costAmount)
        existing.saleAmount = number(price.saleAmount)
      }
      continue
    }
    rateLines.value.push({
      key: 'cost:' + cost.id,
      section: sectionForCost(cost),
      name: cost.name,
      costDetailType: cost.costDetailType,
      costType: cost.costType,
      chargeBasis: cost.chargeBasis ?? defaultChargeBasis(cost.costDetailType),
      costId: cost.id,
      contextLabel: costContextLabel(cost),
      notes: cost.notes?.trim() || null,
      serviceIds: cost.services?.map((service) => service.id) ?? [],
      currencyId: cost.currencyId,
      currencyName: cost.currencyName,
      currencyCode: cost.currencyCode,
      costAmount: number(price.costAmount),
      saleAmount: number(price.saleAmount),
      included: true,
      optional: cost.costType === 'Optional',
      manual: false,
    })
  }
}

function dholeHaulageCostAmount(cost: CostSelectDto, field: 'costAmount' | 'saleAmount') {
  const mode = dholeHaulageOptionalAssociation(cost)
  const rows = mode ? dholeHaulageContextCosts.value.filter(item =>
    dholeHaulageOptionalAssociation(item) === mode && dholeHaulageOtherConditionsMatch(item)
    && dholeHaulageMatchesSelectedTerminal(item)) : []
  const quantity = (mode ? dholeFullInlandQuantity(cost, rows) : undefined) ?? quantityForChargeBasis(
    cost.chargeBasis ?? defaultChargeBasis(cost.costDetailType),
    cost.operationalConditions,
  )
  return dholeHaulageConverted(number(cost[field]) * quantity, canonicalCurrencyCode(cost))
}

function dholeHaulageSum(rows: CostSelectDto[], field: 'costAmount' | 'saleAmount') {
  return rows.reduce((total, cost) => total + dholeHaulageCostAmount(cost, field), 0)
}

function dholeHaulageOptionTotals(mode: DholeHaulageChoice) {
  const rows = mode === 'merchant' ? dholeMerchantCosts.value : dholeCarrierCosts.value
  return { cost: dholeHaulageSum(rows, 'costAmount'), sale: dholeHaulageSum(rows, 'saleAmount') }
}

const dholeBaseCosts = computed(() =>
  dholeHaulageContextCosts.value.filter((cost) =>
    cost.costDetailType !== 'Freight'
    // Los costos fijos pertenecen a ambas alternativas por igual.
    && dholeHaulageOptionalAssociation(cost) === null
    && (cost.costType !== 'Optional' || shouldIncludeOptionalCost(cost)),
  ),
)

function dholeHaulageEstimate(mode: DholeHaulageChoice) {
  const freightCurrency = dholeHaulageCurrency.value
  const freightQuantity = Math.max(1, number(form.equipmentQuantity))
  const freightCost = dholeHaulageConverted(number(form.freightCost) * freightQuantity, freightCurrency)
  const freightSale = dholeHaulageConverted(number(form.freightSale) * freightQuantity, freightCurrency)
  const option = dholeHaulageOptionTotals(mode)
  const cost = freightCost + dholeHaulageSum(dholeBaseCosts.value, 'costAmount') + option.cost
  const sale = freightSale + dholeHaulageSum(dholeBaseCosts.value, 'saleAmount') + option.sale
  return { cost, sale, utility: sale - cost, margin: sale > 0 ? ((sale - cost) / sale) * 100 : 0 }
}

const dholeMerchantEstimate = computed(() => dholeHaulageEstimate('merchant'))
const dholeCarrierEstimate = computed(() => dholeHaulageEstimate('carrier'))
const dholeSelectedEstimate = computed(() =>
  dholeCurrentChoice.value ? dholeHaulageEstimate(dholeCurrentChoice.value) : null,
)
const dholeSelectedHaulageCosts = computed(() =>
  dholeCurrentChoice.value === 'merchant' ? dholeMerchantCosts.value
  : dholeCurrentChoice.value === 'carrier' ? dholeCarrierCosts.value
  : [],
)
const dholeHaulageRecommended = computed<DholeHaulageChoice | null>(() => {
  if (!dholeMerchantAvailable.value) return dholeCarrierAvailable.value ? 'carrier' : null
  if (!dholeCarrierAvailable.value) return 'merchant'
  // Compare the real optional transport costs in the selected currency.
  // Fixed charges and freight apply equally to both alternatives.
  const merchantCost = dholeHaulageOptionTotals('merchant').cost
  const carrierCost = dholeHaulageOptionTotals('carrier').cost
  if (!Number.isFinite(merchantCost) || !Number.isFinite(carrierCost)) return null
  // On equal costs, keep Carrier Haulage as the stable default.
  return merchantCost < carrierCost ? 'merchant' : 'carrier'
})

function dholeHaulageMoney(value: number) {
  return Number.isFinite(value)
    ? formatMoney(value, dholeHaulageCurrency.value)
    : 'Tipo de cambio pendiente'
}

function dholeChooseHaulage(mode: DholeHaulageChoice) {
  if (dholeHaulagePending.value || !dholeHaulageVisible.value) return
  if (mode === 'merchant' && !dholeMerchantAvailable.value) return
  if (mode === 'carrier' && !dholeCarrierAvailable.value) return

  form.merchantHaulage = mode === 'merchant'
  form.carrierHaulage = mode === 'carrier'
  syncHaulageOptionalLines()
  // The decision belongs to THIS POE+carrier, not to the global wizard.
  // Persist it as soon as it is clicked, before navigating to another option.
  rememberCurrentCarrierDraft()
}

// Pantalla 7 already has a separate, route-validated Optional catalog lookup.
// Load those SAME Optional CostIds before comparing Merchant/Carrier in Pantalla 6;
// otherwise a valid Balboa -> CFZ Inland can appear only after advancing.
async function dholeMergeScreen7OptionalCostsForComparison(
  requestedContext: string,
  requestVersion: number,
) {
  const optionalCosts = await loadAllApplicableOptionalCosts()
  if (step.value !== 6 || currentCostContextKey() !== requestedContext
    || requestVersion !== dholeHaulageRequestVersion) return false

  const byId = new Map(costs.value.map((cost) => [cost.id, cost]))
  const scopedOptionalCosts = optionalCosts.filter((cost) =>
    cost.isActive !== false && cost.costType === 'Optional'
    && finalOptionalMatchesCurrentContext(cost),
  )
  for (const cost of scopedOptionalCosts) {
    // The Screen 7 optional-query filters apply to every cost here.
    byId.set(cost.id, { ...cost, __dholePricingContextKey: requestedContext })
  }
  // Preserve the validated Optional list separately: another watcher may
  // replace costs.value when refreshing a carrier/route while still on Step 6.
  dholeHaulageScreen7OptionCosts.value = scopedOptionalCosts.map((cost) => ({
    ...cost, __dholePricingContextKey: requestedContext,
  }))
  dholeHaulageScreen7OptionContext.value = requestedContext
  dholeHaulageOptionsByContext.value = {
    ...dholeHaulageOptionsByContext.value,
    [requestedContext]: [...dholeHaulageScreen7OptionCosts.value],
  }
  costs.value = [...byId.values()]
  return true
}

// Re-read Costos y recargos whenever the selected route, naviera or agent changes.
// The same context revisited keeps the user's manual preference if still valid.
watch(
  () => [step.value, currentCostContextKey()].join('~'),
  async () => {
    const requestVersion = ++dholeHaulageRequestVersion
    if (step.value !== 6 || !dholeHaulageVisible.value || props.viewOnly) {
      dholeHaulagePending.value = false
      return
    }

    const requestedContext = currentCostContextKey()
    // Drop previously loaded route options before making any request.
    if (dholeHaulageScreen7OptionContext.value !== requestedContext) {
      dholeHaulageScreen7OptionCosts.value = []
      dholeHaulageScreen7OptionContext.value = ''
    }
    dholeHaulagePending.value = true
    // activateCarrierRoute already restores the per-POE/carrier draft or clears
    // the mode for a brand-new route. Do not reset it here: when returning from
    // the last provider to the first, this watcher used to erase Carrier after
    // it had been restored, right before entering step 7.

    try {
      // An API context query can fail (e.g. account pricing preferences)
      // while the independent Screen 7 Optional lookup still succeeds.
      // Do not suppress valid Merchant options when that happens.
      await loadApplicableCosts()
      if (
        requestVersion !== dholeHaulageRequestVersion
        || step.value !== 6
        || currentCostContextKey() !== requestedContext
      ) return

      if (!await dholeMergeScreen7OptionalCostsForComparison(requestedContext, requestVersion)) return

      dholeHaulageLoadedContext.value = requestedContext
      const merchant = dholeMerchantAvailable.value
      const carrier = dholeCarrierAvailable.value
      const validCurrent = (form.merchantHaulage && merchant) || (form.carrierHaulage && carrier)

      if (!validCurrent) {
        // If only one transport modality exists, select it automatically.
        // When both are available default to the lowest applicable transport cost.
        const mode = merchant && carrier
          ? dholeHaulageRecommended.value
          : merchant ? 'merchant' : carrier ? 'carrier' : null
        form.merchantHaulage = mode === 'merchant'
        form.carrierHaulage = mode === 'carrier'
      }
      syncHaulageOptionalLines()
    } catch (error) {
      if (requestVersion === dholeHaulageRequestVersion && step.value === 6
        && currentCostContextKey() === requestedContext) {
        toastStore.backendError(error, 'No se pudieron consultar las alternativas de transporte Merchant/Naviera.')
      }
    } finally {
      if (requestVersion === dholeHaulageRequestVersion) {
        dholeHaulagePending.value = false
      }
    }
  },
  { immediate: true, flush: 'post' },
)

`

const SCREEN6 = `          <div v-if="dholeHaulageVisible && !props.viewOnly" class="crystal-soft space-y-4 p-4 md:p-5">
            <div>
              <p class="text-base font-black">Transporte en destino · Naviera o Merchant</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Se recomienda automáticamente el menor costo del transporte aplicable a la naviera, ruta y agente. Los cargos fijos son comunes a ambas alternativas; puede seleccionar otra opción.</p>
            </div>
            <p v-if="dholeHaulagePending" class="text-sm font-semibold text-[var(--dh-text-muted)]">Consultando costos y alternativas disponibles…</p>
            <template v-else>
              <div class="grid gap-3 md:grid-cols-2">
                <button
                  type="button"
                  class="rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                  :class="form.carrierHaulage ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.08)]' : 'border-[var(--dh-border)] bg-[var(--dh-card)]'"
                  :disabled="!dholeCarrierAvailable"
                  :aria-pressed="form.carrierHaulage"
                  @click="dholeChooseHaulage('carrier')"
                >
                  <span class="flex items-center justify-between gap-2 font-black"><span>Naviera (Carrier Haulage)</span><Check v-if="form.carrierHaulage" class="h-4 w-4" /></span>
                  <span v-if="dholeCarrierAvailable" class="mt-2 block space-y-1 text-xs">
                    <span class="block">Cargos aplicables: {{ dholeCarrierCosts.length }}</span>
                    <span class="block">Costo: <strong>{{ dholeHaulageMoney(dholeHaulageOptionTotals('carrier').cost) }}</strong></span>
                    <span class="block">Venta: <strong>{{ dholeHaulageMoney(dholeHaulageOptionTotals('carrier').sale) }}</strong></span>
                    <span class="block">Margen total estimado: <strong>{{ dholeCarrierEstimate.margin.toFixed(2) }}%</strong></span>
                    <span v-if="dholeHaulageRecommended === 'carrier' && dholeMerchantAvailable" class="block font-black text-[var(--dh-primary)]">Menor costo estimado</span>
                  </span>
                  <span v-else class="mt-2 block text-xs">Sin transporte Carrier Haulage aplicable para esta selección.</span>
                </button>
                <button
                  type="button"
                  class="rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                  :class="form.merchantHaulage ? 'border-[var(--dh-primary)] bg-[rgb(var(--dh-primary-rgb)/0.08)]' : 'border-[var(--dh-border)] bg-[var(--dh-card)]'"
                  :disabled="!dholeMerchantAvailable"
                  :aria-pressed="form.merchantHaulage"
                  @click="dholeChooseHaulage('merchant')"
                >
                  <span class="flex items-center justify-between gap-2 font-black"><span>Merchant Haulage</span><Check v-if="form.merchantHaulage" class="h-4 w-4" /></span>
                  <span v-if="dholeMerchantAvailable" class="mt-2 block space-y-1 text-xs">
                    <span class="block">Cargos aplicables: {{ dholeMerchantCosts.length }}</span>
                    <span class="block">Costo: <strong>{{ dholeHaulageMoney(dholeHaulageOptionTotals('merchant').cost) }}</strong></span>
                    <span class="block">Venta: <strong>{{ dholeHaulageMoney(dholeHaulageOptionTotals('merchant').sale) }}</strong></span>
                    <span class="block">Margen total estimado: <strong>{{ dholeMerchantEstimate.margin.toFixed(2) }}%</strong></span>
                    <span v-if="dholeHaulageRecommended === 'merchant' && dholeCarrierAvailable" class="block font-black text-[var(--dh-primary)]">Menor costo estimado</span>
                  </span>
                  <span v-else class="mt-2 block text-xs">Sin transporte Merchant Haulage aplicable para esta naviera y ruta.</span>
                </button>
              </div>
              <p v-if="!dholeCarrierAvailable && !dholeMerchantAvailable" class="text-sm font-semibold text-amber-600">No hay cargos de Naviera ni de Merchant aplicables en Costos y recargos. No se agregará transporte interno automáticamente.</p>
              <p v-else-if="dholeCurrentChoice && dholeCarrierAvailable !== dholeMerchantAvailable" class="text-xs font-semibold text-[var(--dh-text-muted)]">Se seleccionó automáticamente la única alternativa disponible.</p>
              <div v-if="dholeSelectedHaulageCosts.length" class="space-y-2">
                <p class="text-sm font-black">Cargos incluidos en la opción seleccionada</p>
                <div v-for="charge in dholeSelectedHaulageCosts" :key="charge.id" class="grid gap-1 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 text-xs sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-4">
                  <span class="font-semibold">{{ charge.name }} · {{ chargeBasisLabel(charge.chargeBasis ?? defaultChargeBasis(charge.costDetailType)) }} × {{ quantityForChargeBasis(charge.chargeBasis ?? defaultChargeBasis(charge.costDetailType), charge.operationalConditions) }}</span>
                  <span>Costo: <strong>{{ dholeHaulageMoney(dholeHaulageCostAmount(charge, 'costAmount')) }}</strong></span>
                  <span>Venta: <strong>{{ dholeHaulageMoney(dholeHaulageCostAmount(charge, 'saleAmount')) }}</strong></span>
                </div>
              </div>
              <div v-if="dholeSelectedEstimate" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div class="crystal-metric crystal-metric--cost"><span class="block text-[10px] font-black uppercase tracking-widest">Costo total estimado</span><strong class="mt-1 block text-sm">{{ dholeHaulageMoney(dholeSelectedEstimate.cost) }}</strong></div>
                <div class="crystal-metric crystal-metric--sale"><span class="block text-[10px] font-black uppercase tracking-widest">Venta total estimada</span><strong class="mt-1 block text-sm">{{ dholeHaulageMoney(dholeSelectedEstimate.sale) }}</strong></div>
                <div class="crystal-metric" :class="'crystal-metric--' + financialTone(dholeSelectedEstimate.utility)"><span class="block text-[10px] font-black uppercase tracking-widest">Utilidad estimada</span><strong class="mt-1 block text-sm">{{ dholeHaulageMoney(dholeSelectedEstimate.utility) }}</strong></div>
                <div class="crystal-metric" :class="'crystal-metric--' + financialTone(dholeSelectedEstimate.margin)"><span class="block text-[10px] font-black uppercase tracking-widest">Margen estimado</span><strong class="mt-1 block text-sm">{{ Number.isFinite(dholeSelectedEstimate.margin) ? dholeSelectedEstimate.margin.toFixed(2) + '%' : 'Pendiente' }}</strong></div>
              </div>
              <p class="text-xs text-[var(--dh-text-muted)]">Totales orientativos sin IVA: flete y cargos aplicables de Costos y recargos. Las líneas finales se revisan en Pantalla 7.</p>
            </template>
          </div>

`

function patchWizard(source: string) {
  if (source.includes(MARKER)) return source
  let code = source

  const step4Start = code.indexOf('<div v-else-if="step === 4"')
  const step7Start = code.indexOf('<div v-else-if="step === 7"', step4Start)
  if (step4Start < 0 || step7Start < 0) throw new Error('[haulage screen6] Missing steps 4/7.')
  let step4 = code.slice(step4Start, step7Start)
  for (const handler of ['toggleMerchantHaulage', 'toggleCarrierHaulage']) {
    const pattern = new RegExp('^[ \\t]*<button\\b[^>]*@click="' + handler + '"[^>]*>[\\s\\S]*?<\\/button>[ \\t]*\\n?', 'gm')
    const matches = step4.match(pattern)
    if (matches?.length !== 1) {
      throw new Error('[haulage screen6] Expected one ' + handler + ' button, found ' + (matches?.length ?? 0))
    }
    step4 = step4.replace(pattern, '')
  }
  code = code.slice(0, step4Start) + step4 + code.slice(step7Start)

  const step6Start = code.indexOf('<div v-else-if="step === 6"')
  const step6End = code.indexOf('<div v-else-if="step === 4"', step6Start)
  if (step6Start < 0 || step6End < 0) throw new Error('[haulage screen6] Missing step 6.')
  const step6 = code.slice(step6Start, step6End)
  const summaryAnchor = '<div class="crystal-route-summary grid gap-3 md:grid-cols-4">'
  if (step6.split(summaryAnchor).length !== 2) throw new Error('[haulage screen6] Missing provider summary.')
  const newStep6 = step6.replace(summaryAnchor, SCREEN6 + '          ' + summaryAnchor)
  code = code.slice(0, step6Start) + newStep6 + code.slice(step6End)

  // Include only the selected inland alternative even for non-Optional cost rows.
  const syncStart = code.indexOf('function syncHaulageOptionalLines() {')
  const syncEnd = code.indexOf('\n}\n\nfunction toggleMerchantHaulage', syncStart)
  if (syncStart < 0 || syncEnd < 0) throw new Error('[haulage screen6] Missing optional sync helper.')
  const syncBlock = `function syncHaulageOptionalLines() {
  if (props.viewOnly && props.rateId) return
  // A restored multi-option route may have lost both flags before P7.
  // Recover only a validated route's recommendation, never override a manual choice.
  if (!props.viewOnly && !props.rateId && step.value === 7 && multiCarrierSelectionMode.value
    && !form.merchantHaulage && !form.carrierHaulage
    && dholeHaulageOptionsByContext.value[currentCostContextKey()]?.length) {
    const mode = dholeHaulageRecommended.value
    form.merchantHaulage = mode === 'merchant'
    form.carrierHaulage = mode === 'carrier'
  }

  rateLines.value.forEach((line) => {
    if (isPanamaOverweightSupplement(line)) return
    // Persisted manual Inland is not required to have a current catalog CostId.
    if (props.rateId && quoteEditKeepPersistedInland(line)) {
      line.included = true
      return
    }
    // A configured Inland can be Fixed/Variable. Classify the actual route
    // before deciding whether this is a shared fixed charge or an alternative.
    const configured = line.costId ? (dholeHaulageContextCosts.value.find((cost) => cost.id === line.costId)
      ?? costs.value.find((cost) => cost.id === line.costId)) : null
    const association = dholeHaulageOptionalAssociation(configured ?? line)
    if (association) {
      const selected = association === 'merchant' ? form.merchantHaulage : form.carrierHaulage
      const applicable = configured && dholeHaulageCostsFor(association)
        .some((cost) => cost.id === configured.id)
      line.included = Boolean(selected && applicable)
      if (!line.included) line.applyDestinationTax = false
      return
    }
    if (!line.optional || !configured) return
    line.included = shouldIncludeOptionalCost({ ...configured, costId: line.costId })
    if (!line.included) line.applyDestinationTax = false
  })
  // Apply exactly the selected real Inland rows before showing or saving step 7.
  dholeEnsureSelectedHaulageLines()
}`
  code = code.slice(0, syncStart) + syncBlock + code.slice(syncEnd + 2)

  // A currency/freight/service change on Pantalla 7 rebuilds every line.
  // Reapply the selected Panama terminal + Merchant/Naviera choice afterwards.
  const rateLinesRebuildStart = code.indexOf('function rebuildRateLines() {')
  const rateLinesRebuildEnd = code.indexOf('function mergeConfiguredOptionalCostsIntoRateLines(', rateLinesRebuildStart)
  if (rateLinesRebuildStart < 0 || rateLinesRebuildEnd < 0) {
    throw new Error('[haulage screen6] Missing rate-line rebuild boundaries.')
  }
  const rateLinesRebuild = code.slice(rateLinesRebuildStart, rateLinesRebuildEnd)
  // Previous Vite transforms may insert Panama and optional-cost work
  // between this assignment and the end of rebuildRateLines().
  // Match the assignment line only instead of assuming it precedes "}".
  const rateLinesAssignment = /^[ \t]*rateLines\.value\s*=\s*lines\s*;?[ \t]*$/gm
  const assignments = [...rateLinesRebuild.matchAll(rateLinesAssignment)]
  if (assignments.length !== 1) {
    throw new Error('[haulage screen6] Expected one rate-line assignment, found ' + assignments.length + '.')
  }
  if (!rateLinesRebuild.includes('if (dholeHaulageVisible.value) syncHaulageOptionalLines()')) {
    const syncedRebuild = rateLinesRebuild.replace(
      rateLinesAssignment,
      (assignment) => assignment + '\n  if (dholeHaulageVisible.value) syncHaulageOptionalLines()',
    )
    code = code.slice(0, rateLinesRebuildStart) + syncedRebuild + code.slice(rateLinesRebuildEnd)
  }

  const optionalStart = code.indexOf('function shouldIncludeOptionalCost(')
  const optionalEnd = code.indexOf('\n}\n', optionalStart)
  if (optionalStart < 0 || optionalEnd < 0) throw new Error('[haulage screen6] Missing optional inclusion matcher.')
  const optionalBlock = code.slice(optionalStart, optionalEnd + 2)
  const includeAnchor = '  return operationalConditionsSatisfied(line)'
  if (!optionalBlock.includes(includeAnchor)) throw new Error('[haulage screen6] Missing operational condition evaluation.')
  const updatedOptional = optionalBlock.replace(
    includeAnchor,
    `  const association = dholeHaulageOptionalAssociation(line as CostSelectDto)
  if (association && !dholeHaulageMatchesSelectedTerminal(line as CostSelectDto)) return false
  if (association === 'merchant' && !form.merchantHaulage) return false
  if (association === 'carrier' && !form.carrierHaulage) return false
  return operationalConditionsSatisfied(line)`,
  )
  code = code.slice(0, optionalStart) + updatedOptional + code.slice(optionalEnd + 2)

  const helperAnchor = 'function addManualCharge() {'
  if (!code.includes(helperAnchor)) throw new Error('[haulage screen6] Missing insertion anchor.')
  code = code.replace(helperAnchor, HELPERS + helperAnchor)

  // A slow prior request must never overwrite the naviera currently being priced.
  const afterFetch = '    const contextualCosts = bundle.applicable'
  if (!code.includes(afterFetch)) throw new Error('[haulage screen6] Missing contextual fetch.')
  code = code.replace(afterFetch,
    '    if (contextKey !== currentCostContextKey()) return false\n\n' + afterFetch)

  const nextAnchor = 'const canNext = computed(() => {'
  if (code.split(nextAnchor).length !== 2) throw new Error('[haulage screen6] Missing wizard canNext.')
  code = code.replace(nextAnchor, nextAnchor + '\n'
    + "  if (step.value === 6 && dholeHaulageVisible.value && (dholeHaulagePending.value || ((dholeMerchantAvailable.value || dholeCarrierAvailable.value) && !dholeCurrentChoice.value))) return false\n")


  return code
}

export function pricingWizardHaulageComparison20261008(): Plugin {
  return {
    name: 'dhole-pricing-haulage-screen6-comparison-20261008',
    transform(source, id) {
      if (id.includes('?')) return null
      const normalized = id.replaceAll('\\', '/').split('?')[0]
      if (!normalized.endsWith(WIZARD_PATH)) return null
      return { code: patchWizard(source), map: null }
    },
  }
}
