import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const dashboard = source('src/modules/dashboard/components/SellerRoleDashboard.vue')
const detail = source('src/modules/pricing/views/PricingSellerRateDetailView.vue')
const contract = source('src/core/interfaces/pricing.ts')
const workflow = source('src/modules/pricing/utils/sellerRateWorkflowStatus.ts')

test('an unpublished revision is not automatically active work in Pricing', () => {
  assert.match(contract, /pricingModificationActive\?: boolean/)
  assert.match(dashboard, /function hasOpenPricingModification\(rate: RateDto\)/)
  assert.match(dashboard, /typeof rate\.pricingModificationActive === 'boolean'/)
  assert.match(dashboard, /request\.kind === 'Modification' && request\.status === 'Open'/)
  assert.match(dashboard, /hasOpenPricingModification\(rate\)/)
  assert.match(workflow, /Última revisión enviada · Actualización pendiente/)
  assert.match(dashboard, /unpublishedSellerWorkflowLabel/)
  assert.doesNotMatch(dashboard, /if \(rate\.revisionPending\) return 'En modificación por Pricing'/)
})

test('seller detail distinguishes active work and blocks unreleased draft actions', () => {
  assert.match(detail, /const revisionWorkActive = computed\(/)
  assert.match(detail, /activePricingModification\.value = modificationRequests\.some\(request => request\.status === 'Open'\)/)
  assert.match(detail, /unpublishedSellerWorkflowLabel/)
  assert.match(workflow, /case 'Open': return 'Abierta'/)
  assert.match(detail, /const canReceive = computed\(\(\) => isSent\.value && !revisionPending\.value/)
  assert.match(detail, /canSellerRequestRateModification\(rate\.value\)/)
  assert.match(detail, /function refreshSellerRateOnFocus\(/)
})

test('seller dashboard reconciles published rates after queue transitions and deferred delivery', () => {
  assert.match(dashboard, /async function refreshSellerRateStatuses\(force = false\)/)
  assert.match(dashboard, /lastSellerRateRefreshAt < 20_000/)
  assert.match(dashboard, /await refreshSellerRateStatuses\(changed\)/)
  assert.match(dashboard, /pricing\.requested-rate\.completed/)
  assert.match(dashboard, /sellerRatesRefreshing = false/)
})

test('seller detail keeps published commercial data separate from recovered logistics and realtime refresh', () => {
  assert.match(detail, /sellerLogistics/)
  assert.match(detail, /Datos actuales de Pricing/)
  assert.match(detail, /Solicitud original de Ventas/)
  assert.match(detail, /No publicada en esta revisión/)
  assert.match(detail, /sellerFields.weight.value/)
  assert.match(detail, /sellerFields.carrier.value/)
  assert.match(detail, /sellerFields.incoterm.value/)
  assert.match(detail, /money\(rate.totalSaleAmount, rate\)/)
  assert.match(detail, /useRealtimeListRefresh/)
})
test('physical weights survive seller amendment hydration and submission', () => {
  const plugin = source('build/pricingFclUnitWeights20261015.ts')
  assert.match(plugin, /requestedForm.cargoWeightKg = rows.flatMap/)
  assert.match(plugin, /hydrateSellerRequestEdit/)
  assert.match(plugin, /hydrateSellerModificationSource/)
  assert.match(plugin, /applyPricingModification/)
  assert.match(plugin, /totalUnitWeight > 0 \? restored : \{\}/)
})

test('expired quotes enable seller decisions without unlocking unpublished drafts', () => {
  assert.match(dashboard, /canDecideSellerQuote\(rate, hasOpenPricingModification\(rate\)\)/)
  const workflow = source('src/modules/pricing/utils/sellerRateWorkflowStatus.ts')
  assert.match(workflow, /\['Sent', 'RequestedByClient', 'Expired'\][.]includes\(rate[.]status\)/)
  assert.match(detail, /const canRespondToRate = computed/)
  assert.match(detail, /\['Sent', 'RequestedByClient', 'Expired'\][.]includes\(rate[.]value[.]status\)/)
  assert.match(detail, /if \(!rate[.]value \|\| !canRespondToRate[.]value\) return/)
  assert.match(dashboard, /if \(!canRespondToRate\(rate\)\) return/)
  const modal = source('src/modules/dashboard/components/SellerRateDecisionModal.vue')
  assert.match(modal, /props[.]rate[.]status === 'Expired'/)
})

test('seller quote distinguishes logistics context from the published commercial revision', () => {
  assert.match(detail, /const sellerFields = computed/)
  assert.match(detail, /sellerFields\.weight\.value/)
  assert.match(detail, /sellerFields\.carrier\.value/)
  assert.match(detail, /referencia logística/)
  assert.match(detail, /No publicada en esta revisión/)
  assert.match(detail, /money\(rate.totalSaleAmount, rate\)/)
})
test('seller create, edit, duplicate and amendment hydration preserve individual equipment weights', () => {
  const weights = source('build/pricingFclUnitWeights20261015.ts')
  for (const flow of ['hydrateSellerRequestEdit', 'hydrateSellerRequestDuplicate', 'hydrateSellerModificationSource'])
    assert.ok(weights.includes(flow))
  assert.match(weights, /restoreRequestedFclContainers\(savedEquipment/)
  assert.match(weights, /restoreRequestedLandContainers\(savedEquipment/)
  assert.match(weights, /requestedForm\[shipmentModeForApi.value/)
  assert.match(weights, /Pesos individuales \(kg\)/)
})
