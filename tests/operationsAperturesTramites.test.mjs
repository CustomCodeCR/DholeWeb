import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('trámites and Aperturas use paginated server filters instead of filtering one page locally', () => {
  const api = source('src/modules/operations/services/operationsApi.ts')
  const cases = source('src/modules/operations/views/OperationsCasesView.vue')
  const apertures = source('src/modules/operations/views/OperationsAperturesView.vue')
  assert.match(api, /function caseQuery\(page: number, pageSize: number/)
  assert.match(api, /params\.set\('apertureType', filters\.apertureType\)/)
  assert.match(api, /params\.set\('q', filters\.q\.trim\(\)\)/)
  assert.match(cases, /operationsApi\.cases\(page\.value, \{/)
  assert.match(apertures, /operationsApi\.apertures\(page\.value, \{/)
  assert.match(cases, /:rows="rows"/)
  assert.match(apertures, /const filteredRows = computed\(\(\) => rows\.value\)/)
})

test('manual creation uses CRM customer lookup and no placeholder sales executive', () => {
  const api = source('src/modules/operations/services/operationsApi.ts')
  const view = source('src/modules/operations/views/OperationsManualCreateView.vue')
  assert.match(api, /\/api\/crm\/accounts\?/)
  assert.match(api, /\/api\/operations\/apertures\/create-context/)
  assert.match(view, /v-model="accountId"/)
  assert.match(view, /operationsApi\.createContext\(\)/)
  assert.match(view, /<PricingCrmClientSelect/)
  assert.match(view, /@selected="onCrmClientSelected"/)
  assert.match(view, /executiveName/)
  assert.match(view, /client\?\.kind === 'lead'/)
  assert.doesNotMatch(view, /blankUser|executiveUserId: blankUser/)
})

test('dashboard and Trámites distinguish the two aperture sources and retain six case tabs', () => {
  const dashboard = source('src/modules/dashboard/components/OperationsRoleDashboard.vue')
  const cases = source('src/modules/operations/views/OperationsCasesView.vue')
  assert.match(dashboard, /stats\.automatic/)
  assert.match(dashboard, /stats\.manual/)
  const detail = source('src/modules/operations/views/OperationsCaseDetailView.vue')
  const navigation = detail.slice(detail.indexOf('const tabs: Array'), detail.indexOf('const modalityOptions'))
  assert.deepEqual([...navigation.matchAll(/code: '([A-Z_]+)'/g)].map(x => x[1]), ['RESUMEN', 'QUO', 'DOCUMENTACION', 'COORDINACION_ORIGEN', 'TRANSITO', 'DESTINO'])
  assert.match(cases, /row\.sourceQuoteId/)
  assert.match(cases, /row\.currentQuotes !== undefined/)
  assert.match(cases, /selectedWorkspace\?\.quotes\.filter\(q => q\.status === 'ACCEPTED' \|\| q\.status === 'LINKED'\)/)
  assert.match(cases, /selectedWorkspace \? 'Sin QUO' : 'Consultando QUO…'/)
  assert.match(cases, /selected\.apertureType/)
})
