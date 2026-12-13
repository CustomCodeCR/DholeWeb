import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const source = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('Operations routes and origin actions use granular permissions', () => {
 const scopes = source('src/core/auth/scopes.ts')
 const api = source('src/modules/operations/services/operationsApi.ts')
 for (const [key, code] of [["aperturesViewCreateContext","dhole.operations.apertures.view-create-context"],["casesViewContacts","dhole.operations.cases.view-contacts"],["casesViewDetail","dhole.operations.cases.view-detail"],["casesViewExtractionJobs","dhole.operations.cases.view-extraction-jobs"],["dashboardView","dhole.operations.dashboard.view"],["casesViewTabs","dhole.operations.cases.view-tabs"],["casesViewTabsV2","dhole.operations.cases.view-tabs-v2"],["casesViewWorkspace","dhole.operations.cases.view-workspace"],["costsView","dhole.operations.costs.view"],["costsViewOrigin","dhole.operations.costs.view-origin"],["originConfirmWeight","dhole.operations.origin.confirm-weight"],["originViewProfile","dhole.operations.origin.view-profile"],["originEditPlanning","dhole.operations.origin.edit-planning"],["originEditProgress","dhole.operations.origin.edit-progress"],["apertureDraftsView","dhole.operations.aperture-drafts.view"],["apertureDraftsSave","dhole.operations.aperture-drafts.save"],["apertureDraftsDelete","dhole.operations.aperture-drafts.delete"],["originViewTransitionChecklist","dhole.operations.origin.view-transition-checklist"],["aperturesViewCompleteness","dhole.operations.apertures.view-completeness"],["aperturesViewDraft","dhole.operations.apertures.view-draft"]]) {
  assert.ok(scopes.includes(code))
  assert.ok(api.includes('OPERATIONS_SCOPES.granular.' + key))
 }
 assert.ok(api.includes('OPERATIONS_SCOPE_REQUIRED'))
 const view = source('src/modules/operations/views/OperationsCaseDetailView.vue')
 assert.ok(view.includes('if (!canEditOriginPlanning.value) return'))
 assert.ok(view.includes('if (!canEditOriginProgress.value) return'))
})
