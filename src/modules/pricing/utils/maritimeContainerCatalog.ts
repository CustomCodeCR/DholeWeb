import { isSpecialMaritimeEquipment } from './specialMaritimeEquipment.ts'

type EquipmentRow = { id: string; code?: string | null; slug?: string | null; name?: string | null; value?: string | null; metadataJson?: string | null }
const kinds = {
  DV: ['dry-van', 'dry', 'gp', 'general-purpose', 'std', 'standard'],
  HC: ['high-cube', 'hq', 'highcube'],
  OT: ['open-top', 'opentop'],
  OS: ['open-side', 'openside'],
  TK: ['tank', 'tnk', 'iso-tank', 'isotank'],
  FR: ['flat-rack', 'flatrack'],
  NOR: ['nor', 'non-operating-reefer'],
} as const
const compact = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')

export function maritimeSizeCode(...values: unknown[]): string {
  for (const value of values) {
    const match = compact(value).match(/^(20|40|45|48)(?:FT|FEET|PIES|FOOT)?$/)
    if (match?.[1]) return match[1]
  }
  return ''
}

export function maritimeKindCode(...values: unknown[]): string {
  for (const value of values) {
    const token = compact(value)
    for (const [code, aliases] of Object.entries(kinds)) {
      if (token === code || aliases.some(alias => compact(alias) === token)) return code
    }
  }
  return ''
}

export function maritimeContainerDimensions(row: EquipmentRow | null | undefined) {
  if (!row || isSpecialMaritimeEquipment(row)) return null
  let meta: Record<string, unknown> = {}
  try { meta = JSON.parse(row.metadataJson || '{}') || {} } catch { /* legacy catalog */ }
  let size = maritimeSizeCode(meta.size)
  let kindCode = maritimeKindCode(meta.kindCode, meta.kind)
  // A legacy migration may omit kindCode; use the actual stored code/name/slug
  // rather than requiring a complete metadata object or creating synthetic IDs.
  for (const value of [row.code, row.value, row.slug, row.name]) {
    const match = compact(value).match(/^(20|40|45|48)(?:FT|FEET|PIES|FOOT)?([A-Z]+)$/)
    if (!match) continue
    const code = maritimeKindCode(match[2])
    if (!code) continue
    size ||= match[1] ?? ''
    kindCode ||= code
    break
  }
  if (!size || !kindCode) return null
  return { size, kindCode, kind: kinds[kindCode as keyof typeof kinds][0] }
}

export function maritimeEquipmentForSize<T extends EquipmentRow>(rows: readonly T[], size: string): T[] {
  return rows.filter(row => maritimeContainerDimensions(row)?.size === size)
}

export function mergeMaritimeCatalogRows<T extends {id: string; isActive?: boolean | null}>(...groups: readonly T[][]): T[] {
  const seen = new Set<string>()
  return groups.flat().filter(row => {
    if (row.isActive === false || seen.has(row.id)) return false
    seen.add(row.id)
    return true
  })
}
