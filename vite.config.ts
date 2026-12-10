import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { pricingCustomsOnlyWizard } from './build/pricingCustomsOnlyWizard'
import { pricingSellerMultimodalStep3Fix } from './build/pricingSellerMultimodalStep3Fix'
import { pricingWizardLandModeTerminology } from './build/pricingWizardLandModeTerminology'
import { pricingWizardHistoricalValidity } from './build/pricingWizardHistoricalValidity'
import { pricingWizardFtlEditFreightRestore } from './build/pricingWizardFtlEditFreightRestore'
import { pricingFtlEditPreservationFinal } from './build/pricingFtlEditPreservationFinal'
import { pricingPersistedEditAttachments20261030 } from './build/pricingPersistedEditAttachments20261030'
import { pricingWizardStep5ValidityComments } from './build/pricingWizardStep5ValidityComments'
import { pricingWizardGeneratedTemplateIntegrity } from './build/pricingWizardGeneratedTemplateIntegrity'
import { pricingModificationSaveBindingGuard } from './build/pricingModificationSaveBindingGuard'
import { pricingMiamiOwnLclBreakdown } from './build/pricingMiamiOwnLclBreakdown'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { pricingRateUpdateWorkflow } from './build/pricingRateUpdateWorkflow'
import { pricingWizardLclCorrections } from './build/pricingWizardLclCorrections'
import { pricingLclSourceVisibilityFix } from './build/pricingLclSourceVisibilityFix'
import { pricingLclCostBreakdownUi } from './build/pricingLclCostBreakdownUi'
import { pricingWizardFixedAutomaticCostEditFix } from './build/pricingWizardFixedAutomaticCostEditFix'
import { pricingWizardEnhancementsScoped } from './build/pricingWizardEnhancementsScoped'
import { pricingWizardOwnLclLinePersistence } from './build/pricingWizardOwnLclLinePersistence'
import { pricingWizardPersistedLclHydration } from './build/pricingWizardPersistedLclHydration'
import { pricingWizardLclRouteContextFix } from './build/pricingWizardLclRouteContextFix'
import { pricingWizardUiParity } from './build/pricingWizardUiParity'
import { pricingWizardLclFclParityFix } from './build/pricingWizardLclFclParityFix'
import { pricingWizardSep02Requirements } from './build/pricingWizardSep02Requirements'
import { pricingWizardLclOptionalWeight } from './build/pricingWizardLclOptionalWeight'
import { pricingWizardLclFinalGuard } from './build/pricingWizardLclFinalGuard'
import { pricingWizardScreen09LclFix } from './build/pricingWizardScreen09LclFix'
import { pricingSellerRateRequests } from './build/pricingSellerRateRequests'
import { pricingSellerRequestEdit } from './build/pricingSellerRequestEdit'
import { pricingSellerModificationWizard } from './build/pricingSellerModificationWizard'
import { pricingSellerRequestDuplicate } from './build/pricingSellerRequestDuplicate'
import { pricingSellerPricingStepGuard } from './build/pricingSellerPricingStepGuard'
import { pricingFclUnitWeights20261015 } from './build/pricingFclUnitWeights20261015'
import { pricingFclMultiCarrierCosts20261015 } from './build/pricingFclMultiCarrierCosts20261015'
import { pricingFclInlandPerCarrier20261016 } from './build/pricingFclInlandPerCarrier20261016'
import { pricingSellerDelegatedRequests } from './build/pricingSellerDelegatedRequests'
import { pricingSellerRateRequestResponsibilities } from './build/pricingSellerRateRequestResponsibilities'
import { pricingWizardStep5RateFilter } from './build/pricingWizardStep5RateFilter'
import { pricingSellerOwnershipUi } from './build/pricingSellerOwnershipUi'
import { pricingSellerScopeAccess } from './build/pricingSellerScopeAccess'
import { pricingCommercialAutomation20260906Fixed } from './build/pricingCommercialAutomation20260906Fixed'
import { pricingRateRequestPoePodFix } from './build/pricingRateRequestPoePodFix'
import { pricingWizardStep3VisualRefresh } from './build/pricingWizardStep3VisualRefresh'
import { pricingWizardFclSplitSelector } from './build/pricingWizardFclSplitSelector'
import { pricingWizardFclDistributionOnly } from './build/pricingWizardFclDistributionOnly'
import { pricingSellerPodIntegrity } from './build/pricingSellerPodIntegrity'
import { pricingWizardFclRateBundles } from './build/pricingWizardFclRateBundles'
import { pricingWizardFclRateBundlesPreCompat, pricingWizardFclRateBundlesPostCompat } from './build/pricingWizardFclRateBundlesCompat'
import { pricingWizardDraftAutosave } from './build/pricingWizardDraftAutosave'
import { pricingWizardDraftEquipmentRestoreFix } from './build/pricingWizardDraftEquipmentRestoreFix'
import { pricingWizardDraftRestoreGuard } from './build/pricingWizardDraftRestoreGuard'
import { pricingRequirements20260908PreCompat } from './build/pricingRequirements20260908PreCompat'
import { pricingRequirements20260908 } from './build/pricingRequirements20260908'
import { pricingCargoHaulageKeywordFix } from './build/pricingCargoHaulageKeywordFix'
import { pricingCostMultiPortSelection } from './build/pricingCostMultiPortSelection'
import { pricingCostSelectedPartyContext } from './build/pricingCostSelectedPartyContext'
import { pricingWizardMixedCarrierExpiry } from './build/pricingWizardMixedCarrierExpiry'
import { pricingWizardFclExpiryChip } from './build/pricingWizardFclExpiryChip'
import { pricingWizardManualOceanFreight } from './build/pricingWizardManualOceanFreight'
import { pricingWizardMaritimePanamaFix } from './build/pricingWizardMaritimePanamaFix'
import { pricingWizardRouteTerminalTypes } from './build/pricingWizardRouteTerminalTypes'
import { pricingWizardLandPolish } from './build/pricingWizardLandPolish'
import { pricingWizardShipmentStyleParity } from './build/pricingWizardShipmentStyleParity'
import { pricingWizardLandScreen4Cleanup } from './build/pricingWizardLandScreen4Cleanup'
import { pricingFtlTariffMaster } from './build/pricingFtlTariffMaster'
import { pricingSellerVisibilityProduction } from './build/pricingSellerVisibilityProduction'
import { pricingRateRequestReporting } from './build/pricingRateRequestReporting'
import { pricingLandProviderCurrencyValue } from './build/pricingLandProviderCurrencyValue'
import { pricingFtlLandCostsFix } from './build/pricingFtlLandCostsFix'
import { pricingCommercialIdentityFields } from './build/pricingCommercialIdentityFields'
import { pricingCurrencyValueGuard } from './build/pricingCurrencyValueGuard'
import { pricingRateEditCreateParity } from './build/pricingRateEditCreateParity'
import { pricingRateUpdateSourceParity } from './build/pricingRateUpdateSourceParity'
import { pricingWizardSavedManualRates } from './build/pricingWizardSavedManualRates'
import { pricingWizardScreen5Stability } from './build/pricingWizardScreen5Stability'
import { pricingWizardManualRatesVisibilityFix } from './build/pricingWizardManualRatesVisibilityFix'
import { pricingWizardStep4NavigationHardFix } from './build/pricingWizardStep4NavigationHardFix'
import { pricingWizardManualFreightFinalUx } from './build/pricingWizardManualFreightFinalUx'
import { pricingApprovalWorkflowStable } from './build/pricingApprovalWorkflowStable'
import { pricingWizardPanamaContinuationCompat } from './build/pricingWizardPanamaContinuationCompat'
import { pricingWizardPanamaContinuation } from './build/pricingWizardPanamaContinuation'
import { pricingDuplicateRateRefreshWorkflow } from './build/pricingDuplicateRateRefreshWorkflow'
import { pricingWizardMixedFclFreightFix } from './build/pricingWizardMixedFclFreightFix'
import { pricingWizardScreen4CostSelectors } from './build/pricingWizardScreen4CostSelectors'
import { pricingCostOperationalConditions } from './build/pricingCostOperationalConditions'
import { pricingWizardRuntimeReferenceGuard } from './build/pricingWizardRuntimeReferenceGuard'
import { pricingAirLclCostFinalGuard } from './build/pricingAirLclCostFinalGuard'
import { pricingWizardMultipleDrafts } from './build/pricingWizardMultipleDrafts'
import { pricingWizardLclManualColoader } from './build/pricingWizardLclManualColoader'
import { pricingWizardLtlProviderParity } from './build/pricingWizardLtlProviderParity'
import { pricingLtlOptionalEditable } from './build/pricingLtlOptionalEditable'
import { pricingOwnLtlPanamaCosts } from './build/pricingOwnLtlPanamaCosts'
import { pricingPanamaFclOverweight } from './build/pricingPanamaFclOverweight'
import { pricingLclNoCarrierCostGuard } from './build/pricingLclNoCarrierCostGuard'
import { pricingCrmPreferredRuntimeGuard } from './build/pricingCrmPreferredRuntimeGuard'
import { pricingWizardBundleOnlyFinal } from './build/pricingWizardBundleOnlyFinal'
import { pricingP7Reconcile391 } from './build/pricingP7Reconcile391'
import { pricingOptionalChargesFinalGuard } from './build/pricingOptionalChargesFinalGuard'
import { pricingConsolidatedCargo20261001 } from './build/pricingConsolidatedCargo20261001'
import { pricingMiamiLclRules20261002 } from './build/pricingMiamiLclRules20261002'
import { pricingConsolidatedHeightLimits20261007 } from './build/pricingConsolidatedHeightLimits20261007'
import { pricingConsolidatedUnitConversions20261015 } from './build/pricingConsolidatedUnitConversions20261015'
import { pricingWizardLtlLclUiParity } from './build/pricingWizardLtlLclUiParity'

