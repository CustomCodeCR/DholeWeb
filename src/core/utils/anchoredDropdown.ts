// Shared geometry for fixed, portaled search menus in the Dhole shell.
export function anchoredDropdownStyle(anchor: DOMRect, viewportWidth: number, viewportHeight: number, topbarBottom = 0): Record<string, string> | null {
  const top = Math.max(8, topbarBottom + 8)
  if (anchor.bottom <= top || anchor.top >= viewportHeight - 8 || anchor.width <= 0) return null
  const width = Math.min(anchor.width, Math.max(0, viewportWidth - 24))
  const left = Math.max(12, Math.min(anchor.left, viewportWidth - width - 12))
  const below = viewportHeight - anchor.bottom - 16
  const above = anchor.top - top - 8
  const openAbove = below < 280 && above > below
  return { left: `${left}px`, width: `${width}px`, maxHeight: `${Math.max(60, Math.min(288, openAbove ? above : below))}px`,
    ...(openAbove ? { bottom: `${viewportHeight - anchor.top + 8}px`, top: 'auto' } : { top: `${anchor.bottom + 8}px`, bottom: 'auto' }) }
}
