import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const search = readFileSync(new URL('../src/core/services/globalSearchService.ts', import.meta.url), 'utf8')
const api = readFileSync(new URL('../src/modules/operations/services/operationsApi.ts', import.meta.url), 'utf8')
const router = readFileSync(new URL('../src/core/router/index.ts', import.meta.url), 'utf8')

test('global search queries authorized Operations cases independently of Pricing', () => {
  assert.match(search, /scope: 'operations\.case\.read',\s*run: async \(\) => \{\s*const response = await operationsApi\.cases\(1, \{ q: query \}, SEARCH_PAGE_SIZE\)/)
  assert.match(search, /sources\.filter\(\(source\) => hasScope\(source\.scope\)/)
  assert.match(search, /Promise\.allSettled/)
  assert.match(api, /params\.set\('q', filters\.q\.trim\(\)\)/)
})

test('IDTRA records have a distinct identity and open the protected case detail', () => {
  assert.ok(search.includes('id: `operations-case:${record.id}`'))
  assert.ok(search.includes('title: record.idtra'))
  assert.ok(search.includes('path: `/operations/cases/${encodeURIComponent(record.id)}`'))
  assert.match(router, /path: 'operations\/cases\/:id',[\s\S]*?requiredScope: 'operations\.case\.read'/)
})
