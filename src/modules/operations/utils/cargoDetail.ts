// API model mirrors the Operations-owned phase 1 contract. Server results remain authoritative.
export type CargoMeasurement = { value: number; unit: string; isTotal: boolean }
export type CargoDimensions = { length: number; width: number; height: number; unit: string }
export type CargoLine = {
  id: string
  equipmentId: string | null
  cabysCode: string | null
  cabysDescription: string | null
  commercialDescription: string | null
  packageTypeId: string | null
  packageCode: string | null
  packageName: string | null
  quantity: number
  gross: CargoMeasurement | null
  net: CargoMeasurement | null
  volume: CargoMeasurement | null
  size: CargoDimensions | null
  stackable: boolean | null
}
export type CargoCalculatedLine = {
  line: CargoLine
  grossUnitKg: number | null
  grossKg: number | null
  grossUnitLb: number | null
  grossLb: number | null
  netUnitKg: number | null
  netKg: number | null
  netUnitLb: number | null
  netLb: number | null
  volumeUnitCbm: number | null
  volumeCbm: number | null
  volumeUnitCft: number | null
  volumeCft: number | null
}
export type CargoTotals = {
  packages: number
  grossKg: number | null
  grossLb: number | null
  netKg: number | null
  netLb: number | null
  volumeCbm: number | null
  volumeCft: number | null
  stackable: number | null
  nonStackable: number | null
  packagesByType: Record<string, number>
  volumetricKg: number | null
  chargeableKg: number | null
}
export type CargoEquipment = {
  equipment: { id: string; position: number; number: string | null }
  totals: CargoTotals
}
export type CargoSnapshot = {
  version: number
  modality: string
  airFactor: number
  lines: CargoCalculatedLine[]
  equipment: CargoEquipment[]
  totals: CargoTotals | null
  totalsSource: 'LEGACY' | 'DETAIL'
  legacyTotals: Record<string, unknown>
  canEdit: boolean
  canConfirm: boolean
  teams: { id: string; name: string }[]
  confirmedAtUtc: string | null
  confirmedBy: string | null
}
export type CargoEdit = {
  expectedVersion: number
  teamId: string | null
  lines: CargoLine[]
  confirm: boolean
}
export const fullCargo = (mode: string) => mode === 'FCL' || mode === 'FTL'
const kgFactor = { KG: 1, LB: 0.45359237 }
const volumeFactor = { CBM: 1, CFT: 0.028316846592 }
const metres = { M: 1, CM: 0.01, MM: 0.001, IN: 0.0254, FT: 0.3048 }
function measure(m: CargoMeasurement | null, quantity: number, factors: Record<string, number>) {
  if (!m || !Number.isFinite(m.value) || m.value < 0 || !factors[m.unit] || quantity <= 0)
    return [null, null] as const
  const value = m.value * factors[m.unit]!
  return m.isTotal ? ([value / quantity, value] as const) : ([value, value * quantity] as const)
}
const convert = (n: number | null, factor: number) => (n == null ? null : n / factor)
export function previewCargo(line: CargoLine): CargoCalculatedLine {
  const [grossUnitKg, grossKg] = measure(line.gross, line.quantity, kgFactor)
  const [netUnitKg, netKg] = measure(line.net, line.quantity, kgFactor)
  let [volumeUnitCbm, volumeCbm] = measure(line.volume, line.quantity, volumeFactor)
  const d = line.size
  if (d) {
    const f = metres[d.unit as keyof typeof metres]
    volumeUnitCbm =
      f && [d.length, d.width, d.height].every((n) => Number.isFinite(n) && n > 0)
        ? d.length * d.width * d.height * f ** 3
        : null
    volumeCbm = volumeUnitCbm == null ? null : volumeUnitCbm * line.quantity
  }
  return {
    line,
    grossUnitKg,
    grossKg,
    netUnitKg,
    netKg,
    volumeUnitCbm,
    volumeCbm,
    grossUnitLb: convert(grossUnitKg, kgFactor.LB),
    grossLb: convert(grossKg, kgFactor.LB),
    netUnitLb: convert(netUnitKg, kgFactor.LB),
    netLb: convert(netKg, kgFactor.LB),
    volumeUnitCft: convert(volumeUnitCbm, volumeFactor.CFT),
    volumeCft: convert(volumeCbm, volumeFactor.CFT),
  }
}
export function moveCargoLine(lines: CargoLine[], id: string, equipmentId: string | null) {
  return lines.map((line) => (line.id === id ? { ...line, equipmentId } : line))
}
export function reorderCargoLine(lines: CargoLine[], id: string, direction: -1 | 1) {
  const copy = [...lines]
  const index = copy.findIndex((line) => line.id === id)
  const line = copy[index]
  if (!line) return copy
  for (let i = index + direction; i >= 0 && i < copy.length; i += direction) {
    const other = copy[i]!
    if (other.equipmentId !== line.equipmentId) continue
    copy[i] = line
    copy[index] = other
    break
  }
  return copy
}
export function upsertCargoLine(lines: CargoLine[], line: CargoLine) {
  return lines.some((row) => row.id === line.id)
    ? lines.map((row) => (row.id === line.id ? line : row))
    : [...lines, line]
}
export function cargoComplete(snapshot: CargoSnapshot) {
  return (
    snapshot.lines.length > 0 &&
    (!fullCargo(snapshot.modality) ||
      snapshot.equipment.every((e) =>
        snapshot.lines.some((row) => row.line.equipmentId === e.equipment.id),
      )) &&
    snapshot.lines.every(
      (row) =>
        !!row.line.packageTypeId &&
        !!row.line.commercialDescription?.trim() &&
        row.grossKg != null &&
        row.netKg != null &&
        row.volumeCbm != null &&
        (fullCargo(snapshot.modality) || (row.line.size != null && row.line.stackable != null)),
    )
  )
}
