import type { Plugin } from 'vite'

const WIZARD_PATH = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'
const RATES_VIEW_PATH = '/src/modules/pricing/views/PricingRatesView.vue'

function replaceOne(source: string, anchor: string, replacement: string, label: string) {
  const count = source.split(anchor).length - 1
  if (count !== 1) {
    throw new Error(`[pricingRateEditCreateParity] Expected one ${label}, found ${count}.`)
  }
  return source.replace(anchor, replacement)
}

function replaceRegexOne(source: string, pattern: RegExp, replacement: string, label: string) {
  const matches = source.match(pattern)
  if (!matches) {
    throw new Error(`[pricingRateEditCreateParity] Missing ${label}.`)
  }
  return source.replace(pattern, replacement)
}

function patchWizard(source: string) {
  let code = source

  // Editing starts behind the mandatory update-reason gate. Once the reason is confirmed,
  // the user enters Screen 3 to review route/POE/equipment before selecting a tariff.
  // View-only keeps the persisted full-view screen.
  code = replaceOne(
    code,
    `    step.value = props.viewOnly ? 9 : 8`,
    `    step.value = props.viewOnly ? 9 : 0`,
    'edit initial step',
  )

  code = replaceOne(
    code,
    `  if (props.rateId) {\n    if (step.value < maxStep.value) step.value += 1\n    return\n  }`,
    `  if (props.rateId && props.viewOnly) {\n    if (step.value < maxStep.value) step.value += 1\n    return\n  }`,
    'edit next shortcut',
  )

  // pricingRequirements20260908 creates updateReason before this compatibility layer runs.
  // Keep an explicit confirmation state so the wizard cannot be used before the reason exists.
  code = replaceOne(
    code,
    `const updateReason = ref('')`,
    `const updateReason = ref('')\nconst editReasonConfirmed = ref(false)`,
    'edit reason gate state',
  )

  // Existing-rate drafts must never overwrite the persisted tariff after hydration.
  // A previous browser draft can contain stale booleans and even an invalid step (9/8).
  if (code.includes(`const pricingDraftEnabled = computed(() => !props.viewOnly)`)) {
    code = replaceOne(
      code,
      `const pricingDraftEnabled = computed(() => !props.viewOnly)`,
      `const pricingDraftEnabled = computed(() => !props.viewOnly && !props.rateId)`,
      'edit draft disable',
    )
  }

  // Several earlier compatibility plugins may adjust the comment/body around this helper.
  // Replace the complete function rather than depending on its historical exact text.
  code = replaceRegexOne(
    code,
    /function goToStep\(target: number\) \{[\s\S]*?\n\}/,
    `function goToStep(target: number) {\n  if (target < 1 || target > maxStep.value) return\n  // Visualizar puede recorrer libremente. Crear y Editar usan el mismo flujo guiado.\n  if (props.viewOnly && props.rateId) {\n    step.value = target\n    return\n  }\n  if (target <= step.value) step.value = target\n}`,
    'guided edit step navigation',
  )

  // pricingRequirements20260908 injects the mandatory update-reason field, guard and
  // payload. Turn that field into the entry gate for the edit wizard.
  code = replaceOne(
    code,
    `      <div v-if="!viewOnly" class="mt-4">\n        <label class="block text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Motivo de actualización *</label>\n        <textarea v-model="updateReason" rows="3" class="mt-2 w-full rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3 text-sm font-semibold outline-none focus:border-[var(--dh-primary)]" placeholder="Explique por qué se actualiza esta tarifa. El motivo quedará auditado." />\n      </div>`,
    `      <div v-if="!viewOnly && !editReasonConfirmed && !automaticModificationReason" class="mt-4">\n        <label class="block text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Motivo de actualización *</label>\n        <textarea v-model="updateReason" rows="3" class="mt-2 w-full rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3 text-sm font-semibold outline-none focus:border-[var(--dh-primary)]" placeholder="Explique por qué se actualiza esta tarifa. El motivo quedará auditado." />\n        <div class="mt-3 flex justify-end">\n          <DhButton :disabled="updateReason.trim().length < 5" @click="confirmEditReason">Continuar a Pantalla 3 <ChevronRight class="h-4 w-4" /></DhButton>\n        </div>\n      </div>\n      <div v-else-if="!viewOnly && !automaticModificationReason" class="mt-4 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3">\n        <div class="flex flex-wrap items-center justify-between gap-3">\n          <div class="min-w-0">\n            <p class="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Motivo de actualización</p>\n            <p class="mt-1 whitespace-pre-wrap text-sm font-bold">{{ updateReason }}</p>\n          </div>\n          <DhButton variant="secondary" @click="reopenEditReason">Cambiar motivo</DhButton>\n        </div>\n      </div>\n      <div v-else-if="!viewOnly && automaticModificationReason" class="mt-4 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3">\n        <p class="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Motivo de actualización</p>\n        <p class="mt-1 text-sm font-bold">{{ automaticModificationReason }}</p>\n      </div>`,
    'edit reason gate UI',
  )

  const sharedStepperAnchor = `    <PricingWizardStepper\n`
  if (code.includes(sharedStepperAnchor)) {
    code = replaceOne(
      code,
      sharedStepperAnchor,
      `    <PricingWizardStepper\n      v-if="!isEditing || viewOnly || editReasonConfirmed"\n`,
      'edit reason shared stepper gate',
    )
  } else {
    code = replaceOne(
      code,
      `    <div class="crystal-stepbar grid grid-cols-2 gap-2 p-2 sm:grid-cols-4" :class="viewOnly ? 'xl:grid-cols-9' : 'xl:grid-cols-8'">`,
      `    <div v-if="!isEditing || viewOnly || editReasonConfirmed" class="crystal-stepbar grid grid-cols-2 gap-2 p-2 sm:grid-cols-4" :class="viewOnly ? 'xl:grid-cols-9' : 'xl:grid-cols-8'">`,
      'edit reason stepbar gate',
    )
  }

  const rawFooterAnchor = `    <div class="crystal-footer flex items-center justify-between gap-3 p-3">`
  const screenZeroFooterAnchor = `    <div v-if="isEditing || entryLogisticsService || step !== 1" class="crystal-footer flex items-center justify-between gap-3 p-3">`
  if (code.includes(screenZeroFooterAnchor)) {
    code = replaceOne(
      code,
      screenZeroFooterAnchor,
      `    <div v-if="(isEditing || entryLogisticsService || step !== 1) && (!isEditing || viewOnly || editReasonConfirmed)" class="crystal-footer flex items-center justify-between gap-3 p-3">`,
      'edit reason transformed footer gate',
    )
  } else {
    code = replaceOne(
      code,
      rawFooterAnchor,
      `    <div v-if="!isEditing || viewOnly || editReasonConfirmed" class="crystal-footer flex items-center justify-between gap-3 p-3">`,
      'edit reason footer gate',
    )
  }

  const hydrateAnchor = `async function hydrateExistingRate() {`
  const hydrateHelpers = `function confirmEditReason() {\n  const reason = updateReason.value.trim()\n  if (reason.length < 5) {\n    toastStore.warning('Motivo requerido', 'Indique un motivo de al menos 5 caracteres antes de continuar.')\n    return\n  }\n  updateReason.value = reason\n  editReasonConfirmed.value = true\n  step.value = 3\n}\n\nfunction reopenEditReason() {\n  if (props.viewOnly) return\n  editReasonConfirmed.value = false\n  step.value = 0\n}\n\nfunction persistedEditTermLines(value?: string | null) {\n  return String(value ?? '')\n    .split(/\\r?\\n/)\n    .map((line) => normalizeCatalogValue(line))\n    .filter(Boolean)\n}\n\nfunction persistedEditTermContains(lines: string[], ...terms: string[]) {\n  const normalizedTerms = terms.map((term) => normalizeCatalogValue(term)).filter(Boolean)\n  return lines.some((line) => normalizedTerms.some((term) => line.includes(term)))\n}\n\nfunction hydrateEditSelectionsFromRate(rate: RateDto) {\n  // Rehidratar desde datos persistidos, nunca desde opcionales configurados no seleccionados.\n  const subjectLines = persistedEditTermLines(rate.subjectTo)\n  const includeLines = persistedEditTermLines(rate.includes)\n  const details = rate.rateDetails ?? []\n  const services = rate.services ?? []\n\n  const optionalDetailLines = details\n    .filter((detail) => normalizeCatalogValue(String(detail.costType ?? '')) === 'optional')\n    .map((detail) => normalizeCatalogValue(String(detail.name ?? '')))\n    .filter(Boolean)\n  const serviceLines = services\n    .map((service) => normalizeCatalogValue(\`\${service.code ?? ''} \${service.name ?? ''}\`))\n    .filter(Boolean)\n\n  const hasOptionalDetail = (...terms: string[]) => persistedEditTermContains(optionalDetailLines, ...terms)\n  const hasService = (...terms: string[]) => persistedEditTermContains(serviceLines, ...terms)\n  const hasConfiguredOperationalCondition = (condition: string) => details.some((detail) => {\n    if (!detail.costId || normalizeCatalogValue(String(detail.costType ?? '')) !== 'optional') return false\n    const configured = costs.value.find((cost) => cost.id === detail.costId)\n    return (configured?.operationalConditions ?? []).some((value) => String(value) === condition)\n  })\n  const hasOptionalInlandParty = (party: 'merchant' | 'naviera' | 'carrier') => optionalDetailLines.some((line) =>\n    line.includes('inland') && line.includes(party),\n  )\n\n  // Services Y los RateDetails opcionales persistidos son evidencia de una selección real.\n  // Subject To solo se usa como último fallback para tarifas históricas sin esas señales.\n  // Así "Sobrepeso (Merchant)" rehidrata Sobrepeso aunque el servicio OVERWEIGHT no haya\n  // quedado guardado, sin volver a activar Carga Peligrosa por un texto genérico de Subject To.\n  const dangerousPersisted = hasService('DANGEROUS_CARGO', 'carga peligrosa', 'dangerous cargo', 'hazmat')\n    || hasOptionalDetail('carga peligrosa', 'dangerous cargo', 'hazmat')\n  const overweightPersisted = hasService('OVERWEIGHT', 'sobrepeso', 'sobre peso', 'overweight', 'over weight')\n    || hasOptionalDetail('sobrepeso', 'sobre peso', 'overweight', 'over weight')\n\n  if (services.length > 0 || optionalDetailLines.length > 0) {\n    form.dangerousCargo = dangerousPersisted\n    form.overweight = overweightPersisted\n  } else {\n    form.dangerousCargo = persistedEditTermContains(subjectLines, 'carga peligrosa', 'dangerous cargo', 'hazmat')\n    form.overweight = persistedEditTermContains(subjectLines, 'sobrepeso', 'sobre peso', 'overweight', 'over weight')\n  }\n\n  form.nonStackable = hasService('NON_STACKABLE', 'carga no estibable', 'non stackable', 'nonstackable')\n    || hasOptionalDetail('carga no estibable', 'non stackable', 'nonstackable')\n    || persistedEditTermContains(subjectLines, 'carga no estibable', 'non stackable', 'nonstackable')\n\n  const merchantFromDetails = hasConfiguredOperationalCondition('MerchantHaulage')\n    || hasOptionalInlandParty('merchant')\n    || hasOptionalDetail(\n      'merchant haulage',\n      'inland gam merchant',\n      'gate + inland gam merchant',\n      'gate in merchant',\n      'merchant',\n    )\n  const carrierFromDetails = hasConfiguredOperationalCondition('CarrierHaulage')\n    || hasOptionalInlandParty('naviera')\n    || hasOptionalInlandParty('carrier')\n    || hasOptionalDetail(\n      'carrier haulage',\n      'inland gam naviera',\n      'inland moin a gam naviera',\n      'retiro vacio gam naviera',\n    )\n  const merchantFromIncludes = persistedEditTermContains(\n    includeLines,\n    'merchant haulage',\n    'inland gam merchant',\n    'gate + inland gam merchant',\n    'gate in merchant',\n    'merchant',\n  )\n  const carrierFromIncludes = persistedEditTermContains(\n    includeLines,\n    'carrier haulage',\n    'inland gam naviera',\n    'retiro vacio gam naviera',\n  )\n\n  if (merchantFromDetails !== carrierFromDetails) {\n    form.merchantHaulage = merchantFromDetails\n    form.carrierHaulage = carrierFromDetails\n  } else if (merchantFromIncludes !== carrierFromIncludes) {\n    form.merchantHaulage = merchantFromIncludes\n    form.carrierHaulage = carrierFromIncludes\n  } else {\n    form.merchantHaulage = false\n    form.carrierHaulage = false\n  }\n\n  const anticipadoFromDetails = hasOptionalDetail('anticipado')\n  const redestinoFromDetails = hasOptionalDetail('redestino')\n  const anticipadoFromIncludes = persistedEditTermContains(includeLines, 'anticipado')\n  const redestinoFromIncludes = persistedEditTermContains(includeLines, 'redestino')\n\n  if (anticipadoFromDetails !== redestinoFromDetails) {\n    form.portHandlingMode = anticipadoFromDetails ? 'Anticipado' : 'Redestino'\n  } else if (anticipadoFromIncludes !== redestinoFromIncludes) {\n    form.portHandlingMode = anticipadoFromIncludes ? 'Anticipado' : 'Redestino'\n  } else {\n    form.portHandlingMode = ''\n  }\n}\n\nfunction relinkExistingDetailIdsForEdit() {\n  if (!editingRate.value || props.viewOnly) return\n\n  const remaining = [...editingRate.value.rateDetails]\n  const takeMatch = (line: RateLine) => {\n    let index = -1\n    if (line.costId) {\n      index = remaining.findIndex((detail) => detail.costId === line.costId)\n    }\n    if (index < 0) {\n      index = remaining.findIndex((detail) =>\n        detail.costDetailType === line.costDetailType\n        && normalizeCatalogValue(detail.name) === normalizeCatalogValue(line.name),\n      )\n    }\n    if (index < 0 && line.costDetailType === 'Freight') {\n      index = remaining.findIndex((detail) => detail.costDetailType === 'Freight')\n    }\n    if (index < 0) return null\n    const [match] = remaining.splice(index, 1)\n    return match\n  }\n\n  rateLines.value.forEach((line) => {\n    if (line.detailId) return\n    const match = takeMatch(line)\n    if (match) line.detailId = match.id\n  })\n}\n\n${hydrateAnchor}`
  code = replaceOne(code, hydrateAnchor, hydrateHelpers, 'edit hydration helpers')

  // Earlier Vite transforms can rewrite the persisted rate-details assignment
  // (especially for LCL coloaders). Hydrate the saved Screen 4 selections at a
  // stable point immediately before the rate details are reconstructed.
  const screen4HydrationAnchor = `    form.cargoHeightCm = Number(rate.cargoLines?.[0]?.heightCm ?? 0)`
  code = replaceOne(
    code,
    screen4HydrationAnchor,
    `${screen4HydrationAnchor}\n    hydrateEditSelectionsFromRate(rate)`,
    'screen 4 selection hydration',
  )

  // The commercial-terms plugin expands the original step watcher. Insert dedicated edit
  // guards before it: one keeps persisted detail IDs, the other guarantees that hydration
  // finishes behind the reason gate even if older runtime/draft code restored another step.
  const stepWatchAnchor = `watch(step, (value) => {`
  code = replaceOne(
    code,
    stepWatchAnchor,
    `watch(loadingExistingRate, (loading) => {\n  if (!loading && props.rateId && !automaticModificationReason.value && !props.viewOnly && editingRate.value && !editReasonConfirmed.value) {\n    step.value = 0\n  }\n})\n\nwatch(step, (value) => {\n  if (value === 7 && props.rateId && !props.viewOnly) {\n    relinkExistingDetailIdsForEdit()\n  }\n})\n\n${stepWatchAnchor}`,
    'edit hydration and screen 7 guards',
  )

  const pickupPersistenceAnchor = `  const normalizedIncludedLines = orderedCompleteRateLines.value.map((line) => {`
  code = replaceOne(
    code,
    pickupPersistenceAnchor,
    `  if (selectedIncotermCode.value === 'EXW') {\n    if (!pickupLocations.value.length) {\n      step.value = 3\n      toastStore.warning(\n        'Ubicación EXW requerida',\n        'Agregue al menos una recolecta EXW antes de continuar.',\n      )\n      return\n    }\n\n    const invalidPickup = pickupLocations.value.find((pickup) =>\n      !pickup.address.trim(),\n    )\n    if (invalidPickup) {\n      step.value = 3\n      toastStore.warning(\n        'Recolecta EXW incompleta',\n        'Cada recolecta debe tener dirección. Ubicarla en el mapa es opcional. La clasificación fiscal/nacionalizada es opcional.',\n      )\n      return\n    }\n  } else if (selectedIncotermCode.value === 'FCA') {\n    if (!fcaLocationReady.value) {\n      step.value = 3\n      toastStore.warning(\n        'Ubicación FCA requerida',\n        'Seleccione un WHS FCA válido. Un WHS genérico no requiere dirección; sin WHS configurados, indique la dirección de entrega.',\n      )\n      return\n    }\n\n  }\n\n${pickupPersistenceAnchor}`,
    'EXW/FCA pickup persistence guard',
  )
  return code
}

function patchRatesView(source: string) {
  return source
}

export function pricingRateEditCreateParity(): Plugin {
  return {
    name: 'dhole-pricing-rate-edit-create-parity',
    transform(source, id) {
      if (id.includes('?')) return null
      const normalizedId = id.replace(/\\/g, '/').split('?')[0]
      if (normalizedId.endsWith(WIZARD_PATH)) return { code: patchWizard(source), map: null }
      if (normalizedId.endsWith(RATES_VIEW_PATH)) return { code: patchRatesView(source), map: null }
      return null
    },
  }
}
