import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { patchPersistedAirEditNavigation7295 } from '../build/pricingP7Reconcile391.ts'

const fixture = `async function next() {
  if (!canNext.value) return
  if (step.value === 6 && props.rateId && editingRate.value) {
    if (!(await quoteEditApplyDelta387())) return
    step.value = 7
  }
}
async function quoteEditApplyDelta387() {}`
const simulate = (options = {}, source = patchPersistedAirEditNavigation7295(fixture)) => {
  const { mode = 'AirConsol', modality = 'Air', props: extra = {}, form: fields = {},
    eligible = [], hydrating = false, busy = false, result = false, error = false, canNext = false } = options
  const step = { value: 6 }, props = { rateId: 'saved', ...extra }
  const rateDetails = [{ id: 'persisted', costAmount: 3.25, saleAmount: 5 }]
  const editingRate = { value: { agentId: 'agent', rateDetails } }
  const form = { modality, agentId: 'agent', originId: 'MIA', currencyId: 'USD',
    freightCost: 0, freightSale: 5, freeDays: 0, carrierId: '', ...fields }
  const warnings = [], calls = []
  const bindings = { step, props, editingRate, form, shipmentModeForApi: { value: mode },
    canNext: { value: canNext }, hydratingExistingRate: { value: hydrating }, saving: { value: busy },
    quoteEditOriginalContext387: { value: { agentId: 'agent', originId: 'MIA' } },
    eligibleAgents: { value: eligible.map(id => ({ id })) }, quoteEditId387: String,
    quoteEditApplyDelta387: async () => { calls.push('delta'); if (error) throw Error('catalog'); return result },
    toastStore: { warning: (...args) => warnings.push(args), backendError: (...args) => warnings.push(args) } }
  const nextSource = source.split('\nasync function quoteEditApplyDelta387()')[0]
  const next = new Function(...Object.keys(bindings), 'return ' + nextSource)(...Object.values(bindings))
  return { next, step, rateDetails, warnings, calls }
}

test('7.29.5: AirConsol regression fails on prior generated gate and advances after patch', async () => {
  const before = simulate({}, fixture)
  await before.next()
  assert.equal(before.step.value, 6)
  for (const mode of ['Air', 'AirConsol']) {
    const after = simulate({ mode })
    const lines = structuredClone(after.rateDetails)
    await after.next()
    assert.equal(after.step.value, 7)
    assert.deepEqual(after.rateDetails, lines)
    assert.equal(after.calls.length, 1)
    assert.equal(after.warnings[0][0], 'Costos pendientes')
  }
})

test('7.29.5: catalog exception does not block local review; valid delta also advances', async () => {
  for (const options of [{ error: true }, { result: true }, { eligible: ['new'], form: { agentId: 'new' }, result: true }]) {
    const model = simulate(options)
    await model.next()
    assert.equal(model.step.value, 7)
  }
})

test('7.29.5: missing fields, changed ineligible agent/POL and incomplete hydration stay on P6', async () => {
  for (const options of [{ hydrating: true }, { busy: true }, { form: { agentId: '' } },
    { form: { agentId: 'new' } }, { form: { originId: 'JFK' } }, { form: { currencyId: '' } },
    { form: { freightCost: -1 } }, { form: { freightSale: NaN } }]) {
    const model = simulate(options)
    await model.next()
    assert.equal(model.step.value, 6)
    assert.equal(model.calls.length, 0)
  }
})

test('7.29.5: no bypass for creation, sales, operations, modifications or other modes', async () => {
  for (const options of [{ props: { rateId: null } }, { props: { viewOnly: true } },
    { props: { sellerRequestMode: true } }, { props: { operationsReviewId: 'case' } },
    { props: { modificationRequestId: 'request' } }, { props: { rateRequestId: 'request' } },
    ...['Fcl', 'Lcl', 'Ftl', 'Ltl'].map(mode => ({ mode, modality: mode === 'Fcl' || mode === 'Lcl' ? 'Maritime' : 'Land' })),
    { mode: 'Fcl', modality: 'Multimodal' }]) {
    const model = simulate(options)
    await model.next()
    assert.equal(model.step.value, 6)
    assert.equal(model.calls.length, 0)
  }
})

test('7.29.5: final transform runs after cost-delta transform; save verification is unchanged', () => {
  const vite = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8')
  assert.ok(vite.indexOf('pricingWizardBundleOnlyFinal(),') < vite.indexOf('pricingP7Reconcile391(),'))
  const source = readFileSync(new URL('../build/pricingP7Reconcile391.ts', import.meta.url), 'utf8')
  assert.match(source, /let code = patchPersistedAirEditNavigation7295\(patchSpecialMaritimeWizard/)
  const delta = readFileSync(new URL('../build/pricingQuotationEditDelta387.ts', import.meta.url), 'utf8')
  assert.match(delta, /!\(await quoteEditVerifyBeforeSave387\(\)\)/)
})
