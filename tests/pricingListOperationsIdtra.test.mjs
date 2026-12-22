import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { historicalIdtra, unverifiedHistoricalIdtras, resolveRateOperationsIdtras, operationsLookupFailureLabel, acceptedOpeningLabel } from '../src/modules/pricing/utils/rateOperationsIdtras.ts'

const row = (idtra, parent = 'quote', option = 'quote', apertureType = 'AUTOMATIC') => ({
  idtra, sourceQuoteId: parent, sourceQuoteOptionId: option, apertureType,
})
const page = items => ({ items, total: items.length, page: 1, pageSize: 25 })
const noGroup = async () => null

test('accepted QUO resolves its Operations IDTRA without a historical Pricing field', async () => {
  const result = await resolveRateOperationsIdtras({ id: 'quote' }, noGroup, async (p, filters) => {
    assert.equal(p, 1)
    assert.deepEqual(filters, { q: 'quote' })
    return page([row('IDTRA12967'), row('IDTRA99999', 'other'), row('IDTRA123', 'quote', 'other'), row('IDTRA42', 'quote', 'quote', 'MANUAL')])
  })
  assert.deepEqual(result, { state: 'found', idtras: ['IDTRA42', 'IDTRA12967'] })
})

test('selected group option can have several distinct IDTRAs across pages', async () => {
  const result = await resolveRateOperationsIdtras({ id: 'parent', groupAlternativeCount: 2 },
    async () => ({ parentRateId: 'parent', selectedRateId: 'B', alternatives: [{ rateId: 'parent' }, { rateId: 'B' }] }),
    async p => ({ items: p === 1 ? [row('IDTRA20', 'parent', 'B'), row('IDTRA999', 'parent', 'parent')] : [row('IDTRA10', 'parent', 'B'), row('IDTRA20', 'parent', 'B')], total: 26, page: p, pageSize: 25 }))
  assert.deepEqual(result, { state: 'found', idtras: ['IDTRA10', 'IDTRA20'] })
})

test('missing, inaccessible and historical IDTRA remain distinct', async () => {
  assert.deepEqual(await resolveRateOperationsIdtras({ id: 'quote' }, noGroup, async () => page([])), { state: 'missing' })
  const forbidden = await resolveRateOperationsIdtras({ id: 'quote' }, noGroup, async () => { throw { status: 403, code: 'OPERATIONS_SCOPE_REQUIRED' } })
  assert.deepEqual(forbidden, { state: 'error', reason: 'Permiso insuficiente · HTTP 403 · OPERATIONS_SCOPE_REQUIRED' })
  assert.equal(historicalIdtra('Pendiente de asignar'), '')
  assert.equal(historicalIdtra('IDTRA1, IDTRA2'), 'IDTRA1, IDTRA2')
})

test('desktop and mobile use the resolved display and never show manual assignment', () => {
  const source = readFileSync(new URL('../src/modules/pricing/views/PricingRatesView.vue', import.meta.url), 'utf8')
  assert.equal((source.match(/IDTRA: \{\{ displayIdtra\(row\) \}\}/g) || []).length, 2)
  assert.doesNotMatch(source, /canAssignIdtra|PricingAssignIdtraModal|Pendiente de IDTRA/)
  assert.match(source, /useOperationsDashboardRealtime\(queueOperationsIdtraRefresh\)/)
  assert.match(source, /prefixes: \['\/api\/operations'\]/)
})

test('historical references deduplicate supported numeric aliases without conflating distinct IDTRAs', () => {
  assert.deepEqual(unverifiedHistoricalIdtras('IDTRA1, idtra1, IDTRA2, IDTRA999.2, pendiente', ['IDTRA2']), ['IDTRA1'])
  assert.deepEqual(unverifiedHistoricalIdtras('idtra1', ['IDTRA1']), [])
  assert.deepEqual(unverifiedHistoricalIdtras(null, []), [])
})

