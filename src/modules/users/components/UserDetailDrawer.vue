<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Ban, CheckCircle2, KeyRound, Lock, MonitorCheck, RefreshCcw, Send, Shield, ShieldMinus, ShieldPlus, Unlock, UserCog, UserRoundCheck } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { DhBadge, DhButton } from '@/shared/components/atoms'
import { DhTabs, type DhTabItem } from '@/shared/components/molecules'
import { useModalStore } from '@/core/stores/modalStore'
import { useToastStore } from '@/core/stores/toastStore'
import { useAuthStore } from '@/core/stores/authStore'
import { AUTH_SCOPES } from '@/core/auth/scopes'
import { systemLabel } from '@/core/auth/systems'
import { UsersService } from '@/core/services/usersService'
import { subscribeUniversalRealtime } from '@/core/realtime/universalRealtime'
import { NotificationsService } from '@/core/services/notificationsService'
import { RolesService } from '@/core/services/rolesService'
import { ScopesService } from '@/core/services/scopesService'
import { SessionsService } from '@/core/services/sessionsService'
import { AuthService } from '@/core/services/authService'
import type { AdminUserProfileSnapshot, UserDto, UserPermissionsDto, UserRoleDto, UserScopeDto } from '@/core/interfaces/users'
import type { RoleSelectDto } from '@/core/interfaces/roles'
import type { ScopeSelectDto } from '@/core/interfaces/scopes'
import type { SessionDto } from '@/core/interfaces/sessions'
import AuthMultiSelectModal from '@/modules/auth/components/AuthMultiSelectModal.vue'
import AuthReasonModal from '@/modules/auth/components/AuthReasonModal.vue'
import UserPasswordModal from '@/modules/users/components/UserPasswordModal.vue'
import DhConfirmDialog from '@/shared/components/molecules/DhConfirmDialog.vue'

const props = defineProps<{
  user: UserDto
  onSaved?: () => Promise<void> | void
}>()

const { t } = useI18n()
const router = useRouter()
const modalStore = useModalStore()
const toastStore = useToastStore()
const authStore = useAuthStore()

const localUser = ref<UserDto>({ ...props.user })
const activeTab = ref('summary')
const profile = ref<AdminUserProfileSnapshot | null>(null)
const profileLoading = ref(false)
const profileError = ref(false)
const canViewProfile = computed(() =>
  !authStore.isImpersonating &&
  authStore.hasScope('auth.users.view') &&
  authStore.hasScope(AUTH_SCOPES.users.profileView),
)
let profileGeneration = 0
let stopProfile: (() => void) | undefined
let pendingProfile: Promise<AdminUserProfileSnapshot> | undefined
const profileLabels: Record<string, string> = {
  theme: 'Apariencia', avatar: 'Avatar', mascot: 'Mascota', background: 'Fondo',
  locale: 'Idioma', shortcuts: 'Atajos', workspace: 'Espacio de trabajo', notifications: 'Notificaciones',
  mode: 'Tema', liquidBlur: 'Desenfoque', textColors: 'Colores de texto',
  primaryColor: 'Color principal', automatic: 'Automático', expression: 'Expresión',
  name: 'Nombre', movement: 'Movimiento', accessories: 'Accesorios', visible: 'Visible',
  position: 'Posición', overlayOpacity: 'Opacidad', fileName: 'Archivo',
  sidebarCollapsed: 'Menú contraído', splitRatio: 'División de panel', dashboardRole: 'Dashboard',
  preferences: 'Preferencias',
}
function profileLabel(key: string) { return profileLabels[key] ?? key }
function profileValue(value: unknown) {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  return String(value)
}
function clearProfile() {
  profileGeneration++
  stopProfile?.()
  stopProfile = undefined
  pendingProfile = undefined
  profile.value = null
  profileLoading.value = false
  profileError.value = false
}
function fetchProfile() {
  if (!pendingProfile) {
    const request = UsersService.getProfile(localUser.value.id)
    pendingProfile = request
    void request.then(
      () => { if (pendingProfile === request) pendingProfile = undefined },
      () => { if (pendingProfile === request) pendingProfile = undefined },
    )
  }
  return pendingProfile
}
async function loadProfile() {
  if (!canViewProfile.value || activeTab.value !== 'profile') return
  const generation = profileGeneration
  profileLoading.value = true
  profileError.value = false
  try {
    const snapshot = await fetchProfile()
    if (generation === profileGeneration && canViewProfile.value) profile.value = snapshot
  } catch {
    if (generation === profileGeneration) {
      profile.value = null
      profileError.value = true
    }
  } finally {
    if (generation === profileGeneration) profileLoading.value = false
  }
}
watch(() => [activeTab.value, canViewProfile.value, authStore.sessionId, authStore.userId], () => {
  clearProfile()
  if (!canViewProfile.value) {
    if (activeTab.value === 'profile') activeTab.value = 'summary'
    return
  }
  if (activeTab.value !== 'profile') return
  const generation = profileGeneration
  void loadProfile()
  stopProfile = subscribeUniversalRealtime<AdminUserProfileSnapshot>({
    kind: 'auth.user',
    id: localUser.value.id,
    visible: () => activeTab.value === 'profile' && canViewProfile.value && generation === profileGeneration,
    fetchSnapshot: async () => ({ value: await fetchProfile(), version: null }),
    applySnapshot: snapshot => {
      if (generation !== profileGeneration || !canViewProfile.value) return
      profile.value = snapshot.value
      profileError.value = false
    },
    onDenied: () => {
      if (generation !== profileGeneration) return
      profile.value = null
      profileError.value = true
    },
    onError: () => {
      if (generation !== profileGeneration) return
      profile.value = null
      profileError.value = true
    },
  })
})
onBeforeUnmount(clearProfile)

