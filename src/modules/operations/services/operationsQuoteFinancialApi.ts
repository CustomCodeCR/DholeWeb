import { fetchClient } from '@/core/api/fetchConfig'
import type { OperationsCommercialConditions } from './operationsApi'

export interface QuoteFinancialAmounts {
  currency: string
  cost: number
  sale: number
  tax: number
  total: number
  utility: number
  margin: number
}

export interface QuoteFinancialLine {
  id: string
  name: string
  supplier: string | null
  chargeBasis: string
  quantity: number
  notes: string | null
  unitCost: number
  unitSale: number
  totals: QuoteFinancialAmounts
}

export interface QuoteFinancialDetail {
  caseId: string
  caseVersion: number
  quoteId: string
  optionId: string
  revision: number
  quoNumber: string | null
  rateCode: string
  exchangeRate: number | null
  marginPercentage: number
  conditions?: OperationsCommercialConditions
  summary: QuoteFinancialAmounts
  currencies: QuoteFinancialAmounts[]
  categories: { category: string; lines: QuoteFinancialLine[]; totals: QuoteFinancialAmounts[] }[]
}

export function getQuoteFinancialDetail(caseId: string, caseVersion: number, signal: AbortSignal) {
  return fetchClient<QuoteFinancialDetail>(
    '/api/pricing/operations-quotes/financial-detail/' + encodeURIComponent(caseId) + '?' +
      new URLSearchParams({ caseVersion: String(caseVersion) }),
    { method: 'GET', signal },
  )
}