import { pricingWizardHaulageComparison20261008 } from './build/pricingWizardHaulageComparison20261008'
import { pricingLclColoaderAgentCosts20261009 } from './build/pricingLclColoaderAgentCosts20261009'
import { pricingAirLclFreightPerKg } from './build/pricingAirLclFreightPerKg'
import { pricingSellerRequestHideRateType } from './build/pricingSellerRequestHideRateType'
import { pricingExwFcaVariableCosts } from './build/pricingExwFcaVariableCosts'
import { pricingScreen7RemoveVariableLines } from './build/pricingScreen7RemoveVariableLines'
import { pricingCarrierMerchantChargeCompleteness } from './build/pricingCarrierMerchantChargeCompleteness'
import { pricingWizardLclGroupAgent } from './build/pricingWizardLclGroupAgent'
import { pricingWizardCompleteDraftNavigation } from './build/pricingWizardCompleteDraftNavigation'
import { pricingWizardScreen7CostChoice } from './build/pricingWizardScreen7CostChoice'
import { pricingRequiredFieldFinalFeedback } from './build/pricingRequiredFieldFinalFeedback'
import { pricingStep7FixedCostsAndCustoms } from './build/pricingStep7FixedCostsAndCustoms'

const appVersion: string = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
).version

// Expose the exact deployed version/build without requiring an authenticated API.
const versionManifestPlugin: Plugin = {
  name: 'dhole-version-manifest',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: JSON.stringify({
        version: appVersion,
        channel: process.env.VITE_RELEASE_CHANNEL || 'local',
        commit: (process.env.VITE_BUILD_SHA || '').slice(0, 12),
        builtAt: new Date().toISOString(),
      }, null, 2) + '\n',
    })
  },
}

