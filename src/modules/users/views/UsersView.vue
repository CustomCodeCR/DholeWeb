<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { KeyRound, Pencil, Send, Trash2, Users } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { DhBadge, DhButton } from '@/shared/components/atoms'
import { DhCrudToolbar, DhDataTable, DhPagination, type DhTableColumn } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import { useToastStore } from '@/core/stores/toastStore'
import { useDrawerStore } from '@/core/stores/drawerStore'
import { useModalStore } from '@/core/stores/modalStore'
import { useAuthStore } from '@/core/stores/authStore'
import { AUTH_SCOPES } from '@/core/auth/scopes'
import { systemLabel } from '@/core/auth/systems'
import { UsersService } from '@/core/services/usersService'
import { NotificationsService } from '@/core/services/notificationsService'
import type { UserDto } from '@/core/interfaces/users'
import { parseDate } from '@/core/utils/date'
import UserFormDrawer from '@/modules/users/components/UserFormDrawer.vue'
import UserDetailDrawer from '@/modules/users/components/UserDetailDrawer.vue'
import UserPasswordModal from '@/modules/users/components/UserPasswordModal.vue'
import DhConfirmDialog from '@/shared/components/molecules/DhConfirmDialog.vue'
import { useViewShortcuts } from '@/core/composables/useViewShortcuts'

const { t } = useI18n()
const route = useRoute()
const toastStore = useToastStore()
const drawerStore = useDrawerStore()
const modalStore = useModalStore()
const authStore = useAuthStore()

const loading = ref(false)
const search = ref(typeof route.query.search === 'string' ? route.query.search : '')
let lastOpenedRecordId: string | null = null
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)
const users = ref<UserDto[]>([])
const sendingCredentialUserIds = new Set<string>()

const canCreate = computed(() => authStore.hasScope(AUTH_SCOPES.users.create))
const canUpdate = computed(() => authStore.hasScope(AUTH_SCOPES.users.update))
const canDelete = computed(() => authStore.hasScope(AUTH_SCOPES.users.delete))
const canChangePassword = computed(() => authStore.hasScope(AUTH_SCOPES.users.changePassword))
const canSendCredentials = computed(() => authStore.hasScope(AUTH_SCOPES.users.sendCredentials))
const showRowActions = computed(
  () => canUpdate.value || canDelete.value || canChangePassword.value || canSendCredentials.value,
)

const columns = computed<DhTableColumn<UserDto>[]>(() => {
  const base: DhTableColumn<UserDto>[] = [
    { key: 'userName', group: t('users.displayName'), label: t('users.userName') },
    { key: 'displayName', group: t('users.displayName'), label: t('users.displayName') },
    { key: 'email', group: t('users.displayName'), label: t('users.email') },
    { key: 'systems', label: 'Sistemas autorizados' },
    { key: 'lastLoginAt', label: t('users.lastLogin') },
    { key: 'isLocked', label: t('users.locked'), align: 'center' },
    { key: 'isActive', label: t('users.status'), align: 'center' },
  ]

  if (showRowActions.value) {
    base.push({ key: 'actions', label: '', align: 'right' })
  }

  return base
})

async function loadUsers() {
  try {
    loading.value = true
    const result = await UsersService.browsePaged({
      pageNumber: page.value,
      pageSize: route.query.recordId ? Math.max(100, pageSize.value) : pageSize.value,
      search: search.value || undefined,
    })
    users.value = result.items
    const requestedId = typeof route.query.recordId === 'string' ? route.query.recordId : ''
    if (requestedId && lastOpenedRecordId !== requestedId) {
      const requested = users.value.find((item) => item.id === requestedId)
      if (requested) {
        lastOpenedRecordId = requestedId
        openDetailDrawer(requested)
      }
    }
    total.value = result.totalCount ?? result.items.length
  } catch (error) {
    toastStore.backendError(error, 'No se pudieron cargar los usuarios.')
  } finally {
    loading.value = false
  }
}

function openCreateDrawer() {
  if (!canCreate.value) return
  drawerStore.open({ title: t('users.new'), component: UserFormDrawer, size: 'lg', props: { onSaved: loadUsers } })
}

function openEditDrawer(user: UserDto) {
  if (!canUpdate.value || user.isProtected) return
  drawerStore.open({ title: t('common.edit'), component: UserFormDrawer, size: 'lg', props: { user, onSaved: loadUsers } })
}

function openDetailDrawer(user: UserDto) {
  drawerStore.open({
    title: user.displayName || user.userName,
    component: UserDetailDrawer,
    size: 'xl',
    props: { user, onSaved: loadUsers },
  })
}

function openPasswordModal(user: UserDto) {
  if (!canChangePassword.value || user.isProtected) return

  modalStore.open({
    title: t('users.changePassword'),
    component: UserPasswordModal,
    size: 'md',
    props: { userId: user.id, onSaved: loadUsers },
  })
}

