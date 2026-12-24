import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('Dashboard selects Operations only with operations.case.read, independent of team management', () => {
  const root = read('src/modules/dashboard/views/DashboardView.vue')
  assert.match(root, /authStore\.hasScope\('operations\.case\.read'\)/)
  assert.match(root, /activeDashboardRole === 'operations' && canUseOperations/)
  assert.match(root, /<OperationsRoleDashboard/)
  assert.match(root, /selectedDashboardRole\.value === 'operations' && canUseOperations\.value/)
})

test('Operations dashboard uses scoped API aggregates, DhSelect and a route to the opening queue', () => {
  const view = read('src/modules/dashboard/components/OperationsRoleDashboard.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.match(api, /dashboard: \(teamId\?: string\)/)
  assert.match(api, /\/api\/operations\/dashboard/)
  assert.match(view, /operationsApi\.dashboard\(selectedTeamId\.value \|\| undefined\)/)
  assert.match(view, /<DhSelect v-model="selectedTeamId"/)
  assert.match(view, /path: '\/operations\/cases'/)
  assert.match(view, /teamId: selectedTeamId/)
  assert.match(view, /const current = \+\+requestId/)
})

test('Team directory and audit are directly accessible without nested settings', () => {
  const teams = read('src/modules/operations/views/OperationsTeamsView.vue')
  assert.match(teams, /<nav v-else/)
  assert.match(teams, /:aria-current="selectedGroup\?\.id === team\.id/)
  assert.match(teams, /<DhCard v-if="canAudit" :title="t\('operations\.audit'\)"/)
  assert.doesNotMatch(teams, /<details|v-model="poolSelection"/)
  assert.match(teams, /<DhMultiSelect v-else v-model="memberIds"/)
})

test('Overview translations exist in Spanish and English', () => {
  const messages = read('src/modules/operations/i18n.ts')
  assert.equal(messages.match(/dashboard: \{/g)?.length, 2)
  assert.match(messages, /heading: 'Aperturas y validaciones'/)
  assert.match(messages, /heading: 'Openings and validations'/)
})

test('Operations uses one consolidated heading and shares permitted role selector', () => {
  const root = read('src/modules/dashboard/views/DashboardView.vue')
  const operations = read('src/modules/dashboard/components/OperationsRoleDashboard.vue')
  assert.match(root, /v-if="activeDashboardRole !== 'operations'"/)
  assert.match(root, /<template #role-selector>/)
  assert.match(root, /<DhSelect/)
  assert.match(root, /@update:model-value="selectDashboardRole"/)
  assert.match(operations, /<slot name="role-selector"/)
  assert.match(operations, /lg:flex-row lg:items-end lg:justify-between/)
  assert.match(operations, /sm:max-w-\[320px\]/)
})

test('Dashboard does not show misleading zeros or stale team data during loading', () => {
  const operations = read('src/modules/dashboard/components/OperationsRoleDashboard.vue')
  assert.match(operations, /data\.value = null/)
  assert.match(operations, /const accessibleTeams = ref/)
  assert.match(operations, /accessibleTeams\.value = result\.teams/)
  assert.match(operations, /card\.value \?\? '—'/)
  assert.match(operations, /v-if="loading" role="status"/)
  assert.match(operations, /v-else-if="!data\?\.items\.length"/)
  assert.match(operations, /path: '\/operations\/cases'/)
  assert.doesNotMatch(operations, /py-10 text-center/)
})

test('Compact operations dashboard copy is translated in both languages', () => {
  const messages = read('src/modules/operations/i18n.ts')
  assert.match(messages, /workspace: 'Centro de operaciones'/)
  assert.match(messages, /workspace: 'Operations center'/)
  assert.match(messages, /emptyTitle: 'Sin aperturas para mostrar'/)
  assert.match(messages, /emptyTitle: 'No openings to display'/)
})


test('Operations dashboard subscribes to the existing SignalR Hub and reconciles after reconnect', () => {
  const view = read('src/modules/dashboard/components/OperationsRoleDashboard.vue')
  const hook = read('src/modules/operations/composables/useOperationsCaseRealtime.ts')
  assert.match(view, /useOperationsDashboardRealtime\(\(\) =>/)
  assert.match(view, /endpoint: '\/api\/operations\/dashboard', method: 'SIGNALR'/)
  assert.match(view, /refresh: \(\) => loadDashboard\(true\)/)
  assert.match(hook, /dashboard \? 'JoinDashboard' : 'JoinCase'/)
  assert.match(hook, /message\.target\?\.toLowerCase\(\) === 'operationsdashboardchanged'/)
  assert.match(hook, /message\.type === 3 && message\.invocationId === '1'/)
  assert.match(hook, /joined = true[\s\S]*?gate\.invalidate\('recovery'\)/)
  assert.match(hook, /createOperationsRealtimeReconciler\(reason => \{[\s\S]*?return onInvalidated\(id, reason\)/)
  assert.match(hook, /resolveGatewayBaseUrl\(import\.meta\.env\.VITE_API_URL\)/)
  const cases = read('src/modules/operations/views/OperationsCasesView.vue')
  assert.match(cases, /useOperationsDashboardRealtime\(invalidateList\)/)
  assert.match(cases, /endpoint: '\/api\/operations\/cases', method: 'SIGNALR'/)
  const nginx = read('nginx.conf')
  assert.match(nginx, /location = \/hubs\/operations\s*\{[\s\S]*?proxy_set_header Upgrade \$http_upgrade;/)
})

test('Team directory groups organization without changing authorization-bearing pool IDs', () => {
  const teams = read('src/modules/operations/views/OperationsTeamsView.vue')
  assert.match(teams, /case 'APERTURAS': case 'DOCUMENTACION': return 'documentation'/)
  assert.match(teams, /case 'Origen · Centroamérica': return 'regional'/)
  assert.match(teams, /case 'DESTINO_CO': case 'DESTINO_CW': case 'DESTINO_CR': case 'INVENTARIOS': return 'regional'/)
  assert.match(teams, /case 'Origen · Costa Rica': return 'costaRica'/)
  assert.match(teams, /case 'Origen · Panamá': return 'panama'/)
  assert.match(teams, /group\.key !== 'legacy'/)
  assert.match(teams, /pool\.companyId \+ ':' \+ key/)
  assert.match(teams, /openResponsibility\(pool\)/)
  assert.doesNotMatch(teams, /v-model="poolSelection"/)
  assert.match(teams, /operationsApi\.saveMember\(selected\.value\.id/)
})


test('Organizational team overview deduplicates members and preserves role and availability per responsibility', () => {
  const teams = read('src/modules/operations/views/OperationsTeamsView.vue')
  assert.match(teams, /const organizationMembers = computed/)
  assert.match(teams, /people\.get\(member\.userId\)/)
  assert.match(teams, /person\.responsibilities\.push\(\{ pool, member \}\)/)
  assert.match(teams, /v-for="person in organizationMembers" :key="person\.userId"/)
  assert.match(teams, /memberRole\(responsibility\.member\)/)
  assert.match(teams, /responsibility\.member\.isAvailable/)
  assert.match(teams, /openResponsibility\(responsibility\.pool, responsibility\.member\)/)
  assert.match(teams, /t\('operations\.organizationCapacityValue', \{ count: responsibility\.member\.capacityPoints \}\)/)
  assert.match(teams, /v-for="profile in permissionProfiles"/)
  assert.match(teams, /:event-contexts="auditContexts"/)
  assert.match(teams, /<DhModal :open="editor === 'responsibility'/)
  assert.match(teams, /operationsApi\.removeMember\(selected\.value\.id/)
  const messages = read('src/modules/operations/i18n.ts')
  assert.equal(messages.split('DESTINO_CR:').length - 1, 2)
  assert.equal(messages.split('organizationResponsibilitySettings:').length - 1, 2)
})


test('Current operator and unassigned cases are filtered by the server, not just the current page', () => {
  const cases = read('src/modules/operations/views/OperationsCasesView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.match(cases, /withoutOperator: operators\.value\.includes\('unassigned'\)/)
  assert.match(cases, /operatorIds: operators\.value\.filter/)
  assert.match(api, /params\.set\('withoutOperator', 'true'\)/)
  assert.match(api, /params\.set\('operatorIds', filters\.operatorIds\.join\(','\)\)/)
  assert.match(cases, /v-model="operators" label="Operativo"/)
  assert.match(cases, /row\.unassignedDepartments/)
  assert.match(api, /params\.set\('unassigned', 'true'\)/)
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  assert.match(detail, /workspaceResponsibility\(workspace.value\)/)
  const overview = read('src/modules/operations/utils/caseOverview.ts')
  assert.match(overview, /destination\(s\) && \(arrived \|\| stages\.some/)
  assert.match(overview, /workspace\.currentStageId !== undefined/)
  assert.match(detail, /Destino previsto\. La ejecución se habilita/)
  assert.match(detail, /checklistSummary\?\.plannedActivities/)
})


test('Organizational assignment explicitly selects coverage and uses one atomic server request', () => {
  const view = read('src/modules/operations/views/OperationsTeamsView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.match(view, /<DhMultiSelect v-model="groupPeopleIds"/)
  assert.match(view, /<DhCheckbox v-for="option in organizationResponsibilityOptions"/)
  assert.match(view, /toggleResponsibility\(option.value, \$event\)/)
  assert.match(view, /operationsApi\.addOrganizationMembers\(/)
  assert.match(view, /teamIds: \[\.\.\.new Set\(groupResponsibilityIds\.value\)\]/)
  assert.match(view, /if \(team\.organizationKey !== undefined\)/)
  assert.match(api, /\/api\/operations\/teams\/organization\/members\/bulk/)
})


test('All organizational information is visible in the workspace with scoped modal mutations', () => {
  const teams = read('src/modules/operations/views/OperationsTeamsView.vue')
  assert.doesNotMatch(teams, /<details|showAdvanced|poolSelection|departmentFilter/)
  assert.match(teams, /v-for="team in teamGroups"/)
  assert.match(teams, /v-for="leader in organizationLeaders"/)
  assert.match(teams, /v-for="pool in selectedGroup\.pools"/)
  assert.match(teams, /roles\.every\(r => r\.scopes\.includes\(scope\)\)/)
  assert.match(teams, /Promise\.allSettled\(pools\.map/)
  assert.match(teams, /if \(sequence !== auditSequence \|\| selectedGroup\.value\?\.id !== groupId\) return/)
  assert.match(teams, /editor === 'group'/)
  assert.match(teams, /editor === 'responsibility'/)
  assert.match(teams, /!canEditMember\(selectedMember\.value\)/)
})


test('Dashboard clears stale data when access to the selected pool is revoked', () => {
  const view = read('src/modules/dashboard/components/OperationsRoleDashboard.vue')
  const hook = read('src/modules/operations/composables/useOperationsCaseRealtime.ts')
  assert.match(view, /cause instanceof ApiError && \(cause.status === 401 \|\| cause.status === 403\)[\s\S]*?data.value = null/)
  assert.match(view, /!result.teams.some\(team => team.id === selectedTeamId.value\)/)
  assert.match(hook, /const revoke = \(\) => \{[\s\S]*?onInvalidated\(id, 'revoked'\)/)
})
