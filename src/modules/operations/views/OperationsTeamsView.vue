<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { UsersRound, RefreshCw, UserCheck, ShieldCheck, UserRoundPlus, Clock3, Layers3, Pencil, UserMinus, SlidersHorizontal, ChevronDown } from 'lucide-vue-next'
import OperationsAuditTimeline from '../components/OperationsAuditTimeline.vue'
import { DhBadge, DhButton, DhCheckbox, DhInput, DhSelect, DhMultiSelect } from '@/shared/components/atoms'
import { DhCard } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import { AUTH_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { useOperationsDashboardRealtime } from '../composables/useOperationsCaseRealtime'
import { operationsApi, type OperationsAudit, type OperationsTeam, type OperationsUser, type OperationsMember } from '../services/operationsApi'

const { t } = useI18n()
const auth = useAuthStore()
const canManage = computed(() => auth.hasScope('operations.team.manage'))
const canView = computed(() => canManage.value || auth.hasScope('operations.team.read'))
const canReadDirectory = computed(() => auth.hasScope(AUTH_SCOPES.operationsDirectory.view))
const canResolveAuditActors = computed(() => auth.hasScope(AUTH_SCOPES.operationsDirectory.auditActorsView))
const canAssign = computed(() => canReadDirectory.value && (canManage.value || auth.hasScope('operations.team.member.assign')))
const canRemove = computed(() => canManage.value || auth.hasScope('operations.team.member.remove'))
const canAudit = computed(() => auth.hasScope('operations.audit.read'))
const canManageLeadership = computed(() => ['SuperAdmin', 'SuperUsuario', 'SuperUser'].some(role => auth.hasRole(role)))
const teams = ref<OperationsTeam[]>([])
const users = ref<OperationsUser[]>([])
const knownUsers = ref<OperationsUser[]>([])
const selectedId = ref('')
const selected = computed(() => teams.value.find(team => team.id === selectedId.value))
const departmentFilter = ref('')
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const success = ref('')
const history = ref<OperationsAudit[]>([])
const auditPeople = ref<OperationsUser[]>([])
const auditDisplayUsers = computed(() => [...users.value, ...auditPeople.value])
const memberIds = ref<string[]>([])
const groupPeopleIds = ref<string[]>([])
const groupResponsibilityIds = ref<string[]>([])
const groupCapacity = ref(10)
const groupAvailable = ref(true)
const memberId = ref('')
const capacity = ref(10)
const roleCode = ref('OPERATOR')
const roleOrder = ['LOGISTICS_MANAGER', 'OPERATIONS_HEAD', 'FINANCE_HEAD', 'ORIGIN_SUPERVISOR', 'TEAM_SUPERVISOR', 'OPERATOR']
const isLeadership = (role: string) => ['LOGISTICS_MANAGER', 'OPERATIONS_HEAD', 'FINANCE_HEAD', 'ORIGIN_SUPERVISOR'].includes(role)
const isSupervisor = computed(() => roleCode.value !== 'OPERATOR')
const memberRole = (member: OperationsMember) => member.roleCode || (member.isSupervisor ? 'TEAM_SUPERVISOR' : 'OPERATOR')
const roleLabel = (role: string) => t('operations.teamRoles.' + role)
const isAvailable = ref(true)
const showAdvanced = ref(false)
const removingMemberId = ref('')

const departmentCodes = ['APERTURAS', 'COORDINACION_ORIGEN', 'DOCUMENTACION', 'TRANSITO', 'PANAMA', 'COSTA_RICA', 'DESTINO_NI', 'DESTINO_HN', 'DESTINO_SV', 'DESTINO_GT', 'DESTINO_CO', 'DESTINO_CW', 'DESTINO_CR', 'FINANZAS', 'INVENTARIOS', 'CUENTAS_CORPORATIVAS', 'PRICING']
const catalogKeys: Record<string, string> = {
  'Aperturas': 'aperture',
  'Origen · Estados Unidos': 'usa',
  'Origen · FCL internacional': 'fcl',
  'Origen · LCL y Aéreo internacional': 'lclAir',
  'Origen · Transporte terrestre': 'land',
  'Origen · Centroamérica': 'centralAmerica',
  'Origen · Costa Rica': 'originCr',
  'Origen · Panamá': 'originPa',
  'Origen · Tránsito': 'originTransit',
  'Documentación': 'documents',
  'Tránsito': 'transit',
  'Operaciones Panamá': 'panama',
  'Operaciones Costa Rica': 'costaRica',
  'Operaciones Colombia': 'colombia',
  'Operaciones Curazao': 'curacao',
  'Finanzas': 'finance',
  'Inventarios Regionales': 'inventory',
  'Cuentas Corporativas': 'corporate',
  'Pricing': 'pricing',
}
// Organizational teams and technical assignment queues are different concepts.
// Never merge authorization-bearing team IDs or transfer members implicitly.
const organizationOrder = ['documentation', 'usa', 'fcl', 'lclAir', 'regional', 'costaRica', 'panama', 'transit', 'finance', 'pricing', 'corporate', 'legacy'] as const
type OrganizationKey = typeof organizationOrder[number]
type OrganizationGroup = { id: string; key: OrganizationKey; companyId: string; pools: OperationsTeam[] }
function organizationKey(team: OperationsTeam): OrganizationKey {
  // Prefer the server's authoritative classification; fallback keeps mixed-version staging readable.
  if (team.organizationKey !== undefined)
    return organizationOrder.includes(team.organizationKey as OrganizationKey) ? team.organizationKey as OrganizationKey : 'legacy'
  if (team.departmentCode === 'COORDINACION_ORIGEN') {
    switch (team.name) {
      case 'Origen · Estados Unidos': return 'usa'
      case 'Origen · FCL internacional': return 'fcl'
      case 'Origen · LCL y Aéreo internacional': return 'lclAir'
      case 'Origen · Centroamérica': return 'regional'
      case 'Origen · Costa Rica': return 'costaRica'
      case 'Origen · Panamá': return 'panama'
      case 'Origen · Tránsito': return 'transit'
      default: return 'legacy'
    }
  }
  switch (team.departmentCode) {
    case 'APERTURAS': case 'DOCUMENTACION': return 'documentation'
    case 'COSTA_RICA': return 'costaRica'
    case 'PANAMA': return 'panama'
    case 'DESTINO_GT': case 'DESTINO_SV': case 'DESTINO_HN': case 'DESTINO_NI':
    case 'DESTINO_CO': case 'DESTINO_CW': case 'DESTINO_CR': case 'INVENTARIOS': return 'regional'
    case 'TRANSITO': return 'transit'
    case 'FINANZAS': return 'finance'
    case 'PRICING': return 'pricing'
    case 'CUENTAS_CORPORATIVAS': return 'corporate'
    default: return 'legacy'
  }
}
const teamGroups = computed(() => {
  const groups = new Map<string, OrganizationGroup>()
  for (const pool of teams.value) {
    const key = organizationKey(pool)
    const id = pool.companyId + ':' + key
    const group = groups.get(id)
    if (group) group.pools.push(pool)
    else groups.set(id, { id, key, companyId: pool.companyId, pools: [pool] })
  }
  return [...groups.values()].sort((a, b) => organizationOrder.indexOf(a.key) - organizationOrder.indexOf(b.key))
})
const groupName = (key: OrganizationKey) => t('operations.organizationTeams.' + key)
const groupMemberCount = (group: OrganizationGroup) => new Set(group.pools.flatMap(pool => pool.members.map(member => member.userId))).size
const groupActive = (group: OrganizationGroup) => group.pools.some(pool => pool.isActive)
const selectedGroup = computed(() => teamGroups.value.find(group => group.pools.some(pool => pool.id === selectedId.value)))
// A person may have different roles and availability in different responsibilities.
const organizationMembers = computed(() => {
  const people = new Map<string, { userId: string; responsibilities: { pool: OperationsTeam; member: OperationsMember }[] }>()
  for (const pool of selectedGroup.value?.pools ?? []) {
    for (const member of pool.members) {
      const person = people.get(member.userId) ?? { userId: member.userId, responsibilities: [] }
      person.responsibilities.push({ pool, member })
      people.set(member.userId, person)
    }
  }
  return [...people.values()].sort((a, b) => nameFor(a.userId).localeCompare(nameFor(b.userId)))
})
const officialTeamCount = computed(() => teamGroups.value.filter(group => group.key !== 'legacy').length)
const legacyPoolCount = computed(() => teamGroups.value.filter(group => group.key === 'legacy').reduce((count, group) => count + group.pools.length, 0))
function teamName(team: OperationsTeam): string {
  return catalogKeys[team.name] ? t('operations.catalog.' + catalogKeys[team.name]) : team.name
}
function departmentName(code: string): string {
  return departmentCodes.includes(code) ? t('operations.departments.' + code) : code
}
function nameFor(id: string): string {
  const user = knownUsers.value.find(candidate => candidate.id === id) ?? users.value.find(candidate => candidate.id === id)
  return user?.displayName || user?.userName || id.slice(0, 8)
}
function initials(id: string): string {
  return nameFor(id).split(/\s+/).map(part => part[0] ?? '').slice(0, 2).join('').toUpperCase()
}
function memberLabel(count: number): string {
  return t(count === 1 ? 'operations.memberOne' : 'operations.memberCount', { count })
}
const departments = computed(() => [
  { label: t('operations.allDepartments'), value: '' },
  ...organizationOrder.filter(key => teamGroups.value.some(group => group.key === key))
    .map(value => ({ label: groupName(value), value })),
])
const filteredGroups = computed(() => teamGroups.value.filter(group =>
  !departmentFilter.value || group.key === departmentFilter.value))
const filteredTeams = computed(() => filteredGroups.value.flatMap(group => group.pools))
const multipleCompanies = computed(() => new Set(teams.value.map(team => team.companyId)).size > 1)
const groupLabel = (group: OrganizationGroup) => groupName(group.key) + (multipleCompanies.value ? ' · ' + group.companyId.slice(0, 8) : '')
const teamOptions = computed(() => filteredGroups.value.map(group => ({
  value: group.id,
  label: groupLabel(group) + ' · ' + memberLabel(groupMemberCount(group)),
})))
function chooseGroup(id: string) {
  const group = filteredGroups.value.find(candidate => candidate.id === id)
  if (!group || selectedGroup.value?.id === id) return
  chooseTeam((group.pools.find(pool => pool.isActive) ?? group.pools[0])?.id ?? '')
}
const teamSelection = computed({
  get: () => selectedGroup.value?.id ?? '',
  set: (value: string) => chooseGroup(value),
})
const poolOptions = computed(() => (selectedGroup.value?.pools ?? []).map(pool => ({
  value: pool.id,
  label: teamName(pool) + ' · ' + departmentName(pool.departmentCode),
})))
const organizationResponsibilityOptions = computed(() => (selectedGroup.value?.pools ?? [])
  .filter(pool => pool.isActive)
  .map(pool => ({ value: pool.id, label: teamName(pool) + ' · ' + departmentName(pool.departmentCode) })))
const organizationPeopleOptions = computed(() => users.value.map(user => ({
  value: user.id, label: user.displayName + ' (' + user.userName + ')',
})).sort((a, b) => a.label.localeCompare(b.label)))
const groupBatchValid = computed(() => Boolean(selectedGroup.value && selectedGroup.value.key !== 'legacy' &&
  groupPeopleIds.value.length > 0 && groupPeopleIds.value.length <= 100 &&
  groupPeopleIds.value.every(id => organizationPeopleOptions.value.some(option => option.value === id)) &&
  groupResponsibilityIds.value.length > 0 && groupResponsibilityIds.value.length <= 20 &&
  groupResponsibilityIds.value.every(id => organizationResponsibilityOptions.value.some(option => option.value === id)) &&
  groupPeopleIds.value.length * groupResponsibilityIds.value.length <= 1000 &&
  Number.isFinite(groupCapacity.value) && groupCapacity.value >= 0.5 && groupCapacity.value <= 10000))
const poolSelection = computed({
  get: () => selectedId.value,
  set: (value: string) => chooseTeam(value),
})
const activeTeams = computed(() => teamGroups.value.filter(group => group.key !== 'legacy' && groupActive(group)).length)
const activeMembers = computed(() => new Set(teams.value.filter(team => team.isActive)
  .flatMap(team => team.members.filter(member => member.isAvailable).map(member => member.userId))).size)
const members = computed(() => [...(selected.value?.members ?? [])]
  .sort((a, b) => nameFor(a.userId).localeCompare(nameFor(b.userId))))
const options = computed(() => {
  const assigned = new Set(members.value.map(member => member.userId))
  const pinned = knownUsers.value.filter(user => memberIds.value.includes(user.id))
  const eligible = new Map([...users.value, ...pinned].map(user => [user.id, user]))
  return [...eligible.values()]
    .filter(user => !assigned.has(user.id))
    .map(user => ({ label: user.displayName + ' (' + user.userName + ')', value: user.id }))
    .sort((a, b) => a.label.localeCompare(b.label))
})
const selectedMember = computed(() => members.value.find(member => member.userId === memberId.value))
const profiles = computed<Record<string, string[]>>(() => selected.value?.roleProfiles ?? {
  OPERATOR: selected.value?.operatorScopes ?? [],
  TEAM_SUPERVISOR: selected.value?.supervisorScopes ?? [],
})
const roleOptions = computed(() => roleOrder
  .filter(role => Object.prototype.hasOwnProperty.call(profiles.value, role))
  .filter(role => !isLeadership(role) || canManageLeadership.value)
  .filter(role => role !== 'TEAM_SUPERVISOR' || !selected.value?.roleProfiles ||
    (selectedMember.value && memberRole(selectedMember.value) === role))
  .map(value => ({ value, label: roleLabel(value) })))
const displayedProfiles = computed(() => roleOrder
  .filter(role => Object.prototype.hasOwnProperty.call(profiles.value, role))
  .filter(role => role !== 'TEAM_SUPERVISOR' || members.value.some(member => memberRole(member) === role))
  .map(role => ({ label: roleLabel(role), scopes: profiles.value[role] ?? [] })))
const memberGroups = computed(() => roleOrder
  .map(role => ({ role, people: members.value.filter(member => memberRole(member) === role) }))
  .filter(group => group.people.length))
const canEditMember = (member: OperationsMember) => canAssign.value &&
  (!isLeadership(memberRole(member)) || canManageLeadership.value)
const canRemoveMember = (member: OperationsMember) => canRemove.value &&
  (!isLeadership(memberRole(member)) || canManageLeadership.value)
const allMembers = computed(() => new Set(teams.value.filter(team => team.isActive)
  .flatMap(team => team.members.map(member => member.userId))).size)
const availableReviewers = computed(() => selected.value?.members.filter(member => member.isAvailable).length ?? 0)

function fail(value: unknown) {
  error.value = value instanceof Error ? value.message : t('operations.saveError')
}
function clearForm() {
  memberId.value = ''
  memberIds.value = []
  capacity.value = 10
  roleCode.value = 'OPERATOR'
  isAvailable.value = true
  showAdvanced.value = false
}
async function reload() {
  loading.value = true
  try {
    teams.value = await operationsApi.teams()
    if (!filteredTeams.value.some(team => team.id === selectedId.value))
      selectedId.value = filteredTeams.value[0]?.id ?? ''
    await loadAudit()
  } catch (value) { fail(value) }
  finally { loading.value = false }
}
async function searchUsers() {
  if (!canReadDirectory.value) { users.value = []; knownUsers.value = []; return }
  try {
    const result = await operationsApi.users()
    if (!canReadDirectory.value) return
    users.value = result.items
    const byId = new Map(knownUsers.value.map(user => [user.id, user]))
    for (const user of result.items) byId.set(user.id, user)
    knownUsers.value = [...byId.values()]
  } catch (value) { fail(value) }
}
async function loadAudit() {
  const teamId = selectedId.value
  history.value = []
  auditPeople.value = []
  if (canAudit.value && teamId) {
    try {
      const events = await operationsApi.teamAudit(teamId)
      if (selectedId.value !== teamId) return
      history.value = events
      if (!canResolveAuditActors.value) return
      const ids = [...new Set(events.map(event => event.actorUserId))]
      const people = await operationsApi.auditActors(ids)
      if (selectedId.value === teamId && canResolveAuditActors.value) auditPeople.value = people.items
    } catch (value) { fail(value) }
  }
}
function chooseTeam(id: string) {
  selectedId.value = filteredTeams.value.some(team => team.id === id) ? id : ''
  removingMemberId.value = ''
  clearForm()
  void loadAudit()
}
function editMember(member: OperationsMember) {
  if (!canEditMember(member)) return
  memberIds.value = []
  memberId.value = member.userId
  capacity.value = member.capacityPoints
  roleCode.value = memberRole(member)
  isAvailable.value = member.isAvailable
  showAdvanced.value = true
}
async function saveMember() {
  if (!selected.value || busy.value || !canAssign.value ||
      !Number.isFinite(capacity.value) || capacity.value < 0.5 || capacity.value > 10000) return
  const editing = Boolean(selectedMember.value)
  const pendingIds = [...new Set(memberIds.value)]
  if (editing ? !memberId.value : pendingIds.length === 0) return
  if (!roleOptions.value.some(option => option.value === roleCode.value)) return
  error.value = ''
  success.value = ''
  busy.value = true
  try {
    if (editing) {
      await operationsApi.saveMember(selected.value.id, {
        userId: memberId.value, capacityPoints: capacity.value,
        roleCode: roleCode.value, isSupervisor: isSupervisor.value, isAvailable: !isLeadership(roleCode.value) && isAvailable.value,
      })
      success.value = t('operations.updated')
    } else {
      const result = await operationsApi.addMembers(selected.value.id, {
        userIds: pendingIds, capacityPoints: capacity.value,
        roleCode: roleCode.value, isSupervisor: isSupervisor.value, isAvailable: !isLeadership(roleCode.value) && isAvailable.value,
      })
      success.value = t('operations.assignedBatch', { count: result.assigned })
    }
    clearForm()
    await Promise.all([reload(), searchUsers()])
  } catch (value) { fail(value) }
  finally { busy.value = false }
}
function clearGroupForm() {
  groupPeopleIds.value = []
  groupResponsibilityIds.value = []
  groupCapacity.value = 10
  groupAvailable.value = true
}
async function saveOrganizationMembers() {
  if (!canAssign.value || busy.value || !groupBatchValid.value) return
  const groupId = selectedGroup.value?.id
  busy.value = true
  error.value = ''
  success.value = ''
  try {
    const result = await operationsApi.addOrganizationMembers({
      userIds: [...new Set(groupPeopleIds.value)],
      teamIds: [...new Set(groupResponsibilityIds.value)],
      capacityPoints: groupCapacity.value, isAvailable: groupAvailable.value,
    })
    if (selectedGroup.value?.id === groupId) clearGroupForm()
    success.value = t('operations.organizationAssigned', { count: result.assigned, skipped: result.skippedExisting })
    await Promise.all([reload(), searchUsers()])
  } catch (value) { fail(value) }
  finally { busy.value = false }
}
async function removeMember(userId: string) {
  if (!selected.value || !canRemove.value || busy.value) return
  const member = members.value.find(item => item.userId === userId)
  if (!member || !canRemoveMember(member)) return
  if (removingMemberId.value !== userId) {
    removingMemberId.value = userId
    return
  }
  error.value = ''
  busy.value = true
  try {
    await operationsApi.removeMember(selected.value.id, userId)
    removingMemberId.value = ''
    if (memberId.value === userId) clearForm()
    await reload()
    success.value = t('operations.removed')
  } catch (value) { fail(value) }
  finally { busy.value = false }
}
async function toggleTeam() {
  if (!selected.value || !canManage.value || busy.value) return
  error.value = ''
  busy.value = true
  try {
    await operationsApi.setTeamActive(selected.value.id, !selected.value.isActive)
    await reload()
    success.value = t('operations.updated')
  } catch (value) { fail(value) }
  finally { busy.value = false }
}
async function initialize() {
  if (canManage.value) {
    try { await operationsApi.initializeTeams() }
    catch (value) { fail(value) }
  }
  await Promise.all([reload(), searchUsers()])
}
watch(canReadDirectory, () => { void searchUsers() })
watch(canResolveAuditActors, () => { void loadAudit() })
watch(() => selectedGroup.value?.id, clearGroupForm)
watch(departmentFilter, () => {
  if (!filteredTeams.value.some(team => team.id === selectedId.value)) chooseTeam(filteredTeams.value[0]?.id ?? '')
})
watch(() => auth.userId, () => { teams.value = []; selectedId.value = ''; knownUsers.value = []; users.value = []; history.value = []; auditPeople.value = []; clearForm(); clearGroupForm(); void reload(); void searchUsers() })
watch(roleCode, (role, previous) => {
  if (isLeadership(role)) isAvailable.value = false
  else if (isLeadership(previous)) isAvailable.value = true
})
useRealtimeListRefresh({ prefixes: ['/api/operations/teams'], refresh: reload })
useOperationsDashboardRealtime(() => {
  window.dispatchEvent(new CustomEvent('dhole:data:changed', {
    detail: { endpoint: '/api/operations/teams', method: 'SIGNALR' },
  }))
})
onMounted(initialize)
</script>

<template>
  <div class="mx-auto w-full max-w-[1600px] space-y-5 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
    <DhPageHeader :title="t('operations.teamsTitle')" :subtitle="t('operations.teamsSubtitle')" :icon="UsersRound" :hide-excel-export="true">
      <template #actions>
        <RouterLink to="/operations/apertures"><DhButton :label="t('operations.goToApertures')" variant="secondary" :icon="Layers3" /></RouterLink>
        <DhButton :label="t('operations.refresh')" variant="secondary" :icon="RefreshCw" :loading="loading" @click="reload" />
      </template>
    </DhPageHeader>

    <div v-if="error" role="alert" class="rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-600 dark:text-red-300">{{ error }}</div>
    <div v-if="success" role="status" class="rounded-2xl border border-green-500/25 bg-green-500/10 px-4 py-3 text-sm font-semibold text-green-700 dark:text-green-300">{{ success }}</div>

    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <DhCard padding="sm"><p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('operations.totalTeams') }}</p><p class="mt-2 text-3xl font-black text-[var(--dh-text)]">{{ officialTeamCount }}</p></DhCard>
      <DhCard padding="sm"><p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('operations.activeTeams') }}</p><p class="mt-2 text-3xl font-black text-[var(--dh-text)]">{{ activeTeams }}</p></DhCard>
      <DhCard padding="sm"><p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('operations.totalPeople') }}</p><p class="mt-2 text-3xl font-black text-[var(--dh-text)]">{{ allMembers }}</p></DhCard>
      <DhCard padding="sm"><p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('operations.availablePeople') }}</p><p class="mt-2 text-3xl font-black text-[var(--dh-text)]">{{ activeMembers }}</p></DhCard>
    </div>

    <div class="grid items-start gap-4 lg:grid-cols-[minmax(300px,0.88fr)_minmax(0,2.12fr)]">
      <DhCard :title="t('operations.teamsDirectory')" :subtitle="t('operations.teamsDirectoryHint')" :icon="UsersRound">
        <div class="space-y-3">
          <DhSelect v-model="departmentFilter" :label="t('operations.organizationTeamFilter')" :options="departments" :placeholder="''" />
          <p v-if="legacyPoolCount" role="status" class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.legacyPoolsHint', { count: legacyPoolCount }) }}</p>
          <div class="lg:hidden">
            <DhSelect v-model="teamSelection" :label="t('operations.selectTeam')" :options="teamOptions" :placeholder="t('operations.teamChoosePlaceholder')" :disabled="loading || !filteredTeams.length" />
          </div>
          <p v-if="!loading && !teams.length" class="py-6 text-center text-sm text-[var(--dh-text-muted)]">{{ t('operations.teamEmptyHint') }}</p>
          <p v-else-if="!filteredTeams.length" class="py-6 text-center text-sm text-[var(--dh-text-muted)]">{{ t('operations.teamSearchEmpty') }}</p>
          <nav v-else :aria-label="t('operations.selectTeam')" class="hidden max-h-[62vh] space-y-2 overflow-y-auto pr-1 lg:block">
            <button v-for="team in filteredGroups" :key="team.id" type="button"
              class="flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)]"
              :class="selectedGroup?.id === team.id
                ? 'border-[var(--dh-primary)] bg-[var(--dh-input)] shadow-sm'
                : 'border-[var(--dh-border)] hover:border-[var(--dh-primary)] hover:bg-[var(--dh-input)]'"
              :aria-current="selectedGroup?.id === team.id ? 'true' : undefined" @click="chooseGroup(team.id)">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl dh-bg-primary-soft text-[var(--dh-primary)]">
                <UsersRound class="h-5 w-5" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-bold text-[var(--dh-text)]">{{ groupLabel(team) }}</span>
                <span class="mt-1 block truncate text-xs text-[var(--dh-text-muted)]">{{ memberLabel(groupMemberCount(team)) }}</span>
              </span>
              <span class="h-2 w-2 shrink-0 rounded-full" :class="groupActive(team) ? 'bg-emerald-500' : 'bg-gray-400'" />
            </button>
          </nav>
        </div>
      </DhCard>

      <div v-if="selected" class="space-y-4">
        <DhCard v-if="selectedGroup" :title="groupLabel(selectedGroup)" :subtitle="t('operations.organizationOverviewHint')" :icon="UsersRound">
          <div class="flex flex-wrap gap-2">
            <DhBadge :variant="groupActive(selectedGroup) ? 'success' : 'neutral'">{{ groupActive(selectedGroup) ? t('operations.active') : t('operations.inactive') }}</DhBadge>
            <DhBadge variant="primary">{{ memberLabel(organizationMembers.length) }}</DhBadge>
          </div>
          <div class="mt-4 space-y-2">
            <h3 class="text-sm font-black text-[var(--dh-text)]">{{ t('operations.organizationResponsibilities') }}</h3>
            <div class="flex flex-wrap gap-2">
              <DhBadge v-for="pool in selectedGroup.pools" :key="pool.id" :variant="pool.isActive ? 'neutral' : 'warning'">{{ teamName(pool) }}<template v-if="!pool.isActive"> · {{ t('operations.inactive') }}</template></DhBadge>
            </div>
          </div>
          <div class="mt-5 space-y-3 border-t border-[var(--dh-border)] pt-4">
            <h3 class="text-sm font-black text-[var(--dh-text)]">{{ t('operations.teamMembers') }}</h3>
            <p v-if="!organizationMembers.length" class="py-7 text-center text-sm text-[var(--dh-text-muted)]">{{ t('operations.memberEmpty') }}</p>
            <div v-for="person in organizationMembers" :key="person.userId" class="flex items-start gap-3 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-4 py-3">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--dh-primary)]/15 text-xs font-black text-[var(--dh-primary)]">{{ initials(person.userId) }}</span>
              <div class="min-w-0 flex-1">
                <p class="break-words text-sm font-bold text-[var(--dh-text)]">{{ nameFor(person.userId) }}</p>
                <div v-for="responsibility in person.responsibilities" :key="responsibility.pool.id" class="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--dh-text-muted)]">
                  <span class="font-semibold">{{ teamName(responsibility.pool) }}</span>
                  <DhBadge variant="neutral">{{ roleLabel(memberRole(responsibility.member)) }}</DhBadge>
                  <span>{{ !responsibility.pool.isActive ? t('operations.inactive') : isLeadership(memberRole(responsibility.member)) ? t('operations.leadershipAccess') : responsibility.member.isAvailable ? t('operations.available') : t('operations.unavailable') }}</span>
                </div>
              </div>
            </div>
          </div>
        </DhCard>
        <DhCard v-if="canAssign && selectedGroup?.key !== 'legacy' && organizationResponsibilityOptions.length" :title="t('operations.organizationAddPeople')" :subtitle="t('operations.organizationAddPeopleHint')" :icon="UserRoundPlus">
          <form class="space-y-3" @submit.prevent="saveOrganizationMembers">
            <DhMultiSelect v-model="groupPeopleIds" :label="t('operations.peopleLabel')" :options="organizationPeopleOptions" :disabled="busy" />
            <DhMultiSelect v-model="groupResponsibilityIds" :label="t('operations.organizationResponsibilities')" :options="organizationResponsibilityOptions" :disabled="busy" />
            <p class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.organizationExplicitGrants') }}</p>
            <div class="grid gap-3 sm:grid-cols-2">
              <DhInput :model-value="groupCapacity" :label="t('operations.capacity')" type="number" :min="0.5" :max="10000" :step="0.5" :disabled="busy" @update:model-value="groupCapacity = Number($event)" />
              <DhCheckbox v-model="groupAvailable" :label="t('operations.availableForWork')" />
            </div>
            <DhButton type="submit" :label="t('operations.organizationAssign')" :disabled="!groupBatchValid || busy" :loading="busy" :icon="UserCheck" />
          </form>
        </DhCard>
        <details :key="selectedGroup?.id" class="group overflow-hidden rounded-3xl border border-[var(--dh-border)] bg-[var(--dh-input)]">
          <summary class="flex cursor-pointer list-none items-center gap-3 px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)]">
            <SlidersHorizontal class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
            <span class="min-w-0 flex-1">
              <strong class="block text-sm font-black text-[var(--dh-text)]">{{ t('operations.organizationResponsibilitySettings') }}</strong>
              <span class="block text-xs text-[var(--dh-text-muted)]">{{ t('operations.organizationResponsibilitySettingsHint') }}</span>
            </span>
            <ChevronDown class="h-4 w-4 text-[var(--dh-text-muted)] transition-transform group-open:rotate-180" />
          </summary>
          <div class="space-y-4 border-t border-[var(--dh-border)] p-3 sm:p-4">
        <DhCard v-if="selectedGroup" :title="groupLabel(selectedGroup)" :subtitle="teamName(selected)" :icon="ShieldCheck">
          <template #actions>
            <DhButton v-if="canManage && selectedGroup.key !== 'legacy'" :label="selected.isActive ? t('operations.deactivate') : t('operations.activate')" variant="secondary" size="sm" :loading="busy" @click="toggleTeam" />
          </template>
          <DhSelect v-if="poolOptions.length > 1" v-model="poolSelection" :label="t('operations.assignmentQueue')" :options="poolOptions" :disabled="busy" />
          <p v-if="poolOptions.length > 1" class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.assignmentQueueHint') }}</p>
          <div class="flex flex-wrap gap-2">
            <DhBadge :variant="selected.isActive ? 'success' : 'neutral'">{{ selected.isActive ? t('operations.active') : t('operations.inactive') }}</DhBadge>
            <DhBadge variant="primary">{{ memberLabel(selected.members.length) }}</DhBadge>
          </div>
          <p v-if="selected.departmentCode === 'APERTURAS' && availableReviewers < 2"
            class="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-200">
            {{ t('operations.missingReviewers') }}
          </p>
          <div v-if="selected.operatorScopes?.length || selected.supervisorScopes?.length || selected.roleProfiles" class="mt-5 border-t border-[var(--dh-border)] pt-4">
            <h3 class="text-sm font-black text-[var(--dh-text)]">{{ t('operations.teamScopeProfile') }}</h3>
            <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ t('operations.teamScopeProfileHint') }}</p>
            <div class="mt-3 grid gap-3 md:grid-cols-2">
              <div v-for="profile in displayedProfiles" :key="profile.label">
                <p class="mb-2 text-xs font-semibold text-[var(--dh-text)]">{{ profile.label }}</p>
                <div class="flex flex-wrap gap-1">
                  <DhBadge v-for="scope in profile.scopes" :key="scope" variant="neutral">{{ scope }}</DhBadge>
                </div>
              </div>
            </div>
          </div>
          <div class="mt-5 border-t border-[var(--dh-border)] pt-4">
            <h3 class="text-sm font-black text-[var(--dh-text)]">{{ t('operations.teamMembers') }}</h3>
            <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ t('operations.teamMembersHint') }}</p>
            <p v-if="!members.length" class="py-7 text-center text-sm text-[var(--dh-text-muted)]">{{ t('operations.memberEmpty') }}</p>
            <div v-else class="mt-3 space-y-4">
              <div v-for="group in memberGroups" :key="group.role" class="space-y-2">
                <div class="flex items-center gap-2">
                  <p class="text-xs font-bold text-[var(--dh-text)]">{{ roleLabel(group.role) }}</p>
                  <DhBadge variant="neutral">{{ group.people.length }}</DhBadge>
                </div>
              <div v-for="member in group.people" :key="member.userId" class="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-4 py-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--dh-primary)]/15 text-xs font-black text-[var(--dh-primary)]">{{ initials(member.userId) }}</span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-bold text-[var(--dh-text)]">{{ nameFor(member.userId) }}</p>
                  <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--dh-text-muted)]">
                    <span>{{ isLeadership(memberRole(member)) ? t('operations.leadershipAccess') : (member.isAvailable ? t('operations.available') : t('operations.unavailable')) }}</span>
                  </div>
                </div>
                <div v-if="canEditMember(member) || canRemoveMember(member)" class="flex flex-wrap gap-1">
                  <DhButton v-if="canEditMember(member)" size="sm" variant="secondary" :icon="Pencil" :label="t('operations.edit')" @click="editMember(member)" />
                  <DhButton v-if="canRemoveMember(member)" size="sm" variant="danger" :icon="UserMinus" :label="removingMemberId === member.userId ? t('operations.confirmRemove') : t('operations.remove')" @click="removeMember(member.userId)" />
                  <DhButton v-if="removingMemberId === member.userId" size="sm" variant="ghost" :label="t('operations.cancel')" @click="removingMemberId = ''" />
                </div>
              </div>
              </div>
            </div>
          </div>
        </DhCard>

        <DhCard v-if="canAssign" :title="selectedMember ? t('operations.editMember') : t('operations.addMembers')" :subtitle="t('operations.privatePermissions')" :icon="UserRoundPlus">
          <form class="space-y-4" @submit.prevent="saveMember">
            <p class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3 text-xs text-[var(--dh-text-soft)]">{{ t('operations.eligibleRolesHint') }}</p>
            <template v-if="selectedMember">
              <p class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2 text-sm font-semibold text-[var(--dh-text)]">
                {{ nameFor(memberId) }}
              </p>
            </template>
            <DhMultiSelect v-else v-model="memberIds"
              :label="t('operations.peopleLabel')" :options="options"
              :placeholder="t('operations.peoplePlaceholder')"
              :search-placeholder="t('operations.memberSearch')"
              :empty-text="t('operations.noEligibleUsers')"
              :disabled="busy || !options.length" />
            <p v-if="!selectedMember && memberIds.length" class="text-xs font-semibold text-[var(--dh-text-soft)]">
              {{ t('operations.selectedPeople', { count: memberIds.length }) }}
            </p>
            <p v-if="!selectedMember && !options.length" class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.noEligibleUsers') }}</p>
            <DhSelect :model-value="roleCode" :label="t('operations.role')" :options="roleOptions"
              :placeholder="''" :disabled="busy" @update:model-value="roleCode = String($event)" />
            <p class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.teamRoleHints.' + roleCode) }}</p>
            <div v-if="!isLeadership(roleCode)" class="flex flex-wrap gap-x-8 gap-y-3">
              <DhCheckbox v-model="isAvailable" :label="t('operations.availableForWork')" />
            </div>
            <button v-if="!isLeadership(roleCode)" type="button" class="flex items-center gap-2 text-xs font-bold text-[var(--dh-primary)]" :aria-expanded="showAdvanced" @click="showAdvanced = !showAdvanced">
              <SlidersHorizontal class="h-4 w-4" />
              {{ showAdvanced ? t('operations.hideAdvanced') : t('operations.advanced') }}
            </button>
            <div v-if="showAdvanced && !isLeadership(roleCode)" class="rounded-xl border border-[var(--dh-border)] p-4">
              <DhInput :model-value="capacity" :label="t('operations.capacity')" type="number" :min="0.5" :max="10000" :step="0.5" @update:model-value="capacity = Number($event)" />
              <p class="mt-2 text-xs text-[var(--dh-text-muted)]">{{ t('operations.capacityHelp') }}</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <DhButton type="submit" :label="selectedMember ? t('operations.updateMember') : t('operations.assignMultiple', { count: memberIds.length })" :icon="UserCheck" :loading="busy" :disabled="busy || (!selectedMember && !memberIds.length) || !Number.isFinite(capacity) || capacity < 0.5 || capacity > 10000" />
              <DhButton v-if="memberId || memberIds.length" variant="ghost" :label="t('operations.cancel')" @click="clearForm" />
            </div>
          </form>
        </DhCard>
        <details v-if="canAudit" class="group overflow-hidden rounded-3xl border border-[var(--dh-border)] bg-[var(--dh-input)]">
          <summary class="flex cursor-pointer list-none items-center gap-3 px-5 py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)]">
            <Clock3 class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
            <span class="min-w-0 flex-1">
              <strong class="block text-sm font-black text-[var(--dh-text)]">{{ t('operations.audit') }}</strong>
              <span class="block text-xs text-[var(--dh-text-muted)]">{{ t('operations.auditHint') }} · {{ history.length }}</span>
            </span>
            <ChevronDown class="h-4 w-4 text-[var(--dh-text-muted)] transition-transform group-open:rotate-180" />
          </summary>
          <div class="border-t border-[var(--dh-border)] px-4 py-5">
            <OperationsAuditTimeline :events="history" :users="auditDisplayUsers" :empty-title="t('operations.noAudit')" />
          </div>
        </details>
          </div>
        </details>
      </div>
      <DhCard v-else :title="t('operations.selectTeam')" :subtitle="t('operations.selectTeamHint')" :icon="UsersRound" />
    </div>
  </div>
</template>
