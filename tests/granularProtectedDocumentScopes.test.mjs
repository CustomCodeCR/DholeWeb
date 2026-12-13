import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const scopes = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
const storage = readFileSync(new URL('../src/core/services/storageService.ts', import.meta.url), 'utf8')

test('protected document scope catalog and delegated checks stay independent', () => {
  for (const scope of [
    'dhole.storage.operations-documents.create',
    'dhole.storage.operations-documents.view-registration',
    'dhole.storage.operations-documents.download',
    'dhole.operations.document-access.check-upload',
    'dhole.operations.document-access.check-read',
  ]) assert.equal(scopes.split("'" + scope + "'").length - 1, 1, scope)
  assert.match(storage, /assertProtectedDocumentScopes\(STORAGE_SCOPES\.operationsDocuments\.create, OPERATIONS_SCOPES\.granular\.documentAccessCheckUpload, 'POST', path\)/)
  assert.match(storage, /assertProtectedDocumentScopes\(STORAGE_SCOPES\.operationsDocuments\.download, OPERATIONS_SCOPES\.granular\.documentAccessCheckRead, 'GET', path\)/)
  assert.match(storage, /!auth\.hasScope\(scope\) \|\| !auth\.hasScope\(delegatedScope\)/)
})
