import { DATA_EXTRACTION_SCOPES } from '@/core/auth/scopes'
import { ApiError } from '@/core/api/apiErrorHandler'

const routes: ReadonlyArray<readonly [string, RegExp, string]> = [
  ['GET', /^\/api\/data-extraction\/realtime-access\/execution\/[0-9a-fA-F-]{36}\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.executionRecoveryView],
  ['GET', /^\/api\/data-extraction\/realtime-access\/emailjob\/[0-9a-fA-F-]{36}\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailjobRecoveryView],
  ['GET', /^\/api\/data-extraction\/realtime-access\/airequest\/[0-9a-fA-F-]{36}\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.airequestRecoveryView],
  ['GET', /^\/api\/data-extraction\/email\/accounts\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailAccountsView],
  ['POST', /^\/api\/data-extraction\/email\/accounts\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailAccountsCreate],
  ['PUT', /^\/api\/data-extraction\/email\/accounts\/[0-9a-fA-F-]{36}\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailAccountsEdit],
  ['PATCH', /^\/api\/data-extraction\/email\/accounts\/[0-9a-fA-F-]{36}\/active\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailAccountsSetActive],
  ['DELETE', /^\/api\/data-extraction\/email\/accounts\/[0-9a-fA-F-]{36}\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailAccountsDelete],
  ['GET', /^\/api\/data-extraction\/email\/messages\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailMessagesView],
  ['GET', /^\/api\/data-extraction\/email\/pricing-imports\/[0-9a-fA-F-]{36}\/source\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.pricingImportsViewEmailSource],
  ['GET', /^\/api\/data-extraction\/email\/messages\/[0-9a-fA-F-]{36}\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailMessagesViewDetail],
  ['POST', /^\/api\/data-extraction\/email\/messages\/[0-9a-fA-F-]{36}\/ignore\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailMessagesIgnore],
  ['POST', /^\/api\/data-extraction\/email\/messages\/[0-9a-fA-F-]{36}\/reprocess\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailMessagesReprocess],
  ['POST', /^\/api\/data-extraction\/email\/extraction-jobs\/[0-9a-fA-F-]{36}\/send-to-pricing\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailExtractionsSendToPricing],
  ['GET', /^\/api\/data-extraction\/email\/extraction-jobs\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.emailExtractionsView],
  ['POST', /^\/api\/data-extraction\/tabular\/extract\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.tabularExtract],
  ['POST', /^\/api\/data-extraction\/documents\/analyze\/?$/, DATA_EXTRACTION_SCOPES.granularEmailDocuments.documentsAnalyze],
]

export function granularDataExtractionScope(method: string, path: string): string | undefined {
  const cleanPath = path.split('?', 1)[0] ?? path
  return routes.find(([verb, pattern]) => verb === method.toUpperCase() && pattern.test(cleanPath))?.[2]
}

export async function assertGranularDataExtractionScope(method: string, path: string): Promise<void> {
  const required = granularDataExtractionScope(method, path)
  if (!required) return
  const { useAuthStore } = await import('@/core/stores/authStore')
  const auth = useAuthStore()
  if (!auth.hasScope(required) && !auth.hasRole('SuperAdmin')) {
    throw new ApiError('No tiene permiso para esta acción de extracción de datos.', path, method.toUpperCase(), 403, 'DATA_EXTRACTION_SCOPE_REQUIRED')
  }
}