const loading = ref(false)
const sendingCredentials = ref(false)
const roles = ref<UserRoleDto[]>([])
const directScopes = ref<UserScopeDto[]>([])
const permissions = ref<UserPermissionsDto | null>(null)
const sessions = ref<SessionDto[]>([])
const availableRoles = ref<RoleSelectDto[]>([])
const availableScopes = ref<ScopeSelectDto[]>([])

interface AuthMultiSelectItem { id: string; label: string; description?: string; badge?: string; group?: string }

const canSetActive = computed(() => authStore.hasScope(AUTH_SCOPES.users.setActive))
const canSetLocked = computed(() => authStore.hasScope(AUTH_SCOPES.users.setLocked))
const canChangePassword = computed(() => authStore.hasScope(AUTH_SCOPES.users.changePassword))
const canSendCredentials = computed(() => authStore.hasScope(AUTH_SCOPES.users.sendCredentials))
const canImpersonate = computed(() => authStore.hasScope(AUTH_SCOPES.users.impersonate))
const canViewUserRoles = computed(() => authStore.hasScope(AUTH_SCOPES.users.rolesView))
const canViewUserScopes = computed(() => authStore.hasScope(AUTH_SCOPES.users.scopesView))
const canViewPermissions = computed(() => authStore.hasScope(AUTH_SCOPES.users.permissionsView))
const canViewRoles = computed(() => authStore.hasScope(AUTH_SCOPES.roles.select))
const canViewScopes = computed(() => authStore.hasScope(AUTH_SCOPES.scopes.view))
const canAssignRoles = computed(() => authStore.hasScope(AUTH_SCOPES.users.rolesAssign) && canViewRoles.value && canViewUserRoles.value)
const canRevokeRoles = computed(() => authStore.hasScope(AUTH_SCOPES.users.rolesRevoke) && canViewUserRoles.value)
const canAssignScopes = computed(() => authStore.hasScope(AUTH_SCOPES.users.scopesAssign) && canViewScopes.value && canViewUserScopes.value)
const canRevokeScopes = computed(() => authStore.hasScope(AUTH_SCOPES.users.scopesRevoke) && canViewUserScopes.value)
const canViewSessions = computed(() => authStore.hasScope(AUTH_SCOPES.sessions.view))
const canRevokeSessions = computed(() => authStore.hasScope(AUTH_SCOPES.sessions.revoke))
const canRevokeAllSessions = computed(() => authStore.hasScope(AUTH_SCOPES.sessions.revokeAll))
const canRefreshCurrentToken = computed(() => localUser.value.id === authStore.userId && !authStore.isImpersonating)
const isProtectedUser = computed(() => Boolean(localUser.value.isProtected))
const canImpersonateUser = computed(() =>
  canImpersonate.value
  && !isProtectedUser.value
  && !authStore.isImpersonating
  && localUser.value.id !== authStore.userId
  && localUser.value.isActive
  && !localUser.value.isLocked,
)
const showAccountActions = computed(() =>
  !isProtectedUser.value
  && (
    canSetActive.value
    || canSetLocked.value
    || canChangePassword.value
    || canSendCredentials.value
    || canImpersonateUser.value
  ),
)
const showRoleActions = computed(() => canAssignRoles.value || canRevokeRoles.value)
const showScopeActions = computed(() => canAssignScopes.value || canRevokeScopes.value)
const showSessionActions = computed(() => canRefreshCurrentToken.value || canRevokeAllSessions.value)

