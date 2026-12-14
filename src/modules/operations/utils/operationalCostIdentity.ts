/** Keep current operational identity authoritative. Never choose an ambiguous label. */
export function identityText(value: unknown): string { return typeof value === 'string' ? value.trim() : '' }
export function catalogIdentityKey(value: unknown): string {
  return identityText(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '')
}
export function validCatalogId(value: unknown): string {
  const id = identityText(value)
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) &&
    id !== '00000000-0000-0000-0000-000000000000' ? id : ''
}
export interface QuotedCatalogIdentity { id?: unknown; code?: unknown; name?: unknown }
export function quotedCatalogId(current: unknown[], quote: QuotedCatalogIdentity): string {
  const id = validCatalogId(quote.id)
  if (!id) return ''
  const values = current.map(identityText).filter(value => value && !/^saved:/i.test(value))
  const direct = values.map(validCatalogId).find(Boolean)
  if (direct) return direct.toLowerCase() === id.toLowerCase() ? id : ''
  if (!values.length) return id
  const code = identityText(quote.code), name = identityText(quote.name)
  const aliases = [code, name, code + ' ' + name, name + ' ' + code].map(catalogIdentityKey).filter(Boolean)
  return values.every(value => aliases.includes(catalogIdentityKey(value))) ? id : ''
}
interface CatalogIdentityItem { id: string; code: string; label: string; value: string; slug: string; isActive: boolean }
export function uniqueCatalogIdentity(items: CatalogIdentityItem[], candidates: unknown[]): string {
  for (const candidate of candidates) {
    const key = catalogIdentityKey(candidate)
    if (!key) continue
    const active = items.filter(item => item.isActive && validCatalogId(item.id))
    const codes = active.filter(item => [item.code, item.slug].some(value => catalogIdentityKey(value) === key))
    if (codes.length === 1) return codes[0]!.id
    if (codes.length > 1) continue
    const labels = active.filter(item => [item.label, item.value, item.code + ' ' + item.label, item.code + ' ' + item.value]
      .some(value => catalogIdentityKey(value) === key))
    if (labels.length === 1) return labels[0]!.id
  }
  return ''
}
