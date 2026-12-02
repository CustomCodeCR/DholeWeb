import type { Plugin } from 'vite'

const WIZARD_PATH = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'

function patchWizard(source: string) {
  let code = source

  // Pantalla 1: Multimodal deja de ser una modalidad independiente.
  code = code.replace(
    /\n\s*\{\s*value:\s*'Multimodal',\s*label:\s*'Multimodal',\s*caption:\s*'Marítimo \+ terrestre'\s*\},?/g,
    '',
  )

  code = code.replace(
    `<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">\n            <button\n              v-for="option in modalityOptions"`,
    `<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">\n            <button\n              v-for="option in modalityOptions"`,
  )

  const panamaCatalogDetector = `function isPanamaCatalogItem(item: CatalogItemSelectDto | null | undefined) {
  if (!item) return false
  const meta = metadata(item)
  const countryCode = String(meta?.countryCode ?? '').trim().toUpperCase()
  const code = String(item.code ?? '').trim().toUpperCase()
  const descriptor = normalizeCatalogValue([item.code, item.slug, item.label, displayValue(item)].filter(Boolean).join(' '))
  return countryCode === 'PA'
    || code === 'PA'
    || code.startsWith('PA-')
    || /^PA[A-Z0-9]{3,}$/.test(code)
    || descriptor.includes('panama')
}`

  const explicitMultimodalDetector = `function isExplicitMultimodalViaPanama(item: CatalogItemSelectDto | null | undefined) {
  if (!item) return false
  const meta = metadata(item)
  const descriptor = normalizeCatalogValue([item.code, item.slug, item.label, displayValue(item)].filter(Boolean).join(' '))
  return meta?.multimodalViaPanama === true
    || String(item.code ?? '').trim().toUpperCase() === 'MULTIMODAL_VIA_PANAMA'
    || descriptor.includes('multimodal via panama')
}`

  const routeAwareMultimodalDetector = `function isMultimodalViaPanama(item: CatalogItemSelectDto | null | undefined) {
  if (isExplicitMultimodalViaPanama(item)) return true
  if (!item || item.id !== form.destinationId) return false
  if (!['Maritime', 'Multimodal'].includes(String(form.modality)) || shipmentModeForApi.value !== 'Fcl') return false

  const pod = findById(catalogs.pod, form.podId)
  return Boolean(isPanamaCatalogItem(item) && pod && !isPanamaCatalogItem(pod))
}`

  const robustPanamaDetector = `function isRealPanamaPoe(item: CatalogItemSelectDto | null | undefined) {
  return Boolean(item && !isExplicitMultimodalViaPanama(item) && isPanamaCatalogItem(item))
}`

  // pricingRequirements20260908 already introduces isRealPanamaPoe before this plugin
  // runs. Always enhance that helper instead of assuming this plugin created it.
  if (code.includes('function isMultimodalViaPanama(')) {
    code = code.replace(
      /function isMultimodalViaPanama\(item: CatalogItemSelectDto \| null \| undefined\) \{[\s\S]*?\n\}/,
      `${explicitMultimodalDetector}\n\n${routeAwareMultimodalDetector}`,
    )
  }

  if (code.includes('function isRealPanamaPoe(')) {
    if (!code.includes('function isPanamaCatalogItem(')) {
      code = code.replace(
        `function isRealPanamaPoe(item: CatalogItemSelectDto | null | undefined) {`,
        `${panamaCatalogDetector}\n\nfunction isRealPanamaPoe(item: CatalogItemSelectDto | null | undefined) {`,
      )
    }
    code = code.replace(
      /function isRealPanamaPoe\(item: CatalogItemSelectDto \| null \| undefined\) \{[\s\S]*?\n\}/,
      robustPanamaDetector,
    )
  } else {
    const routeAnchor = `const originOptions = computed(() => catalogs.pol.map((item) => ({ value: item.id, label: displayValue(item) })))\nconst destinationOptions = computed(() => catalogs.poe.map((item) => ({ value: item.id, label: displayValue(item) })))`
    if (!code.includes(routeAnchor)) {
      throw new Error('[pricingWizardMaritimePanamaFix] Route options anchor not found.')
    }

    const routeReplacement = `${explicitMultimodalDetector}

${routeAwareMultimodalDetector}

${panamaCatalogDetector}

${robustPanamaDetector}

const panamaPoeItems = computed(() => catalogs.poe.filter(isRealPanamaPoe))

const originOptions = computed(() => catalogs.pol.map((item) => ({ value: item.id, label: displayValue(item) })))
const destinationOptions = computed(() => {
  if (form.modality === 'Maritime' && shipmentModeForApi.value === 'Fcl') {
    return catalogs.poe.map((item) => ({ value: item.id, label: displayValue(item) }))
  }
  return catalogs.poe
    .filter((item) => !isMultimodalViaPanama(item))
    .map((item) => ({ value: item.id, label: displayValue(item) }))
})`

    code = code.replace(routeAnchor, routeReplacement)
  }

  // FCL marítimo debe permitir seleccionar POE reales de Panamá; el POD decide si
  // permanece como ruta Panamá -> Panamá o si se convierte al POE sintético.
  code = code.replace(
    `return catalogs.poe.filter((item) => isMultimodalViaPanama(item) || !isRealPanamaPoe(item))`,
    `return catalogs.poe`,
  )

  if (!code.includes('const multimodalViaPanamaPoe = computed(')) {
    const panamaItemsAnchor = `const panamaPoeItems = computed(() => catalogs.poe.filter(isRealPanamaPoe))`
    if (!code.includes(panamaItemsAnchor)) {
      throw new Error('[pricingWizardMaritimePanamaFix] Panama POE items anchor not found.')
    }
    code = code.replace(
      panamaItemsAnchor,
      `${panamaItemsAnchor}\nconst multimodalViaPanamaPoe = computed(() => catalogs.poe.find(isExplicitMultimodalViaPanama) ?? null)`,
    )
  }

  // Important: this behavior must be injected even when an earlier Vite transform
  // already declared isRealPanamaPoe. The old implementation skipped this block in
  // that case, which is why Balboa + San José remained as Balboa in production.
  if (!code.includes('// dhole-panama-route-auto-switch')) {
    const behaviorAnchor = `const multimodalViaPanamaPoe = computed(() => catalogs.poe.find(isExplicitMultimodalViaPanama) ?? null)`
    if (!code.includes(behaviorAnchor)) {
      throw new Error('[pricingWizardMaritimePanamaFix] Multimodal Panama anchor not found.')
    }

    const behavior = `// dhole-panama-route-auto-switch
function applyPanamaMultimodalRoute() {
  if (hydratingExistingRate.value) return
  if (form.modality !== 'Maritime' || shipmentModeForApi.value !== 'Fcl') return

  // Resolve directly from the master catalogs so this rule is independent from
  // later CY/SD route filtering transforms and from the order in which route data
  // and Config catalogs finish hydrating.
  const poe = findById(catalogs.poe, form.destinationId)
  const pod = findById(catalogs.pod, form.podId)
  if (!isRealPanamaPoe(poe) || !pod || isPanamaCatalogItem(pod)) return

  const multimodal = multimodalViaPanamaPoe.value
  if (!multimodal || form.destinationId === multimodal.id) return

  // Panamá + POD fuera de Panamá => mantener el POD y convertir únicamente el POE.
  form.destinationId = multimodal.id
  form.selectedImportRateId = ''
  availableRates.value = []
}

watch(
  () => [
    form.destinationId,
    form.podId,
    form.modality,
    form.shipmentMode,
    catalogs.poe,
    catalogs.pod,
    hydratingExistingRate.value,
  ] as const,
  () => applyPanamaMultimodalRoute(),
  { flush: 'sync' },
)

function shouldBrowseAllPanamaRates() {
  const poe = findById(catalogs.poe, form.destinationId)
  return isMultimodalViaPanama(poe) || isRealPanamaPoe(poe)
}`

    code = code.replace(behaviorAnchor, `${behaviorAnchor}\n\n${behavior}`)
  }

  const panamaSelectHelper = `async function selectImportRatesForSelectedPoe(query: BrowseImportRatesQuery) {
  if (!shouldBrowseAllPanamaRates()) {
    return PricingService.selectImportRates(query)
  }

  // Tanto el POE sintético "Multimodal Via Panamá" como una ruta Panamá -> Panamá
  // consultan todas las tarifas importadas cuyo POE pertenece a Panamá.
  return PricingService.selectImportRates({
    ...query,
    poe: 'contains:Panama|Panamá',
  })
}`

  if (code.includes('async function selectImportRatesForSelectedPoe(')) {
    code = code.replace(
      /async function selectImportRatesForSelectedPoe\(query: BrowseImportRatesQuery\) \{[\s\S]*?\n\}/,
      panamaSelectHelper,
    )
  } else {
    code = code.split('PricingService.selectImportRates(query)').join('selectImportRatesForSelectedPoe(query)')

    const selectedDestinationAnchor = `const selectedDestination = computed(() => findById(catalogs.poe, form.destinationId))`
    if (!code.includes(selectedDestinationAnchor)) {
      throw new Error('[pricingWizardMaritimePanamaFix] Selected destination anchor not found.')
    }

    code = code.replace(
      selectedDestinationAnchor,
      `${selectedDestinationAnchor}\n\n${panamaSelectHelper}`,
    )
  }

  // Route-aware fallback: if Config does not expose the synthetic POE, the
  // combination Panamá POE + POD outside Panamá is still multimodal.
  code = code.replace(
    /const multimodalAllInPresentation = computed\(\(\) => \{[\s\S]*?\n\}\)\nconst selectedPod =/,
    `const multimodalAllInPresentation = computed(() => shouldUseFclPanamaCostaRicaAllIn({\n  modality: form.modality,\n  shipmentMode: shipmentModeForApi.value,\n  poe: selectedDestination.value,\n  pod: findById(catalogs.pod, form.podId),\n}))\nconst selectedPod =`,
  )

  // ALL IN is mandatory for multimodal or a final POD outside Panama. Do not rewrite the wizard UI/state to
  // force it globally. The wizard owns the route-aware computed rule; keep a
  // compatibility replacement only for older source variants.
  if (code.includes('const multimodalAllInPresentation = computed(() => {')) {
    code = code.replace(
      `useAllInPresentation: allInPresentation.value,`,
      `useAllInPresentation: multimodalAllInPresentation.value,`,
    )
    code = code.replace(
      `useAllInPresentation: true,`,
      `useAllInPresentation: multimodalAllInPresentation.value,`,
    )
  }

  return code
}

export function pricingWizardMaritimePanamaFix(): Plugin {
  return {
    name: 'dhole-pricing-wizard-maritime-panama-fix',
    transform(source, id) {
      if (id.includes('?')) return null
      const normalizedId = id.replaceAll('\\', '/').split('?')[0]
      if (!normalizedId.endsWith(WIZARD_PATH)) return null
      return { code: patchWizard(source), map: null }
    },
  }
}
