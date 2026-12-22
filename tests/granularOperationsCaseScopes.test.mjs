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

test('global case reader can open core summary routes without granular grants, not costs, documents or writes', async () => {
 const { runInNewContext } = await import('node:vm')
 const { stripTypeScriptTypes } = await import('node:module')
 const { OPERATIONS_SCOPES } = await import('../src/core/auth/scopes.ts')
 const api = source('src/modules/operations/services/operationsApi.ts')
 const body = api.slice(api.indexOf('type Method ='), api.indexOf('export interface CollaborationTeam'))
 let grants = new Set(['operations.case.read', 'operations.case.read-all'])
 const request = runInNewContext(stripTypeScriptTypes(body.replace('export function assertOperationsScope', 'function assertOperationsScope')) + '\nrequest', {
   OPERATIONS_SCOPES, useAuthStore: () => ({hasScope: value => grants.has(value), hasRole: () => false}),
   ApiError: class extends Error { constructor(message, path, method, status, code) { super(message); this.status = status; this.code = code } },
   fetchClient: async (path, options) => ({path, method: options.method}),
 })
 const base = '/api/operations/cases/example'
 for (const suffix of ['', '/workspace', '/tabs', '/tabs/v2'])
   assert.equal((await request(base + suffix)).path, base + suffix)
 for (const suffix of ['/commercial/costs', '/commercial/costs/v2', '/documents/v2', '/origin/profile'])
   await assert.rejects(request(base + suffix), {code:'OPERATIONS_SCOPE_REQUIRED'})
 await assert.rejects(request(base + '/origin/progress', 'POST', {}), {code:'OPERATIONS_SCOPE_REQUIRED'})
 grants = new Set(['operations.case.read-all'])
 await assert.rejects(request(base + '/workspace'), {code:'OPERATIONS_SCOPE_REQUIRED'})
 grants = new Set(['operations.case.read'])
 await assert.rejects(request(base + '/workspace'), {code:'OPERATIONS_SCOPE_REQUIRED'})
 grants.add('dhole.operations.cases.view-workspace')
 assert.equal((await request(base + '/workspace')).path, base + '/workspace')
})
