import type { Plugin } from 'vite'

const WIZARD_PATH = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'

function replaceOne(source: string, anchor: string, replacement: string, label: string) {
  const count = source.split(anchor).length - 1
  if (count !== 1) {
    if (
      count === 0
      && source.includes('dhole-existing-rate-ui-b19404f-current-compat')
    ) {
      return source
    }
    throw new Error(`[pricingCommercialAutomation20260906Fixed] Expected one ${label}, found ${count}.`)
  }
  return source.replace(anchor, replacement)
}

function patchWizard(source: string) {
  let code = source

  // Completing a seller request sends the rate and closes the request atomically.
  if (code.includes("'/attach-rate'")) {
    code = code.replace("'/attach-rate'", "'/complete-rate'")
  }

  // Persist the real POD as the commercial destination while retaining POE/POD in request context.
  code = replaceOne(
    code,
    `  const origin = selectedOrigin.value\n  const destination = selectedDestination.value\n  const equipment = selectedEquipment.value`,
    `  const origin = selectedOrigin.value\n  const destination = selectedDestination.value\n  const finalDestination = selectedPod.value\n  const equipment = selectedEquipment.value`,
    'seller POD selection',
  )
  code = replaceOne(
    code,
    `          originName: displayValue(origin),\n          destinationName: displayValue(destination),`,
    `          originName: displayValue(origin),\n          destinationName: finalDestination ? displayValue(finalDestination) : displayValue(destination),`,
    'seller POD destination name',
  )

  const sellerLabelAnchor = `const sellerExecutiveLabel = computed(() => {`
  const fclState = `interface FclExtraContainerRow {
  key: string
  containerTypeId: string
  quantity: number
  freightCostAmount: number
  freightSaleAmount: number
  freightTouched: boolean
}

const fclExtraContainers = ref<FclExtraContainerRow[]>([])

function fclContainerItem(containerTypeId: string) {
  return catalogs.containers.find((item) => item.id === containerTypeId) ?? null
}

function fclContainerName(containerTypeId: string) {
  const item = fclContainerItem(containerTypeId)
  return item ? (displayValue(item) || item.label || item.code) : 'Contenedor'
}

const fclContainerOptions = computed(() => catalogs.containers.map((item) => ({
  value: item.id,
  label: displayValue(item) || item.label || item.code,
})))

function fclExtraContainerOptions(rowKey: string) {
  const primaryId = form.equipmentId
  const selectedByOthers = new Set(
    fclExtraContainers.value
      .filter((row) => row.key !== rowKey)
      .map((row) => row.containerTypeId)
      .filter(Boolean),
  )
  const current = fclExtraContainers.value.find((row) => row.key === rowKey)?.containerTypeId
  return fclContainerOptions.value.filter((option) =>
    option.value === current || (option.value !== primaryId && !selectedByOthers.has(option.value)),
  )
}

function addFclContainer() {
  const used = new Set([form.equipmentId, ...fclExtraContainers.value.map((row) => row.containerTypeId)].filter(Boolean))
  const next = catalogs.containers.find((item) => !used.has(item.id))
  fclExtraContainers.value.push({
    key: crypto.randomUUID(),
    containerTypeId: next?.id ?? '',
    quantity: 1,
    freightCostAmount: number(form.freightCost),
    freightSaleAmount: number(form.freightSale),
    freightTouched: false,
  })
}

function removeFclContainer(key: string) {
  fclExtraContainers.value = fclExtraContainers.value.filter((row) => row.key !== key)
}

const fclContainerAllocations = computed(() => {
  if (shipmentModeForApi.value !== 'Fcl') return []
  const primary = selectedEquipment.value
  if (!primary) return []

  const rows = [{
    containerTypeId: primary.id,
    containerTypeName: displayValue(primary) || primary.label || primary.code,
    containerTypeCode: primary.code,
    quantity: Math.max(1, Math.trunc(number(form.equipmentQuantity))),
    freightCostAmount: number(form.freightCost),
    freightSaleAmount: number(form.freightSale),
  }]

  const used = new Set([primary.id])
  fclExtraContainers.value.forEach((row) => {
    if (!row.containerTypeId || used.has(row.containerTypeId)) return
    const item = fclContainerItem(row.containerTypeId)
    if (!item) return
    used.add(item.id)
    rows.push({
      containerTypeId: item.id,
      containerTypeName: displayValue(item) || item.label || item.code,
      containerTypeCode: item.code,
      quantity: Math.max(1, Math.trunc(number(row.quantity))),
      freightCostAmount: number(row.freightCostAmount),
      freightSaleAmount: number(row.freightSaleAmount),
    })
  })

  return rows
})

const fclContainerTotal = computed(() =>
  fclContainerAllocations.value.reduce((total, row) => total + row.quantity, 0),
)

const fclContainerTeu = computed(() =>
  fclContainerAllocations.value.reduce((total, row) => {
    const descriptor = normalizeCatalogValue(row.containerTypeCode + ' ' + row.containerTypeName)
    const multiplier = /(^|\\D)20(\\D|$)/.test(descriptor) ? 1 : 2
    return total + row.quantity * multiplier
  }, 0),
)

function restoreRequestedFclContainers(value: unknown) {
  if (!Array.isArray(value) || shipmentModeForApi.value !== 'Fcl') {
    fclExtraContainers.value = []
    return
  }
  const rows = value as Array<Record<string, unknown>>
  fclExtraContainers.value = rows
    .filter((row) => String(row.containerTypeId ?? '') && String(row.containerTypeId ?? '') !== form.equipmentId)
    .map((row) => ({
      key: crypto.randomUUID(),
      containerTypeId: String(row.containerTypeId ?? ''),
      quantity: Math.max(1, Math.trunc(number(row.quantity))),
      freightCostAmount: number(row.freightCostAmount),
      freightSaleAmount: number(row.freightSaleAmount),
      freightTouched: false,
    }))
}

function isFreeDayCommercialTerm(value: string) {
  const text = normalizeCatalogValue(value)
  return text.includes('dias libres') && (text.includes('contenedor') || text.includes('container'))
}

function isEditableExwPickup(line: { name?: string | null }) {
  const incoterm = normalizeCatalogValue(selectedIncoterm.value ? displayValue(selectedIncoterm.value) : '')
  if (!incoterm.includes('exw')) return false
  const name = normalizeCatalogValue(String(line.name ?? ''))
  return name.includes('pickup') || name.includes('pick up') || name.includes('recoleccion')
}

watch(
  () => [form.shipmentMode, form.equipmentId] as const,
  ([mode]) => {
    if (String(mode).trim().toUpperCase() !== 'FCL') fclExtraContainers.value = []
    else fclExtraContainers.value = fclExtraContainers.value.filter((row) => row.containerTypeId !== form.equipmentId)
  },
)

watch(
  () => [form.selectedImportRateId, form.freightCost, form.freightSale] as const,
  () => {
    if (shipmentModeForApi.value !== 'Fcl') return
    fclExtraContainers.value.forEach((row) => {
      if (row.freightTouched) return
      row.freightCostAmount = number(form.freightCost)
      row.freightSaleAmount = number(form.freightSale)
    })
  },
)

`
  code = replaceOne(code, sellerLabelAnchor, fclState + sellerLabelAnchor, 'FCL mix state')

  // Pickup/Recolección is an origin-side charge regardless of legacy POE metadata.
  // Newer wizard code centralizes this in explicitSectionFromName(), so this legacy
  // transform is only needed when that helper is not present.
  if (!code.includes('function explicitSectionFromName(')) {
    const sectionAnchor = `function sectionForCost(cost: CostSelectDto): RateSection {\n  const byPortRole = sectionFromPortRole(cost.portRole, cost.costDetailType)`
    const sectionReplacement = `function sectionForCost(cost: CostSelectDto): RateSection {\n  const normalizedCostName = normalizeCatalogValue(cost.name)\n  if (normalizedCostName.includes('pickup') || normalizedCostName.includes('pick up') || normalizedCostName.includes('recoleccion')) {\n    return 'pickup_origin'\n  }\n  const byPortRole = sectionFromPortRole(cost.portRole, cost.costDetailType)`
    code = replaceOne(code, sectionAnchor, sectionReplacement, 'pickup origin classification')
  }

  // EXW pickup cost and sale are explicitly editable, including fixed/master-cost rows.
  code = code.split(`:disabled="line.costDetailType === 'AgentCharge' || line.costType !== 'Variable'"`).join(
    `:disabled="!isEditableExwPickup(line) && (line.costDetailType === 'AgentCharge' || line.costType !== 'Variable')"`,
  )
  code = code.split(`:disabled="line.costDetailType === 'AgentCharge'"`).join(
    `:disabled="line.costDetailType === 'AgentCharge' && !isEditableExwPickup(line)"`,
  )

  // Mixed FCL generic charges use all containers/TEU instead of only the first selected type.
  const quantityAnchor = code.includes(`function quantityForChargeBasis(basis: ChargeBasis, conditions: readonly string[] | null | undefined = []) {`)
    ? `function quantityForChargeBasis(basis: ChargeBasis, conditions: readonly string[] | null | undefined = []) {`
    : `function quantityForChargeBasis(basis: ChargeBasis) {`
  code = replaceOne(
    code,
    quantityAnchor,
    `${quantityAnchor}\n  if (shipmentModeForApi.value === 'Fcl' && basis === 'PerContainer') return Math.max(1, fclContainerTotal.value)\n  if (shipmentModeForApi.value === 'Fcl' && basis === 'PerTeu') return Math.max(1, fclContainerTeu.value)`,
    'FCL quantity basis',
  )

  // A quote without a confirmed port maneuver must disclose both possible charges
  // under "Sujeta a". The seller's selection takes precedence in request handoffs.
  const portHandlingHelper = `function reconcilePendingPortHandling(subjectTo: string[]) {
  if (
    shipmentModeForApi.value !== 'Fcl'
    || form.modality !== 'Maritime'
    || !normalizeCatalogValue(direction.value).includes('importacion')
  ) return subjectTo

  const selectedMode = (props.rateRequestId ? requestedPortHandlingMode.value : '') || form.portHandlingMode
  const isAlternative = (term: string) => {
    const normalized = normalizeCatalogValue(term)
    return normalized.includes('anticipado') && normalized.includes('redestino')
  }

  // Once the seller or Pricing has selected a maneuver, the alternative charge
  // must not remain in the conditional commercial terms.
  if (selectedMode) return subjectTo.filter((term) => !isAlternative(term))
  if (subjectTo.some(isAlternative)) return subjectTo

  const route = normalizeCatalogValue([
    displayValue(selectedOrigin.value),
    displayValue(selectedDestination.value),
    displayValue(resolvePodForDestination()),
  ].filter(Boolean).join(' '))
  const pendingCharge = route.includes('moin')
    ? 'Anticipado USD 125 + IVA o Redestino USD 65 + IVA'
    : 'Anticipado USD 150 + IVA o Redestino USD 65 + IVA'
  return [...subjectTo, pendingCharge]
}`
  code = replaceOne(
    code,
    'async function saveRate() {',
    portHandlingHelper + '\n\nasync function saveRate() {',
    'pending FCL port handling terms helper',
  )

  // Terms follow the real charge lines plus the exact free days from the selected rate.
  const draftAssignmentAnchor = `  draftCommercialTerms.value = { includes, subjectTo, excludes }\n  draftCommercialTermsInitialized.value = true`
  const draftAssignmentReplacement = `  const linkedIncludes = uniqueCommercialTerms([\n    ...includes.filter((text) => !isFreeDayCommercialTerm(text)),\n    ...includedLines.value.map((line) => line.name),\n  ]).filter((text) => !isFreeDayCommercialTerm(text))\n  const linkedIncludeKeys = new Set(linkedIncludes.map((text) => commercialTermKey(text) || normalizeCatalogValue(text)))\n  const linkedExcludedOptionalKeys = new Set(\n    rateLines.value\n      .filter((line) => line.optional && !line.included)\n      .map((line) => commercialTermKey(line.name) || normalizeCatalogValue(line.name)),\n  )\n  const linkedSubjectTo = uniqueCommercialTerms([\n    ...subjectTo.filter((text) => !isFreeDayCommercialTerm(text)),\n  ]).filter((text) => {\n    const key = commercialTermKey(text) || normalizeCatalogValue(text)\n    return !linkedIncludeKeys.has(key) && !linkedExcludedOptionalKeys.has(key) && !isFreeDayCommercialTerm(text)\n  })\n  linkedSubjectTo.splice(0, linkedSubjectTo.length, ...reconcilePendingPortHandling(linkedSubjectTo))\n  if (shipmentModeForApi.value === 'Fcl' && number(form.freeDays) > 0) {\n    linkedSubjectTo.push(Math.trunc(number(form.freeDays)) + ' días libres de contenedor')\n  }\n  const linkedSubjectKeys = new Set(linkedSubjectTo.map((text) => commercialTermKey(text) || normalizeCatalogValue(text)))\n  const linkedExcludes = uniqueCommercialTerms(excludes)\n    .filter((text) => !isFreeDayCommercialTerm(text))\n    .filter((text) => {\n      const key = commercialTermKey(text) || normalizeCatalogValue(text)\n      return !linkedIncludeKeys.has(key) && !linkedSubjectKeys.has(key)\n    })\n  draftCommercialTerms.value = { includes: linkedIncludes, subjectTo: linkedSubjectTo, excludes: linkedExcludes }\n  draftCommercialTermsInitialized.value = true`
  code = replaceOne(code, draftAssignmentAnchor, draftAssignmentReplacement, 'dynamic draft commercial terms')

  const includeTermsAnchor = `  const includeTerms = uniqueTermLines([\n    ...commercialTerms.includes.map((item) => item.text),\n    ...(lclSelectedSource.value?.includes ?? []),\n  ])`
  const includeTermsReplacement = `  const includeTerms = uniqueTermLines([\n    ...commercialTerms.includes.map((item) => item.text),\n    ...(lclSelectedSource.value?.includes ?? []),\n    ...includedLines.value.map((line) => line.name),\n  ]).filter((text) => !isFreeDayCommercialTerm(text))`
  code = replaceOne(code, includeTermsAnchor, includeTermsReplacement, 'persist linked includes')

  const subjectTermsAnchor = `  const subjectTerms = uniqueTermLines([\n    ...commercialTerms.subjectTo.map((item) => item.text),\n    ...(lclSelectedSource.value?.subjectTo ?? []),\n    !ltlCargoMode.value && form.dangerousCargo ? 'Carga peligrosa' : null,\n    form.nonStackable ? 'Carga no estibable' : null,\n    !ltlCargoMode.value && form.overweight ? 'Sobrepeso' : null,\n  ]).filter((text) => !includeKeys.has(commercialTermKey(text)))`
  const subjectTermsReplacement = `  const subjectTerms = uniqueTermLines([\n    ...commercialTerms.subjectTo.map((item) => item.text),\n    ...(lclSelectedSource.value?.subjectTo ?? []),\n    !ltlCargoMode.value && form.dangerousCargo ? 'Carga peligrosa' : null,\n    form.nonStackable ? 'Carga no estibable' : null,\n    !ltlCargoMode.value && form.overweight ? 'Sobrepeso' : null,\n  ]).filter((text) => {\n    const key = commercialTermKey(text)\n    return !includeKeys.has(key) && !excludedOptionalTermKeys.has(key) && !isFreeDayCommercialTerm(text)\n  })\n  subjectTerms.splice(0, subjectTerms.length, ...reconcilePendingPortHandling(subjectTerms))\n  if (shipmentModeForApi.value === 'Fcl' && number(form.freeDays) > 0) {\n    subjectTerms.push(Math.trunc(number(form.freeDays)) + ' días libres de contenedor')\n  }`
  code = replaceOne(code, subjectTermsAnchor, subjectTermsReplacement, 'persist dynamic subject terms')

  const excludeFilterAnchor = `  ]).filter((text) => {\n    const key = commercialTermKey(text)\n    return !includeKeys.has(key) && !subjectKeys.has(key)\n  })`
  const excludeFilterReplacement = `  ]).filter((text) => {\n    if (isFreeDayCommercialTerm(text)) return false\n    const key = commercialTermKey(text)\n    return !includeKeys.has(key) && !subjectKeys.has(key)\n  })`
  code = replaceOne(code, excludeFilterAnchor, excludeFilterReplacement, 'remove static free days from excludes')

  // Seller request keeps the complete FCL distribution and explicit route context.
  const requestFormAnchor = `            form: JSON.parse(JSON.stringify(form)),`
  code = replaceOne(
    code,
    requestFormAnchor,
    `            form: JSON.parse(JSON.stringify({ ...form, fclContainers: fclContainerAllocations.value })),`,
    'seller FCL request persistence',
  )

  const requestHydrateAnchor = `    if (request.payload?.form) Object.assign(form, request.payload.form)`
  code = replaceOne(
    code,
    requestHydrateAnchor,
    `    if (request.payload?.form) {\n      Object.assign(form, request.payload.form)\n      restoreRequestedFclContainers((request.payload.form as Record<string, unknown>).fclContainers)\n      const routeContext = (request.payload as unknown as { requestContext?: Record<string, unknown> })?.requestContext\n      const poeId = String(routeContext?.poeId ?? '').trim()\n      const podId = String(routeContext?.podId ?? '').trim()\n      if (poeId) form.destinationId = poeId\n      if (podId) form.podId = podId\n    }`,
    'seller FCL/POD request restore',
  )

  const requestContextAnchor = `              equipmentQuantity: Math.max(1, Number(form.equipmentQuantity || 1)),`
  code = replaceOne(
    code,
    requestContextAnchor,
    `              poeId: destination.id,\n              poeName: displayValue(destination),\n              podId: finalDestination?.id ?? form.podId ?? null,\n              podName: finalDestination ? displayValue(finalDestination) : null,\n              equipmentQuantity: form.modality === 'Air' ? (equipment ? Math.max(1, Math.trunc(number(form.equipmentQuantity))) : 0) : shipmentModeForApi.value === 'Fcl' ? Math.max(1, fclContainerTotal.value) : Math.max(1, Number(form.equipmentQuantity || 1)),\n              containers: fclContainerAllocations.value.map((row) => ({\n                containerTypeId: row.containerTypeId,\n                containerTypeName: row.containerTypeName,\n                containerTypeCode: row.containerTypeCode,\n                quantity: row.quantity,\n              })),`,
    'seller FCL/POD request context',
  )

  // Persist every FCL equipment allocation while keeping the legacy first-container snapshot.
  const containerQuantityAnchor = `      containerQuantity: consolidatedCargoMode.value ? 0 : form.equipmentQuantity,`
  code = replaceOne(
    code,
    containerQuantityAnchor,
    `      containerQuantity: consolidatedCargoMode.value ? 0 : shipmentModeForApi.value === 'Fcl' ? Math.max(1, fclContainerTotal.value) : form.equipmentQuantity,`,
    'FCL total container quantity',
  )

  const containersAnchor = `      containers: consolidatedCargoMode.value\n        ? []\n        : [\n            {\n              containerTypeId: equipment!.id,\n              containerTypeName: equipmentName,\n              containerTypeCode: equipment!.code,\n              quantity: form.equipmentQuantity,\n            },\n          ],`
  const containersReplacement = `      containers: consolidatedCargoMode.value\n        ? []\n        : shipmentModeForApi.value === 'Fcl'\n          ? fclContainerAllocations.value.map((row) => ({\n              containerTypeId: row.containerTypeId,\n              containerTypeName: row.containerTypeName,\n              containerTypeCode: row.containerTypeCode,\n              quantity: row.quantity,\n            }))\n          : [\n              {\n                containerTypeId: equipment!.id,\n                containerTypeName: equipmentName,\n                containerTypeCode: equipment!.code,\n                quantity: form.equipmentQuantity,\n              },\n            ],`
  code = replaceOne(code, containersAnchor, containersReplacement, 'FCL container allocations payload')

  // A mixed FCL needs one freight detail per equipment type.
  const detailsEndAnchor = `  }))\n\n  const includedNameKeys = new Set(`
  const detailsEndReplacement = `  }))\n\n  if (shipmentModeForApi.value === 'Fcl' && fclContainerAllocations.value.length > 1) {\n    const freightIndex = details.findIndex((detail) => detail.costDetailType === 'Freight')\n    if (freightIndex >= 0) {\n      const baseFreight = details[freightIndex]\n      const mixedFreightDetails = fclContainerAllocations.value.map((allocation, index) => ({\n        ...baseFreight,\n        costId: index === 0 ? baseFreight.costId : null,\n        name: baseFreight.name + ' · ' + allocation.containerTypeName,\n        chargeBasis: 'PerContainer' as ChargeBasis,\n        costAmount: allocation.freightCostAmount,\n        saleAmount: allocation.freightSaleAmount,\n        quantity: allocation.quantity,\n        notes: [baseFreight.notes, 'Flete específico para ' + allocation.quantity + ' × ' + allocation.containerTypeName].filter(Boolean).join(' · '),\n      }))\n      details.splice(freightIndex, 1, ...mixedFreightDetails)\n    }\n  }\n\n  const includedNameKeys = new Set(`
  code = replaceOne(code, detailsEndAnchor, detailsEndReplacement, 'mixed FCL freight details')

  const resetAnchor = `function resetWizard() {\n  step.value = 1`
  code = replaceOne(code, resetAnchor, `function resetWizard() {\n  fclExtraContainers.value = []\n  step.value = 1`, 'reset FCL mix')

  // FCL mix controls appear directly after the primary equipment selector.
  const row4Anchor = `            <!-- Fila 4: Incoterm y fecha de carga lista. -->`
  const mixUi = `            <div v-if="shipmentModeForApi === 'Fcl'" class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 md:p-5">\n              <div class="flex flex-wrap items-center justify-between gap-3">\n                <div>\n                  <p class="font-black">Distribución de contenedores FCL</p>\n                  <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">Puede combinar varios tipos en la misma cotización, por ejemplo 1 × 20DV + 5 × 40HC.</p>\n                </div>\n                <DhButton variant="secondary" :disabled="!selectedEquipment" @click="addFclContainer"><Plus class="h-4 w-4" /> Añadir contenedor</DhButton>\n              </div>\n\n              <div v-if="selectedEquipment" class="mt-4 space-y-3">\n                <div class="grid gap-3 rounded-xl border border-[var(--dh-border)] p-3 md:grid-cols-[minmax(0,1fr)_160px] md:items-end">\n                  <div>\n                    <span class="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Contenedor principal</span>\n                    <strong class="mt-1 block">{{ displayValue(selectedEquipment) }}</strong>\n                  </div>\n                  <DhInput v-model.number="form.equipmentQuantity" type="number" min="1" label="Cantidad" />\n                </div>\n\n                <div v-for="row in fclExtraContainers" :key="row.key" class="grid gap-3 rounded-xl border border-[var(--dh-border)] p-3 md:grid-cols-[minmax(0,1fr)_160px_auto] md:items-end">\n                  <DhSelect v-model="row.containerTypeId" label="Contenedor adicional" :options="fclExtraContainerOptions(row.key)" />\n                  <DhInput v-model.number="row.quantity" type="number" min="1" label="Cantidad" />\n                  <DhButton variant="danger" @click="removeFclContainer(row.key)">Quitar</DhButton>\n                </div>\n              </div>\n\n              <p v-if="selectedEquipment" class="mt-3 text-xs font-black text-[var(--dh-primary)]">\n                Total: {{ fclContainerTotal }} contenedores · {{ fclContainerTeu }} TEU\n              </p>\n            </div>\n\n`
  code = replaceOne(code, row4Anchor, mixUi + row4Anchor, 'FCL mix UI')

  const providerSummaryAnchor = `          <div class="crystal-route-summary grid gap-3 md:grid-cols-4">`
  const freightMixUi = `          <div v-if="shipmentModeForApi === 'Fcl' && fclExtraContainers.length" class="crystal-soft space-y-3 p-4 md:p-5">\n            <div>\n              <p class="font-black">Flete internacional por tipo de contenedor</p>\n              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">El contenedor principal usa los valores superiores. Los adicionales se inicializan con ese flete y pueden modificarse individualmente.</p>\n            </div>\n            <div v-for="row in fclExtraContainers" :key="'freight:' + row.key" class="grid gap-3 rounded-xl border border-[var(--dh-border)] p-3 md:grid-cols-[minmax(0,1fr)_180px_180px] md:items-end">\n              <div>\n                <span class="text-[10px] font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">{{ row.quantity }} × contenedor</span>\n                <strong class="mt-1 block">{{ fclContainerName(row.containerTypeId) }}</strong>\n              </div>\n              <DhInput v-model.number="row.freightCostAmount" type="number" min="0" step="0.01" label="Flete · costo" @update:model-value="row.freightTouched = true" />\n              <DhInput v-model.number="row.freightSaleAmount" type="number" min="0" step="0.01" label="Flete · venta" @update:model-value="row.freightTouched = true" />\n            </div>\n          </div>\n\n`
  code = replaceOne(code, providerSummaryAnchor, freightMixUi + providerSummaryAnchor, 'FCL freight mix UI')

  return code
}

export function pricingCommercialAutomation20260906Fixed(): Plugin {
  return {
    name: 'dhole-pricing-commercial-automation-20260906-fixed',
    enforce: 'pre',
    transform(source, id) {
      if (id.includes('?')) return null
      const normalizedId = id.replaceAll('\\\\', '/').split('?')[0]
      if (!normalizedId.endsWith(WIZARD_PATH)) return null
      return { code: patchWizard(source), map: null }
    },
  }
}
