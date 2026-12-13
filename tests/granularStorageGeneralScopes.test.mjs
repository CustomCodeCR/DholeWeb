import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const catalog = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
const client = readFileSync(new URL('../src/core/services/storageService.ts', import.meta.url), 'utf8')
test('general storage upload and download have distinct scopes', () => {
  assert.match(catalog, /create: 'dhole\.storage\.files\.create'/)
  assert.match(catalog, /download: 'dhole\.storage\.files\.download'/)
  assert.match(catalog, /create: 'dhole\.storage\.marketing-files\.create'/)
  assert.match(client, /assertGeneralStorageScope\(STORAGE_SCOPES\.files\.create, 'POST'/)
  assert.match(client, /assertGeneralStorageScope\(STORAGE_SCOPES\.files\.download, 'GET'/)
})
