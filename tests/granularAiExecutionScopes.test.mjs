import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const guard = read('src/core/auth/granularAiScope.ts')
const catalog = read('src/core/auth/scopes.ts')
test('each active AI operation maps to exactly one independent capability', () => {
  const expected = [["GET","/api/ai/executions","dhole.ai.executions.view","executionsView"],["GET","/api/ai/executions/{id}","dhole.ai.executions.view-detail","executionsViewDetail"],["POST","/api/ai/executions/chat","dhole.ai.executions.chat","executionsChat"],["POST","/api/ai/executions/structured","dhole.ai.executions.structured","executionsStructured"],["POST","/api/ai/executions/embeddings","dhole.ai.executions.embeddings","executionsEmbeddings"],["POST","/api/ai/executions/{id}/cancel","dhole.ai.executions.cancel","executionsCancel"],["POST","/api/ai/executions/chat-file","dhole.ai.executions.chat-file","executionsChatFile"],["GET","/api/ai/operations/state","dhole.ai.operations.view-state","operationsViewState"],["POST","/api/ai/operations/jobs/{id}/cancel","dhole.ai.jobs.cancel","jobsCancel"],["POST","/api/ai/operations/jobs/{id}/retry","dhole.ai.jobs.retry","jobsRetry"],["POST","/api/ai/operations/redis/pending/clear","dhole.ai.redis.clear-pending","redisClearPending"],["POST","/api/ai/operations/redis/trim","dhole.ai.redis.trim","redisTrim"],["POST","/api/ai/operations/mongo/execution-snapshots/purge","dhole.ai.mongo.purge-execution-snapshots","mongoPurgeExecutionSnapshots"],["POST","/api/ai/operations/ollama/models/{id}/unload","dhole.ai.ollama.unload-model","ollamaUnloadModel"],["GET","/api/ai/operations/jobs/search","dhole.ai.jobs.search","jobsSearch"],["POST","/api/ai/logistics/nearest-ports","dhole.ai.logistics.nearest-ports","logisticsNearestPorts"],["POST","/api/ai/logistics/news/analyze","dhole.ai.logistics.analyze-news","logisticsAnalyzeNews"]]
  const observed = [...guard.matchAll(/\['([A-Z]+)', \/\^(.+?)\$\/i, AI_SCOPES\.granularExecutions\.(\w+)\],/g)]
  assert.equal(observed.length, expected.length)
  assert.equal(new Set(expected.map(x => x[2])).size, expected.length)
  for (const [method, path, scope, key] of expected) {
    assert.ok(catalog.includes(key + ": '" + scope + "'"))
    const sample = path.replace('{id}', '11111111-1111-1111-1111-111111111111')
    const matches = observed.filter(x => x[1] === method && new RegExp('^' + x[2] + '$', 'i').test(sample))
    assert.equal(matches.length, 1)
    assert.equal(matches[0][3], key)
  }
  assert.match(read('src/core/api/fetchConfig.ts'), /await assertGranularAiScope\(String\(options.method\), endpoint\)/)
})
