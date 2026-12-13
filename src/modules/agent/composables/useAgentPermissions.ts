import { computed } from 'vue'
import { AGENT_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'

export function useAgentPermissions() {
  const authStore = useAuthStore()

  return {
    canViewProviders: computed(() => authStore.hasScope(AGENT_SCOPES.providers.view)),
    canManageProviders: computed(() => authStore.hasScope(AGENT_SCOPES.providers.manage)),
    canViewProvidersDetail: computed(() => authStore.hasScope(AGENT_SCOPES.providers.viewDetail)),
    canCreateProviders: computed(() => authStore.hasScope(AGENT_SCOPES.providers.create)),
    canEditProviders: computed(() => authStore.hasScope(AGENT_SCOPES.providers.edit)),
    canSetActiveProviders: computed(() => authStore.hasScope(AGENT_SCOPES.providers.setActive)),
    canViewDefinitions: computed(() => authStore.hasScope(AGENT_SCOPES.definitions.view)),
    canManageDefinitions: computed(() => authStore.hasScope(AGENT_SCOPES.definitions.manage)),
    canViewDefinitionsDetail: computed(() => authStore.hasScope(AGENT_SCOPES.definitions.viewDetail)),
    canCreateDefinitions: computed(() => authStore.hasScope(AGENT_SCOPES.definitions.create)),
    canEditDefinitions: computed(() => authStore.hasScope(AGENT_SCOPES.definitions.edit)),
    canSetActiveDefinitions: computed(() => authStore.hasScope(AGENT_SCOPES.definitions.setActive)),
    canViewCredentials: computed(() => authStore.hasScope(AGENT_SCOPES.credentials.view)),
    canManageCredentials: computed(() => authStore.hasScope(AGENT_SCOPES.credentials.manage)),
    canViewCredentialsDetail: computed(() => authStore.hasScope(AGENT_SCOPES.credentials.viewDetail)),
    canCreateCredentials: computed(() => authStore.hasScope(AGENT_SCOPES.credentials.create)),
    canEditCredentials: computed(() => authStore.hasScope(AGENT_SCOPES.credentials.edit)),
    canSetActiveCredentials: computed(() => authStore.hasScope(AGENT_SCOPES.credentials.setActive)),
    canVerifyCredentials: computed(() => authStore.hasScope(AGENT_SCOPES.credentials.verify)),
    canManageRoutes: computed(() => authStore.hasScope(AGENT_SCOPES.routes.manage)),
    canManageEquipment: computed(() => authStore.hasScope(AGENT_SCOPES.equipment.manage)),
    canManageCaptureRules: computed(() => authStore.hasScope(AGENT_SCOPES.captureRules.manage)),
    canManageExtractionFields: computed(() => authStore.hasScope(AGENT_SCOPES.extractionFields.manage)),
    canManagePrompts: computed(() => authStore.hasScope(AGENT_SCOPES.prompts.manage)),
    canViewMaerskOperations: computed(() =>
      authStore.hasScope(AGENT_SCOPES.browserProfiles.view) &&
      authStore.hasScope(AGENT_SCOPES.executions.view),
    ),
    canResetMaerskCircuit: computed(() =>
      authStore.hasScope(AGENT_SCOPES.browserProfiles.authenticate),
    ),
    canViewBrowserProfiles: computed(() => authStore.hasScope(AGENT_SCOPES.browserProfiles.view)),
    canAuthenticateBrowserProfiles: computed(() =>
      authStore.hasScope(AGENT_SCOPES.browserProfiles.authenticate),
    ),
    canViewSchedules: computed(() => authStore.hasScope(AGENT_SCOPES.schedules.view)),
    canCreateSchedules: computed(() => authStore.hasScope(AGENT_SCOPES.schedules.create)),
    canUpdateSchedules: computed(() => authStore.hasScope(AGENT_SCOPES.schedules.update)),
    canExecuteSchedules: computed(() => authStore.hasScope(AGENT_SCOPES.schedules.execute)),
    canViewExecutions: computed(() => authStore.hasScope(AGENT_SCOPES.executions.view)),
    canCreateExecutions: computed(() => authStore.hasScope(AGENT_SCOPES.executions.create)),
    canCancelExecutions: computed(() => authStore.hasScope(AGENT_SCOPES.executions.cancel)),
  }
}
