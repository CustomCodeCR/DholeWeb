import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const operations = read('src/modules/pricing/views/PricingOperationsReviewsView.vue')
const sales = read('src/modules/pricing/views/PricingRateRequestResumeView.vue')
const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
const shared = read('src/modules/pricing/components/PricingSellerHandoffPreview.vue')
const wizard = read('src/modules/pricing/components/PricingAlternativeWizardCrystal.vue')
const transform = read('build/pricingSellerModificationWizard.ts')
test('both modification views retain the same handoff and quote editor', () => {
  for (const view of [operations, sales]) {
    assert.match(view, /<PricingSellerHandoffPreview/)
    assert.match(view, /<PricingAlternativeWizardCrystal/)
    assert.match(view, /:workflow-only="true"/)
    assert.match(view, /:workflow="\{/)
    assert.match(view, /@work-status=/)
  }
  assert.match(shared, /data-commercial-request-workflow/)
  assert.match(shared, /Estado visible para/)
  assert.match(shared, /Nadie más puede trabajar esta solicitud mientras esté activa/)
  assert.match(shared, /label="Trabajando"/)
  assert.match(shared, /label="Solicitado a proveedor"/)
})
test('EXW proposal is wired into the existing wizard and save guard', () => {
  assert.match(operations, /:operations-exw-draft="operationsExwDraft"/)
  assert.match(wizard, /function applyOperationsExwDraft/)
  assert.match(wizard, /syncExwPickupFromService\(\[point\]\)/)
  assert.match(wizard, /props.operationsExwDraft && !operationsExwMatches/)
  assert.match(transform, /props.operationsExwDraft/)
})
test('legacy service requests link to the authorized commercial comparison without fabricating historical evidence or opening an invalid lease', () => {
  assert.match(operations, /:comparison-only="!requestedReference"/)
  assert.match(operations, /query: \{ commercialReview: '1' \}/)
  assert.match(operations, /review\?\.serviceCode === 'QUOTE_DISCREPANCY'/)
  assert.match(operations, /projectOperationsHandoff\(originalReference.value, comparisonChanges.value\)/)
  assert.match(detail, /route.query.commercialReview === '1' \? 'QUO'/)
})

test('legacy linked EXW uses the same request lease and never enters the service-only decision form', () => {
  assert.match(operations, /else if \(canRecoverLegacyExw\(review\)\) void claimReview\(\)/)
  assert.match(operations, /result.recoveryPending === true/)
  assert.match(operations, /const recovered = needsHistoricalEvidence\(selected.value\) && isQuoteModification\(updated\)/)
  assert.match(operations, /if \(canEditReview\(updated\) && validLease.value\) showWizard.value = true/)
  assert.match(operations, /!pendingSavedRevision && !isLegacyExwPickup\(selected\)/)
})

 test('EXW recovery retains the commercial preview and bounds fallback retries without bypassing evidence', () => {
  assert.doesNotMatch(operations, /<DhCard v-if="isLegacyExwPickup\(selected\)" title="Solicitud de modificación · EXW"/)
  assert.doesNotMatch(operations, /<PricingSellerHandoffPreview\s+v-if="!isLegacyExwPickup\(selected\)"/)
  assert.match(operations, /elapsed >= 60000/)
  assert.match(operations, /elapsed >= 20000 && !recoveryRetried && validLease.value/)
  assert.match(operations, /recoveryRetried = true/)
  assert.match(operations, /if \(recoveryTimer\) window.clearInterval\(recoveryTimer\)/)
  assert.match(operations, /if \(canEditReview\(updated\) && validLease.value\) showWizard.value = true/)
})

test('reserved historical EXW opens the shared wizard only after evidence recovery', () => {
  assert.match(operations, /if \(legacy && needsHistoricalEvidence\(selected.value\)\) \{[\s\S]*?showWizard.value = true[\s\S]*?return/)
  assert.match(operations, /label="Modificar QUO"[^\n]*@click="openWizard"/)
  assert.match(operations, /async function openWizard\(\)[\s\S]*?canRecoverLegacyExw\(review\)[\s\S]*?validLease.value[\s\S]*?scrollIntoView/)
  assert.match(operations, /updated\.version >= selected\.value\.version && !saving\.value/)
  assert.match(operations, /updated.serviceCode !== selected.value.serviceCode/)
  assert.match(operations, /:key="'operations:' \+ selected.id" :rate-id="selected.acceptedOptionId"/)
  assert.match(operations, /:operations-evidence-ready="isQuoteModification\(selected\) && evidence.structured && appliedChanges.length > 0 && Boolean\(originalReference\)"/)
  assert.match(wizard, /async function saveRate\(\) \{\s+if \(props.operationsReviewId && !props.operationsEvidenceReady\) \{[\s\S]*?return/)
  assert.match(wizard, /props.operationsReviewId && !props.operationsLeaseValid/)
})

test('QUO uses shared multi-select and one atomic request for all catalog services', () => {
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.match(detail, /<DhMultiSelect v-model="quoteServiceDraft\.catalogServiceIds"/)
  assert.doesNotMatch(detail, /<DhSelect v-model="quoteServiceDraft\.catalogServiceId"/)
  assert.match(detail, /catalogServiceIds\.every\(id => quoteServiceOptions\.value\.some/)
  assert.match(detail, /draft\.retryKeys\[catalogServiceId\] \?\?= crypto\.randomUUID\(\)/)
  assert.match(detail, /const save = \(expectedVersion: number\) => operationsApi\.proposeQuoteServices\(draft\.caseId/)
  assert.match(detail, /expectedVersion, expectedQuoteOptionId: draft\.quoteOptionId/)
  assert.match(detail, /current\.sourceQuoteOptionId !== draft\.quoteOptionId[\s\S]*?saved = await save\(current\.version\)/)
  assert.match(api, /quoteProposalItems: Array<\{ catalogServiceId: string; idempotencyKey: string; remove\?: boolean \}>/)
})


test('cost-only Operations proposals open Screen 7 without regenerating the accepted lines', () => {
  assert.match(operations, /appliedChanges\.value\.every\(row => row\.field\.startsWith\('cost:'\)\)/)
  assert.match(operations, /:operations-cost-only="operationsCostOnly"/)
  assert.match(transform, /await applyOperationsCostDraft\(\)[\s\S]*?initialOperationsCostStepSet = true[\s\S]*?step\.value = 7/)
  assert.match(transform, /step\.value = props\.operationsCostOnly \? 7 : 5/)
  assert.match(wizard, /function rebuildRateLines\(\) \{[\s\S]*?if \(props\.operationsReviewId && props\.operationsCostOnly\) return/)
  assert.match(wizard, /for \(const match of matches\) \{\s*match\.line\.costAmount = match\.requested/)
})


test('final compiled P7 protects Operations costs before earlier LCL/land rebuild hooks', () => {
  const finalTransform = read('build/pricingP7Reconcile391.ts')
  assert.match(finalTransform, /function rebuildRateLines\(\) \{', 'function p7PresentOrReconcile391/)
  assert.match(finalTransform, /props\.operationsReviewId && props\.operationsCostOnly\) return/)
})


test('Operations uses the same completion route, exact accepted revision and a single verified wizard', () => {
  const panel = read('src/modules/pricing/components/PricingRateRequestsPanel.vue')
  const service = read('src/core/services/pricingService.ts')
  assert.match(panel, /name: 'pricing-rate-request-resume', params: \{ requestId: review.id \}, query: \{ source: 'operations' \}/)
  assert.match(sales, /<PricingOperationsReviewsView v-if="operationsReviewId"/)
  assert.match(sales, /if \(!operationsReviewId.value\) start\(requestId.value\)/)
  assert.match(operations, /PricingService.getRateRevisions\(review.acceptedOptionId, revision\)/)
  assert.match(operations, /watch\(\[\(\) => selected.value\?\.id, \(\) => selected.value\?\.acceptedOptionId, \(\) => evidence.value.revision\]/)
  assert.match(service, /acceptedReferenceRevision=/)
  assert.match(detail, /label="Solicitar modificación de costos"/)
  assert.match(detail, /@click="requestCommercialReview\(true\)"/)
  assert.match(detail, /costReviewRows/)
})

test('Operations full and cost-only review use the existing seller modification API and exact accepted option', () => {
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.ok(api.includes("'/api/pricing/seller-rates/' + encodeURIComponent(rateId) + '/modification-requests'"))
  assert.ok(api.includes('operations: { caseId: id, ...input }'))
  assert.ok(api.includes('OPERATIONS_REVIEW_QUOTE_MISMATCH'))
  assert.ok(detail.includes('}, record.value?.sourceQuoteOptionId ?? null)'))
  assert.ok(wizard.includes('props.operationsOtherChanges.length ||'))
  assert.ok(wizard.includes('props.operationsExpectedCostChanges !== props.operationsCostDraft.length + props.operationsAdditionalCostDraft.length'))
  assert.ok(wizard.includes('Ruta operativa incompleta'))
})


test('Operations measurements use the consolidated runtime without undeclared names in the original SFC', () => {
  const cargo = read('build/pricingConsolidatedCargo20261001.ts')
  const start = wizard.indexOf('function applyOperationsConsolidatedMeasurement(')
  const end = wizard.indexOf('function applyOperationsField(', start)
  assert.ok(start >= 0 && end > start)
  assert.match(wizard.slice(start, end), /void checkOnly/)
  assert.doesNotMatch(wizard.slice(start, end), /consolidatedCargoLines\.value|cargoDimensionToCm\(|lclPhysicalCbm\.value/)
  assert.ok(cargo.includes('code = code.replace(operationsMeasurementFallback,'))
  assert.ok(cargo.includes('const current = cargoDimensionToCm(line[key])'))
  assert.ok(cargo.includes('Math.abs(lclPhysicalCbm.value - requested)'))
})

 test('canonical historical requests without evidence also initiate recovery', () => {
  assert.match(operations, /function needsHistoricalEvidence/)
  assert.match(operations, /review.status === 'PENDING_REVIEW'/)
  assert.match(operations, /const legacy = needsHistoricalEvidence\(review\)/)
  assert.match(operations, /!recoveringLegacy.value \|\| !needsHistoricalEvidence\(selected.value\)/)
})

test('historical wizard never presents the unchanged quote as a recovered modification', () => {
  assert.match(operations, /v-if="showWizard && selected\.acceptedOptionId && isQuoteModification\(selected\) && evidence\.structured && \(appliedChanges\.length > 0 \|\| pendingNoApply\.length \|\| !!operationsDraftMounted\) && originalReference"/)
  assert.doesNotMatch(operations, /v-show="!evidence\.structured \|\| Boolean\(originalReference\)"/)
})


test('unrecovered historical review displays authoritative live case comparison without enabling unverified save', () => {
  assert.match(operations, /await operationsApi\.caseQuoteComparison\(review\.caseId\)/)
  assert.match(operations, /title="Comparación vigente del trámite"/)
  assert.match(operations, /:rows="liveRows"/)
  assert.match(operations, /legacyPricingReviewId: review\.id, legacyLeaseToken: reservation\.token/)
  assert.match(operations, /reviewId: review\.operationsRequestId/)
  assert.match(operations, /operationsRequestId: open\.id, caseId: review\.caseId/)
  assert.match(operations, /v-if="showWizard && selected\.acceptedOptionId && isQuoteModification\(selected\) && evidence\.structured/)
})


test('legacy entry automatically continues the exact existing commercial request using the shared completion route', () => {
  assert.match(operations, /if \(otherOpenReview\.value\) \{[\s\S]*?existingLookupDeadline = Date\.now\(\) \+ 60000[\s\S]*?void continueExistingComparison\(\)/)
  assert.match(operations, /target\.quoteId !== review\.quoteId \|\| target\.idtra !== review\.idtra/)
  assert.match(operations, /await router\.replace\(\{ name: 'pricing-rate-request-resume', params: \{ requestId: target\.id \}, query: \{ source: 'operations' \}/)
  assert.match(operations, /await operationsApi\.retryQuoteReviewDelivery\(review\.caseId, open\.id\)/)
  assert.match(operations, /if \(Date\.now\(\) >= existingLookupDeadline\)/)
  assert.match(operations, /existingLookupPending\.value && !liveRecoveryBusy\.value/)
  assert.match(sales, /<PricingOperationsReviewsView v-if="operationsReviewId" :key="operationsReviewId"/)
  assert.match(operations, /if \(canEvaluatePendingFields.value \|\| \(canEditReview\(review\) && !isAwaitingCommercialDecision\(review\)\)\) \{[\s\S]*?void claimReview\(\)/)
  assert.match(operations, /v-if="showWizard && selected\.acceptedOptionId && isQuoteModification\(selected\) && evidence\.structured/)
})
