import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const guards = read('src/core/auth/granularDataExtractionScope.ts')
const catalog = read('src/core/auth/scopes.ts')
test('execution, email job and AI request recovery have separate guards', () => {
  const expected = [["GET","/api/data-extraction/realtime-access/execution/{id:guid}","dhole.data-extraction.realtime-access.execution.view","executionRecoveryView"],["GET","/api/data-extraction/realtime-access/emailjob/{id:guid}","dhole.data-extraction.realtime-access.emailjob.view","emailjobRecoveryView"],["GET","/api/data-extraction/realtime-access/airequest/{id:guid}","dhole.data-extraction.realtime-access.airequest.view","airequestRecoveryView"]]
  const observed = [...guards.matchAll(/\['([A-Z]+)', \/\^(.+?)\$\/, DATA_EXTRACTION_SCOPES\.granularEmailDocuments\.(\w+)\],/g)]
  assert.equal(observed.length, 17)
  for (const [method, path, scope, key] of expected) {
    assert.ok(catalog.includes(key + ": '" + scope + "'"))
    const sample = path.replace(/\{[^}]+\}/g, '11111111-1111-1111-1111-111111111111')
    const match = observed.filter(x => x[1] === method && new RegExp('^' + x[2] + '$').test(sample))
    assert.equal(match.length, 1)
    assert.equal(match[0][3], key)
  }
})
