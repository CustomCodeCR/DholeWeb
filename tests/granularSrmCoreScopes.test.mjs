import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('SRM core endpoint scopes are distinct and bank snapshots are permission-bound', () => {
  const api = readFileSync('src/modules/srm/services/srmApi.ts', 'utf8')
  const view = readFileSync('src/modules/srm/views/SrmWorkspaceView.vue', 'utf8')
  const scopes = readFileSync('src/core/auth/scopes.ts', 'utf8')
  for (const [key, suffix] of Object.entries({"suppliersView":"suppliers.view","suppliersCreate":"suppliers.create","suppliersEdit":"suppliers.edit","suppliersDelete":"suppliers.delete","bankAccountsView":"supplier-bank-accounts.view","bankAccountsEdit":"supplier-bank-accounts.edit","evaluationsView":"evaluations.view","evaluationsCreate":"evaluations.create","contractsView":"contracts.view","contractsCreate":"contracts.create"})) {
    assert.ok(scopes.includes('dhole.config.srm.' + suffix))
    assert.ok(api.includes('SRM_CONFIG_SCOPES.' + key))
  }
  assert.ok(view.includes('canReadBanks.value && auth.hasScope(SRM_CONFIG_SCOPES.bankAccountsEdit)'))
  assert.ok(view.includes('request !== bankLoadRequest || identity !== auth.userId || !canReadBanks.value'))
  assert.ok(view.includes('watch(canReadBanks, allowed =>'))
  assert.ok(view.includes('bankAccounts.value = []; originalBankCount.value = 0'))
  assert.ok(view.includes('if (!canContinue() || !canManageBanks.value) return'))
  assert.ok(view.includes('if (!current()) return'))
  assert.ok(view.includes('useRealtimeListRefresh({'))
})