const tabs = computed<DhTabItem[]>(() => {
  const items: DhTabItem[] = [
    { key: 'summary', label: 'Resumen' },
  ]

  if (canViewUserRoles.value) items.push({ key: 'roles', label: `${t('users.roles')} (${roles.value.length})` })
  if (canViewUserScopes.value) items.push({ key: 'scopes', label: `${t('users.scopes')} (${directScopes.value.length})` })
  if (canViewPermissions.value) items.push({ key: 'permissions', label: t('users.permissions') })
  if (canViewProfile.value) items.push({ key: 'profile', label: 'Preferencias' })

  if (canViewSessions.value) {
    items.push({ key: 'sessions', label: `${t('users.sessions')} (${sessions.value.length})` })
  }

  return items
})

function formatDate(value: string | null) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

async function loadRelated() {
  loading.value = true
  try {
    const [userRoles, userScopes, userPermissions, userSessions, roleOptions, scopeOptions] = await Promise.all([
      canViewUserRoles.value ? UsersService.getRoles(localUser.value.id) : Promise.resolve([]),
      canViewUserScopes.value ? UsersService.getScopes(localUser.value.id) : Promise.resolve([]),
      canViewPermissions.value ? UsersService.getPermissions(localUser.value.id) : Promise.resolve(null),
      canViewSessions.value ? SessionsService.getByUser(localUser.value.id, { pageNumber: 1, pageSize: 50 }) : Promise.resolve([]),
      canAssignRoles.value ? RolesService.select() : Promise.resolve([]),
      canAssignScopes.value ? ScopesService.select() : Promise.resolve([]),
    ])

    roles.value = canViewUserRoles.value ? userRoles : []
    directScopes.value = canViewUserScopes.value ? userScopes : []
    permissions.value = canViewPermissions.value ? userPermissions : null
    sessions.value = canViewSessions.value ? userSessions : []
    availableRoles.value = roleOptions
    availableScopes.value = scopeOptions
  } catch (error) {
    toastStore.backendError(error, 'No se pudo cargar el detalle del usuario.')
  } finally {
    loading.value = false
  }
}

async function refreshParent() {
  await props.onSaved?.()
}

async function activate() {
  if (!canSetActive.value || isProtectedUser.value) return
  await UsersService.activate(localUser.value.id)
  localUser.value.isActive = true
  toastStore.success('Usuario activado')
  await refreshParent()
}

async function inactivate() {
  if (!canSetActive.value || isProtectedUser.value) return
  await UsersService.inactivate(localUser.value.id)
  localUser.value.isActive = false
  toastStore.success('Usuario inactivado')
  await refreshParent()
}

function openBlockModal() {
  if (!canSetLocked.value || isProtectedUser.value) return

  modalStore.open({
    title: t('common.block'),
    component: AuthReasonModal,
    size: 'md',
    props: {
      title: 'Bloquear usuario',
      message: `Bloquear a ${localUser.value.displayName || localUser.value.userName}`,
      confirmLabel: t('common.block'),
      danger: true,
      onConfirm: async (reason: string | null) => {
        await UsersService.block(localUser.value.id, reason)
        localUser.value.isLocked = true
        toastStore.success('Usuario bloqueado')
        await refreshParent()
      },
    },
  })
}

async function unblock() {
  if (!canSetLocked.value || isProtectedUser.value) return
  await UsersService.unblock(localUser.value.id)
  localUser.value.isLocked = false
  toastStore.success('Usuario desbloqueado')
  await refreshParent()
}

