export type OriginField = { key: string; label: string; type: 'text' | 'date' | 'number' | 'flag' | 'unit' | 'currency' | 'catalog' | 'consolidationType' }
export type OriginEquipment = { containerNumber: string; sealNumber: string; equipmentLoadedDate: string; vehiclePlate?: string; weightValue?: string; weightUnit?: string; volumeValue?: string; volumeUnit?: string; packageCount?: string; packageType?: string; cargoDescription?: string; dangerousGoods?: string; overweight?: string }
export const originPartyRoles = [
  { key: 'shippers', role: 'shipper', label: 'Shipper (múltiple)' },
  { key: 'consignee', role: 'consignee', label: 'Consignatario' },
  { key: 'notify', role: 'notify', label: 'Notify' },
] as const
export type OriginPartyKey = typeof originPartyRoles[number]['key']
export type OriginDetailsDraft = { values: Record<string, string>; equipment: OriginEquipment[]; parties: Record<OriginPartyKey, string[]> }
export const emptyEquipment = (): OriginEquipment => ({ containerNumber: '', sealNumber: '', equipmentLoadedDate: '' })
const f = (key: string, label: string, type: OriginField['type'] = 'text'): OriginField => ({ key, label, type })
export function originFieldGroups(mode: string, gcf: boolean, us: boolean, pickup = true) {
  const base = baseOriginFieldGroups(mode, gcf, us)
  if (['LCL', 'LTL', 'FTL'].includes(mode)) {
    base.push({ title: 'Control de cutoffs', fields: [
      ...(['LCL', 'LTL'].includes(mode) ? [f('consolidationCutoffDate', 'Fecha límite del itinerario', 'date')] : []),
      f('cargoCutoffAt', 'Cutoff de recepción de carga (fecha, hora y zona)'),
      f('cutoffSiAt', 'Cutoff documental (fecha, hora y zona)'),
    ] })
  }
  if (!us || !base.length) return base
  const keys = new Set(base.flatMap(group => group.fields.map(field => field.key)))
  const extra = (fields: OriginField[]) => fields.filter(field => !keys.has(field.key))
  const road = ['FTL', 'LTL'].includes(mode)
  const maritime = ['FCL', 'LCL'].includes(mode)
  const air = ['AIR', 'AIRCONSOL'].includes(mode)
  const additions = [
    { title: 'USA · Pickup y entrega local', fields: pickup || road ? extra([
      ...(maritime ? [f('localPickupCarrier', 'Transportista terrestre local')] : []),
      f('pickupReference', 'Pickup reference'), f('plannedPickupDate', 'Fecha programada de pickup', 'date'),
      f('actualPickupDate', 'Fecha real de pickup', 'date'),
      f('estimatedLocalDeliveryDate', 'Entrega local estimada', 'date'),
      f('actualLocalDeliveryDate', 'Entrega local real', 'date'),
      f('localDeliveryReceiptReference', 'Referencia del comprobante de entrega'),
    ]) : [] },
    { title: 'USA · Seguimiento terrestre', fields: pickup || road ? extra([
      f('proNumber', 'PRO Number'), f('roadWaybillNumber', 'Número BOL terrestre'),
      f('tracking', 'Tracking'), f('pickupTrackingUpdatedDate', 'Última revisión de pickup', 'date'),
    ]) : [] },
    { title: 'USA · Recepción en bodega', fields: air ? extra([
      f('estimatedWarehouseEntryDate', 'Fecha tentativa de ingreso WHS', 'date'),
      f('warehouseEntryNumber', 'Número de ingreso WHS'), f('warehouseReceiptReference', 'Warehouse receipt'),
      f('warehouseReceivedPackageCount', 'Bultos recibidos', 'number'), f('warehouseReceptionNotes', 'Diferencias / daños'),
    ]) : [] },
  ]
  return [...base, ...additions.filter(group => group.fields.length)]
}

