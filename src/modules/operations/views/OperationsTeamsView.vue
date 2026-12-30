<script setup lang="ts">
import { useToastStore, toastText } from '@/core/stores/toastStore'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { UsersRound, RefreshCw, UserCheck, ShieldCheck, UserRoundPlus, Clock3, Layers3, Pencil, UserMinus, Settings2 } from 'lucide-vue-next'
import OperationsAuditTimeline from '../components/OperationsAuditTimeline.vue'
import { DhBadge, DhButton, DhCheckbox, DhInput, DhSelect, DhMultiSelect } from '@/shared/components/atoms'
import { DhCard } from '@/shared/components/molecules'
import { DhModal, DhPageHeader } from '@/shared/components/organisms'
import { AUTH_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { useOperationsDashboardRealtime } from '../composables/useOperationsCaseRealtime'
import { operationsApi, type OperationsAudit, type OperationsTeam, type OperationsUser, type OperationsMember } from '../services/operationsApi'

const toast = useToastStore()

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
const editor = ref<'group' | 'responsibility' | null>(null)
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
const auditLoading = ref(false)
const auditIncomplete = ref(false)
const auditContexts = ref<Record<string, string>>({})
let auditSequence = 0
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
const multipleCompanies = computed(() => new Set(teams.value.map(team => team.companyId)).size > 1)
const groupLabel = (group: OrganizationGroup) => groupName(group.key) + (multipleCompanies.value ? ' · ' + group.companyId.slice(0, 8) : '')
function chooseGroup(id: string) {
  const group = teamGroups.value.find(candidate => candidate.id === id)
  if (busy.value || !group || selectedGroup.value?.id === id) return
  editor.value = null
  chooseTeam((group.pools.find(pool => pool.isActive) ?? group.pools[0])?.id ?? '')
}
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
const canEditMember = (member: OperationsMember) => canAssign.value &&
  (!isLeadership(memberRole(member)) || canManageLeadership.value)
const canRemoveMember = (member: OperationsMember) => canRemove.value &&
  (!isLeadership(memberRole(member)) || canManageLeadership.value)
const allMembers = computed(() => new Set(teams.value.filter(team => team.isActive)
  .flatMap(team => team.members.map(member => member.userId))).size)
const organizationLeaders = computed(() => organizationMembers.value.flatMap(person => {
  const roles = [...new Set(person.responsibilities.filter(r => r.pool.isActive && memberRole(r.member) !== 'OPERATOR').map(r => memberRole(r.member)))]
  return roles.length ? [{ userId: person.userId, roles }] : []
}))
const organizationAvailable = computed(() => organizationMembers.value.filter(person =>
  person.responsibilities.some(r => r.pool.isActive && r.member.isAvailable && !isLeadership(memberRole(r.member)))).length)
const permissionProfiles = computed(() => roleOrder.flatMap(role => {
  const pools = selectedGroup.value?.pools ?? []
  const roles = pools.flatMap(pool => {
    const scopes = pool.roleProfiles?.[role] ?? (!pool.roleProfiles && role === 'OPERATOR' ? pool.operatorScopes : !pool.roleProfiles && role === 'TEAM_SUPERVISOR' ? pool.supervisorScopes : undefined)
    if (!scopes?.length || (role === 'TEAM_SUPERVISOR' && !pool.members.some(member => memberRole(member) === role))) return []
    return [{ pool, scopes }]
  })
  if (!roles.length) return []
  const common = roles[0]!.scopes.filter(scope => roles.every(r => r.scopes.includes(scope)))
  const differences = new Map<string, { scopes: string[]; pools: OperationsTeam[] }>()
  for (const entry of roles) {
    const scopes = [...new Set(entry.scopes.filter(scope => !common.includes(scope)))].sort()
    if (!scopes.length) continue
    const key = scopes.join('|')
    const found = differences.get(key)
    if (found) found.pools.push(entry.pool)
    else differences.set(key, { scopes, pools: [entry.pool] })
  }
  return [{ role, common: [...new Set(common)].sort(), pools: roles.map(r => r.pool), differences: [...differences.values()] }]
}))
const auditPage = ref(1)
const auditPageSize = 10
const auditPages = computed(() => Math.max(1, Math.ceil(history.value.length / auditPageSize)))
const visibleAudit = computed(() => history.value.slice((auditPage.value - 1) * auditPageSize, auditPage.value * auditPageSize))
function coverageLabel(pool: OperationsTeam) {
  return teamName(pool) + (pool.isActive ? '' : ' · ' + t('operations.inactive'))
}
function memberAvailability(pool: OperationsTeam, member: OperationsMember) {
  return !pool.isActive ? t('operations.inactive') : isLeadership(memberRole(member)) ? t('operations.leadershipAccess') : member.isAvailable ? t('operations.available') : t('operations.unavailable')
}
function toggleResponsibility(id: string, checked: boolean) {
  groupResponsibilityIds.value = checked
    ? [...new Set([...groupResponsibilityIds.value, id])]
    : groupResponsibilityIds.value.filter(value => value !== id)
}

function fail(value: unknown) {
  error.value = value instanceof Error ? value.message : t('operations.saveError')
}
function clearForm() {
  memberId.value = ''
  memberIds.value = []
  capacity.value = 10
  roleCode.value = 'OPERATOR'
  isAvailable.value = true
}
async function reload() {
  loading.value = true
  try {
    teams.value = await operationsApi.teams()
    if (!teams.value.some(team => team.id === selectedId.value))
      selectedId.value = teamGroups.value[0]?.pools[0]?.id ?? ''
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
  const sequence = ++auditSequence
  const groupId = selectedGroup.value?.id
  history.value = []
  auditPeople.value = []
  auditContexts.value = {}
  auditIncomplete.value = false
  auditLoading.value = false
  if (!canAudit.value || !groupId) return
  auditLoading.value = true
  const pools = selectedGroup.value?.pools ?? []
  try {
    const results = await Promise.allSettled(pools.map(async pool => ({ pool, events: await operationsApi.teamAudit(pool.id) })))
    if (sequence !== auditSequence || selectedGroup.value?.id !== groupId) return
    const entries = new Map<string, OperationsAudit>()
    const contexts: Record<string, string> = {}
    for (const result of results) {
      if (result.status === 'rejected') { auditIncomplete.value = true; continue }
      for (const event of result.value.events) {
        entries.set(event.eventId, event)
        contexts[event.eventId] = teamName(result.value.pool)
      }
    }
    history.value = [...entries.values()].sort((a, b) => Date.parse(b.occurredAtUtc) - Date.parse(a.occurredAtUtc))
    auditContexts.value = contexts
    auditPage.value = Math.min(auditPage.value, auditPages.value)
    const ids = [...new Set(history.value.map(event => event.actorUserId))]
    if (ids.length) {
      if (!canResolveAuditActors.value) return
      // Keep directory requests bounded even when a team has a large audit history.
      const people: OperationsUser[] = []
      for (let i = 0; i < ids.length; i += 50) {
        if (sequence !== auditSequence || selectedGroup.value?.id !== groupId || !canResolveAuditActors.value) return
        const result = await operationsApi.auditActors(ids.slice(i, i + 50))
        people.push(...result.items)
      }
      if (sequence === auditSequence && selectedGroup.value?.id === groupId && canResolveAuditActors.value) auditPeople.value = people
    }
  } catch { if (sequence === auditSequence) auditIncomplete.value = true }
  finally { if (sequence === auditSequence) auditLoading.value = false }
}
function chooseTeam(id: string) {
  selectedId.value = teams.value.some(team => team.id === id) ? id : ''
  removingMemberId.value = ''
  clearForm()
}
function openGroupEditor() {
  if (busy.value || !canAssign.value) return
  clearGroupForm()
  editor.value = 'group'
}
function openResponsibility(pool: OperationsTeam, member?: OperationsMember) {
  if (busy.value || !selectedGroup.value?.pools.some(item => item.id === pool.id)) return
  if (member && !canEditMember(member) && !canRemoveMember(member)) return
  chooseTeam(pool.id)
  if (member) {
    memberId.value = member.userId
    capacity.value = member.capacityPoints
    roleCode.value = memberRole(member)
    isAvailable.value = member.isAvailable
  }
  editor.value = 'responsibility'
}
function closeEditor() {
  if (busy.value) return
  editor.value = null
  clearForm()
  clearGroupForm()
  removingMemberId.value = ''
}
async function saveMember() {
  if (!selected.value || busy.value || !canAssign.value ||
      !Number.isFinite(capacity.value) || capacity.value < 0.5 || capacity.value > 10000) return
  const editing = Boolean(selectedMember.value)
  const pendingIds = [...new Set(memberIds.value)]
  if (editing ? !memberId.value : pendingIds.length === 0) return
  if (editing && selectedMember.value && !canEditMember(selectedMember.value)) return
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
    toast.success(success.value)
    editor.value = null
    clearForm()
    await Promise.all([reload(), searchUsers()])
  } catch (value) { fail(value); toast.backendError(value, undefined, toastText('actions.teamAssignFailed')) }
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
    if (selectedGroup.value?.id === groupId) { clearGroupForm(); editor.value = null }
    success.value = t('operations.organizationAssigned', { count: result.assigned, skipped: result.skippedExisting })
    toast.success(success.value)
    await Promise.all([reload(), searchUsers()])
  } catch (value) { fail(value); toast.backendError(value, undefined, toastText('actions.teamBatchFailed')) }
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
    if (memberId.value === userId) { clearForm(); editor.value = null }
    await reload()
    success.value = t('operations.removed')
    toast.success(success.value)
  } catch (value) { fail(value); toast.backendError(value, undefined, toastText('actions.teamRemoveFailed')) }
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
    toast.success(success.value)
  } catch (value) { fail(value); toast.backendError(value, undefined, toastText('actions.teamStatusFailed')) }
  finally { busy.value = false }
}
async function initialize() {
  if (canManage.value) {
    try { await operationsApi.initializeTeams() }
    catch (value) { fail(value) }
  }
  await Promise.all([reload(), searchUsers()])
}
watch(() => selectedGroup.value?.id, () => {
  clearGroupForm()
  auditPage.value = 1
  editor.value = null
  void loadAudit()
})
watch(canReadDirectory, () => { void searchUsers() })
watch(canResolveAuditActors, () => { void loadAudit() })
watch(() => auth.userId, () => { teams.value = []; selectedId.value = ''; knownUsers.value = []; users.value = []; history.value = []; auditPeople.value = []; auditContexts.value = {}; auditSequence++; editor.value = null; clearForm(); clearGroupForm(); void reload(); void searchUsers() })
function changeRole(value: unknown) {
  const previous = roleCode.value
  const role = String(value)
  roleCode.value = role
  if (isLeadership(role)) isAvailable.value = false
  else if (isLeadership(previous)) isAvailable.value = true
}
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

    <div class="grid items-start gap-4 lg:grid-cols-[minmax(230px,0.8fr)_minmax(0,2.4fr)]">
      <DhCard :title="t('operations.teamsDirectory')" :icon="UsersRound" padding="sm">
        <p v-if="legacyPoolCount" role="status" class="mb-3 text-xs text-[var(--dh-text-muted)]">{{ t('operations.legacyPoolsHint', { count: legacyPoolCount }) }}</p>
        <p v-if="!teams.length" class="py-6 text-center text-sm text-[var(--dh-text-muted)]">{{ loading ? t('common.loading') : t('operations.teamEmptyHint') }}</p>
        <nav v-else :aria-label="t('operations.selectTeam')" class="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          <button v-for="team in teamGroups" :key="team.id" type="button" :disabled="busy"
            class="flex w-full min-w-0 items-center gap-2 rounded-xl border p-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)]"
            :class="selectedGroup?.id === team.id ? 'border-[var(--dh-primary)] bg-[var(--dh-input)]' : 'border-[var(--dh-border)] hover:border-[var(--dh-primary)] hover:bg-[var(--dh-input)]'"
            :aria-current="selectedGroup?.id === team.id ? 'true' : undefined" @click="chooseGroup(team.id)">
            <UsersRound class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
            <span class="min-w-0 flex-1">
              <span class="block break-words text-sm font-bold text-[var(--dh-text)]">{{ groupLabel(team) }}</span>
              <span class="block text-xs text-[var(--dh-text-muted)]">{{ memberLabel(groupMemberCount(team)) }}</span>
            </span>
            <span class="h-2 w-2 shrink-0 rounded-full" :class="groupActive(team) ? 'bg-emerald-500' : 'bg-gray-400'" />
          </button>
        </nav>
      </DhCard>

      <div v-if="selectedGroup" class="min-w-0 space-y-4">
        <DhCard :title="groupLabel(selectedGroup)" :subtitle="t('operations.organizationOverviewHint')" :icon="UsersRound" padding="sm">
          <div class="flex flex-wrap items-center gap-2">
            <DhBadge :variant="groupActive(selectedGroup) ? 'success' : 'neutral'">{{ groupActive(selectedGroup) ? t('operations.active') : t('operations.inactive') }}</DhBadge>
            <DhBadge variant="neutral">{{ memberLabel(organizationMembers.length) }}</DhBadge>
            <DhBadge variant="neutral">{{ t('operations.organizationAvailableCount', { count: organizationAvailable }) }}</DhBadge>
          </div>
          <div class="mt-4 border-t border-[var(--dh-border)] pt-3">
            <p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('operations.organizationLeadership') }}</p>
            <p v-if="!organizationLeaders.length" class="mt-1 text-sm text-[var(--dh-text-muted)]">{{ t('operations.organizationNoLeadership') }}</p>
            <div v-else class="mt-1 flex flex-wrap gap-x-5 gap-y-2">
              <div v-for="leader in organizationLeaders" :key="leader.userId">
                <p class="text-sm font-bold">{{ nameFor(leader.userId) }}</p>
                <p class="text-xs text-[var(--dh-text-muted)]">{{ leader.roles.map(roleLabel).join(' · ') }}</p>
              </div>
            </div>
          </div>
        </DhCard>

        <DhCard :title="t('operations.teamMembers')" :icon="UserCheck" padding="sm">
          <template #actions>
            <DhButton v-if="canAssign && selectedGroup.key !== 'legacy' && organizationResponsibilityOptions.length" :icon="UserRoundPlus" size="sm" :label="t('operations.organizationAddPerson')" :disabled="busy" @click="openGroupEditor" />
          </template>
          <p v-if="!organizationMembers.length" class="py-5 text-center text-sm text-[var(--dh-text-muted)]">{{ t('operations.memberEmpty') }}</p>
          <div v-else class="divide-y divide-[var(--dh-border)]">
            <article v-for="person in organizationMembers" :key="person.userId" class="py-3 first:pt-0 last:pb-0">
              <div class="flex items-center gap-2">
                <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full dh-bg-primary-soft text-xs font-bold text-[var(--dh-primary)]">{{ initials(person.userId) }}</span>
                <p class="min-w-0 break-words text-sm font-bold">{{ nameFor(person.userId) }}</p>
              </div>
              <div class="mt-2 space-y-1">
                <div v-for="responsibility in person.responsibilities" :key="responsibility.pool.id" class="grid min-w-0 items-center gap-1 rounded-xl border border-[var(--dh-border)] px-3 py-2 text-xs sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:gap-2">
                  <span class="break-words font-semibold">{{ teamName(responsibility.pool) }}</span>
                  <span class="break-words">{{ roleLabel(memberRole(responsibility.member)) }}</span>
                  <div class="min-w-0">
                    <p :class="responsibility.pool.isActive && responsibility.member.isAvailable ? 'text-[var(--dh-text)]' : 'text-[var(--dh-text-muted)]'">{{ memberAvailability(responsibility.pool, responsibility.member) }}</p>
                    <p v-if="!isLeadership(memberRole(responsibility.member))" class="text-[var(--dh-text-muted)]">{{ t('operations.organizationCapacityValue', { count: responsibility.member.capacityPoints }) }}</p>
                  </div>
                  <DhButton v-if="canEditMember(responsibility.member) || canRemoveMember(responsibility.member)" size="sm" variant="secondary" :icon="Pencil" :label="t('operations.edit')" :disabled="busy" @click="openResponsibility(responsibility.pool, responsibility.member)" />
                </div>
              </div>
            </article>
          </div>
        </DhCard>

        <DhCard :title="t('operations.organizationResponsibilities')" :icon="Layers3" padding="sm">
          <div class="grid gap-2 sm:grid-cols-2">
            <div v-for="pool in selectedGroup.pools" :key="pool.id" class="min-w-0 rounded-xl border border-[var(--dh-border)] px-3 py-3">
              <div class="flex flex-wrap items-center gap-2">
                <p class="min-w-0 flex-1 break-words text-sm font-bold">{{ teamName(pool) }}</p>
                <DhBadge :variant="pool.isActive ? 'success' : 'neutral'">{{ pool.isActive ? t('operations.active') : t('operations.inactive') }}</DhBadge>
              </div>
              <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ departmentName(pool.departmentCode) }} · {{ memberLabel(pool.members.length) }}</p>
              <p v-if="pool.departmentCode === 'APERTURAS' && pool.members.filter(member => member.isAvailable).length < 2" class="mt-2 text-xs font-semibold text-[var(--dh-text)]">{{ t('operations.missingReviewers') }}</p>
              <div v-if="canAssign || (canManage && selectedGroup.key !== 'legacy')" class="mt-2">
                <DhButton size="sm" variant="secondary" :icon="Settings2" :label="t('operations.organizationConfigure')" :disabled="busy" @click="openResponsibility(pool)" />
              </div>
            </div>
          </div>
        </DhCard>

        <DhCard :title="t('operations.organizationPermissions')" :subtitle="t('operations.organizationPermissionsHint')" :icon="ShieldCheck" padding="sm">
          <p v-if="!permissionProfiles.length" class="text-sm text-[var(--dh-text-muted)]">{{ t('operations.organizationNoPermissions') }}</p>
          <div v-else class="grid gap-3 xl:grid-cols-2">
            <section v-for="profile in permissionProfiles" :key="profile.role" class="min-w-0 rounded-xl border border-[var(--dh-border)] p-3">
              <h3 class="text-sm font-bold">{{ roleLabel(profile.role) }}</h3>
              <p class="mt-1 break-words text-xs text-[var(--dh-text-muted)]">{{ profile.pools.map(coverageLabel).join(' · ') }}</p>
              <div v-if="profile.common.length" class="mt-2 flex flex-wrap gap-1">
                <DhBadge v-for="scope in profile.common" :key="scope" variant="neutral" class="max-w-full break-all whitespace-normal">{{ scope }}</DhBadge>
              </div>
              <div v-for="difference in profile.differences" :key="difference.pools.map(pool => pool.id).join(':')" class="mt-3 border-t border-[var(--dh-border)] pt-2">
                <p class="mb-1 break-words text-xs font-semibold">{{ difference.pools.map(coverageLabel).join(' · ') }}</p>
                <div class="flex flex-wrap gap-1">
                  <DhBadge v-for="scope in difference.scopes" :key="scope" variant="neutral" class="max-w-full break-all whitespace-normal">{{ scope }}</DhBadge>
                </div>
              </div>
            </section>
          </div>
        </DhCard>

        <DhCard v-if="canAudit" :title="t('operations.audit')" :subtitle="t('operations.auditHint')" :icon="Clock3" padding="sm">
          <p v-if="auditLoading" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ t('common.loading') }}</p>
          <p v-else-if="auditIncomplete" role="alert" class="mb-3 text-sm text-[var(--dh-text-muted)]">{{ t('operations.organizationAuditIncomplete') }}</p>
          <OperationsAuditTimeline v-if="!auditLoading" :events="visibleAudit" :users="auditDisplayUsers" :event-contexts="auditContexts" :empty-title="t('operations.noAudit')" />
          <div v-if="auditPages > 1 && !auditLoading" class="mt-3 flex flex-wrap items-center justify-between gap-2">
            <DhButton variant="secondary" size="sm" :label="t('operations.organizationPrevious')" :disabled="auditPage <= 1" @click="auditPage--" />
            <span class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.organizationAuditPage', { page: auditPage, pages: auditPages, count: history.length }) }}</span>
            <DhButton variant="secondary" size="sm" :label="t('operations.organizationNext')" :disabled="auditPage >= auditPages" @click="auditPage++" />
          </div>
        </DhCard>
      </div>
      <DhCard v-else :title="t('operations.selectTeam')" :subtitle="t('operations.selectTeamHint')" :icon="UsersRound" />
    </div>

    <DhModal :open="editor === 'group' && !!selectedGroup" :title="t('operations.organizationAddPerson')" size="lg" surface="solid" @close="closeEditor">
      <form class="space-y-4" @submit.prevent="saveOrganizationMembers">
        <p class="text-sm font-bold">{{ selectedGroup ? groupLabel(selectedGroup) : '' }}</p>
        <DhMultiSelect v-model="groupPeopleIds" :label="t('operations.peopleLabel')" :options="organizationPeopleOptions" :disabled="busy" />
        <div class="space-y-2">
          <h3 class="text-sm font-bold">{{ t('operations.organizationResponsibilities') }}</h3>
          <p class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.organizationExplicitGrants') }}</p>
          <div class="grid gap-2 sm:grid-cols-2">
            <DhCheckbox v-for="option in organizationResponsibilityOptions" :key="option.value" :model-value="groupResponsibilityIds.includes(option.value)" :label="option.label" :disabled="busy" @update:model-value="toggleResponsibility(option.value, $event)" />
          </div>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <DhInput :model-value="groupCapacity" :label="t('operations.capacity')" type="number" :min="0.5" :max="10000" :step="0.5" :disabled="busy" @update:model-value="groupCapacity = Number($event)" />
          <DhCheckbox v-model="groupAvailable" :label="t('operations.availableForWork')" :disabled="busy" />
        </div>
        <div class="flex flex-wrap justify-end gap-2">
          <DhButton variant="secondary" :label="t('operations.cancel')" :disabled="busy" @click="closeEditor" />
          <DhButton type="submit" :label="t('operations.organizationAssign')" :disabled="!groupBatchValid || busy" :loading="busy" :icon="UserCheck" />
        </div>
      </form>
    </DhModal>
    <DhModal :open="editor === 'responsibility' && !!selected" :title="selectedMember ? t('operations.editMember') : t('operations.organizationConfigure')" size="lg" surface="solid" @close="closeEditor">
      <div v-if="selected" class="space-y-4">
        <div class="flex flex-wrap items-center gap-2">
          <div class="min-w-0 flex-1">
            <p class="text-sm font-bold">{{ selectedGroup ? groupLabel(selectedGroup) : '' }} · {{ teamName(selected) }}</p>
            <p class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.assignmentQueueHint') }}</p>
          </div>
          <DhButton v-if="!selectedMember && canManage && selectedGroup?.key !== 'legacy'" :label="selected.isActive ? t('operations.deactivate') : t('operations.activate')" variant="secondary" size="sm" :loading="busy" @click="toggleTeam" />
        </div>
        <form v-if="canAssign && (!memberId || (selectedMember && canEditMember(selectedMember)))" class="space-y-3" @submit.prevent="saveMember">
          <template v-if="selectedMember">
            <p class="text-sm font-bold">{{ nameFor(memberId) }}</p>
          </template>
          <DhMultiSelect v-else v-model="memberIds" :label="t('operations.peopleLabel')" :options="options" :placeholder="t('operations.peoplePlaceholder')" :search-placeholder="t('operations.memberSearch')" :empty-text="t('operations.noEligibleUsers')" :disabled="busy || !options.length" />
          <DhSelect :model-value="roleCode" :label="t('operations.role')" :options="roleOptions" :placeholder="''" :disabled="busy" @update:model-value="changeRole" />
          <p class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.teamRoleHints.' + roleCode) }}</p>
          <div v-if="!isLeadership(roleCode)" class="grid gap-3 sm:grid-cols-2">
            <DhInput :model-value="capacity" :label="t('operations.capacity')" type="number" :min="0.5" :max="10000" :step="0.5" :disabled="busy" @update:model-value="capacity = Number($event)" />
            <DhCheckbox v-model="isAvailable" :label="t('operations.availableForWork')" :disabled="busy" />
          </div>
          <p class="text-xs text-[var(--dh-text-muted)]">{{ t('operations.eligibleRolesHint') }}</p>
          <DhButton type="submit" :label="selectedMember ? t('operations.updateMember') : t('operations.assignMultiple', { count: memberIds.length })" :icon="UserCheck" :loading="busy" :disabled="busy || (!selectedMember && !memberIds.length) || !Number.isFinite(capacity) || capacity < 0.5 || capacity > 10000" />
        </form>
        <div class="flex flex-wrap justify-end gap-2 border-t border-[var(--dh-border)] pt-3">
          <DhButton v-if="selectedMember && canRemoveMember(selectedMember)" size="sm" variant="danger" :icon="UserMinus" :label="removingMemberId === selectedMember.userId ? t('operations.confirmRemove') : t('operations.remove')" :disabled="busy" @click="removeMember(selectedMember.userId)" />
          <DhButton variant="secondary" :label="t('operations.cancel')" :disabled="busy" @click="closeEditor" />
        </div>
      </div>
    </DhModal>
  </div>
</template>
