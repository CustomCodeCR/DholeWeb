import type { Plugin } from 'vite'

const WIZARD = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'
// Miami/air runs earlier in Vite and adds the air branch to the same cargo title.
// Preserve that branch verbatim, and fail if a future transform changes the contract.
export function patchSpecialMaritimeCargoTitle(panel: string): string {
  const legacy = "shipmentModeForApi === 'Ltl' ? 'LTL' : 'LCL'"
  const airAware = "isAirLcl ? 'Aérea' : " + legacy
  const candidates = [legacy, airAware].map(expression => 'Medidas de la carga {{ ' + expression + ' }}')
  const hits = candidates.flatMap((anchor, index) =>
    Array.from({ length: panel.split(anchor).length - 1 }, () => ({ anchor, expression: [legacy, airAware][index]! })))
  if (hits.length !== 1) throw new Error('[special maritime] cargo title missing or ambiguous')
  const { anchor, expression } = hits[0]!
  return panel.replace(anchor, 'Medidas de la carga {{ specialMaritimeMode ? displayValue(selectedEquipment) : (' + expression + ') }}')
}

// Vue handlers contain => inside quoted attributes; do not stop at that >.
export function patchSpecialMaritimePrimaryWeightInput(source: string): string {
  let matches = 0
  const code = source.replace(/<DhInput\b(?:[^"'<>]|"[^"]*"|'[^']*')*\/>/g, tag => {
    if (!/:model-value="fclUnitWeight\(\s*form\.equipmentId,\s*0\s*\)"/.test(tag)) return tag
    if (!tag.includes('setFclUnitWeight(form.equipmentId, 0,')) return tag
    matches++
    const guard = 'specialMaritimeMode && consolidatedCargoLines.length !== 1'
    const existing = /:disabled="([^"]*)"/
    let updated = existing.test(tag)
      ? tag.replace(existing, (_, expression) => ':disabled="(' + expression + ') || (' + guard + ')"')
      : tag.replace('<DhInput', '<DhInput :disabled="' + guard + '"')
    updated = updated.replace(/label="Peso \(kg\) \*"/, ':label="specialMaritimeMode ? (consolidatedCargoLines.length === 1 ? \'Peso total (kg)\' : \'Peso total (editar líneas en pantalla 4)\') : \'Peso (kg) *\'"')
    return updated
  })
  if (!matches) throw new Error('[special maritime] primary weight input missing')
  return code
}