function baseOriginFieldGroups(mode: string, gcf: boolean, us: boolean) {
  if (mode === 'AIR' || mode === 'AIRCONSOL') return [
    { title: 'Preparación y reserva aérea', fields: [
      f('airlineId', 'Aerolínea', 'catalog'), f('cargoReadyDate', 'Fecha de carga lista', 'date'),
      f('bookingNumber', 'Número de reserva'), f('bookingConfirmedDate', 'Fecha de confirmación', 'date'), f('spaceConfirmed', 'Espacio confirmado', 'flag'),
    ] },
    { title: 'Recolección y recepción aérea', fields: [
      f('plannedPickupDate', 'Fecha programada de recolección', 'date'), f('actualPickupDate', 'Fecha real de recolección', 'date'),
      f('airPickupProvider', 'Proveedor de recolección (si aplica)'), f('airCargoReceivedDate', 'Fecha de recepción efectiva', 'date'),
      f('whs', 'WHS (si aplica)', 'catalog'), f('warehouseEntryDate', 'Fecha de ingreso a WHS', 'date'),
    ] },
    { title: 'Mercancía y dimensiones', fields: [
      f('packageCount', 'Cantidad de bultos', 'number'), f('volumeValue', 'Volumen real', 'number'), f('volumeUnit', 'Unidad de volumen', 'unit'),
      f('cargoLengthCm', 'Largo (cm)', 'number'), f('cargoWidthCm', 'Ancho (cm)', 'number'), f('cargoHeightCm', 'Alto (cm)', 'number'),
      f('cargoDescription', 'Descripción de carga'), f('dangerousGoods', 'Mercancía peligrosa', 'flag'), f('airRestrictions', 'Restricciones aéreas'), f('airDgAccepted', 'Aceptación de mercancía peligrosa', 'flag'),
    ] },
    { title: 'Peso cobrable aéreo', fields: [
      f('airVolumetricDivisor', 'Divisor del proveedor (cm³/kg)', 'number'), f('airChargeableWeightKg', 'Peso cobrable confirmado (kg)', 'number'), f('airWeightBasis', 'Condición tarifaria / evidencia'),
    ] },
    { title: 'Vuelo y conexiones', fields: [
      f('flight', 'Número de vuelo'), f('airConnectionAirport', 'Aeropuerto de conexión (si aplica)', 'catalog'), f('tracking', 'Referencia de tracking'),
    ] },
    { title: 'Cutoffs y entrega a terminal aérea', fields: [
      f('cutoffSiAt', 'Cutoff documental (fecha, hora y zona)'), f('airCargoCutoffAt', 'Cutoff de carga (fecha, hora y zona)'),
      f('terminalDeliveredAt', 'Entrega a terminal (fecha, hora y zona)'), f('airTerminalAccepted', 'Carga aceptada por terminal', 'flag'),
    ] },
    { title: 'Guías aéreas', fields: [f('hawb', 'Número HAWB'), f('mawb', 'Número MAWB'), ...(gcf ? [f('gcf', 'GCF')] : [])] },
  ]
  if (mode === 'FTL') return [
    { title: 'Conductor, equipo y aduanas previstas', fields: [
      f('driver', 'Conductor'), f('passport', 'Pasaporte'), f('driverLicense', 'Licencia'), f('driverNationality', 'Nacionalidad'),
      f('tractorPlate', 'Placa del cabezal'), f('trailerPlate', 'Placa del furgón'),
      f('exitCustoms', 'Aduana prevista de salida'), f('entryCustoms', 'Aduana prevista de ingreso'), f('carrierCode', 'Código de transportista'),
    ] },
    { title: 'Preparación y reserva terrestre', fields: [
      f('roadCarrier', 'Transportista SRM', 'catalog'), f('roadRouteConfirmed', 'Ruta, direcciones y conexiones verificadas', 'flag'), f('cargoReadyDate', 'Fecha de carga lista', 'date'), f('roadReservationReference', 'Referencia de reserva'),
      f('roadReservationConfirmedDate', 'Fecha de confirmación', 'date'), f('roadCapacityConfirmed', 'Capacidad confirmada por el proveedor', 'flag'),
    ] },
    { title: 'Recolección y cargue', fields: [
      f('plannedPickupDate', 'Fecha programada de recolección', 'date'), f('actualPickupDate', 'Fecha real de recolección', 'date'),
      f('estimatedLoadingDate', 'Fecha estimada de cargue', 'date'), f('actualLoadingDate', 'Fecha real de cargue', 'date'),
    ] },
    { title: 'Seguimiento terrestre', fields: [f('tracking', 'Referencia de tracking')] },
    { title: 'Referencias documentales terrestres', fields: [...(gcf ? [f('gcf', 'GCF')] : []), f('roadWaybillNumber', 'Número de conocimiento terrestre'), f('clientPoReference', 'PO (opcional)'), f('invoiceReference', 'Número de factura'), f('roadDocumentsSentDate', 'Fecha de envío de documentos e instrucciones', 'date'), f('roadExportConfirmedDate', 'Fecha de confirmación de gestión de exportación', 'date'), f('roadBorderDate', 'Fecha de coordinación documental fronteriza', 'date')] },
  ]
  if (mode === 'LTL') return [
    { title: 'Conductor, equipo y aduanas previstas', fields: [
      f('driver', 'Conductor'), f('passport', 'Pasaporte'), f('driverLicense', 'Licencia'), f('driverNationality', 'Nacionalidad'),
      f('tractorPlate', 'Placa del cabezal'), f('trailerPlate', 'Placa del furgón'),
      f('exitCustoms', 'Aduana prevista de salida'), f('entryCustoms', 'Aduana prevista de ingreso'), f('carrierCode', 'Código de transportista'),
    ] },
    { title: 'Preparación y reserva terrestre', fields: [
      f('roadCarrier', 'Transportista SRM', 'catalog'), f('roadRouteConfirmed', 'Ruta, direcciones y conexiones verificadas', 'flag'),
      f('roadItinerary', 'Ruta terrestre y conexiones'), f('cargoReadyDate', 'Fecha de carga lista', 'date'),
      f('roadReservationReference', 'Referencia de reserva'), f('roadReservationConfirmedDate', 'Fecha de confirmación de reserva', 'date'),
      f('roadCapacityConfirmed', 'Capacidad confirmada por el proveedor', 'flag'),
    ] },
    { title: 'Recolección LTL', fields: [f('plannedPickupDate', 'Fecha programada de recolección', 'date'), f('actualPickupDate', 'Fecha real de recolección', 'date'), f('actualLoadingDate', 'Fecha real de cargue', 'date')] },
    { title: 'Coordinación de bodega', fields: [
      f('whs', 'WHS operativo', 'catalog'), f('estimatedWarehouseEntryDate', 'Fecha tentativa de ingreso WHS', 'date'),
      f('warehouseEntryDate', 'Fecha real de ingreso WHS', 'date'), f('warehouseEntryNumber', 'Número de ingreso WHS'),
      f('warehouseReceiptReference', 'Referencia warehouse receipt'), f('warehouseReceivedPackageCount', 'Bultos recibidos en WHS', 'number'),
      f('warehouseReceptionNotes', 'Diferencias / incidencia de recepción'),
    ] },
    { title: 'Carga recibida y condiciones', fields: [
      f('packageCount', 'Cantidad de bultos', 'number'), f('volumeValue', 'Volumen real', 'number'), f('volumeUnit', 'Unidad de volumen', 'unit'),
      f('cargoDescription', 'Descripción de carga'), f('stackable', 'Estibable', 'flag'), f('imo', 'Mercancía peligrosa', 'flag'),
      f('imoClass', 'Clase de mercancía peligrosa'), f('unNumber', 'Número UN (4 dígitos)'),
    ] },
    { title: 'Consolidación LTL', fields: [
      f('consolidationType', 'Tipo de consolidado', 'consolidationType'), f('externalConsolidationReference', 'Número de consolidado externo'),
      f('actualConsolidationDate', 'Fecha real de consolidación', 'date'),
    ] },
    { title: 'Seguimiento terrestre', fields: [f('tracking', 'Referencia de tracking (opcional)'), f('roadBorderNotes', 'Incidencias de gestión fronteriza (opcional)')] },
    { title: 'Referencias documentales terrestres', fields: [...(gcf ? [f('gcf', 'GCF')] : []), f('roadWaybillNumber', 'Número de documento de transporte terrestre'), f('clientPoReference', 'PO (opcional)'), f('invoiceReference', 'Número de factura'), f('roadDocumentsSentDate', 'Fecha de envío de documentos e instrucciones', 'date'), f('roadExportConfirmedDate', 'Fecha de confirmación de gestión de exportación', 'date'), f('roadBorderDate', 'Fecha de coordinación documental fronteriza', 'date')] },
  ]
  if (mode === 'LCL') return [
    { title: 'Preparación LCL', fields: [f('cargoReadyDate', 'Fecha de carga lista', 'date')] },
    { title: 'Coordinación de bodega', fields: [
      f('whs', 'WHS operativo', 'catalog'), f('estimatedWarehouseEntryDate', 'Fecha tentativa de ingreso', 'date'),
      f('warehouseEntryDate', 'Fecha real de ingreso', 'date'), f('warehouseEntryNumber', 'Número de ingreso WHS'),
      f('warehouseReceiptReference', 'Referencia warehouse receipt'), f('warehouseReceivedPackageCount', 'Bultos recibidos en WHS', 'number'),
      f('warehouseReceptionNotes', 'Diferencias / incidencia de recepción'),
    ] },
    { title: 'Carga recibida y condiciones', fields: [
      f('packageCount', 'Cantidad de bultos', 'number'), f('volumeValue', 'Volumen real', 'number'), f('volumeUnit', 'Unidad de volumen', 'unit'),
      f('cargoDescription', 'Descripción de carga'), f('stackable', 'Estibable', 'flag'), f('overweight', 'Sobrepeso', 'flag'),
      f('imo', 'Carga IMO', 'flag'), f('imoClass', 'Clase IMO'), f('unNumber', 'Número UN (4 dígitos)'),
    ] },
    { title: 'Consolidación LCL', fields: [
      f('consolidationType', 'Tipo de consolidado', 'consolidationType'), f('externalConsolidationReference', 'Referencia del consolidado de terceros'),
      f('actualConsolidationDate', 'Fecha real de consolidación', 'date'),
      f('spaceConfirmed', 'Espacio confirmado', 'flag'),
    ] },
    { title: 'Buque y viaje', fields: [f('departureVessel', 'Barco de salida'), f('departureVoyage', 'Viaje de salida'), ...(us ? [f('tracking', 'Tracking / referencia de Estados Unidos')] : [])] },
    { title: 'Documentación LCL', fields: [
      f('hblNumber', 'Número HBL'), f('mblNumber', 'Número MBL'), ...(gcf ? [f('gcf', 'GCF')] : []),
      f('clientPoReference', 'PO (embarque)'), f('invoiceReference', 'Factura (embarque)'),
    ] },
  ]
  if (mode !== 'FCL') return []
  return [
    { title: 'Preparación y reserva', fields: [f('cargoReadyDate', 'Fecha de carga lista', 'date'), f('bookingRequestedDate', 'Fecha de solicitud de booking', 'date')] },
    { title: 'Documentación y seguimiento', fields: [
      f('hblNumber', 'Número HBL'), f('mblNumber', 'Número MBL'), f('departureVessel', 'Barco de salida'), f('departureVoyage', 'Viaje de salida'),
      ...(gcf ? [f('gcf', 'GCF')] : []), ...(us ? [f('tracking', 'Tracking / referencia de Estados Unidos')] : []),
    ] },
    { title: 'Control de cutoffs', fields: [
      f('cutoffSiAt', 'Cutoff SI (fecha, hora y zona)'), f('siSentAt', 'Envío SI (fecha, hora y zona)'),
      f('cutoffVgmAt', 'Cutoff VGM (fecha, hora y zona)'), f('vgmSentAt', 'Envío VGM (fecha, hora y zona)'),
      f('cutoffCyAt', 'Cutoff CY (fecha, hora y zona)'), f('terminalDeliveredAt', 'Entrega a terminal (fecha, hora y zona)'),
    ] },
    { title: 'Información real de mercancía', fields: [
      f('packageCount', 'Cantidad de bultos', 'number'), f('volumeValue', 'Volumen real', 'number'), f('volumeUnit', 'Unidad de volumen', 'unit'),
      f('cargoDescription', 'Descripción de carga'), f('imo', 'Carga IMO', 'flag'), f('overweight', 'Sobrepeso', 'flag'),
    ] },
    { title: 'Equipos y contenedores', fields: [f('estimatedLoadingDate', 'Fecha estimada de cargue', 'date')] },
  ]
}
export function openingEquipmentTypes(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || !raw.length) return null
  const types: string[] = []
  for (const row of raw) {
    const count = Number(row?.quantity)
    if (!Number.isInteger(count) || count < 1 || types.length + count > 100) return null
    const type = String(row?.equipmentName || row?.equipmentType || 'Equipo')
    for (let i = 0; i < count; i++) types.push(type)
  }
  return types
}
export function hydrateOriginDetails(raw: unknown, expectedCount?: number): OriginDetailsDraft {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const values: Record<string, string> = {}
  for (const [key, value] of Object.entries(source)) if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') values[key] = String(value)
  const equipment = Array.isArray(source.equipment) ? source.equipment.filter(row => row && typeof row === 'object').map(row => ({
    containerNumber: String(row.containerNumber ?? ''), sealNumber: String(row.sealNumber ?? ''), equipmentLoadedDate: String(row.equipmentLoadedDate ?? ''),
    ...Object.fromEntries(['vehiclePlate','weightValue','weightUnit','volumeValue','volumeUnit','packageCount','packageType','cargoDescription','dangerousGoods','overweight']
      .filter(key => Object.hasOwn(row, key)).map(key => [key, String(row[key] ?? '')])),
  })) : []
  const parties: OriginDetailsDraft['parties'] = {
    shippers: Array.isArray(source.shippers) ? source.shippers.filter((id): id is string => typeof id === 'string') : [],
    consignee: typeof source.consignee === 'string' && source.consignee ? [source.consignee] : [],
    notify: typeof source.notify === 'string' && source.notify ? [source.notify] : [],
  }
  // Never silently truncate legacy rows: mismatches require an explicit correction.
  if (expectedCount !== undefined && equipment.length < expectedCount)
    while (equipment.length < expectedCount) equipment.push(emptyEquipment())
  return { values, equipment, parties }
}
export function buildOriginDetailsPatch(current: OriginDetailsDraft, baseline: OriginDetailsDraft, fields: OriginField[], fcl: boolean, ftl = false): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  for (const field of fields) {
    const value = current.values[field.key] ?? ''
    if (value === (baseline.values[field.key] ?? '')) continue
    if (!value.trim()) patch[field.key] = null
    else if (['cutoffSiAt','siSentAt','cutoffVgmAt','vgmSentAt','cutoffCyAt','terminalDeliveredAt','airCargoCutoffAt','cargoCutoffAt'].includes(field.key)) {
      const instant = value.trim()
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,7})?)?(Z|[+-]\d{2}:\d{2})$/.test(instant) || !Number.isFinite(Date.parse(instant))) throw new Error('Indique fecha, hora y zona horaria: ' + field.label)
      patch[field.key] = instant
    } else if (field.type === 'number') {
      const n = Number(value)
      if (!Number.isFinite(n) || n < 0 || (['packageCount','warehouseReceivedPackageCount'].includes(field.key) && !Number.isInteger(n)) || (['cargoLengthCm','cargoWidthCm','cargoHeightCm','airVolumetricDivisor','airChargeableWeightKg'].includes(field.key) && n <= 0)) throw new Error('Valor inválido: ' + field.label)
      patch[field.key] = n
    } else if (field.type === 'flag') patch[field.key] = value === 'true'
    else {
      if (field.key === 'unNumber' && !/^\d{4}$/.test(value.trim())) throw new Error('Número UN inválido: indique 4 dígitos.')
      if (field.key === 'imoClass' && !/^(?:[1-9]|1\.[1-6]|2\.[1-3]|4\.[1-3]|5\.[12]|6\.[12])$/.test(value.trim())) throw new Error('Clase IMO inválida.')
      patch[field.key] = field.type === 'currency' ? value.trim().toUpperCase() : value.trim()
    }
  }
  if (fields.length) for (const { key } of originPartyRoles) {
    const next = [...current.parties[key]].sort()
    const previous = [...baseline.parties[key]].sort()
    if (JSON.stringify(next) === JSON.stringify(previous)) continue
    if (next.length > (key === 'shippers' ? 25 : 1) || new Set(next).size !== next.length) throw new Error('Selección de participantes inválida.')
    patch[key] = key === 'shippers' ? next : next[0] || null
  }
  if ((fcl || ftl) && JSON.stringify(current.equipment) !== JSON.stringify(baseline.equipment)) {
    const numbers = current.equipment.map(row => row.containerNumber.trim().toUpperCase()).filter(Boolean)
    if (current.equipment.length !== baseline.equipment.length || new Set(numbers).size !== numbers.length) throw new Error(ftl ? 'Registre referencias de furgón únicas.' : 'Registre números de contenedor únicos.')
    patch.equipment = current.equipment.map(row => {
      const common = { containerNumber: row.containerNumber.trim(), sealNumber: row.sealNumber.trim(), equipmentLoadedDate: row.equipmentLoadedDate }
      const measurementKeys = ['weightValue','weightUnit','volumeValue','volumeUnit','packageCount','cargoDescription']
      const keys = ftl ? [...measurementKeys,'vehiclePlate','dangerousGoods','overweight'] : [...measurementKeys,'packageType'].filter(key => row[key as keyof OriginEquipment] !== undefined)
      return { ...common, ...Object.fromEntries(keys.map(key => [key, String(row[key as keyof OriginEquipment] ?? '').trim()])) }
    })
  }
  return patch
}

