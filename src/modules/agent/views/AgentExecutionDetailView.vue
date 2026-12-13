<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Activity, ArrowLeft, Ban, RefreshCw } from 'lucide-vue-next'
import { DhButton } from '@/shared/components/atoms'
import { DhCard, DhConfirmDialog, DhTabs, type DhTabItem } from '@/shared/components/molecules'
import { DhModal, DhPageHeader } from '@/shared/components/organisms'
import type {
  AgentExecutionDto,
  AgentExecutionPromptSnapshotDto,
  AgentExecutionStatus,
  AgentResultDto,
} from '@/core/interfaces/agent'
import { AgentService } from '@/core/services/agentService'
import { useToastStore } from '@/core/stores/toastStore'
import AgentExecutionStatusBadge from '@/modules/agent/components/AgentExecutionStatusBadge.vue'
import AgentJsonViewer from '@/modules/agent/components/AgentJsonViewer.vue'
import AgentRateResult from '@/modules/agent/components/AgentRateResult.vue'
import { useAgentFormatting } from '@/modules/agent/composables/useAgentFormatting'
import { useAgentPermissions } from '@/modules/agent/composables/useAgentPermissions'
import { useAgentPolling } from '@/modules/agent/composables/useAgentPolling'
import { useAgentStore } from '@/modules/agent/stores/agentStore'
import { useResourceRealtime } from '@/core/realtime/useResourceRealtime'

type ExecutionTab = 'summary' | 'tasks' | 'result' | 'activity' | 'prompt' | 'captures' | 'errors'

const route = useRoute()
const { t } = useI18n()
const router = useRouter()
const store = useAgentStore()
const toastStore = useToastStore()
const permissions = useAgentPermissions()
const { formatDate, formatDuration } = useAgentFormatting()

const execution = ref<AgentExecutionDto | null>(null)
const promptSnapshot = ref<AgentExecutionPromptSnapshotDto | null>(null)
const storedResult = ref<AgentResultDto | null>(null)
const resultLoading = ref(false)
const promptLoading = ref(false)
const promptLoaded = ref(false)
const promptUnavailable = ref(false)
const loading = ref(false)
const cancelOpen = ref(false)
const cancelling = ref(false)
const activeTab = ref<ExecutionTab>('summary')

const executionId = computed(() => String(route.params.id ?? ''))
let permissionEpoch = 0
const allTabs: DhTabItem[] = [
  { key: 'summary', label: 'Resumen' },
  { key: 'tasks', label: 'Tareas' },
  { key: 'result', label: 'Resultado' },
  { key: 'activity', label: 'Actividad' },
  { key: 'prompt', label: 'Prompt Hermes' },
  { key: 'captures', label: 'Capturas de red' },
  { key: 'errors', label: 'Errores' },
]
const tabs = computed(() => allTabs.filter(tab =>
  (tab.key === 'prompt' || tab.key === 'tasks') ? permissions.canViewExecutionPrompt.value :
  tab.key === 'result' ? permissions.canViewExecutionResult.value : true))
const realtimeExecutionId = computed(() => permissions.canViewExecutionDetail.value ? executionId.value : '')

const polling = useAgentPolling({
  getStatus: () => execution.value?.status,
  refresh: () => refresh(false),
  intervalMs: 5000,
})

/** F6.12: read-only Agent execution detail follows the universal Hub.
 * A SignalR message is only an invalidation; owner REST remains authoritative.
 * Existing polling stays as the offline/disabled-feature fallback.
 */
useResourceRealtime<AgentExecutionDto>({
  kind: 'agent.execution',
  id: realtimeExecutionId,
  fetchSnapshot: async (id) => ({
    value: await AgentService.executions.get(id),
    version: null, // Agent DTO does not expose a global aggregate revision.
  }),
  applySnapshot: (snapshot) => {
    if (!permissions.canViewExecutionDetail.value) return
    execution.value = snapshot.value
    store.upsertExecution(snapshot.value)
    polling.sync()
    if (['Completed', 'PartiallyCompleted'].includes(snapshot.value.status)) {
      void loadStoredResult()
    }
  },
  onDenied: () => {
    // Purge previously visible privileged details when owner REST revokes access.
    permissionEpoch++
    store.forgetExecution(executionId.value)
    execution.value = null
    storedResult.value = null
    promptSnapshot.value = null
    promptLoaded.value = false
    promptUnavailable.value = false
    polling.stop()
  },
})


