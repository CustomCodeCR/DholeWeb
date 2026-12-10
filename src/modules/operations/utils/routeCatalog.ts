import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'

export type RouteTerminal = 'CY' | 'SD' | 'APT'
export function routeTerminalType(item: CatalogItemSelectDto, fallback: RouteTerminal): RouteTerminal {
  let configured = ''
  try { configured = String(JSON.parse(item.metadataJson || '{}')?.terminalType || '').trim().toUpperCase() }
  catch { /* Legacy catalog items use the code or group fallback. */ }
  if (configured === 'CY' || configured === 'SD' || configured === 'APT') return configured
  const code = String(item.code || '').trim().toUpperCase()
  for (const terminal of ['CY', 'SD', 'APT'] as const)
    if (code.split('_').includes(terminal)) return terminal
  return fallback
}

export function routeOptions(items: CatalogItemSelectDto[], terminal: RouteTerminal) {
  return items.filter(item => item.isActive && routeTerminalType(item, 'CY') === terminal)
    .map(item => ({ value: item.id, label: String(item.label || item.value || item.code).trim(),
      searchText: [item.label, item.code, item.value, item.slug].filter(Boolean).join(' ') }))
}
export function resolveRouteId(items: CatalogItemSelectDto[], terminal: RouteTerminal, saved?: string | null) {
  const normalize = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase()
  const target = normalize(saved)
  if (!target) return ''
  const matches = items.filter(item => item.isActive && routeTerminalType(item, 'CY') === terminal &&
    [item.id, item.label, item.value, item.code].some(value => normalize(value) === target))
  return matches.length === 1 ? matches[0]!.id : ''
}