function confirmSendCredentials(user: UserDto) {
  if (!canSendCredentials.value || user.isProtected) return

  modalStore.open({
    title: t('users.sendCredentials'),
    component: DhConfirmDialog,
    size: 'md',
    props: {
      title: t('users.sendCredentials'),
      message: t('users.sendCredentialsConfirm'),
      confirmLabel: t('users.sendCredentialsAction'),
      cancelLabel: t('common.cancel'),
      onConfirm: async () => {
        if (sendingCredentialUserIds.has(user.id)) return

        sendingCredentialUserIds.add(user.id)
        try {
          const credentials = await UsersService.issueCredentials(user.id)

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
          await loadUsers()
        } catch (error) {
          toastStore.backendError(error, t('users.sendCredentialsIssueError'))
        } finally {
          sendingCredentialUserIds.delete(user.id)
        }
      },
      onCancel: () => modalStore.close(),
    },
  })
}

function confirmDelete(user: UserDto) {
  if (!canDelete.value || user.isProtected) return

  modalStore.open({
    title: t('common.delete'),
    component: DhConfirmDialog,
    size: 'md',
    props: {
      title: t('common.delete'),
      message: `¿Eliminar ${user.displayName || user.userName}?`,
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      danger: true,
      onConfirm: async () => {
        await UsersService.delete(user.id)
        modalStore.close()
        toastStore.success('Usuario eliminado')
        await loadUsers()
      },
      onCancel: () => modalStore.close(),
    },
  })
}

watch([page, pageSize], loadUsers)
watch(
  () => [route.query.search, route.query.recordId],
  () => {
    search.value = typeof route.query.search === 'string' ? route.query.search : ''
    lastOpenedRecordId = null
    page.value = 1
    void loadUsers()
  },
)

useViewShortcuts({
  create: () => {
    if (canCreate.value) openCreateDrawer()
  },
  save: loadUsers,
  refresh: loadUsers,
})

onMounted(loadUsers)
</script>

<template>
  <section class="space-y-6">
    <DhPageHeader :title="t('users.title')" :subtitle="t('users.subtitle')" :icon="Users">
      <template v-if="canCreate" #actions><DhButton :label="t('users.new')" @click="openCreateDrawer" /></template>
    </DhPageHeader>

    <section class="dh-glass dh-liquid rounded-[32px] p-5">
      <DhCrudToolbar
        v-model:search="search"
        :title="t('users.title')"
        :create-label="t('users.new')"
        :show-create="canCreate"
        @create="openCreateDrawer"
        @refresh="loadUsers"
        @filter="loadUsers"
        @search="loadUsers"
      />

      <div class="mt-5">
        <DhDataTable :columns="columns" :rows="users" :loading="loading" :empty-text="t('users.empty')" @row-click="openDetailDrawer">
          <template #cell-lastLoginAt="{ value }"><span class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ value ? parseDate(String(value)) : t('common.never') }}</span></template>
          <template #cell-systems="{ row }"><div class="flex flex-wrap gap-1"><DhBadge v-for="system in row.systems ?? []" :key="system" :label="systemLabel(system)" variant="primary" /><DhBadge v-if="!row.systems?.length" :label="row.systems ? 'Sin acceso' : 'Pendiente de consulta'" variant="neutral" /></div></template>
          <template #cell-isLocked="{ value }"><div class="flex justify-center"><DhBadge :label="value ? t('common.yes') : t('common.no')" :variant="value ? 'danger' : 'neutral'" /></div></template>
          <template #cell-isActive="{ value }"><div class="flex justify-center"><DhBadge :label="value ? t('common.active') : t('common.inactive')" :variant="value ? 'success' : 'neutral'" /></div></template>
          <template v-if="showRowActions" #cell-actions="{ row }">
            <div class="flex justify-end gap-1">
              <button v-if="canUpdate" :disabled="row.isProtected" :class="row.isProtected ? 'cursor-not-allowed opacity-40' : ''" class="rounded-2xl p-2 hover:bg-black/5 dark:hover:bg-white/10" title="Editar" @click.stop="openEditDrawer(row)"><Pencil class="h-4 w-4" /></button>
              <button v-if="canChangePassword" :disabled="row.isProtected" :class="row.isProtected ? 'cursor-not-allowed opacity-40' : ''" class="rounded-2xl p-2 hover:bg-black/5 dark:hover:bg-white/10" :title="t('users.changePassword')" @click.stop="openPasswordModal(row)"><KeyRound class="h-4 w-4" /></button>
              <button v-if="canSendCredentials" :disabled="row.isProtected" :class="row.isProtected ? 'cursor-not-allowed opacity-40' : ''" class="rounded-2xl p-2 hover:bg-black/5 dark:hover:bg-white/10" :title="t('users.sendCredentials')" @click.stop="confirmSendCredentials(row)"><Send class="h-4 w-4" /></button>
              <button v-if="canDelete" :disabled="row.isProtected" :class="row.isProtected ? 'cursor-not-allowed opacity-40' : ''" class="rounded-2xl p-2 text-red-500 hover:bg-red-500/10" title="Eliminar" @click.stop="confirmDelete(row)"><Trash2 class="h-4 w-4" /></button>
            </div>
          </template>
        </DhDataTable>
      </div>

      <div class="mt-5"><DhPagination v-model:page="page" v-model:page-size="pageSize" :total="total" /></div>
    </section>
  </section>
</template>