test('seller uses the Pricing-owned confirmed Operations projection without Operations role', async () => {
  const { confirmedRateIdtra, acceptedOpeningLabel } = await import('../src/modules/pricing/utils/rateOperationsIdtras.ts')
  assert.equal(confirmedRateIdtra({ confirmedOperationsIdtras: 'IDTRA13081', idtraNumber: 'IDTRA999.13080' }), 'IDTRA13081')
  assert.equal(confirmedRateIdtra({ confirmedOperationsIdtras: null, idtraNumber: 'IDTRA999.13080' }), '')
  assert.equal(acceptedOpeningLabel({ confirmedOperationsIdtras: null }, undefined), 'Apertura sin confirmación de Operations')
  assert.equal(acceptedOpeningLabel({ confirmedOperationsIdtras: 'IDTRA13081' }, undefined), 'Apertura confirmada')
  assert.equal(acceptedOpeningLabel({ confirmedOperationsIdtras: null }, { state: 'error' }), 'No se pudo verificar la apertura')
})


test('a transient verification error exposes the observed reason but not internal details', async () => {
  const lookup = await resolveRateOperationsIdtras({ id: 'quote' }, noGroup, async () => {
    throw { status: 503, code: 'CRM_UNAVAILABLE', message: 'internal backend details' }
  })
  assert.deepEqual(lookup, { state: 'error', reason: 'Servicio temporalmente no disponible · HTTP 503 · CRM_UNAVAILABLE' })
  assert.equal(acceptedOpeningLabel({ confirmedOperationsIdtras: null }, lookup),
    'No se pudo verificar la apertura: Servicio temporalmente no disponible · HTTP 503 · CRM_UNAVAILABLE')
  assert.equal(acceptedOpeningLabel({ confirmedOperationsIdtras: null }, { state: 'missing' }),
    'Apertura no confirmada: no se encontró un expediente visible')
  assert.equal(acceptedOpeningLabel({ confirmedOperationsIdtras: 'IDTRA13081' }, lookup), 'Apertura confirmada')
  assert.equal(operationsLookupFailureLabel({ status: 503, code: 'internal URL /secret' }),
    'Servicio temporalmente no disponible · HTTP 503')
})

test('accepted quote surfaces registered IDTRA separately and wizard reconciles on realtime without polling', () => {
  const source = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  const list = source('../src/modules/pricing/views/PricingRatesView.vue')
  const wizard = source('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue')
  const seller = source('../src/modules/pricing/views/PricingSellerRateDetailView.vue')
  assert.match(list, /IDTRA registrado \(sin confirmar\)/)
  assert.match(seller, /confirmedRateIdtra\(rate\)/)
  assert.match(seller, /IDTRA registrado \(sin confirmar\)/)
  assert.match(wizard, /useOperationsDashboardRealtime\(refreshOperationsIdtra\)/)
  assert.match(wizard, /operationsLookupDeferred/)
  assert.doesNotMatch(wizard, /operationsRetryDelays|operationsLookupTimer/)
  assert.match(wizard, /operationsLookupFailureLabel\(error\)/)
})

test('explicit operational unlink suppresses obsolete Pricing IDTRA and verified replacement wins', async () => {
  const { registeredRateIdtras, distinctIdtras, confirmedIdentities } = await import('../src/modules/pricing/utils/rateOperationsIdtras.ts')
  assert.equal(registeredRateIdtras({ operationalIdtraOverride: true, operationalIdtraNumber: null, idtraNumber: 'IDTRA999.13044' }), '')
  assert.equal(registeredRateIdtras({ operationalIdtraOverride: true, operationalIdtraNumber: 'IDTRA13114', idtraNumber: 'IDTRA999.13044' }), 'IDTRA13114')
  assert.deepEqual(confirmedIdentities({ operationalIdtraOverride: true, operationalIdtraNumber: null }, ['IDTRA13044']), [])
  assert.deepEqual(confirmedIdentities({ operationalIdtraOverride: true, operationalIdtraNumber: 'IDTRA13114' }, ['IDTRA13044', 'IDTRA999.13114']), ['IDTRA999.13114'])
  assert.deepEqual(distinctIdtras(['13112', 'IDTRA13112', '999.13112', 'IDTRA999.13112', 'IDTRA13044']), ['13112', 'IDTRA13044'])
})