// All tabs consume the same operational case. The nested legacy representation
// is only accepted as a read compatibility projection, never a separate draft store.
const aliases: Record<string, string> = { equipment: 'equipmentUnits', imo: 'isImo', whs: 'warehouseId', carrier: 'carrierId', roadCarrier: 'roadCarrierId', dangerousGoods: 'isImo' }
const sharedKeys = ['bookingRequestedDate','cutoffSiAt','siSentAt','cutoffVgmAt','vgmSentAt','cutoffCyAt','terminalDeliveredAt','cargoReadyDate','estimatedLoadingDate','warehouseEntryDate','estimatedWarehouseEntryDate','imo','overweight','stackable','hblNumber','mblNumber','departureVessel','departureVoyage','cargoDescription','warehouseEntryNumber','gcf','tracking','clientPoReference','invoiceReference','externalConsolidationReference','volumeUnit','cargoValueCurrency','packageCount','volumeValue','cargoValue','equipment','shippers','consignee','notify','whs','carrier','consolidationType','warehouseReceiptReference','warehouseReceivedPackageCount','warehouseReceptionNotes','consolidationCutoffDate','actualConsolidationDate','spaceConfirmed','cargoLengthCm','cargoWidthCm','cargoHeightCm','imoClass','unNumber','roadReservationReference','roadReservationConfirmedDate','roadCapacityConfirmed','plannedPickupDate','actualPickupDate','actualLoadingDate','roadWaybillNumber','cartaPorteReference','roadCarrier','roadRouteConfirmed','roadBorderDate','roadDocumentsSentDate','roadExportConfirmedDate','roadBorderNotes','roadItinerary','airlineId','airConnectionAirport','bookingNumber','bookingConfirmedDate','flight','hawb','mawb','dangerousGoods','airRestrictions','airDgAccepted','airVolumetricDivisor','airChargeableWeightKg','airWeightBasis','airCargoCutoffAt','airTerminalAccepted','airPickupProvider','airCargoReceivedDate','proNumber','pickupReference','estimatedLocalDeliveryDate','actualLocalDeliveryDate','localDeliveryReceiptReference','pickupTrackingUpdatedDate','cargoCutoffAt','localPickupCarrier','driver','passport','driverLicense','driverNationality','tractorPlate','trailerPlate','exitCustoms','entryCustoms','carrierCode']
export const canonicalCaseKeys = new Set([...sharedKeys.map(key => aliases[key] || key), 'pol','poe','pod','polCatalogId','poeCatalogId','podCatalogId','incoterm','incotermName','etm','eta','bookingNumber','bookingConfirmedDate','shippingOrderDate','actualWeightValue','actualWeightUnit','actualWeightKg','carrierReference','carrierName','roadCarrierReference','agentReference','agentName','agentId','shipmentType','transportType','whsName','consolidationId','consolidationNumber','consolidationReference','sharedItineraryId','sharedScheduleAppliedId','sharedScheduleAppliedVersion','airline','crmAccountId','clientName','crmDivisionId','crmDivisionName','customerChangeBaseline'])
export function sharedOperationalCase(raw: Record<string, unknown>): Record<string, unknown> {
  const result = { ...raw }
  const legacy = raw.originDetails
  if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
    for (const key of sharedKeys) if (Object.hasOwn(legacy, key)) result[aliases[key] || key] = (legacy as Record<string, unknown>)[key]
  }
  delete result.originDetails
  return result
}
export function hydrateSharedOriginDetails(data: Record<string, unknown>, expectedCount?: number) {
  const source = Object.fromEntries(sharedKeys.filter(key => Object.hasOwn(data, aliases[key] || key)).map(key => [key, data[aliases[key] || key]]))
  return hydrateOriginDetails(source, expectedCount)
}

