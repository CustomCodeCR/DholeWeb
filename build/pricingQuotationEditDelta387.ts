import type { Plugin } from 'vite'

const WIZARD = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'

export const pricingQuotationEditDelta387Runtime = String.raw`
interface QuoteEditContext387 {
  modality: string; shipmentMode: string; originId: string; destinationId: string
  podId: string; agentId: string; carrierId: string; incotermId: string
  equipmentId: string; importRateId: string; services: string[]
  merchant: boolean; carrier: boolean; dangerous: boolean; overweight: boolean
  nonStackable: boolean; storageDays: number; cargoValue: number; portHandlingMode: string; cargoWeightKg: number
  cargoPackages: number; cargoPallets: number; equipmentQuantity: number; cargoVolumeCbm: number
  measurements: string
  operation: string; pickupConditions: string[]
}
const quoteEditOriginalContext387 = ref<QuoteEditContext387 | null>(null)
const quoteEditAutoRemovedIds387 = new Set<string>()
const quoteEditRecoveredCostIds387 = new Set<string>()
let quoteEditRecoveredSignature387 = ''
const quoteEditCatalogRecoveryBusy387 = ref(false)
const quoteEditCatalogRecoveryFailed387 = ref(false)
// Only a real P6 click authorizes replacing an existing haulage alternative.
let quoteEditChosenHaulage387: 'merchant' | 'carrier' | null = null
function quoteEditRecordHaulage387(mode: 'merchant' | 'carrier') {
  if (!props.rateId || props.viewOnly || hydratingExistingRate.value
      || !quoteEditOriginalContext387.value) return
  quoteEditChosenHaulage387 = mode
  quoteEditVerifiedSignature387 = ''
}
function quoteEditActiveHaulage387() {
  const mode = quoteEditChosenHaulage387
  return mode && (mode === 'merchant'
    ? form.merchantHaulage && !form.carrierHaulage
    : form.carrierHaulage && !form.merchantHaulage) ? mode : null
}
function quoteEditOppositeHaulage387(line: RateLine) {
  const mode = quoteEditActiveHaulage387()
  if (!mode || line.section === 'pickup_origin' || line.costDetailType === 'Freight') return false
  const master = line.costId && (allCosts.value.find(cost => cost.id === line.costId)
    || costs.value.find(cost => cost.id === line.costId))
  // A historical name may be the only surviving identity after a catalog refresh.
  const name = normalizeCatalogValue(line.name)
  const association = (master ? dholeHaulageOptionalAssociation(master) : null)
    ?? quoteEditPersistedInlandMode(line)
    ?? (name === 'merchant' || (name === 'gate' && line.costType === 'Optional') ? 'merchant' : null)
  return association !== null && association !== mode
}
let quoteEditRequest387 = 0
let quoteEditVerifiedSignature387 = ''
let quoteEditPending387: { signature: string; promise: Promise<boolean> } | null = null

// Normalize only representational differences, never real physical changes.
function quoteEditId387(value: unknown): string {
  const id = String(value ?? '').trim()
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? id.toLowerCase() : id
}
function quoteEditContext387(): QuoteEditContext387 {
  const modality = String(form.modality)
  const shipmentMode = String(shipmentModeForApi.value)
  // An air/land/LCL quote never uses a maritime FCL import-rate source.
  // Legacy duplicates can retain that reference until a navigation watcher
  // clears it. This is not a new transport selection.
  const usesOceanFclSource = shipmentMode === 'Fcl'
    && (modality === 'Maritime' || modality === 'Multimodal')
  return {
    modality, shipmentMode,
    originId: quoteEditId387(form.originId), destinationId: quoteEditId387(form.destinationId),
    podId: quoteEditId387(form.podId), agentId: quoteEditId387(form.agentId),
    // FTL uses the agent, never the legacy hidden carrier placeholder.
    carrierId: modality === 'Land' && shipmentMode === 'Ftl' ? '' : quoteEditId387(form.carrierId), incotermId: quoteEditId387(form.incotermId),
    equipmentId: quoteEditId387(form.equipmentId),
    importRateId: usesOceanFclSource ? quoteEditId387(form.selectedImportRateId) : '',
    services: [...new Set(form.serviceIds.map(quoteEditId387).filter(Boolean))].sort(),
    merchant: Boolean(form.merchantHaulage), carrier: Boolean(form.carrierHaulage),
    dangerous: Boolean(form.dangerousCargo), overweight: Boolean(form.overweight),
    nonStackable: Boolean(form.nonStackable), storageDays: number(form.storageDays),
    cargoValue: number(form.cargoValue), portHandlingMode: String(form.portHandlingMode ?? ''),
    cargoWeightKg: typeof consolidatedCargoMode !== 'undefined' && consolidatedCargoMode.value
      ? cargoPhysicalWeightKg() : number(form.cargoWeightKg),
    cargoVolumeCbm: typeof consolidatedCargoMode !== 'undefined' && consolidatedCargoMode.value
      ? cargoPhysicalVolumeCbm() : typeof lclDimensionalCbm !== 'undefined' ? number(lclDimensionalCbm.value) : 0,
    measurements: typeof cargoMeasurements === 'undefined' ? '' : JSON.stringify(cargoMeasurements.value),
    cargoPackages: number(form.cargoPackages), cargoPallets: number(form.cargoPallets),
    equipmentQuantity: number(form.equipmentQuantity),
    operation: typeof operationType !== 'undefined' ? String(operationType.value) : '',
    pickupConditions: typeof pickupLocations !== 'undefined'
      ? pickupLocations.value.map(point => String(point.cargoCondition ?? '')).sort() : [],
  }
}
// Operations supplies an independently verified service-addition delta. A
// restored wizard draft may already contain the ID when its baseline is taken;
// that must not suppress the shared catalog lookup for the requested service.
function quoteEditOperationsAddedServices387(): Set<string> {
  if (!props.operationsReviewId || !props.operationsEvidenceReady || props.operationsCostOnly) return new Set()
  const requested = new Set((props.operationsFieldDraft ?? [])
    .filter(change => change.field.startsWith('service:'))
    .map(change => quoteEditId387(change.field.slice(8))))
  return new Set(form.serviceIds.filter(id => requested.has(quoteEditId387(id))))
}
function quoteEditAddedServices387() {
  const original = new Set(quoteEditOriginalContext387.value?.services ?? [])
  const requested = quoteEditOperationsAddedServices387()
  return new Set(form.serviceIds.filter(id => requested.has(id) || !original.has(quoteEditId387(id))))
}
function quoteEditOperationsDraftBusy387() {
  return Boolean(props.operationsReviewId && typeof operationsDraftApplying !== 'undefined' && operationsDraftApplying.value)
}
function quoteEditChangedKeys387() {
  const original = quoteEditOriginalContext387.value
  if (!original) return new Set<string>()
  const current = quoteEditContext387()
  const changed = new Set<string>()
  for (const key of Object.keys(current) as Array<keyof QuoteEditContext387>) {
    if (JSON.stringify(original[key]) !== JSON.stringify(current[key])) changed.add(key)
  }
  if (quoteEditOperationsAddedServices387().size) changed.add('services')
  return changed
}
// Persisted air RateDetails carry negotiated unit prices. A change to the
// billing quantities and/or eligible agent is an edit, not an automatic
// selection of a new master tariff. quantityForRateLine computes the current
// quantity and totals from the cargo; the normal PUT validates the snapshot.
function quoteEditAirReviewedAmounts387() {
  if (!props.rateId || !editingRate.value || props.viewOnly || hydratingExistingRate.value
      || String(form.modality) !== 'Air' || !quoteEditOriginalContext387.value) return false
  const changed = quoteEditChangedKeys387()
  const editable = new Set(['agentId', 'cargoWeightKg', 'cargoPackages', 'cargoPallets', 'nonStackable'])
  if (!changed.size || [...changed].some(key => !editable.has(key)) || props.operationsReviewId) return false
  if (changed.has('agentId')) {
    const agentId = quoteEditId387(form.agentId)
    if (!agentId || !eligibleAgents.value.some(agent => quoteEditId387(agent.id) === agentId)) return false
  }
  // Never accept non-finite or negative input in this preservation path.
  return [form.cargoWeightKg, form.cargoPackages, form.cargoPallets]
    .every(value => value == null || value === '' || (Number.isFinite(Number(value)) && Number(value) >= 0))
}
// Physical corrections to an existing reviewed quotation do not select a new
// master tariff. Existing unit amounts remain negotiated; quantityForRateLine
// and the existing save pipeline calculate quantities and totals. Keep the
// live gate for matrix tariffs and known weight/package-dependent price bands.
function quoteEditCargoOnlyReviewed387() {
  if (!props.rateId || props.viewOnly || !editingRate.value || hydratingExistingRate.value
      || !quoteEditOriginalContext387.value) return false
  const changed = quoteEditChangedKeys387()
  const physical = new Set(['cargoWeightKg', 'cargoPackages', 'cargoPallets', 'cargoVolumeCbm', 'measurements'])
  if (!changed.size || [...changed].some(key => !physical.has(key)) || props.operationsReviewId) return false
  if (![form.cargoWeightKg, form.cargoPackages, form.cargoPallets]
      .every(value => value == null || value === '' || (Number.isFinite(Number(value)) && Number(value) >= 0))) return false
  if (typeof isOwnLclMatrixContext === 'function' && isOwnLclMatrixContext()) return false
  if (typeof isCfzToSanJoseOwnLtl === 'function'
      && typeof landLtlCommercialProfile !== 'undefined'
      && isCfzToSanJoseOwnLtl(
        selectedOrigin.value ? displayValue(selectedOrigin.value) : resolvedFtlTariff.value?.originName,
        selectedDestination.value ? displayValue(selectedDestination.value) : resolvedFtlTariff.value?.destinationName,
        shipmentModeForApi.value, landLtlCommercialProfile.value)) return false
  if (!rateLines.value.some(line => line.detailId && line.included)) return false
  const dimensionChanged = (dimension: string) =>
    (dimension === 'WeightKg' && changed.has('cargoWeightKg'))
    || (dimension === 'Packages' && (changed.has('cargoPackages') || changed.has('cargoPallets')))
    || (dimension === 'VolumeCbm' && changed.has('cargoVolumeCbm'))
  // If the available catalog identifies a dependent price band, retain its
  // authoritative reconciliation instead of treating it as an ordinary unit price.
  for (const line of rateLines.value) {
    if (!line.included || !line.costId) continue
    const cost = allCosts.value.find(item => item.id === line.costId)
      || costs.value.find(item => item.id === line.costId)
    if (!cost?.pricingRulesJson) continue
    try {
      const rules = JSON.parse(cost.pricingRulesJson)
      if (!Array.isArray(rules) || rules.some(rule => !rule || dimensionChanged(rule.dimension))) return false
    } catch { return false }
  }
  return true
}
// On an existing FTL the agent is an editable header, not a request to reprice
// negotiated RateDetails. A genuinely changed route or service still reconciles.
function quoteEditFtlAgentOnly387() {
  if (!props.rateId || props.viewOnly || !editingRate.value || hydratingExistingRate.value
      || form.modality !== 'Land' || shipmentModeForApi.value !== 'Ftl'
      || !quoteEditOriginalContext387.value) return false
  const changed = quoteEditChangedKeys387()
  const agentId = quoteEditId387(form.agentId)
  return changed.size === 1 && changed.has('agentId') && Boolean(agentId)
    && eligibleAgents.value.some(agent => quoteEditId387(agent.id) === agentId)
}
function quoteEditKeepAgentOnExistingRoute387() {
  const original = quoteEditOriginalContext387.value
  return Boolean(props.rateId && editingRate.value && original && form.agentId
    && original.originId === quoteEditId387(form.originId)
    && original.modality === String(form.modality))
}
function quoteEditTransportChanged387() {
  if (quoteEditAirReviewedAmounts387()) return false
  const changed = quoteEditChangedKeys387()
  return ['modality', 'shipmentMode', 'originId', 'destinationId', 'podId',
    'agentId', 'carrierId', 'equipmentId', 'importRateId'].some(key => changed.has(key))
}
// Saved manual Inland rows are real RateDetails, not optional catalog entries.
function quoteEditPersistedInlandMode(line: { name: string }) {
  const name = normalizeCatalogValue(line.name)
  if (name.includes('merchant haulage') || (name.includes('inland') && name.includes('merchant'))) return 'merchant'
  if (name.includes('carrier haulage') || (name.includes('inland') && (name.includes('naviera') || name.includes('carrier')))) return 'carrier'
  return null
}
function quoteEditKeepPersistedInland(line: { name: string; detailId?: string | null }) {
  if (!props.rateId || !line.detailId || !quoteEditOriginalContext387.value
      || quoteEditTransportChanged387()
      || explicitlyRemovedPersistedDetailIds.value.has(line.detailId)) return false
  const mode = quoteEditPersistedInlandMode(line)
  return mode === 'merchant' ? Boolean(form.merchantHaulage)
    : mode === 'carrier' ? Boolean(form.carrierHaulage) : false
}
function quoteEditRestorePersistedInland() {
  const rate = editingRate.value
  if (!rate) return
  for (const detail of rate.rateDetails) {
    if (!quoteEditKeepPersistedInland({ name: detail.name, detailId: detail.id })) continue
    const existing = rateLines.value.find(line => line.detailId === detail.id)
    if (existing) {
      if (!existing.included) existing.included = true
    } else {
      rateLines.value.push(persistedRateLineForEdit(detail))
    }
  }
}

// Unchanged revisions must not lose required historical rows when a watcher
// rebuilds them. Only relink a unique, exact, generated equivalent; never
// guess between homonyms, distinct suppliers, equipment or manual charges.
function quoteEditRestoreUnchangedRequiredDetails() {
  const rate = editingRate.value
  if (!rate || (quoteEditChangedKeys387().size && !quoteEditAirReviewedAmounts387() && !quoteEditFtlAgentOnly387() && !quoteEditCargoOnlyReviewed387())) return
  const removed = explicitlyRemovedPersistedDetailIds.value
  for (const detail of rate.rateDetails) {
    if (!detail.id || removed.has(detail.id)) continue
    const name = normalizeCatalogValue(detail.name)
    // Panama road and excess have their own route/provenance-aware reconciliation.
    if ((typeof isPanamaHistoricalRoad === 'function' && isPanamaHistoricalRoad(detail))
        || /sobrepeso|overweight|excedente/.test(name)) continue
    const existing = rateLines.value.find(line => line.detailId === detail.id)
    if (existing) {
      if (!existing.included) existing.included = true
      continue
    }
    const sameIdentity = (line: { name: string; costId?: string | null; costDetailType?: string | null; chargeBasis?: string | null }) =>
      (line.costId ?? null) === (detail.costId ?? null)
      && (Boolean(detail.costId) || normalizeCatalogValue(line.name) === name)
      && line.costDetailType === detail.costDetailType
      && line.chargeBasis === detail.chargeBasis
    const aliases = rateLines.value.filter(line => !line.detailId && sameIdentity(line))
    const originals = rate.rateDetails.filter(sameIdentity)
    if (aliases.length || originals.length > 1) {
      if (aliases.length !== 1 || originals.length !== 1 || aliases[0]!.manual) continue
      const alias = aliases[0]!
      // Restore the original authoritative identity and negotiated amounts;
      // a generated alias is not a persisted operator edit.
      rateLines.value = rateLines.value.map(line =>
        line === alias ? persistedRateLineForEdit(detail) : line)
    } else {
      // Avoid inventing a second charge when a different catalog or manual
      // row with the same label could already represent this detail.
      const independentRoad = /^(flete (?:terrestre internacional|internacional terrestre)|land freight)(?: |$)/.test(name)
      if (rateLines.value.some(line => !line.detailId && (normalizeCatalogValue(line.name) === name
          || Boolean(detail.costId && line.costId === detail.costId)
          || (independentRoad && /^(flete (?:terrestre internacional|internacional terrestre)|land freight)(?: |$)/.test(normalizeCatalogValue(line.name)))))) continue
      rateLines.value.push(persistedRateLineForEdit(detail))
    }
  }
}

// A seller can supply the declared value while insurance was already selected
// in the header but absent from the original financial details.
function quoteEditRequestedInsuranceIds387() {
  if (quoteEditInsuranceExcluded387()) return []
  const added = quoteEditAddedServices387()
  const valueChanged = quoteEditChangedKeys387().has('cargoValue') && number(form.cargoValue) > 0
  return catalogs.services.filter(service =>
    /seguro.*carga|carga.*seguro/.test(normalizeCatalogValue(displayValue(service)))
    && (added.has(service.id) || (valueChanged && form.serviceIds.includes(service.id))))
    .map(service => service.id)
}
function quoteEditRequestedCosts387(): CostSelectDto[] {
  // Own LCL is priced by its consolidation matrix, not generic route masters.
  if (typeof isOwnLclMatrixContext === 'function' && isOwnLclMatrixContext()) return []
  if (!editingRate.value || props.viewOnly || !quoteEditOriginalContext387.value) return []
  const changed = quoteEditChangedKeys387()
  if (!changed.size || quoteEditAirReviewedAmounts387() || quoteEditFtlAgentOnly387() || quoteEditCargoOnlyReviewed387()) return []
  const added = quoteEditAddedServices387()
  const original = quoteEditOriginalContext387.value
  const relatedToChangedContext = (cost: CostSelectDto) =>
    (changed.has('carrierId') && (Boolean(cost.carrierId) || Boolean(cost.carriers?.length)))
    || (changed.has('agentId') && (Boolean(cost.agentId) || Boolean(cost.agents?.length)))
    || (changed.has('originId') && (Boolean(cost.polId) || Boolean(cost.pols?.length)))
    || (changed.has('destinationId') && (Boolean(cost.poeId) || Boolean(cost.poes?.length)))
    || (changed.has('podId') && (Boolean(cost.podId) || Boolean(cost.pods?.length)))
    || (changed.has('incotermId') && Boolean(cost.incoterms?.length))
    || (changed.has('shipmentMode') && Boolean(cost.shipmentMode))
    || (changed.has('equipmentId') && cost.chargeBasis === 'PerContainer')
    || (changed.has('modality') && Boolean(cost.shipmentMode))
    || (props.operationsReviewId && Boolean(cost.pricingRulesJson || cost.operationalConditions?.length))
    || ((changed.has('merchant') || changed.has('carrier')) &&
      /inland|haulage|muellaje|redestino|anticipado/i.test(cost.name))
    || ((changed.has('overweight') || changed.has('dangerous')) &&
      /sobrepeso|overweight|imo|peligros/i.test(cost.name))
  const selectedMode = quoteEditActiveHaulage387()
  // The comparison may include optional CostIds absent from the generic P7 list.
  const selectedCosts = (selectedMode && (changed.has('merchant') || changed.has('carrier')))
    || (props.operationsReviewId && ['cargoWeightKg', 'equipmentId', 'equipmentQuantity',
      'overweight', 'dangerous', 'merchant', 'carrier', 'portHandlingMode'].some(key => changed.has(key)))
    ? dholeSelectedHaulageCosts.value : []
  const selectedIds = new Set(selectedCosts.map(cost => cost.id))
  const candidates = new Map(applicableConfiguredCosts().map(cost => [cost.id, cost]))
  for (const cost of selectedCosts) candidates.set(cost.id, cost)
  return [...candidates.values()].filter(cost => {
    if (cost.isActive === false) return false
    if (selectedIds.has(cost.id)) return true
    if (props.operationsReviewId && dholeHaulageOptionalAssociation(cost) &&
        !dholeSelectedHaulageCosts.value.some(item => item.id === cost.id)) return false
    if (selectedMode) {
      const association = dholeHaulageOptionalAssociation(cost)
      if (association && association !== selectedMode) return false
    }
    const name = normalizeCatalogValue(cost.name)
    const contextChanged = quoteEditTransportChanged387()
      || changed.has('merchant') || changed.has('carrier')
    // Land Freight is an independent CostId. Do not touch ocean/equipment Freight.
    if (cost.costDetailType === 'Freight') {
      return contextChanged && /terrestre|land freight/.test(name)
    }
    // Optional inland is a user-driven Merchant/Carrier selection, not a
    // general permission to append every optional charge on the route.
    const selectedHaulage = form.merchantHaulage ? 'merchant'
      : form.carrierHaulage ? 'carrier' : null
    const newlySelectedPortHandling = changed.has('portHandlingMode')
      && Boolean(form.portHandlingMode)
      && name.includes(normalizeCatalogValue(form.portHandlingMode))
      && !(name.includes('redestino') && name.includes('anticipado'))
    if (newlySelectedPortHandling) return true
    // A user ticking Sobrepeso on an EXISTING quote is an explicit request.
    // Do not automatically insert unrelated optional inland/IMO charges.
    const newOverweight = changed.has('overweight') && form.overweight
      && (/^(sobrepeso|overweight)/.test(name))
      && (dholeHaulageOptionalAssociation(cost) !== 'merchant' || form.merchantHaulage)
      && (dholeHaulageOptionalAssociation(cost) !== 'carrier' || form.carrierHaulage)
    if (newOverweight) return true
    const newlySelectedInland = contextChanged && selectedHaulage
      && (cost.costDetailType === 'InlandTransport' || /inland|haulage/.test(name))
      && dholeHaulageOptionalAssociation(cost) === selectedHaulage
    if (newlySelectedInland) return true
    const associatedNewService = cost.services?.some(service => [...added].some(id => quoteEditId387(id) === quoteEditId387(service.id))) ?? false
    const newlyRequestedInsurance = cost.costDetailType === 'Insurance'
      && quoteEditRequestedInsuranceIds387().length > 0
      && !rateLines.value.some(line => line.costDetailType === 'Insurance')
    if (associatedNewService || newlyRequestedInsurance) return true
    // A context change does not authorize unrelated optional or global charges.
    if (cost.costType === 'Optional' || !relatedToChangedContext(cost)) return false
    // New context-specific costs are eligible; unchanged quote costs remain untouched.
    return JSON.stringify(original) !== JSON.stringify(quoteEditContext387())
  })
}
// An already-contracted service can be missing a RateDetail in a legacy quote.
// Recover only current, server-validated service-associated charges; never
// reprice saved rows, re-create deleted rows, or invent prices for a service.
function quoteEditRecoverContractedCosts387() {
  if (typeof isOwnLclMatrixContext === 'function' && isOwnLclMatrixContext()) return
  const selected = new Set(form.serviceIds.map(quoteEditId387))
  const current = applicableConfiguredCosts().filter(cost => {
    if (cost.isActive === false || cost.costDetailType === 'Freight') return false
    if (!cost.services?.some(service => selected.has(quoteEditId387(service.id)))) return false
    const conditions = cost.operationalConditions ?? []
    if (conditions.includes('DangerousCargo') && !form.dangerousCargo) return false
    if (conditions.includes('Overweight') && !form.overweight) return false
    if (conditions.includes('MerchantHaulage') && !form.merchantHaulage) return false
    if (conditions.includes('CarrierHaulage') && !form.carrierHaulage) return false
    if (conditions.includes('Anticipado') && form.portHandlingMode !== 'Anticipado') return false
    if (conditions.includes('Redestino') && form.portHandlingMode !== 'Redestino') return false
    if (typeof pickupCargoConditionsMatch === 'function' && !pickupCargoConditionsMatch(conditions)) return false
    // Incoterm and operation assign commercial responsibility. Explicitly
    // contracted, server-matched services may be billed by agreement.
    // Do not infer an uncontracted service from the default responsibility.
    return true
  })
  const eligible = new Set(current.map(cost => cost.id))
  // Only remove unsaved rows generated by this recovery on a changed context.
  rateLines.value = rateLines.value.filter(line =>
    Boolean(line.detailId) || line.manual || !line.costId || !quoteEditRecoveredCostIds387.has(line.costId)
      || eligible.has(line.costId))
  for (const cost of current) {
    if (rateLines.value.some(line => line.costId === cost.id)) continue
    if (dismissedAutomaticOptionalCostIds.value.has(cost.id)) continue
    if (editingRate.value?.rateDetails.some(detail => detail.costId === cost.id
        && explicitlyRemovedPersistedDetailIds.value.has(detail.id))) continue
    const candidate = { key: 'edit-incoterm-cost:' + cost.id, costId: cost.id } as RateLine
    if (typeof screen7LineWasRemoved === 'function' && screen7LineWasRemoved(candidate)) continue
    appendConfiguredCostToPersistedEdit(cost)
    const inserted = rateLines.value.find(line => line.key === candidate.key && !line.detailId)
    if (inserted) {
      quoteEditRecoveredCostIds387.add(cost.id)
      // Ordinary optional charges are candidates, not new automatic invoices.
      // The existing special selection rules remain authoritative.
      if (cost.costType === 'Optional') {
        inserted.included = typeof shouldIncludeOptionalCost === 'function'
          && shouldIncludeOptionalCost(cost)
      }
    }
  }
}
function quoteEditRemoveInvalidDetails387() {
  const rate = editingRate.value
  const original = quoteEditOriginalContext387.value
  if (!rate || !original || quoteEditAirReviewedAmounts387() || quoteEditFtlAgentOnly387() || quoteEditCargoOnlyReviewed387()) return
  const selected = new Set(form.serviceIds.map(quoteEditId387))
  const removed = new Set(original.services.filter(id => !selected.has(id)))
  const changed = quoteEditChangedKeys387()
  const applicable = new Set(costs.value.map(cost => cost.id))
  // Only metadata with a relationship to an explicitly modified dimension may
  // authorize removal. Unknown old CostIds, manual prices and unrelated rows stay.
  const outdated = (line: RateLine) => {
    if (line.key.startsWith('operations-extra:') || (props.operationsReviewId && line.detailId &&
        (props.operationsConfirmedCostIds?.includes(line.detailId) ||
          props.operationsCostDraft?.some(change => change.detailId === line.detailId)))) return false
    if (quoteEditOppositeHaulage387(line)) return true
    if (!line.costId || line.manual) return false
    // A changed muellaje mode explicitly removes the opposite persisted line.
    // All unrelated saved charges and their negotiated prices remain intact.
    if (form.portHandlingMode) {
      const label = normalizeCatalogValue(line.name)
      const oldChoice = (label.includes('anticipado') && form.portHandlingMode !== 'Anticipado')
        || (label.includes('redestino') && form.portHandlingMode !== 'Redestino')
      if (oldChoice) return true
    }
    // Only the explicit removal of Sobrepeso may delete its former paid line.
    // Never delete independent inland, maritime freight or other negotiated lines.
    if (changed.has('overweight') && !form.overweight
        && (/^(sobrepeso|overweight)/.test(normalizeCatalogValue(line.name)))) return true
    const master = allCosts.value.find(cost => cost.id === line.costId)
    const services = line.serviceIds?.length ? line.serviceIds
      : master?.services?.map(service => service.id) ?? []
    if (removed.size && services.some(id => removed.has(quoteEditId387(id)))
      && !services.some(id => selected.has(quoteEditId387(id)))) return true
    if (props.operationsReviewId && master && (changed.size || quoteEditAutoRemovedIds387.size)) {
      const mode = dholeHaulageOptionalAssociation(master)
      if (mode && dholeSelectedHaulageCosts.value.length && ['cargoWeightKg', 'equipmentId', 'equipmentQuantity',
          'overweight', 'dangerous', 'merchant', 'carrier', 'portHandlingMode'].some(key => changed.has(key)))
        return !dholeSelectedHaulageCosts.value.some(cost => cost.id === master.id)
      if (!applicable.has(line.costId)) {
        const flags = master.operationalConditions ?? []
        const changedRequirement = (flags.includes('Overweight') && changed.has('overweight'))
          || (flags.includes('DangerousCargo') && changed.has('dangerous'))
          || (flags.includes('CarrierHaulage') && changed.has('carrier'))
          || (flags.includes('MerchantHaulage') && changed.has('merchant'))
          || (flags.includes(original.portHandlingMode) && changed.has('portHandlingMode'))
          || original.pickupConditions.some(flag => flags.includes(flag) && changed.has('pickupConditions'))
        const changedTier = master.pricingRulesJson && ['cargoWeightKg', 'cargoPackages', 'cargoPallets',
          'cargoVolumeCbm', 'measurements', 'equipmentId', 'storageDays'].some(key => changed.has(key))
          && resolveCostPricing(master, {
            weightKg: original.cargoWeightKg, volumeCbm: original.cargoVolumeCbm,
            packages: original.cargoPackages || original.cargoPallets, containerTypeId: original.equipmentId,
            storageDays: original.storageDays,
          })
        if (changedRequirement || changedTier || (!line.detailId && quoteEditAutoRemovedIds387.size > 0)) return true
      }
    }
    if (!master || applicable.has(line.costId)) return false
    return (changed.has('carrierId') && (Boolean(master.carrierId) || Boolean(master.carriers?.length)))
      || (changed.has('agentId') && (Boolean(master.agentId) || Boolean(master.agents?.length)))
      || (changed.has('originId') && (Boolean(master.polId) || Boolean(master.pols?.length)))
      || (changed.has('destinationId') && (Boolean(master.poeId) || Boolean(master.poes?.length)))
      || (changed.has('podId') && (Boolean(master.podId) || Boolean(master.pods?.length)))
      || (changed.has('incotermId') && Boolean(master.incoterms?.length))
  }
  // Persisted rows may already have vanished from P7 after syncHaulageOptionalLines.
  // Register their IDs as explicit removals, never bypass the missing-ID guard.
  for (const detail of rate.rateDetails) {
    if (!detail.id || explicitlyRemovedPersistedDetailIds.value.has(detail.id)) continue
    if (quoteEditOppositeHaulage387(persistedRateLineForEdit(detail))) {
      quoteEditAutoRemovedIds387.add(detail.id)
      explicitlyRemovedPersistedDetailIds.value.add(detail.id)
    }
  }
  rateLines.value = rateLines.value.filter(line => {
    if (quoteEditOppositeHaulage387(line)) return false
    if (line.manual) return true
    if (line.key.startsWith('edit-incoterm-cost:') || line.key === 'quote-edit:insurance') {
      if (props.operationsReviewId && outdated(line)) return false
      // Unsaved additions have no RateDetailId. Removing an opposite
      // muellaje choice must precede the legacy keep-if-no-service shortcut.
      if (form.portHandlingMode && /anticipado|redestino/.test(normalizeCatalogValue(line.name))
          && outdated(line)) return false
      if (!line.serviceIds?.length) return true
      return line.serviceIds.some(id => selected.has(quoteEditId387(id)))
    }
    if (!outdated(line)) return true
    if (line.detailId) {
      quoteEditAutoRemovedIds387.add(line.detailId)
      explicitlyRemovedPersistedDetailIds.value.add(line.detailId)
    }
    return false
  })
  // Restoring a selection must restore its original detailId and negotiated prices.
  for (const id of [...quoteEditAutoRemovedIds387]) {
    const detail = rate.rateDetails.find(item => item.id === id)
    if (!detail) continue
    const restored = persistedRateLineForEdit(detail)
    if (outdated(restored)) continue
    if (!rateLines.value.some(line => line.detailId === id)) rateLines.value.push(restored)
    explicitlyRemovedPersistedDetailIds.value.delete(id)
    quoteEditAutoRemovedIds387.delete(id)
  }
}
function quoteEditEnsureRequestedServices387() {
  const added = quoteEditAddedServices387()
  const insuranceIds = quoteEditRequestedInsuranceIds387()
  if (insuranceIds.length && !rateLines.value.some(line => line.costDetailType === 'Insurance')) {
    const currency = selectedCurrency.value ?? catalogs.currencies[0]
    if (currency) {
      const calculated = form.cargoValue > 0
        ? calculateCargoInsurance(number(form.cargoValue), number(form.freightCost)) : null
      rateLines.value.push({
        key: 'quote-edit:insurance', section: 'destination_charges', name: 'Seguro de carga',
        costDetailType: 'Insurance', costType: 'Optional', chargeBasis: 'PerShipment',
        serviceIds: insuranceIds,
        currencyId: currency.id, currencyName: displayValue(currency), currencyCode: currency.code,
        costAmount: calculated?.cost ?? 0, saleAmount: calculated?.sale ?? 0,
        included: true, optional: true, manual: false,
        contextLabel: calculated ? 'Seguro solicitado en la modificación'
          : 'Ingrese el valor de la carga o el precio del seguro solicitado',
      } as RateLine)
    }
  }
  const customs = selectedCrcCustomsService.value
  if (customs && added.has(customs.id)
      && !rateLines.value.some(line => isCrcCustomsLine(line, customs.id))) {
    const currency = selectedCurrency.value ?? catalogs.currencies[0]
    if (currency) ensureCrcCustomsLine(rateLines.value, currency)
  }
}
// Wait for the final Vue update and reconcile again only when the physical
// context actually changed while a request was in flight. A stable failed
// request remains a failure, rather than permitting unverified new charges.
function quoteEditMissingServiceRules387() {
  const selected = new Set(form.serviceIds.map(quoteEditId387))
  return (typeof wizardMissingCostRules === 'undefined' ? [] : wizardMissingCostRules.value).filter(gap =>
    gap.costType === 'Fixed' && gap.serviceIds.some(id => selected.has(quoteEditId387(id))) &&
    !rateLines.value.some(line => line.included && (line.costId === gap.costId ||
      ((line.manual || line.detailId || line.key.startsWith('operations-extra:')) &&
        quoteEditValidReviewedAmount387(line) && Boolean(line.currencyId) && quantityForRateLine(line) > 0 &&
        (normalizeCatalogValue(line.name) === normalizeCatalogValue(gap.name) ||
          (line.key === 'operations-extra:pickup:unquoted' &&
            line.serviceIds?.some(id => gap.serviceIds.includes(id))))))) &&
    !costs.value.some(cost => cost.costType === 'Fixed' &&
      cost.services?.some(service => gap.serviceIds.includes(service.id))))
}
function quoteEditCostFailureMessage387(): string {
  const missing = quoteEditMissingServiceRules387()
  if (missing.length) return 'Falta una regla tarifaria aplicable para ' + missing.map(item => item.name).join(', ') + '.'
  if (!quoteEditOriginalContext387.value) return 'No se pudo recuperar el contexto original de esta tarifa.'
  const labels: Record<string, string> = {
    modality: 'modalidad', shipmentMode: 'tipo de embarque', originId: 'POL',
    destinationId: 'POE', podId: 'POD', agentId: 'agente', carrierId: 'proveedor',
    incotermId: 'Incoterm', equipmentId: 'equipo', importRateId: 'fuente de flete',
    services: 'servicios', merchant: 'Merchant', carrier: 'Carrier',
    dangerous: 'carga peligrosa', overweight: 'sobrepeso', nonStackable: 'estibabilidad',
    storageDays: 'almacenaje', cargoValue: 'valor de carga', portHandlingMode: 'manejo portuario',
    cargoWeightKg: 'peso', cargoPackages: 'bultos', cargoPallets: 'tarimas',
    equipmentQuantity: 'cantidad de equipos', operation: 'operación', pickupConditions: 'condiciones de recolección',
  }
  const changes = [...quoteEditChangedKeys387()].map(key => labels[key] ?? key)
  return 'No se pudieron verificar los cargos de Pricing para '
    + (changes.length ? 'los cambios en: ' + changes.join(', ') : 'el contexto de esta tarifa')
    + '. Se conservaron las líneas editadas; revise la consulta de costos y reintente.'
}
// A persisted air quote has explicitly reviewed P7 prices. If the catalog
// lookup fails, a same-route/same-service commercial correction may still be
// saved using its reviewed lines. Never treat a new route or service as verified.
function quoteEditAirManualSave387(): boolean {
  if (!props.rateId || !editingRate.value || props.viewOnly || props.sellerRequestMode
      || hydratingExistingRate.value || String(form.modality) !== 'Air'
      || !quoteEditOriginalContext387.value) return false
  const changed = quoteEditChangedKeys387()
  const allowed = new Set(['incotermId', 'pickupConditions', 'nonStackable',
    'cargoWeightKg', 'cargoPackages', 'cargoPallets'])
  if ((!changed.has('incotermId') && !changed.has('pickupConditions'))
      || [...changed].some(key => !allowed.has(key))) return false
  if (![form.cargoWeightKg, form.cargoPackages, form.cargoPallets]
      .every(value => value == null || value === '' || (Number.isFinite(Number(value)) && Number(value) >= 0))) return false
  const term = String(selectedIncotermCode.value ?? '').toUpperCase()
  // DDP may require additional duty/tax verification; do not bypass its lookup.
  if (!['EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU'].includes(term)) return false
  const lines = rateLines.value.filter(line => line.included)
  if (!lines.some(line => line.detailId) || !lines.every(line => line.name.trim()
      && line.costAmount != null && line.saleAmount != null
      && Number.isFinite(Number(line.costAmount)) && Number(line.costAmount) >= 0
      && Number.isFinite(Number(line.saleAmount)) && Number(line.saleAmount) >= 0)) return false
  if (!lines.some(line => line.costDetailType === 'Freight' && Number(line.saleAmount) > 0)) return false
  if ((term === 'EXW' || (typeof inlandPickupServiceSelected !== 'undefined' && inlandPickupServiceSelected.value)
      || (term !== 'FCA' && changed.has('pickupConditions') && quoteEditContext387().pickupConditions.length > 0))
      && !lines.some(line => (line.section === 'pickup_origin'
          || /recolecta|pickup|pick up/.test(normalizeCatalogValue(line.name)))
        && Number(line.saleAmount) > 0)) return false
  if (term === 'CIP' && !lines.some(line => line.costDetailType === 'Insurance'
      && Number(line.saleAmount) > 0 && Number(line.costAmount) > 0)) return false
  return true
}
// FCA with no independently contracted pickup makes an already excluded
// historical pickup non-billable, even if the legacy quote was saved as FCA
// or the hydrated baseline no longer represents the original Incoterm.
// Use the immutable outbound detail IDs, not transient watcher state.
const quoteEditFcaPickupRemovalIds784 = new Set<string>()
function quoteEditIsPickup785(detail: { name: string; costDetailType: string }) {
  return detail.costDetailType !== 'Freight' && detail.costDetailType !== 'Insurance'
    && /^(recolecta|pick up|pickup|transporte (de )?recoleccion)$/.test(normalizeCatalogValue(detail.name))
}
function quoteEditFcaWithoutPickup785() {
  return selectedIncotermCode.value === 'FCA'
    && typeof inlandPickupServiceSelected !== 'undefined' && !inlandPickupServiceSelected.value
    && form.serviceIds.every(id => catalogs.services.some(service => quoteEditId387(service.id) === quoteEditId387(id)))
}
function quoteEditRecordExcludedFcaPickup784(currentDetailIds: ReadonlySet<string> = new Set(rateLines.value.filter(line => line.included && line.detailId).map(line => line.detailId!))) {
  for (const id of quoteEditFcaPickupRemovalIds784)
    explicitlyRemovedPersistedDetailIds.value.delete(id)
  quoteEditFcaPickupRemovalIds784.clear()
  const rate = editingRate.value
  if (!props.rateId || !rate || props.viewOnly || props.sellerRequestMode
      || hydratingExistingRate.value || !quoteEditFcaWithoutPickup785()) return
  for (const detail of rate.rateDetails) {
    if (!detail.id || explicitlyRemovedPersistedDetailIds.value.has(detail.id)
        || !quoteEditIsPickup785(detail) || currentDetailIds.has(detail.id)) continue
    quoteEditFcaPickupRemovalIds784.add(detail.id)
    explicitlyRemovedPersistedDetailIds.value.add(detail.id)
  }
}
// Expose the exact historical charge which would otherwise only appear in a
// toast. Restoring it is an explicit operator action, never a catalog reprice.
function quoteEditMissingPickup785() {
  if (!props.rateId || props.viewOnly || props.sellerRequestMode || hydratingExistingRate.value) return []
  const included = new Set(includedLines.value.map(line => line.detailId))
  return (editingRate.value?.rateDetails ?? []).filter(detail =>
    quoteEditIsPickup785(detail) && !included.has(detail.id) && !explicitlyRemovedPersistedDetailIds.value.has(detail.id))
}
function quoteEditRestorePickup785(detail: RateDto['rateDetails'][number]) {
  if (props.viewOnly || !editingRate.value?.rateDetails.some(item => item.id === detail.id)) return
  quoteEditFcaPickupRemovalIds784.delete(detail.id)
  explicitlyRemovedPersistedDetailIds.value.delete(detail.id)
  const existing = rateLines.value.find(line => line.detailId === detail.id)
  if (existing) existing.included = true
  else rateLines.value.push(persistedRateLineForEdit(detail))
}
// Direct pricing edits of commercial fields only may submit an already reviewed
// snapshot when the master lookup fails. Every added service must have an explicit
// included line; route/provider/Incoterm/quantity and Operations deltas keep the gate.
function quoteEditCommercialReviewedSave387(): boolean {
  if (!props.rateId || !editingRate.value || props.viewOnly || props.sellerRequestMode
      || props.operationsReviewId || hydratingExistingRate.value || !quoteEditOriginalContext387.value) return false
  const changed = quoteEditChangedKeys387()
  if (!changed.size || [...changed].some(key => key !== 'services' && key !== 'cargoValue')) return false
  if (typeof isOwnLclMatrixContext === 'function' && isOwnLclMatrixContext()) return false
  if (form.cargoValue != null && (String(form.cargoValue).trim() === '' || !Number.isFinite(Number(form.cargoValue)) || Number(form.cargoValue) < 0)) return false
  const included = rateLines.value.filter(line => line.included)
  if (!included.some(line => line.detailId) || !included.every(line => line.name.trim() && quoteEditValidReviewedAmount387(line))) return false
  if (quoteEditInsuranceRequired387() && !quoteEditReviewedInsurance387()) return false
  const selected = new Set(form.serviceIds.map(quoteEditId387))
  const original = new Set(quoteEditOriginalContext387.value.services)
  const removed = new Set([...original].filter(id => !selected.has(id)))
  const relatedIds = (line: RateLine): string[] => {
    const configured = line.costId && allCosts.value.find(cost => cost.id === line.costId)
    const ids = (line.serviceIds?.length ? line.serviceIds : configured ? configured.services?.map(service => service.id) ?? [] : []).map(quoteEditId387)
    if (ids.length || (!line.detailId && !line.manual)) return ids
    // Manual/historical rows can lack CostId and ServiceIds. Match only an exact
    // catalog name or canonical service label, never an approximate substring.
    const name = normalizeCatalogValue(line.name)
    if (!name) return ids
    return catalogs.services.filter(service => {
      const label = displayValue(service)
      const canonical = typeof canonicalServiceLine === 'function'
        ? canonicalServiceLine(String(service.code ?? ''), label).name : label
      return name === normalizeCatalogValue(label) || name === normalizeCatalogValue(canonical)
    }).map(service => quoteEditId387(service.id))
  }
  if (included.some(line => {
    const ids = relatedIds(line)
    return ids.some(id => removed.has(id)) && !ids.some(id => selected.has(id))
  })) return false
  return [...selected].filter(id => !original.has(id)).every(id => included.some(line =>
    relatedIds(line).includes(id) && (line.costDetailType === 'Insurance'
      ? quoteEditReviewedInsurance387()
      : Boolean(line.detailId || line.manual || Number(line.costAmount) > 0 || Number(line.saleAmount) > 0))))
}
async function quoteEditVerifyBeforeSave387(): Promise<boolean> {
  if (quoteEditOperationsDraftBusy387()) return false
  for (let attempt = 0; attempt < 3; attempt++) {
    await nextTickForPoe()
    const before = JSON.stringify([props.rateId, quoteEditContext387(), [...quoteEditOperationsAddedServices387()].sort()])
    const ok = await quoteEditApplyDelta387()
    await nextTickForPoe()
    if (ok) quoteEditRestoreOwnLclInsurance388()
    if (before === JSON.stringify([props.rateId, quoteEditContext387(), [...quoteEditOperationsAddedServices387()].sort()])) {
      if (ok) return true
      // This is a save-only fallback. Cancel stale work and preserve the exact
      // reviewed rows; the existing PUT and commercial validation still run.
      const manualEquipmentEdit = props.rateId && form.manualRate &&
        shipmentModeForApi.value === 'Fcl' && hasInternationalTransportService.value &&
        (operationsPendingFclFreight?.().length ?? 1) === 0 &&
        !quoteEditMissingServiceRules387().length &&
        [...quoteEditChangedKeys387()].every(key => ['equipmentId', 'equipmentQuantity', 'importRateId',
          'cargoWeightKg', 'cargoVolumeCbm', 'measurements', 'cargoPackages', 'cargoPallets'].includes(key))
      if (manualEquipmentEdit || quoteEditAirManualSave387() || quoteEditCommercialReviewedSave387()) {
        quoteEditRequest387++
        quoteEditPending387 = null
        quoteEditCatalogRecoveryBusy387.value = false
        return true
      }
      return false
    }
  }
  return false
}
// The consolidation is authoritative only for matrix lines. Restore independent
// saved insurance by RateDetail ID, even if an earlier source watcher hid it.
function quoteEditRestoreOwnLclInsurance388() {
  if (props.viewOnly || hydratingExistingRate.value || !editingRate.value
      || typeof isOwnLclMatrixContext !== 'function' || !isOwnLclMatrixContext()) return
  const isInsurance = (line: { name?: string | null; costDetailType?: string | null }) =>
    line.costDetailType === 'Insurance' || /seguro.*carga|cargo.*insurance|^seguro$/.test(normalizeCatalogValue(line.name ?? ''))
  const historical = editingRate.value.rateDetails.filter(detail =>
    isInsurance(detail) && !/LCL\s*PROPIO|Fuente LCL:\s*Propio|Consolidado(Id)?:/i.test(String(detail.notes ?? '')))
  for (const detail of historical) {
    if (!detail.id || explicitlyRemovedPersistedDetailIds.value.has(detail.id)) continue
    const persisted = persistedRateLineForEdit(detail)
    if (typeof screen7LineWasRemoved === 'function' && screen7LineWasRemoved(persisted)) continue
    const existing = rateLines.value.find(line => line.detailId === detail.id)
    if (existing) {
      existing.included = true
      existing.costDetailType = 'Insurance'
      continue
    }
    const restored = { ...persisted, detailId: detail.id, costDetailType: 'Insurance' as const, included: true }
    // Replace only an unpersisted automatic insurance placeholder, never another
    // negotiated RateDetail or a manual line. Preserve the original ID and prices.
    const alias = historical.length === 1 ? rateLines.value.findIndex(line =>
      !line.detailId && !line.manual && isInsurance(line)
      && ['cargo-insurance:auto', 'quote-edit:insurance'].includes(line.key)) : -1
    if (alias >= 0) rateLines.value.splice(alias, 1, restored)
    else rateLines.value.push(restored)
  }
}
// Declared merchandise value and an optional insurance charge are distinct.
// An explicit exclusion must not be undone by recovery, nor may it waive CIP/CIF.
function quoteEditInsuranceRequired387() {
  return ['CIP', 'CIF'].includes(String(selectedIncotermCode.value ?? '').toUpperCase())
}
function quoteEditInsuranceExcluded387() {
  if (!props.rateId || !editingRate.value || quoteEditInsuranceRequired387()) return false
  const insuranceIds = new Set(catalogs.services.filter(item =>
    /seguro.*carga|carga.*seguro/.test(normalizeCatalogValue(displayValue(item))))
    .map(item => quoteEditId387(item.id)))
  const selected = form.serviceIds.some(id => insuranceIds.has(quoteEditId387(id)))
  const included = rateLines.value.some(line => line.costDetailType === 'Insurance' && line.included)
  if (included && selected) return false
  const explicitlyDeselected = !selected && Boolean(quoteEditOriginalContext387.value?.services.some(id => insuranceIds.has(id)))
  const excludedLine = rateLines.value.some(line => line.costDetailType === 'Insurance' && !line.included)
  const removedDetail = editingRate.value.rateDetails.some(detail => detail.costDetailType === 'Insurance'
    && explicitlyRemovedPersistedDetailIds.value.has(detail.id))
  return explicitlyDeselected || (!included && (excludedLine || removedDetail))
}
function quoteEditValidReviewedAmount387(line: RateLine) {
  return line.costAmount != null && line.saleAmount != null
    && String(line.costAmount).trim() !== '' && String(line.saleAmount).trim() !== ''
    && Number.isFinite(Number(line.costAmount)) && Number(line.costAmount) >= 0
    && Number.isFinite(Number(line.saleAmount)) && Number(line.saleAmount) >= 0
}
function quoteEditReviewedInsurance387() {
  return rateLines.value.some(line => line.costDetailType === 'Insurance' && line.included
    && quoteEditValidReviewedAmount387(line)
    && (quoteEditInsuranceRequired387()
      ? Number(line.costAmount) > 0 && Number(line.saleAmount) > 0
      : Boolean(line.detailId || line.manual || Number(line.costAmount) > 0 || Number(line.saleAmount) > 0)))
}
// Repair missing declared cargo insurance in saved quotes, even on direct edit.
function quoteEditRecoverDeclaredInsurance387() {
  if (!props.rateId || props.viewOnly || !editingRate.value || hydratingExistingRate.value) return
  const service = catalogs.services.find(item =>
    /seguro.*carga|carga.*seguro/.test(normalizeCatalogValue(displayValue(item))))
  if (!service) return
  if (quoteEditInsuranceExcluded387()) {
    // Preserve the explicit exclusion rather than re-add a service or a charge.
    if (form.serviceIds.some(id => quoteEditId387(id) === quoteEditId387(service.id)))
      form.serviceIds = form.serviceIds.filter(id => quoteEditId387(id) !== quoteEditId387(service.id))
    for (const line of rateLines.value.filter(item => item.costDetailType === 'Insurance')) {
      line.included = false
      if (line.detailId) explicitlyRemovedPersistedDetailIds.value.add(line.detailId)
    }
    return
  }
  if (number(form.cargoValue) <= 0) return
  if (!form.serviceIds.some(id => quoteEditId387(id) === quoteEditId387(service.id)))
    form.serviceIds = [...form.serviceIds, service.id]
  const existing = rateLines.value.find(line => line.costDetailType === 'Insurance')
  if (existing) {
    if (!existing.included
        && !(existing.detailId && explicitlyRemovedPersistedDetailIds.value.has(existing.detailId))
        && !(typeof screen7LineWasRemoved === 'function' && screen7LineWasRemoved(existing)))
      existing.included = true
    return
  }
  const currency = catalogs.currencies.find(item =>
    (typeof canonicalCurrencyCode === 'function'
      ? canonicalCurrencyCode({ currencyId: item.id, currencyCode: item.code, currencyName: displayValue(item) })
      : String(item.code ?? displayValue(item)).toUpperCase()) === 'USD')
  if (!currency) return
  const calculated = calculateCargoInsurance(number(form.cargoValue), number(form.freightCost))
  const line: RateLine = {
    key: 'quote-edit:insurance', section: 'destination_charges', name: 'Seguro de carga',
    costDetailType: 'Insurance', costType: 'Optional', chargeBasis: 'PerShipment',
    serviceIds: [service.id], currencyId: currency.id, currencyName: displayValue(currency),
    currencyCode: 'USD', amountCurrencyCode: 'USD', costAmount: calculated.cost,
    saleAmount: calculated.sale, included: true, optional: true, manual: false,
    contextLabel: 'Calculado sobre el valor declarado de la carga',
  }
  if (typeof screen7LineWasRemoved !== 'function' || !screen7LineWasRemoved(line))
    rateLines.value.push(line)
}

// A declared-value insurance-only amendment uses the existing
// commercial insurance formula and negotiated RateDetails. The live route
// catalog cannot invalidate this independent service. All other changes
// (including physical cargo quantities and supplier changes) retain the gate.
function quoteEditSellerInsuranceOnly387() {
  if (!quoteEditOriginalContext387.value || number(form.cargoValue) <= 0) return false
  const changed = quoteEditChangedKeys387()
  if ([...changed].some(key => key !== 'cargoValue' && key !== 'services')) return false
  const original = new Set(quoteEditOriginalContext387.value.services)
  const current = new Set(form.serviceIds.map(quoteEditId387))
  if ([...original].some(id => !current.has(id))) return false
  const insuranceIds = new Set(catalogs.services.filter(service =>
    /seguro.*carga|carga.*seguro/.test(normalizeCatalogValue(displayValue(service))))
    .map(service => quoteEditId387(service.id)))
  return [...current].every(id => original.has(id) || insuranceIds.has(id))
    && [...current].some(id => insuranceIds.has(id))
}
async function quoteEditApplyDelta387(): Promise<boolean> {
  return quoteEditApplyDeltaWithRecovery387(false)
}
async function quoteEditApplyDeltaWithRecovery387(recoverMissing: boolean, fromOperationsDraft = false): Promise<boolean> {
  if (!props.rateId || props.viewOnly || !editingRate.value || hydratingExistingRate.value) return true
  if (!quoteEditOriginalContext387.value || (!fromOperationsDraft && quoteEditOperationsDraftBusy387())) return false
  if (typeof isOwnLclMatrixContext === 'function' && isOwnLclMatrixContext()
      && quoteEditChangedKeys387().has('incotermId')) {
    // A changed Incoterm requires the server-calculated own matrix before save.
    const context = pricingDraftLineContextKey()
    if (screen7OwnLclRefreshContext.value !== context) {
      if (screen7RefreshBusy.value) return false
      await applyScreen7DatabaseCosts()
    }
    const verified = screen7OwnLclRefreshContext.value === context && pricingDraftLineContextKey() === context
    if (verified) quoteEditRestoreOwnLclInsurance388()
    return verified
  }
  quoteEditRestoreOwnLclInsurance388()
  quoteEditRecoverDeclaredInsurance387()
  if (!recoverMissing && quoteEditSellerInsuranceOnly387() && quoteEditReviewedInsurance387()) return true
  // An invalid or excluded insurance row is not a reason to stop before the
  // actual wizard-bundle lookup. Let reconciliation and normal save validation run.
  if (!recoverMissing && (quoteEditCargoOnlyReviewed387() || quoteEditAirReviewedAmounts387())) {
    // Invalidate an earlier catalog request so it cannot overwrite the edited
    // rows after a quantity-only save has been accepted.
    quoteEditRequest387++
    quoteEditPending387 = null
    quoteEditVerifiedSignature387 = ''
    quoteEditCatalogRecoveryBusy387.value = false
    quoteEditCatalogRecoveryFailed387.value = false
    if (!quoteEditAirReviewedAmounts387()) quoteEditRestorePersistedInland()
    quoteEditRestoreUnchangedRequiredDetails()
    return true
  }
  const signature = JSON.stringify([props.rateId, quoteEditContext387(), [...quoteEditOperationsAddedServices387()].sort()])
  if (quoteEditPending387?.signature === signature) {
    const pending = await quoteEditPending387.promise
    // P7 recovery is additional to the already verified explicit edit delta.
    // A failed recovery must not invalidate that exact verified context at P8.
    if (signature !== JSON.stringify([props.rateId, quoteEditContext387(), [...quoteEditOperationsAddedServices387()].sort()])) return false
    if (!pending) return !recoverMissing && quoteEditVerifiedSignature387 === signature
    if (!recoverMissing || quoteEditRecoveredSignature387 === signature) return true
    return quoteEditApplyDeltaWithRecovery387(true, fromOperationsDraft)
  }
  // P7 has already reconciled this exact physical context. Do not require a
  // second live catalog round-trip at P8 just to persist the same edited lines.
  if (quoteEditVerifiedSignature387 === signature && !quoteEditPending387
      && (!recoverMissing || quoteEditRecoveredSignature387 === signature)) return !quoteEditMissingServiceRules387().length
  // Keep a successful verification while an optional recovery of that very
  // same context runs. A different context always invalidates the old result.
  if (quoteEditVerifiedSignature387 !== signature) quoteEditVerifiedSignature387 = ''
  quoteEditPending387 = null
  const sequence = ++quoteEditRequest387
  if (!recoverMissing && quoteEditFtlAgentOnly387()) {
    quoteEditRestoreUnchangedRequiredDetails()
    return true
  }
  if (!recoverMissing && !quoteEditChangedKeys387().size && !(props.operationsReviewId && quoteEditAutoRemovedIds387.size)) {
    quoteEditRemoveInvalidDetails387()
    quoteEditRestorePersistedInland()
    quoteEditRestoreUnchangedRequiredDetails()
    return true
  }
  if (recoverMissing) {
    quoteEditCatalogRecoveryBusy387.value = true
    quoteEditCatalogRecoveryFailed387.value = false
  }
  const promise = (async () => {
    let loaded = await loadApplicableCosts(true)
    // A transient lookup may be superseded by a context watcher. Retry once
    // only while this exact edit still owns the reconciliation; never bypass
    // validation for genuinely changed transport/services.
    if (!loaded && sequence === quoteEditRequest387
        && signature === JSON.stringify([props.rateId, quoteEditContext387(), [...quoteEditOperationsAddedServices387()].sort()])) {
      loaded = await loadApplicableCosts(true)
    }
    if (!loaded || sequence !== quoteEditRequest387
        || signature !== JSON.stringify([props.rateId, quoteEditContext387(), [...quoteEditOperationsAddedServices387()].sort()])) return false
    const previousLines = [...rateLines.value]
    quoteEditRemoveInvalidDetails387()
    quoteEditRestorePersistedInland()
    quoteEditRequestedCosts387().forEach(cost => {
      appendConfiguredCostToPersistedEdit(cost)
      if (props.operationsReviewId) {
        const line = rateLines.value.find(item => item.costId === cost.id)
        if (line) {
          const isSelectedHaulage = dholeSelectedHaulageCosts.value.some(item => item.id === cost.id)
          if (isSelectedHaulage) {
            line.included = true
            const quantity = dholeFullInlandLineQuantity(line)
            if (quantity !== undefined) line.quantityOverride = quantity
            // Only transfer a negotiated sale between unambiguous variants of
            // the same configured provider, basis and currency.
            const family = (name: string) => normalizeCatalogValue(name).replace(/ (?:con sobre ?peso|with overweight)$/, '')
            const counterparts = previousLines.filter(old => old.costId && old.costId !== cost.id &&
              old.currencyId === cost.currencyId && old.chargeBasis === cost.chargeBasis &&
              family(old.name) === family(cost.name) && !rateLines.value.some(item => item.costId === old.costId))
            if (!line.detailId && counterparts.length === 1) {
              const old = counterparts[0]!
              const master = allCosts.value.find(item => item.id === old.costId)
              const scope = (item: CostSelectDto) => JSON.stringify([item.carrierId, item.agentId,
                item.carriers?.map(row => row.id).sort(), item.agents?.map(row => row.id).sort()])
              if (master && scope(master) === scope(cost) && !master.pricingRulesJson && old.saleAmount !== master.saleAmount) {
                line.saleAmount = old.saleAmount
                line.contextLabel = 'Venta negociada · Revise la alternativa de transporte'
              }
            }
          }
          const price = line.detailId && cost.pricingRulesJson &&
            !props.operationsConfirmedCostIds?.includes(line.detailId) &&
            !props.operationsCostDraft?.some(change => change.detailId === line.detailId) ? resolvedConditionalCost(cost) : null
          if (price) {
            const original = quoteEditOriginalContext387.value!
            const previousCost = allCosts.value.find(item => item.id === cost.id)
            const previous = previousCost && resolveCostPricing(previousCost, {
              weightKg: original.cargoWeightKg, volumeCbm: original.cargoVolumeCbm,
              packages: original.cargoPackages || original.cargoPallets, storageDays: original.storageDays,
              containerTypeId: original.equipmentId, containerQuantity: original.equipmentQuantity,
            })
            if (previous && line.costAmount === previous.costAmount) line.costAmount = price.costAmount
            if (previous && previous.saleAmount !== price.saleAmount && line.saleAmount !== price.saleAmount)
              line.contextLabel = 'Venta negociada · Revise el nuevo tramo'
          }
        }
      }
      if (quoteEditActiveHaulage387()
          && dholeSelectedHaulageCosts.value.some(selected => selected.id === cost.id)) {
        const line = rateLines.value.find(item => item.costId === cost.id)
        if (line && !(line.detailId && explicitlyRemovedPersistedDetailIds.value.has(line.detailId))
            && !dismissedAutomaticOptionalCostIds.value.has(cost.id)) line.included = true
      }
    })
    if (recoverMissing) {
      quoteEditRestoreUnchangedRequiredDetails()
      quoteEditRecoverContractedCosts387()
      quoteEditRecoveredSignature387 = signature
    }
    quoteEditEnsureRequestedServices387()
    quoteEditRecoverDeclaredInsurance387()
    if (quoteEditMissingServiceRules387().length) return false
    quoteEditVerifiedSignature387 = signature
    return true
  })()
  quoteEditPending387 = { signature, promise }
  try {
    const success = await promise
    if (recoverMissing && sequence === quoteEditRequest387) quoteEditCatalogRecoveryFailed387.value = !success
    return success
  } finally {
    if (quoteEditPending387?.promise === promise) quoteEditPending387 = null
    if (recoverMissing && sequence === quoteEditRequest387) quoteEditCatalogRecoveryBusy387.value = false
  }
}
watch(
  () => [step.value, form.serviceIds.join('|'), form.incotermId,
    form.carrierId, form.agentId, form.originId, form.destinationId, form.podId,
    form.modality, form.shipmentMode, form.merchantHaulage, form.carrierHaulage,
    form.overweight, form.dangerousCargo, form.nonStackable, form.equipmentId, form.portHandlingMode,
    form.cargoWeightKg, form.cargoPackages, form.cargoPallets, form.equipmentQuantity, form.cargoValue,
    form.storageDays, operationType.value, JSON.stringify(pickupLocations.value.map(point => point.cargoCondition ?? '')),
    catalogs.services.length, catalogs.currencies.length, quoteEditOperationsDraftBusy387(),
    JSON.stringify([...quoteEditOperationsAddedServices387()].sort())] as const,
  () => {
    if (step.value !== 7 || !props.rateId || props.viewOnly || hydratingExistingRate.value
        || quoteEditOperationsDraftBusy387()) return
    void quoteEditApplyDeltaWithRecovery387(!quoteEditCargoOnlyReviewed387() && !quoteEditAirReviewedAmounts387())
  },
  { flush: 'post' },
)
`

