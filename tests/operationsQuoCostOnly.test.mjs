import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('QUO shows quoted cost without sale or tax columns', () => {
  const columns = source.slice(source.indexOf('const costColumns ='), source.indexOf('const missingCostProviders ='))
  assert.match(columns, /key: 'costAmount'/)
  assert.doesNotMatch(columns, /saleAmount|taxAmount|saleTotal/)
  assert.doesNotMatch(source, /#cell-(saleAmount|taxAmount|saleTotal)/)
  assert.doesNotMatch(source, /group\.completeSale/)
  assert.match(source, /Costos cotizados por moneda/)
})

test('QUO uses responsive DH bento without losing actions or permissions', () => {
  const quo = source.slice(source.indexOf('data-quo-bento'), source.indexOf("selectedTab === 'DESTINO'", source.indexOf('data-quo-bento')))
  assert.match(quo, /grid-cols-1.*lg:grid-cols-2.*2xl:grid-cols-3/)
  assert.match(quo, /<DhCard v-for="group in quoteFieldGroups"/)
  assert.match(quo, /data-quo-commercial-summary/)
  assert.match(quo, /title="Comparación comercial".*col-span-full/)
  assert.match(quo, /title="Costos de la QUO"/)
  assert.match(quo, /auth.hasScope\('operations.cost.read'\) && quoteTotals.length/)
  assert.match(quo, /auth.hasScope\('operations.cost.read'\) && auth.hasScope\('operations.finance.manage'\) && commercialConditions/)
  assert.match(quo, /lg:grid-cols-3/)
  for (const action of ['requestQuoteLink', 'requestCommercialReview', 'openCostCheck', 'downloadQuoteDocument']) assert.ok(quo.includes(action))
  assert.match(quo, /:rows="visibleComparisonRows"/)
  assert.match(quo, /:rows="costRows"/)
  const groups = source.slice(source.indexOf('const quoteFieldGroups ='), source.indexOf('const quoteOverviewFields ='))
  const keys = Array.from(groups.matchAll(/\['[^']+', '([^']+)'\]/g), match => match[1])
  assert.equal(keys.length, 31)
  assert.equal(new Set(keys).size, 31)
})

test('QUO defaults to actionable differences and separates cost and optional details', () => {
  assert.match(source, /const comparisonFilter = ref\('ATTENTION'\)/)
  assert.match(source, /row.status !== 'MATCH'/)
  assert.match(source, /<DhTabs v-model="quoSection"/)
  assert.match(source, /quoSection === 'costs'/)
  assert.match(source, /quoSection === 'detail'/)
  assert.match(source, /filter\(field => field.value !== ''\)/)
  assert.match(source, /costRows.value.some\(row => readable\(row.supplierName\)\)/)
})


test('cost workspace keeps real values, extra registration and Pricing submission accessible', () => {
  assert.match(source, /label: 'Validación de costos'/)
  assert.match(source, /label="Registrar cargo adicional"/)
  assert.match(source, /operationsApi\.saveAdditionalCost/)
  assert.match(source, /extraAreaOptions\.value\.some/)
  assert.match(source, /Real registrado \(parcial\)/)
  assert.match(source, /Enviar diferencias a Pricing/)
  assert.match(source, /:rows="additionalCostRows"/)
  assert.match(source, /crypto\.randomUUID\(\)/)
})
