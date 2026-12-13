import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('cross-module SRM queries have independent permissions and do not overwrite existing payees on denial', () => {
  const api = readFileSync('src/modules/srm/services/srmApi.ts', 'utf8')
  const scopes = readFileSync('src/core/auth/scopes.ts', 'utf8')
  const pricing = readFileSync('src/modules/pricing/components/PricingCostFormDrawer.vue', 'utf8')
  const operations = readFileSync('src/modules/operations/views/OperationsCaseDetailView.vue', 'utf8')
  for (const [key, suffix] of Object.entries({"pricingSuppliersView":"pricing-suppliers.view","pricingSupplierCoverageView":"pricing-supplier-coverage.view","operationsRoadSupplierCoverageView":"operations-road-supplier-coverage.view"})) {
    assert.ok(scopes.includes('dhole.config.srm.' + suffix))
    assert.ok(api.includes('requireSrmScope(SRM_CONFIG_SCOPES.' + key + ')'))
  }
  assert.ok(pricing.includes('SrmApi.pricingSuppliers()'))
  assert.ok(pricing.includes('persistedCostId && canSelectPayee.value && !supplierLoadError.value'))
  assert.ok(pricing.includes('watch(canSelectPayee'))
  assert.ok(operations.includes('if (!current() || !canReadRoadSupplierCoverage.value) return'))
  assert.ok(operations.includes('watch([canReadRoadSupplierCoverage'))
})