function openPasswordModal() {
  if (!canChangePassword.value || isProtectedUser.value) return

  modalStore.open({
    title: t('users.changePassword'),
    component: UserPasswordModal,
    size: 'md',
    props: { userId: localUser.value.id },
  })
}

function confirmSendCredentials() {
  if (!canSendCredentials.value || isProtectedUser.value) return

  modalStore.open({
    title: t('users.sendCredentials'),
    component: DhConfirmDialog,
    size: 'md',
    props: {
      title: t('users.sendCredentials'),
      message: t('users.sendCredentialsConfirm'),
      confirmLabel: t('users.sendCredentialsAction'),
      cancelLabel: t('common.cancel'),
      onConfirm: sendCredentials,
      onCancel: () => modalStore.close(),
    },
  })
}

function confirmImpersonate() {
  if (!canImpersonateUser.value) return

  modalStore.open({
    title: t('users.impersonate'),
    component: DhConfirmDialog,
    size: 'md',
    props: {
      title: t('users.impersonate'),
      message: t('users.impersonateConfirm', {
        name: localUser.value.displayName || localUser.value.userName,
      }),
      confirmLabel: t('users.impersonateAction'),
      cancelLabel: t('common.cancel'),
      onConfirm: startImpersonation,
      onCancel: () => modalStore.close(),
    },
  })
}

async function startImpersonation() {
  try {
    await authStore.startImpersonation(localUser.value.id)
    modalStore.close()
    toastStore.success(t('users.impersonateSuccess'))
    await router.push('/')
  } catch (error) {
    toastStore.backendError(error, t('users.impersonateError'))
  }
}

async function sendCredentials() {
  if (sendingCredentials.value) return

  sendingCredentials.value = true
  try {
    const credentials = await UsersService.issueCredentials(localUser.value.id)

    try {
      await NotificationsService.sendAccessCredentialsEmail({
        userId: credentials.userId,
        userName: credentials.userName,
        email: credentials.email,
        displayName: credentials.displayName,
        temporaryPassword: credentials.temporaryPassword,
        systems: credentials.systems,
      })
    } catch (error) {
      toastStore.backendError(error, t('users.sendCredentialsEmailError'))
      return
    }

    modalStore.close()
    toastStore.success(t('users.sendCredentialsSuccess'))
    await refreshParent()
  } catch (error) {
    toastStore.backendError(error, t('users.sendCredentialsIssueError'))
  } finally {
    sendingCredentials.value = false
  }
}

function roleItems(items: RoleSelectDto[]): AuthMultiSelectItem[] {
  return items.map((role) => ({ id: role.id, label: role.name, badge: 'Rol' }))
}

const MODULE_LABELS: Record<string, string> = {
  auth: 'Seguridad y usuarios',
  pricing: 'Pricing · Tarifas',
  crm: 'CRM · Clientes',
  srm: 'SRM · Proveedores',
  config: 'Configuración y catálogos',
  auditlogs: 'Auditoría',
  storage: 'Almacenamiento',
  notifications: 'Notificaciones',
  reports: 'Reportes',
  ai: 'Inteligencia artificial',
  agent: 'Automatización de navieras',
  monitoring: 'Monitoreo',
  dynamics: 'Dynamics 365',
  system: 'Sistema',
  dataextraction: 'Extracción de datos',
  'data-extraction': 'Extracción de datos',
  content: 'Contenido',
  view: 'Acceso a módulos',
}

function scopeModuleName(code: string): string {
  const prefix = code.trim().split('.')[0]?.toLowerCase() || ''
  return MODULE_LABELS[prefix] || (prefix ? prefix.toUpperCase() : 'Otros')
}