const canCancel = computed(
  () =>
    permissions.canCancelExecutions.value &&
    Boolean(execution.value) &&
    ['Pending', 'Queued', 'Running', 'WaitingForAuthentication'].includes(
      execution.value?.status as AgentExecutionStatus,
    ),
)

const hasErrors = computed(() => Boolean(execution.value?.errorCode || execution.value?.errorMessage))

function providerName(id: string) {
  return store.providers.find((provider) => provider.id === id)?.name ?? id
}

function definitionName(id: string) {
  return store.definitions.find((definition) => definition.id === id)?.name ?? id
}

function credentialName(id: string | null) {
  if (!id) return '—'
  return store.credentials.find((credential) => credential.id === id)?.name ?? id
}

function scheduleName(id: string | null) {
  if (!id) return '—'
  return store.schedules.find((schedule) => schedule.id === id)?.name ?? id
}

async function loadReferenceData() {
  const tasks: Promise<unknown>[] = []

  if (permissions.canViewProviders.value) tasks.push(store.loadProviders())
  if (permissions.canViewDefinitions.value) tasks.push(store.loadDefinitions())
  if (permissions.canViewCredentials.value) tasks.push(store.loadCredentials())
  if (permissions.canViewSchedules.value) tasks.push(store.loadSchedules())

  await Promise.allSettled(tasks)
}

async function loadPromptSnapshot(force = false) {
  if (!permissions.canViewExecutionPrompt.value || !executionId.value || promptLoading.value || (promptLoaded.value && !force)) return

  try {
    promptLoading.value = true
    promptUnavailable.value = false
    const requestId = executionId.value
    const epoch = permissionEpoch
    const value = await AgentService.executions.getPrompt(requestId)
    if (epoch === permissionEpoch && execution.value?.id === requestId)
      promptSnapshot.value = value
  } catch {
    if (execution.value?.id === executionId.value) {
      promptSnapshot.value = null
      promptUnavailable.value = true
    }
  } finally {
    promptLoaded.value = true
    promptLoading.value = false
  }
}

async function loadStoredResult() {
  if (!permissions.canViewExecutionResult.value || !executionId.value || resultLoading.value) return

  try {
    resultLoading.value = true
    const requestId = executionId.value
    const epoch = permissionEpoch
    const value = await AgentService.executions.getResult(requestId)
    if (epoch === permissionEpoch && execution.value?.id === requestId)
      storedResult.value = value
  } catch {
    if (execution.value?.id === executionId.value) storedResult.value = null
  } finally {
    resultLoading.value = false
  }
}

async function refresh(showToast = false) {
  if (!permissions.canViewExecutionDetail.value || !executionId.value || loading.value) return

  try {
    loading.value = true
    const requestId = executionId.value
    const epoch = permissionEpoch
    const [row] = await Promise.all([
      AgentService.executions.get(requestId),
      loadReferenceData(),
    ])
    if (epoch !== permissionEpoch || executionId.value !== requestId) return
    execution.value = row
    store.upsertExecution(row)
    polling.sync()

    if (['Completed', 'PartiallyCompleted'].includes(row.status)) {
      await loadStoredResult()
    }

    if (activeTab.value === 'prompt' || activeTab.value === 'tasks') {
      await loadPromptSnapshot(true)
    }

    if (showToast) toastStore.success(t('agent.messages.executionRefreshed'))
  } catch (error) {
    toastStore.backendError(error, t('agent.errors.loadExecution'))
  } finally {
    loading.value = false
  }
}