function replaceSingle(source: string, oldText: string, newText: string, label: string) {
  const n = source.split(oldText).length - 1
  if (n !== 1) throw new Error('[pricingQuotationEditDelta387] ' + label + ': expected 1, got ' + n)
  return source.replace(oldText, newText)
}

export function patchPricingQuotationEditDelta387(source: string): string {
  let s = source
  if (!s.includes('function appendConfiguredCostToPersistedEdit(cost: CostSelectDto) {')) {
    // The DH-386 endpoint-contract unit fixture has no saved-rate workflow.
    // Real wizard code MUST include the edit reconciliation anchor.
    if (!s.includes('async function hydrateExistingRate()')) return s
    throw new Error('[pricingQuotationEditDelta387] Edit reconciliation was not installed')
  }
  if (!s.includes('const explicitlyRemovedPersistedDetailIds = ref(')) {
    throw new Error('[pricingQuotationEditDelta387] Explicit deletion safeguard missing')
  }

  // The shared payload must not list excluded optional insurance in effectiveServices.
  const autoInsurance = '  if (form.cargoValue > 0 && insurance && !services.some((item) => item.id === insurance.id)) {'
  if (s.includes(autoInsurance)) {
    s = replaceSingle(s, autoInsurance,
      '  if (insurance && quoteEditInsuranceExcluded387()) return services.filter(item => item.id !== insurance.id)\n'
      + '  if (form.cargoValue > 0 && insurance && !services.some((item) => item.id === insurance.id)) {',
      'explicit optional insurance exclusion in effective services')
  }
  // Capture explicit P6 selection, not automatic recommendations or hydration.
  const haulageClick = 'function dholeChooseHaulage(mode: DholeHaulageChoice) {'
  if (s.includes(haulageClick)) {
    const start = s.indexOf(haulageClick)
    const end = s.indexOf('\n}', start)
    const choose = s.slice(start, end)
    const anchor = "  form.merchantHaulage = mode === 'merchant'"
    s = s.slice(0, start) + replaceSingle(choose, anchor,
      '  quoteEditRecordHaulage387(mode)\n' + anchor, 'explicit haulage choice') + s.slice(end)
  }
  // No silent catalog imports into a persisted quote during hydration/navigation/save.
  const legacy = 'applicableConfiguredCosts().forEach(appendConfiguredCostToPersistedEdit)'
  const oldCount = s.split(legacy).length - 1
  if (oldCount < 3) throw new Error('[pricingQuotationEditDelta387] Expected legacy calls, got ' + oldCount)
  s = s.replaceAll(legacy, 'quoteEditRequestedCosts387().forEach(appendConfiguredCostToPersistedEdit)')

  const appendStart = s.indexOf('function appendConfiguredCostToPersistedEdit(cost: CostSelectDto) {')
  const appendEnd = s.indexOf('\nfunction addIncotermFallbackLine(', appendStart)
  if (appendStart < 0 || appendEnd < 0) throw new Error('[pricingQuotationEditDelta387] Append function boundaries')
  let append = s.slice(appendStart, appendEnd)
  append = replaceSingle(append,
    '    if (!equivalent.costId) {',
    '    if (!equivalent.costId && !props.rateId) {',
    'do not relink persisted details')
  append = replaceSingle(append,
    '    costAmount: number(cost.costAmount),\n    saleAmount: number(cost.saleAmount),',
    '    costAmount: number(resolvedConditionalCost(cost)?.costAmount ?? cost.costAmount),\n    saleAmount: number(resolvedConditionalCost(cost)?.saleAmount ?? cost.saleAmount),',
    'tier pricing')
  append = replaceSingle(append,
    '      || shouldIncludeOptionalCost(cost),',
    '      || shouldIncludeOptionalCost(cost)\n      || (cost.costType !== "Optional" && Boolean(cost.services?.some(service => quoteEditAddedServices387().has(service.id))))\n      || (cost.costDetailType === "Insurance" && cargoInsuranceSelected.value),',
    'newly requested service inclusion')
  s = s.slice(0, appendStart) + append + s.slice(appendEnd)

  // Prevent a catalog refresh or late watcher from replacing the operator's
  // already assigned agent on the same saved route. New routes remain eligible.
  const agentAssignment = 'function assignAgentForOrigin() {'
  if (s.includes(agentAssignment)) {
    s = replaceSingle(s, agentAssignment, agentAssignment
      + '\n  if (quoteEditKeepAgentOnExistingRoute387()) return', 'preserve existing agent on unchanged route')
  }
  const agentReset = "    if (hydratingExistingRate.value || !form.agentId) return"
  if (s.includes(agentReset)) {
    s = replaceSingle(s, agentReset, agentReset
      + '\n    if (quoteEditKeepAgentOnExistingRoute387()) return', 'preserve saved agent during catalog refresh')
  }

  // Existing-rate hydration calls the filtered list, which is empty until the
  // operator changes a field. Prevent implicit haulage inclusion changes as well.
  s = replaceSingle(s,
    'function syncHaulageOptionalLines() {',
    'function syncHaulageOptionalLines() {\n'
      + '  if (props.rateId && !quoteEditChangedKeys387().has("merchant")'
      + ' && !quoteEditChangedKeys387().has("carrier")'
      + ' && !quoteEditChangedKeys387().has("portHandlingMode")) return',
    'preserve persisted haulage selections')

  s = replaceSingle(s,
    '    persistedRateLineBaselines.clear()',
    '    quoteEditOriginalContext387.value = quoteEditContext387()\n'
       + '    quoteEditAutoRemovedIds387.clear()\n'
       + '    quoteEditRecoveredCostIds387.clear()\n'
       + '    quoteEditRecoveredSignature387 = ""\n'
       + '    quoteEditCatalogRecoveryBusy387.value = false\n'
       + '    quoteEditCatalogRecoveryFailed387.value = false\n'
       + '    quoteEditChosenHaulage387 = null\n'
      + '    persistedRateLineBaselines.clear()',
    'original context snapshot')

  // Capture every modality's baseline after hydration and its normalized provider.
  // Air, land and maritime snapshots must not be mistaken for operator changes.
  const hydrateStart = s.indexOf('async function hydrateExistingRate() {')
  if (hydrateStart >= 0) {
    const finish = '    hydratingExistingRate.value = false'
    const finishIndex = s.indexOf(finish, hydrateStart)
    if (finishIndex < 0) throw new Error('[DH-LCL-EDIT] Hydration completion anchor missing')
    s = s.slice(0, finishIndex)
      + '    if (quoteEditOriginalContext387.value && editingRate.value) {\n'
      + (s.includes('async function refreshModificationCrmOwner()')
        ? '      if (props.rateId && !props.viewOnly && !form.clientId && !editingRate.value.clientAccountId && !editingRate.value.clientLeadId) await refreshModificationCrmOwner()\n' : '')
      + '      await nextTickForPoe()\n'
      + '      quoteEditOriginalContext387.value = quoteEditContext387()\n'
      + '      quoteEditVerifiedSignature387 = ""\n'
      + '      quoteEditRequest387++\n'
      + '      quoteEditPending387 = null\n'
      + '    }\n'
      + s.slice(finishIndex)
  }

  const nextStart = s.indexOf('async function next() {')
  const nextEnd = s.indexOf('\nfunction previous() {', nextStart)
  if (nextStart < 0 || nextEnd < 0) throw new Error('[pricingQuotationEditDelta387] Navigation block')
  let next = s.slice(nextStart, nextEnd)
  const before = '  if (step.value === 6) {\n    try {'
  next = replaceSingle(next, before,
    '  if (step.value === 6 && props.rateId && editingRate.value) {\n'
      + '    if (!(await quoteEditVerifyBeforeSave387())) return\n'
      + '    step.value = 7\n    return\n  }\n'
      + before, 'edit navigation')
  s = s.slice(0, nextStart) + next + s.slice(nextEnd)

  // Reconcile BEFORE reading orderedCompleteRateLines. The old await after
  // normalizedIncludedLines captured stale values and misaligned RateDetail IDs.
  const snapshotAnchor = '  const normalizedIncludedLines = orderedCompleteRateLines.value.map((line) => {'
  s = replaceSingle(s, snapshotAnchor,
    '  if (props.rateId && editingRate.value && !(await quoteEditVerifyBeforeSave387())) {\n'
      + '    const contextFailure = quoteEditCostFailureMessage387()\n'
      + '    saveButtonFeedback.value = "No se envió la tarifa al backend. " + contextFailure\n'
      + '    toastStore.warning("Costos pendientes", contextFailure)\n'
      + '    return\n  }\n'
      + (s.includes('function syncPanamaOverweightLines() {') ? '  syncPanamaOverweightLines()\n' : '')
      + "  if (form.manualRate && shipmentModeForApi.value === 'Fcl') operationsReconcileFclFreight?.()\n"
      + '  if (props.rateId && editingRate.value) quoteEditRestoreUnchangedRequiredDetails()\n'
      + '\n' + snapshotAnchor,
    'save-side request delta before immutable snapshot')

  // Preserve the reconciliation error instead of masking it with an unrelated
  // list of possible missing fields in the save button handler.
  const feedbackAnchor = '    if (!saveRequestSentToBackend.value) {'
  if (s.includes(feedbackAnchor)) {
    s = replaceSingle(s, feedbackAnchor,
      feedbackAnchor + '\n      if (saveButtonFeedback.value.startsWith("No se envió la tarifa al backend. ")) return',
      'preserve exact pre-save feedback')
  }

  const detailIdsAnchor = 'const currentDetailIds = new Set(includedLines.value.map((line) => line.detailId).filter((id): id is string => Boolean(id)))'
  // The final save must compare the exact serialized row identities, not a
  // second live computed list that watchers may have changed after snapshot.
  if (s.includes(detailIdsAnchor)) {
    s = replaceSingle(s, detailIdsAnchor,
      'const currentDetailIds = new Set(normalizedIncludedLines.map((line) => line.detailId).filter((id): id is string => Boolean(id)))',
      'validate immutable persisted detail snapshot')
  }

  // Reconcile against the exact payload snapshot directly at the omission guard.
  const omission785 = '      const missingPersistedDetailIds = '
  s = replaceSingle(s, omission785, '      quoteEditRecordExcludedFcaPickup784(currentDetailIds)\n' + omission785, 'final snapshot pickup reconciliation')

  const freight = 'function syncPersistedFreightLineForEdit() {'
  s = replaceSingle(s, freight,
    freight + '\n  if (props.rateId && !quoteEditTransportChanged387()) return',
    'unchanged freight preservation')

  const header = '<h2 class="crystal-title">Líneas de tarifa</h2>'
  if (s.includes(header)) {
    s = replaceSingle(s, header, header + '\n'
      + '<div v-if="isEditing && !viewOnly" class="mt-2 flex flex-wrap items-center gap-2">'
      + '<span v-if="quoteEditCatalogRecoveryBusy387" role="status" class="text-xs text-[var(--dh-text-muted)]">Consultando cargos de servicios contratados…</span>'
      + '<span v-else-if="quoteEditCatalogRecoveryFailed387" role="status" class="text-xs text-[var(--dh-text-muted)]">No se pudieron verificar los cargos faltantes. Los importes anteriores se conservaron.</span>'
      + '<DhButton v-if="quoteEditCatalogRecoveryFailed387" variant="secondary" size="sm" @click="quoteEditApplyDeltaWithRecovery387(true)">Reintentar consulta</DhButton>'
      + '</div>'
      + '<div v-for="detail in quoteEditMissingPickup785()" :key="detail.id" class="mt-2 flex flex-wrap items-center gap-2 text-sm">'
      + '<span>Cargo histórico excluido: {{ detail.name }}. {{ quoteEditFcaWithoutPickup785() ? \'Se excluirá al guardar FCA sin recolecta.\' : \'Revise si corresponde conservarlo.\' }}</span>'
      + '<DhButton variant="secondary" size="sm" @click="quoteEditRestorePickup785(detail)">Restaurar cargo</DhButton>'
      + '</div>', 'contracted charges feedback')
  }
  s = replaceSingle(s, '\n</script>', '\n' + pricingQuotationEditDelta387Runtime + '\n</script>', 'inject delta runtime')
  return s
}

export function pricingQuotationEditDelta387(): Plugin {
  return {
    name: 'dhole-pricing-quotation-edit-delta-387',
    transform(source, id) {
      if (id.includes('?') || !id.replaceAll(String.fromCharCode(92), '/').endsWith(WIZARD)) return null
      return { code: patchPricingQuotationEditDelta387(source), map: null }
    },
  }
}
