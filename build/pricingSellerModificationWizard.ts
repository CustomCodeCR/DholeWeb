import type { Plugin } from 'vite'

const WIZARD_PATH = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'
function once(source: string, anchor: string, replacement: string, what: string) {
  const count = source.split(anchor).length - 1
  if (count !== 1) throw new Error(`[pricingSellerModificationWizard] ${what}: ${count} coincidencias (esperada 1)`)
  return source.replace(anchor, replacement)
}

function patchWizard(source: string) {
  let code = source
  code = once(code,
    '  sellerEditRequestId?: string | null',
    '  sellerEditRequestId?: string | null\n  sellerModificationRateId?: string | null\n  modificationRequestId?: string | null',
    'wizard prop')
  code = once(code,
    '  sellerEditRequestId: null,',
    '  sellerEditRequestId: null,\n  sellerModificationRateId: null,\n  modificationRequestId: null,',
    'wizard prop default')

  code = once(code,
    "? (props.sellerEditRequestId ? 'Editar mi solicitud de tarifa' : 'Solicitud de tarifa para Pricing')",
    "? (props.sellerModificationRateId ? 'Solicitar modificación de tarifa' : props.sellerEditRequestId ? 'Editar mi solicitud de tarifa' : 'Solicitud de tarifa para Pricing')",
    'wizard title')
  code = once(code,
    "? (props.sellerEditRequestId ? 'Modifique las pantallas 1 a 4 de la solicitud enviada. Los cambios serán visibles para Pricing al guardar.' : 'Ventas completa únicamente las pantallas 0 a 4. Pricing recibe la solicitud y continúa desde la pantalla 5.')",
    "? (props.sellerModificationRateId ? 'Revise la cotización original y modifique las pantallas 1 a 4. Pricing recibirá una propuesta con las diferencias, sin alterar la tarifa vigente.' : props.sellerEditRequestId ? 'Modifique las pantallas 1 a 4 de la solicitud enviada. Los cambios serán visibles para Pricing al guardar.' : 'Ventas completa únicamente las pantallas 0 a 4. Pricing recibe la solicitud y continúa desde la pantalla 5.')",
    'wizard description')

  const helpers = `
interface SellerModificationSource {
  rateId: string
  reference: string
  revisionNumber: number
  expiryRenewal?: boolean
  form: Record<string, unknown>
  pickupLocations?: RatePickupLocationDto[]
  names?: Record<string, unknown>
  priority?: SellerRateRequestPriority
  supportEntityId?: string | null
  supportDocuments?: SupportDocument[]
  sellerContext?: {
    portHandlingMode?: string | null
    cargoReadyDate?: string | null
    consolidatedCargoLines?: Array<Record<string, unknown>>
    cargoDimensionStorageUnit?: 'in' | 'cm' | null
    cargoDimensionInputUnit?: 'mm' | 'cm' | 'm' | 'in' | null
    cargoWeightInputUnit?: 'kg' | 'lb' | null
    cargoVolumeUnit?: 'CFT' | 'CBM' | null
  }
}
interface SellerModificationComparison {
  field: string
  action: string
  original: string
  requested: string
}
interface PricingModificationWorkItem {
  rateId?: string | null
  kind?: string
  payload?: {
    form?: Record<string, unknown>
    requestContext?: Record<string, unknown>
    pickupLocations?: RatePickupLocationDto[]
    supportDocuments?: SupportDocument[]
    sellerContext?: Record<string, unknown> & { portHandlingMode?: string | null }
    modification?: {
      changes?: SellerModificationComparison[]
      sourceRevisionNumber?: number
      quote?: string
    }
  }
}
const sellerModificationSource = ref<SellerModificationSource | null>(null)
const pricingModificationWorkItem = ref<PricingModificationWorkItem | null>(null)
const pricingModificationLoading = ref(false)
const pricingModificationApplied = ref(false)
const pricingModificationApplying = ref(false)
const pricingModificationChanges = computed(() =>
  (pricingModificationWorkItem.value?.payload?.modification?.changes ?? [])
    .map(raw => {
      const row = raw as unknown as Record<string, unknown>
      const read = (lower: string, upper: string) => String(row[lower] ?? row[upper] ?? '').trim()
      return {
        action: read('action', 'Action'),
        field: read('field', 'Field'),
        original: read('original', 'Original'),
        requested: read('requested', 'Requested'),
      }
    })
    .filter(change => change.action || change.field || change.original || change.requested)
    // Missing required LCL header values are not delete requests.
    .filter(change => !(change.action.toLowerCase() === 'eliminar'
      && ['tipo de equipo', 'modalidad', 'tipo de embarque', 'vigencia']
        .includes(change.field.toLowerCase())))
)
const modificationKeys = [
  'modality', 'shipmentMode', 'originId', 'destinationId', 'podId', 'equipmentId',
  'equipmentQuantity', 'incotermId', 'serviceIds', 'loadDate', 'validTo',
  'clientName', 'cargoCondition', 'dangerousCargo', 'nonStackable', 'overweight',
  'cargoValue', 'cargoWeightKg', 'cargoPackages', 'cargoPallets',
  'cargoLengthCm', 'cargoWidthCm', 'cargoHeightCm', 'storageDays',
  'cargoDescription', 'cargoObservations', 'pickupAddress', 'warehouseId',
  'inlandPickupLocation', 'inlandDeliveryLocation',
] as const
const modificationFieldLabels: Record<string, string> = {
  modality: 'Modalidad', shipmentMode: 'Tipo de embarque', originId: 'POL / Origen',
  destinationId: 'POE / Destino', podId: 'POD', equipmentId: 'Tipo de equipo',
  equipmentQuantity: 'Cantidad de equipos', incotermId: 'Incoterm',
  serviceIds: 'Servicios', loadDate: 'Carga lista', validTo: 'Vigencia',
  clientName: 'Cliente', cargoCondition: 'Condición de carga',
  dangerousCargo: 'Mercancía peligrosa', nonStackable: 'Carga no estibable',
  overweight: 'Sobrepeso', cargoValue: 'Valor de la carga',
  cargoWeightKg: 'Peso (kg)', cargoPackages: 'Bultos', cargoPallets: 'Tarimas',
  cargoLengthCm: 'Largo (cm)', cargoWidthCm: 'Ancho (cm)',
  cargoHeightCm: 'Alto (cm)', storageDays: 'Almacenaje',
  cargoDescription: 'Descripción', cargoObservations: 'Observaciones de la carga', pickupAddress: 'Recolección', warehouseId: 'Bodega',
  inlandPickupLocation: 'Ubicación transporte de recolección',
  inlandDeliveryLocation: 'Ubicación transporte de entrega',
}
function modificationComparable(value: unknown) {
  if (value == null) return ''
  if (Array.isArray(value)) return [...value].map(String).sort().join('|')
  if (typeof value === 'object') {
    const location = value as { address?: string; latitude?: number | null; longitude?: number | null }
    if (!location.address?.trim() && location.latitude == null && location.longitude == null) return ''
    return JSON.stringify({
      address: String(location.address ?? '').trim(),
      latitude: location.latitude ?? null,
      longitude: location.longitude ?? null,
    })
  }
  return String(value).trim()
}
function modificationDisplay(key: string, value: unknown, isOriginal: boolean) {
  if ((key === 'inlandPickupLocation' || key === 'inlandDeliveryLocation')
    && value && typeof value === 'object') {
    const location = value as { address?: string; latitude?: number | null; longitude?: number | null }
    const address = String(location.address ?? '').trim()
    if (!address) return '—'
    return location.latitude != null && location.longitude != null
      ? address + ' (' + Number(location.latitude).toFixed(5) + ', ' + Number(location.longitude).toFixed(5) + ')'
      : address
  }
  const raw = modificationComparable(value)
  if (!raw) return '—'
  const names = isOriginal ? sellerModificationSource.value?.names : undefined
  const nameKey: Record<string, string> = {
    originId: 'originName', destinationId: 'destinationName', podId: 'podName',
    equipmentId: 'equipmentName', incotermId: 'incotermName', serviceIds: 'serviceNames',
  }
  if (isOriginal && nameKey[key] && names?.[nameKey[key]!])
    return modificationComparable(names[nameKey[key]!])
  if (!isOriginal) {
    const selected: Record<string, string> = {
      originId: displayValue(selectedOrigin.value),
      destinationId: displayValue(selectedDestination.value),
      podId: displayValue(selectedPod.value),
      equipmentId: displayValue(selectedEquipment.value),
      incotermId: displayValue(selectedIncoterm.value),
      serviceIds: effectiveServices.value.map(s => displayValue(s)).join(', '),
    }
    if (key === 'warehouseId') {
      const warehouse = catalogs.warehouses.find(item => item.id === raw)
      if (warehouse) return warehouse.label || displayValue(warehouse) || warehouse.code
    }
    if (selected[key]) return selected[key]!
  }
  if (key === 'warehouseId') {
    const warehouse = catalogs.warehouses.find(item => item.id === raw)
    if (warehouse) return warehouse.label || displayValue(warehouse) || warehouse.code
    if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(raw)) return 'WHS no identificado'
  }
  return raw
}
const sellerModificationPreview = computed<SellerModificationComparison[]>(() => {
  const source = sellerModificationSource.value
  if (!source) return []
  return modificationKeys.flatMap(key => {
    const original = source.form[key]
    const requested = form[key as keyof typeof form]
    if (['modality', 'shipmentMode', 'equipmentId', 'validTo'].includes(key)
      && !modificationComparable(requested) && modificationComparable(original)) return []
    if (modificationComparable(original) === modificationComparable(requested)) return []
    const before = modificationComparable(original), after = modificationComparable(requested)
    return [{
      field: modificationFieldLabels[key] || key,
      action: !before ? 'Agregar' : !after ? 'Eliminar' : 'Modificar',
      original: modificationDisplay(key, original, true),
      requested: modificationDisplay(key, requested, false),
    }]
  })
})
async function hydrateSellerModificationSource() {
  if (!props.sellerModificationRateId) return
  try {
    loadingExistingRate.value = true
    const res = await callEndpoint<unknown>({
      method: 'GET',
      path: '/api/pricing/seller-rates/' + encodeURIComponent(props.sellerModificationRateId) + '/modification-source',
      headers: { Accept: 'application/json' },
    })
    const source = unwrapApiResponse<SellerModificationSource>(res as never)
    if (!source?.form || !source.revisionNumber) throw new Error('No se pudo recuperar la tarifa vigente.')
    sellerModificationSource.value = source
    // Seller receives ONLY the four commercial screens, never Pricing's cost/sale amounts.
    Object.assign(form, source.form)
    if (['Air', 'Land'].includes(form.modality)) form.podId = ''
    if (!Array.isArray(source.form.serviceIds)) {
      const names = source.names?.serviceNames
      if (Array.isArray(names)) form.serviceIds = catalogs.services.filter(service => names.some(name =>
        typeof name === 'string' && normalizeCatalogValue(name) === normalizeCatalogValue(displayValue(service)))).map(service => service.id)
    }
    // Hydrate exactly as the existing "Editar mi solicitud" flow, including
    // priority, pickup locations, attached files and requested cargo context.
    if (source.priority && ['Green', 'Yellow', 'Red'].includes(source.priority))
      rateRequestPriority.value = source.priority
    if (source.supportEntityId) supportEntityId.value = source.supportEntityId
    supportDocuments.value = Array.isArray(source.supportDocuments)
      ? source.supportDocuments.map(item => ({ ...item })) : []
    sellerPortHandlingMode.value = source.sellerContext?.portHandlingMode === 'Anticipado'
      || source.sellerContext?.portHandlingMode === 'Redestino'
      ? source.sellerContext.portHandlingMode : ''
    const equipment = [...catalogs.containers, ...catalogs.landEquipmentSizes, ...catalogs.landEquipmentTypes]
      .find(item => item.id === form.equipmentId)
    const meta = metadata(equipment)
    form.equipmentSize = String(meta?.size ?? '')
    form.equipmentType = equipmentHasSizes.value ? String(meta?.kind ?? '') : form.equipmentId
    pickupLocations.value = Array.isArray(source.pickupLocations)
      ? source.pickupLocations.map(item => ({ ...item })) : []
    await nextTick()
    // On LTL/LCL the line editor is the source of truth for totals.
    // Object.assign(form) alone loses saved lines because the cargo deep watcher
    // immediately derives the totals from an initial, empty placeholder row.
    const cargoContext = source.sellerContext
    const selectedUnit = String(cargoContext?.cargoDimensionInputUnit ?? source.form.miamiDimensionInputUnit ?? '')
    if (['mm', 'cm', 'm', 'in'].includes(selectedUnit)) selectConsolidatedDimensionUnit(selectedUnit)
    form.miamiWeightInputUnit = cargoContext?.cargoWeightInputUnit === 'lb'
      || (!cargoContext?.cargoWeightInputUnit && source.form.miamiWeightInputUnit === 'lb') ? 'lb' : 'kg'
    const savedUnit = cargoContext?.cargoDimensionStorageUnit
    const currentUnit = cargoDimensionUnit.value
    const lineScale = savedUnit === 'cm' && currentUnit === 'in' ? 1 / 2.54
      : savedUnit === 'in' && currentUnit === 'cm' ? 2.54 : 1
    const hydratedContext = lineScale !== 1 && Array.isArray(cargoContext?.consolidatedCargoLines)
      ? {
          ...cargoContext,
          consolidatedCargoLines: cargoContext.consolidatedCargoLines.map(line => ({
            ...line,
            length: Number(line.length || 0) * lineScale,
            width: Number(line.width || 0) * lineScale,
            height: Number(line.height || 0) * lineScale,
          })),
        }
      : cargoContext
    restoreSellerConsolidatedCargo(
      source.form,
      hydratedContext as Record<string, unknown> | undefined,
    )
    await nextTick()
    form.equipmentId = String(source.form.equipmentId ?? '')
    // The source quote already establishes modalidad and shipment mode.
    // Start amendments in Pantalla 3; previous screens remain available using Atrás.
    step.value = 3
  } catch (error) {
    toastStore.backendError(error, 'No se pudo cargar la cotización original para modificación.')
    await router.replace('/home')
  } finally {
    loadingExistingRate.value = false
  }
}
async function submitSellerModification() {
  const source = sellerModificationSource.value
  if (!source || saving.value) return
  // Seller amendments use a different submit path than saveOpenRequest.
  // Revalidate the linked CRM account or prospect before persisting the change.
  if (!(await refreshModificationCrmOwner())) return
  if (!inlandServiceLocationsReady.value) {
    step.value = 3
    toastStore.error('Ubicación de transporte requerida',
      'Complete la dirección de los servicios de recolección y entrega. Ubicarlos en el mapa es opcional.')
    return
  }
  const originalDocumentIds = (source.supportDocuments ?? []).map(document => document.id).sort().join('|')
  const requestedDocumentIds = supportDocuments.value.map(document => document.id).sort().join('|')
  const changedHandling = sellerPortHandlingMode.value !== (source.sellerContext?.portHandlingMode || '')
  if (!source.expiryRenewal && !sellerModificationPreview.value.length
    && originalDocumentIds === requestedDocumentIds && !changedHandling
    && JSON.stringify(pickupLocationsPayload()) === JSON.stringify(source.pickupLocations ?? [])) {
    toastStore.warning('Sin cambios', 'Modifique algún dato de las pantallas 1 a 4 antes de solicitar una revisión.')
    return
  }
  try {
    saving.value = true
    if (consolidatedCargoMode.value && !consolidatedCargoLinesReady.value) {
      step.value = 4
      toastStore.error('Complete las medidas de todas las líneas de carga antes de solicitar la modificación.')
      return
    }
    const requestedForm = JSON.parse(JSON.stringify(form)) as Record<string, unknown>
    // Effective services include insurance implied by a positive declared cargo value.
    // Persist the ID, not just the display label, so Pricing can reconcile the charge.
    requestedForm.serviceIds = effectiveServices.value.map(service => service.id)
    const withoutPod = ['Air', 'Land'].includes(form.modality)
    if (withoutPod) requestedForm.podId = ''
    for (const key of ['modality', 'shipmentMode', 'equipmentId', 'validTo']) {
      if (!modificationComparable(requestedForm[key]) && modificationComparable(source.form[key]))
        requestedForm[key] = source.form[key]
    }
    const body = {
      priority: rateRequestPriority.value,
      payload: {
        sourceRevisionNumber: source.revisionNumber,
        form: requestedForm,
        pickupLocations: pickupLocationsPayload(),
        supportEntityId: supportEntityId.value,
        supportDocuments: supportDocuments.value,
        sellerContext: {
          cargoReadyDate: form.loadDate,
          portHandlingMode: withoutPod || form.modality === 'Air' ? null : sellerPortHandlingMode.value || null,
          // The same payload as a normal seller request: preserve each package,
          // normalized kilogram weights, saved input dimensions and stackability.
          consolidatedCargoLines: consolidatedCargoMode.value
            ? consolidatedCargoLines.value.map(line => ({ ...line })) : [],
          cargoVolumeUnit: consolidatedCargoMode.value ? cargoVolumeUnit.value : null,
          cargoWeightInputUnit: consolidatedCargoMode.value ? form.miamiWeightInputUnit : null,
          cargoDimensionInputUnit: consolidatedCargoMode.value ? form.miamiDimensionInputUnit : null,
          cargoDimensionStorageUnit: consolidatedCargoMode.value
            ? (isUnitedStatesPol.value ? 'in' : 'cm') : null,
          physicalVolumeCbm: consolidatedCargoMode.value ? lclPhysicalCbm.value : null,
          billableVolumeCbm: consolidatedCargoMode.value ? lclDimensionalCbm.value : null,
          chargeableVolumeCbm: consolidatedCargoMode.value ? lclChargeableCbm.value : null,
        },
        requestContext: {
          originName: displayValue(selectedOrigin.value),
          destinationName: displayValue(selectedDestination.value),
          podName: withoutPod ? '' : displayValue(selectedPod.value),
          equipmentName: displayValue(selectedEquipment.value),
          incotermName: displayValue(selectedIncoterm.value),
          serviceNames: effectiveServices.value.map(s => displayValue(s)),
        },
      },
    }
    await callEndpoint<unknown, typeof body>({
      method: 'POST',
      path: '/api/pricing/seller-rates/' + encodeURIComponent(source.rateId) + '/modification-requests',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    }, { body })
    toastStore.success('Solicitud de modificación enviada',
      'Pricing recibió los cambios del wizard y la comparación con la revisión original.')
    clearPricingDraft(true)
    await router.push('/home')
  } catch (error) {
    toastStore.backendError(error, 'No se pudo enviar la modificación a Pricing.')
  } finally {
    saving.value = false
  }
}
async function loadPricingModificationWorkItem() {
  if (!props.rateId || props.viewOnly) return
  const id = props.modificationRequestId || new URLSearchParams(window.location.search).get('modificationRequestId')
  if (!id) return
  pricingModificationLoading.value = true
  try {
    const response = await callEndpoint<unknown>({
      method: 'GET',
      path: '/api/pricing/rate-requests/' + encodeURIComponent(id),
      headers: { Accept: 'application/json' },
    })
    const request = unwrapApiResponse<PricingModificationWorkItem>(response as never)
    if (request.kind !== 'Modification' || request.rateId !== props.rateId
      || !request.payload?.form) throw new Error('Esta solicitud no corresponde a la tarifa abierta.')
    pricingModificationWorkItem.value = request
  } catch (error) {
    toastStore.backendError(error, 'No se pudo cargar el comparativo de la solicitud de modificación.')
  } finally {
    pricingModificationLoading.value = false
  }
}
// A seller amendment is an explicit insurance request even if the saved header
// already contains the service or wizard-bundle returns no configured costs.
// Use the established declared-value calculation, never replace negotiated rows.
function syncSellerModificationInsurance() {
  if (!props.modificationRequestId || props.viewOnly || !pricingModificationApplied.value
      || hydratingExistingRate.value) return
  const proposal = pricingModificationWorkItem.value?.payload?.form
  const declared = number(proposal?.cargoValue)
  if (!(declared > 0)) return
  const service = cargoInsuranceService.value
  const existing = rateLines.value.find(line => line.costDetailType === 'Insurance')
  if (existing) {
    if (!existing.included && !screen7LineWasRemoved(existing)
        && !(existing.detailId && explicitlyRemovedPersistedDetailIds.value.has(existing.detailId)))
      existing.included = true
    return
  }
  const currency = catalogs.currencies.find(item => canonicalCurrencyCode({
    currencyId: item.id, currencyCode: item.code, currencyName: displayValue(item),
  }) === 'USD')
  if (!currency) return
  const calculated = calculateCargoInsurance(declared, number(form.freightCost))
  const line: RateLine = {
    key: 'quote-edit:insurance', section: 'destination_charges', name: 'Seguro de carga',
    costDetailType: 'Insurance', costType: 'Optional', chargeBasis: 'PerShipment',
    serviceIds: service ? [service.id] : [],
    currencyId: currency.id, currencyName: displayValue(currency), currencyCode: 'USD',
    amountCurrencyCode: 'USD', costAmount: calculated.cost, saleAmount: calculated.sale,
    included: true, optional: true, manual: false,
    notes: cargoInsuranceNote(declared, number(form.freightCost)),
    contextLabel: 'Seguro solicitado en la modificación',
  }
  if (!screen7LineWasRemoved(line)) rateLines.value = [...rateLines.value, line]
}
async function applyPricingModification() {
  const proposal = pricingModificationWorkItem.value?.payload?.form
  if (!proposal || !editingRate.value || props.viewOnly || !pricingDraftReady.value || pricingDraftRestoring.value || pricingModificationApplied.value || pricingModificationApplying.value) return
  const originalFinancialLines = rateLines.value.map(line => ({ ...line }))
  pricingModificationApplying.value = true
  try {
  // Never import financial fields from the seller payload, nor save automatically.
  for (const key of modificationKeys) {
    if (!Object.prototype.hasOwnProperty.call(proposal, key)) continue
    if (['modality', 'shipmentMode', 'equipmentId', 'validTo'].includes(key)
      && !modificationComparable(proposal[key])) continue
    (form as unknown as Record<string, unknown>)[key] = JSON.parse(JSON.stringify(proposal[key] ?? null))
  }
  // Legacy LTL amendments can omit equipmentId while keeping the trailer in
  // landContainers; do not erase the selected equipment when applying changes.
  if (String(proposal.shipmentMode ?? '').toUpperCase() === 'LTL' && !String(form.equipmentId ?? '').trim()) {
    const trailers = Array.isArray(proposal.landContainers) ? proposal.landContainers : []
    const selectedTrailer = trailers.find((item): item is Record<string, unknown> =>
      item != null && typeof item === 'object' && !Array.isArray(item)
      && typeof (item as Record<string, unknown>).containerTypeId === 'string')
    if (selectedTrailer?.containerTypeId) form.equipmentId = String(selectedTrailer.containerTypeId)
  }
  const equipment = [...catalogs.containers, ...catalogs.landEquipmentSizes, ...catalogs.landEquipmentTypes]
    .find(item => item.id === form.equipmentId)
  const meta = metadata(equipment)
  form.equipmentSize = String(meta?.size ?? '')
  form.equipmentType = equipmentHasSizes.value ? String(meta?.kind ?? '') : form.equipmentId
  await nextTick()
  if (typeof proposal.equipmentId === 'string' && proposal.equipmentId.trim())
    form.equipmentId = proposal.equipmentId
  const workPayload = pricingModificationWorkItem.value?.payload
  // Respect explicit service selections, including an empty selection. Recover legacy name-only requests by catalog identity.
  if (!Array.isArray(proposal.serviceIds)) {
    const names = workPayload?.requestContext?.serviceNames
    if (Array.isArray(names)) form.serviceIds = catalogs.services.filter(service => names.some(name =>
      typeof name === 'string' && normalizeCatalogValue(name) === normalizeCatalogValue(displayValue(service)))).map(service => service.id)
  }
  if (['Air', 'Land'].includes(form.modality)) form.podId = ''
  if (Array.isArray(workPayload?.pickupLocations))
    pickupLocations.value = workPayload.pickupLocations.map(pickup => ({ ...pickup }))
  if (Array.isArray(workPayload?.supportDocuments))
    supportDocuments.value = workPayload.supportDocuments.map(document => ({ ...document }))
  // Same cargo hydration as a new Sales request, including multiple LCL/LTL
  // lines, chosen dimensions and stackability. The original quote is untouched.
  if (['LCL', 'LTL'].includes(String(proposal.shipmentMode ?? '').toUpperCase()))
    restoreSellerConsolidatedCargo(proposal, workPayload?.sellerContext)
  await nextTick()
  if (['Air', 'Land'].includes(form.modality)) form.podId = ''
  // Historical seller requests may contain cargoValue and the insurance label but
  // omit the service ID. Use the same effective service catalog as a new request.
  if (number(form.cargoValue) > 0 && cargoInsuranceService.value
      && !form.serviceIds.includes(cargoInsuranceService.value.id)) {
    form.serviceIds = [...form.serviceIds, cargoInsuranceService.value.id]
  }
  // Modifying a quote does not replace its saved lines or financial detail IDs.
  if (originalFinancialLines.length) {
    rateLines.value = originalFinancialLines
    syncDeclaredCargoInsuranceOnEdit()
  }
  pricingModificationApplied.value = true
  syncSellerModificationInsurance()
  if (!editingRate.value && hasInternationalTransportService.value) await searchApprovedRates()
  step.value = 5
  toastStore.info('Solicitud de Ventas cargada',
    'La propuesta solicitada por Ventas ya está en el borrador desde Pantalla 5. La tarifa original no se ha guardado ni enviado.')
  } catch (error) {
    toastStore.backendError(error, 'No fue posible cargar los cambios solicitados por Ventas.')
  } finally {
    pricingModificationApplying.value = false
  }
}
// The existing quote hydrates asynchronously after catalog loading. Do not
// display/price its old FCA values: apply the requested EXW and other seller
// inputs only AFTER the quote hydration completes, without persisting anything.
watch([pricingModificationWorkItem, editingRate, loadingExistingRate, hydratingExistingRate, pricingDraftReady, pricingDraftRestoring], () => {
  if (!props.modificationRequestId || !pricingModificationWorkItem.value
    || !editingRate.value || loadingExistingRate.value || hydratingExistingRate.value || pricingModificationApplied.value
    || pricingModificationApplying.value || !pricingDraftReady.value || pricingDraftRestoring.value) return
  void applyPricingModification()
}, { immediate: true })
// Reconcile after a provider rebuild or entry into P7, even when the
// contextual cost API fails or its verified signature has not changed.
watch(() => [step.value, pricingModificationApplied.value, hydratingExistingRate.value,
  catalogs.currencies.length, rateLines.value.map(line => line.key + ':' + line.included).join('|')],
  () => { if (step.value === 7) syncSellerModificationInsurance() }, { flush: 'post' })
onMounted(() => {
  void loadPricingModificationWorkItem()
  if (typeof operationsCargoForDraft !== 'undefined' || typeof operationsDraftSnapshot === 'function') {
    operationsCargoForDraft = () => consolidatedCargoLines.value
    operationsRestoreCargoDraft = draft => { consolidatedCargoLines.value = draft as ConsolidatedCargoLineUi[] }
  }
  // Same hydration/draft readiness gate as the seller modification. Wait for
  // historical evidence and catalog verification before applying it once.
  if (typeof fclContainerAllocations !== 'undefined') {
    const fclDraftContext = () => ({
      extras: fclExtraContainers.value, land: landExtraEquipment.value, sources: fclSelectedImportRateIds.value, weights: fclUnitWeightsKg.value,
      bundle: selectedFclBundleKey.value,
    })
    operationsFclContext = fclDraftContext
    operationsRestoreFclContext = (beforeValue, afterValue) => {
      const before = beforeValue as ReturnType<typeof fclDraftContext> | undefined
      const after = afterValue as ReturnType<typeof fclDraftContext> | undefined
      if (!before || !after) return
      const restore = <T,>(previous: Record<string, T>, applied: Record<string, T>, current: Record<string, T>) => {
        const next = { ...current }
        for (const id of new Set([...Object.keys(previous), ...Object.keys(applied)])) {
          if (sameDraftValue(previous[id], applied[id]) || !sameDraftValue(applied[id], current[id])) continue
          if (id in previous) next[id] = previous[id]!
          else delete next[id]
        }
        return next
      }
      const byType = (rows: typeof fclExtraContainers.value) => Object.fromEntries(rows.map(row => [row.containerTypeId, row]))
      const beforeRows = byType(before.extras)
      const afterRows = byType(after.extras)
      const currentRows = byType(fclExtraContainers.value)
      for (const id of Object.keys(afterRows)) if (!(id in beforeRows)) delete currentRows[id]
      fclExtraContainers.value = Object.values(restore(beforeRows, afterRows, currentRows))
      const landByType = (rows: typeof landExtraEquipment.value) => Object.fromEntries(rows.map(row => [row.containerTypeId, row]))
      if (before.land && after.land)
        landExtraEquipment.value = Object.values(restore(landByType(before.land), landByType(after.land), landByType(landExtraEquipment.value)))
      fclSelectedImportRateIds.value = restore(before.sources, after.sources, fclSelectedImportRateIds.value)
      fclUnitWeightsKg.value = restore(before.weights, after.weights, fclUnitWeightsKg.value)
      if (selectedFclBundleKey.value === after.bundle) selectedFclBundleKey.value = before.bundle
    }
    operationsReconcileFclFreight = reconcileFclFreightLines
    operationsPendingFclFreight = () => {
      const change = props.operationsFieldDraft.find(row => row.fclEquipmentChange)?.fclEquipmentChange
      if (shipmentModeForApi.value !== 'Fcl' || !hasInternationalTransportService.value ||
          (!change && !form.manualRate && fclContainerAllocations.value.length < 2)) return []
      return fclContainerAllocations.value.flatMap(row => {
        const provider = fclFreightProvider(row.containerTypeId)
        const carrier = fclCarrierForType(row.containerTypeId)
        const cost = row.freightCostAmount
        const sale = row.freightSaleAmount
        const missing = [
          !catalogs.agents.some(agent => agent.id === provider.agentId) && 'agente',
          !catalogs.currencies.some(currency => currency.id === provider.currencyId) && 'moneda',
          !catalogs.carriers.some(item => item.id === carrier.id) && 'naviera',
          !(Number.isFinite(Number(cost)) && cost != null && String(cost).trim() && Number(cost) >= 0) && 'costo unitario',
          !(Number.isFinite(Number(sale)) && sale != null && String(sale).trim() && Number(sale) >= 0) && 'venta unitaria',
          change && !change.original.some(original => original.id.toLowerCase() === row.containerTypeId.toLowerCase()) &&
            !(Number(cost) > 0 || Number(sale) > 0) && !fclSelectedImportRateIds.value[row.containerTypeId] && 'flete',
        ].filter(Boolean)
        return missing.length ? [row.containerTypeName + ': ' + missing.join(', ')] : []
      })
    }
    operationsApplyFclEquipment = (change, checkOnly) => {
      if (shipmentModeForApi.value !== 'Fcl' || savedQuoteGroup.value) return false
      const find = (label: string) => catalogs.containers.filter(item => item.isActive !== false &&
        [item.code, item.label, displayValue(item)].some(name => String(name).trim().toUpperCase() === label))
      const requested = change.requested.map(row => ({ ...row, options: find(row.label) }))
      if (requested.some(row => row.options.length !== 1) ||
          new Set(requested.map(row => row.options[0]!.id)).size !== requested.length) return false
      const current = fclContainerAllocations.value
      const matches = (groups: { id: string; quantity: number }[]) => groups.length === current.length &&
        groups.every(row => current.some(item => item.containerTypeId.toLowerCase() === row.id.toLowerCase() && item.quantity === row.quantity))
      if (matches(requested.map(row => ({ id: row.options[0]!.id, quantity: row.quantity })))) return true
      if (checkOnly || !matches(change.original)) return false
      const order = [...requested].sort((a, b) => Number(b.options[0]!.id === form.equipmentId) - Number(a.options[0]!.id === form.equipmentId))
      const primary = order[0]!.options[0]!
      const extras = new Map(fclExtraContainers.value.map(row => [row.containerTypeId, row]))
      const allocations = new Map(current.map(row => [row.containerTypeId, row]))
      const groupIds = new Set(order.map(row => row.options[0]!.id))
      const meta = metadata(primary)
      if (equipmentHasSizes.value && (!meta?.size || !meta.kind ||
          equipmentSource.value.filter(item => metadata(item)?.size === meta.size && metadata(item)?.kind === meta.kind).length !== 1)) return false
      const previousPrimary = form.equipmentId
      const draftWeights = Object.fromEntries(order.flatMap(row => {
        const id = row.options[0]!.id
        const previous = allocations.get(id)
        return previous ? [[id, fclUnitWeightsFor(id, Math.min(row.quantity, previous.quantity))] as const] : []
      }))
      for (const line of rateLines.value.filter(line => line.detailId && line.costDetailType === 'Freight'))
        if (current.some(row => !groupIds.has(row.containerTypeId) &&
            (fclFreightLineMatchesAllocation(line, row) || (current.length === 1 && !line.costId))))
          explicitlyRemovedPersistedDetailIds.value.add(line.detailId!)
      form.equipmentSize = meta?.size ?? ''
      form.equipmentType = equipmentHasSizes.value ? meta!.kind! : primary.id
      form.equipmentId = primary.id
      form.equipmentQuantity = order[0]!.quantity
      form.freightCost = allocations.get(primary.id)?.freightCostAmount ?? 0
      form.freightSale = allocations.get(primary.id)?.freightSaleAmount ?? 0
      fclExtraContainers.value = order.slice(1).map(({ options: [item], quantity }) => {
        const previous = allocations.get(item!.id)
        return { key: extras.get(item!.id)?.key ?? crypto.randomUUID(), containerTypeId: item!.id, quantity,
          freightCostAmount: previous?.freightCostAmount ?? 0, freightSaleAmount: previous?.freightSaleAmount ?? 0, freightTouched: true }
      })
      fclUnitWeightsKg.value = draftWeights
      fclSelectedImportRateIds.value = Object.fromEntries(Object.entries(fclSelectedImportRateIds.value).filter(([id]) => groupIds.has(id)))
      selectedFclBundleKey.value = ''
      if (previousPrimary !== primary.id) form.selectedImportRateId = fclSelectedImportRateIds.value[primary.id] ?? ''
      form.manualRate = order.some(row => !fclSelectedImportRateIds.value[row.options[0]!.id])
      if (![...groupIds].some(id => allocations.has(id))) form.cargoWeightKg = 0
      return true
    }
    let queriedEquipmentContext = ''
    operationsRefreshFclFreight = async () => {
      const context = JSON.stringify([form.originId, form.destinationId, form.podId, form.loadDate,
        fclContainerAllocations.value.map(row => [row.containerTypeId, row.quantity])])
      if (context === queriedEquipmentContext) return
      await searchApprovedRates()
      const currentContext = JSON.stringify([form.originId, form.destinationId, form.podId, form.loadDate,
        fclContainerAllocations.value.map(row => [row.containerTypeId, row.quantity])])
      if (currentContext !== context) return
      const sources = { ...fclSelectedImportRateIds.value }
      // Fill only new equipment from an unambiguous approved rate matching
      // the existing provider and currency. Existing negotiated amounts stay.
      const original = props.operationsFieldDraft.find(row => row.fclEquipmentChange)?.fclEquipmentChange?.original ?? []
      for (const group of fclContainerAllocations.value) {
        const id = group.containerTypeId
        if (original.some(row => row.id.toLowerCase() === id.toLowerCase()) || sources[id] ||
            group.freightCostAmount !== 0 || group.freightSaleAmount !== 0) continue
        const exact = (fclRatesByContainer.value[id] ?? []).filter(rate =>
          rate.status === 'Approved' && rate.containerTypeId === id &&
          rate.carrierId === form.carrierId && rate.agentId === form.agentId && rate.currencyId === form.currencyId &&
          rate.totalSale != null && Number.isFinite(Number(rate.totalSale)) && Number.isFinite(Number(rate.freight)))
        if (exact.length !== 1) continue
        const rate = exact[0]!
        sources[id] = rate.id
        if (id === form.equipmentId) {
          form.freightCost = number(rate.freight)
          form.freightSale = number(rate.totalSale)
        } else {
          const extra = fclExtraContainers.value.find(row => row.containerTypeId === id)
          if (extra) {
            extra.freightCostAmount = number(rate.freight)
            extra.freightSaleAmount = number(rate.totalSale)
          }
        }
      }
      fclSelectedImportRateIds.value = sources
      if (!form.manualRate) form.selectedImportRateId = sources[form.equipmentId] ?? ''
      form.manualRate ||= fclContainerAllocations.value.some(row => !sources[row.containerTypeId])
      queriedEquipmentContext = context
      reconcileFclFreightLines()
    }
    operationsSyncFclLineCost = (line) => {
      if (shipmentModeForApi.value !== 'Fcl') return
      const groups = fclContainerAllocations.value
      const group = groups.find(row => fclFreightLineMatchesAllocation(line, row)) ??
        (groups.length === 1 && (!line.costId || line.key === 'freight') ? groups[0] : undefined)
      if (group?.containerTypeId === form.equipmentId) form.freightCost = line.costAmount
      else {
        const extra = fclExtraContainers.value.find(row => row.containerTypeId === group?.containerTypeId)
        if (extra) extra.freightCostAmount = line.costAmount
      }
    }
  }
  if (typeof quoteEditApplyDelta387 === 'function') refreshOperationsDraftCatalog = () => quoteEditApplyDeltaWithRecovery387(false, true)
  let lastOperationsProposal = ''
  let initialOperationsCostStepSet = false
  watch(() => [props.operationsReviewId, props.operationsMeasurementDraft, props.operationsCostOnly, props.operationsWeightDraft, props.operationsCostDraft, props.operationsExwDraft,
    props.operationsHasWeightChange, props.operationsExpectedCostChanges, props.operationsFieldDraft, props.operationsAdditionalCostDraft,
    props.operationsCargoDraft, props.operationsEquipmentWeightDraft, props.operationsChoiceFields,
    props.operationsLeaseValid, operationsDraftApplying.value, editingRate.value?.id,
    catalogs.containers.length, catalogs.incoterms.length, catalogs.services.length,
    loadingExistingRate.value, hydratingExistingRate.value, pricingDraftReady.value, pricingDraftRestoring.value] as const, async () => {
    if (!props.operationsReviewId || !editingRate.value || loadingExistingRate.value || hydratingExistingRate.value ||
        !pricingDraftReady.value || pricingDraftRestoring.value || operationsDraftApplying.value) return
    if (!props.operationsLeaseValid) return
    const revoked = undoRevokedOperationsChoices()
    if (!revoked && (
        (!props.operationsCostOnly && !props.operationsWeightDraft && !props.operationsCostDraft.length && !props.operationsExwDraft &&
          !props.operationsFieldDraft.length && !props.operationsAdditionalCostDraft.length && !props.operationsCargoDraft.length &&
          !props.operationsEquipmentWeightDraft.length && !props.operationsMeasurementDraft.length))) {
      lastOperationsProposal = ''
      return
    }
    const signature = JSON.stringify([props.operationsReviewId, props.operationsMeasurementDraft, props.operationsCostOnly, props.operationsWeightDraft, props.operationsCostDraft, props.operationsExwDraft, props.operationsFieldDraft, props.operationsAdditionalCostDraft, props.operationsCargoDraft, props.operationsEquipmentWeightDraft,
      props.operationsChoiceFields, catalogs.containers.length, catalogs.incoterms.length, catalogs.services.length])
    if (signature === lastOperationsProposal) return
    lastOperationsProposal = signature
    await applyOperationsCostDraft()
    if (props.operationsCostOnly && !initialOperationsCostStepSet) {
      initialOperationsCostStepSet = true
      step.value = 7
    }
  }, { immediate: true, flush: 'post' })
})
`

  code = once(code,
    'async function hydrateSellerRequestEdit() {',
    helpers + '\nasync function hydrateSellerRequestEdit() {',
    'modification helpers')
  code = once(code,
    '  if (props.sellerEditRequestId) await hydrateSellerRequestEdit()',
    '  if (props.sellerModificationRateId) await hydrateSellerModificationSource()\n  if (props.sellerEditRequestId) await hydrateSellerRequestEdit()',
    'seller source initialization')
  code = once(code,
    'const scope = props.sellerEditRequestId',
    "const scope = props.operationsReviewId\n    ? 'pricing:operations-review:' + props.operationsReviewId + ':' + props.rateId\n    : props.modificationRequestId\n    ? 'pricing:modify:' + props.modificationRequestId + ':' + props.rateId\n    : props.sellerModificationRateId\n      ? 'seller:modify:' + props.sellerModificationRateId\n      : props.sellerEditRequestId",
    'isolated draft')
  code = once(code,
    'async function saveOpenRequest() {',
    'async function saveOpenRequest() {\n  if (props.sellerModificationRateId) return submitSellerModification()',
    'seller save action')
  code = once(code,
    "{{ saving ? 'Guardando…' : sellerEditRequestId ? 'Guardar cambios' : 'Enviar solicitud a Pricing' }}",
    "{{ saving ? 'Guardando…' : sellerModificationRateId ? 'Solicitar modificación a Pricing' : sellerEditRequestId ? 'Guardar cambios' : 'Enviar solicitud a Pricing' }}",
    'seller save button')


  code = once(code,
    '    void loadHaciendaExchangeRate(false)\n    syncDeclaredCargoInsuranceOnEdit()',
    "    void loadHaciendaExchangeRate(false)\n    if (!(props.modificationRequestId && rateLines.value.some(line => line.costDetailType === 'Insurance')))\n      syncDeclaredCargoInsuranceOnEdit()",
    'preserve edited insurance on Screen 7 revisit')

  // Older browser drafts were saved with a single empty cargo placeholder.
  // Reject those drafts so they cannot overwrite the original LTL/LCL rows
  // just hydrated from Pricing when the amendment page opens.
  code = once(code,
    'async function restorePricingDraft() {\\n  if (!pricingDraftEnabled.value) return'.replace('\\n', '\n'),
    `async function restorePricingDraft() {
  if (!pricingDraftEnabled.value) return
  if (props.sellerModificationRateId && consolidatedCargoMode.value) {
    try {
      const raw = localStorage.getItem(pricingDraftStorageKey.value)
      if (raw) {
        const draft = JSON.parse(raw) as { consolidatedCargoLines?: ConsolidatedCargoLineUi[] }
        const stored = sellerModificationSource.value?.sellerContext?.consolidatedCargoLines ?? []
        const lines = draft.consolidatedCargoLines ?? []
        if (stored.length && (!lines.length || !lines.some(line =>
          Number(line.length) > 0 || Number(line.width) > 0
          || Number(line.height) > 0 || Number(line.weightKg) > 0))) {
          clearPricingDraft(false)
          return
        }
      }
    } catch {
      clearPricingDraft(false)
      return
    }
  }`,
    'discard incomplete legacy amendment drafts')

  // When updating an already-generated quote for a reserved modification,
  // stay in the wizard instead of redirecting to the rate list. The worker
  // must still complete the linked request from the comparison screen.
  code = once(code,
    '  if (props.rateId) await hydrateExistingRate()',
    `  if (automaticModificationReason.value) {
    // Both request origins already provide an auditable reason.
    updateReason.value = automaticModificationReason.value
    editReasonConfirmed.value = true
  }
  if (props.rateId) await hydrateExistingRate()
  if (props.modificationRequestId) {
    updateReason.value = automaticModificationReason.value
    editReasonConfirmed.value = true
    await nextTick()
    step.value = 5
    if (hasInternationalTransportService.value) await searchApprovedRates()
    step.value = 5
  } else if (props.operationsReviewId && editingRate.value) {
    updateReason.value = automaticModificationReason.value
    editReasonConfirmed.value = true
    if (step.value === 8 && !pricingDraftSavedAt.value) step.value = props.operationsCostOnly ? 7 : 5
  }`,
    'start modification at pricing handoff')

  code = once(code,
    'async function saveRate() {',
    `async function saveRate() {
  if (automaticModificationReason.value) updateReason.value = automaticModificationReason.value
  if (props.modificationRequestId) {
    syncSellerModificationInsurance()
  }
  if (props.modificationRequestId && !pricingModificationApplied.value) {
    toastStore.warning('Modificación pendiente de aplicar',
      'Primero cargue los datos solicitados por Ventas antes de guardar una nueva revisión.')
    return
  }`,
    'modification application required before saving')
  // The update-reason payload, manual gate and hydration watcher are produced
  // by the later requirements/parity transforms. Their seller-modification
  // variants are now authored in those plugins, not patched here during
  // Vite's early (enforce: pre) stage.

  code = once(code,
    "        emit('operations-revision-saved', { rateId, revisionNumber })",
    "        clearPricingDraft(true)\n        emit('operations-revision-saved', { rateId, revisionNumber })",
    'clear verified Operations revision draft')

  const saveRateStart = code.indexOf('async function saveRate() {')
  const savedRateNavigation = saveRateStart >= 0
    ? code.indexOf("    await router.replace({ name: 'pricing-rate-wizard', params: { rateId }, query: { mode: 'view' } })", saveRateStart) : -1
  if (savedRateNavigation < 0) throw new Error('[pricingSellerModificationWizard] Rate save navigation not found')
  const stayInRevision = `
    if (props.rateId && (props.modificationRequestId || new URLSearchParams(window.location.search).has('modificationRequestId'))) {
      if (props.modificationRequestId) {
        // The staged save already prepared this revision; explicit delivery remains
        // a separate user action. Do not create another revision.
        await hydrateExistingRate()
        step.value = 8
        return
      }
      // Legacy query-only modifications still require explicit preparation.
      // Saving the quote is not equivalent to closing the seller request.
      // The server requires explicit preparation of the exact persisted revision.
      const modificationId = props.modificationRequestId
        || new URLSearchParams(window.location.search).get('modificationRequestId')
      if (!modificationId) throw new Error('No se identificó la solicitud de modificación.')
      const savedRevision = await PricingService.getRate(rateId)
      const preparedRevisionNumber = await RateRequestLeaseService.prepareModification(
        modificationId, rateId, savedRevision.revisionNumber || 0)
      window.dispatchEvent(new CustomEvent('dhole:pricing:modification-prepared', {
        detail: { requestId: modificationId, preparedRevisionNumber },
      }))
      toastStore.success('Revisión guardada', 'Los cambios están listos. Envíe expresamente la revisión al vendedor para completar la solicitud.')
      await hydrateExistingRate()
      step.value = 8
      return
    }
`
  code = code.slice(0, savedRateNavigation) + stayInRevision + code.slice(savedRateNavigation)

  const comparisonPanel = `
    <PricingSellerHandoffPreview
      v-if="sellerModificationSource && props.sellerModificationRateId && !loadingExistingRate"
      :snapshot="{ form: {}, context: {}, sellerContext: {}, pickupLocations: [], documents: [],
        clientName: '', executiveName: '', originName: '', destinationName: '', poeName: '', podName: '', priority: '' }"
      equipment-label="" service-labels="" origin-label="" destination-label="" pod-label="" incoterm-label=""
      :is-land="false" :comparison-only="true" :comparison-draft="true"
      :comparison-rows="sellerModificationPreview.map((row, index) => ({ ...row, id: 'seller-draft-' + index }))"
      request-heading="Cambios de la solicitud de modificación"
      :request-reference="sellerModificationSource.reference + ' · REV ' + sellerModificationSource.revisionNumber"
      request-description="Compare la cotización original con los valores que está solicitando. El comparativo se actualiza mientras edita y no modifica la QUO vigente."
      title="Antes y después · solicitud de modificación"
      subtitle="Comparación en tiempo real · borrador de Ventas"
      comparison-unavailable="Todavía no hay diferencias en los campos comparados."
    />
    <section v-if="pricingModificationWorkItem || props.operationsReviewId" class="crystal-soft space-y-3 border border-amber-400/30 p-4 md:p-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-sm font-black">Preparar la modificación solicitada</p>
          <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
            {{ props.operationsReviewId ? 'El resumen completo de la solicitud de Operations y el comparativo original/solicitado están encima del wizard.' : pricingModificationChanges.length + ' diferencias de Ventas. El resumen completo de las pantallas 1–4 y el comparativo original/solicitado están encima del wizard.' }}
          </p>
        </div>
        <DhButton v-if="!props.operationsReviewId" variant="secondary" :disabled="pricingModificationApplied || !editingRate || loadingExistingRate" @click="applyPricingModification">
          {{ pricingModificationApplied ? 'Cambios cargados en borrador' : 'Cargar cambios solicitados y continuar en Pantalla 5' }}
        </DhButton>
      </div>
      <p class="text-xs text-amber-700 dark:text-amber-300">
        {{ props.operationsReviewId ? 'Cargar los valores no guarda ni envía la cotización. Los precios de venta existentes se conservan hasta que Pricing los modifique.' : 'Cargar los valores no guarda ni envía la cotización. Revise los cargos y guarde una nueva revisión antes de enviar al vendedor.' }}
      </p>
      <template v-if="props.operationsReviewId">
        <p v-if="!props.operationsEvidenceReady" role="status" class="text-xs font-semibold text-[var(--dh-text-muted)]">La comparación original todavía no está verificada. El guardado de la revisión permanece bloqueado.</p>
        <p v-if="operationsFieldPending.length || operationsExtraPending.length" role="status" class="text-xs font-semibold text-[var(--dh-text-muted)]">Pendientes de verificar: {{ [...operationsFieldPending, ...operationsExtraPending].join(', ') }}</p>
        <p v-if="props.operationsOtherChanges.length" class="text-xs text-[var(--dh-text-muted)]">
          Diferencias que requieren revisión de Operations: {{ props.operationsOtherChanges.join(', ') }}
        </p>
      </template>
    </section>
`
  code = once(code,
    '<section class="crystal-panel min-h-[470px] p-5 md:p-8"',
    comparisonPanel + '\n    <section class="crystal-panel min-h-[470px] p-5 md:p-8"',
    'comparison inside pricing wizard')
  return code
}

export function pricingSellerModificationWizard(): Plugin {
  return {
    name: 'dhole-pricing-seller-modification-wizard',
    enforce: 'pre',
    transform(source, id) {
      if (id.includes('?')) return null
      if (!id.replaceAll('\\', '/').endsWith(WIZARD_PATH)) return null
      return { code: patchWizard(source), map: null }
    },
  }
}
