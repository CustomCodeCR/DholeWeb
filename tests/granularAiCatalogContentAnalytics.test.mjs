import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const catalog = read('src/core/auth/scopes.ts')
test('14 catalog and report reads map to separate scopes', () => {
  const ai = [["GET","/api/ai/connections","dhole.ai.connections.view","connectionsView"],["GET","/api/ai/connections/{id}","dhole.ai.connections.view-detail","connectionsViewDetail"],["GET","/api/ai/models","dhole.ai.models.view","modelsView"],["GET","/api/ai/models/{id}","dhole.ai.models.view-detail","modelsViewDetail"],["GET","/api/ai/profiles","dhole.ai.profiles.view","profilesView"],["GET","/api/ai/profiles/{id}","dhole.ai.profiles.view-detail","profilesViewDetail"],["GET","/api/ai/profiles/by-key/{key}","dhole.ai.profiles.view-by-key","profilesViewByKey"],["GET","/api/ai/prompt-templates","dhole.ai.prompt-templates.view","promptTemplatesView"],["GET","/api/ai/prompt-templates/{id}","dhole.ai.prompt-templates.view-detail","promptTemplatesViewDetail"]]
  const reports = [["GET","/api/reports/content-analytics/summary","dhole.reports.content-analytics.summary.view","summary"],["GET","/api/reports/content-analytics/pages","dhole.reports.content-analytics.pages.view","pages"],["GET","/api/reports/content-analytics/campaigns","dhole.reports.content-analytics.campaigns.view","campaigns"],["GET","/api/reports/content-analytics/forms","dhole.reports.content-analytics.forms.view","forms"],["GET","/api/reports/content-analytics/interactions","dhole.reports.content-analytics.interactions.view","interactions"]]
  const guards = [
    [ai, read('src/core/auth/granularAiScope.ts'), /\['([A-Z]+)', \/\^(.+?)\$\/i, AI_SCOPES\.granularCatalogReads\.(\w+)\],/g],
    [reports, read('src/core/auth/contentAnalyticsScope.ts'), /\['([A-Z]+)', \/\^(.+?)\$\/i, REPORTS_SCOPES\.contentAnalytics\.(\w+)\],/g]
  ]
  for (const [expected, guard, regex] of guards) {
    const observed = [...guard.matchAll(regex)]
    assert.equal(observed.length, expected.length)
    for (const [method, path, scope, key] of expected) {
      assert.ok(catalog.includes(key + ": '" + scope + "'"))
      const sample = path.replace('{id}', '11111111-1111-1111-1111-111111111111').replace('{key}', 'assistant')
      const matches = observed.filter(x => x[1] === method && new RegExp('^' + x[2] + '$', 'i').test(sample))
      assert.equal(matches.length, 1)
      assert.equal(matches[0][3], key)
    }
  }
})

test('tabular generation uses its own client scope', () => {
  assert.ok(catalog.includes("generate: 'dhole.reports.tabular.generate'"))
  const client = read('src/core/api/fetchConfig.ts')
  assert.ok(client.includes('REPORTS_SCOPES.tabular.generate'))
  assert.ok(client.includes('TABULAR_REPORT_SCOPE_REQUIRED'))
})
