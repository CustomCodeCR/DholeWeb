type CostLine = { detailId?: string | null; costId?: string | null; name: string }
type SavedCostLine = { id: string; costId?: string | null; catalogStatus?: string | null }
type CatalogCost = { id: string; isActive?: boolean }

export type CostValidationIssue = {
  code: string
  costId?: string | null
  extraDetailId?: string | null
  name: string
  index: number
  field: string
  message: string
}

export function historicalCostBadge(line: CostLine, saved: readonly SavedCostLine[],
  catalog: readonly CatalogCost[] | null, applicable: readonly CatalogCost[] | null): string {
  if (!line.costId || !line.detailId) return ''
  const persisted = saved.find(d => d.id === line.detailId && d.costId === line.costId)
  if (!persisted) return ''
  if (persisted.catalogStatus === 'Deleted') return 'Eliminado del catálogo'
  if (persisted.catalogStatus === 'Inactive') return 'Inactivo en catálogo'
  if (persisted.catalogStatus === 'Missing') return 'No disponible en catálogo'
  if (!catalog) return 'Costo histórico'
  const master = catalog.find(c => c.id === line.costId)
  if (!master) return 'No disponible en catálogo activo'
  if (master.isActive === false) return 'Inactivo en catálogo'
  if (applicable && !applicable.some(c => c.id === line.costId)) return 'No aplicable al contexto actual'
  return 'Costo histórico'
}

export function readCostValidationIssues(error: unknown): CostValidationIssue[] {
  if (!error || typeof error !== 'object') return []
  const data = (error as { data?: unknown }).data
  if (!data || typeof data !== 'object') return []
  const issues = (data as { costErrors?: unknown }).costErrors
  return Array.isArray(issues) ? issues.filter((item): item is CostValidationIssue =>
    Boolean(item) && typeof item.message === 'string' && typeof item.code === 'string') : []
}

export function costIssuesForLine(line: CostLine, issues: readonly CostValidationIssue[]): string[] {
  return issues.filter(issue => issue.extraDetailId
    ? issue.extraDetailId === line.detailId && (!issue.costId || issue.costId === line.costId)
    : issue.costId ? issue.costId === line.costId && issue.name === line.name : issue.name === line.name)
    .map(issue => issue.message)
}
