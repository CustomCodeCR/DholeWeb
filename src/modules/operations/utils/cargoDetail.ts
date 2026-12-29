import type { CargoMeasurementOverrides } from '@/shared/types/cargoMeasurements'

// API model mirrors the Operations-owned phase 1 contract. Server results remain authoritative.
export type CargoMeasurement = { value: number; unit: string; isTotal: boolean }
export type CargoDimensions = {
  length: number | null
  width: number | null
  height: number | null
  unit: string | null
}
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
  chargeableVolumeCbm?: number | null
}
export type CargoEquipmentFields = {
  id: string
  position: number
  number: string | null
  catalogId?: string | null
  type?: string | null
  seal?: string | null
  loadedDate?: string | null
  vehiclePlate?: string | null
  imo?: boolean | null
  overweight?: boolean | null
  historical?: Record<string, unknown> | null
  size?: string | null
  cargoReconciled?: boolean
  trailerRegistration?: string | null
}
export type PhysicalCargoTotals = {
  packages: number | null
  grossKg: number | null
  volumeCbm: number | null
}
export type CargoEquipment = {
  equipment: CargoEquipmentFields
  totals: CargoTotals
  physical?: PhysicalCargoTotals
}
export type CargoSnapshot = {
  version: number
  modality: string
  airFactor: number
  lines: CargoCalculatedLine[]
  equipment: CargoEquipment[]
  totals: CargoTotals | null
  physicalTotals?: PhysicalCargoTotals | null
  measurements?: CargoMeasurementOverrides | null
  totalsSource: 'LEGACY' | 'DETAIL'
  legacyTotals: Record<string, unknown>
  canEdit: boolean
  canConfirm: boolean
  teams: { id: string; name: string }[]
  confirmedAtUtc: string | null
  confirmedBy: string | null
}
export type CargoEdit = {
  stage?: 'COORDINACION_ORIGEN' | 'DOCUMENTACION' | 'APERTURAS'

  expectedVersion: number
  teamId: string | null
  lines: CargoLine[]
  confirm: boolean
  measurements?: CargoMeasurementOverrides
  equipment?: Omit<
    CargoEquipmentFields,
    'position' | 'type' | 'historical' | 'size' | 'cargoReconciled'
  >[]
}
export const fullCargo = (mode: string) => mode === 'FCL' || mode === 'FTL'
export const consolidatedCargo = (mode: string) =>
  ['LCL', 'LTL', 'AIRCONSOL'].includes(mode.toUpperCase())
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
  if (
    line.volume == null &&
    d &&
    d.unit &&
    d.length != null &&
    d.width != null &&
    d.height != null
  ) {
    const f = metres[d.unit as keyof typeof metres]
    if (f && [d.length, d.width, d.height].every((n) => Number.isFinite(n) && n > 0)) {
      volumeUnitCbm = d.length * d.width * d.height * f ** 3
      volumeCbm = volumeUnitCbm * line.quantity
    }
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
// Keep confirmation rules independent of optional dimensions; show actual blockers.
export function cargoConfirmationIssues(snapshot: CargoSnapshot): string[] {
  const issues: string[] = []
  if (!snapshot.lines.length) issues.push('Registre al menos una mercancía.')
  if (
    fullCargo(snapshot.modality) &&
    snapshot.equipment.some(
      (e) => !snapshot.lines.some((row) => row.line.equipmentId === e.equipment.id),
    )
  )
    issues.push('Registre mercancías para cada equipo.')
  snapshot.lines.forEach((row, i) => {
    const missing: string[] = []
    if (!row.line.packageTypeId) missing.push('tipo de bulto')
    if (!row.line.commercialDescription?.trim()) missing.push('descripción')
    if (row.grossKg == null) missing.push('peso bruto')
    if (row.volumeCbm == null) missing.push('volumen')
    if (!fullCargo(snapshot.modality) && row.line.stackable == null) missing.push('estibable')
    if (missing.length) issues.push('Mercancía ' + (i + 1) + ': falta ' + missing.join(', ') + '.')
  })
  return issues
}
export function cargoComplete(snapshot: CargoSnapshot) {
  return cargoConfirmationIssues(snapshot).length === 0
}

// A pre-IDTRA opening draft is a preview only. The Operations create command
// validates every line and remaps the draft equipment slots atomically.
export type InitialCargoDraft = { topology: string; equipmentIds: string[]; lines: CargoLine[] }
export function openingCargoTopology(
  modality: string,
  equipment: { equipmentType: string; equipmentCatalogId?: string; quantity: number }[],
) {
  if (!['FCL', 'FTL', 'LCL', 'LTL', 'AIR'].includes(modality)) return null
  if (!fullCargo(modality)) return { key: modality, count: 0 }
  if (
    !equipment.length ||
    equipment.some(
      (e) =>
        !e.equipmentType.trim() || !Number.isInteger(Number(e.quantity)) || Number(e.quantity) < 1,
    )
  )
    return null
  const count = equipment.reduce((sum, e) => sum + Number(e.quantity), 0)
  if (count > 100) return null
  return {
    key: JSON.stringify([
      modality,
      equipment.map((e) => [e.equipmentCatalogId || e.equipmentType, Number(e.quantity)]),
    ]),
    count,
  }
}
function previewTotals(rows: CargoCalculatedLine[], modality: string, factor: number): CargoTotals {
  const sum = (key: 'grossKg' | 'grossLb' | 'netKg' | 'netLb' | 'volumeCbm' | 'volumeCft') =>
    rows.length && rows.every((r) => r[key] != null)
      ? rows.reduce((acc, r) => acc + r[key]!, 0)
      : null
  const grossKg = sum('grossKg'),
    volumeCbm = sum('volumeCbm')
  const volumetricKg = modality === 'AIR' && volumeCbm != null ? (volumeCbm * 1e6) / factor : null
  const stackKnown = rows.length > 0 && rows.every((r) => r.line.stackable != null)
  const packagesByType: Record<string, number> = {}
  for (const row of rows) {
    if (row.line.packageCode)
      packagesByType[row.line.packageCode] =
        (packagesByType[row.line.packageCode] || 0) + row.line.quantity
  }
  return {
    packages: rows.reduce((n, r) => n + r.line.quantity, 0),
    grossKg,
    grossLb: sum('grossLb'),
    netKg: sum('netKg'),
    netLb: sum('netLb'),
    volumeCbm,
    volumeCft: sum('volumeCft'),
    stackable: stackKnown
      ? rows.filter((r) => r.line.stackable).reduce((n, r) => n + r.line.quantity, 0)
      : null,
    nonStackable: stackKnown
      ? rows.filter((r) => !r.line.stackable).reduce((n, r) => n + r.line.quantity, 0)
      : null,
    packagesByType,
    volumetricKg,
    chargeableKg: volumetricKg != null && grossKg != null ? Math.max(volumetricKg, grossKg) : null,
  }
}
// Mirror the Operations cargo billing projection while a modal draft is open.
export function previewCargoMeasurements(
  snapshot: CargoSnapshot,
  overrides: CargoMeasurementOverrides,
) {
  const { lines, modality, airFactor, legacyTotals } = snapshot
  const raw = previewTotals(lines, modality, airFactor)
  const legacy = (key: string) => (Number(legacyTotals[key]) > 0 ? Number(legacyTotals[key]) : null)
  const physicalVolumeCbm = lines.length
    ? raw.volumeCbm
    : (overrides.physicalVolumeCbm ?? legacy('volumeCbm'))
  const physicalWeightKg = lines.length
    ? raw.grossKg
    : (overrides.physicalWeightKg ?? legacy('grossKg'))
  const air = modality === 'AIR'
  let reservedExtra = 0
  if (!air && raw.volumeCbm != null) {
    for (const row of lines) {
      const size = row.line.size
      const cm =
        size?.height && size.unit
          ? size.height * (metres[size.unit as keyof typeof metres] ?? 0) * 100
          : 0
      if (cm > 0 && (row.line.stackable === false || cm >= 177.8))
        reservedExtra += row.volumeCbm! * (Math.max(cm, 266) / cm - 1)
    }
  }
  const volumetricKg =
    air && physicalVolumeCbm != null ? (physicalVolumeCbm * 1e6) / airFactor : null
  const chargeableWeightKg =
    overrides.chargeableWeightKg ??
    (air
      ? volumetricKg != null && physicalWeightKg != null
        ? Math.max(volumetricKg, physicalWeightKg)
        : null
      : physicalWeightKg)
  const weightVolume =
    chargeableWeightKg == null ? null : chargeableWeightKg / (modality === 'LTL' ? 330 : 500)
  const reservedVolume = physicalVolumeCbm == null ? null : physicalVolumeCbm + reservedExtra
  const chargeableVolumeCbm =
    overrides.chargeableVolumeCbm ??
    (air
      ? physicalVolumeCbm
      : reservedVolume == null
        ? weightVolume
        : weightVolume == null
          ? reservedVolume
          : Math.max(reservedVolume, weightVolume))
  return { physicalVolumeCbm, physicalWeightKg, chargeableWeightKg, chargeableVolumeCbm }
}

export function openingCargoSnapshot(
  draft: InitialCargoDraft,
  modality: string,
  factor: number,
  version: number,
): CargoSnapshot {
  const lines = draft.lines.map((line) => previewCargo(line))
  return {
    version,
    modality,
    airFactor: factor,
    lines,
    equipment: draft.equipmentIds.map((id, position) => ({
      equipment: { id, position, number: null },
      totals: previewTotals(
        lines.filter((r) => r.line.equipmentId === id),
        modality,
        factor,
      ),
    })),
    totals: lines.length ? previewTotals(lines, modality, factor) : null,
    totalsSource: 'DETAIL',
    legacyTotals: {},
    canEdit: true,
    canConfirm: false,
    teams: [],
    confirmedAtUtc: null,
    confirmedBy: null,
  }
}

export function physicalEquipmentCargo(
  equipment: CargoEquipmentFields,
  totals: CargoTotals,
  hasLines: boolean,
): PhysicalCargoTotals {
  if (hasLines)
    return { packages: totals.packages, grossKg: totals.grossKg, volumeCbm: totals.volumeCbm }
  if (equipment.cargoReconciled) return { packages: 0, grossKg: null, volumeCbm: null }
  const h = equipment.historical
  const packages = h?.packageCount == null || h.packageCount === '' ? null : Number(h.packageCount)
  const amount = (key: string, unitKey: string, factors: Record<string, number>) => {
    const value = h?.[key],
      unit = h?.[unitKey]
    if (value == null || value === '' || typeof unit !== 'string' || !factors[unit]) return null
    const n = Number(value)
    return Number.isFinite(n) && n >= 0 && n <= 1e12 ? n * factors[unit]! : null
  }
  return {
    packages: packages != null && Number.isSafeInteger(packages) && packages >= 0 ? packages : null,
    grossKg: amount('weightValue', 'weightUnit', kgFactor),
    volumeCbm: amount('volumeValue', 'volumeUnit', volumeFactor),
  }
}

// Recalculate a temporary snapshot without changing the persisted revision.
export function previewCargoSnapshot(base: CargoSnapshot, lines: CargoLine[]): CargoSnapshot {
  const full = fullCargo(base.modality)
  const rows = lines.map((line) => previewCargo(line))
  const changed = JSON.stringify(base.lines.map((row) => row.line)) !== JSON.stringify(lines)
  const equipment = base.equipment.map((e) => {
    const group = rows.filter((r) => r.line.equipmentId === e.equipment.id)
    const alreadyDetailed = base.lines.some((r) => r.line.equipmentId === e.equipment.id)
    const unit =
      full && (alreadyDetailed || group.length > 0)
        ? { ...e.equipment, cargoReconciled: true }
        : e.equipment
    const totals = previewTotals(group, base.modality, base.airFactor)
    return {
      equipment: unit,
      totals,
      physical: physicalEquipmentCargo(unit, totals, group.length > 0),
    }
  })
  const physical = equipment.map((e) => e.physical)
  const sum = (key: keyof PhysicalCargoTotals) =>
    physical.length && physical.every((row) => row[key] != null)
      ? physical.reduce((total, row) => total + row[key]!, 0)
      : null
  return {
    ...base,
    lines: rows,
    equipment,
    physicalTotals:
      full &&
      (base.physicalTotals ||
        rows.length ||
        base.lines.length ||
        physical.some((row) => Object.values(row).some((value) => value != null)))
        ? { packages: sum('packages'), grossKg: sum('grossKg'), volumeCbm: sum('volumeCbm') }
        : null,
    totals: rows.length ? previewTotals(rows, base.modality, base.airFactor) : null,
    totalsSource: rows.length ? 'DETAIL' : 'LEGACY',
    confirmedAtUtc: changed ? null : base.confirmedAtUtc,
    confirmedBy: changed ? null : base.confirmedBy,
  }
}
