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
  one('<script setup lang="ts">', '<script setup lang="ts">\nimport { isSpecialMaritimeEquipment, specialMaritimeUnitWeightForTotal } from "@/modules/pricing/utils/specialMaritimeEquipment"')
  all('freightSale: 0,', 'freightSale: 0,\n    specialMaritimeBasis: "PerShipment" as "PerShipment" | "PerCbm",')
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
  // Existing consolidated line editor and payload are reused without switching ShipmentMode.
  one('function cargoLineBillableCbm(line: ConsolidatedCargoLineUi) {', 'function cargoLineBillableCbm(line: ConsolidatedCargoLineUi) {\n  if (specialMaritimeMode.value) return cargoLinePhysicalCbm(line)')
  one('function cargoLineForcedNonStackable(line: ConsolidatedCargoLineUi) {', 'function cargoLineForcedNonStackable(line: ConsolidatedCargoLineUi) {\n  if (specialMaritimeMode.value) return false')
  one('function syncConsolidatedCargoForm() {', 'function syncConsolidatedCargoForm() {\n  if (specialMaritimeMode.value) {\n    form.cargoPackages = consolidatedTotalPackages.value\n    form.cargoWeightKg = consolidatedTotalWeightKg.value\n    return\n  }')
  one('function hydrateConsolidatedCargoLines(rate: RateDto) {', 'function hydrateConsolidatedCargoLines(rate: RateDto) {\n  if (specialMaritimeMode.value) {\n    const freight = rate.rateDetails.find(detail => detail.costDetailType === "Freight")\n    form.specialMaritimeBasis = freight?.chargeBasis === "PerCbm" ? "PerCbm" : "PerShipment"\n  }')
  one('function consolidatedCargoPayload(commonText = \'\') {', 'function consolidatedCargoPayload(commonText = \'\') {\n  if (specialMaritimeMode.value) return consolidatedCargoLines.value.map((line, index) => ({ description: [line.description || form.cargoDescription, index === 0 ? commonText : ""].filter(Boolean).join(" · "), packages: cargoLineQuantity(line), pallets: 0, weightKg: cargoLineTotalWeightKg(line), lengthCm: cargoDimensionToCm(line.length), widthCm: cargoDimensionToCm(line.width), heightCm: cargoDimensionToCm(line.height), unitType: "Other", isStackable: false }))')
  // Only the cargo hydration function should accept the special mode.
  const hydrate = code.indexOf('function hydrateConsolidatedCargoLines(rate: RateDto) {')
  const hydrateGuard = code.indexOf('if (!consolidatedCargoMode.value) return', hydrate)
  if (hydrateGuard < 0 || hydrateGuard - hydrate > 900) throw new Error('[special maritime] cargo hydration guard missing')
  code = code.slice(0, hydrateGuard) + code.slice(hydrateGuard).replace('if (!consolidatedCargoMode.value) return', 'if (!consolidatedCargoMode.value && !specialMaritimeMode.value) return')
  all('totalVolumeCbm: consolidatedCargoMode.value ? lclPhysicalCbm.value : 0,', 'totalVolumeCbm: (consolidatedCargoMode.value || specialMaritimeMode.value) ? lclPhysicalCbm.value : 0,')
  // Keep the real P4 guard even when another transform changes canNext.
  one('async function next() {', 'async function next() {\n  if (specialMaritimeMode.value && step.value === 4 && !consolidatedCargoLinesReady.value) { toastStore.error("Complete cantidad y dimensiones de todas las piezas."); return }')
  one('async function saveRate() {', 'async function saveRate() {\n  if (specialMaritimeMode.value && !consolidatedCargoLinesReady.value) { step.value = 4; toastStore.error("Complete cantidad y dimensiones de todas las piezas."); return }')
  one('const fclMissingUnitCount = computed(() => {', 'const fclMissingUnitCount = computed(() => {\n  if (specialMaritimeMode.value) return 0')
  one('const fclOverweightUnitCount = computed(() => {', 'const fclOverweightUnitCount = computed(() => {\n  if (specialMaritimeMode.value) return 0')
  one('function defaultChargeBasis(type: CostDetailType): ChargeBasis {', 'function defaultChargeBasis(type: CostDetailType): ChargeBasis {\n  if (specialMaritimeMode.value && type === "Freight") return form.specialMaritimeBasis')
  one('function effectiveChargeBasisForLine(line: RateLine): ChargeBasis {', 'function effectiveChargeBasisForLine(line: RateLine): ChargeBasis {\n  if (specialMaritimeMode.value && line.costDetailType === "Freight") return form.specialMaritimeBasis')
  one('function quantityForRateLine(line: RateLine) {', 'function quantityForRateLine(line: RateLine) {\n  if (specialMaritimeMode.value && line.costDetailType === "Freight") return form.specialMaritimeBasis === "PerCbm" ? lclPhysicalCbm.value : 1')
  one('const providerFreightCost = computed(() =>', 'const providerFreightCost = computed(() =>\n  specialMaritimeMode.value ? number(form.freightCost) * (form.specialMaritimeBasis === "PerCbm" ? lclPhysicalCbm.value : 1) :')
  one('const providerFreightSale = computed(() =>', 'const providerFreightSale = computed(() =>\n  specialMaritimeMode.value ? number(form.freightSale) * (form.specialMaritimeBasis === "PerCbm" ? lclPhysicalCbm.value : 1) :')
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
  // Hide the three LCL commercial metrics and explanatory texts only in this panel.
  panel = panel.replace(/<div class="crystal-metric[^\"]*">(?=\s*<span[^>]*>(?:Volumen facturable|Equivalente por peso|CBM cobrable|CFT cobrable|\{\{ cargoVolumeUnit \}\} cobrable))/g, '<div v-if="!specialMaritimeMode" class="crystal-metric crystal-metric--neutral">')
  panel = panel.replace(/<p class="mt-1 text-xs font-semibold text-\[var\(--dh-text-muted\)\]">/g, '<p v-if="!specialMaritimeMode" class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">')
  code = code.slice(0,start) + panel + code.slice(panelEnd)
  // Insert the basis next to the existing P6 price fields, using the same DH controls.
  const price = /<DhInput\b[^>]*v-model(?:\.number)?="form\.freightCost"[^>]*\/>/g
  const priceMatches = [...code.matchAll(price)]
  if (!priceMatches.length) throw new Error('[special maritime] freight input missing')
  // All matches share form state; render the choice only in the active provider panel.
  code = code.replace(price, match => '<DhSelect v-if="specialMaritimeMode" v-model="form.specialMaritimeBasis" label="Base de cobro del flete" :options="[{value: \'PerShipment\', label: \'Por embarque\'}, {value: \'PerCbm\', label: \'Por volumen (CBM)\'}]" />\n' + match)
  // Ensure a special shipment remains one legacy equipment reference. Physical pieces live in cargoLines.
  const end = code.lastIndexOf('</script>')
  if (end < 0) throw new Error('[special maritime] script end missing')
  code = code.slice(0,end) + `\nwatch(specialMaritimeMode, enabled => {\n  if (!enabled) return\n  form.equipmentQuantity = 1\n  fclExtraContainers.value = []\n  form.selectedImportRateId = ''\n  form.manualRate = true\n  syncConsolidatedCargoForm()\n})\nwatch(() => [form.specialMaritimeBasis, lclPhysicalCbm.value], () => {\n  if (!specialMaritimeMode.value || step.value < 7 || hydratingExistingRate.value) return\n  rateLines.value.filter(line => line.costDetailType === 'Freight').forEach(line => { line.chargeBasis = form.specialMaritimeBasis })\n})\n` + code.slice(end)
  return code
}

export function pricingSpecialMaritimeEquipment(): Plugin {
  return { name: 'dhole-pricing-special-maritime-equipment', transform(source,id) {
    if (id.includes('?') || !id.replace(/\\/g,'/').endsWith(WIZARD)) return null
    return { code: patchSpecialMaritimeWizard(source), map: null }
  } }
}
