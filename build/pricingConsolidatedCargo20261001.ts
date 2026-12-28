import type { Plugin } from 'vite'

const WIZARD_SUFFIXES = [
  '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue',
]
const MARKER = '// dhole-consolidated-cargo-20261001'
const CARGO_RUNTIME = "\ninterface ConsolidatedCargoLineUi {\n  key: string\n  description: string\n  quantity: number\n  unitType: 'Pallet' | 'Loose' | 'Box' | 'Other'\n  weightKg: number\n  recordedVolumeCbm?: number\n  operationsCargo?: Record<string, unknown>\n  length: number\n  width: number\n  height: number\n  isStackable: boolean\n}\n\nconst CFT_PER_CBM = 35.31466672148859\nconst INCH_TO_CM = 2.54\nconst FORCED_NON_STACKABLE_HEIGHT_CM = 177.8\nconst NON_STACKABLE_BILLABLE_HEIGHT_CM = 266\nlet consolidatedCargoLineSequence = 0\n\nfunction createConsolidatedCargoLine(): ConsolidatedCargoLineUi {\n  consolidatedCargoLineSequence += 1\n  return {\n    key: 'cargo-' + consolidatedCargoLineSequence,\n    description: '',\n    quantity: 1,\n    unitType: 'Pallet',\n    weightKg: 0,\n    length: 0,\n    width: 0,\n    height: 0,\n    isStackable: true,\n  }\n}\n\nconst consolidatedCargoLines = ref<ConsolidatedCargoLineUi[]>([createConsolidatedCargoLine()])\n\nconst isUnitedStatesPol = computed(() => {\n  const origin = selectedOrigin.value\n  const tokens = countryTokens(origin)\n  const normalizedValues = new Set([\n    ...tokens,\n    normalizeCatalogValue(String(origin?.code ?? '')),\n    normalizeCatalogValue(String(origin?.label ?? '')),\n    normalizeCatalogValue(String(origin?.value ?? '')),\n    normalizeCatalogValue(displayValue(origin)),\n  ])\n  return [...normalizedValues].some((token) =>\n    token === 'us'\n    || token === 'usa'\n    || token === 'eeuu'\n    || token === 'eua'\n    || token.includes('united states')\n    || token.includes('estados unidos')\n    || /^us[a-z0-9]{3}$/.test(token)\n  )\n})\n\nconst cargoVolumeUnit = computed(() => isUnitedStatesPol.value ? 'CFT' : 'CBM')\nconst cargoDimensionUnit = computed(() => isUnitedStatesPol.value ? 'in' : 'cm')\n\n// Keep the internal dimension unit stable until the POL migration completes.\n// A save may run while catalog/origin hydration is updating, and must never\n// reinterpret inch values as centimeters (or the reverse).\nlet consolidatedCargoStorageUnit: 'in' | 'cm' = isUnitedStatesPol.value ? 'in' : 'cm'\n\nfunction cargoDimensionToCm(value: number) {\n  const normalized = Math.max(0, number(value))\n  return consolidatedCargoStorageUnit === 'in' ? normalized * INCH_TO_CM : normalized\n}\n\nfunction cargoDimensionFromCm(value: number) {\n  const normalized = Math.max(0, number(value))\n  return consolidatedCargoStorageUnit === 'in' ? normalized / INCH_TO_CM : normalized\n}\n\nfunction cargoLineQuantity(line: ConsolidatedCargoLineUi) {\n  return Math.max(1, Math.trunc(number(line.quantity)))\n}\n\nfunction cargoLineForcedNonStackable(line: ConsolidatedCargoLineUi) {\n  return cargoDimensionToCm(line.height) >= FORCED_NON_STACKABLE_HEIGHT_CM - 0.0001\n}\n\nfunction cargoLineEffectiveStackable(line: ConsolidatedCargoLineUi) {\n  return !cargoLineForcedNonStackable(line) && Boolean(line.isStackable)\n}\n\nfunction cargoLinePhysicalCbm(line: ConsolidatedCargoLineUi) {\n  if (line.recordedVolumeCbm != null) return line.recordedVolumeCbm\n  const quantity = cargoLineQuantity(line)\n  const lengthCm = cargoDimensionToCm(line.length)\n  const widthCm = cargoDimensionToCm(line.width)\n  const heightCm = cargoDimensionToCm(line.height)\n  return Math.max(0, lengthCm * widthCm * heightCm * quantity / 1_000_000)\n}\n\nfunction cargoLineBillableCbm(line: ConsolidatedCargoLineUi) {\n  const quantity = cargoLineQuantity(line)\n  const lengthCm = cargoDimensionToCm(line.length)\n  const widthCm = cargoDimensionToCm(line.width)\n  const heightCm = cargoDimensionToCm(line.height)\n  const billableHeightCm = cargoLineEffectiveStackable(line)\n    ? heightCm\n    : Math.max(NON_STACKABLE_BILLABLE_HEIGHT_CM, heightCm)\n  if (line.recordedVolumeCbm != null) return heightCm > 0 ? line.recordedVolumeCbm * billableHeightCm / heightCm : line.recordedVolumeCbm\n  return Math.max(0, lengthCm * widthCm * billableHeightCm * quantity / 1_000_000)\n}\n\nfunction addConsolidatedCargoLine() {\n  consolidatedCargoLines.value.push(createConsolidatedCargoLine())\n}\n\nfunction removeConsolidatedCargoLine(index: number) {\n  if (consolidatedCargoLines.value.length <= 1) return\n  consolidatedCargoLines.value.splice(index, 1)\n}\n\nfunction setConsolidatedCargoLineStackable(line: ConsolidatedCargoLineUi, isStackable: boolean) {\n  line.isStackable = cargoLineForcedNonStackable(line) ? false : isStackable\n}\n\nfunction hasConsolidatedCargoVolume(line: ConsolidatedCargoLineUi) {\n  return number(line.recordedVolumeCbm) > 0 || (number(line.length) > 0 && number(line.width) > 0 && number(line.height) > 0)\n}\n\nconst consolidatedCargoLinesReady = computed(() =>\n  consolidatedCargoLines.value.length > 0 && consolidatedCargoLines.value.every(line =>\n    Number(line.quantity) > 0 && Number(line.weightKg) > 0 && hasConsolidatedCargoVolume(line)),\n)\n\nconst consolidatedTotalPackages = computed(() =>\n  consolidatedCargoLines.value.reduce((sum, line) => sum + cargoLineQuantity(line), 0),\n)\nconst consolidatedTotalPallets = computed(() =>\n  consolidatedCargoLines.value.reduce((sum, line) => sum + (line.unitType === 'Pallet' ? cargoLineQuantity(line) : 0), 0),\n)\nfunction cargoLineTotalWeightKg(line: ConsolidatedCargoLineUi) {\n  return Math.max(0, number(line.weightKg)) * cargoLineQuantity(line)\n}\n\nconst consolidatedTotalWeightKg = computed(() =>\n  consolidatedCargoLines.value.reduce((sum, line) => sum + cargoLineTotalWeightKg(line), 0),\n)\n\nconst lclPhysicalCbm = computed(() =>\n  consolidatedCargoLines.value.reduce((sum, line) => sum + cargoLinePhysicalCbm(line), 0),\n)\nconst lclDimensionalCbm = computed(() =>\n  consolidatedCargoLines.value.reduce((sum, line) => sum + cargoLineBillableCbm(line), 0),\n)\nconst lclDeadSpaceCbm = computed(() => Math.max(0, lclDimensionalCbm.value - lclPhysicalCbm.value))\nconst consolidatedKgPerCbm = computed(() => (props.operationsReviewId && editingRate.value?.shipmentMode === shipmentModeForApi.value ? editingRate.value?.kgPerCbm : null) || (shipmentModeForApi.value === 'Ltl' ? 330 : 500))\nconst lclWeightCbm = computed(() =>\n  consolidatedTotalWeightKg.value / Math.max(1, consolidatedKgPerCbm.value),\n)\nconst lclChargeableCbm = computed(() => {\n  const calculated = Math.max(lclDimensionalCbm.value, lclWeightCbm.value)\n  return calculated > 0 ? Math.max(1, calculated) : 0\n})\n\nfunction cargoVolumeForDisplay(cbm: number) {\n  return Math.max(0, number(cbm)) * (isUnitedStatesPol.value ? CFT_PER_CBM : 1)\n}\n\nfunction formatCargoVolume(cbm: number) {\n  return cargoVolumeForDisplay(cbm).toFixed(3) + ' ' + cargoVolumeUnit.value\n}\n\nconst lclCargoLines = computed(() => consolidatedCargoMode.value && lclChargeableCbm.value > 0\n  ? consolidatedCargoLines.value.map((line, index) => ({\n      description: line.description.trim() || form.cargoDescription.trim() || ('Carga ' + form.shipmentMode.toUpperCase() + ' ' + (index + 1)),\n      units: cargoLineQuantity(line),\n      totalWeightKg: cargoLineTotalWeightKg(line),\n      lengthCm: cargoDimensionToCm(line.length),\n      widthCm: cargoDimensionToCm(line.width),\n      heightCm: cargoDimensionToCm(line.height),\n    }))\n  : [])\n\nfunction syncConsolidatedCargoForm() {\n  for (const line of consolidatedCargoLines.value) {\n    if (cargoLineForcedNonStackable(line)) line.isStackable = false\n  }\n  const first = consolidatedCargoLines.value[0]\n  // La única cantidad editable en LCL/LTL es la de cada línea.\n  // Para el contrato API totalPackages representa unidades de carga, tarimas incluidas.\n  if (consolidatedCargoMode.value) form.cargoPackages = consolidatedTotalPackages.value\n  form.cargoPallets = consolidatedTotalPallets.value\n  form.cargoWeightKg = consolidatedTotalWeightKg.value\n  form.cargoLengthCm = first ? cargoDimensionToCm(first.length) : 0\n  form.cargoWidthCm = first ? cargoDimensionToCm(first.width) : 0\n  form.cargoHeightCm = first ? cargoDimensionToCm(first.height) : 0\n  form.nonStackable = consolidatedCargoLines.value.some((line) => !cargoLineEffectiveStackable(line))\n}\n\nwatch(consolidatedCargoLines, syncConsolidatedCargoForm, { deep: true, immediate: true })\nwatch(consolidatedCargoMode, (enabled) => {\n  if (enabled) syncConsolidatedCargoForm()\n})\n\nwatch(isUnitedStatesPol, (current, previous) => {\n  if (current === previous) return\n  const nextStorageUnit = current ? 'in' : 'cm'\n  if (nextStorageUnit === consolidatedCargoStorageUnit) return\n  const multiplier = nextStorageUnit === 'in' ? (1 / INCH_TO_CM) : INCH_TO_CM\n  consolidatedCargoStorageUnit = nextStorageUnit\n  for (const line of consolidatedCargoLines.value) {\n    line.length = number(line.length) * multiplier\n    line.width = number(line.width) * multiplier\n    line.height = number(line.height) * multiplier\n  }\n  syncConsolidatedCargoForm()\n})\n\nfunction hydrateConsolidatedCargoLines(rate: RateDto) {\n  if (!consolidatedCargoMode.value) return\n  const rows = Array.isArray(rate.cargoLines) ? rate.cargoLines : []\n  if (!rows.length) return\n\n  consolidatedCargoLines.value = rows.map((row, index) => {\n    consolidatedCargoLineSequence += 1\n    const heightCm = Math.max(0, number(row.heightCm))\n    const persistedStackable = row.isStackable !== false && heightCm < FORCED_NON_STACKABLE_HEIGHT_CM\n    return {\n      key: 'cargo-' + consolidatedCargoLineSequence + '-' + index,\n      description: String(row.description ?? '').trim(),\n      quantity: Math.max(1, Math.trunc(number(row.pallets || row.packages || 1))),\n      unitType: row.unitType === 'Loose' || row.unitType === 'Box' || row.unitType === 'Other'\n        ? row.unitType : number(row.pallets) > 0 ? 'Pallet' : 'Loose',\n      weightKg: Math.max(0, number(row.weightKg)) / Math.max(1, Math.trunc(number(row.pallets || row.packages || 1))),\n      length: cargoDimensionFromCm(number(row.lengthCm)),\n      width: cargoDimensionFromCm(number(row.widthCm)),\n      height: cargoDimensionFromCm(heightCm),\n      isStackable: persistedStackable,\n      recordedVolumeCbm: typeof row.recordedVolumeCbm === 'number' ? row.recordedVolumeCbm : undefined,\n      operationsCargo: row.operationsCargo as Record<string, unknown> | undefined,\n    }\n  })\n  syncConsolidatedCargoForm()\n}\n\nfunction consolidatedCargoPayload(commonText = '') {\n  if (!consolidatedCargoMode.value) {\n    const description = [\n      form.cabysCode ? 'CABYS ' + form.cabysCode : '',\n      form.cargoDescription,\n      form.cargoObservations ? 'Observaciones: ' + form.cargoObservations : '',\n      commonText,\n    ].filter(Boolean).join(' · ')\n    return description ? [{\n      description,\n      packages: 0,\n      pallets: 0,\n      weightKg: 0,\n      lengthCm: 0,\n      widthCm: 0,\n      heightCm: 0,\n      isStackable: true,\n    }] : []\n  }\n\n  return consolidatedCargoLines.value.map((line, index) => {\n    const heightCm = cargoDimensionToCm(line.height)\n    const isStackable = heightCm >= FORCED_NON_STACKABLE_HEIGHT_CM\n      ? false\n      : Boolean(line.isStackable)\n    return {\n      description: [\n        line.description.trim() || (index === 0 ? form.cargoDescription.trim() : '') || ('Carga ' + form.shipmentMode.toUpperCase() + ' ' + (index + 1)),\n        index === 0 && form.cabysCode ? 'CABYS ' + form.cabysCode : '',\n        index === 0 && form.cargoObservations ? 'Observaciones: ' + form.cargoObservations : '',\n        index === 0 ? commonText : '',\n      ].filter(Boolean).join(' · '),\n      packages: line.unitType === 'Pallet' ? 0 : cargoLineQuantity(line),\n      pallets: line.unitType === 'Pallet' ? cargoLineQuantity(line) : 0,\n      unitType: line.unitType,\n      weightKg: cargoLineTotalWeightKg(line),\n      recordedVolumeCbm: line.recordedVolumeCbm,\n      operationsCargo: line.operationsCargo,\n      lengthCm: cargoDimensionToCm(line.length),\n      widthCm: cargoDimensionToCm(line.width),\n      heightCm,\n      isStackable,\n    }\n  })\n}\n"
const CARGO_TEMPLATE = "\n            <div v-if=\"consolidatedCargoMode\" class=\"col-span-full w-full min-w-0 space-y-4 rounded-[22px] border border-[rgb(var(--dh-primary-rgb)/0.22)] bg-[rgb(var(--dh-primary-rgb)/0.05)] p-4\">\n              <div class=\"flex flex-wrap items-start justify-between gap-3\">\n                <div>\n                  <p class=\"font-black\">Medidas de la carga {{ shipmentModeForApi === 'Ltl' ? 'LTL' : 'LCL' }}</p>\n                  <p class=\"mt-1 text-xs font-semibold text-[var(--dh-text-muted)]\">\n                    {{ isUnitedStatesPol\n                      ? 'POL Estados Unidos: capture dimensiones en pulgadas y el volumen comercial se trabaja en CFT.'\n                      : 'Capture dimensiones en centímetros y el volumen comercial se trabaja en CBM.' }}\n                    Se compara contra {{ shipmentModeForApi === 'Ltl' ? 'peso/330' : 'peso/500' }}.\n                  </p>\n                  <p class=\"mt-1 text-xs font-semibold text-[var(--dh-text-muted)]\">\n                    Desde 70 in (177.8 cm) la carga queda No estibable automáticamente. Si no es estibable, la altura facturable mínima es 2.66 m.\n                  </p>\n                </div>\n                <DhButton variant=\"secondary\" @click=\"addConsolidatedCargoLine\">+ Línea</DhButton>\n              </div>\n\n              <p class=\"text-xs font-semibold text-[var(--dh-text-muted)]\">Seleccione el tipo de unidad de carga y su cantidad en cada línea. Las medidas son por unidad y se multiplican por esa cantidad; el peso también es por unidad y se multiplica por esa cantidad.</p>\n              <div class=\"space-y-3\">\n                <div\n                  v-for=\"(line, index) in consolidatedCargoLines\"\n                  :key=\"line.key\"\n                  class=\"rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3\"\n                >\n                  <div class=\"mb-3 flex items-center justify-between gap-3\">\n                    <p class=\"text-xs font-black uppercase tracking-[0.12em]\">Unidad de carga / línea {{ index + 1 }}</p>\n                    <button\n                      type=\"button\"\n                      class=\"text-xs font-black text-red-500 disabled:cursor-not-allowed disabled:opacity-40\"\n                      :disabled=\"consolidatedCargoLines.length === 1\"\n                      @click=\"removeConsolidatedCargoLine(index)\"\n                    >\n                      Eliminar\n                    </button>\n                  </div>\n                  <div class=\"grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-8\">\n                    <DhInput v-model=\"line.description\" label=\"Descripción\" />\n                    <DhSelect v-model=\"line.unitType\" label=\"Tipo de unidad\" :options=\"[{ value: 'Pallet', label: 'Tarima' }, { value: 'Loose', label: 'Bulto suelto' }, { value: 'Box', label: 'Caja' }, { value: 'Other', label: 'Otra unidad' }]\" />\n                    <DhInput v-model.number=\"line.quantity\" type=\"number\" min=\"1\" step=\"1\" label=\"Cantidad\" />\n                    <DhInput v-model.number=\"line.weightKg\" type=\"number\" min=\"0\" step=\"0.01\" label=\"Peso unitario (kg)\" />\n                    <DhInput v-model.number=\"line.length\" type=\"number\" min=\"0\" step=\"0.01\" :label=\"'Largo (' + cargoDimensionUnit + ')'\" />\n                    <DhInput v-model.number=\"line.width\" type=\"number\" min=\"0\" step=\"0.01\" :label=\"'Ancho (' + cargoDimensionUnit + ')'\" />\n                    <DhInput v-model.number=\"line.height\" type=\"number\" min=\"0\" step=\"0.01\" :label=\"'Alto (' + cargoDimensionUnit + ')'\" />\n                    <div class=\"self-end space-y-1\">\n                      <span class=\"block text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]\">Estibabilidad</span>\n                      <button\n                        type=\"button\"\n                        class=\"crystal-flag w-full\"\n                        :class=\"cargoLineEffectiveStackable(line) ? 'crystal-flag--active' : ''\"\n                        :disabled=\"cargoLineForcedNonStackable(line)\"\n                        @click=\"setConsolidatedCargoLineStackable(line, !cargoLineEffectiveStackable(line))\"\n                      >\n                        <Check v-if=\"cargoLineEffectiveStackable(line)\" class=\"h-4 w-4\" />\n                        {{ cargoLineEffectiveStackable(line) ? 'Estibable' : 'No estibable' }}\n                      </button>\n                    </div>\n                  </div>\n                  <p v-if=\"cargoLineForcedNonStackable(line)\" class=\"mt-2 text-xs font-black text-amber-600\">\n                    Alto ≥ 70 in / 177.8 cm: No estibable automático. Altura facturable: {{ Math.max(266, cargoDimensionToCm(line.height)).toFixed(1) }} cm.\n                  </p>\n                </div>\n              </div>\n\n              <div class=\"grid gap-3 sm:grid-cols-2 xl:grid-cols-4\">\n                <div class=\"crystal-metric crystal-metric--neutral\">\n                  <span class=\"block text-[10px] font-black uppercase tracking-[0.12em]\">Volumen físico</span>\n                  <strong class=\"mt-1 block text-base\">{{ formatCargoVolume(lclPhysicalCbm) }}</strong>\n                </div>\n                <div class=\"crystal-metric crystal-metric--neutral\">\n                  <span class=\"block text-[10px] font-black uppercase tracking-[0.12em]\">Volumen facturable</span>\n                  <strong class=\"mt-1 block text-base\">{{ formatCargoVolume(lclDimensionalCbm) }}</strong>\n                  <small v-if=\"lclDeadSpaceCbm > 0\">Espacio muerto: {{ formatCargoVolume(lclDeadSpaceCbm) }}</small>\n                </div>\n                <div class=\"crystal-metric crystal-metric--neutral\">\n                  <span class=\"block text-[10px] font-black uppercase tracking-[0.12em]\">Equivalente por peso</span>\n                  <strong class=\"mt-1 block text-base\">{{ formatCargoVolume(lclWeightCbm) }}</strong>\n                </div>\n                <div class=\"crystal-metric crystal-metric--sale\">\n                  <span class=\"block text-[10px] font-black uppercase tracking-[0.12em]\">{{ cargoVolumeUnit }} cobrable</span>\n                  <strong class=\"mt-1 block text-base\">{{ formatCargoVolume(lclChargeableCbm) }}</strong>\n                  <small>{{ isUnitedStatesPol ? 'Mínimo facturable: 35.315 CFT (1 CBM)' : 'Mínimo facturable: 1 CBM' }}</small>\n                </div>\n              </div>\n\n              <p class=\"text-xs font-bold text-[var(--dh-text-muted)]\">Unidades de carga: {{ consolidatedTotalPackages }} · Tarimas incluidas: {{ consolidatedTotalPallets }}. Totales calculados desde las líneas.</p>\n              <p v-if=\"!consolidatedCargoLinesReady\" class=\"text-xs font-bold text-amber-600\">\n                Complete cantidad, largo, ancho y alto en todas las líneas para continuar.\n              </p>\n            </div>\n"

