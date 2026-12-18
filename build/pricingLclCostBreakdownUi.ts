import type { Plugin } from 'vite'

const LCL_SELECTOR_PATH = '/src/modules/pricing/components/PricingLclRateSourceSelector.vue'

function replaceOne(source: string, anchor: string, replacement: string, label: string) {
  const occurrences = source.split(anchor).length - 1
  if (occurrences !== 1) {
    throw new Error(`[pricingLclCostBreakdownUi] Expected exactly one ${label} anchor, found ${occurrences}.`)
  }
  return source.replace(anchor, replacement)
}

/**
 * Preserve all route dependencies, including Miami/Moín's poeCode/poeName.
 * The watcher can evolve without breaking the Vite build on exact text anchors.
 */
export function patchOwnLclRoutePreviewWatcher(source: string): string {
  const watchers = [...source.matchAll(/watch\(\s*\(\)\s*=>\s*\[([^\]\n]*)\],\s*\(\)\s*=>\s*void load\(\),?\s*\)/g)]
  if (watchers.length !== 1) {
    throw new Error('[pricingLclCostBreakdownUi] Expected exactly one own-LCL route preview watcher anchor, found ' + watchers.length + '.')
  }

  const original = watchers[0][0]
  const dependencies = watchers[0][1].split(',').map((value) => value.trim()).filter(Boolean)
  for (const required of ['props.chargeableVolumeUnit', 'props.incotermCode', 'props.requestedCbm']) {
    if (!dependencies.includes(required)) dependencies.push(required)
  }
  const replacement = 'watch(\n  () => [' + dependencies.join(', ') + '],\n  () => void load(),\n)'
  return replaceOne(source, original, replacement, 'own-LCL route preview watcher')
}

