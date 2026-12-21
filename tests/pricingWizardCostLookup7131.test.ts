import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { stripTypeScriptTypes } from 'node:module'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../build/pricingFtlLandCostsFix.ts', import.meta.url), 'utf8')
const start = source.indexOf('let dholePendingCostLookup:')
const end = source.indexOf('\nfunction rebuildRateLines', start)
assert.ok(start >= 0 && end > start)
const loader = stripTypeScriptTypes(source.slice(start, end), { mode: 'strip' })
function fixture() {
  const calls: Array<{ resolve: (value: any) => void; reject: (error: Error) => void }> = []
  const root: any = {
    props: { rateId: 'saved' }, allowCatalogRefreshForSavedQuote: { value: true },
    activeCostContextKey: () => 'same route',
    currentCostContextKey: () => root.form.serviceIds.join(',') + ':' + root.form.cargoWeightKg,
    applicableCostRequestSerial: 0,
    form: { serviceIds: ['A'], cargoWeightKg: 10, modality: 'Air' },
    costContextImportRateId: () => '', costContextAgentId: () => '', costContextPoeId: () => '',
    costShipmentModeForApi: () => 'AirConsol',
    loadCustomerPreferentialRates: async () => {},
    selectedEquipment: { value: null }, consolidatedCargoMode: { value: false },
    lclDimensionalCbm: { value: 0 }, quotationOperationalConditions: () => [],
    number: (x: unknown) => Number(x) || 0,
    PricingService: { selectWizardCosts: () => new Promise((resolve, reject) => calls.push({ resolve, reject })) },
    allCosts: { value: [] as any[] }, costs: { value: [] as any[] },
    activeCatalogValidatedContexts: new Set<string>(),
    toastStore: { backendError: () => {} },
  }
  const load = vm.runInNewContext(loader + '\nloadApplicableCosts', root) as () => Promise<boolean>
  return { root, calls, load }
}
test('valid empty response is success; concurrent consumers share one lookup', async () => {
  const q = fixture()
  const a = q.load(), b = q.load()
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(q.calls.length, 1)
  q.calls[0].resolve({ catalog: [], applicable: [] })
  assert.equal(await a, true)
  assert.equal(await b, true)
  assert.equal(q.root.costs.value.length, 0)
})
test('late response from A cannot overwrite B or a newer A', async () => {
  const q = fixture()
  const a = q.load()
  await new Promise<void>(resolve => setImmediate(resolve))
  q.root.form.cargoWeightKg = 20
  const b = q.load()
  await new Promise<void>(resolve => setImmediate(resolve))
  q.root.form.cargoWeightKg = 10
  const latest = q.load()
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(q.calls.length, 3)
  q.calls[2].resolve({ catalog: [{ id: 'latest' }], applicable: [{ id: 'latest' }] })
  assert.equal(await latest, true)
  q.calls[1].resolve({ catalog: [], applicable: [{ id: 'B' }] })
  q.calls[0].resolve({ catalog: [], applicable: [{ id: 'old-A' }] })
  assert.equal(await a, false)
  assert.equal(await b, false)
  assert.equal(q.root.costs.value[0].id, 'latest')
})
test('failed lookup is not verified and preserves previous catalog', async () => {
  const q = fixture()
  q.root.costs.value = [{ id: 'old' }]
  const pending = q.load()
  await new Promise<void>(resolve => setImmediate(resolve))
  q.calls[0].reject(new Error('offline'))
  assert.equal(await pending, false)
  assert.equal(q.root.costs.value[0].id, 'old')
  const retry = q.load()
  await new Promise<void>(resolve => setImmediate(resolve))
  q.calls[1].resolve({ catalog: [], applicable: [] })
  assert.equal(await retry, true)
})