// Legacy routes can have a saved label but no catalog ID. Retain that value until explicitly changed.
export function originRouteSeed(data: Record<string, unknown>, labels: Record<'pol' | 'poe' | 'pod' | 'incoterm', string>) {
  const selected = (key: 'pol' | 'poe' | 'pod') => String(data[key + 'CatalogId'] ?? '').trim() || (labels[key].trim() ? 'saved:' + key : '')
  return { pol: selected('pol'), poe: selected('poe'), pod: selected('pod'),
    incoterm: labels.incoterm.match(/\b(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)\b/i)?.[0]?.toUpperCase() || '' }
}

export const originTransportOptions = [{value:'MARITIME',label:'Marítimo'},{value:'AIR',label:'Aéreo'},{value:'ROAD',label:'Terrestre'},{value:'MULTIMODAL',label:'Multimodal'}]
export function originShipmentOptions(transport: string) {
  const codes = transport === 'MARITIME' ? ['FCL','LCL'] : transport === 'AIR' ? ['AIR'] : transport === 'ROAD' ? ['FTL','LTL'] : transport === 'MULTIMODAL' ? ['FCL','LCL','FTL','LTL'] : []
  const labels: Record<string,string> = {FCL:'FCL · Contenedor completo',LCL:'LCL · Consolidado',AIR:'Carga aérea',FTL:'FTL · Furgón completo',LTL:'LTL · Consolidado'}
  return codes.map(value => ({value,label:labels[value] || value}))
}
export function originTransportCode(value: unknown, shipment: unknown) {
  const key = String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase()
  if (['MARITIME','MARITIMO','SEA','OCEAN'].includes(key)) return 'MARITIME'
  if (['AIR','AEREO'].includes(key)) return 'AIR'
  if (['ROAD','LAND','TERRESTRE'].includes(key)) return 'ROAD'
  if (key === 'MULTIMODAL') return key
  const mode = String(shipment ?? '').trim().toUpperCase()
  return ['FTL','LTL'].includes(mode) ? 'ROAD' : ['AIR','AIRCONSOL'].includes(mode) ? 'AIR' : mode === 'MULTIMODAL' ? 'MULTIMODAL' : ['FCL','LCL'].includes(mode) ? 'MARITIME' : ''
}
export function originShipmentSeed(data: Record<string,unknown>, modality: string) {
  const mode = String(data.shipmentType || modality).trim().toUpperCase()
  const transportType = originTransportCode(data.transportType, mode)
  const shipmentType = transportType === 'AIR' && ['AIR','AIRCONSOL','LCL'].includes(mode) ? 'AIR' : mode
  const provider = (key: 'carrier'|'agent') => String(data[key+'Id'] ?? '').trim() || (String(data[key+'Reference'] ?? '').trim() ? 'saved:'+key : '')
  return { shipmentType, transportType, carrier:provider('carrier'), agent:provider('agent') }
}

