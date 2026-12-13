import { AI_SCOPES } from '@/core/auth/scopes'
import { ApiError } from '@/core/api/apiErrorHandler'

const routes: ReadonlyArray<readonly [string, RegExp, string]> = [
  ['GET', /^\/api\/ai\/connections\/?$/i, AI_SCOPES.granularCatalogReads.connectionsView],
  ['GET', /^\/api\/ai\/connections\/[0-9a-fA-F-]{36}\/?$/i, AI_SCOPES.granularCatalogReads.connectionsViewDetail],
  ['GET', /^\/api\/ai\/models\/?$/i, AI_SCOPES.granularCatalogReads.modelsView],
  ['GET', /^\/api\/ai\/models\/[0-9a-fA-F-]{36}\/?$/i, AI_SCOPES.granularCatalogReads.modelsViewDetail],
  ['GET', /^\/api\/ai\/profiles\/?$/i, AI_SCOPES.granularCatalogReads.profilesView],
  ['GET', /^\/api\/ai\/profiles\/[0-9a-fA-F-]{36}\/?$/i, AI_SCOPES.granularCatalogReads.profilesViewDetail],
  ['GET', /^\/api\/ai\/profiles\/by-key\/[^/?]+\/?$/i, AI_SCOPES.granularCatalogReads.profilesViewByKey],
  ['GET', /^\/api\/ai\/prompt-templates\/?$/i, AI_SCOPES.granularCatalogReads.promptTemplatesView],
  ['GET', /^\/api\/ai\/prompt-templates\/[0-9a-fA-F-]{36}\/?$/i, AI_SCOPES.granularCatalogReads.promptTemplatesViewDetail],
  ['GET', /^\/api\/ai\/executions\/?$/i, AI_SCOPES.granularExecutions.executionsView],
  ['GET', /^\/api\/ai\/executions\/[0-9a-fA-F-]{36}\/?$/i, AI_SCOPES.granularExecutions.executionsViewDetail],
  ['POST', /^\/api\/ai\/executions\/chat\/?$/i, AI_SCOPES.granularExecutions.executionsChat],
  ['POST', /^\/api\/ai\/executions\/structured\/?$/i, AI_SCOPES.granularExecutions.executionsStructured],
  ['POST', /^\/api\/ai\/executions\/embeddings\/?$/i, AI_SCOPES.granularExecutions.executionsEmbeddings],
  ['POST', /^\/api\/ai\/executions\/[0-9a-fA-F-]{36}\/cancel\/?$/i, AI_SCOPES.granularExecutions.executionsCancel],
  ['POST', /^\/api\/ai\/executions\/chat-file\/?$/i, AI_SCOPES.granularExecutions.executionsChatFile],
  ['GET', /^\/api\/ai\/operations\/state\/?$/i, AI_SCOPES.granularExecutions.operationsViewState],
  ['POST', /^\/api\/ai\/operations\/jobs\/[0-9a-fA-F-]{36}\/cancel\/?$/i, AI_SCOPES.granularExecutions.jobsCancel],
  ['POST', /^\/api\/ai\/operations\/jobs\/[0-9a-fA-F-]{36}\/retry\/?$/i, AI_SCOPES.granularExecutions.jobsRetry],
  ['POST', /^\/api\/ai\/operations\/redis\/pending\/clear\/?$/i, AI_SCOPES.granularExecutions.redisClearPending],
  ['POST', /^\/api\/ai\/operations\/redis\/trim\/?$/i, AI_SCOPES.granularExecutions.redisTrim],
  ['POST', /^\/api\/ai\/operations\/mongo\/execution-snapshots\/purge\/?$/i, AI_SCOPES.granularExecutions.mongoPurgeExecutionSnapshots],
  ['POST', /^\/api\/ai\/operations\/ollama\/models\/[0-9a-fA-F-]{36}\/unload\/?$/i, AI_SCOPES.granularExecutions.ollamaUnloadModel],
  ['GET', /^\/api\/ai\/operations\/jobs\/search\/?$/i, AI_SCOPES.granularExecutions.jobsSearch],
  ['POST', /^\/api\/ai\/logistics\/nearest-ports\/?$/i, AI_SCOPES.granularExecutions.logisticsNearestPorts],
  ['POST', /^\/api\/ai\/logistics\/news\/analyze\/?$/i, AI_SCOPES.granularExecutions.logisticsAnalyzeNews],
]

export function granularAiScope(method: string, path: string): string | undefined {
  const cleanPath = path.split('?', 1)[0] ?? path
  return routes.find(([verb, pattern]) => verb === method.toUpperCase() && pattern.test(cleanPath))?.[2]
}

export async function assertGranularAiScope(method: string, path: string): Promise<void> {
  const required = granularAiScope(method, path)
  if (!required) return
  const { useAuthStore } = await import('@/core/stores/authStore')
  const auth = useAuthStore()
  if (!auth.hasScope(required) && !auth.hasRole('SuperAdmin')) {
    throw new ApiError('No tiene permiso para esta operación de AI.', path, method.toUpperCase(), 403, 'AI_SCOPE_REQUIRED')
  }
}