// Put the basis alongside the cost and sale, not inside the cost field wrapper.
export function patchSpecialMaritimeProviderUi(source: string): string {
  const tagPattern = /<DhInput\b(?:[^"'<>]|"[^"]*"|'[^']*')*\/>/g
  const cost = [...source.matchAll(tagPattern)].filter(match => /v-model(?:\.number)?="form\.freightCost"/.test(match[0]))
  if (!cost.length) throw new Error('[special maritime] freight input missing')
  const basis = '<div v-if="specialMaritimeMode" class="min-w-0 space-y-1"><DhSelect v-model="form.specialMaritimeBasis" label="Base de cobro del flete" :options="[{value: \'PerShipment\', label: \'Por embarque\'}, {value: \'PerCbm\', label: \'Por volumen (CBM)\'}]" /><p class="text-xs font-semibold text-[var(--dh-text-muted)]">Volumen físico: {{ lclPhysicalCbm.toFixed(3) }} CBM · Cantidad: {{ specialMaritimeQuantity(form.specialMaritimeBasis).toFixed(3) }}</p><DhButton v-if="!consolidatedCargoLinesReady && !rateRequestId && !modificationRequestId" type="button" variant="secondary" size="sm" @click="step = 4">Completar medidas de carga</DhButton></div>'
  let code = source
  for (const match of cost.reverse()) {
    const index = match.index!
    const wrapper = code.lastIndexOf('<div data-required-field="freightCost"', index)
    const insert = wrapper >= 0 && index - wrapper < 600 && !code.slice(wrapper, index).includes('</div>') ? wrapper : index
    code = code.slice(0, insert) + basis + '\n' + code.slice(insert)
  }
  return code.replaceAll('v-if="shipmentModeForApi === \'Fcl\' && (form.modality === \'Maritime\' || form.modality === \'Multimodal\') && (form.manualRate || !form.selectedImportRateId)"', 'v-if="!specialMaritimeMode && shipmentModeForApi === \'Fcl\' && (form.modality === \'Maritime\' || form.modality === \'Multimodal\') && (form.manualRate || !form.selectedImportRateId)"')
}

// Apply after the legacy pricing transforms; never change existing FCL/LCL rules globally.
export function patchSpecialMaritimeWizard(source: string): string {
  let code = source
  function one(anchor: string, replacement: string) {
    if (code.split(anchor).length !== 2) throw new Error('[special maritime] missing or ambiguous: ' + anchor)
    code = code.replace(anchor, replacement)
  }
  function all(anchor: string, replacement: string) {
    if (!code.includes(anchor)) throw new Error('[special maritime] missing: ' + anchor)
    code = code.replaceAll(anchor, replacement)
  }
  one('<script setup lang="ts">', '<script setup lang="ts">\nimport { isSpecialMaritimeEquipment, specialMaritimeUnitWeightForTotal, specialMaritimeFreightLineBasis, specialMaritimeContainerChargeAllowed, recoverSpecialMaritimeSellerCargo } from "@/modules/pricing/utils/specialMaritimeEquipment"')
  all('freightSale: 0,', 'freightSale: 0,\n    specialMaritimeBasis: "PerShipment" as "PerShipment" | "PerCbm",')
  one("'freightCost', 'freightSale', 'freeDays',", "'freightCost', 'freightSale', 'specialMaritimeBasis', 'freeDays',")
  const selected = 'const selectedEquipment = computed('
  one(selected, 'const specialMaritimeMode = computed(() => isSpecialMaritimeEquipment(findById(equipmentSource.value, form.equipmentId)) && ["Maritime", "Multimodal"].includes(String(form.modality)) && String(form.shipmentMode).toUpperCase() === "FCL")\n' + selected)
  // Primary FCL selector only: additional conventional containers cannot choose special equipment.
  const selector = /(<PricingContainerSelector\s+v-model="form\.equipmentId"\s+transport="maritime")/g
  if ((code.match(selector) ?? []).length !== 1) throw new Error('[special maritime] primary selector not found')
  code = code.replace(selector, '$1\n                      :allow-special-equipment="true"')
  one(':disabled="!canAddFclContainer"', ':disabled="!canAddFclContainer || specialMaritimeMode"')
  // P3 and P4 share the physical lines, never the legacy FCL weight map.
  one('function fclUnitWeight(typeId: string, index: number) {', 'function fclUnitWeight(typeId: string, index: number) {\n  if (specialMaritimeMode.value && typeId === form.equipmentId) return index === 0 ? consolidatedTotalWeightKg.value : 0')
  one('function setFclUnitWeight(typeId: string, index: number, rawValue: number) {', 'function setFclUnitWeight(typeId: string, index: number, rawValue: number) {\n  if (specialMaritimeMode.value && typeId === form.equipmentId) {\n    if (index !== 0 || consolidatedCargoLines.value.length !== 1) return\n    const line = consolidatedCargoLines.value[0]!\n    line.weightKg = specialMaritimeUnitWeightForTotal(rawValue, cargoLineQuantity(line))\n    syncConsolidatedCargoForm()\n    return\n  }')
  one('    const weights = mode === \'Fcl\'\n', '    if (specialMaritimeMode.value) return\n    const weights = mode === \'Fcl\'\n')
  // Scope the editable aggregate to the P3 maritime primary equipment control.
  code = patchSpecialMaritimePrimaryWeightInput(code)
  // The summary in P4 is calculated from the rows, not independently editable.
  code = code.replace(/<DhInput\b[^>]*v-model\.number="form\.cargo(?:WeightKg|Packages)"[^>]*\/>/g, tag => {
    if (!tag.includes('v-if="!consolidatedCargoMode"')) return tag
    return tag.replace('v-if="!consolidatedCargoMode"', 'v-if="!consolidatedCargoMode && !specialMaritimeMode"')
  })
  // Preserve all special cargo rows in the existing Sales handoff contract.
  for (const field of ['consolidatedCargoLines', 'cargoVolumeUnit', 'cargoWeightInputUnit', 'cargoDimensionInputUnit', 'cargoDimensionStorageUnit', 'physicalVolumeCbm', 'billableVolumeCbm', 'chargeableVolumeCbm']) {
    const anchor = field + ': consolidatedCargoMode.value'
    if (code.includes(anchor)) code = code.replaceAll(anchor, field + ': (consolidatedCargoMode.value || specialMaritimeMode.value)')
  }
  one("  if (mode !== 'LCL' && mode !== 'LTL') return", "  if (specialMaritimeMode.value) {\n    if (applySpecialMaritimeSellerCargo(sourceForm, {}, context ?? {})) return\n    return\n  }\n  if (mode !== 'LCL' && mode !== 'LTL') return")
  one('        ...item,\n        key: crypto.randomUUID(),', '        ...item,\n        ...(specialMaritimeMode.value ? { unitType: "Other" as const, isStackable: false, length: cargoDimensionFromCm(number(item.length) * (context?.cargoDimensionStorageUnit === "in" ? 2.54 : 1)), width: cargoDimensionFromCm(number(item.width) * (context?.cargoDimensionStorageUnit === "in" ? 2.54 : 1)), height: cargoDimensionFromCm(number(item.height) * (context?.cargoDimensionStorageUnit === "in" ? 2.54 : 1)) } : {}),\n        key: crypto.randomUUID(),')
  one('  if (!lengthCm || !widthCm || !heightCm) return', '  if (!lengthCm || !widthCm || !heightCm) {\n    if (specialMaritimeMode.value) consolidatedCargoLines.value = [{ ...createConsolidatedCargoLine(), unitType: "Other", isStackable: false, weightKg: Math.max(0, number(sourceForm.cargoWeightKg)) }]\n    return\n  }')
  one('async function saveOpenRequest() {', 'async function saveOpenRequest() {\n  if (!specialMaritimeCargoReady()) return')
  one('async function advanceSequentialWizard() {', 'async function advanceSequentialWizard() {\n  if (step.value >= 5 && !specialMaritimeCargoReady()) return')
  // Existing consolidated line editor and payload are reused without switching ShipmentMode.
  one('function cargoLineBillableCbm(line: ConsolidatedCargoLineUi) {', 'function cargoLineBillableCbm(line: ConsolidatedCargoLineUi) {\n  if (specialMaritimeMode.value) return cargoLinePhysicalCbm(line)')
  one('function cargoLineForcedNonStackable(line: ConsolidatedCargoLineUi) {', 'function cargoLineForcedNonStackable(line: ConsolidatedCargoLineUi) {\n  if (specialMaritimeMode.value) return false')
  one('function syncConsolidatedCargoForm() {', 'function syncConsolidatedCargoForm() {\n  if (specialMaritimeMode.value) {\n    form.cargoPackages = consolidatedTotalPackages.value\n    form.cargoWeightKg = consolidatedTotalWeightKg.value\n    const line = consolidatedCargoLines.value.length === 1 ? consolidatedCargoLines.value[0] : undefined\n    form.cargoLengthCm = line ? cargoDimensionToCm(line.length) : 0\n    form.cargoWidthCm = line ? cargoDimensionToCm(line.width) : 0\n    form.cargoHeightCm = line ? cargoDimensionToCm(line.height) : 0\n    return\n  }')
  one('function hydrateConsolidatedCargoLines(rate: RateDto) {', 'function hydrateConsolidatedCargoLines(rate: RateDto) {\n  if (specialMaritimeMode.value) {\n    const freight = rate.rateDetails.find(detail => detail.costDetailType === "Freight")\n    form.specialMaritimeBasis = freight?.chargeBasis === "PerCbm" ? "PerCbm" : "PerShipment"\n  }')
  one('function consolidatedCargoPayload(commonText = \'\') {', 'function consolidatedCargoPayload(commonText = \'\') {\n  if (specialMaritimeMode.value) return consolidatedCargoLines.value.map((line, index) => ({ description: [line.description || form.cargoDescription, index === 0 ? commonText : ""].filter(Boolean).join(" · "), packages: cargoLineQuantity(line), pallets: 0, weightKg: cargoLineTotalWeightKg(line), lengthCm: cargoDimensionToCm(line.length), widthCm: cargoDimensionToCm(line.width), heightCm: cargoDimensionToCm(line.height), unitType: "Other", isStackable: false }))')
  // Only the cargo hydration function should accept the special mode.
  const hydrate = code.indexOf('function hydrateConsolidatedCargoLines(rate: RateDto) {')
  const hydrateGuard = code.indexOf('if (!consolidatedCargoMode.value) return', hydrate)
  if (hydrateGuard < 0 || hydrateGuard - hydrate > 900) throw new Error('[special maritime] cargo hydration guard missing')
  code = code.slice(0, hydrateGuard) + code.slice(hydrateGuard).replace('if (!consolidatedCargoMode.value) return', 'if (!consolidatedCargoMode.value && !specialMaritimeMode.value) return')
  all('totalVolumeCbm: consolidatedCargoMode.value ? lclPhysicalCbm.value : 0,', 'totalVolumeCbm: (consolidatedCargoMode.value || specialMaritimeMode.value) ? lclPhysicalCbm.value : 0,')
  // Keep the real P4 guard even when another transform changes canNext.
  one('async function next() {', 'async function next() {\n  if (step.value >= 4 && !specialMaritimeCargoReady()) return')
  one('async function saveRate() {', 'async function saveRate() {\n  if (!specialMaritimeCargoReady()) return')
  one('const fclMissingUnitCount = computed(() => {', 'const fclMissingUnitCount = computed(() => {\n  if (specialMaritimeMode.value) return 0')
  one('const fclOverweightUnitCount = computed(() => {', 'const fclOverweightUnitCount = computed(() => {\n  if (specialMaritimeMode.value) return 0')
  one('function defaultChargeBasis(type: CostDetailType): ChargeBasis {', 'function defaultChargeBasis(type: CostDetailType): ChargeBasis {\n  if (specialMaritimeMode.value && type === "Freight") return form.specialMaritimeBasis')
  one('function effectiveChargeBasisForLine(line: RateLine): ChargeBasis {', 'function effectiveChargeBasisForLine(line: RateLine): ChargeBasis {\n  if (specialMaritimeMode.value && specialMaritimeOceanLine(line)) return specialMaritimeFreightLineBasis(line.chargeBasis, form.specialMaritimeBasis)')
  one('function quantityForRateLine(line: RateLine) {', 'function quantityForRateLine(line: RateLine) {\n  if (specialMaritimeMode.value && specialMaritimeOceanLine(line)) return specialMaritimeQuantity(specialMaritimeFreightLineBasis(line.chargeBasis, form.specialMaritimeBasis))')
  one('const providerFreightCost = computed(() =>', 'const providerFreightCost = computed(() =>\n  specialMaritimeMode.value ? number(form.freightCost) * (form.specialMaritimeBasis === "PerCbm" ? lclPhysicalCbm.value : 1) :')
  one('const providerFreightSale = computed(() =>', 'const providerFreightSale = computed(() =>\n  specialMaritimeMode.value ? number(form.freightSale) * (form.specialMaritimeBasis === "PerCbm" ? lclPhysicalCbm.value : 1) :')
  const reconcileStart = code.indexOf('function reconcileFclFreightLines() {')
  const reconcileEnd = code.indexOf('\n}\n', reconcileStart)
  if (reconcileStart < 0 || reconcileEnd < 0) throw new Error('[special maritime] freight reconciliation missing')
  const reconcile = code.slice(reconcileStart, reconcileEnd)
  if (!reconcile.includes("chargeBasis: 'PerContainer' as ChargeBasis")) throw new Error('[special maritime] freight reconciliation basis missing')
  code = code.slice(0, reconcileStart) + reconcile
    .replace("chargeBasis: 'PerContainer' as ChargeBasis", "chargeBasis: (specialMaritimeMode.value ? form.specialMaritimeBasis : 'PerContainer') as ChargeBasis")
    .replace('quantityOverride: allocation.quantity,', 'quantityOverride: specialMaritimeMode.value ? specialMaritimeQuantity(form.specialMaritimeBasis) : allocation.quantity,')
    .replace("noteParts.push('Flete específico para ' + allocation.quantity + ' × ' + allocation.containerTypeName)", "noteParts.push(specialMaritimeMode.value ? 'Flete de carga especial · ' + allocation.containerTypeName : 'Flete específico para ' + allocation.quantity + ' × ' + allocation.containerTypeName)")
    + code.slice(reconcileEnd)
  one('function applicableCost(cost: CostSelectDto) {', 'function applicableCost(cost: CostSelectDto) {\n  if (specialMaritimeMode.value && !specialMaritimeContainerChargeAllowed(cost.chargeBasis)) return false')
  one('const includedLines = computed(() => rateLines.value.filter((line) =>', 'const includedLines = computed(() => rateLines.value.filter(specialMaritimeLineAllowed).filter((line) =>')
  one('function standardSectionLines(section: RateSection) {\n  return rateLines.value.filter(', 'function standardSectionLines(section: RateSection) {\n  return rateLines.value.filter(specialMaritimeLineAllowed).filter(')
  one('const agentLines = computed(() =>\n  rateLines.value.filter(', 'const agentLines = computed(() =>\n  rateLines.value.filter(specialMaritimeLineAllowed).filter(')
  one('async function saveManualOceanFreight() {', 'async function saveManualOceanFreight() {\n  if (specialMaritimeMode.value) { toastStore.warning("Carga especial", "El flete se guarda en la cotización, no como tarifario FCL por contenedor."); return }')
  // Do not use normal container tariff bundles or publish them as special equipment.
  one('async function searchApprovedRates() {', 'async function searchApprovedRates() {\n  if (specialMaritimeMode.value) { availableRates.value = []; selectedFclBundleKey.value = ""; fclSelectedImportRateIds.value = {}; fclRatesByContainer.value = {}; form.selectedImportRateId = ""; form.manualRate = true; return }')
  // Locate the existing LCL cargo panel by its unique rows rather than its styling.
  const rows = code.indexOf('v-for="(line, index) in consolidatedCargoLines"')
  const start = code.lastIndexOf('v-if="consolidatedCargoMode"', rows)
  if (rows < 0 || start < 0 || rows - start > 10000) throw new Error('[special maritime] cargo panel missing')
  // Resolve the panel bounds on the unmodified source before changing its length.
  const panelEnd = code.indexOf('<DhTextarea v-model="form.cargoObservations"', rows)
  if (panelEnd < 0) throw new Error('[special maritime] cargo panel end missing')
  let panel = code.slice(start, panelEnd)
  if (!panel.includes('Volumen físico')) throw new Error('[special maritime] physical metric missing')
  panel = patchSpecialMaritimeCargoTitle(panel.replace('v-if="consolidatedCargoMode"', 'v-if="consolidatedCargoMode || specialMaritimeMode"'))
  panel = panel.replace('v-if="consolidatedCargoMode && !isMiamiLcl && !isAirLcl"', 'v-if="(consolidatedCargoMode || specialMaritimeMode) && !isMiamiLcl && !isAirLcl"')
  panel = panel.replace('Peso total consolidado', "{{ specialMaritimeMode ? 'Peso total de la carga' : 'Peso total consolidado' }}")
  panel = panel.replace('Unidades de carga: {{ consolidatedTotalPackages }} · Tarimas incluidas: {{ consolidatedTotalPallets }}.', 'Unidades de carga: {{ consolidatedTotalPackages }}<span v-if="!specialMaritimeMode"> · Tarimas incluidas: {{ consolidatedTotalPallets }}</span>.')
  // Hide the three LCL commercial metrics and explanatory texts only in this panel.
  panel = panel.replace(/<div class="crystal-metric[^\"]*">(?=\s*<span[^>]*>(?:Volumen facturable|Equivalente por peso|CBM cobrable|CFT cobrable|\{\{ cargoVolumeUnit \}\} cobrable))/g, '<div v-if="!specialMaritimeMode" class="crystal-metric crystal-metric--neutral">')
  panel = panel.replace(/<p class="mt-1 text-xs font-semibold text-\[var\(--dh-text-muted\)\]">/g, '<p v-if="!specialMaritimeMode" class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">')
  code = code.slice(0,start) + panel + code.slice(panelEnd)
  if (code.includes('const usesSelectableCargoUnits = computed(() => consolidatedCargoMode.value)'))
    one('const usesSelectableCargoUnits = computed(() => consolidatedCargoMode.value)', 'const usesSelectableCargoUnits = computed(() => consolidatedCargoMode.value || specialMaritimeMode.value)')
  code = patchSpecialMaritimeProviderUi(code)
  code = code.replace('Tarifas pre-aprobadas disponibles</h2>', "{{ specialMaritimeMode ? 'Navieras para carga especial' : 'Tarifas pre-aprobadas disponibles' }}</h2>")
  code = code.replace('No existe una combinación de tarifas que cubra todos los contenedores</p>', "{{ specialMaritimeMode ? 'Cotización manual de carga especial' : 'No existe una combinación de tarifas que cubra todos los contenedores' }}</p>")
  code = code.replace(/(<p class="mt-2 text-sm text-\[var\(--dh-text-muted\)\]">)([^<]*(?:Revise la cobertura por equipo|Dhole consultó cada tipo de contenedor)[^<]*)(<\/p>)/, (_full, start, original, end) => start + "{{ specialMaritimeMode ? 'Seleccione la naviera para cotizar por volumen físico (CBM) o por embarque. No requiere una tarifa de contenedor.' : " + JSON.stringify(original) .replace(/"/g, "'") + " }}" + end)
  code = code.replace('Añadir naviera manual sin tarifa cargada <span', "{{ specialMaritimeMode ? 'Seleccionar naviera' : 'Añadir naviera manual sin tarifa cargada' }} <span")
  code = code.replace('<span class="ml-2 text-xs font-semibold text-[var(--dh-text-muted)]">Opcional</span>', '<span v-if="!specialMaritimeMode" class="ml-2 text-xs font-semibold text-[var(--dh-text-muted)]">Opcional</span>')
  code = code.replace('<details v-if="multiCarrierSelectionMode" class="order-2', '<details v-if="multiCarrierSelectionMode" :open="specialMaritimeMode || undefined" class="order-2')
  code = code.replace(/<DhButton(?=[^>]*@click="saveOpenRequest")(?=[^>]*:disabled="saving")[^>]*>\{\{ saving \? 'Guardando…' : 'Guardar solicitud abierta' \}\}<\/DhButton>/g, tag => tag.replace('<DhButton', '<DhButton v-if="!specialMaritimeMode"'))
  // Ensure a special shipment remains one legacy equipment reference. Physical pieces live in cargoLines.
  const end = code.lastIndexOf('</script>')
  if (end < 0) throw new Error('[special maritime] script end missing')
  code = code.slice(0,end) + `\nfunction specialMaritimeOceanLine(line: RateLine) {\n  return line.costDetailType === 'Freight' && !/terrestre|land freight/i.test(line.name)\n}\nfunction specialMaritimeQuantity(basis: 'PerShipment' | 'PerCbm') {\n  return basis === 'PerCbm' ? lclPhysicalCbm.value : 1\n}\nfunction specialMaritimeLineAllowed(line: RateLine) {\n  return !specialMaritimeMode.value || specialMaritimeOceanLine(line) || Boolean(line.detailId || line.manual) || specialMaritimeContainerChargeAllowed(line.chargeBasis)\n}\nfunction applySpecialMaritimeSellerCargo(sourceForm: Record<string, unknown>, requestContext: Record<string, unknown>, sellerContext: Record<string, unknown>) {\n  const recovered = recoverSpecialMaritimeSellerCargo(sourceForm, requestContext, sellerContext)\n  if (!recovered) return false\n  const current = consolidatedCargoLines.value\n  const unchanged = current.length === recovered.length && current.every((line, index) => {\n    const original = recovered[index]!\n    return line.quantity === original.quantity && Math.abs(number(line.weightKg) - original.weightKg) < 0.000001\n      && Math.abs(cargoDimensionToCm(line.length) - original.lengthCm) < 0.000001\n      && Math.abs(cargoDimensionToCm(line.width) - original.widthCm) < 0.000001\n      && Math.abs(cargoDimensionToCm(line.height) - original.heightCm) < 0.000001\n  })\n  if (!unchanged) consolidatedCargoLines.value = recovered.map(line => ({\n    ...createConsolidatedCargoLine(), description: line.description, quantity: line.quantity,\n    unitType: 'Other', isStackable: false, weightKg: line.weightKg,\n    length: cargoDimensionFromCm(line.lengthCm), width: cargoDimensionFromCm(line.widthCm), height: cargoDimensionFromCm(line.heightCm),\n  }))\n  syncConsolidatedCargoForm()\n  return true\n}\nfunction recoverSpecialMaritimeRequestCargo() {\n  if (!specialMaritimeMode.value || !props.rateRequestId || props.modificationRequestId) return false\n  const snapshot = sellerHandoffSnapshot.value\n  return Boolean(snapshot && applySpecialMaritimeSellerCargo(snapshot.form, snapshot.context, snapshot.sellerContext))\n}\nfunction specialMaritimeCargoReady() {\n  if (!specialMaritimeMode.value) return true\n  // Sales owns cargo data in a linked request. A cached Pricing draft must not\n  // replace that immutable snapshot with empty or obsolete rows.\n  recoverSpecialMaritimeRequestCargo()\n  if (consolidatedCargoLinesReady.value && lclPhysicalCbm.value > 0 && consolidatedCargoLines.value.every(line => number(line.weightKg) > 0)) return true\n  if (props.rateRequestId || props.modificationRequestId) {\n    toastStore.warning('Medidas de carga pendientes', 'La solicitud original no contiene todas las medidas necesarias. Solicite a Ventas corregir los datos de carga.')\n  } else {\n    step.value = 4\n    toastStore.warning('Medidas de carga pendientes', 'Complete peso, cantidad y dimensiones reales de todas las piezas antes de cotizar.')\n  }\n  return false\n}\nwatch(() => [step.value, specialMaritimeMode.value, sellerHandoffSnapshot.value, pricingDraftRestoring.value] as const, () => {\n  if (step.value >= 5 && !pricingDraftRestoring.value) recoverSpecialMaritimeRequestCargo()\n}, { flush: 'post' })\nwatch(specialMaritimeMode, enabled => {\n  if (!enabled) return\n  form.equipmentQuantity = 1\n  fclExtraContainers.value = []\n  form.selectedImportRateId = ''\n  form.manualRate = true\n  syncConsolidatedCargoForm()\n})\nwatch(() => [form.specialMaritimeBasis, lclPhysicalCbm.value], () => {\n  if (!specialMaritimeMode.value || step.value < 7 || hydratingExistingRate.value) return\n  rateLines.value.filter(specialMaritimeOceanLine).forEach(line => { line.chargeBasis = form.specialMaritimeBasis; line.quantityOverride = specialMaritimeQuantity(form.specialMaritimeBasis) })\n})\n` + code.slice(end)
  return code
}

export function pricingSpecialMaritimeEquipment(): Plugin {
  return { name: 'dhole-pricing-special-maritime-equipment', transform(source,id) {
    if (id.includes('?') || !id.replace(/\\/g,'/').endsWith(WIZARD)) return null
    return { code: patchSpecialMaritimeWizard(source), map: null }
  } }
}