async function cancelExecution() {
  if (!execution.value || cancelling.value || !permissions.canCancelExecutions.value) return

  try {
    cancelling.value = true
    await AgentService.executions.cancel(execution.value.id)
    toastStore.success(t('agent.messages.cancellationRequested'))
    cancelOpen.value = false
    await refresh()
  } catch (error) {
    toastStore.backendError(error, t('agent.errors.cancelExecution'))
  } finally {
    cancelling.value = false
  }
}

const executionPlan = computed(() => {
  const raw = promptSnapshot.value?.configurationSnapshotJson
  if (!raw) return { routes: [] as Record<string, unknown>[], equipment: [] as Record<string, unknown>[], tasks: [] as Array<{ route: Record<string, unknown>; equipment: Record<string, unknown> }> }

  try {
    const parsed = JSON.parse(raw) as {
      routes?: Record<string, unknown>[]
      equipment?: Record<string, unknown>[]
    }
    const routes = Array.isArray(parsed.routes) ? parsed.routes : []
    const equipment = Array.isArray(parsed.equipment) ? parsed.equipment : []
    return {
      routes,
      equipment,
      tasks: routes.flatMap((route) => equipment.map((item) => ({ route, equipment: item }))),
    }
  } catch {
    return { routes: [], equipment: [], tasks: [] }
  }
})

const resultValue = computed(() => permissions.canViewExecutionResult.value ? storedResult.value?.dataJson ?? execution.value?.outputJson ?? null : null)

const metadata = computed(() => {
  const row = execution.value
  if (!row) return []

  return [
    [t('agent.fields.executionId'), row.id],
    [t('agent.fields.status'), row.status],
    [t('agent.fields.provider'), providerName(row.providerId)],
    [t('agent.fields.definition'), definitionName(row.agentDefinitionId)],
    [t('agent.fields.schedule'), scheduleName(row.scheduleId)],
    [t('agent.fields.credential'), credentialName(row.credentialId)],
    [t('agent.fields.createdAt'), formatDate(row.createdAtUtc)],
    [t('agent.fields.started'), formatDate(row.startedAt)],
    [t('agent.fields.completed'), formatDate(row.completedAt)],
    [t('agent.fields.duration'), formatDuration(row.durationMs)],
    [`${t('agent.fields.attempt')} / ${t('agent.fields.maxAttempts')}`, `${row.attempt} / ${row.maxAttempts}`],
    [t('agent.fields.correlationId'), row.correlationId],
    [t('agent.fields.traceId'), row.traceId ?? '—'],
  ]
})

watch([permissions.canViewExecutionDetail, permissions.canViewExecutionPrompt, permissions.canViewExecutionResult, permissions.canCancelExecutions], ([view, prompt, result, cancel]) => {
  permissionEpoch++
  if (!view) { store.forgetExecution(executionId.value); execution.value = null; polling.stop() }
  if (!view || !prompt) { promptSnapshot.value = null; promptLoaded.value = false; promptUnavailable.value = false }
  if (!view || !result) storedResult.value = null
  if (!cancel || !view) cancelOpen.value = false
  if (!tabs.value.some(tab => tab.key === activeTab.value)) activeTab.value = 'summary'
}, { flush: 'sync' })
watch(activeTab, (tab) => {
  if (tab === 'prompt' || tab === 'tasks') void loadPromptSnapshot()
  if (tab === 'result' && execution.value && ['Completed', 'PartiallyCompleted'].includes(execution.value.status)) {
    void loadStoredResult()
  }
})

onMounted(async () => {
  await refresh()
  polling.sync()
})
</script>