function groupedScopes<T>(items: readonly T[], codeOf: (item: T) => string) {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const name = scopeModuleName(codeOf(item))
    const list = groups.get(name) ?? []
    list.push(item)
    groups.set(name, list)
  }
  return Array.from(groups, ([name, scopes]) => ({ name, scopes }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

const directScopeGroups = computed(() => groupedScopes(directScopes.value, (scope) => scope.scopeCode))
const effectiveScopeGroups = computed(() => groupedScopes(permissions.value?.effectiveScopes ?? [], (scope) => scope.scopeCode))

function scopeItems(items: ScopeSelectDto[]): AuthMultiSelectItem[] {
  return items.map((scope) => ({
    id: scope.id,
    label: scope.name,
    description: scope.code,
    badge: 'Scope',
    group: scopeModuleName(scope.code),
  }))
}

function openAssignRoles() {
  if (!canAssignRoles.value || isProtectedUser.value) return

  const selected = roles.value.map((role) => role.roleId)
  modalStore.open({
    title: t('users.assignRoles'),
    component: AuthMultiSelectModal,
    size: 'lg',
    props: {
      title: t('users.assignRoles'),
      description: 'Seleccione los roles que desea asignar al usuario.',
      items: roleItems(availableRoles.value),
      initiallySelectedIds: selected,
      confirmLabel: t('common.assign'),
      onConfirm: async (ids: string[]) => {
        const toAssign = ids.filter((id) => !selected.includes(id))
        if (toAssign.length > 0) await UsersService.assignRoles(localUser.value.id, { roleIds: toAssign })
        toastStore.success('Roles asignados')
        await loadRelated()
        await refreshParent()
      },
    },
  })
}

function openRevokeRoles() {
  if (!canRevokeRoles.value || isProtectedUser.value || roles.value.length === 0) return

  modalStore.open({
    title: t('users.revokeRoles'),
    component: AuthMultiSelectModal,
    size: 'lg',
    props: {
      title: t('users.revokeRoles'),
      description: 'Seleccione los roles que desea quitar del usuario.',
      items: roles.value.map((role) => ({ id: role.roleId, label: role.roleName, badge: 'Rol' })),
      confirmLabel: t('common.revoke'),
      onConfirm: async (ids: string[]) => {
        if (ids.length > 0) await UsersService.revokeRoles(localUser.value.id, { roleIds: ids })
        toastStore.success('Roles revocados')
        await loadRelated()
        await refreshParent()
      },
    },
  })
}

// Auth sigue verificando los permisos efectivos en el servidor. El catálogo
// completo aparece agrupado por módulo; la selección no implica permisos globales.
function openAssignScopes() {
  if (!canAssignScopes.value || isProtectedUser.value) return

  const selected = directScopes.value.map((scope) => scope.scopeId)
  modalStore.open({
    title: t('users.assignScopes'),
    component: AuthMultiSelectModal,
    size: 'lg',
    props: {
      title: t('users.assignScopes'),
      description: 'Busque o filtre por módulo y seleccione los scopes directos que desea asignar.',
      items: scopeItems(availableScopes.value),
      initiallySelectedIds: selected,
      confirmLabel: t('common.assign'),
      onConfirm: async (ids: string[]) => {
        const toAssign = ids.filter((id) => !selected.includes(id))
        if (toAssign.length > 0) await UsersService.assignScopes(localUser.value.id, { scopeIds: toAssign })
        toastStore.success('Scopes asignados')
        await loadRelated()
        await refreshParent()
      },
    },
  })
}

function openRevokeScopes() {
  if (!canRevokeScopes.value || isProtectedUser.value || directScopes.value.length === 0) return

  modalStore.open({
    title: t('users.revokeScopes'),
    component: AuthMultiSelectModal,
    size: 'lg',
    props: {
      title: t('users.revokeScopes'),
      description: 'Seleccione los scopes directos que desea quitar del usuario.',
      items: directScopes.value.map((scope) => ({ id: scope.scopeId, label: scope.scopeName, description: scope.scopeCode, badge: 'Scope', group: scopeModuleName(scope.scopeCode) })),
      confirmLabel: t('common.revoke'),
      danger: true,
      onConfirm: async (ids: string[]) => {
        if (ids.length > 0) await UsersService.revokeScopes(localUser.value.id, { scopeIds: ids })
        toastStore.success('Scopes revocados')
        await loadRelated()
        await refreshParent()
      },
    },
  })
}

function openRevokeSession(session: SessionDto) {
  if (!canRevokeSessions.value || session.isRevoked) return

  modalStore.open({
    title: t('sessions.revoke'),
    component: AuthReasonModal,
    size: 'md',
    props: {
      title: t('sessions.revoke'),
      message: session.id,
      confirmLabel: t('common.revoke'),
      danger: true,
      onConfirm: async (reason: string | null) => {
        await SessionsService.revoke(session.id, { revokedBy: authStore.userId, reason })
        toastStore.success('Sesión revocada')
        await loadRelated()
      },
    },
  })
}

function openRevokeAllSessions() {
  if (!canRevokeAllSessions.value) return

  modalStore.open({
    title: t('common.revokeAll'),
    component: AuthReasonModal,
    size: 'md',
    props: {
      title: 'Revocar sesiones del usuario',
      message: 'Esto revoca todas las sesiones activas de este usuario.',
      confirmLabel: t('common.revokeAll'),
      danger: true,
      onConfirm: async (reason: string | null) => {
        await SessionsService.revokeByUser(localUser.value.id, { revokedBy: authStore.userId, reason })
        toastStore.success('Sesiones revocadas')
        await loadRelated()
      },
    },
  })
}

async function refreshCurrentToken() {
  if (!canRefreshCurrentToken.value || !authStore.refreshToken) return

  try {
    const response = await AuthService.refreshToken({ refreshToken: authStore.refreshToken })
    authStore.setSession(response)
    toastStore.success('Token refrescado')
  } catch (error) {
    toastStore.backendError(error, 'No se pudo refrescar el token.')
  }
}

watch([canViewUserRoles, canViewUserScopes, canViewPermissions, canViewSessions], () => {
  if (!canViewUserRoles.value) roles.value = []
  if (!canViewUserScopes.value) directScopes.value = []
  if (!canViewPermissions.value) permissions.value = null
  if (!canViewSessions.value) sessions.value = []
  if (!tabs.value.some(tab => tab.key === activeTab.value)) activeTab.value = 'summary'
  void loadRelated()
})
onMounted(loadRelated)
</script>

<template>
  <section class="space-y-5">
    <div class="rounded-[28px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5">
      <div class="flex items-start justify-between gap-4">
        <div>
          <h3 class="text-xl font-black text-[var(--dh-text)]">{{ localUser.displayName || localUser.userName }}</h3>
          <p class="mt-1 text-sm font-semibold text-[var(--dh-text-muted)]">{{ localUser.email }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <DhBadge v-for="system in localUser.systems ?? []" :key="system" :label="systemLabel(system)" variant="primary" />
            <DhBadge v-if="!localUser.systems?.length" :label="localUser.systems ? 'Sin acceso' : 'Pendiente de consulta'" variant="neutral" />
            <DhBadge v-if="localUser.isProtected" :label="t('users.protectedUser')" variant="warning" />
            <DhBadge :label="localUser.isActive ? t('common.active') : t('common.inactive')" :variant="localUser.isActive ? 'success' : 'neutral'" />
            <DhBadge :label="localUser.isLocked ? 'Bloqueado' : 'Desbloqueado'" :variant="localUser.isLocked ? 'danger' : 'success'" />
          </div>
        </div>
      </div>

      <div v-if="showAccountActions" class="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <DhButton v-if="canSetActive && localUser.isActive" :icon="Ban" label="Inactivar" variant="secondary" @click="inactivate" />
        <DhButton v-else-if="canSetActive" :icon="CheckCircle2" label="Activar" @click="activate" />
        <DhButton v-if="canSetLocked && localUser.isLocked" :icon="Unlock" label="Desbloquear" variant="secondary" @click="unblock" />
        <DhButton v-else-if="canSetLocked" :icon="Lock" label="Bloquear" variant="danger" @click="openBlockModal" />
        <DhButton v-if="canChangePassword" :icon="UserCog" label="Cambiar contraseña" variant="secondary" @click="openPasswordModal" />
        <DhButton v-if="canSendCredentials" :icon="Send" :label="t('users.sendCredentials')" variant="secondary" :disabled="sendingCredentials" @click="confirmSendCredentials" />
        <DhButton v-if="canImpersonateUser" :icon="UserRoundCheck" :label="t('users.impersonate')" variant="secondary" @click="confirmImpersonate" />
      </div>
    </div>

    <DhTabs v-model="activeTab" :items="tabs" />

    <div v-if="loading" class="rounded-[28px] border border-[var(--dh-border)] p-8 text-center text-sm font-bold text-[var(--dh-text-muted)]">
      {{ t('common.loading') }}
    </div>

    <section v-else-if="activeTab === 'summary'" class="grid gap-3 md:grid-cols-2">
      <div class="rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
        <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">ID</p>
        <p class="mt-2 break-all text-sm font-bold text-[var(--dh-text)]">{{ localUser.id }}</p>
      </div>
      <div class="rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
        <p class="text-xs font-black uppercase tracking-[0.14em] text-[var(--dh-text-muted)]">Último login</p>
        <p class="mt-2 text-sm font-bold text-[var(--dh-text)]">{{ formatDate(localUser.lastLoginAt) }}</p>
      </div>
    </section>

    <section v-else-if="activeTab === 'profile' && canViewProfile" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h4 class="text-sm font-black text-[var(--dh-text)]">Preferencias guardadas</h4>
        <DhButton :icon="RefreshCcw" label="Actualizar" variant="secondary" :loading="profileLoading" @click="loadProfile" />
      </div>
      <p v-if="profileError" role="alert" class="text-sm font-semibold text-[var(--dh-text-muted)]">No se pudieron consultar las preferencias guardadas.</p>
      <p v-else-if="profileLoading && !profile" class="text-sm font-semibold text-[var(--dh-text-muted)]">{{ t('common.loading') }}</p>
      <template v-else-if="profile">
        <div class="flex flex-wrap gap-2">
          <DhBadge :label="profile.hasAvatar ? 'Avatar guardado' : 'Sin avatar'" variant="neutral" />
          <DhBadge :label="profile.hasMascot ? 'Mascota guardada' : 'Sin imagen de mascota'" variant="neutral" />
          <DhBadge :label="profile.hasBackground ? 'Fondo guardado' : 'Sin fondo'" variant="neutral" />
          <DhBadge :label="`Revisión ${profile.revision}`" variant="neutral" />
        </div>
        <p v-if="Object.keys(profile.preferences).length === 0" class="text-sm text-[var(--dh-text-muted)]">No hay preferencias guardadas en el servidor.</p>
        <section v-for="(values, section) in profile.preferences" :key="section" class="overflow-hidden rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-card)]">
          <header class="border-b border-[var(--dh-border)] px-4 py-3">
            <h4 class="text-sm font-black text-[var(--dh-text)]">{{ profileLabel(section) }}</h4>
          </header>
          <div class="grid gap-2 p-3 md:grid-cols-2">
            <div v-for="(value, key) in values" :key="key" class="min-w-0 rounded-xl border border-[var(--dh-border)] p-3">
              <p class="text-xs font-bold text-[var(--dh-text-muted)]">{{ profileLabel(key) }}</p>
              <p class="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--dh-text)]">{{ profileValue(value) }}</p>
            </div>
          </div>
        </section>
      </template>
    </section>

    <section v-else-if="activeTab === 'roles' && canViewUserRoles" class="space-y-3">
      <div v-if="showRoleActions" class="flex justify-end gap-2">
        <DhButton v-if="canAssignRoles" :icon="ShieldPlus" :label="t('users.assignRoles')" @click="openAssignRoles" />
        <DhButton v-if="canRevokeRoles && roles.length > 0" :icon="ShieldMinus" :label="t('users.revokeRoles')" variant="secondary" @click="openRevokeRoles" />
      </div>
      <div class="grid gap-2 md:grid-cols-2">
        <div v-for="role in roles" :key="role.roleId" class="rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
          <div class="flex items-center gap-3"><Shield class="h-4 w-4 text-[var(--dh-primary)]" /><p class="font-black text-[var(--dh-text)]">{{ role.roleName }}</p></div>
        </div>
      </div>
    </section>

    <section v-else-if="activeTab === 'scopes' && canViewUserScopes" class="space-y-3">
      <div v-if="showScopeActions" class="flex flex-wrap justify-end gap-2">
        <DhButton v-if="canAssignScopes" :icon="KeyRound" :label="t('users.assignScopes')" @click="openAssignScopes" />
        <DhButton v-if="canRevokeScopes && directScopes.length > 0" :icon="Ban" :label="t('users.revokeScopes')" variant="secondary" @click="openRevokeScopes" />
      </div>
      <p class="text-xs font-semibold text-[var(--dh-text-muted)]">
        {{ directScopes.length }} scopes directos en {{ directScopeGroups.length }} módulos. Los heredados por roles se consultan en Permisos.
      </p>
      <p v-if="!directScopeGroups.length" class="rounded-[22px] border border-[var(--dh-border)] p-5 text-sm text-[var(--dh-text-muted)]">
        No hay scopes directos asignados. Los roles pueden seguir otorgando permisos.
      </p>
      <section v-for="group in directScopeGroups" :key="group.name" class="overflow-hidden rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-card)]">
        <header class="flex items-center justify-between gap-2 border-b border-[var(--dh-border)] px-4 py-3">
          <h4 class="text-sm font-black text-[var(--dh-text)]">{{ group.name }}</h4>
          <span class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ group.scopes.length }} scopes</span>
        </header>
        <div class="grid gap-2 p-3 md:grid-cols-2">
          <div v-for="scope in group.scopes" :key="scope.scopeId" class="min-w-0 rounded-xl border border-[var(--dh-border)] p-3">
            <p class="break-words text-sm font-bold text-[var(--dh-text)]">{{ scope.scopeName }}</p>
            <p class="mt-1 break-all text-xs font-semibold text-[var(--dh-primary)]">{{ scope.scopeCode }}</p>
          </div>
        </div>
      </section>
    </section>

    <section v-else-if="activeTab === 'permissions' && canViewPermissions" class="space-y-4">
      <h4 class="font-black text-[var(--dh-text)]">{{ t('users.effectiveScopes') }}</h4>
      <p class="text-xs font-semibold text-[var(--dh-text-muted)]">
        {{ permissions?.effectiveScopes?.length ?? 0 }} scopes efectivos en {{ effectiveScopeGroups.length }} módulos, incluyendo los heredados por roles.
      </p>
      <p v-if="!effectiveScopeGroups.length" class="text-sm font-semibold text-[var(--dh-text-muted)]">No se encontraron permisos efectivos.</p>
      <section v-for="group in effectiveScopeGroups" :key="group.name" class="overflow-hidden rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-card)]">
        <header class="flex items-center justify-between gap-2 border-b border-[var(--dh-border)] px-4 py-3">
          <h5 class="text-sm font-black text-[var(--dh-text)]">{{ group.name }}</h5>
          <span class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ group.scopes.length }} scopes</span>
        </header>
        <div class="grid gap-2 p-3 md:grid-cols-2">
          <div v-for="scope in group.scopes" :key="scope.scopeId" class="min-w-0 rounded-xl border border-[var(--dh-border)] p-3">
            <p class="break-words text-sm font-bold text-[var(--dh-text)]">{{ scope.scopeName }}</p>
            <p class="mt-1 break-all text-xs font-semibold text-[var(--dh-primary)]">{{ scope.scopeCode }}</p>
          </div>
        </div>
      </section>
    </section>

    <section v-else-if="activeTab === 'sessions' && canViewSessions" class="space-y-3">
      <div v-if="showSessionActions" class="flex justify-end gap-2">
        <DhButton v-if="canRefreshCurrentToken" :icon="RefreshCcw" :label="t('common.refreshSession')" variant="secondary" @click="refreshCurrentToken" />
        <DhButton v-if="canRevokeAllSessions" :icon="Ban" :label="t('common.revokeAll')" variant="danger" @click="openRevokeAllSessions" />
      </div>
      <div class="grid gap-2">
        <div v-for="session in sessions" :key="session.id" class="rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="break-all text-xs font-black text-[var(--dh-text)]">{{ session.id }}</p>
              <p class="mt-1 truncate text-xs font-semibold text-[var(--dh-text-muted)]">{{ session.userAgent ?? '—' }}</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ session.ipAddress ?? '—' }} · {{ formatDate(session.createdAt) }}</p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <DhBadge :label="session.isRevoked ? 'Revocada' : 'Activa'" :variant="session.isRevoked ? 'danger' : 'success'" />
              <button v-if="canRevokeSessions && !session.isRevoked" class="rounded-2xl p-2 text-red-500 hover:bg-red-500/10" title="Revocar" @click="openRevokeSession(session)"><MonitorCheck class="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      </div>
    </section>
  </section>
</template>