/** Carrier selection is operational only for full containers or own LCL. */
export function originCarrierApplicable(route: { transportType: string; shipmentType: string }, consolidationType?: string) {
  return ['MARITIME','MULTIMODAL'].includes(route.transportType) && (route.shipmentType === 'FCL' || (route.shipmentType === 'LCL' && consolidationType === 'OWN'))
}
export function rebaseOriginFields<T extends object>(server: T, submitted: T, current: T): T {
  const merged = { ...server }
  for (const key of Object.keys(current) as (keyof T)[])
    if (JSON.stringify(current[key]) !== JSON.stringify(submitted[key])) merged[key] = current[key]
  return merged
}
export function originFieldsConflict<T extends object>(server: T, base: T, draft: T): boolean {
  return (Object.keys(draft) as (keyof T)[]).some(key => {
    const current = JSON.stringify(draft[key])
    const previous = JSON.stringify(base[key])
    const latest = JSON.stringify(server[key])
    return current !== previous && latest !== previous && latest !== current
  })
}
export function originVolumeEquivalence(raw: string, unit: string) {
  const amount = Number(raw)
  if (!raw?.trim() || !Number.isFinite(amount) || amount < 0 || !['CBM','CFT'].includes(unit)) return null
  const cbm = unit === 'CFT' ? amount * 0.028316846592 : amount
  return { cbm, cft: cbm / 0.028316846592 }
}
/** Match date-only and explicitly offset server timestamp precision. */
export function originTransitPreview(etd: string, eta: string): { state: 'PENDING' | 'INVALID' | 'CALCULATED'; days?: number; calendar?: boolean } {
  if (!etd || !eta) return { state: 'PENDING' }
  const date = /^\d{4}-\d{2}-\d{2}$/
  const instant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,7})?)?(?:Z|[+-]\d{2}:\d{2})$/
  const calendar = date.test(etd) && date.test(eta)
  if (!calendar && !(instant.test(etd) && instant.test(eta))) return { state: 'INVALID' }
  const a = Date.parse(etd), b = Date.parse(eta)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return { state: 'INVALID' }
  if (calendar && (new Date(a).toISOString().slice(0,10) !== etd || new Date(b).toISOString().slice(0,10) !== eta)) return { state: 'INVALID' }
  return { state: 'CALCULATED', days: (b-a)/86400000, calendar }
}

