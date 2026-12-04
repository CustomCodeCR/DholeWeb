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

// The request context contains the complete allocation, while the legacy
// form.equipmentQuantity describes only the primary equipment.
export function resolveRequestFclAllocation(
  context: Record<string, unknown> | undefined,
  form: Record<string, unknown> | undefined,
  catalogs: readonly EquipmentCatalogItem[] = [],
): { label: string; quantity: number }[] {
  for (const candidate of [context?.containers, form?.fclContainers]) {
    if (!Array.isArray(candidate) || !candidate.length) continue
    const rows: { label: string; quantity: number }[] = []
    for (const entry of candidate) {
      if (!entry || typeof entry !== 'object') continue
      const quantity = Number(entry.quantity)
      if (!Number.isSafeInteger(quantity) || quantity <= 0) continue
      const label = resolveRequestEquipmentLabel(
        [entry.containerTypeCode, entry.containerTypeName, entry.containerTypeId],
        catalogs,
      )
      rows.push({ label, quantity })
    }
    // Do not combine duplicate snapshots or invent a distribution from the total.
    if (rows.length === candidate.length) return rows
  }
  return []
}
