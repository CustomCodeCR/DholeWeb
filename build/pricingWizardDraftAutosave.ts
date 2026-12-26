import type { Plugin } from 'vite'

const WIZARD_PATH = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'

function replaceOne(source: string, anchor: string, replacement: string, label: string) {
  const count = source.split(anchor).length - 1
  if (count !== 1) {
    throw new Error(`[pricingWizardDraftAutosave] Expected one ${label}, found ${count}.`)
  }
  return source.replace(anchor, replacement)
}

function patchWizard(source: string) {
  let code = source

  const stateAnchor = `const fclSelectedImportRateIds = ref<Record<string, string>>({})`
  const draftState = `const fclSelectedImportRateIds = ref<Record<string, string>>({})

const PRICING_DRAFT_VERSION = 1
const PRICING_DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
const pricingDraftReady = ref(false)
const pricingDraftRestoring = ref(false)
const pricingDraftState = ref<'idle' | 'dirty' | 'saved' | 'error'>('idle')
const pricingDraftSavedAt = ref('')
let pricingDraftTimer: ReturnType<typeof setTimeout> | null = null
let pricingDraftLastSnapshot = ''

const pricingDraftEnabled = computed(() => !props.viewOnly)
const pricingDraftStorageKey = computed(() => {
  const scope = props.rateId
    ? 'rate:' + props.rateId
    : props.rateRequestId
      ? 'request:' + props.rateRequestId
      : props.sellerRequestMode
        ? 'seller:new'
        : 'pricing:new'
  return 'dhole:pricing-wizard:draft:v1:' + scope
})

const pricingDraftStatusLabel = computed(() => {
  if (pricingDraftState.value === 'error') return 'No se pudo guardar el borrador en este navegador.'
  if (pricingDraftState.value === 'dirty') return 'Guardando cambios…'
  if (!pricingDraftSavedAt.value) return 'Los cambios se guardan automáticamente mientras completa la tarifa.'
  const saved = new Date(pricingDraftSavedAt.value)
  const time = Number.isNaN(saved.getTime())
    ? ''
    : saved.toLocaleTimeString('es-CR', { hour: '2-digit', minute: '2-digit' })
  return time ? 'Borrador guardado a las ' + time : 'Borrador guardado.'
})

function pricingDraftHasContent() {
  return Boolean(
    form.modality ||
    form.shipmentMode ||
    form.clientName.trim() ||
    form.executiveName.trim() ||
    form.originId ||
    form.destinationId ||
    form.podId ||
    form.equipmentId ||
    form.incotermId ||
    form.serviceIds.length ||
    rateLines.value.length ||
    fclExtraContainers.value.length ||
    lclSelectedSource.value,
  )
}

function pricingDraftPayload() {
  return {
    version: PRICING_DRAFT_VERSION,
    savedAt: new Date().toISOString(),
    step: step.value,
    form: JSON.parse(JSON.stringify(form)),
    pricingQuoteCountryOverrideId: pricingQuoteCountryOverrideId.value,
    pricingQuoteOperationOverride: pricingQuoteOperationOverride.value,
    landLtlCommercialProfile: landLtlCommercialProfile.value,
    selectedPoeIds: [...selectedPoeIds.value],
    selectedCarriersByPoe: JSON.parse(JSON.stringify(selectedCarriersByPoe.value)),
    activeCarrierByPoe: JSON.parse(JSON.stringify(activeCarrierByPoe.value)),
    optionDrafts: JSON.parse(JSON.stringify(optionDrafts.value)),
    poeRouteDrafts: JSON.parse(JSON.stringify(poeRouteDrafts.value)),
    selectedBundleByOption: JSON.parse(JSON.stringify(selectedBundleByOption.value)),
    consolidatedCargoLines: JSON.parse(JSON.stringify(consolidatedCargoLines.value)),
    cargoMeasurements: typeof cargoMeasurements === 'undefined' ? undefined : { ...cargoMeasurements.value },
    operationsGeneratedDraft: typeof operationsGeneratedDraft === 'undefined' ? undefined : operationsGeneratedDraft.value,
    supportEntityId: supportEntityId.value,
    supportDocuments: JSON.parse(JSON.stringify(supportDocuments.value)),
    rateLines: JSON.parse(JSON.stringify(rateLines.value)),
    pickupLocations: JSON.parse(JSON.stringify(pickupLocations.value)),
    pickupCargoCondition: pickupCargoCondition.value,
    finalBackupEntityId: finalBackupEntityId.value,
    finalBackupDocuments: JSON.parse(JSON.stringify(finalBackupDocuments.value)),
    landExtraEquipment: JSON.parse(JSON.stringify(landExtraEquipment.value)),
    billToBatchByGroup: JSON.parse(JSON.stringify(billToBatchByGroup.value)),
    exchangeRatePurchase: exchangeRatePurchase.value,
    exchangeRateSale: exchangeRateSale.value,
    exchangeRateDate: exchangeRateDate.value,
    // Tarifas de búsqueda son derivadas de la API; no llenar localStorage con miles de opciones.
    availableRates: [],
    rateCarrierFilter: rateCarrierFilter.value,
    fclExtraContainers: JSON.parse(JSON.stringify(fclExtraContainers.value)),
    fclRatesByContainer: JSON.parse(JSON.stringify(fclRatesByContainer.value)),
    selectedFclBundleKey: selectedFclBundleKey.value,
    fclSelectedImportRateIds: JSON.parse(JSON.stringify(fclSelectedImportRateIds.value)),
    lclSelectedSourceKey: lclSelectedSourceKey.value,
    lclRequestedCbm: lclRequestedCbm.value,
    lclSelectedSource: lclSelectedSource.value ? JSON.parse(JSON.stringify(lclSelectedSource.value)) : null,
    draftCommercialTerms: JSON.parse(JSON.stringify(draftCommercialTerms.value)),
    rateRequestPriority: rateRequestPriority.value,
    requestedPoeName: requestedPoeName.value,
    requestedPodName: requestedPodName.value,
  }
}

function clearPricingDraft(stopAutosave = false) {
  if (pricingDraftTimer) {
    clearTimeout(pricingDraftTimer)
    pricingDraftTimer = null
  }
  try {
    localStorage.removeItem(pricingDraftStorageKey.value)
  } catch {
    // Storage can be blocked by browser privacy policies; clearing remains best-effort.
  }
  pricingDraftLastSnapshot = ''
  pricingDraftSavedAt.value = ''
  pricingDraftState.value = 'idle'
  if (stopAutosave) pricingDraftReady.value = false
}

function savePricingDraftNow() {
  if (!pricingDraftEnabled.value || !pricingDraftReady.value || pricingDraftRestoring.value) return
  if (!pricingDraftHasContent()) {
    clearPricingDraft(false)
    return
  }

  try {
    const payload = pricingDraftPayload()
    const serialized = JSON.stringify(payload)
    if (serialized === pricingDraftLastSnapshot) {
      pricingDraftState.value = 'saved'
      return
    }
    localStorage.setItem(pricingDraftStorageKey.value, serialized)
    pricingDraftLastSnapshot = serialized
    pricingDraftSavedAt.value = payload.savedAt
    pricingDraftState.value = 'saved'
  } catch {
    pricingDraftState.value = 'error'
  }
}

function schedulePricingDraftSave() {
  if (!pricingDraftEnabled.value || !pricingDraftReady.value || pricingDraftRestoring.value) return
  pricingDraftState.value = 'dirty'
  if (pricingDraftTimer) clearTimeout(pricingDraftTimer)
  pricingDraftTimer = setTimeout(() => {
    pricingDraftTimer = null
    savePricingDraftNow()
  }, 650)
}

async function restorePricingDraft() {
  if (!pricingDraftEnabled.value) return
  let raw = ''
  try {
    raw = localStorage.getItem(pricingDraftStorageKey.value) || ''
  } catch {
    pricingDraftState.value = 'error'
    return
  }
  if (!raw) return

  try {
    const draft = JSON.parse(raw) as Record<string, any>
    const savedAt = new Date(String(draft.savedAt ?? ''))
    if (
      Number(draft.version) !== PRICING_DRAFT_VERSION ||
      Number.isNaN(savedAt.getTime()) ||
      Date.now() - savedAt.getTime() > PRICING_DRAFT_MAX_AGE_MS
    ) {
      clearPricingDraft(false)
      return
    }

    pricingDraftRestoring.value = true
    if (draft.form && typeof draft.form === 'object' && typeof draft.form.clientId === 'string') {
      resolvedCountryClientId.value = draft.form.clientId
    }
    if (draft.form && typeof draft.form === 'object') Object.assign(form, draft.form)
    if (typeof cargoMeasurements !== 'undefined' && draft.cargoMeasurements && typeof draft.cargoMeasurements === 'object') {
      const saved = draft.cargoMeasurements
      cargoMeasurements.value = Object.fromEntries(
        ['physicalVolumeCbm', 'physicalWeightKg', 'chargeableVolumeCbm', 'chargeableWeightKg', 'airFactor']
          .filter(key => typeof saved[key] === 'number' && Number.isFinite(saved[key]) && saved[key] > 0)
          .map(key => [key, saved[key]])
      )
    }
    if (typeof operationsGeneratedDraft !== 'undefined' && props.operationsReviewId &&
        draft.operationsGeneratedDraft?.before && draft.operationsGeneratedDraft?.after &&
        Array.isArray(draft.operationsGeneratedDraft.fields)) operationsGeneratedDraft.value = draft.operationsGeneratedDraft
    if (typeof draft.pricingQuoteCountryOverrideId === 'string') pricingQuoteCountryOverrideId.value = draft.pricingQuoteCountryOverrideId
    if (draft.pricingQuoteOperationOverride === 'Import' || draft.pricingQuoteOperationOverride === 'Export' || draft.pricingQuoteOperationOverride === 'TransitDomestic') {
      pricingQuoteOperationOverride.value = draft.pricingQuoteOperationOverride
    }
    if (draft.landLtlCommercialProfile === 'Nvocc' || draft.landLtlCommercialProfile === 'FinalClient') {
      landLtlCommercialProfile.value = draft.landLtlCommercialProfile
    }
    await nextTick()
    // POE/POD remain the exact IDs the user chose. Restore every POE/carrier
    // snapshot together; restoring only form and rateLines loses the other routes.
    if (form.modality === 'Maritime' && shipmentModeForApi.value === 'Fcl') {
      const allowedPoes = new Set(catalogs.poe.map((item) => item.id))
      const allowedCarriers = new Set(catalogs.carriers.map((item) => item.id))
      selectedPoeIds.value = Array.isArray(draft.selectedPoeIds)
        ? [...new Set((draft.selectedPoeIds as string[]).filter((id) => allowedPoes.has(id)))]
        : form.destinationId ? [form.destinationId] : []
      if (draft.selectedCarriersByPoe && typeof draft.selectedCarriersByPoe === 'object') {
        selectedCarriersByPoe.value = Object.fromEntries(
          selectedPoeIds.value.map((poeId) => [
            poeId,
            Array.isArray(draft.selectedCarriersByPoe[poeId])
              ? [...new Set((draft.selectedCarriersByPoe[poeId] as string[]).filter((id) => allowedCarriers.has(id)))]
              : [],
          ]),
        )
      }
      if (draft.activeCarrierByPoe && typeof draft.activeCarrierByPoe === 'object') {
        activeCarrierByPoe.value = Object.fromEntries(selectedPoeIds.value.map((poeId) => [
          poeId,
          selectedCarriersByPoe.value[poeId]?.includes(draft.activeCarrierByPoe[poeId])
            ? draft.activeCarrierByPoe[poeId] : (selectedCarriersByPoe.value[poeId]?.[0] ?? ''),
        ]))
      }
      const allowedOptionKeys = new Set(selectedPoeIds.value.flatMap((poeId) =>
        (selectedCarriersByPoe.value[poeId] ?? []).map((carrierId) => carrierRouteKey(poeId, carrierId))))
      const record = (source: unknown) => source && typeof source === 'object' && !Array.isArray(source)
        ? source as Record<string, any> : {}
      optionDrafts.value = Object.fromEntries(
        Object.entries(record(draft.optionDrafts)).filter(([key]) => allowedOptionKeys.has(key)))
      poeRouteDrafts.value = Object.fromEntries(
        Object.entries(record(draft.poeRouteDrafts)).filter(([key]) => selectedPoeIds.value.includes(key)))
      selectedBundleByOption.value = Object.fromEntries(
        Object.entries(record(draft.selectedBundleByOption)).filter(([key]) => allowedOptionKeys.has(key)))
    }
    if (Array.isArray(draft.consolidatedCargoLines) && draft.consolidatedCargoLines.length) {
      consolidatedCargoLines.value = draft.consolidatedCargoLines.map((line: ConsolidatedCargoLineUi) => ({
        ...createConsolidatedCargoLine(), ...line, key: crypto.randomUUID(),
      }))
    } else if (draft.form && typeof draft.form === 'object') {
      restoreSellerConsolidatedCargo(draft.form)
    }
    if (Array.isArray(draft.supportDocuments)) supportDocuments.value = draft.supportDocuments
    if (Array.isArray(draft.pickupLocations)) pickupLocations.value = draft.pickupLocations
    if (draft.pickupCargoCondition === 'FiscalCargo' || draft.pickupCargoCondition === 'NationalizedCargo' || draft.pickupCargoCondition === '') {
      pickupCargoCondition.value = draft.pickupCargoCondition
    }
    if (Array.isArray(draft.finalBackupDocuments)) finalBackupDocuments.value = draft.finalBackupDocuments
    if (typeof draft.finalBackupEntityId === 'string' && draft.finalBackupEntityId) finalBackupEntityId.value = draft.finalBackupEntityId
    if (Array.isArray(draft.landExtraEquipment)) landExtraEquipment.value = draft.landExtraEquipment
    if (draft.billToBatchByGroup && typeof draft.billToBatchByGroup === 'object' && !Array.isArray(draft.billToBatchByGroup)) {
      billToBatchByGroup.value = draft.billToBatchByGroup
    }
    if (Number(draft.exchangeRatePurchase) > 0) exchangeRatePurchase.value = Number(draft.exchangeRatePurchase)
    if (Number(draft.exchangeRateSale) > 0) exchangeRateSale.value = Number(draft.exchangeRateSale)
    if (typeof draft.exchangeRateDate === 'string') exchangeRateDate.value = draft.exchangeRateDate
    if (typeof draft.supportEntityId === 'string' && draft.supportEntityId) supportEntityId.value = draft.supportEntityId
    if (Array.isArray(draft.rateLines)) rateLines.value = draft.rateLines
    if (Array.isArray(draft.availableRates)) availableRates.value = draft.availableRates
    if (typeof draft.rateCarrierFilter === 'string') rateCarrierFilter.value = draft.rateCarrierFilter
    if (Array.isArray(draft.fclExtraContainers)) fclExtraContainers.value = draft.fclExtraContainers
    if (draft.fclRatesByContainer && typeof draft.fclRatesByContainer === 'object') fclRatesByContainer.value = draft.fclRatesByContainer
    if (typeof draft.selectedFclBundleKey === 'string') selectedFclBundleKey.value = draft.selectedFclBundleKey
    if (draft.fclSelectedImportRateIds && typeof draft.fclSelectedImportRateIds === 'object') {
      fclSelectedImportRateIds.value = draft.fclSelectedImportRateIds
    }
    if (typeof draft.lclSelectedSourceKey === 'string') lclSelectedSourceKey.value = draft.lclSelectedSourceKey
    if (Number.isFinite(Number(draft.lclRequestedCbm))) lclRequestedCbm.value = Number(draft.lclRequestedCbm)
    if (draft.lclSelectedSource && typeof draft.lclSelectedSource === 'object') lclSelectedSource.value = draft.lclSelectedSource
    if (draft.draftCommercialTerms && typeof draft.draftCommercialTerms === 'object') {
      draftCommercialTerms.value = draft.draftCommercialTerms
      draftCommercialTermsInitialized.value = true
    }
    if (['Green', 'Yellow', 'Red'].includes(String(draft.rateRequestPriority))) {
      rateRequestPriority.value = String(draft.rateRequestPriority) as SellerRateRequestPriority
    }
    if (typeof draft.requestedPoeName === 'string') requestedPoeName.value = draft.requestedPoeName
    if (typeof draft.requestedPodName === 'string') requestedPodName.value = draft.requestedPodName

    const minimumStep = props.rateRequestId ? 5 : 1
    const maximumStep = props.sellerRequestMode ? 4 : maxStep.value
    const restoredStep = Math.trunc(Number(draft.step || minimumStep))
    step.value = Math.min(maximumStep, Math.max(minimumStep, restoredStep))

    if (availableRates.value.length) {
      await loadImportSources(availableRates.value)
    }

    pricingDraftLastSnapshot = raw
    pricingDraftSavedAt.value = String(draft.savedAt)
    pricingDraftState.value = 'saved'
    toastStore.success('Borrador recuperado', 'Se restauró automáticamente la tarifa que estaba en proceso.')
  } catch {
    clearPricingDraft(false)
  } finally {
    pricingDraftRestoring.value = false
  }
}

function discardPricingDraft() {
  // Pausar el autosave mientras se reinicia todo el wizard para que los watchers
  // no vuelvan a persistir el estado que justamente se está descartando.
  pricingDraftReady.value = false
  pricingDraftRestoring.value = true

  resetWizard()
  form.currencyId = ''
  rateCarrierFilter.value = ''
  fclExtraContainers.value = []
  fclRatesByContainer.value = {}
  selectedFclBundleKey.value = ''
  fclSelectedImportRateIds.value = {}
  lclSelectedSourceKey.value = ''
  lclRequestedCbm.value = 1
  lclSelectedSource.value = null
  draftCommercialTerms.value = { includes: [], subjectTo: [], excludes: [] }
  draftCommercialTermsInitialized.value = false
  rateRequestPriority.value = 'Green'
  requestedPoeName.value = ''
  requestedPodName.value = ''
  nearestPortRecommendations.value = []
  landExtraEquipment.value = []
  updateReason.value = ''

  clearPricingDraft(false)
  pricingDraftRestoring.value = false

  // Los watchers del reset corren en el siguiente flush de Vue. Reactivamos el
  // autosave después para que el formulario limpio no genere otro borrador.
  setTimeout(() => {
    pricingDraftReady.value = true
  }, 0)

  toastStore.success('Borrador descartado', 'Se limpió la cotización y regresó a Pantalla 1.')
}
`
  code = replaceOne(code, stateAnchor, draftState, 'draft state')

  // Seller delegation adds its own line inside onMounted. Anchor only the stable
  // Hacienda tail so draft restore remains compatible with both normal and delegated requests.
  const mountedTailAnchor = `  } else await loadHaciendaExchangeRate(true)\n})`
  const mountedTailReplacement = `  } else await loadHaciendaExchangeRate(true)\n\n  if (!props.viewOnly) {\n    await restorePricingDraft()\n    pricingDraftReady.value = true\n  }\n})`
  code = replaceOne(code, mountedTailAnchor, mountedTailReplacement, 'mounted draft restore')

  const scriptCloseAnchor = `\n</script>`
  const watchers = `

watch(
  [
    () => step.value,
    () => pricingQuoteCountryOverrideId.value,
    () => pricingQuoteOperationOverride.value,
    () => landLtlCommercialProfile.value,
    form,
    selectedPoeIds,
    selectedCarriersByPoe,
    activeCarrierByPoe,
    optionDrafts,
    poeRouteDrafts,
    selectedBundleByOption,
    supportDocuments,
    consolidatedCargoLines,
    rateLines,
    pickupLocations,
    finalBackupDocuments,
    landExtraEquipment,
    billToBatchByGroup,
    () => pickupCargoCondition.value,
    () => exchangeRatePurchase.value,
    () => exchangeRateSale.value,
    () => exchangeRateDate.value,
    availableRates,
    fclExtraContainers,
    fclRatesByContainer,
    fclSelectedImportRateIds,
    lclSelectedSource,
    draftCommercialTerms,
    () => rateCarrierFilter.value,
    () => selectedFclBundleKey.value,
    () => lclSelectedSourceKey.value,
    () => lclRequestedCbm.value,
    () => rateRequestPriority.value,
    () => requestedPoeName.value,
    () => requestedPodName.value,
  ],
  () => schedulePricingDraftSave(),
  { deep: true },
)

`
  code = replaceOne(code, scriptCloseAnchor, watchers + scriptCloseAnchor, 'draft watcher')

  const finalSaveAnchor = `    createdRateId.value = rateId\n    await router.push({ name: 'pricing-rates' })`
  if (code.includes(finalSaveAnchor)) {
    code = code.replace(
      finalSaveAnchor,
      `    clearPricingDraft(true)\n    createdRateId.value = rateId\n    await router.push({ name: 'pricing-rates' })`,
    )
  }

  const sellerSubmitAnchor = `    resetWizard()\n    rateRequestPriority.value = 'Green'`
  if (code.includes(sellerSubmitAnchor)) {
    code = code.replace(
      sellerSubmitAnchor,
      `    clearPricingDraft(true)\n    resetWizard()\n    rateRequestPriority.value = 'Green'`,
    )
  }

  const headerAnchor = `    <DhPageHeader\n      :title="pageTitle"\n      :description="pageDescription"\n    />`
  const headerReplacement = `    <div class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 shadow-[var(--dh-shadow-sm)] sm:p-6">\n      <div class="flex flex-wrap items-center justify-between gap-4">\n        <div class="flex min-w-0 items-center gap-4">\n          <span class="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--dh-primary-rgb)/0.12)] text-[var(--dh-primary)]">\n            <FolderPlus class="h-7 w-7" />\n          </span>\n          <div class="min-w-0">\n            <p class="text-[10px] font-black uppercase tracking-[.18em] text-[var(--dh-primary)]">PRICING · COTIZACIONES</p>\n            <h2 class="text-xl font-black tracking-tight text-[var(--dh-text)] sm:text-2xl">{{ pageTitle }}</h2>\n            <p class="mt-1 text-xs font-medium text-[var(--dh-text-muted)]">{{ pageDescription }}</p>\n          </div>\n        </div>\n        <div class="flex flex-wrap items-center gap-2">\n          <DhBadge variant="neutral">{{ viewOnly ? 'Solo lectura' : isEditing ? 'Modificación' : 'Cotización' }}</DhBadge>\n          <DhBadge variant="primary">{{ isEditing ? 'Revisión de tarifa' : 'Nueva tarifa' }}</DhBadge>\n          <DhBadge variant="neutral">Paso {{ step }} de {{ maxStep }}</DhBadge>\n        </div>\n      </div>\n      <div class="mt-5 h-1.5 overflow-hidden rounded-full bg-[var(--dh-input)]" role="progressbar" :aria-valuenow="step" aria-valuemin="1" :aria-valuemax="maxStep" aria-label="Progreso de creación de tarifa">\n        <div class="h-full rounded-full bg-[var(--dh-primary)] transition-all duration-300" :style="{ width: (step / maxStep * 100) + '%' }" />\n      </div>\n    </div>\n\n    <div\n      v-if="pricingDraftEnabled"\n      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[rgb(var(--dh-primary-rgb)/0.035)] px-4 py-3"\n    >\n      <div class="min-w-0">\n        <div class="flex flex-wrap items-center gap-2">\n          <span class="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--dh-primary)]">Borrador automático</span>\n          <span\n            v-if="pricingDraftState === 'saved'"\n            class="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-300"\n          >Guardado</span>\n          <span\n            v-else-if="pricingDraftState === 'dirty'"\n            class="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-black text-amber-600 dark:text-amber-300"\n          >Guardando</span>\n        </div>\n        <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ pricingDraftStatusLabel }}</p>\n      </div>\n      <DhButton\n        v-if="pricingDraftSavedAt"\n        variant="secondary"\n        size="sm"\n        @click="discardPricingDraft"\n      >Descartar borrador</DhButton>\n    </div>`
  code = replaceOne(code, headerAnchor, headerReplacement, 'draft status UI')

  return code
}

export function pricingWizardDraftAutosave(): Plugin {
  return {
    name: 'dhole-pricing-wizard-draft-autosave',
    enforce: 'pre',
    transform(source, id) {
      if (id.includes('?')) return null
      const normalizedId = id.replaceAll('\\', '/').split('?')[0]
      if (!normalizedId.endsWith(WIZARD_PATH)) return null
      return { code: patchWizard(source), map: null }
    },
  }
}
