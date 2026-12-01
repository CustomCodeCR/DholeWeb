export type OriginField = { key: string; label: string; type: 'text' | 'date' | 'number' | 'flag' | 'unit' | 'currency' }
export type OriginEquipment = { containerNumber: string; sealNumber: string; equipmentLoadedDate: string }
export type OriginDetailsDraft = { values: Record<string, string>; equipment: OriginEquipment[] }
export const emptyEquipment = (): OriginEquipment => ({ containerNumber: '', sealNumber: '', equipmentLoadedDate: '' })
const f = (key: string, label: string, type: OriginField['type'] = 'text'): OriginField => ({ key, label, type })
export function originFieldGroups(mode: string, gcf: boolean, us: boolean) {
  if (mode !== 'FCL' && mode !== 'LCL') return []
  return [
    { title: 'Documentación y seguimiento', fields: [
      f('cargoReadyDate', 'Fecha de carga lista', 'date'), f('hblNumber', 'Número HBL'), f('mblNumber', 'Número MBL'),
      f('departureVessel', 'Barco de salida'), f('departureVoyage', 'Viaje de salida'),
      ...(gcf ? [f('gcf', 'GCF')] : []), ...(us ? [f('tracking', 'Tracking / referencia de Estados Unidos')] : []),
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
      ] },
    ]),
  ]
}
export function hydrateOriginDetails(raw: unknown): OriginDetailsDraft {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const values: Record<string, string> = {}
  for (const [key, value] of Object.entries(source)) if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') values[key] = String(value)
  const equipment = Array.isArray(source.equipment) ? source.equipment.filter(row => row && typeof row === 'object').map(row => ({
    containerNumber: String(row.containerNumber ?? ''), sealNumber: String(row.sealNumber ?? ''), equipmentLoadedDate: String(row.equipmentLoadedDate ?? ''),
  })) : []
  return { values, equipment }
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
  if (fcl && JSON.stringify(current.equipment) !== JSON.stringify(baseline.equipment)) {
    const numbers = current.equipment.map(row => row.containerNumber.trim().toUpperCase())
    if (numbers.some(n => !n) || new Set(numbers).size !== numbers.length) throw new Error('Registre números de contenedor únicos.')
    patch.equipment = current.equipment.map(row => ({ ...row, containerNumber: row.containerNumber.trim(), sealNumber: row.sealNumber.trim() }))
  }
  return patch
}
