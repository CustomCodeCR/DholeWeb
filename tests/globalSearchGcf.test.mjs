import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('GCF matches preserve IDTRA navigation and case-read permission',()=>{
  const search=read('src/core/services/globalSearchService.ts')
  assert.match(search,/gcfByCase\?\.\[record.id\]\?\.matched/)
  assert.match(search,/Trámite \/ GCF/)
  assert.match(search,/operations\.case\.read/)
  assert.match(search,/operations\/cases\/\$\{encodeURIComponent\(record.id\)\}/)
})
test('GCF registry uses DH table, pagination, existing dashboard realtime and protected route',()=>{
  const view=read('src/modules/operations/views/OperationsGcfHistoryView.vue')
  assert.match(view,/<DhDataTable/)
  assert.match(view,/<DhPagination/)
  assert.match(view,/useOperationsDashboardRealtime\(load\)/)
  assert.match(read('src/core/router/index.ts'),/path: 'operations\/gcf',[\s\S]*?requiredScope: 'operations.case.read'/)
  assert.match(read('src/shared/components/layouts/MainLayout.vue'),/path: '\/operations\/gcf'/)
})
