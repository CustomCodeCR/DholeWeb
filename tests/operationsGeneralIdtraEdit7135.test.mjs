import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
const detail = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
const api = readFileSync(new URL('../src/modules/operations/services/operationsApi.ts', import.meta.url), 'utf8')

test('origin route editor remains available without generic expediente edit UI', () => {
  assert.equal((detail.match(/v-for="key in visibleOriginRouteKeys"/g)||[]).length,1)
  assert.match(detail,/canEditGeneral.value = detail.status !== 'CANCELLED' && tabResponse.canEditGeneral === true/)
  assert.doesNotMatch(detail,/label="Editar expediente"/)
  assert.doesNotMatch(detail,/title="Editar expediente IDTRA"/)
  assert.doesNotMatch(detail,/@click="startGeneralEditing"/)
  assert.match(detail,/@click="startOriginEditing"/)
  assert.match(detail,/ref="originRouteHost"/)
  const save = detail.slice(detail.indexOf('async function saveOriginPlanning('),detail.indexOf('const weightUnitOptions'))
  assert.match(save,/isGeneral \? \{ expectedVersion: detail.version, generalEdit: true \}/)
  assert.match(save,/if \(!isGeneral\) \{\s*const originDetails/)
  assert.match(save,/if \(!isGeneral && weightDirty.value && !cargoEdit.value\)/)
  assert.match(save,/patch.assignmentStageId = editableAssignmentStage.value.id/)
  assert.match(save,/await load\(true\)/)
})

test('associated team replacement clears prior responsible instead of passing mismatched actor', () => {
  const rows = [{teamId:'old',userId:'original'}]
  const source = detail.slice(detail.indexOf('function setAssociatedTeam('),detail.indexOf('async function saveAssociatedTeams('))
  const set = runInNewContext(stripTypeScriptTypes(source + '\nsetAssociatedTeam'), {associatedTeamsDraft:{value:rows}})
  set(0,'new')
  assert.deepEqual(rows,[{teamId:'new',userId:''}])
})

test('associated team mutation uses snapshot version and refreshes authorized case; realtime stales draft', () => {
  assert.match(api,/associatedTeams: \(id: string\)/)
  assert.match(api,/updateAssociatedTeams:[\s\S]*associated-teams\x60, 'PUT', body/)
  assert.match(detail,/operationsApi.updateAssociatedTeams\(id, \{expectedVersion:snapshot.version, teams:associatedTeamsDraft.value.map\(\(\{teamId\}\) => \(\{teamId\}\)\)\}\)/)
  assert.match(detail,/if \(associatedTeamsEditing.value\) \{[\s\S]*?operationsApi.associatedTeams\(id\).then\(snapshot => \{[\s\S]*?\(snapshot.version !== base \|\| !snapshot.canManage\)\)[\s\S]*?associatedTeamsStale.value = true/)
  assert.match(detail,/associatedTeamsSnapshot.value.version === record.value\?\.version/)
  assert.match(detail,/associatedTeamsSnapshot.value = null; associatedTeamsDraft.value = \[\]; associatedTeamsEditing.value = false/)
})

test('request authorizes general case edits without Origin privilege and retains physical/team permissions', async () => {
  const scopesSource = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
  const scopes = scopesSource.slice(scopesSource.indexOf('export const OPERATIONS_SCOPES ='),scopesSource.indexOf('export const THIRD_PARTY_SCOPES =')).replace('export const', 'const')
  const runtime = api.slice(api.indexOf("type Method ="), api.indexOf('export interface CollaborationTeam')).replace('export function assertOperationsScope', 'function assertOperationsScope')
  let allowed = []
  let superAdmin = false
  let sent = 0
  class ApiError extends Error { constructor(message, path, method, status) { super(message); this.status = status } }
  const request = runInNewContext(stripTypeScriptTypes(scopes + runtime + '\nrequest'), {
    useAuthStore: () => ({ hasScope: scope => allowed.includes(scope), hasRole: role => superAdmin && role === 'SuperAdmin' }),
    fetchClient: async () => ++sent,
    ApiError,
  })
  const planning = '/api/operations/cases/id/origin/planning'
  const teams = '/api/operations/cases/id/associated-teams'
  const denied = (path, verb, body) => assert.rejects(request(path, verb, body), { status: 403 })
  for (const permission of ['operations.case.edit-general','operations.case.update']) {
    allowed = [permission]
    await request(planning, 'POST', { generalEdit: true })
    await denied(planning, 'POST', { generalEdit: false })
    await denied(teams, 'PUT', { teams: [] })
  }
  allowed = ['dhole.operations.origin.edit-planning']
  await request(planning, 'POST', { generalEdit: false })
  await denied(planning, 'POST', { generalEdit: true })
  allowed = ['operations.assignment.manage']
  await request(teams, 'PUT', { teams: [] })
  await denied(planning, 'POST', { generalEdit: true })
  allowed = []
  await request(teams, 'GET')
  await denied(teams, 'PUT', { teams: [] })
  superAdmin = true
  await request(planning, 'POST', { generalEdit: true })
  await request(teams, 'PUT', { teams: [] })
  assert.equal(sent, 7)
})

test('Transit route overview includes read-only connections without operational actions', () => {
  assert.match(api,/routeOverview\?: OperationsRouteOverviewLeg\[\]/)
  const card=detail.slice(detail.indexOf('data-transit-itinerary-card'),detail.indexOf('data-operations-tracking-card'))
  assert.match(card,/v-for="leg in transitRouteOverview"/)
  assert.match(card,/HUB Panamá/)
  assert.match(card,/HUB CRC/)
  const overview=card.slice(card.indexOf('v-for="leg in transitRouteOverview"'),card.indexOf('v-for="leg in transitOwnedLegs"'))
  assert.doesNotMatch(overview,/@click=|canConfirmActuals|canEditEstimates/)
})