export default defineConfig({
  // The running bundle compares this build against the uncached /version.json endpoint.
  define: { __DHOLE_WEB_VERSION__: JSON.stringify(appVersion) },
  plugins: [
    versionManifestPlugin,
    pricingWizardLclOptionalWeight(),
    pricingWizardSep02Requirements(),
    pricingWizardLclCorrections(),
    pricingLclSourceVisibilityFix(),
    pricingLclCostBreakdownUi(),
    pricingWizardFixedAutomaticCostEditFix(),
    pricingWizardEnhancementsScoped(),
    pricingWizardOwnLclLinePersistence(),
    pricingRateUpdateWorkflow(),
    pricingWizardLclRouteContextFix(),
    pricingWizardUiParity(),
    pricingWizardLclFclParityFix(),
    pricingWizardLclFinalGuard(),
    pricingWizardScreen09LclFix(),
    pricingSellerRateRequests(),
    pricingSellerDelegatedRequests(),
    pricingSellerRateRequestResponsibilities(),
    pricingWizardStep5RateFilter(),
    pricingSellerOwnershipUi(),
    pricingSellerScopeAccess(),
    pricingCommercialAutomation20260906Fixed(),
    pricingRateRequestPoePodFix(),
    pricingWizardStep3VisualRefresh(),
    pricingWizardFclSplitSelector(),
    pricingWizardFclDistributionOnly(),
    pricingSellerPodIntegrity(),
    pricingWizardFclRateBundlesPreCompat(),
    pricingWizardFclRateBundles(),
    pricingWizardFclRateBundlesPostCompat(),
    pricingWizardDraftAutosave(),
    pricingWizardDraftEquipmentRestoreFix(),
    pricingWizardDraftRestoreGuard(),
    pricingRequirements20260908PreCompat(),
    pricingRequirements20260908(),
    pricingCargoHaulageKeywordFix(),
    pricingCostMultiPortSelection(),
    pricingCostSelectedPartyContext(),
    pricingWizardMixedCarrierExpiry(),
    pricingWizardFclExpiryChip(),
    pricingWizardManualOceanFreight(),
    pricingWizardMaritimePanamaFix(),
    pricingWizardRouteTerminalTypes(),
    pricingWizardShipmentStyleParity(),
    pricingWizardLandScreen4Cleanup(),
    pricingFtlTariffMaster(),
    pricingSellerVisibilityProduction(),
    pricingRateRequestReporting(),
    pricingLandProviderCurrencyValue(),
    pricingFtlLandCostsFix(),
    pricingCommercialIdentityFields(),
    pricingCurrencyValueGuard(),
    pricingRateEditCreateParity(),
    pricingRateUpdateSourceParity(),
    pricingWizardSavedManualRates(),
    pricingWizardScreen5Stability(),
    pricingWizardManualRatesVisibilityFix(),
    pricingWizardStep4NavigationHardFix(),
    pricingWizardManualFreightFinalUx(),
    pricingApprovalWorkflowStable(),
    pricingWizardPanamaContinuationCompat(),
    pricingWizardPanamaContinuation(),
    pricingDuplicateRateRefreshWorkflow(),
    pricingWizardMixedFclFreightFix(),
    pricingWizardPersistedLclHydration(),
    pricingWizardLandPolish(),
    pricingWizardScreen4CostSelectors(),
    pricingCostOperationalConditions(),
    pricingWizardMultipleDrafts(),
    pricingWizardLclManualColoader(),
    pricingOptionalChargesFinalGuard(),
    pricingConsolidatedCargo20261001(),
    pricingMiamiLclRules20261002(),
    pricingConsolidatedHeightLimits20261007(),
    pricingConsolidatedUnitConversions20261015(),
    pricingWizardRuntimeReferenceGuard(),
    pricingAirLclCostFinalGuard(),
    pricingWizardLtlLclUiParity(),
    pricingWizardLtlProviderParity(),
    pricingLtlOptionalEditable(),
    pricingWizardHaulageComparison20261008(),
    pricingLclColoaderAgentCosts20261009(),
    pricingAirLclFreightPerKg(),
    pricingSellerRequestHideRateType(),
    pricingCustomsOnlyWizard(),
    pricingExwFcaVariableCosts(),
    pricingScreen7RemoveVariableLines(),
    pricingCarrierMerchantChargeCompleteness(),
    pricingWizardLandModeTerminology(),
    pricingSellerMultimodalStep3Fix(),
    pricingSellerRequestEdit(),
    pricingSellerModificationWizard(),
    pricingSellerRequestDuplicate(),
    pricingFclUnitWeights20261015(),
    pricingFclMultiCarrierCosts20261015(),
    pricingFclInlandPerCarrier20261016(),
    pricingMiamiOwnLclBreakdown(),
    pricingWizardLclGroupAgent(),
    pricingWizardCompleteDraftNavigation(),
    pricingWizardScreen7CostChoice(),
    pricingSellerPricingStepGuard(),
    // Last pricing transform: preserve historical shipment dates before Vue compilation.
    pricingWizardHistoricalValidity(),
    pricingWizardStep5ValidityComments(),
    pricingWizardGeneratedTemplateIntegrity(),
    pricingRequiredFieldFinalFeedback(),
    pricingStep7FixedCostsAndCustoms(),
    pricingWizardFtlEditFreightRestore(),
    pricingFtlEditPreservationFinal(),
    pricingPersistedEditAttachments20261030(),
    pricingModificationSaveBindingGuard(),
    // Final pricing rule: source Panama -> Costa Rica costs for own CFZ -> San José LTL.
    pricingOwnLtlPanamaCosts(),
    pricingPanamaFclOverweight(),
    // Final hard business gate: maritime LCL never inherits costs assigned to navieras.
    pricingLclNoCarrierCostGuard(),
    // Gate the final source after all Vite pricing rewrites; never silently lose CRM sales.
    pricingCrmPreferredRuntimeGuard(),
    // Run after every source rewrite, but before Vue compilation.
    // Final post-386/387/389 cost reconciliation, before Vue compilation.
    pricingWizardBundleOnlyFinal(),
    pricingP7Reconcile391(),
    // Assert the actual transformed P3 template, not only the original SFC.
    {
      name: 'dhole-pricing-incoterm-route-integrity',
      enforce: 'pre',
      transform(source, id) {
        if (id.includes('?') || !id.replaceAll('\\\\', '/').endsWith('/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue')) return null
        const start = source.indexOf('<div v-else-if="step === 3"')
        const end = source.indexOf('<div v-else-if="step === 4"', start)
        const panel = source.indexOf('data-incoterm-route-panel', start)
        if (start < 0 || end < 0 || panel < start || panel >= end
          || !source.includes('data-incoterm-route="ready"') || !source.includes('const incotermRoute = computed(')) {
          throw new Error('Pricing P3 lost its Incoterm route after source transforms')
        }
        // Only the dedicated browser-smoke build gets this fixture seam.
        if (process.env.DHOLE_PRICING_RUNTIME_SMOKE !== '1') return null
        const hook = `
defineExpose({
  async exerciseIncotermRoute(term: string, mode: Modality, shipment: string, direction: RateOperationType) {
    form.modality = mode
    form.shipmentMode = shipment
    await nextTickForPoe()
    catalogs.incoterms = [{ id: 'smoke-' + term, code: term, value: term, label: term } as CatalogItemSelectDto]
    form.incotermId = 'smoke-' + term
    pricingQuoteOperationOverride.value = direction
    step.value = 3
    await nextTickForPoe()
  },
})
`
        return { code: source.replace('</script>', hook + '</script>'), map: null }
      },
    },
    vue(),
    tailwindcss(),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Separate CI-only HTML entry for a real production/minified wizard mount.
  // The normal production build remains unchanged when this flag is absent.
  ...(process.env.DHOLE_PRICING_RUNTIME_SMOKE === '1'
    ? { build: { rollupOptions: { input: {
        app: fileURLToPath(new URL('./index.html', import.meta.url)),
        pricingSmoke: fileURLToPath(new URL('./tests/fixtures/pricing-wizard-smoke.html', import.meta.url)),
      } } } }
    : {}),
  server: { host: '0.0.0.0', port: 5173, strictPort: true },
  preview: { host: '0.0.0.0', port: 5173, strictPort: true },
})