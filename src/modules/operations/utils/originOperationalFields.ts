export type OriginField = { key: string; label: string; type: 'text' | 'date' | 'number' | 'flag' | 'unit' | 'currency' | 'catalog' | 'consolidationType' }
export type OriginEquipment = { containerNumber: string; sealNumber: string; equipmentLoadedDate: string }
export const originPartyRoles = [
  { key: 'shippers', role: 'shipper', label: 'Shipper (múltiple)' },
  { key: 'consignee', role: 'consignee', label: 'Consignatario' },
  { key: 'notify', role: 'notify', label: 'Notify' },
] as const
export type OriginPartyKey = typeof originPartyRoles[number]['key']
export type OriginDetailsDraft = { values: Record<string, string>; equipment: OriginEquipment[]; parties: Record<OriginPartyKey, string[]> }
export const emptyEquipment = (): OriginEquipment => ({ containerNumber: '', sealNumber: '', equipmentLoadedDate: '' })
const f = (key: string, label: string, type: OriginField['type'] = 'text'): OriginField => ({ key, label, type })
export function originFieldGroups(mode: string, gcf: boolean, us: boolean) {
  if (mode !== 'FCL' && mode !== 'LCL') return []
  return [
    { title: 'Documentación y seguimiento', fields: [
      f('cargoReadyDate', 'Fecha de carga lista', 'date'), f('hblNumber', 'Número HBL'), f('mblNumber', 'Número MBL'),
      f('departureVessel', 'Barco de salida'), f('departureVoyage', 'Viaje de salida'),
      ...(gcf ? [f('gcf', 'GCF')] : []), ...(us ? [f('tracking', 'Tracking / referencia de Estados Unidos'), f('carrier', 'Naviera operativa', 'catalog')] : []),
      ...(mode === 'LCL' ? [f('clientPoReference', 'PO (embarque)'), f('invoiceReference', 'Factura (embarque)')] : []),
    ] },
    { title: 'Información real de mercancía', fields: [
      f('packageCount', 'Cantidad de bultos', 'number'), f('volumeValue', 'Volumen real', 'number'),
      f('volumeUnit', 'Unidad de volumen', 'unit'), f('cargoDescription', 'Descripción de carga'),
      f('imo', 'Carga IMO', 'flag'), f('overweight', 'Sobrepeso', 'flag'),
      ...(mode === 'LCL' ? [f('stackable', 'Estibable', 'flag'), f('cargoValue', 'Valor de la carga', 'number'), f('cargoValueCurrency', 'Moneda del valor', 'currency')] : []),
    ] },
    ...(mode === 'FCL' ? [{ title: 'Equipos y contenedores', fields: [f('estimatedLoadingDate', 'Fecha estimada de cargue', 'date')] }] : [
      { title: 'Almacén y consolidación', fields: [
        f('warehouseEntryNumber', 'Número de ingreso WHS'), f('warehouseEntryDate', 'Fecha de ingreso WHS', 'date'),
        f('estimatedWarehouseEntryDate', 'Fecha tentativa de ingreso', 'date'),
        f('whs', 'WHS operativo', 'catalog'), f('consolidationType', 'Tipo de consolidado', 'consolidationType'),
        f('externalConsolidationReference', 'Número / referencia del consolidado de terceros'),
      ] },
    ]),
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
export function buildOriginDetailsPatch(current: OriginDetailsDraft, baseline: OriginDetailsDraft, fields: OriginField[], fcl: boolean): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  for (const field of fields) {
    const value = current.values[field.key] ?? ''
    if (value === (baseline.values[field.key] ?? '')) continue
    if (!value.trim()) patch[field.key] = null
    else if (field.type === 'number') {
      const n = Number(value)
      if (!Number.isFinite(n) || n < 0 || (field.key === 'packageCount' && !Number.isInteger(n))) throw new Error('Valor inválido: ' + field.label)
      patch[field.key] = n
    } else if (field.type === 'flag') patch[field.key] = value === 'true'
    else patch[field.key] = field.type === 'currency' ? value.trim().toUpperCase() : value.trim()
  }
  if (fields.length) for (const { key } of originPartyRoles) {
    const next = [...current.parties[key]].sort()
    const previous = [...baseline.parties[key]].sort()
    if (JSON.stringify(next) === JSON.stringify(previous)) continue
    if (next.length > (key === 'shippers' ? 25 : 1) || new Set(next).size !== next.length) throw new Error('Selección de participantes inválida.')
    patch[key] = key === 'shippers' ? next : next[0] || null
  }
  if (fcl && JSON.stringify(current.equipment) !== JSON.stringify(baseline.equipment)) {
    const numbers = current.equipment.map(row => row.containerNumber.trim().toUpperCase()).filter(Boolean)
    if (current.equipment.length !== baseline.equipment.length || new Set(numbers).size !== numbers.length) throw new Error('Registre números de contenedor únicos.')
    patch.equipment = current.equipment.map(row => ({ ...row, containerNumber: row.containerNumber.trim(), sealNumber: row.sealNumber.trim() }))
  }
  return patch
}
