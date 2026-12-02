type EquipmentCatalogItem = { id: string; name: string; value: string; code: string }

export function resolveRequestEquipmentLabel(
  candidates: readonly unknown[],
  catalogs: readonly EquipmentCatalogItem[],
): string {
  const isUuid = (value: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  const label = (value: unknown) => typeof value === 'string' ? value.trim() : ''
  const values = candidates.map(label).filter(Boolean)
  for (const value of values) {
    if (!isUuid(value)) return value
    const item = catalogs.find(row => row.id.toLowerCase() === value.toLowerCase())
    const resolved = [item?.value, item?.name, item?.code].map(label).find(text => text && !isUuid(text))
    if (resolved) return resolved
  }
  return 'Sin definir'
}