<template>
  <div class="grid min-w-0 gap-6">
    <DhPageHeader
      :title="execution ? `Execution #${execution.id.slice(0, 8)}` : t('agent.detail.title')"
      :subtitle="execution ? providerName(execution.providerId) : t('agent.detail.subtitle')"
      :icon="Activity"
    >
      <template #actions>
        <DhButton
          :label="t('agent.actions.back')"
          :icon="ArrowLeft"
          variant="ghost"
          @click="router.push('/agents/executions')"
        />
        <DhButton
          :label="t('agent.actions.refresh')"
          :icon="RefreshCw"
          variant="secondary"
          :loading="loading"
          @click="refresh(true)"
        />
        <DhButton
          v-if="canCancel"
          :label="t('agent.actions.cancel')"
          :icon="Ban"
          variant="danger"
          @click="cancelOpen = true"
        />
      </template>
    </DhPageHeader>

    <template v-if="execution">
      <div class="flex flex-wrap items-center gap-3">
        <AgentExecutionStatusBadge :status="execution.status" />
        <span class="text-sm font-semibold text-[var(--dh-text-muted)]">
          {{ formatDate(execution.createdAtUtc) }}
        </span>
      </div>

      <DhTabs v-model="activeTab" :items="tabs" />

      <DhCard v-if="activeTab === 'summary'" :title="t('agent.detail.summary')">
        <dl class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div
            v-for="item in metadata"
            :key="String(item[0])"
            class="min-w-0 rounded-[18px] border border-[var(--dh-border)] p-3"
          >
            <dt class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
              {{ item[0] }}
            </dt>
            <dd class="mt-1 break-all text-sm font-bold text-[var(--dh-text)]">
              {{ item[1] || '—' }}
            </dd>
          </div>
        </dl>

        <div class="mt-5">
          <p class="mb-2 text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
            {{ t('agent.fields.input') }}
          </p>
          <AgentJsonViewer :value="execution.inputJson" />
        </div>
      </DhCard>

      <DhCard v-else-if="activeTab === 'tasks'" title="Tareas Route × Equipment">
        <p
          v-if="promptLoading"
          class="py-8 text-center text-sm font-semibold text-[var(--dh-text-muted)]"
        >
          Cargando plan del perfil...
        </p>
        <div
          v-else-if="executionPlan.tasks.length"
          class="grid gap-3"
        >
          <div
            v-for="(task, index) in executionPlan.tasks"
            :key="index"
            class="rounded-[18px] border border-[var(--dh-border)] p-4"
          >
            <div class="mb-3 flex items-center justify-between gap-3">
              <span class="text-sm font-black text-[var(--dh-text)]">Búsqueda {{ index + 1 }}</span>
              <span class="text-xs font-bold text-[var(--dh-text-muted)]">
                {{ String(task.equipment.code ?? task.equipment.name ?? 'Equipo') }}
              </span>
            </div>
            <div class="grid gap-3 md:grid-cols-2">
              <AgentJsonViewer :value="task.route" />
              <AgentJsonViewer :value="task.equipment" />
            </div>
          </div>
        </div>
        <div
          v-else
          class="rounded-[18px] border border-dashed border-[var(--dh-border)] p-5 text-sm font-semibold text-[var(--dh-text-muted)]"
        >
          El snapshot del perfil no contiene rutas/equipos para construir el plan de ejecución.
        </div>
      </DhCard>

      <DhCard v-else-if="activeTab === 'result'" :title="t('agent.fields.result')">
        <p
          v-if="resultLoading"
          class="py-6 text-center text-sm font-semibold text-[var(--dh-text-muted)]"
        >
          Cargando resultado extraído...
        </p>
        <AgentRateResult
          v-else-if="resultValue"
          :value="resultValue"
          :extracted-at="storedResult?.createdAtUtc ?? execution.completedAt"
        />
        <p v-else class="py-6 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
          {{ t('agent.detail.outputPending') }}
        </p>
      </DhCard>

      <DhCard v-else-if="activeTab === 'activity'" title="Actividad">
        <div class="rounded-[18px] border border-dashed border-[var(--dh-border)] p-5 text-sm font-semibold text-[var(--dh-text-muted)]">
          Feature blocked by backend contract: falta GET /api/agents/executions/{id}/steps.
        </div>
      </DhCard>

      <DhCard v-else-if="activeTab === 'prompt'" title="Prompt Hermes">
        <p
          v-if="promptLoading"
          class="py-8 text-center text-sm font-semibold text-[var(--dh-text-muted)]"
        >
          Cargando snapshot del prompt...
        </p>

        <template v-else-if="promptSnapshot">
          <div class="mb-4 grid gap-3 sm:grid-cols-2">
            <div class="rounded-[18px] border border-[var(--dh-border)] p-3">
              <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
                Execution ID
              </p>
              <p class="mt-1 break-all text-sm font-bold text-[var(--dh-text)]">
                {{ promptSnapshot.executionId }}
              </p>
            </div>
            <div class="rounded-[18px] border border-[var(--dh-border)] p-3">
              <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
                Extraction Profile ID
              </p>
              <p class="mt-1 break-all text-sm font-bold text-[var(--dh-text)]">
                {{ promptSnapshot.extractionProfileId ?? '—' }}
              </p>
            </div>
          </div>

          <pre class="dh-scrollbar max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-[18px] border border-[var(--dh-border)] bg-[var(--dh-shell)] p-4 text-xs leading-6 text-[var(--dh-text)]">{{ promptSnapshot.promptSnapshot || 'No hay prompt guardado para esta ejecución.' }}</pre>

          <div v-if="promptSnapshot.configurationSnapshotJson" class="mt-5">
            <p class="mb-2 text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
              Configuration Snapshot
            </p>
            <AgentJsonViewer :value="promptSnapshot.configurationSnapshotJson" />
          </div>

          <p class="mt-4 text-xs font-semibold text-[var(--dh-text-muted)]">
            Las interacciones Hermes (prompt/respuesta/modelo/duración) se habilitarán cuando el backend exponga GET /api/agents/executions/{id}/hermes.
          </p>
        </template>

        <div
          v-else-if="promptUnavailable"
          class="rounded-[18px] border border-dashed border-[var(--dh-border)] p-5 text-sm font-semibold text-[var(--dh-text-muted)]"
        >
          El backend no devolvió un snapshot de prompt para esta ejecución.
        </div>
      </DhCard>

      <DhCard v-else-if="activeTab === 'captures'" title="Capturas de red">
        <div class="rounded-[18px] border border-dashed border-[var(--dh-border)] p-5 text-sm font-semibold text-[var(--dh-text-muted)]">
          Feature blocked by backend contract: falta GET /api/agents/executions/{id}/network-captures. No se simulan requests, responses ni headers.
        </div>
      </DhCard>

      <DhCard v-else-if="activeTab === 'errors'" :title="t('agent.fields.error')">
        <div
          v-if="hasErrors"
          class="rounded-[20px] border border-red-500/20 bg-red-500/10 p-4"
        >
          <p
            v-if="execution.errorCode"
            class="break-all text-sm font-black text-red-700 dark:text-red-300"
          >
            {{ execution.errorCode }}
          </p>
          <p
            v-if="execution.errorMessage"
            class="mt-2 whitespace-pre-wrap break-words text-sm font-semibold leading-6 text-red-700 dark:text-red-300"
          >
            {{ execution.errorMessage }}
          </p>
        </div>
        <p v-else class="py-8 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
          No hay errores registrados en esta ejecución.
        </p>
      </DhCard>
    </template>

    <DhCard v-else-if="loading">
      <p class="py-10 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
        {{ t('agent.detail.loading') }}
      </p>
    </DhCard>

    <DhCard v-else>
      <p class="py-10 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
        {{ t('agent.detail.unavailable') }}
      </p>
    </DhCard>

    <DhModal
      :open="cancelOpen"
      :title="t('agent.executions.cancelTitle')"
      size="sm"
      @close="cancelOpen = false"
    >
      <DhConfirmDialog
        v-if="execution"
        :title="t('agent.executions.cancelTitle')"
        :message="t('agent.executions.cancelQuestion', { id: execution.id })"
        :confirm-label="t('agent.executions.cancelTitle')"
        danger
        :on-confirm="cancelExecution"
        @cancel="cancelOpen = false"
      />
    </DhModal>
  </div>
</template>
