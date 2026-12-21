import type { RateDto } from '@/core/interfaces/pricing'

export type CommercialSortKey = 'quote' | 'client' | 'route' | 'sale' | 'validity' | 'status'
type Sort = { key: CommercialSortKey; direction: 'asc' | 'desc' }
const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0

// Seller endpoint is a permission-filtered unpaged snapshot. Sort the entire
// authorized result before slicing (never sort just the currently visible page).
export function orderCommercialRates(rows: RateDto[], categories: string[], manual?: Sort): RateDto[] {
  const category = categories.length === 1 ? categories[0] ?? '' : ''
  const descending = manual ? manual.direction === 'desc' : !['PendingApproval', 'PendingReapproval'].includes(category)
  function value(row: RateDto): string | number {
    if (manual) {
      switch (manual.key) {
        case 'quote': return row.groupQuoteNumber || row.quoNumber || row.rateCode
        case 'client': return row.clientName || ''
        case 'route': return row.polName || ''
        case 'sale': return Number(row.totalSaleUsd ?? row.totalSaleAmount ?? 0)
        case 'validity': return date(row.validTo)
        case 'status': return row.status || ''
      }
    }
    const created = date(row.createdAtUtc)
    switch (category) {
      case 'PendingApproval':
      case 'QUOVinculada': return date(row.commercialStatusChangedAtUtc) || created
      case 'PendingReapproval': return date(row.reapprovalRequestedAtUtc) || created
      case 'Sent': return date(row.sentAtUtc) || created
      case 'Expired': return date(row.validTo)
      case 'AcceptedByClient': return date(row.acceptedAtUtc) || created
      case 'RejectedByClient':
      case 'Cancelled': return date(row.closedAtUtc) || created
      default: return created
    }
  }
  return [...rows].sort((a, b) => {
    const av = value(a), bv = value(b)
    const cmp = av < bv ? -1 : av > bv ? 1 : 0
    return (descending ? -cmp : cmp) || a.id.localeCompare(b.id)
  })
}