function patchPayloads(source: string) {
  let code = source
  // No inferir bultos a partir del número de tarimas cuando Ventas no los declaró.
  code = code.replaceAll(
    /totalPackages: number\(form\.cargoPackages\) > 0\s*\?\s*Math\.trunc\(number\(form\.cargoPackages\)\)\s*:\s*consolidatedCargoMode\.value \? Math\.max\(1, Math\.trunc\(number\(form\.cargoPallets\)\)\) : 0,/g,
    'totalPackages: Math.max(0, Math.trunc(number(form.cargoPackages))),',
  )
  code = code.replaceAll(
    'totalPackages: consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,',
    'totalPackages: consolidatedCargoMode.value ? Math.max(0, Math.trunc(number(form.cargoPackages))) : 0,',
  )
  code = code.replaceAll(
    'totalPallets: consolidatedCargoMode.value ? Math.max(1, Math.trunc(number(form.cargoPallets))) : 0,',
    'totalPallets: consolidatedCargoMode.value ? consolidatedTotalPallets.value : 0,',
  )
  code = code.replaceAll(
    'totalWeightKg: consolidatedCargoMode.value ? Math.max(0, number(form.cargoWeightKg)) : 0,',
    'totalWeightKg: consolidatedCargoMode.value ? consolidatedTotalWeightKg.value : 0,',
  )
  code = code.replaceAll(
    'totalVolumeCbm: consolidatedCargoMode.value ? lclDimensionalCbm.value : 0,',
    'totalVolumeCbm: consolidatedCargoMode.value ? lclPhysicalCbm.value : 0,',
  )

  // Patch cargoLines by the payload itself instead of depending on the exact
  // kgPerCbm anchor. Pre-build compatibility scripts can legitimately reshape
  // one of the request payloads, so requiring exactly two identical anchors
  // made production builds fail even when the remaining payload was valid.
  let cursor = 0
  let payloadIndex = 0
  while (true) {
    const start = code.indexOf('      cargoLines:', cursor)
    if (start < 0) break

    const detailsWithColon = code.indexOf('      details:', start)
    const detailsWithComma = code.indexOf('      details,', start)
    const candidates = [detailsWithColon, detailsWithComma].filter((index) => index >= 0)
    const end = candidates.length ? Math.min(...candidates) : -1

    if (end < 0) {
      cursor = start + '      cargoLines:'.length
      continue
    }

    const block = code.slice(start, end)
    const isConsolidatedCargoPayload = block.includes('consolidatedCargoMode.value')
      || block.includes('consolidatedCargoPayload(')

    if (!isConsolidatedCargoPayload) {
      cursor = end
      continue
    }

    // Another compatibility transform may already have upgraded this payload.
    // Count it as valid and keep scanning instead of failing the build.
    if (block.includes('consolidatedCargoPayload(')) {
      payloadIndex += 1
      cursor = end
      continue
    }

    const commonText = block.includes('supportSummaryText()')
      ? 'supportSummaryText()'
      : block.includes('supportText')
        ? 'supportText'
        : "''"

    const replacement = '      cargoLines: pricingOperationsEquipmentCargo(shipmentModeForApi.value === "Fcl" ? fclContainerAllocations.value : landEquipmentAllocations.value) ?? consolidatedCargoPayload(' + commonText + '),\n'
    code = code.slice(0, start) + replacement + code.slice(end)
    cursor = start + replacement.length
    payloadIndex += 1
  }

  if (payloadIndex < 1) {
    throw new Error('[pricingConsolidatedCargo20261001] no consolidated cargo payload was found to patch.')
  }
  return code
}

