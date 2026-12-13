import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const catalog = read('src/core/auth/scopes.ts')
const guards = read('src/core/auth/granularDataExtractionScope.ts')
const client = read('src/core/api/fetchConfig.ts')
test('fourteen DataExtraction routes have independent request guards', () => {
  const expected = [
  [
    "GET",
    "/api/data-extraction/email/accounts",
    "dhole.data-extraction.email-accounts.view",
    "emailAccountsView"
  ],
  [
    "POST",
    "/api/data-extraction/email/accounts",
    "dhole.data-extraction.email-accounts.create",
    "emailAccountsCreate"
  ],
  [
    "PUT",
    "/api/data-extraction/email/accounts/{id:guid}",
    "dhole.data-extraction.email-accounts.edit",
    "emailAccountsEdit"
  ],
  [
    "PATCH",
    "/api/data-extraction/email/accounts/{id:guid}/active",
    "dhole.data-extraction.email-accounts.set-active",
    "emailAccountsSetActive"
  ],
  [
    "DELETE",
    "/api/data-extraction/email/accounts/{id:guid}",
    "dhole.data-extraction.email-accounts.delete",
    "emailAccountsDelete"
  ],
  [
    "GET",
    "/api/data-extraction/email/messages",
    "dhole.data-extraction.email-messages.view",
    "emailMessagesView"
  ],
  [
    "GET",
    "/api/data-extraction/email/pricing-imports/{pricingImportBatchId:guid}/source",
    "dhole.data-extraction.pricing-imports.view-email-source",
    "pricingImportsViewEmailSource"
  ],
  [
    "GET",
    "/api/data-extraction/email/messages/{id:guid}",
    "dhole.data-extraction.email-messages.view-detail",
    "emailMessagesViewDetail"
  ],
  [
    "POST",
    "/api/data-extraction/email/messages/{id:guid}/ignore",
    "dhole.data-extraction.email-messages.ignore",
    "emailMessagesIgnore"
  ],
  [
    "POST",
    "/api/data-extraction/email/messages/{id:guid}/reprocess",
    "dhole.data-extraction.email-messages.reprocess",
    "emailMessagesReprocess"
  ],
  [
    "POST",
    "/api/data-extraction/email/extraction-jobs/{jobId:guid}/send-to-pricing",
    "dhole.data-extraction.email-extractions.send-to-pricing",
    "emailExtractionsSendToPricing"
  ],
  [
    "GET",
    "/api/data-extraction/email/extraction-jobs",
    "dhole.data-extraction.email-extractions.view",
    "emailExtractionsView"
  ],
  [
    "POST",
    "/api/data-extraction/tabular/extract",
    "dhole.data-extraction.tabular.extract",
    "tabularExtract"
  ],
  [
    "POST",
    "/api/data-extraction/documents/analyze",
    "dhole.data-extraction.documents.analyze",
    "documentsAnalyze"
  ]
]
  const observed = [...guards.matchAll(/\['([A-Z]+)', \/\^(.+?)\$\/, DATA_EXTRACTION_SCOPES\.granularEmailDocuments\.(\w+)\],/g)]
  assert.equal(observed.filter(x => !x[2].includes('realtime-access')).length, expected.length)
  assert.equal(new Set(expected.map(x => x[2])).size, expected.length)
  for (const [method, path, scope, key] of expected) {
    assert.ok(catalog.includes(key + ": '" + scope + "'"), scope)
    const sample = path.replace(/\{[^}]+\}/g, '11111111-1111-1111-1111-111111111111')
    const match = observed.filter(x => x[1] === method && new RegExp('^' + x[2] + '$').test(sample))
    assert.equal(match.length, 1, method + ' ' + path)
    assert.equal(match[0][3], key)
  }
  assert.ok(client.includes('await assertGranularDataExtractionScope(String(options.method), endpoint)'))
})