// Keep the selected origin wall clock and UTC offset separate in the UI.
// Never convert a saved foreign-port cutoff to the operator's browser timezone.
export const originInstantFields = ['cutoffSiAt','siSentAt','cutoffVgmAt','vgmSentAt','cutoffCyAt','terminalDeliveredAt','airCargoCutoffAt','cargoCutoffAt']
export const originInstantLocal = (value: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) ? value.slice(0,16) : ''
export function originInstantOffset(value: string): string {
  const saved = value.match(/(Z|[+-]\d{2}:\d{2})$/)?.[1]
  if (saved) return saved === 'Z' ? '+00:00' : saved
  const minutes = -new Date().getTimezoneOffset()
  return (minutes < 0 ? '-' : '+') + String(Math.floor(Math.abs(minutes)/60)).padStart(2,'0') + ':' + String(Math.abs(minutes)%60).padStart(2,'0')
}
export function originInstantWithLocal(previous: string, local: string): string {
  return local ? local + originInstantOffset(previous) : ''
}
export function originInstantWithOffset(previous: string, offset: string): string {
  // Preserve any seconds/fraction from existing records when only the offset changes.
  return originInstantLocal(previous) ? previous.replace(/(Z|[+-]\d{2}:\d{2})$/, '') + offset : ''
}
export function originInstantOffsetOptions(value: string) {
  const offsets = Array.from({ length: 105 }, (_, index) => {
    const minutes = -720 + index * 15
    return (minutes < 0 ? '-' : '+') + String(Math.floor(Math.abs(minutes)/60)).padStart(2,'0') + ':' + String(Math.abs(minutes)%60).padStart(2,'0')
  })
  const selected = originInstantOffset(value)
  if (!offsets.includes(selected)) offsets.push(selected)
  return offsets.map(offset => ({ label: 'UTC' + offset, value: offset }))
}