function patchFunction(source: string, name: string, transform: (block: string) => string) {
  const start = source.indexOf('function ' + name + '(')
  if (start < 0) return source
  let brace = source.indexOf('{', start)
  if (brace < 0) return source
  let depth = 0
  let quote = ''
  let escaped = false
  for (let index = brace; index < source.length; index += 1) {
    const char = source[index]
    if (quote) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === quote) quote = ''
      continue
    }
    if (char === "'" || char === '"') {
      quote = char
      continue
    }
    if (char === '{') depth += 1
    if (char === '}') {
      depth -= 1
      if (depth === 0) {
        const block = source.slice(start, index + 1)
        return source.slice(0, start) + transform(block) + source.slice(index + 1)
      }
    }
  }
  return source
}

function patchWizard(source: string) {
  if (source.includes(MARKER)) return source
  let code = source

  const runtimeStart = code.indexOf('const lclDimensionalCbm = computed(() => {')
  const runtimeEnd = code.indexOf('const direction = computed(() => {', runtimeStart)
  if (runtimeStart < 0 || runtimeEnd < 0) {
    throw new Error('[pricingConsolidatedCargo20261001] consolidated cargo runtime anchors not found.')
  }
  code = code.slice(0, runtimeStart) + CARGO_RUNTIME + '\n' + code.slice(runtimeEnd)
  code = code.replace('return cargoMeasurements.value.physicalVolumeCbm ?? lclDimensionalCbm.value',
    'return cargoMeasurements.value.physicalVolumeCbm ?? lclPhysicalCbm.value')
  code = code.replace('cargoPhysicalVolumeCbm() + Math.max(0, lclDimensionalCbm.value - cargoPhysicalVolumeCbm())',
    'cargoPhysicalVolumeCbm() + lclDeadSpaceCbm.value')
  code = code.replace('return cargoMeasurements.value.physicalWeightKg ?? Math.max(0, number(form.cargoWeightKg))',
    'return cargoMeasurements.value.physicalWeightKg ?? consolidatedTotalWeightKg.value')

  // vue-tsc checks the original SFC; the consolidated-cargo runtime is injected here.
  const operationsMeasurementFallback = "function applyOperationsConsolidatedMeasurement(change: OperationsFieldDraftChange, checkOnly: boolean): boolean {\n  // The shared consolidated-cargo build plugin supplies the actual implementation.\n  // An untransformed wizard must never accept an unverified measurement.\n  void change\n  void checkOnly\n  return false\n}"
  if (code.includes('function applyOperationsConsolidatedMeasurement(')) {
    if (code.split(operationsMeasurementFallback).length !== 2)
      throw new Error('[pricingConsolidatedCargo20261001] Operations measurement adapter anchor not found.')
    code = code.replace(operationsMeasurementFallback, "function applyOperationsConsolidatedMeasurement(change: OperationsFieldDraftChange, checkOnly: boolean): boolean {\n  if (change.field === 'cargoLengthCm' || change.field === 'cargoWidthCm' || change.field === 'cargoHeightCm') {\n    if (!consolidatedCargoMode.value || consolidatedCargoLines.value.length !== 1) return false\n    const line = consolidatedCargoLines.value[0]!\n    const key = change.field === 'cargoLengthCm' ? 'length' : change.field === 'cargoWidthCm' ? 'width' : 'height'\n    const parse = (value: string) => /^\\d+(?:\\.\\d+)? cm$/i.test(value) ? Number.parseFloat(value) : NaN\n    const requested = parse(change.requested)\n    if (!Number.isFinite(requested) || requested <= 0) return false\n    const current = cargoDimensionToCm(line[key])\n    if (Math.abs(current - requested) <= 0.00005) return true\n    if (checkOnly || !(Math.abs(current - parse(change.original)) <= 0.00005)) return false\n    line[key] = cargoDimensionFromCm(requested)\n    syncConsolidatedCargoForm()\n    return true\n  }\n  if (change.field === 'volumeValue') {\n    // Reuse the Sales cargo calculator; never invent dimensions from CBM.\n    const requested = /^\\d+(?:\\.\\d+)? CBM$/i.test(change.requested) ? Number.parseFloat(change.requested) : NaN\n    return consolidatedCargoMode.value && Number.isFinite(requested) &&\n      Math.abs(lclPhysicalCbm.value - requested) <= 0.00005\n  }\n  return false\n}")
  }

  const cargoDraftFallback = `function applyVerifiedOperationsCargo(checkOnly: boolean): boolean {
  // Replaced by consolidated-cargo runtime. Fail closed if not transformed.
  void checkOnly
  return !props.operationsCargoDraft.length
}`
  if (code.includes(cargoDraftFallback)) {
    code = code.replace(cargoDraftFallback, `function applyVerifiedOperationsCargo(checkOnly: boolean): boolean {
  const draft = props.operationsCargoDraft
  if (!draft.length) return true
  if (!consolidatedCargoMode.value) return false
  const factor = draft[0]?.airFactor ?? null
  if (factor !== null && form.modality !== 'Air') return false
  if (checkOnly && operationsAirCargoFactor.value !== factor) return false
  // Exact requested dimensions, packages, individual weight and stackability.
  // Explicit user action only; never write prices or allocate a total across units.
  const same = (a: number,b:number) => Math.abs(a-b) <= 0.00005
  const current = consolidatedCargoLines.value
  const matches = () => current.length === draft.length && draft.every((row,index) => {
    const line=current[index]!
    return cargoLineQuantity(line)===row.quantity && line.unitType===row.unitType &&
      same(cargoLineTotalWeightKg(line),row.grossKg) &&
      (row.volumeCbm == null || same(cargoLinePhysicalCbm(line), row.volumeCbm)) &&
      (!row.goods || line.operationsCargo?.goodsId === row.goods.id) && same(cargoDimensionToCm(line.length),row.lengthCm) &&
      same(cargoDimensionToCm(line.width),row.widthCm) && same(cargoDimensionToCm(line.height),row.heightCm) &&
      cargoLineEffectiveStackable(line)===row.isStackable
  })
  if (matches()) { if (!checkOnly) operationsAirCargoFactor.value=factor; return true }
  if (checkOnly || draft.some(row=>row.isStackable && row.heightCm>=FORCED_NON_STACKABLE_HEIGHT_CM)) return false
  const descriptions = [...new Set(current.map(line=>line.description.trim()).filter(Boolean))]
  // Do not overwrite distinct commercial descriptions with an inferred mapping.
  if (descriptions.length > 1 && draft.some(row => !row.goods)) return false
  consolidatedCargoLines.value = draft.map(row=>({
    ...createConsolidatedCargoLine(), description: row.goods?.description ?? descriptions[0] ?? '',
    quantity:row.quantity,unitType:row.unitType, recordedVolumeCbm: row.volumeCbm,
    operationsCargo: row.goods ? { goodsId: row.goods.id, cabysCode: row.goods.cabysCode,
      packageTypeId: row.goods.packageTypeId, packageCode: row.goods.packageCode, packageName: row.goods.packageName } : undefined,
    weightKg:row.grossKg/row.quantity,length:cargoDimensionFromCm(row.lengthCm),
    width:cargoDimensionFromCm(row.widthCm),height:cargoDimensionFromCm(row.heightCm),isStackable:row.isStackable
  }))
  syncConsolidatedCargoForm()
  operationsAirCargoFactor.value=factor
  return applyVerifiedOperationsCargo(true)
}`)
  }

  const templateStart = code.indexOf('            <div v-if="consolidatedCargoMode"')
  const templateEnd = code.indexOf('            <DhTextarea v-model="form.cargoObservations"', templateStart)
  if (templateStart < 0 || templateEnd < 0) {
    throw new Error('[pricingConsolidatedCargo20261001] screen 4 template anchors not found.')
  }
  code = code.slice(0, templateStart) + CARGO_TEMPLATE + '\n' + code.slice(templateEnd)

  code = code.replace(
    /  if \(step\.value === 4\) \{[\s\S]*?\n  \}\n  if \(step\.value === 5\)/,
    "  if (step.value === 4) {\n    if (!consolidatedCargoMode.value) return true\n    return consolidatedCargoLinesReady.value\n  }\n  if (step.value === 5)",
  )

  code = patchPayloads(code)

  const resetAnchor = 'function resetWizard() {'
  if (code.split(resetAnchor).length !== 2) {
    throw new Error('[pricingConsolidatedCargo20261001] Expected one wizard reset.')
  }
  code = code.replace(resetAnchor, resetAnchor + '\n  consolidatedCargoLines.value = [createConsolidatedCargoLine()]')

  code = code.replaceAll(
    'form.cargoHeightCm = Number(rate.cargoLines?.[0]?.heightCm ?? 0)',
    "form.cargoHeightCm = Number(rate.cargoLines?.[0]?.heightCm ?? 0)\n    hydrateConsolidatedCargoLines(rate)",
  )

  code = patchFunction(code, 'quantityForChargeBasis', (block) => {
    if (block.includes("basis === 'PerChargeableCft'")) return block
    const brace = block.indexOf('{')
    return block.slice(0, brace + 1)
      + "\n  if (consolidatedCargoMode.value && basis === 'PerCft') return Math.max(0.001, number(lclPhysicalCbm.value) * CFT_PER_CBM)"
      + "\n  if (consolidatedCargoMode.value && basis === 'PerChargeableCft') return Math.max(CFT_PER_CBM, number(lclChargeableCbm.value) * CFT_PER_CBM)"
      + block.slice(brace + 1)
  })

  code = patchFunction(code, 'defaultChargeBasis', (block) =>
    block.replace(
      "return 'PerChargeableCbm'",
      "return isUnitedStatesPol.value ? 'PerChargeableCft' : 'PerChargeableCbm'",
    ),
  )

  code = code.replaceAll(
    "PerChargeableCbm: 'Por CBM cobrable',",
    "PerChargeableCbm: 'Por CBM cobrable',\n    PerCft: 'Por CFT',\n    PerChargeableCft: 'Por CFT cobrable',",
  )

  code = code.replace(
    /<button([^>]*:class="form\.dangerousCargo \? 'crystal-flag--active' : ''"[^>]*)>/,
    (tag) => tag
      .replace(/\s+v-if="[^"]*"/, '')
      .replace('> Carga peligrosa', "> {{ shipmentModeForApi === 'Ltl' ? 'Carga IMO' : 'Carga peligrosa' }}"),
  )
  code = code.replace(
    /<Check v-if="form\.dangerousCargo" class="h-4 w-4" \/> Carga peligrosa/,
    "<Check v-if=\"form.dangerousCargo\" class=\"h-4 w-4\" /> {{ shipmentModeForApi === 'Ltl' ? 'Carga IMO' : 'Carga peligrosa' }}",
  )
  code = code.replaceAll(
    'v-if="!ltlCargoMode && form.dangerousCargo && !hasDangerousTechSheet"',
    'v-if="form.dangerousCargo && !hasDangerousTechSheet"',
  )
  code = code.replaceAll(
    "!ltlCargoMode.value && form.dangerousCargo ? 'Carga peligrosa' : null",
    "form.dangerousCargo ? (shipmentModeForApi.value === 'Ltl' ? 'Carga IMO' : 'Carga peligrosa') : null",
  )
  code = code.replaceAll(
    "if (!ltlCargoMode.value && form.dangerousCargo) serviceCodes.add('DANGEROUS_CARGO')",
    "if (form.dangerousCargo) serviceCodes.add('DANGEROUS_CARGO')",
  )
  code = code.replaceAll(
    "if (!ltlCargoMode.value && form.dangerousCargo) addCargoConditionFallback('dangerous', 'Carga peligrosa')",
    "if (form.dangerousCargo) addCargoConditionFallback('dangerous', shipmentModeForApi.value === 'Ltl' ? 'Carga IMO' : 'Carga peligrosa')",
  )
  code = code.replaceAll(
    "case 'DangerousCargo':\n      return !ltlCargoMode.value && form.dangerousCargo",
    "case 'DangerousCargo':\n      return form.dangerousCargo",
  )
  code = code.replaceAll(
    "if (value.includes('carga peligrosa') || value.includes('dangerous') || value.includes('hazmat')) return ltlCargoMode.value ? false : form.dangerousCargo",
    "if (value.includes('carga peligrosa') || value.includes('dangerous') || value.includes('hazmat') || value.includes('imo')) return form.dangerousCargo",
  )

  code = code.replace(
    /<button([^>]*:class="form\.nonStackable \? 'crystal-flag--active' : ''"[^>]*)>/,
    (tag) => {
      if (tag.includes('v-if="')) {
        return tag.replace(/v-if="([^"]*)"/, 'v-if="$1 && !consolidatedCargoMode"')
      }
      return tag.replace('<button', '<button v-if="!consolidatedCargoMode"')
    },
  )

  code = code.replaceAll(
    '{{ landLtlBillableCbm(resolvedFtlTariff).toFixed(3) }} CBM cobrable',
    '{{ formatCargoVolume(landLtlBillableCbm(resolvedFtlTariff)) }} cobrable',
  )

  const scriptEnd = code.lastIndexOf('</script>')
  if (scriptEnd < 0) throw new Error('[pricingConsolidatedCargo20261001] script end not found.')
  code = code.slice(0, scriptEnd) + '\n' + MARKER + '\n' + code.slice(scriptEnd)
  return code
}

export function pricingConsolidatedCargo20261001(): Plugin {
  return {
    name: 'dhole-pricing-consolidated-cargo-20261001',
    transform(source, id) {
      if (id.includes('?')) return null
      const normalizedId = id.replace(/\\/g, '/').split('?')[0]
      if (normalizedId.includes('/src/modules/pricing/existing/')) return null
      if (!WIZARD_SUFFIXES.some((suffix) => normalizedId.endsWith(suffix))) return null
      return { code: patchWizard(source), map: null }
    },
  }
}
