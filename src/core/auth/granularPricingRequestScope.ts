import { PRICING_SCOPES } from '@/core/auth/scopes'
import { ApiError } from '@/core/api/apiErrorHandler'

const granularPricingRequestRoutes: ReadonlyArray<readonly [string, RegExp, string]> = [
  ['GET', /^\/api\/pricing\/costs\/export\.xlsx\/?$/, PRICING_SCOPES.granularCostNews.exportCosts],
  ['GET', /^\/api\/pricing\/costs\/[0-9a-fA-F-]{36}\/?$/, PRICING_SCOPES.granularCostNews.viewCostDetail],
  ['GET', /^\/api\/pricing\/costs\/[0-9a-fA-F-]{36}\/route-ports\/?$/, PRICING_SCOPES.granularCostNews.viewRoutePorts],
  ['PUT', /^\/api\/pricing\/costs\/[0-9a-fA-F-]{36}\/route-ports\/?$/, PRICING_SCOPES.granularCostNews.editRoutePorts],
  ['GET', /^\/api\/pricing\/costs\/payees\/?$/, PRICING_SCOPES.granularCostNews.viewPayees],
  ['GET', /^\/api\/pricing\/costs\/[0-9a-fA-F-]{36}\/payee\/?$/, PRICING_SCOPES.granularCostNews.viewPayee],
  ['PUT', /^\/api\/pricing\/costs\/[0-9a-fA-F-]{36}\/payee\/?$/, PRICING_SCOPES.granularCostNews.editPayee],
  ['POST', /^\/api\/pricing\/logistics-news\/?$/, PRICING_SCOPES.granularCostNews.createNews],
  ['POST', /^\/api\/pricing\/logistics-news\/[0-9a-fA-F-]{36}\/reprocess\/?$/, PRICING_SCOPES.granularCostNews.reprocessNews],
  ['PUT', /^\/api\/pricing\/logistics-news\/[0-9a-fA-F-]{36}\/active\/?$/, PRICING_SCOPES.granularCostNews.setNewsActive],
  ['GET', /^\/api\/pricing\/rate-comparisons\/?$/, PRICING_SCOPES.rateComparisons.view],
  ['GET', /^\/api\/pricing\/rate-comparisons\/[0-9a-fA-F-]{36}\/?$/, PRICING_SCOPES.rateComparisons.viewDetail],
  ['POST', /^\/api\/pricing\/rate-comparisons\/[0-9a-fA-F-]{36}\/create-rate\/?$/, PRICING_SCOPES.rateComparisons.createRate],
  ['POST', /^\/api\/pricing\/rate-comparisons\/[0-9a-fA-F-]{36}\/dismiss\/?$/, PRICING_SCOPES.rateComparisons.dismiss],
  ['POST', /^\/api\/pricing\/market-benchmark\/calculate\/?$/, PRICING_SCOPES.marketBenchmark.calculate],
  ['POST', /^\/api\/pricing\/market-benchmark\/coverage\/?$/, PRICING_SCOPES.marketBenchmark.coverage],
  ['GET', /^\/api\/pricing\/rates\/[0-9a-fA-F-]{36}\/market-benchmark\/?$/, PRICING_SCOPES.marketBenchmark.view],
  ['POST', /^\/api\/pricing\/rates\/[0-9a-fA-F-]{36}\/auto-pricing\/calculate\/?$/, PRICING_SCOPES.autoPricing.calculate],
  ['POST', /^\/api\/pricing\/rates\/[0-9a-fA-F-]{36}\/auto-pricing\/recalculate\/?$/, PRICING_SCOPES.autoPricing.recalculate],
  ['GET', /^\/api\/pricing\/rates\/[0-9a-fA-F-]{36}\/auto-pricing\/?$/, PRICING_SCOPES.autoPricing.view],
  ['POST', /^\/api\/pricing\/rates\/[0-9a-fA-F-]{36}\/auto-pricing\/apply\/?$/, PRICING_SCOPES.autoPricing.apply],
  ['POST', /^\/api\/pricing\/rates\/[0-9a-fA-F-]{36}\/auto-pricing\/override\/?$/, PRICING_SCOPES.autoPricing.override],
  ['POST', /^\/api\/pricing\/rates\/[0-9a-fA-F-]{36}\/auto-pricing\/approve\/?$/, PRICING_SCOPES.autoPricing.approve],
  ['GET', /^\/api\/pricing\/seller-visibility\/me\/?$/, PRICING_SCOPES.granularCommercial.viewMine],
  ['GET', /^\/api\/pricing\/seller-visibility\/me\/options\/?$/, PRICING_SCOPES.granularCommercial.viewMineOptions],
  ['GET', /^\/api\/pricing\/seller-visibility\/options\/?$/, PRICING_SCOPES.granularCommercial.viewAssignmentOptions],
  ['GET', /^\/api\/pricing\/seller-visibility\/[0-9a-fA-F-]{36}\/?$/, PRICING_SCOPES.granularCommercial.viewAssignments],
  ['PUT', /^\/api\/pricing\/seller-visibility\/[0-9a-fA-F-]{36}\/?$/, PRICING_SCOPES.granularCommercial.editAssignments],
  ['GET', /^\/api\/pricing\/rate-requests\/all\/?$/, PRICING_SCOPES.granularCommercial.viewRequestReport],
  ['GET', /^\/api\/pricing\/rate-requests\/export\.xlsx\/?$/, PRICING_SCOPES.granularCommercial.exportRequestReport],
  ['GET', /^\/api\/pricing\/rate-requests\/operational-report\/?$/, PRICING_SCOPES.granularCommercial.viewOperationalReport],
  ['GET', /^\/api\/pricing\/rates\/basic-report\/?$/, PRICING_SCOPES.granularCommercial.viewBasicReport],
  ['GET', /^\/api\/pricing\/rates\/basic-report\.xlsx\/?$/, PRICING_SCOPES.granularCommercial.exportBasicReport],
  ['GET', /^\/api\/pricing\/rates\/commercial-report\/?$/, PRICING_SCOPES.granularCommercial.viewCommercialReport],
  ['GET', /^\/api\/pricing\/rates\/commercial-report\.xlsx\/?$/, PRICING_SCOPES.granularCommercial.exportCommercialReport],
  ['GET', /^\/api\/pricing\/rate-requests\/linked\/?$/, PRICING_SCOPES.granularRequests.requestViewLinked],
  ['GET', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/?$/, PRICING_SCOPES.granularRequests.requestViewDetail],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/attach-rate\/?$/, PRICING_SCOPES.granularRequests.requestAttachRate],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/complete\/?$/, PRICING_SCOPES.granularRequests.requestComplete],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/cancel\/?$/, PRICING_SCOPES.granularRequests.requestCancel],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/return-to-seller\/?$/, PRICING_SCOPES.granularRequests.requestReturnToSeller],
  ['PATCH', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/work-status\/?$/, PRICING_SCOPES.granularRequests.requestEditWorkStatus],
  ['PATCH', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/pricing-route\/?$/, PRICING_SCOPES.granularRequests.requestEditPricingRoute],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/prepare-modification\/?$/, PRICING_SCOPES.granularRequests.requestPrepareModification],
  ['GET', /^\/api\/pricing\/rate-requests\/by-rate\/[0-9a-fA-F-]{36}\/?$/, PRICING_SCOPES.granularRequests.requestViewByRate],
  ['GET', /^\/api\/pricing\/rate-requests\/by-rate\/[0-9a-fA-F-]{36}\/history\/?$/, PRICING_SCOPES.granularRequests.requestViewHistory],
  ['GET', /^\/api\/pricing\/rate-requests\/open\/?$/, PRICING_SCOPES.granularRequests.requestViewOpen],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/claim\/?$/, PRICING_SCOPES.granularRequests.requestClaim],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/heartbeat\/?$/, PRICING_SCOPES.granularRequests.requestHeartbeat],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/release\/?$/, PRICING_SCOPES.granularRequests.requestRelease],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/release-own\/?$/, PRICING_SCOPES.granularRequests.requestReleaseOwn],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/release-stale\/?$/, PRICING_SCOPES.granularRequests.requestReleaseStale],
  ['POST', /^\/api\/pricing\/rate-requests\/[0-9a-fA-F-]{36}\/complete-rate\/?$/, PRICING_SCOPES.granularRequests.requestCompleteRate],
  ['GET', /^\/api\/pricing\/rate-requests\/mine\/?$/, PRICING_SCOPES.granularRequests.requestViewMine],
  ['GET', /^\/api\/pricing\/rate-requests\/mine\/[0-9a-fA-F-]{36}\/?$/, PRICING_SCOPES.granularRequests.requestViewMineDetail],
  ['PUT', /^\/api\/pricing\/rate-requests\/mine\/[0-9a-fA-F-]{36}\/?$/, PRICING_SCOPES.granularRequests.requestEditMine],
  ['POST', /^\/api\/pricing\/seller-rates\/[0-9a-fA-F-]{36}\/modification-requests\/?$/, PRICING_SCOPES.granularRequests.sellerCreateModification],
  ['GET', /^\/api\/pricing\/seller-rates\/[0-9a-fA-F-]{36}\/modification-source\/?$/, PRICING_SCOPES.granularRequests.sellerViewModificationSource],
  ['GET', /^\/api\/pricing\/seller-rates\/?$/, PRICING_SCOPES.granularRequests.sellerView],
  ['GET', /^\/api\/pricing\/seller-rates\/[0-9a-fA-F-]{36}\/?$/, PRICING_SCOPES.granularRequests.sellerViewDetail],
  ['GET', /^\/api\/pricing\/seller-rates\/[0-9a-fA-F-]{36}\/document\/?$/, PRICING_SCOPES.granularRequests.sellerViewDocument],
  ['PATCH', /^\/api\/pricing\/seller-rates\/[0-9a-fA-F-]{36}\/received\/?$/, PRICING_SCOPES.granularRequests.sellerMarkReceived],
  ['PATCH', /^\/api\/pricing\/seller-rates\/[0-9a-fA-F-]{36}\/status\/?$/, PRICING_SCOPES.granularRequests.sellerEditStatus],
  ['GET', /^\/api\/pricing\/seller-rates\/[0-9a-fA-F-]{36}\/options\/?$/, PRICING_SCOPES.granularRequests.sellerViewOptions],
  ['POST', /^\/api\/pricing\/seller-rates\/[0-9a-fA-F-]{36}\/group-select\/?$/, PRICING_SCOPES.granularRequests.sellerSelectGroup],
]

export function granularPricingRequestScope(method: string, path: string): string | undefined {
  const verb = method.toUpperCase()
  const cleanPath = path.split('?', 1)[0] ?? path
  return granularPricingRequestRoutes.find(([m, pattern]) => m === verb && pattern.test(cleanPath))?.[2]
}

export async function assertGranularPricingRequestScope(method: string, path: string): Promise<void> {
  const required = granularPricingRequestScope(method, path)
  if (!required) return
  const { useAuthStore } = await import('@/core/stores/authStore')
  const auth = useAuthStore()
  if (!auth.hasScope(required) && !auth.hasRole('SuperAdmin')) {
    throw new ApiError('No tiene permiso para esta acción de Pricing.', path, method.toUpperCase() as 'GET' | 'POST' | 'PUT' | 'PATCH', 403, 'PRICING_SCOPE_REQUIRED')
  }
}