// FCL operational screen uses a single Costa Rica clock (UTC-06:00 year round).
// Convert persisted instants for display; do not change an unchanged legacy value.
export function originCutoffLocal(value: string): string {
  if (!value || !/(Z|[+-]\d{2}:\d{2})$/.test(value)) return ''
  const instant = Date.parse(value)
  return Number.isFinite(instant) ? new Date(instant - 6 * 3600000).toISOString().slice(0,16) : ''
}
export function originCutoffValue(previous: string, local: string): string {
  if (!local) return ''
  return local === originCutoffLocal(previous) ? previous : local + '-06:00'
}

/** Estimates never replace case-specific facts. */
export function originLclPricingDefaults(row: { booking?: string | null; etd?: string | null; carrierId?: string | null } | undefined, current: { bookingNumber: string; etd: string; carrier: string }, activeCarrierIds: string[]) {
  const date = String(row?.etd ?? '').slice(0,10)
  return { bookingNumber: current.bookingNumber || row?.booking?.trim() || '', etd: current.etd || (/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ''), carrier: current.carrier || (row?.carrierId && activeCarrierIds.includes(row.carrierId) ? row.carrierId : '') }
}
export function originLclPricingDimensions(lines: unknown) {
  if (!Array.isArray(lines)) return []
  return lines.flatMap(line => {
    if (!line || typeof line !== 'object') return []
    const lengthCm = Number(line.lengthCm), widthCm = Number(line.widthCm), heightCm = Number(line.heightCm)
    return [lengthCm,widthCm,heightCm].every(n => Number.isFinite(n) && n > 0) ? [{lengthCm,widthCm,heightCm}] : []
  })
}

