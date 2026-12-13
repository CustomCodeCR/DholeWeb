import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('specialized SRM requests and UI actions use individual scope gates', () => {
  const api = readFileSync('src/modules/srm/services/srmApi.ts', 'utf8')
  const view = readFileSync('src/modules/srm/views/SrmWorkspaceView.vue', 'utf8')
  const scopes = readFileSync('src/core/auth/scopes.ts', 'utf8')
  for (const [name, suffix] of Object.entries({supplierTypesView:'supplier-types.view',legacyPartnersView:'legacy-partners.view',legacyPartnersImport:'legacy-partners.import',haciendaLookup:'hacienda.lookup'})) {
    assert.ok(scopes.includes("dhole.config.srm." + suffix))
    assert.ok(api.includes("requireSrmScope(SRM_CONFIG_SCOPES." + name + ")"))
  }
  assert.ok(view.includes('canReadLegacy.value ? SrmApi.legacyPartners()'))
  assert.ok(view.includes('!canImportLegacy.value || item.imported'))
  assert.ok(view.includes('!canImportLegacy || Boolean(importBusy)'))
  assert.ok(view.includes('version !== haciendaLookupVersion || !hasHaciendaScope.value'))
  assert.ok(view.includes('formVisible, hasHaciendaScope]'))
})
