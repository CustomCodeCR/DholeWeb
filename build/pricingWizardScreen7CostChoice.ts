import type { Plugin } from 'vite'

const WIZARD_PATH = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'

function replaceOnce(source: string, anchor: string, replacement: string, label: string) {
  const count = source.split(anchor).length - 1
  if (count !== 1) {
    throw new Error('[pricingWizardScreen7CostChoice] ' + label + ': expected 1 anchor, got ' + count)
  }
  return source.replace(anchor, replacement)
}

function patchWizard(source: string) {
  let code = source
  const stateAnchor = 'const rateLines = ref<RateLine[]>([])'
  code = replaceOnce(code, stateAnchor, stateAnchor + String.raw`
const screen7RefreshPromptOpen = ref(false)
const screen7RefreshBusy = ref(false)
const screen7RefreshAllowed = ref(false)
const screen7OwnLclRefreshContext = ref('')
// The confirmation is for an existing persisted quote only.
// Newly created quotations always use current catalog costs automatically.
const screen7RequiresConfirmation = computed(() => Boolean(props.rateId) && !props.viewOnly)
`, 'line state')

  // Do not silently replace edited/persisted rows when an upstream watcher
  // asks for catalog costs again. First-time generation still runs normally.
  const rebuildAnchor = 'function rebuildRateLines() {\n  if (pricingDraftRestoring.value) return'
  code = replaceOnce(code, rebuildAnchor, rebuildAnchor + String.raw`
  if (screen7RequiresConfirmation.value && rateLines.value.length > 0 && !screen7RefreshAllowed.value) {
    screen7RefreshPromptOpen.value = true
    return
  }
`, 'rebuild guard')

  // A persisted rate is the authoritative source until the user elects to
  // reapply live catalog data; preserve both amounts and line membership.
  const eagerSync = '    if (!props.viewOnly) syncPersistedLinesWithChangedConfiguredCosts()'
  if (code.includes(eagerSync)) code = code.replace(eagerSync, '    // Keep the persisted price snapshot until Pricing authorizes a catalog refresh.')
  const eagerAdd = '    rateLines.value = uniqueReleaseLines\n    mergeConfiguredOptionalCostsIntoRateLines()'
  if (code.includes(eagerAdd)) code = code.replace(eagerAdd, '    rateLines.value = uniqueReleaseLines')

  // Guardar una revisión nunca recarga los montos del catálogo en silencio.
  // Pantalla 7 dispone del botón explícito "Actualizar desde la base de datos".
  // Si el operador decidió conservar o editar líneas, enviar exactamente esos valores.
  const saveSync = '    await loadApplicableCosts()\\n    syncPersistedLinesWithChangedConfiguredCosts()'.replace('\\n', '\n')
  // The source wizard already preserves persisted amounts after the DH-380 patch.
  // Keep compatibility when this old automatic-sync anchor is no longer present.
  if (code.includes(saveSync)) code = replaceOnce(code, saveSync,
    '    // Se mantienen los valores editados del snapshot; solo refrescar por acción expresa.',
    'edit save must not overwrite existing charges')

  const scriptEnd = '\n</script>'
  const script = String.raw`

function restoreInitialRevisionDetails() {
  if (!editingRate.value || props.viewOnly) return
  const revision = [...rateRevisions.value].sort((a, b) => a.revisionNumber - b.revisionNumber)
    .find(item => {
      const snapshot = revisionSnapshotRecord(item)
      return snapshot && revisionMatchesCurrentRate(snapshot, editingRate.value!)
        && Array.isArray(snapshotField<unknown[]>(snapshot, 'Details', 'details'))
    })
  const snapshot = revision ? revisionSnapshotRecord(revision) : null
  const originals = snapshot ? snapshotField<unknown[]>(snapshot, 'Details', 'details') : null
  if (!revision || !Array.isArray(originals) || originals.length === 0) {
    toastStore.warning('Sin revisión original compatible', 'No se encontró un historial con detalles para la ruta y proveedores actuales. No se modificó ninguna línea.')
    return
  }
  const types: Record<number, string> = {
    0: 'Other', 1: 'Freight', 2: 'OriginCharge', 3: 'DestinationCharge', 4: 'PortCharge',
    5: 'CustomsCharge', 6: 'InlandTransport', 7: 'AgentCharge', 8: 'Documentation', 9: 'Insurance',
  }
  const kinds: Record<number, string> = { 0: 'Optional', 1: 'Fixed', 2: 'Variable' }
  const bases: Record<number, string> = {
    0: 'PerShipment', 1: 'PerContainer', 2: 'PerTruck', 3: 'PerTeu', 4: 'PerPickup',
    10: 'PerCbm', 11: 'PerChargeableCbm', 12: 'PerCft', 13: 'PerChargeableCft',
    20: 'PerKg', 21: 'Per100Kg', 22: 'PerTon', 23: 'PerLb', 30: 'PerPallet',
    31: 'PerPackage', 40: 'PerDocument', 50: 'PerService',
  }
  const enumLabel = (value: unknown, choices: Record<number, string>, fallback: string) =>
    typeof value === 'number' ? (choices[value] || fallback) : String(value ?? fallback)
  const persistedIds = new Set(editingRate.value.rateDetails.map(detail => detail.id))
  const restored: RateLine[] = []
  for (const [index, entry] of originals.entries()) {
    if (!entry || typeof entry !== 'object') break
    const record = entry as Record<string, unknown>
    const read = (key: string) => record[key] ?? record[key[0]!.toLowerCase() + key.slice(1)]
    const historicId = String(read('Id') ?? '')
    const detailId = persistedIds.has(historicId) ? historicId : null
    const name = String(read('Name') ?? '').trim()
    const currencyId = String(read('CurrencyId') ?? '')
    const detailType = enumLabel(read('CostDetailType'), types, 'Other') as CostDetailType
    const costType = enumLabel(read('CostType'), kinds, 'Variable') as CostType
    const chargeBasis = enumLabel(read('ChargeBasis'), bases, 'PerShipment') as ChargeBasis
    if (!name || !currencyId || !Number.isFinite(Number(read('CostAmount'))) || !Number.isFinite(Number(read('SaleAmount')))) break
    // A deleted detail cannot reuse its historical RateDetail.Id. Reinsert
    // its exact historical price as a manual snapshot; never take today's master.
    const costId = detailId ? (String(read('CostId') ?? '') || null) : null
    const currencyCode = String(read('CurrencyCode') ?? '')
    restored.push({
      key: detailId ? 'restored:' + detailId : 'rev:' + revision.revisionNumber + ':' + index,
      detailId, costId, name, costDetailType: detailType, costType,
      chargeBasis, section: sectionForDetail(detailType, name),
      currencyId, currencyName: String(read('CurrencyName') ?? ''),
      currencyCode, amountCurrencyCode: currencyCode,
      costAmount: Number(read('CostAmount')), saleAmount: Number(read('SaleAmount')),
      notes: read('Notes') == null ? null : String(read('Notes')),
      billToClient: read('BillToClient') == null ? null : String(read('BillToClient')),
      included: true, optional: costType === 'Optional', manual: !costId,
      applyDestinationTax: Boolean(read('ApplyDestinationTax')),
      destinationTaxRate: Number(read('DestinationTaxRate') ?? 0),
    })
  }
  if (restored.length !== originals.length) {
    toastStore.warning('Historial incompatible', 'Alguna línea original no tiene identidad, moneda o importes válidos. No se aplicó una restauración parcial.')
    return
  }
  // Deletions are explicit, idempotent and carried in removedExtraDetailIds.
  const keepIds = new Set(restored.map(line => line.detailId).filter((id): id is string => Boolean(id)))
  explicitlyRemovedPersistedDetailIds.value = new Set(editingRate.value.rateDetails
    .map(detail => detail.id).filter(id => !keepIds.has(id)))
  removedScreen7LineKeys.value = []
  rateLines.value = restored
  const freight = restored.find(line => line.costDetailType === 'Freight')
  if (freight) { form.freightCost = freight.costAmount; form.freightSale = freight.saleAmount }
  screen7RefreshPromptOpen.value = false
  toastStore.success('Revisión original preparada', restored.length + ' cargos de la revisión ' + revision.revisionNumber +
    ' cargados. Revise los importes en Pantalla 7 y guarde la modificación para restaurarlos en Pricing.')
}

function screen7CostLineKey(line: RateLine) {
  // A persisted detail can have a different Vue key to an unsaved catalog row.
  return line.costId
    ? 'cost:' + line.costId
    : 'line:' + normalizeCatalogValue(line.name) + '|' + line.costDetailType + '|' + line.section
}

// Costs can have several related agents/navieras. The legacy single ID may
// point to the first relation (RS/ONE), not the currently selected one.
// Only relationships actually selected for this quote may be refreshed.
function screen7CostMatchesSelectedProviders(cost: CostSelectDto) {
  const matches = (
    relations: Array<{ id: string }> | null | undefined,
    legacyId: string | null | undefined,
    selectedId: string,
  ) => {
    const ids = Array.isArray(relations)
      ? relations.map((item) => String(item.id ?? '').trim()).filter(Boolean)
      : []
    if (ids.length) return Boolean(selectedId) && ids.includes(selectedId)
    return !legacyId || (Boolean(selectedId) && String(legacyId) === selectedId)
  }
  // A multi-equipment FCL quotation may intentionally select more than one
  // carrier. Match any actually selected carrier, never an unselected one.
  const selectedCarrierIds = shipmentModeForApi.value === 'Fcl'
    && fclAllCarrierIds.value.length > 0
    ? fclAllCarrierIds.value
    : [form.carrierId]
  return matches(cost.agents, cost.agentId, String(costContextAgentId() || form.agentId || ''))
    && selectedCarrierIds.some((id) =>
      matches(cost.carriers, cost.carrierId, String(id || '')))

}

function screen7IsFormerProviderCost(
  line: RateLine,
  knownCatalogById: Map<string, CostSelectDto>,
) {
  if (!line.costId || line.manual) return false
  const configured = knownCatalogById.get(line.costId)
  return Boolean(configured && !screen7CostMatchesSelectedProviders(configured))
}

function keepScreen7CurrentLines() {
  screen7RefreshPromptOpen.value = false
  pricingDraftLastLineContext = pricingDraftLineContextKey()
  savePricingDraftNow()
}

function screen7CatalogRateLine(cost: CostSelectDto, previous?: RateLine): RateLine | null {
  const amount = resolvedConditionalCost(cost)
  if (!amount) return null

  // Reconcile persisted details by their stable CostId. Generated wizard rows
  // can be empty for no-freight Incoterms, edited LCL, or legacy routes even
  // when Pricing returned matching costs.
  const currency = selectedCurrency.value ?? catalogs.currencies[0]
  if (!currency) return null
  const optional = cost.costType === 'Optional'
  const line: RateLine = {
    key: previous?.key ?? 'cost:' + cost.id,
    detailId: previous?.detailId,
    section: sectionForCost(cost),
    name: cost.name,
    costDetailType: cost.costDetailType,
    costType: cost.costType,
    chargeBasis: cost.chargeBasis ?? defaultChargeBasis(cost.costDetailType),
    costId: previous?.costId ?? cost.id,
    contextLabel: costContextLabel(cost),
    notes: cost.notes?.trim() || null,
    serviceIds: cost.services?.map((service) => service.id) ?? [],
    billToClient: previous?.billToClient,
    currencyId: cost.currencyId || currency.id,
    currencyName: cost.currencyName || displayValue(currency),
    currencyCode: cost.currencyCode || currency.code,
    amountCurrencyCode: cost.currencyCode || currency.code,
    costAmount: number(amount.costAmount),
    saleAmount: number(amount.saleAmount),
    included: previous?.included ?? !optional,
    optional,
    manual: false,
    applyDestinationTax: previous?.applyDestinationTax,
    destinationTaxRate: previous?.destinationTaxRate,
  }
  enforceLineCurrency(line)
  return line
}


function screen7OwnLclDestinationCode() {
  const label = normalizeCatalogValue(displayValue(resolvePodForDestination() ?? selectedDestination.value))
  if (/costa rica|san jose|gam|caldera|limon|moin/.test(label)) return 'CR'
  if (/panama|colon|cfz|czf/.test(label)) return 'PA'
  if (/nicaragua|managua/.test(label)) return 'NI'
  if (/honduras|san pedro sula/.test(label)) return 'HN'
  if (/guatemala/.test(label)) return 'GT'
  if (/salvador|san salvador/.test(label)) return 'SV'
  return ''
}

function screen7OwnLclPolCode() {
  const origin = normalizeCatalogValue(
    [displayValue(selectedOrigin.value), selectedOrigin.value?.code].filter(Boolean).join(' '),
  )
  const aliases: Record<string, string> = {
    ningbo: 'NINGBO', cnngb: 'NINGBO',
    qingdao: 'QINGDAO', cntao: 'QINGDAO',
    xiamen: 'XIAMEN', cnxmn: 'XIAMEN',
    shantou: 'SHANTOU', cnswa: 'SHANTOU',
    dalian: 'DALIAN', cndlc: 'DALIAN',
    chongqing: 'CHONGQING', cnckg: 'CHONGQING',
    fuzhou: 'FUZHOU', cnfoc: 'FUZHOU',
    shenzhen: 'SHENZHEN', cnszx: 'SHENZHEN',
    xingang: 'XINGANG', tianjin: 'XINGANG',
    shekou: 'SHEKOU', guangzhou: 'GUANGZHOU',
    miami: 'MIAMI', usmia: 'MIAMI',
    shanghai: 'SHANGHAI', cnsha: 'SHANGHAI',
  }
  for (const [alias, code] of Object.entries(aliases)) {
    if (origin.includes(alias)) return code
  }
  // Internal Config item codes are not UN/LOCODEs; the consolidation's
  // physical POL is a safer fallback than passing POL-2026-NNN to Pricing.
  const persisted = normalizeCatalogValue(
    String(editingRate.value?.polName ?? '')
      + ' ' + String(editingRate.value?.polCode ?? ''),
  )
  for (const [alias, code] of Object.entries(aliases)) {
    if (persisted.includes(alias)) return code
  }
  // Unknown Chinese commercial origins (e.g. Shandong, China) use the
  // Shanghai pickup fallback. Do not substitute Shanghai as the customer's POL.
  const commercialLabels = [
    displayValue(selectedOrigin.value),
    String(editingRate.value?.polName ?? ''),
    String(selectedOrigin.value?.name ?? ''),
  ].map((label) => String(label ?? '').trim())
  const chinaLabel = commercialLabels.find((label) =>
    /,\s*(?:china|cn|prc)\s*$/i.test(label) && !/^POL-\d{4}/i.test(label))
  if (chinaLabel) return chinaLabel
  // Opaque Config identifiers are never sufficient evidence of origin.
  throw new Error('No se pudo identificar el POL comercial de LCL propio. Confirme el nombre y país del puerto.')
}

function screen7OwnLclQuoteLineType(name: string): CostDetailType {
  const value = normalizeCatalogValue(name)
  if (/flete internacional|flete miami|miami costa rica|ocean/.test(value)) return 'Freight'
  if (/recolecta|pickup|pick up/.test(value)) return 'OriginCharge'
  if (value.includes('custom')) return 'CustomsCharge'
  if (/seguro|insurance/.test(value)) return 'Insurance'
  if (/doc|manifest|vgm/.test(value)) return 'Documentation'
  if (value.includes('flete terrestre')) return 'InlandTransport'
  if (/cfs|whse|warehouse/.test(value)) return 'OriginCharge'
  return 'DestinationCharge'
}

function screen7OwnLclQuoteLineBasis(basis: string): ChargeBasis {
  const value = normalizeCatalogValue(basis)
  if (value.includes('cft')) return 'PerChargeableCft'
  if (value.includes('cbm')) return 'PerChargeableCbm'
  if (value.includes('document')) return 'PerDocument'
  return 'PerShipment'
}

function screen7OwnLclMatrixMarker(line: RateLine) {
  return /LCL\s*PROPIO|Fuente LCL:\s*Propio|Consolidado(Id)?:/i.test(String(line.notes ?? ''))
}

function screen7OwnLclMatrixIdentity(line: RateLine) {
  return [
    normalizeCatalogValue(line.name),
    line.section,
  ].join('|')
}

async function screen7RefreshOwnLclMatrix(previous: RateLine[]) {
  const source = lclSelectedSource.value
  const selectedId = source?.kind === 'Own' ? String(source.id ?? '') : ''
  const keyId = String(lclSelectedSourceKey.value ?? '').startsWith('Own:')
    ? String(lclSelectedSourceKey.value).slice(4) : ''
  const persistedId = persistedOwnLclConsolidationId()
  const consolidationId = selectedId || keyId || persistedId
  if (!consolidationId) {
    throw new Error('La tarifa no contiene un identificador de consolidado propio. No se modificaron sus líneas.')
  }
  const savedShanghaiPickup = selectedIncotermCode.value === 'FCA' ? undefined : previous.find((line) =>
    /LCL ORIGEN SIN TARIFA/i.test(String(line.notes ?? ''))
      && /recolecta|pickup/i.test(normalizeCatalogValue(line.name)))
  const destinationCode = screen7OwnLclDestinationCode()
  if (!destinationCode) {
    throw new Error('No se pudo determinar el país de destino de la matriz LCL. Se conservaron los importes.')
  }
  // The selector itself calculates directly by consolidation ID. Do not
  // prefetch the consolidation detail here: historic consolidated quotes can
  // still be priced even if the detail endpoint refuses inactive/old records.
  // Use the exact quote cargo when available; older persisted rates can be
  // missing editable dimensions, so preserve their original billable CBM.
  const storedCbm = Math.max(1, number(editingRate.value?.chargeableQuantity)
    || number(source?.requestedCbm) || number(lclRequestedCbm.value))
  // Editing older own-LCL quotes can hydrate with default 1-CBM dimensions,
  // despite a persisted 29-CBM (or larger) billable quantity. A pricing-only
  // refresh must not silently reprice them using that placeholder.
  const currentCbm = number(lclChargeableCbm.value)
  const useCurrentCargo = lclCargoLines.value.length > 0
    && (!editingRate.value || Math.abs(currentCbm - storedCbm) < 0.05)
  const cargoLines = useCurrentCargo
    ? lclCargoLines.value
    : [{
        description: 'Cotización LCL',
        units: 1,
        totalWeightKg: 0,
        lengthCm: 100,
        widthCm: 100,
        heightCm: storedCbm * 100,
      }]
  const calculation = await OwnLclConsolidationService.calculate(consolidationId, {
    destinationCode,
    incoterm: selectedIncotermCode.value || 'FOB',
    cargoLines,
    polCode: screen7OwnLclPolCode(),
    useShanghaiPickupFallback: Boolean(savedShanghaiPickup)
      || /,\s*(?:china|cn|prc)\s*$/i.test(screen7OwnLclPolCode()),
    salePerCbm: null,
    sets: 1,
    hbl: 1,
    // The unlisted-origin pickup is user-priced; never reset it to zero.
    pickupCost: number(savedShanghaiPickup?.costAmount),
    pickupSale: number(savedShanghaiPickup?.saleAmount),
    discount: 0,
    commercialPlan: isMiamiLcl.value ? form.miamiCommercialPlan : null,
    cargoValue: Math.max(0, number(form.cargoValue)),
    whsQty: isMiamiLcl.value ? Math.max(1, Math.trunc(number(form.miamiWhsQty))) : 1,
    includeSed: isMiamiLcl.value && Boolean(form.miamiIncludeSed),
    sedQty: isMiamiLcl.value ? Math.max(1, Math.trunc(number(form.miamiSedQty))) : 1,
    isDangerousCargo: Boolean(form.dangerousCargo),
    isBonded: isMiamiLcl.value && Boolean(form.miamiBonded),
  })
  if (!calculation.lines?.length) {
    throw new Error('La matriz del consolidado no devolvió cargos vigentes. Los valores anteriores se conservaron.')
  }
  const commercialMarker = isMiamiLcl.value && form.miamiCommercialPlan
    ? ' · Plan Miami: ' + form.miamiCommercialPlan
      + ' · WHS: ' + Math.max(1, Math.trunc(number(form.miamiWhsQty)))
      + ' · SED: ' + (form.miamiIncludeSed ? Math.max(1, Math.trunc(number(form.miamiSedQty))) : 0)
      + ' · Bonded: ' + (form.miamiBonded ? 'Sí' : 'No')
    : ''
  const marker = 'LCL PROPIO · ConsolidadoId: ' + calculation.consolidationId
    + ' · Consolidado: #' + calculation.consolidationNumber + commercialMarker
  const currency = selectedCurrency.value ?? catalogs.currencies[0]
  if (!currency) throw new Error('No está disponible la divisa de la cotización LCL.')
  const existingMatrix = previous.filter(screen7OwnLclMatrixMarker)
  // Watchers may have discarded prior matrix rows before the new Incoterm is calculated.
  // Recover their IDs only for exact identity reconciliation, never their membership.
  for (const detail of editingRate.value?.rateDetails ?? []) {
    if (explicitlyRemovedPersistedDetailIds.value.has(detail.id)) continue
    const historic = persistedOwnLclRateLine(detail)
    if (screen7OwnLclMatrixMarker(historic) && !existingMatrix.some(line => line.detailId === detail.id)) existingMatrix.push(historic)
  }
  const used = new Set<number>()
  const fresh: RateLine[] = calculation.lines.filter(item => selectedIncotermCode.value !== 'FCA'\n    || !/^(recolecta|pick\\\\s*up)\\\\b/i.test(String(item.name ?? '').trim())).map((item, index) => {
    const type = screen7OwnLclQuoteLineType(item.name)
    const normalized = normalizeCatalogValue(item.name)
    const isPickup = /recolecta|pickup|pick up/.test(normalized)
    const sourceBasis = normalizeCatalogValue(item.chargeBasis)
    const volumeBased = sourceBasis.includes('cbm') || sourceBasis.includes('cft')
    const quantity = Math.max(0, number(item.quantity))
    const collapseFixed = !volumeBased && quantity > 1
    const basis = normalized === 'cfs' ? 'PerChargeableCbm' : screen7OwnLclQuoteLineBasis(item.chargeBasis)
    const section: RateSection = isPickup ? 'pickup_origin'
      : sectionForDetail(type, item.name)
    const line: RateLine = {
      key: 'own-lcl:' + consolidationId + ':' + index,
      section,
      name: item.name,
      costDetailType: type,
      costType: isPickup ? 'Variable' : 'Fixed',
      chargeBasis: basis,
      costId: null,
      contextLabel: 'Consolidado ' + calculation.consolidationNumber
        + ' · ' + calculation.matrixVersion,
      notes: volumeBased ? marker
        : marker + ' · Base: ' + item.chargeBasis
          + '; cantidad aplicada: ' + (quantity || 1) + '.',
      currencyId: source?.currencyId || currency.id,
      currencyName: source?.currencyName || displayValue(currency),
      currencyCode: source?.currencyCode || currency.code,
      amountCurrencyCode: source?.currencyCode || currency.code,
      costAmount: collapseFixed ? number(item.costTotal) : number(item.costUnit),
      saleAmount: collapseFixed ? number(item.saleTotal) : number(item.saleUnit),
      included: true,
      optional: false,
      manual: false,
      applyDestinationTax: false,
      destinationTaxRate: 0,
    }
    const identity = screen7OwnLclMatrixIdentity(line)
    let oldIndex = existingMatrix.findIndex((candidate, candidateIndex) =>
      !used.has(candidateIndex) && screen7OwnLclMatrixIdentity(candidate) === identity)
    if (oldIndex < 0 && isPickup) {
      oldIndex = existingMatrix.findIndex((candidate, candidateIndex) =>
        !used.has(candidateIndex) && /LCL ORIGEN SIN TARIFA/i.test(String(candidate.notes ?? ''))
          && /recolecta|pickup/i.test(normalizeCatalogValue(candidate.name)))
    }
    if (oldIndex >= 0) {
      used.add(oldIndex)
      const old = existingMatrix[oldIndex]
      line.detailId = old.detailId
      line.billToClient = old.billToClient
      line.applyDestinationTax = old.applyDestinationTax
      line.destinationTaxRate = old.destinationTaxRate
      line.included = old.included
    }
    return line
  })
  // Own consolidations are authoritative: no inherited generic Cargo en
  // Origen, Recolecta, Manejos or insurance lines from legacy rate snapshots.
  const supplemental: RateLine[] = previous.filter((line) =>
    !screen7OwnLclMatrixMarker(line)
    && ownLclKeepQuotedLine(line, [...fresh, ...previous])
    && !fresh.some((item) =>
      (line.costDetailType === 'Insurance' && item.costDetailType === 'Insurance')
      || (normalizeCatalogValue(line.name).startsWith('manejos')
        && normalizeCatalogValue(item.name).startsWith('manejos'))),
  )
  return { fresh, next: [...fresh, ...supplemental], calculation }
}

async function applyScreen7DatabaseCosts() {
  if (screen7RefreshBusy.value || props.viewOnly) return
  const previous = rateLines.value.map((line) => ({ ...line }))
  const previousCosts = costs.value
  const previousLineContext = pricingDraftLastLineContext
  const previousExplicitlyRemovedIds = new Set(explicitlyRemovedPersistedDetailIds.value)
  const previousOwnLclRefreshContext = screen7OwnLclRefreshContext.value
  const previousSource = lclSelectedSource.value
  const previousFreightCost = form.freightCost
  const previousFreightSale = form.freightSale
  const requestedContext = pricingDraftLineContextKey()
  screen7RefreshBusy.value = true
  screen7RefreshAllowed.value = true
  if (typeof allowCatalogRefreshForSavedQuote !== 'undefined') allowCatalogRefreshForSavedQuote.value = true
  try {
    if (!selectedCurrency.value && catalogs.currencies.length === 0) {
      throw new Error('No se cargó la moneda de la cotización. Recargue los catálogos antes de actualizar.')
    }

    if (isOwnLclMatrixContext()) {
      // LCL propio uses its consolidated route matrix, never the generic
      // Pricing Costs catalog or the historical persisted detail snapshot.
      // Only the consolidation matrix may supply costs, never the global Cost catalog.
      const { fresh, next, calculation } = await screen7RefreshOwnLclMatrix(previous)
      if (requestedContext !== pricingDraftLineContextKey()) {
        throw new Error('La ruta o el proveedor cambió durante la consulta. Intente actualizar nuevamente.')
      }
      // Changing the Incoterm is an explicit context edit. Only matrix rows
      // rejected by the successful server calculation may be removed here.
      // Independent/manual negotiated lines still require explicit removal.
      if (editingRate.value && String(editingRate.value.incotermId ?? '') !== String(form.incotermId ?? '')) {
        const retained = new Set(next.map(line => line.detailId).filter(Boolean))
        const removed = new Set(explicitlyRemovedPersistedDetailIds.value)
        for (const detail of editingRate.value.rateDetails) {
          if (screen7OwnLclMatrixMarker(persistedOwnLclRateLine(detail)) && !retained.has(detail.id)) removed.add(detail.id)
        }
        explicitlyRemovedPersistedDetailIds.value = removed
        draftCommercialTermsInitialized.value = false
      }
      screen7OwnLclRefreshContext.value = requestedContext
      rateLines.value = next
      costs.value = []
      if (typeof quoteEditRestoreOwnLclInsurance388 === 'function') quoteEditRestoreOwnLclInsurance388()
      syncOwnLclCrcAgencyLine(true)
      if (lclSelectedSource.value?.kind === 'Own') {
        lclSelectedSource.value = {
          ...lclSelectedSource.value,
          lines: fresh,
          totalCost: calculation.totalCost,
          totalSale: calculation.finalSale,
          profitAmount: calculation.profitAmount,
          profitPerCbm: calculation.profitPerCbm,
          profitPercentage: calculation.profitPercentage,
          meetsMinimumMargin: calculation.meetsMinimumMargin,
          matrixVersion: calculation.matrixVersion,
        }
      }
      const freight = fresh.find((line) => line.costDetailType === 'Freight')
      if (freight) {
        form.freightCost = freight.costAmount
        form.freightSale = freight.saleAmount
      }
      pricingDraftLastLineContext = requestedContext
      screen7RefreshPromptOpen.value = false
      savePricingDraftNow()
      toastStore.success(
        'Matriz LCL propia actualizada',
        'Se cargaron los ' + fresh.length + ' rubros vigentes del consolidado; '
          + (next.length - fresh.length) + ' líneas independientes se conservaron. Revise antes de guardar.',
      )
      return
    }
    const bundleLoaded = await loadApplicableCosts()
    if (bundleLoaded === false) throw new Error('Pricing no devolvió cargos aplicables para actualizar esta cotización.')
    if (requestedContext !== pricingDraftLineContextKey()) {
      throw new Error('La ruta o el proveedor cambió durante la consulta. Intente actualizar nuevamente.')
    }

    // Never append optional charges from a broad select on a saved quotation.
    // The contextual wizard-bundle is the only source for an explicit refresh.
    if (requestedContext !== pricingDraftLineContextKey()) {
      throw new Error('La ruta o el proveedor cambió durante la consulta. Intente actualizar nuevamente.')
    }

    // The Pricing endpoint and optional catalog can contain historical or
    // multi-related associations. Never merge a different selected provider.
    const knownCatalogById = new Map(costs.value.map((cost) => [cost.id, cost]))
    costs.value = costs.value.filter(screen7CostMatchesSelectedProviders)

    // A saved quote may reference a CostId not returned by the contextual
    // endpoint due to historical first-port or agent associations. Read the
    // active catalog for those exact IDs, never a cross-route name guess.
    const catalogById = new Map(costs.value.map((cost) => [cost.id, cost]))
    const missingCostIds = new Set(
      previous.map((line) => line.costId).filter((id): id is string =>
        Boolean(id) && !catalogById.has(id!)),
    )
    if (missingCostIds.size) {
      const activeCatalog = allCosts.value // From the same wizard-bundle response; never issue a legacy GET
      activeCatalog.forEach((cost) => {
        if (!missingCostIds.has(cost.id)) return
        knownCatalogById.set(cost.id, cost)
        if (cost.isActive !== false && screen7CostMatchesSelectedProviders(cost)) {
          catalogById.set(cost.id, cost)
        }
      })
    }
    // An all-manual or historical quotation can legitimately have no matching
    // active master costs. The safe result is to keep it intact and tell the
    // user no amounts could be refreshed, never make the quote uneditable.

    // Do NOT empty rateLines before rebuilding. LCL coloaders, manual freights
    // and saved quote snapshots depend on the previous source rows. Instead
    // disable the normal draft-price-preservation wrapper for this one
    // explicitly confirmed refresh.
    pricingDraftLastLineContext = '__explicit_catalog_refresh__'
    rebuildRateLines()
    const generated = rateLines.value.map((line) => ({ ...line }))
    const previousByKey = new Map(previous.map((line) => [screen7CostLineKey(line), line]))
    // A price refresh on the same saved route updates only existing items.
    // Unrelated master-catalog rows cannot become quotation items.
    const originalRate = editingRate.value
    const originalServiceIds = (originalRate?.services ?? [])
      .map((service) => String(service.id)).sort().join('|')
    const currentServiceIds = [...(form.serviceIds ?? [])]
      .map((id) => String(id)).sort().join('|')
    const originalContextUnchanged = Boolean(
      props.rateId && originalRate
      && String(originalRate.agentId ?? '') === String(form.agentId ?? '')
      && (
        String(originalRate.carrierId ?? '') === String(form.carrierId ?? '')
        || (shipmentModeForApi.value === 'Lcl' && !form.carrierId)
      )
      && String(originalRate.polId ?? '') === String(form.originId ?? '')
      && String(originalRate.poeId ?? '') === String(form.destinationId ?? '')
      && String(originalRate.podId ?? '') === String(form.podId ?? '')
      && String(originalRate.incotermId ?? '') === String(form.incotermId ?? '')
      && originalServiceIds === currentServiceIds
    )
    const next: RateLine[] = []
    const seenKeys = new Set<string>()
    let refreshed = 0
    let retained = 0
    const discardedProviderDetailIds = new Set<string>()

    const insert = (line: RateLine) => {
      const key = screen7CostLineKey(line)
      if (seenKeys.has(key)) return
      seenKeys.add(key)
      next.push(line)
    }

    // The rebuild may contain provider-specific lines, manual charges and
    // catalog costs. Update every CostId from the latest DB snapshot even if
    // a source-specific rebuilder kept the old amounts.
    for (const line of generated) {
      if (!originalContextUnchanged && screen7IsFormerProviderCost(line, knownCatalogById)) continue
      if (line.costDetailType === 'Freight' && !hasInternationalTransportService.value) continue
      const original = previousByKey.get(screen7CostLineKey(line))
      // A catalog rebuild is not consent to insert an extra quote charge.
    if (props.rateId && !original && line.costDetailType !== 'Freight') continue
      const configured = line.costId ? catalogById.get(line.costId) : undefined
      const refreshedLine = configured ? screen7CatalogRateLine(configured, original ?? line) : null
      if (refreshedLine) {
        insert(refreshedLine)
        refreshed += 1
      } else {
        if (original?.detailId && !line.detailId) line.detailId = original.detailId
        insert(line)
      }
    }

    // Reconcile all original persisted details. A no-freight quote can have
    // zero rebuilt lines but still has legitimate destination/customs charges.
    // Do not mistake an empty builder output for permission to delete them.
    for (const original of previous) {
      if (!originalContextUnchanged && screen7IsFormerProviderCost(original, knownCatalogById)) {
        if (original.detailId) discardedProviderDetailIds.add(original.detailId)
        continue
      }
      if (original.costDetailType === 'Freight' && !hasInternationalTransportService.value) continue
      const key = screen7CostLineKey(original)
      if (seenKeys.has(key)) continue
      const configured = original.costId ? catalogById.get(original.costId) : undefined
      const refreshedLine = configured ? screen7CatalogRateLine(configured, original) : null
      if (refreshedLine) {
        insert(refreshedLine)
        refreshed += 1
      } else {
        // Manual items and historical unmatched CostIds retain their exact
        // detail IDs and amounts until a human explicitly edits/removes them.
        insert({ ...original })
        retained += 1
      }
    }

    // The contextual Pricing response is authoritative for ADDING newly
    // applicable charges. Some legacy wizard rebuild branches produce none,
    // so materialize those items directly without an unrelated freight row.
    for (const cost of costs.value) {
      // Updating amounts on the same saved quote never adds newly eligible Costs.
      // Even after an Incoterm or route change, only an explicitly added line
      // may create a new CostId in a persisted quotation.
      if (props.rateId && !previous.some((line) => line.costId === cost.id)) continue
      if (cost.isActive === false || cost.costDetailType === 'Freight') continue
      if (!visibleSections.value.includes(sectionForCost(cost))
          && !previous.some((line) => line.costId === cost.id)) continue
      if (seenKeys.has('cost:' + cost.id)) continue
      const existingLogical = next.some((line) =>
        normalizeCatalogValue(line.name) === normalizeCatalogValue(cost.name)
        && line.costDetailType === cost.costDetailType
        && line.section === sectionForCost(cost)
        && !line.costId)
      if (existingLogical) continue
      const newLine = screen7CatalogRateLine(cost)
      if (newLine) {
        insert(newLine)
        refreshed += 1
      }
    }

    if (!next.length && previous.length) {
      throw new Error('No se recibieron líneas ni costos para esta cotización. Se conservaron los valores anteriores.')
    }
    // Rebuilding a FCL quotation creates a generic "freight" row while a
    // saved quotation may already contain the equipment-specific freight row.
    // They represent the same transport, not two independent charges.
    // Put persisted rows first so the FCL reconciler reuses their detail IDs,
    // then let it generate exactly one freight per CURRENT equipment allocation.
    if (shipmentModeForApi.value === 'Fcl' && hasInternationalTransportService.value) {
      const persistedFreight = previous.filter((line) =>
        line.costDetailType === 'Freight' && Boolean(line.detailId))
      const freshFreight = next.filter((line) =>
        line.costDetailType === 'Freight'
        && !persistedFreight.some((original) => original.key === line.key))
      rateLines.value = [
        ...next.filter((line) => line.costDetailType !== 'Freight'),
        ...persistedFreight,
        ...freshFreight,
      ]
      reconcileFclFreightLines()
      const retainedFreightIds = new Set(rateLines.value
        .filter((line) => line.costDetailType === 'Freight' && line.detailId)
        .map((line) => line.detailId))
      for (const line of persistedFreight) {
        if (line.detailId && !retainedFreightIds.has(line.detailId)) {
          discardedProviderDetailIds.add(line.detailId)
        }
      }
    } else {
      rateLines.value = next
    }
    // Re-evaluate the seller's Anticipado/Redestino selection after replacing
    // catalog rows. Otherwise a freshly added Optional keeps included=false
    // despite its OperationalConditions matching the persisted request.
    syncHaulageOptionalLines()
    // A dropped persisted detail must also be deleted on PUT. The rate-update
    // reconciliation otherwise keeps it when the route stays unchanged or
    // a different agent has a charge with the same displayed name.
    explicitlyRemovedPersistedDetailIds.value = new Set([
      ...previousExplicitlyRemovedIds,
      ...discardedProviderDetailIds,
    ])
    pricingDraftLastLineContext = pricingDraftLineContextKey()
    screen7RefreshPromptOpen.value = false
    savePricingDraftNow()
    if (refreshed === 0) {
      toastStore.warning(
        'No hay nuevos costos aplicables',
        'Pricing no devolvió importes actualizables para esta ruta. Las ' + retained + ' líneas anteriores se conservaron sin cambios.',
      )
    } else {
      toastStore.success(
        'Líneas actualizadas',
        'Se aplicaron ' + refreshed + ' costos vigentes; ' + retained + ' líneas sin equivalencia en el catálogo se conservaron. Revise los importes antes de guardar.',
      )
    }
  } catch (error) {
    rateLines.value = previous
    costs.value = previousCosts
    pricingDraftLastLineContext = previousLineContext
    explicitlyRemovedPersistedDetailIds.value = previousExplicitlyRemovedIds
    screen7OwnLclRefreshContext.value = previousOwnLclRefreshContext
    lclSelectedSource.value = previousSource
    form.freightCost = previousFreightCost
    form.freightSale = previousFreightSale
    screen7RefreshPromptOpen.value = true
    if (isOwnLclMatrixContext()) {
      // Surface an actionable route-matrix error instead of the backend's
      // ambiguous "An unexpected error occurred" toast. The HTTP status,
      // public error code and trace are safe to report and make it possible
      // to diagnose Pricing without losing persisted tariff details.
      const failure = error as {
        status?: number
        code?: string
        endpoint?: string
        message?: string
        data?: { code?: string; detail?: string; message?: string; traceId?: string; correlationId?: string }
      }
      const status = failure?.status ? 'HTTP ' + failure.status : 'Error de cálculo'
      const code = failure?.code || failure?.data?.code
      const trace = failure?.data?.traceId || failure?.data?.correlationId
      const detail = String(failure?.data?.detail || failure?.data?.message || failure?.message || '').trim()
      const generic = /^(an unexpected error occurred\.?|internal server error\.?|error interno del servidor\.?)$/i.test(detail)
      const reason = detail && !generic ? detail : 'Pricing no pudo calcular la matriz del consolidado.'
      const message = status + (code ? ' · ' + code : '')
        + ': ' + reason
        + (trace ? ' · Seguimiento: ' + trace : '')
        + ' Se conservaron todas las líneas e importes anteriores.'
      console.error('[Pricing][LCL propio][Pantalla 7] Falló la actualización de matriz', {
        status: failure?.status,
        code,
        endpoint: failure?.endpoint,
        traceId: trace,
      }, error)
      toastStore.error('No se pudieron actualizar los cargos LCL propios', message)
    } else {
      toastStore.backendError(error, 'No se actualizaron las líneas. Todos los valores anteriores se conservaron.')
    }
  } finally {
    screen7RefreshAllowed.value = false
    if (typeof allowCatalogRefreshForSavedQuote !== 'undefined') allowCatalogRefreshForSavedQuote.value = false
    screen7RefreshBusy.value = false
  }
}

// Only prompt while editing/reloading a saved quotation. New quotations
// load their applicable database costs without interrupting the wizard.
watch(
  () => [step.value, pricingDraftReady.value] as const,
  ([currentStep, ready]) => {
    if (currentStep !== 7) {
      screen7RefreshPromptOpen.value = false
      return
    }
    if (screen7RequiresConfirmation.value && ready && rateLines.value.length) {
      screen7RefreshPromptOpen.value = true
    }
  },
  { immediate: true, flush: 'post' },
)
`
  // After an explicit recalculation, unrelated source watchers must not
  // restore the saved matrix snapshot and discard the newly fetched rows.
  if (code.includes('function restoreOwnLclMatrixLines() {')) {
    code = replaceOnce(
      code,
      'function restoreOwnLclMatrixLines() {',
      'function restoreOwnLclMatrixLines() {\n  if (screen7OwnLclRefreshContext.value === pricingDraftLineContextKey()) return',
      'explicit own LCL refresh persistence',
    )
  }

  code = replaceOnce(code, scriptEnd, '\n' + script + scriptEnd, 'script insertion')

  // The benchmark panel may refresh its own data. It must never rehydrate the
  // entire rate and overwrite unsaved price edits as a side effect.
  code = code.replace('@refreshed="hydrateExistingRate"', '@refreshed="screen7RefreshPromptOpen = screen7RequiresConfirmation"')

  const stageAnchor = '<div v-else-if="step === 7" class="crystal-lines-stage space-y-6">'
  const prompt = String.raw`
          <div v-if="screen7RequiresConfirmation && screen7RefreshPromptOpen && rateLines.length"
            role="group" aria-label="Confirmar actualización de líneas"
            class="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 md:p-5">
            <h3 class="text-sm font-black text-[var(--dh-text)]">¿Desea mantener los valores actuales o actualizar la tarifa?</h3>
            <p class="mt-2 text-xs font-semibold text-[var(--dh-text-muted)]">
              Mantener conserva los montos y las líneas que ya tiene, incluidas las modificaciones manuales.
              Actualizar consulta los costos y cargos opcionales vigentes para la ruta y el proveedor,
              reemplaza sus importes y puede añadir o quitar líneas automáticas. Los rubros manuales
              se conservan. No guarda la tarifa hasta que usted lo confirme.
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <DhButton type="button" variant="secondary" size="sm" :disabled="screen7RefreshBusy"
                @click="keepScreen7CurrentLines">Mantener valores actuales</DhButton>
              <DhButton type="button" size="sm" :loading="screen7RefreshBusy" :disabled="screen7RefreshBusy"
                @click="applyScreen7DatabaseCosts">Actualizar desde la base de datos</DhButton>
            </div>
          </div>
`
  code = replaceOnce(code, stageAnchor, stageAnchor + '\n' + prompt, 'screen 7 confirmation')
  code = replaceOnce(code, stageAnchor + '\n' + prompt, stageAnchor + '\n' + prompt + '\n' + "\n          <div v-if=\"screen7RequiresConfirmation && rateRevisions.length\"\n            class=\"rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3\">\n            <p class=\"text-xs font-bold\">¿La cotización ya contiene líneas o montos incorrectos?</p>\n            <p class=\"mt-1 text-xs text-[var(--dh-text-muted)]\">\n              Cargue los cargos de la primera revisión histórica de la misma ruta. Esto solo prepara los valores;\n              para eliminar los detalles sobrantes y restaurar sus importes deberá guardar la modificación.\n            </p>\n            <DhButton type=\"button\" class=\"mt-3\" variant=\"secondary\" size=\"sm\" @click=\"restoreInitialRevisionDetails\">\n              Recuperar líneas de la revisión original\n            </DhButton>\n          </div>\n", 'restore original revision control')
  return code
}

export function pricingWizardScreen7CostChoice(): Plugin {
  return {
    name: 'dhole-pricing-screen7-cost-choice',
    transform(source, id) {
      if (id.includes('?')) return null
      const normalizedId = id.replaceAll('\\', '/').split('?')[0]
      if (!normalizedId.endsWith(WIZARD_PATH)) return null
      return { code: patchWizard(source), map: null }
    },
  }
}
