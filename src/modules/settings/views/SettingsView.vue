<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft, Bell, ContactRound, DatabaseZap, Info, Keyboard, Palette, RefreshCcw, Settings } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { AUTH_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { APP_CHANNEL, APP_COMMIT, APP_VERSION } from '@/core/version'
import { DhButton } from '@/shared/components/atoms'
import { DhCard } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import DatabaseMaintenanceView from './DatabaseMaintenanceView.vue'
import EmployeeDirectorySettingsView from './EmployeeDirectorySettingsView.vue'
import EnvironmentRecoveryView from './EnvironmentRecoveryView.vue'
import VersionUpdateNotificationSettingsView from './VersionUpdateNotificationSettingsView.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { t } = useI18n()
const showDirectory = computed(() => route.query.section === 'extensions')
const showVersionNotifications = computed(() => route.query.section === 'version-notifications')
const showDatabaseMaintenance = computed(
  () => route.query.section === 'database-maintenance' && canViewMaintenance.value,
)
const showEnvironmentRecovery = computed(
  () => route.query.section === 'environment-recovery' && canRecoverEnvironment.value,
)
const isSuperUser = computed(() => authStore.hasRole('SuperUsuario'))
const canViewMaintenance = computed(() => isSuperUser.value && authStore.hasScope(AUTH_SCOPES.databaseMaintenance.catalogView))
const canRecoverEnvironment = computed(() => canViewMaintenance.value && authStore.hasScope(AUTH_SCOPES.databaseMaintenance.reseedEnvironment))

const cards = computed(() => {
  const items = [
    {
      title: t('settings.appearance'),
      description: t('settings.appearanceDescription'),
      icon: Palette,
      path: '/settings/appearance',
    },
    {
      title: t('settings.directory'),
      description: t('settings.directoryDescription'),
      icon: ContactRound,
      path: '/settings?section=extensions',
    },
    {
      title: t('settings.versionNotificationsTitle'),
      description: t('settings.versionNotificationsDescription'),
      icon: Bell,
      path: '/settings?section=version-notifications',
    },
    {
      title: t('settings.shortcuts'),
      description: t('settings.shortcutsDescription'),
      icon: Keyboard,
      path: '/settings/shortcuts',
    },
  ]

  if (canViewMaintenance.value) {
    items.push(
      {
        title: t('settings.databaseMaintenance'),
        description: t('settings.databaseMaintenanceDescription'),
        icon: DatabaseZap,
        path: '/settings?section=database-maintenance',
      },
    )
  }
  if (canRecoverEnvironment.value) {
    items.push(
      {
        title: t('settings.environmentRecovery'),
        description: t('settings.environmentRecoveryDescription'),
        icon: RefreshCcw,
        path: '/settings?section=environment-recovery',
      },
    )
  }

  return items
})
</script>

<template>
  <section v-if="showDirectory" class="space-y-4">
    <DhButton
      :label="t('settings.backToSettings')"
      variant="secondary"
      :icon="ArrowLeft"
      @click="router.push('/settings')"
    />
    <EmployeeDirectorySettingsView />
  </section>

  <section v-else-if="showVersionNotifications" class="space-y-4">
    <VersionUpdateNotificationSettingsView />
  </section>

  <section v-else-if="showDatabaseMaintenance" class="space-y-4">
    <DhButton
      :label="t('settings.backToSettings')"
      variant="secondary"
      :icon="ArrowLeft"
      @click="router.push('/settings')"
    />
    <DatabaseMaintenanceView />
  </section>

  <section v-else-if="showEnvironmentRecovery" class="space-y-4">
    <DhButton
      :label="t('settings.backToSettings')"
      variant="secondary"
      :icon="ArrowLeft"
      @click="router.push('/settings')"
    />
    <EnvironmentRecoveryView />
  </section>

  <section v-else class="min-w-0 space-y-4 sm:space-y-6" data-settings-overview>
    <DhPageHeader :title="t('settings.title')" :subtitle="t('settings.subtitle')" :icon="Settings" />

    <div class="grid min-w-0 grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 2xl:grid-cols-3">
      <DhCard
        v-for="card in cards"
        :key="card.path"
        class="settings-mobile-card w-full"
        as="button"
        :interactive="true"
        :title="card.title"
        :subtitle="card.description"
        :icon="card.icon"
        @click="router.push(card.path)"
      />
    </div>

    <DhCard
      :title="t('settings.systemVersion')"
      :subtitle="t('settings.systemVersionDescription')"
      :icon="Info"
    >
      <div class="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
        <span class="font-black text-[var(--dh-text)]">v{{ APP_VERSION }}</span>
        <span class="text-[var(--dh-text-muted)]">
          {{ t('settings.versionChannel') }}:
          <strong class="text-[var(--dh-text)]">{{ APP_CHANNEL }}</strong>
        </span>
        <span v-if="APP_COMMIT" class="text-[var(--dh-text-muted)]">
          {{ t('settings.versionCommit') }}:
          <code class="break-all font-semibold text-[var(--dh-text)]">{{ APP_COMMIT }}</code>
        </span>
      </div>
    </DhCard>
  </section>
</template>

<style scoped>
@media (max-width: 639px) {
  .settings-mobile-card { padding: 1rem; overflow-wrap: anywhere; }
  .settings-mobile-card :deep(header) { align-items: center; gap: .75rem; margin-bottom: 0; }
  .settings-mobile-card :deep(h2) { font-size: 1rem; line-height: 1.35; }
  .settings-mobile-card :deep(p) { font-size: .76rem; line-height: 1.4; }
}
</style>
