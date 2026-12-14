type CatalogIdentity = { id: string; code: string; slug: string; label: string; value: string; isActive: boolean }
const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')
// Codes are more specific than display labels. A duplicate display name must
// never invalidate a unique saved catalog code or select an arbitrary location.
export function resolveOperationalCatalogIdentity(items: CatalogIdentity[], candidates: unknown[]): string | null {
  const values = candidates.map(normalize).filter(Boolean)
  const rows = items.filter(item => item.isActive)
  for (const fields of [['id'], ['code', 'slug'], ['label', 'value']] as const) {
    for (const value of values) {
      const matches = [...new Set(rows.filter(item => fields.some(field => normalize(item[field]) === value)).map(item => item.id))]
      if (matches.length === 1) return matches[0]!
      if (matches.length > 1 && fields[0] !== 'label') return null
    }
  }
  return null
}
