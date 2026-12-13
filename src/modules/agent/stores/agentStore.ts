import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { AGENT_SCOPES } from '@/core/auth/scopes'
import type {
  AgentCredentialDto,
  AgentDefinitionDto,
  AgentEndpointCaptureDto,
  AgentExecutionDto,
  AgentExecutionStatus,
  AgentExtractionEquipmentDto,
  AgentExtractionFieldDto,
  AgentExtractionProfileDto,
  AgentExtractionRouteDto,
  AgentProviderDto,
  AgentScheduleDto,
  BrowserProfileDto,
} from '@/core/interfaces/agent'
import { AgentService } from '@/core/services/agentService'
import { useAuthStore } from '@/core/stores/authStore'

const RUNNING_STATUSES = new Set(['Pending', 'Queued', 'Running', 'WaitingForAuthentication'])

export const useAgentStore = defineStore('agent', () => {
  const authStore = useAuthStore()

  const providers = ref<AgentProviderDto[]>([])
  const definitions = ref<AgentDefinitionDto[]>([])
  const credentials = ref<AgentCredentialDto[]>([])
  const browserProfiles = ref<BrowserProfileDto[]>([])
  const schedules = ref<AgentScheduleDto[]>([])
  const extractionProfiles = ref<AgentExtractionProfileDto[]>([])
  const selectedProfile = ref<AgentExtractionProfileDto | null>(null)

  const routes = ref<AgentExtractionRouteDto[]>([])
  const equipment = ref<AgentExtractionEquipmentDto[]>([])
  const captures = ref<AgentEndpointCaptureDto[]>([])
  const fields = ref<AgentExtractionFieldDto[]>([])
  const profileConfigurationId = ref<string | null>(null)

  const executions = ref<AgentExecutionDto[]>([])
  const selectedExecution = ref<AgentExecutionDto | null>(null)

  const serviceOnline = ref(false)
  const loading = ref(false)
  const lastRefreshAt = ref<Date | null>(null)
  let pendingLoads = 0
  let operationalEpoch = 0
  watch(() => [authStore.userId, authStore.hasScope(AGENT_SCOPES.browserProfiles.view), authStore.hasScope(AGENT_SCOPES.schedules.view), authStore.hasScope(AGENT_SCOPES.executions.view), authStore.hasScope(AGENT_SCOPES.executions.viewDetail)] as const,
    () => { operationalEpoch++; browserProfiles.value = []; schedules.value = []; executions.value = []; selectedExecution.value = null }, { flush: 'sync' })
  let catalogEpoch = 0
  let profileEpoch = 0
  let profileDetailSequence = 0
  watch(() => [authStore.userId, authStore.hasScope(AGENT_SCOPES.extractionProfiles.view), authStore.hasScope(AGENT_SCOPES.extractionProfiles.viewDetail), authStore.hasScope(AGENT_SCOPES.routes.view), authStore.hasScope(AGENT_SCOPES.equipment.view), authStore.hasScope(AGENT_SCOPES.captureRules.view), authStore.hasScope(AGENT_SCOPES.extractionFields.view)] as const,
    () => { profileEpoch++; profileDetailSequence++; extractionProfiles.value = []; selectedProfile.value = null; clearProfileConfiguration() }, { flush: 'sync' })
  watch(() => [authStore.userId, authStore.hasScope(AGENT_SCOPES.providers.view), authStore.hasScope(AGENT_SCOPES.definitions.view), authStore.hasScope(AGENT_SCOPES.credentials.view)] as const,
    ([owner, providersAllowed, definitionsAllowed, credentialsAllowed], [previousOwner]) => {
      catalogEpoch++
      if (owner !== previousOwner || !providersAllowed) providers.value = []
      if (owner !== previousOwner || !definitionsAllowed) definitions.value = []
      if (owner !== previousOwner || !credentialsAllowed) credentials.value = []
    }, { flush: 'sync' })

  const profileCrudAvailable = computed(() => AgentService.profiles.contractAvailable)
  const activeProviders = computed(() => providers.value.filter((item) => item.isActive))
  const activeSchedules = computed(() => schedules.value.filter((item) => item.isActive))
  const activeRoutes = computed(() => routes.value.filter((item) => item.isActive))
  const activeEquipment = computed(() => equipment.value.filter((item) => item.isActive))
  const activeCaptures = computed(() => captures.value.filter((item) => item.isActive))
  const activeFields = computed(() => fields.value.filter((item) => item.isActive))
  const plannedSearchCount = computed(() => activeRoutes.value.length * activeEquipment.value.length)
  const runningExecutions = computed(() =>
    executions.value.filter((item) => RUNNING_STATUSES.has(item.status)),
  )
  const failedExecutions = computed(() =>
    executions.value.filter((item) => item.status === 'Failed'),
  )
  const nextSchedule = computed(() =>
    [...activeSchedules.value]
      .filter((item) => item.nextExecutionAt)
      .sort(
        (a, b) =>
          new Date(a.nextExecutionAt ?? 0).getTime() -
          new Date(b.nextExecutionAt ?? 0).getTime(),
      )[0] ?? null,
  )

  function beginLoad() {
    pendingLoads += 1
    loading.value = true
  }

  function endLoad() {
    pendingLoads = Math.max(0, pendingLoads - 1)
    loading.value = pendingLoads > 0
    lastRefreshAt.value = new Date()
  }

  async function withLoading<T>(action: () => Promise<T>): Promise<T> {
    beginLoad()
    try {
      return await action()
    } finally {
      endLoad()
    }
  }

  async function checkHealth() {
    try {
      serviceOnline.value = await AgentService.checkHealth()
    } catch {
      serviceOnline.value = false
    }
    return serviceOnline.value
  }

  async function loadProviders() {
    if (!authStore.hasScope(AGENT_SCOPES.providers.view)) { providers.value = []; return providers.value }
    const owner = authStore.userId
    const epoch = catalogEpoch
    const next = await withLoading(() => AgentService.providers.browse())
    if (epoch === catalogEpoch && owner === authStore.userId && authStore.hasScope(AGENT_SCOPES.providers.view)) providers.value = next
    return providers.value
  }

  async function loadDefinitions(providerId?: string) {
    if (!authStore.hasScope(AGENT_SCOPES.definitions.view)) { definitions.value = []; return definitions.value }
    const owner = authStore.userId
    const epoch = catalogEpoch
    const next = await withLoading(() => AgentService.definitions.browse(providerId))
    if (epoch === catalogEpoch && owner === authStore.userId && authStore.hasScope(AGENT_SCOPES.definitions.view)) definitions.value = next
    return definitions.value
  }

  async function loadCredentials(providerId?: string) {
    if (!authStore.hasScope(AGENT_SCOPES.credentials.view)) { credentials.value = []; return credentials.value }
    const owner = authStore.userId
    const epoch = catalogEpoch
    const next = await withLoading(() => AgentService.credentials.browse(providerId))
    if (epoch === catalogEpoch && owner === authStore.userId && authStore.hasScope(AGENT_SCOPES.credentials.view)) credentials.value = next
    return credentials.value
  }

  async function loadBrowserProfiles(providerId?: string) {
    if (!authStore.hasScope(AGENT_SCOPES.browserProfiles.view)) { browserProfiles.value = []; return browserProfiles.value }
    const epoch = operationalEpoch
    const next = await withLoading(() => AgentService.browserProfiles.browse(providerId))
    if (epoch === operationalEpoch && authStore.hasScope(AGENT_SCOPES.browserProfiles.view)) browserProfiles.value = next
    return browserProfiles.value
  }

  async function loadProfiles() {
    if (!authStore.hasScope(AGENT_SCOPES.extractionProfiles.view)) { extractionProfiles.value = []; return extractionProfiles.value }
    const epoch = profileEpoch
    const next = await withLoading(() => AgentService.profiles.browse())
    if (epoch === profileEpoch && authStore.hasScope(AGENT_SCOPES.extractionProfiles.view)) extractionProfiles.value = next
    return extractionProfiles.value
  }

  async function loadProfile(profileId: string) {
    if (!authStore.hasScope(AGENT_SCOPES.extractionProfiles.viewDetail)) throw new Error('Profile detail permission required')
    const epoch = profileEpoch
    const request = ++profileDetailSequence
    selectedProfile.value = null
    clearProfileConfiguration()
    const next = await withLoading(() => AgentService.profiles.get(profileId))
    if (epoch !== profileEpoch || request !== profileDetailSequence || !authStore.hasScope(AGENT_SCOPES.extractionProfiles.viewDetail)) throw new Error('Profile access changed')
    selectedProfile.value = next
    if (!authStore.hasScope(AGENT_SCOPES.extractionProfiles.view)) return selectedProfile.value
    const index = extractionProfiles.value.findIndex((item) => item.id === selectedProfile.value?.id)
    if (selectedProfile.value && index >= 0) extractionProfiles.value[index] = selectedProfile.value
    else if (selectedProfile.value) extractionProfiles.value.unshift(selectedProfile.value)
    return selectedProfile.value
  }

  async function loadSchedules() {
    if (!authStore.hasScope(AGENT_SCOPES.schedules.view)) { schedules.value = []; return schedules.value }
    const epoch = operationalEpoch
    const next = await withLoading(() => AgentService.schedules.browse())
    if (epoch === operationalEpoch && authStore.hasScope(AGENT_SCOPES.schedules.view)) schedules.value = next
    return schedules.value
  }

  async function loadRoutes(profileId: string) {
    if (!authStore.hasScope(AGENT_SCOPES.routes.view)) { routes.value = []; return routes.value }
    const epoch = profileEpoch
    const next = await withLoading(() => AgentService.routes.browse(profileId))
    if (epoch === profileEpoch && selectedProfile.value?.id === profileId && authStore.hasScope(AGENT_SCOPES.routes.view)) { routes.value = next; profileConfigurationId.value = profileId }
    return routes.value
  }

  async function loadEquipment(profileId: string) {
    if (!authStore.hasScope(AGENT_SCOPES.equipment.view)) { equipment.value = []; return equipment.value }
    const epoch = profileEpoch
    const next = await withLoading(() => AgentService.equipment.browse(profileId))
    if (epoch === profileEpoch && selectedProfile.value?.id === profileId && authStore.hasScope(AGENT_SCOPES.equipment.view)) { equipment.value = next; profileConfigurationId.value = profileId }
    return equipment.value
  }

  async function loadCaptures(profileId: string) {
    if (!authStore.hasScope(AGENT_SCOPES.captureRules.view)) { captures.value = []; return captures.value }
    const epoch = profileEpoch
    const next = await withLoading(() => AgentService.captures.browse(profileId))
    if (epoch === profileEpoch && selectedProfile.value?.id === profileId && authStore.hasScope(AGENT_SCOPES.captureRules.view)) { captures.value = next; profileConfigurationId.value = profileId }
    return captures.value
  }

  async function loadFields(profileId: string) {
    if (!authStore.hasScope(AGENT_SCOPES.extractionFields.view)) { fields.value = []; return fields.value }
    const epoch = profileEpoch
    const next = await withLoading(() => AgentService.fields.browse(profileId))
    if (epoch === profileEpoch && selectedProfile.value?.id === profileId && authStore.hasScope(AGENT_SCOPES.extractionFields.view)) { fields.value = next; profileConfigurationId.value = profileId }
    return fields.value
  }

  async function loadProfileConfiguration(profileId: string) {
    const tasks: Promise<unknown>[] = []

    if (authStore.hasScope(AGENT_SCOPES.routes.view)) tasks.push(loadRoutes(profileId))
    if (authStore.hasScope(AGENT_SCOPES.equipment.view)) tasks.push(loadEquipment(profileId))
    if (authStore.hasScope(AGENT_SCOPES.captureRules.view)) tasks.push(loadCaptures(profileId))
    if (authStore.hasScope(AGENT_SCOPES.extractionFields.view)) tasks.push(loadFields(profileId))

    const epoch = profileEpoch
    const results = await Promise.allSettled(tasks)
    if (epoch === profileEpoch && selectedProfile.value?.id === profileId) profileConfigurationId.value = profileId
    return results
  }

  function clearProfileConfiguration() {
    routes.value = []
    equipment.value = []
    captures.value = []
    fields.value = []
    profileConfigurationId.value = null
  }

  async function loadExecutions(take = 100, status?: AgentExecutionStatus) {
    if (!authStore.hasScope(AGENT_SCOPES.executions.view)) { executions.value = []; return executions.value }
    const epoch = operationalEpoch
    const next = await withLoading(() => AgentService.executions.browse(take, status))
    if (epoch === operationalEpoch && authStore.hasScope(AGENT_SCOPES.executions.view)) executions.value = next
    return executions.value
  }

  async function loadExecution(executionId: string) {
    if (!authStore.hasScope(AGENT_SCOPES.executions.viewDetail)) throw new Error('Execution detail permission required')
    const epoch = operationalEpoch
    const next = await withLoading(() => AgentService.executions.get(executionId))
    if (epoch !== operationalEpoch || !authStore.hasScope(AGENT_SCOPES.executions.viewDetail)) throw new Error('Execution access changed')
    selectedExecution.value = next
    upsertExecution(next)
    return selectedExecution.value
  }

  async function refreshExecution(executionId?: string) {
    const id = executionId ?? selectedExecution.value?.id
    if (!id) return null
    return loadExecution(id)
  }

  async function loadDashboard() {
    const tasks: Promise<unknown>[] = [checkHealth()]

    if (authStore.hasScope(AGENT_SCOPES.providers.view)) {
      tasks.push(loadProviders())
    }
    if (authStore.hasScope(AGENT_SCOPES.extractionProfiles.view)) tasks.push(loadProfiles())
    if (authStore.hasScope(AGENT_SCOPES.definitions.view)) tasks.push(loadDefinitions())
    if (authStore.hasScope(AGENT_SCOPES.credentials.view)) tasks.push(loadCredentials())
    if (authStore.hasScope(AGENT_SCOPES.browserProfiles.view)) tasks.push(loadBrowserProfiles())
    if (authStore.hasScope(AGENT_SCOPES.schedules.view)) tasks.push(loadSchedules())
    if (authStore.hasScope(AGENT_SCOPES.executions.view)) tasks.push(loadExecutions())

    const results = await Promise.allSettled(tasks)
    lastRefreshAt.value = new Date()
    return results
  }

  async function refreshAll() {
    return loadDashboard()
  }

  function upsertExecution(execution: AgentExecutionDto) {
    if (!authStore.hasScope(AGENT_SCOPES.executions.view)) return
    const index = executions.value.findIndex((item) => item.id === execution.id)
    if (index >= 0) {
      executions.value[index] = execution
    } else {
      executions.value.unshift(execution)
    }
  }

  function forgetExecution(id: string) {
    executions.value = executions.value.filter((item) => item.id !== id)
    if (selectedExecution.value?.id === id) selectedExecution.value = null
  }

  return {
    providers,
    definitions,
    credentials,
    browserProfiles,
    schedules,
    extractionProfiles,
    selectedProfile,
    routes,
    equipment,
    captures,
    fields,
    profileConfigurationId,
    executions,
    selectedExecution,
    serviceOnline,
    loading,
    lastRefreshAt,
    profileCrudAvailable,
    activeProviders,
    activeSchedules,
    activeRoutes,
    activeEquipment,
    activeCaptures,
    activeFields,
    plannedSearchCount,
    runningExecutions,
    failedExecutions,
    nextSchedule,
    checkHealth,
    loadProviders,
    loadDefinitions,
    loadCredentials,
    loadBrowserProfiles,
    loadProfiles,
    loadProfile,
    loadSchedules,
    loadRoutes,
    loadEquipment,
    loadCaptures,
    loadFields,
    loadProfileConfiguration,
    clearProfileConfiguration,
    loadExecutions,
    loadExecution,
    refreshExecution,
    loadDashboard,
    refreshAll,
    upsertExecution,
    forgetExecution,
  }
})