export function pricingLclCostBreakdownUi(): Plugin {
  return {
    name: 'dhole-pricing-lcl-cost-breakdown-ui',
    enforce: 'pre',
    transform(source, id) {
      const normalizedId = id.replace(/\\/g, '/').split('?')[0]
      if (id.includes('?') || !normalizedId.endsWith(LCL_SELECTOR_PATH)) return null

      let code = source

      code = replaceOne(
        code,
        "  { key: 'cost', label: 'Costo base/CBM', align: 'right', width: '150px' },",
        "  { key: 'cost', label: 'Flete', align: 'right', width: '300px' },",
        'own-LCL route cost column',
      )

      // Preserve the modality union (including the AirConsol alias) rather than
      // depending on a hard-coded list of mode strings.
      const volumeUnitPropAnchor = /^  modality\?: ([^\n]+)\n  polId\?: string \| null/m
      const volumeUnitMatches = [...code.matchAll(new RegExp(volumeUnitPropAnchor.source, 'gm'))]
      if (volumeUnitMatches.length !== 1) {
        throw new Error(
          '[pricingLclCostBreakdownUi] Expected one chargeable volume unit prop anchor, found ' + volumeUnitMatches.length,
        )
      }
      code = code.replace(
        volumeUnitPropAnchor,
        (_match, supportedModes: string) =>
          `  modality?: ${supportedModes}\n  chargeableVolumeUnit?: 'CBM' | 'CFT'\n  polId?: string | null`,
      )

      code = replaceOne(
        code,
        "  modality: 'Maritime',\n  polId: null,",
        "  modality: 'Maritime',\n  chargeableVolumeUnit: 'CBM',\n  polId: null,",
        'chargeable volume unit default',
      )

      code = replaceOne(
        code,
        "const error = ref('')",
        `const error = ref('')\nconst ownPreviewById = ref<Record<string, OwnLclQuoteCalculationDto>>({})`,
        'own-LCL preview state',
      )

      const previewHelpersAnchor = `function cargoForCbm(cbm: number) {\n  return [{ description: 'Cotización LCL', units: 1, totalWeightKg: 0, lengthCm: 100, widthCm: 100, heightCm: cbm * 100 }]\n}`
      const previewHelpersReplacement = `${previewHelpersAnchor}\n\nfunction ownPreview(row: OwnLclConsolidationDto) {\n  return ownPreviewById.value[row.id] ?? null\n}\n\nconst OWN_LCL_CFT_PER_CBM = 35.3146667\nconst isMiamiChargeableDisplay = computed(() =>\n  props.chargeableVolumeUnit === 'CFT',\n)\nconst requestedChargeableDisplay = computed(() =>\n  isMiamiChargeableDisplay.value ? n(props.requestedCbm) * OWN_LCL_CFT_PER_CBM : n(props.requestedCbm),\n)\nconst requestedChargeableLabel = computed(() =>\n  isMiamiChargeableDisplay.value ? 'CFT cobrable calculado' : 'CBM cobrable calculado',\n)\nfunction updateRequestedChargeableDisplay(value: string | number | null) {\n  const normalized = Math.max(0, n(value))\n  updateCbm(isMiamiChargeableDisplay.value ? normalized / OWN_LCL_CFT_PER_CBM : normalized)\n}\nfunction ownFreightUnit(row: OwnLclConsolidationDto) {\n  return isMiamiOwnLclRow(row) ? 'CFT' : 'CBM'\n}\nfunction ownFreightRateDisplay(row: OwnLclConsolidationDto, perCbm: number | null | undefined) {\n  const value = n(perCbm)\n  return isMiamiOwnLclRow(row) ? value / OWN_LCL_CFT_PER_CBM : value\n}\n\nfunction destinationDisplay(code: string | null | undefined) {\n  const label = String(props.destinationLabel ?? '').trim()\n  if (label) return label\n  const key = String(code ?? '').toUpperCase()\n  if (key === 'CR') return 'Costa Rica / GAM'\n  if (key === 'PA') return 'Panamá'\n  if (key === 'NI') return 'Nicaragua / Managua'\n  if (key === 'HN') return 'Honduras / San Pedro Sula'\n  if (key === 'GT') return 'Guatemala'\n  if (key === 'SV') return 'El Salvador'\n  return 'Destino final'\n}\n\nfunction selectedPolDisplay(preview: OwnLclQuoteCalculationDto | null) {\n  const label = String(props.polName || props.polCode || '').trim()\n  if (label) return label\n  return preview?.polCode ?? 'Shanghai, China'\n}\n\nfunction isMiamiOwnLclRow(row: OwnLclConsolidationDto) {\n  return canonicalOwnLclOrigin(row.polName || row.polCode) === 'miami'\n}\n\nfunction ownPhysicalBaseDisplay(row: OwnLclConsolidationDto) {\n  if (isMiamiOwnLclRow(row)) return 'Matriz propia Miami'\n  if (canonicalOwnLclOrigin(row.polName || row.polCode) === 'shanghai' && requestedOwnLclOrigins().has('yantian')) {\n    return 'Matriz Shanghai (Yantian usa diferencial Shenzhen) → Balboa'\n  }\n  return canonicalOwnLclOrigin(row.polName || row.polCode) === 'shanghai'\n    ? 'Base física Shanghai → Balboa'\n    : 'Base física ' + (row.polName || row.polCode || 'POL propio') + ' → Balboa'\n}\n\nasync function loadOwnPreviews(rows: OwnLclConsolidationDto[]) {\n  const generation = ownLoadGeneration\n  ownPreviewById.value = {}\n  const destination = destinationCode()\n  if (!destination || !rows.length) {\n    ownPreviewById.value = {}\n    return\n  }\n\n  const cbm = requested()\n  const cargoLines = props.cargoLines.length ? props.cargoLines : cargoForCbm(cbm)\n  const results = await Promise.allSettled(rows.map((row) =>\n    OwnLclConsolidationService.calculate(row.id, {\n      destinationCode: destination,\n      incoterm: props.incotermCode || 'FOB',\n      cargoLines,\n      polCode: ownCalculationPolCode(row),\n      salePerCbm: null,\n      sets: 1,\n      hbl: 1,\n      pickupCost: 0,\n      pickupSale: 0,\n      useShanghaiPickupFallback: ownFallback(row),\n      discount: 0,\n      commercialPlan: props.commercialPlan,\n      cargoValue: Math.max(0, n(props.cargoValue)),\n      whsQty: Math.max(1, Math.trunc(n(props.whsQty))),\n      includeSed: Boolean(props.includeSed),\n      sedQty: Math.max(1, Math.trunc(n(props.sedQty))),\n      isDangerousCargo: Boolean(props.dangerousCargo),\n      isBonded: Boolean(props.bonded),\n    }),\n  ))\n\n  const next: Record<string, OwnLclQuoteCalculationDto> = {}\n  results.forEach((result, index) => {\n    if (result.status === 'fulfilled') next[rows[index].id] = result.value\n  })\n  if (generation === ownLoadGeneration) ownPreviewById.value = next\n}`
      code = replaceOne(code, previewHelpersAnchor, previewHelpersReplacement, 'own-LCL preview helpers')

      const legacyPreviewLoadAnchor = `    if (!filteredOwn.value.length && filteredColoaders.value.length) tab.value = 'Coloader'`
      const airPreviewLoadAnchor = `    if (isAir.value || (!filteredOwn.value.length && filteredColoaders.value.length)) tab.value = 'Coloader'`
      if (code.includes(airPreviewLoadAnchor)) {
        code = code.replace(
          airPreviewLoadAnchor,
          `    if (!isAir.value) await loadOwnPreviews(ownRows.value.filter((row) => !isHistoricalOwn(row) && !ownSelectionBlockReason(row)))\n    if (isAir.value || (!filteredOwn.value.length && filteredColoaders.value.length)) tab.value = 'Coloader'`,
        )
      } else {
        code = replaceOne(
          code,
          legacyPreviewLoadAnchor,
          `    await loadOwnPreviews(ownRows.value.filter((row) => !isHistoricalOwn(row) && !ownSelectionBlockReason(row)))\n    if (!filteredOwn.value.length && filteredColoaders.value.length) tab.value = 'Coloader'`,
          'load selected-route previews',
        )
      }

      const routeAnchor = `<template #cell-route="{ row }">\n          <div><p class="font-bold">{{ row.polName || row.polCode }} → {{ row.poeName || row.poeCode || 'Panamá' }} / Centroamérica</p><p class="mt-0.5 text-xs text-[var(--dh-text-muted)]">{{ row.carrierName || row.carrierCode || 'Naviera pendiente' }} · ETD {{ row.etd || '—' }}</p></div>\n        </template>`
      const routeReplacement = `<template #cell-route="{ row }">\n          <div>\n            <p class="font-bold">{{ ownConsolidationSupportsPol(row) ? selectedPolDisplay(ownPreview(row)) : (row.polName || row.polCode || 'Otro origen') }} → {{ isMiamiOwnLclRow(row) ? (props.poeName || 'Puerto Moín, Costa Rica') : destinationDisplay(ownPreview(row)?.destinationCode) }}</p>\n            <p class="mt-0.5 text-xs text-[var(--dh-text-muted)]">{{ ownPhysicalBaseDisplay(row) }} · {{ row.carrierName || row.carrierCode || 'Naviera pendiente' }} · ETD {{ row.etd || '—' }} <span v-if=\"ownDepartureExpired(row)\" class=\"font-black text-amber-600\"> · ETD vencido</span><span v-if=\"ownDepartureBeforeCargo(row)\" class=\"font-black text-amber-600\"> · ETD anterior a la disponibilidad de carga</span><span v-if=\"ownCutoffExpired(row)\" class=\"font-black text-amber-600\"> · Fecha de corte vencida</span><span v-if=\"!ownConsolidationSupportsPol(row)\" class=\"font-black text-amber-600\"> · POL distinto, solo consulta</span></p>\n          </div>\n        </template>`
      code = replaceOne(code, routeAnchor, routeReplacement, 'selected own-LCL route label')

      const cellAnchor = `<template #cell-cost="{ row }"><span class="font-black">USD {{ money((n(row.oceanFreight) + n(row.carrierDestinationCostTotal)) / Math.max(n(row.maximumCbm), 1)) }}</span></template>`
      const cellReplacement = `<template #cell-cost="{ row }">\n          <div v-if="isHistoricalOwn(row)" class="space-y-1 text-right">
            <p class="font-black">Consolidado seleccionado en esta tarifa</p>
            <p class="text-[10px] font-semibold text-[var(--dh-text-muted)]">Cerrado / histórico: consultar los importes guardados en Pantallas 7 y 8.</p>
          </div>
          <div v-else-if="ownPreview(row)" class="space-y-0.5 text-right">\n            <p class="font-black">Costo flete USD {{ money(ownFreightRateDisplay(row, ownPreview(row)?.freightCostPerCbm)) }} / {{ ownFreightUnit(row) }}</p>\n            <p class="text-[10px] font-semibold text-[var(--dh-text-muted)]">Ocean {{ money(ownFreightRateDisplay(row, ownPreview(row)?.baseOceanCostPerCbm)) }} / {{ ownFreightUnit(row) }} · Origen +{{ money(ownFreightRateDisplay(row, ownPreview(row)?.originSurchargePerCbm)) }}</p>\n            <p v-if="isMiamiOwnLclRow(row)" class="text-[10px] font-semibold text-[var(--dh-text-muted)]">Matriz Miami: Manejos, Forwarding, HBL, Bunker y THC/D se agregan como cargos separados del flete marítimo.</p>\n            <p v-else-if="ownPreview(row)?.destinationCode === 'CR'" class="text-[10px] font-semibold text-[var(--dh-text-muted)]">Ruta CR incluida en flete: Destino {{ money(ownPreview(row)?.destinationCostPerCbm) }} · Traslado {{ money(ownPreview(row)?.routeTransferCostPerCbm) }}</p>\n            <p v-else-if="ownPreview(row)?.destinationCode !== 'PA'" class="text-[10px] font-semibold text-[var(--dh-text-muted)]">Cargos de destino separados; no forman parte del costo del flete marítimo.</p>\n            <p v-else class="text-[10px] font-semibold text-[var(--dh-text-muted)]">Destination Charge y cargos Panamá se agregan por separado.</p>\n            <p class="text-[10px] font-black text-[var(--dh-primary)]">Venta flete USD {{ money(ownFreightRateDisplay(row, ownPreview(row)?.recommendedSalePerCbm)) }} / {{ ownFreightUnit(row) }}</p>\n          </div>\n          <div v-else class="space-y-0.5 text-right">\n            <p class="font-black">Ocean USD {{ money(n(row.oceanFreight) / Math.max(n(row.maximumCbm), 1)) }}</p>\n            <p class="text-[10px] font-semibold text-[var(--dh-text-muted)]">{{ ownSelectionBlockReason(row) ? 'Ruta incompatible; solo consulta.' : loading ? 'Calculando flete para la ruta seleccionada…' : 'No se pudo obtener el flete. Seleccione para reintentar.' }}</p>\n          </div>\n        </template>`
      code = replaceOne(code, cellAnchor, cellReplacement, 'selected own-LCL route breakdown')

      code = patchOwnLclRoutePreviewWatcher(code)

      code = replaceOne(
        code,
        '<DhInput :model-value="requestedCbm" type="number" label="CBM cobrable calculado" :disabled="requestedCbmLocked" @update:model-value="updateCbm" />',
        '<DhInput :model-value="requestedChargeableDisplay" type="number" :label="requestedChargeableLabel" :disabled="requestedCbmLocked" @update:model-value="updateRequestedChargeableDisplay" />',
        'Miami CFT chargeable display',
      )

      // Pantalla 5: en móvil no renderizar una tabla de escritorio comprimida. Cada
      // consolidado se presenta como una tarjeta legible; la tabla completa se conserva
      // desde md en adelante para no alterar la experiencia de escritorio.
      code = replaceOne(
        code,
        `    <div class="flex gap-2 rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-input)] p-1.5">`,
        `    <div class="grid gap-1.5 rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-input)] p-1.5" :class="isAir ? 'grid-cols-1' : 'grid-cols-2'">`,
        'responsive LCL source tabs',
      )

      code = replaceOne(
        code,
        `    <div v-if="tab === 'Own'">\n      <DhDataTable :columns="ownColumns" :rows="filteredOwn" :loading="loading" empty-text="No hay consolidados propios disponibles para este POL.">`,
        `    <div v-if="tab === 'Own' && !isAir">\n      <div class="space-y-3 md:hidden">\n        <div v-if="loading" class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-5 text-center text-sm font-bold text-[var(--dh-text-muted)]">Cargando consolidados…</div>\n        <div v-else-if="!filteredOwn.length" class="rounded-2xl border border-dashed border-[var(--dh-border)] bg-[var(--dh-card)] p-5 text-center text-sm font-bold text-[var(--dh-text-muted)]">No hay consolidados propios disponibles para este POL.</div>\n        <article\n          v-for="row in filteredOwn"\n          v-else\n          :key="\`own-mobile:${'${row.id}'}\`"\n          class="rounded-[22px] border bg-[var(--dh-card)] p-4 shadow-sm transition"\n          :class="modelValue === \`Own:${'${row.id}'}\` ? 'border-[var(--dh-primary)] ring-2 ring-[rgb(var(--dh-primary-rgb)/0.12)]' : 'border-[var(--dh-border)]'"\n        >\n          <div class="flex items-start justify-between gap-3">\n            <div class="min-w-0">\n              <p class="break-words text-base font-black text-[var(--dh-text)]">{{ row.name }}</p>\n              <p class="mt-1 text-[11px] font-bold text-[var(--dh-text-muted)]">{{ row.matrixVersion }} · {{ row.booking || 'Sin booking' }}</p>\n            </div>\n            <DhBadge v-if="isHistoricalOwn(row)" :label="historicalOwnUnavailable(row) ? 'Cerrado · Seleccionado' : 'Seleccionado'" variant="warning" />\n            <DhBadge v-else-if="modelValue === \`Own:${'${row.id}'}\`" label="Seleccionado" variant="success" />\n          </div>\n          <div class="mt-4 rounded-2xl bg-[var(--dh-input)] p-3">\n            <span class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">{{ ownConsolidationSupportsPol(row) ? 'Ruta cotizada' : 'Otra salida · Solo consulta' }}</span>\n            <p class="mt-1 break-words text-sm font-black leading-snug">{{ ownConsolidationSupportsPol(row) ? selectedPolDisplay(ownPreview(row)) : (row.polName || row.polCode || 'Otro origen') }} → {{ isMiamiOwnLclRow(row) ? (props.poeName || 'Puerto Moín, Costa Rica') : destinationDisplay(ownPreview(row)?.destinationCode) }}</p>\n            <p class="mt-1 break-words text-[11px] font-semibold leading-relaxed text-[var(--dh-text-muted)]">{{ ownPhysicalBaseDisplay(row) }} · {{ row.carrierName || row.carrierCode || 'Naviera pendiente' }}</p>\n          </div>\n          <div class="mt-3 grid grid-cols-2 gap-2">\n            <div class="rounded-xl border border-[var(--dh-border)] p-3">\n              <span class="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">CBM disponibles</span>\n              <p class="mt-1 text-sm font-black">{{ remainingCbm(row).toFixed(2) }} CBM</p>\n              <p class="mt-1 text-[10px] font-semibold text-[var(--dh-text-muted)]">{{ approvedCbm(row).toFixed(2) }} aprobados / {{ n(row.maximumCbm).toFixed(2) }} totales</p>\n              <DhBadge v-if="!isHistoricalOwn(row) && ownHasInsufficientCapacity(row)" label="Capacidad insuficiente · Solo cotización" variant="warning" />\n            </div>\n            <div class="rounded-xl border border-[var(--dh-border)] p-3">\n              <span class="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">ETD</span>\n              <p class="mt-1 text-sm font-black">{{ row.etd || '—' }}</p>\n              <DhBadge v-if=\"ownDepartureExpired(row)\" label=\"ETD vencido\" variant=\"warning\" />\n              <DhBadge v-if=\"ownDepartureBeforeCargo(row)\" label=\"ETD anterior a la disponibilidad de carga\" variant=\"warning\" />\n              <DhBadge v-if=\"ownCutoffExpired(row)\" label=\"Fecha de corte vencida\" variant=\"warning\" />\n            </div>\n            <div class="col-span-2 rounded-xl border border-[var(--dh-border)] p-3">\n              <span class="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Flete / {{ ownFreightUnit(row) }}</span>\n              <p v-if="isHistoricalOwn(row)" class="mt-1 text-sm font-black">Tarifa histórica seleccionada</p>
              <p v-else class="mt-1 text-sm font-black">Costo USD {{ money(ownFreightRateDisplay(row, ownPreview(row)?.freightCostPerCbm ?? (n(row.oceanFreight) / Math.max(n(row.maximumCbm), 1)))) }}</p>\n              <p v-if="ownPreview(row)" class="mt-1 text-[10px] font-semibold leading-relaxed text-[var(--dh-text-muted)]">Ocean {{ money(ownFreightRateDisplay(row, ownPreview(row)?.baseOceanCostPerCbm)) }} / {{ ownFreightUnit(row) }} · Origen +{{ money(ownFreightRateDisplay(row, ownPreview(row)?.originSurchargePerCbm)) }}</p>\n              <p v-if="isMiamiOwnLclRow(row)" class="mt-1 text-[10px] font-semibold text-[var(--dh-text-muted)]">Los cargos de la matriz Miami se agregan como líneas separadas en Pantalla 7.</p>\n              <p v-else-if="ownPreview(row)?.destinationCode !== 'PA' && ownPreview(row)?.destinationCode !== 'CR'" class="mt-1 text-[10px] font-semibold text-[var(--dh-text-muted)]">Los cargos Centroamérica se agregan como líneas separadas en Pantalla 7.</p>\n              <p v-if="ownPreview(row)" class="mt-1 text-[11px] font-black text-[var(--dh-primary)]">Venta flete USD {{ money(ownPreview(row)?.recommendedSalePerCbm) }} / CBM</p>\n            </div>\n          </div>\n          <DhButton class="mt-4 w-full" :label="isHistoricalOwn(row) ? 'Seleccionado' : ownSelectionBlockReason(row) || (modelValue === \`Own:${'${row.id}'}\` ? 'Seleccionado' : 'Seleccionar consolidado')" :icon="modelValue === \`Own:${'${row.id}'}\` ? Check : undefined" :disabled="viewOnly || Boolean(ownSelectionBlockReason(row))" :loading="selecting === \`Own:${'${row.id}'}\`" @click="chooseOwn(row)" />\n        </article>\n      </div>\n      <DhDataTable class="hidden md:block" :columns="ownColumns" :rows="filteredOwn" :loading="loading" empty-text="No hay consolidados propios disponibles para este POL.">`,
        'own-LCL mobile cards',
      )

      const legacyColoaderTableAnchor = `    <div v-else>\n      <DhDataTable :columns="coloaderColumns" :rows="filteredColoaders" :loading="loading" empty-text="No hay tarifarios LCL de coloader vigentes para esta ruta.">`
      const airColoaderTableAnchor = `    <div v-else>\n      <DhDataTable :columns="coloaderColumns" :rows="filteredColoaders" :loading="loading" :empty-text="isAir ? 'No hay tarifarios aéreos vigentes para esta ruta.' : 'No hay tarifarios LCL de coloader vigentes para esta ruta.'">`
      const coloaderTableAnchor = code.includes(airColoaderTableAnchor)
        ? airColoaderTableAnchor
        : legacyColoaderTableAnchor
      code = replaceOne(
        code,
        coloaderTableAnchor,
        `    <div v-else>\n      <div class="space-y-3 md:hidden">\n        <div v-if="loading" class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-5 text-center text-sm font-bold text-[var(--dh-text-muted)]">{{ isAir ? 'Cargando tarifarios aéreos…' : 'Cargando tarifarios coloader…' }}</div>\n        <div v-else-if="!filteredColoaders.length" class="rounded-2xl border border-dashed border-[var(--dh-border)] bg-[var(--dh-card)] p-5 text-center text-sm font-bold text-[var(--dh-text-muted)]">{{ isAir ? 'No hay tarifarios aéreos vigentes para esta ruta.' : 'No hay tarifarios LCL de coloader vigentes para esta ruta.' }}</div>\n        <article\n          v-for="row in filteredColoaders"\n          v-else\n          :key="\`coloader-mobile:${'${row.id}'}\`"\n          class="rounded-[22px] border bg-[var(--dh-card)] p-4 shadow-sm transition"\n          :class="modelValue === \`Coloader:${'${row.id}'}\` ? 'border-[var(--dh-primary)] ring-2 ring-[rgb(var(--dh-primary-rgb)/0.12)]' : 'border-[var(--dh-border)]'"\n        >\n          <div class="flex items-start justify-between gap-3">\n            <div class="min-w-0">\n              <p class="break-words text-base font-black">{{ row.providerName || row.providerCode || (isAir ? 'Proveedor aéreo' : 'Coloader') }}</p>\n              <p class="mt-1 text-[11px] font-bold text-[var(--dh-text-muted)]">{{ row.rateCode }} · {{ row.carrierName || row.carrierCode || (isAir ? 'Sin aerolínea' : 'Sin naviera') }}</p>\n            </div>\n            <DhBadge v-if="modelValue === \`Coloader:${'${row.id}'}\`" label="Seleccionado" variant="success" />\n          </div>\n          <div class="mt-4 rounded-2xl bg-[var(--dh-input)] p-3">\n            <span class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Ruta</span>\n            <p class="mt-1 break-words text-sm font-black leading-snug">{{ row.polName }} → {{ row.podName || row.poeName }}</p>\n          </div>\n          <div class="mt-3 grid grid-cols-2 gap-2">\n            <div class="rounded-xl border border-[var(--dh-border)] p-3">\n              <span class="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Vigencia</span>\n              <p class="mt-1 text-xs font-black">{{ row.validFrom }} – {{ row.validTo }}</p>\n            </div>\n            <div class="rounded-xl border border-[var(--dh-border)] p-3">\n              <span class="text-[9px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Flete / CBM</span>\n              <p class="mt-1 text-sm font-black">{{ coloaderFreightPerCbm(row) == null ? '—' : currencyValue(row) + ' ' + money(coloaderFreightPerCbm(row)) }}</p>\n              <p class="mt-1 text-[10px] font-semibold text-[var(--dh-text-muted)]">Total base {{ currencyValue(row) }} {{ money(row.totalSaleAmount) }}</p>\n            </div>\n          </div>\n          <DhButton class="mt-4 w-full" :label="modelValue === \`Coloader:${'${row.id}'}\` ? 'Seleccionado' : (isAir ? 'Seleccionar tarifa' : 'Seleccionar coloader')" :icon="modelValue === \`Coloader:${'${row.id}'}\` ? Check : undefined"  :disabled="viewOnly" @click="chooseColoader(row)" />\n        </article>\n      </div>\n      <DhDataTable class="hidden md:block" :columns="coloaderColumns" :rows="filteredColoaders" :loading="loading" :empty-text="isAir ? 'No hay tarifarios aéreos vigentes para esta ruta.' : 'No hay tarifarios LCL de coloader vigentes para esta ruta.'">`,
        'coloader mobile cards',
      )

      return { code, map: null }
    },
  }
}