/** One shared Origin layout, independent of modality and assigned team. Only the
 * field definitions select which operational cards exist. Keep classes literal for Tailwind. */
export function originLayoutGroup(group: string) {
  const titles: Record<string, string> = {
    'Consolidación LCL': 'Control de consolidación', 'Consolidación LTL': 'Control de consolidación',
    'Coordinación de bodega': 'Recepción de mercancía en WHS',
    'Carga recibida y condiciones': 'Información real de mercancía', 'Mercancía y dimensiones': 'Información real de mercancía',
    'Documentación LCL': 'Documentación y seguimiento', 'Referencias documentales terrestres': 'Documentación y seguimiento',
    'Guías aéreas': 'Documentación y seguimiento',
    'Preparación y reserva terrestre': 'Preparación y reserva', 'Preparación y reserva aérea': 'Preparación y reserva',
  }
  const positions: Record<string, string> = {
    'Consolidación LCL': 'order-[83] 2xl:col-span-2', 'Consolidación LTL': 'order-[83] 2xl:col-span-2',
    'Preparación y reserva terrestre': 'order-[10] 2xl:col-span-2', 'Preparación y reserva aérea': 'order-[10] 2xl:col-span-2',
    'Preparación y reserva': 'order-[10] 2xl:col-span-2', 'Preparación LCL': 'order-[10] 2xl:col-span-2',
    'Conductor, equipo y aduanas previstas': 'order-[16] 2xl:col-span-2',
    'Vuelo y conexiones': 'order-[61] 2xl:col-span-2', 'Buque y viaje': 'order-[61] 2xl:col-span-2',
    'Control de cutoffs': 'order-[50] 2xl:col-span-2', 'Cutoffs y entrega a terminal aérea': 'order-[50] 2xl:col-span-2',
    'Coordinación de bodega': 'order-[12] 2xl:col-span-2', 'USA · Recepción en bodega': 'order-[13] 2xl:col-span-2',
    'Recolección y cargue': 'order-[11] 2xl:col-span-2', 'Recolección LTL': 'order-[11] 2xl:col-span-2', 'Recolección y recepción aérea': 'order-[11] 2xl:col-span-2',
    'USA · Pickup y entrega local': 'order-[14] 2xl:col-span-2', 'USA · Seguimiento terrestre': 'order-[62] 2xl:col-span-2',
    'Seguimiento terrestre': 'order-[62] 2xl:col-span-2', 'Equipos y contenedores': 'order-[15] 2xl:col-span-2',
    'Información real de mercancía': 'order-[14] 2xl:col-span-2', 'Carga recibida y condiciones': 'order-[14] 2xl:col-span-2',
    'Mercancía y dimensiones': 'order-[14] 2xl:col-span-2', 'Peso cobrable aéreo': 'order-[15] 2xl:col-span-2',
    'Documentación y seguimiento': 'order-[80] 2xl:col-span-2', 'Documentación LCL': 'order-[80] 2xl:col-span-2',
    'Referencias documentales terrestres': 'order-[80] 2xl:col-span-2', 'Guías aéreas': 'order-[80] 2xl:col-span-2',
  }
  return { title: titles[group] || group,
    cardClass: 'min-w-0 space-y-2 [&>header]:mb-3 ' + (positions[group] || 'order-[50] 2xl:col-span-2'),
    fieldClass: ['Control de cutoffs','Cutoffs y entrega a terminal aérea'].includes(group) ? '' : 'lg:grid-cols-3' }
}

/** A single FTL unit represents the shipment; inherit its known opening description only when blank. */
export function seedSingleFtlCargoDescription(draft: OriginDetailsDraft): void {
  const description = draft.values.cargoDescription?.trim()
  const unit = draft.equipment.length === 1 ? draft.equipment[0] : undefined
  if (description && unit && !unit.cargoDescription?.trim()) unit.cargoDescription = description
}

// Shared package vocabulary used in Opening and physical FCL Origin rows.
export const packageTypeOptions = [
  { label: 'Cajas', value: 'Cajas' }, { label: 'Pallets / tarimas', value: 'Pallets' },
  { label: 'Bultos', value: 'Bultos' }, { label: 'Sacos', value: 'Sacos' },
  { label: 'Fardos', value: 'Fardos' }, { label: 'Rollos', value: 'Rollos' },
  { label: 'Tambores', value: 'Tambores' }, { label: 'Piezas', value: 'Piezas' },
  { label: 'Granel', value: 'Granel' }, { label: 'Otros', value: 'Otros' },
]
export function packageTypeChoices(value?: string) {
  return value && !packageTypeOptions.some(x => x.value === value)
    ? [...packageTypeOptions, { label: value + ' (registrado)', value }]
    : packageTypeOptions
}
