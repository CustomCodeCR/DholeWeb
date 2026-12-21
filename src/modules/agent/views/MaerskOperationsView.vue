<script setup lang="ts">
import DhDataTable from '@/shared/components/molecules/DhDataTable.vue'
import { isGenerationProfileName } from '@/modules/agent/utils/maerskGenerationProfileFilter'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Activity, AlertTriangle, CheckCircle2, Clock3, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-vue-next'
import { DhBadge, DhButton, DhInput } from '@/shared/components/atoms'
import { DhPageHeader, DhModal } from '@/shared/components/organisms'
import { AgentService } from '@/core/services/agentService'
import { callEndpoint } from '@/core/api/callEndpoint'
import { unwrapApiResponse } from '@/core/api/apiResponse'
import { ApiError } from '@/core/api/apiErrorHandler'
import type { AgentCredentialDto, MaerskOperationsDto, MaerskProfileHealthDto, MaerskWaitingExecutionDto } from '@/core/interfaces/agent'
import { useAgentPermissions } from '@/modules/agent/composables/useAgentPermissions'
import { useToastStore } from '@/core/stores/toastStore'
import {
  visibleMaerskAlerts,
  canAcknowledgeMaerskAlert,
  canResetMaerskCircuit,
} from '@/modules/agent/utils/maerskAlertPolicy'

const { t, locale } = useI18n()
const permissions = useAgentPermissions()
const toast = useToastStore()
const details = ref<MaerskOperationsDto | null>(null)
const activeGeneration = ref<string | null>(null)
const activeGenerationAuth = ref<{
  generation: string
  status: string
  accountVerifiedAtUtc?: string | null
} | null>(null)
async function refreshGenerationContext() {
  if (!permissions.canRuntime('generationsView') || !permissions.canRuntime('standbyView')) { activeGeneration.value = null; activeGenerationAuth.value = null; return }
  try {
    const [ownerResponse, authResponse] = await Promise.all([
      callEndpoint<unknown>({
        method: 'GET', path: '/api/agents/runtime-generations/',
        headers: { Accept: 'application/json' },
      }),
      callEndpoint<unknown>({
        method: 'GET', path: '/api/agents/runtime-generations/authentication/',
        headers: { Accept: 'application/json' },
      }),
    ])
    activeGeneration.value = unwrapApiResponse<{ activeGeneration: string }>(ownerResponse as never).activeGeneration
    if (verificationGeneration.value && verificationGeneration.value !== activeGeneration.value) {
      verificationExecutionId.value = null
      verificationGeneration.value = null
      activeVerificationViewer.value = null
    }
    const auth = unwrapApiResponse<Array<{
      generation: string; status: string; accountVerifiedAtUtc?: string | null
    }>>(authResponse as never)
    activeGenerationAuth.value = auth.find(x => x.generation === activeGeneration.value) ?? null
  } catch {
    activeGeneration.value = null
    activeGenerationAuth.value = null
  }
}
const waitingExecutions = ref<MaerskWaitingExecutionDto[]>([])
const recoveryApiAvailable = ref(false)
const selectedHealth = ref<MaerskProfileHealthDto | null>(null)
const healthLoading = ref(false)
const selectedProfileId = ref<string | null>(null)
const resumeTarget = ref<MaerskWaitingExecutionDto | null>(null)
const resumeReason = ref('')
const resumeVerified = ref(false)
const resuming = ref(false)
const loading = ref(false)
const resetting = ref(false)
const verifyOpen = ref(false)
const verifying = ref(false)
const availableCredentials = ref<AgentCredentialDto[]>([])
const selectedCredentialId = ref('')
const verificationExecutionId = ref<string | null>(null)
const verificationGeneration = ref<string | null>(null)
const verificationNoVncPort = ref<number | null>(null)
const activeVerificationViewer = ref<{ generation: string; url: string; internalPort: number } | null>(null)
const viewerLoading = ref(false)
const acknowledgingId = ref<string | null>(null)
const confirmOpen = ref(false)
const operatorReason = ref('')
const verifiedWithProvider = ref(false)
const resetProfileConflict = ref(false)
let poll: ReturnType<typeof setInterval> | undefined

const circuit = computed(() => details.value?.circuit)
const activeHealthAlerts = computed(() => visibleMaerskAlerts(details.value?.monitoring))
const canReset = computed(() =>
  canResetMaerskCircuit(
    permissions.canResetMaerskCircuit.value,
    circuit.value?.featureEnabled,
    circuit.value?.state,
  ),
)
const canVerify = computed(() => canResetMaerskCircuit(
  permissions.canRuntime('circuitVerify') && permissions.canViewCredentials.value,
  circuit.value?.featureEnabled, circuit.value?.state,
))
const resetValid = computed(() =>
  verifiedWithProvider.value && operatorReason.value.trim().length >= 12 &&
  operatorReason.value.length <= 1000,
)
const activeProfiles = computed(() => (details.value?.profiles ?? [])
  .filter(profile => isGenerationProfileName(profile.name, activeGeneration.value)))
const originalProfilesNeedingReview = computed(() => activeProfiles.value
  .filter(profile => ['Blocked', 'Expired', 'ResetRequested'].includes(profile.status)))
const visibleAuthenticatedProfiles = computed(() => activeProfiles.value
  .filter(profile => profile.status === 'Authenticated' &&
    (!profile.sessionExpiresAt || Date.parse(profile.sessionExpiresAt) > Date.now())))
const resetHelpVisible = computed(() =>
  circuit.value?.requiresOperator === true || resetProfileConflict.value)
const canResume = computed(() =>
  permissions.canRuntime('resume') &&
  recoveryApiAvailable.value &&
  circuit.value?.featureEnabled === true &&
  circuit.value?.state === 'Closed' &&
  !circuit.value?.requiresOperator,
)
const resumeValid = computed(() =>
  canResume.value && resumeVerified.value &&
  resumeReason.value.trim().length >= 12 && resumeReason.value.trim().length <= 500,
)

function date(value: string | null | undefined): string {
  if (!value) return '—'
  const time = Date.parse(value)
  if (!Number.isFinite(time)) return '—'
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' })
    .format(time)
}

function badgeVariant(state: string): 'success' | 'danger' | 'warning' | 'neutral' {
  if (state === 'Closed' || state === 'Authenticated' || state === 'Completed') return 'success'
  if (state === 'Open' || state === 'Blocked' || state === 'Failed') return 'danger'
  if (state === 'HalfOpen' || state === 'WaitingForAuthentication' || state === 'Expired') return 'warning'
  return 'neutral'
}

async function refresh(silent = false) {
  if (loading.value || !permissions.canViewMaerskOperations.value) return
  loading.value = true
  try {
    // Rollout is API-first, but Web staging may deploy independently.
    // The existing operations overview must stay usable until Agent API
    // exposes the phase-5 endpoints; never advertise unavailable mutations.
    details.value = await AgentService.maerskOperations.get()
    await refreshGenerationContext()
    try {
      if (!permissions.canRuntime('waitingView')) { waitingExecutions.value = []; recoveryApiAvailable.value = false; return }
      waitingExecutions.value = await AgentService.maerskOperations.waitingExecutions()
      recoveryApiAvailable.value = true
    } catch {
      recoveryApiAvailable.value = false
      waitingExecutions.value = []
      selectedHealth.value = null
    }
  } catch (error) {
    if (!silent) toast.backendError(error, t('maerskOperations.loadFailed'))
  } finally {
    loading.value = false
  }
}

async function acknowledgeAlert(alertId: string) {
  const alert = details.value?.monitoring?.alerts.find((item) => item.id === alertId)
  if (acknowledgingId.value || !canAcknowledgeMaerskAlert(
    permissions.canRuntime('alertAcknowledge'), details.value?.monitoring, alert,
  )) return
  acknowledgingId.value = alertId
  try {
    const result = await AgentService.maerskOperations.acknowledgeAlert(alertId)
    if (!result.acknowledged) throw new Error(t('maerskMonitoring.ackFailed'))
    toast.success(t('maerskMonitoring.ackSuccess'))
    await refresh()
  } catch (error) {
    toast.backendError(error, t('maerskMonitoring.ackFailed'))
  } finally {
    acknowledgingId.value = null
  }
}

function requestReset() {
  if (!canReset.value) return
  operatorReason.value = ''
  verifiedWithProvider.value = false
  confirmOpen.value = true
}

async function verifyFromReset() {
  confirmOpen.value = false
  await requestSessionVerification()
}

async function confirmReset() {
  if (!canReset.value || !resetValid.value || !details.value || resetting.value) return
  resetting.value = true
  try {
    const response = await AgentService.maerskOperations.resetCircuit(
      details.value.providerId, operatorReason.value.trim(), verifiedWithProvider.value,
    )
    if (!response.reset) throw new Error(t('maerskOperations.resetFailed'))
    confirmOpen.value = false
    verifiedWithProvider.value = false
    operatorReason.value = ''
    toast.success(t('maerskOperations.resetSuccess'))
    await refresh()
  } catch (error) {
    if (error instanceof ApiError && error.status === 409 &&
      ['maersk_circuit_reset_verification_pending', 'maersk_circuit_reset_profile_missing'].includes(
        error.code ?? (error.data as { code?: string } | null)?.code ?? '',
      )) {
      resetProfileConflict.value = true
      confirmOpen.value = false
      toast.error('No se puede liberar todavía: la generación activa no tiene una sesión de Maersk verificada después del bloqueo, o existe un perfil activo bloqueado.')
      await refresh()
    } else {
      toast.backendError(error, t('maerskOperations.resetFailed'))
    }
  } finally {
    resetting.value = false
  }
}

async function requestSessionVerification() {
  if (!details.value || !canVerify.value || verifying.value) return
  verifying.value = true
  try {
    availableCredentials.value = (await AgentService.browseCredentials(details.value.providerId))
      .filter((item) => item.isActive)
    if (!availableCredentials.value.length) {
      toast.error(t('maerskOperations.verifyMissingCredential'))
      return
    }
    selectedCredentialId.value = availableCredentials.value[0]?.id ?? ''
    verifyOpen.value = true
  } catch (error) {
    toast.backendError(error, t('maerskOperations.verifyFailed'))
  } finally {
    verifying.value = false
  }
}

async function confirmSessionVerification() {
  if (!canVerify.value || !details.value || !selectedCredentialId.value || verifying.value) return
  verifying.value = true
  try {
    const result = await AgentService.maerskOperations.verifyOriginalSession(
      details.value.providerId, selectedCredentialId.value,
    )
    if (!result.verificationOnly || !result.executionId) throw new Error(t('maerskOperations.verifyFailed'))
    verificationExecutionId.value = result.executionId
    verificationGeneration.value = result.activeGeneration
    verificationNoVncPort.value = result.noVncPort
    activeVerificationViewer.value = null
    verifyOpen.value = false
    toast.success(t('maerskOperations.verifyQueued'))
    await refresh()
  } catch (error) {
    toast.backendError(error, t('maerskOperations.verifyFailed'))
  } finally {
    verifying.value = false
  }
}

async function openVerificationViewer() {
  if (!permissions.canRuntime('circuitViewer')) return
  if (!details.value || !verificationExecutionId.value || !verificationGeneration.value || viewerLoading.value) return
  viewerLoading.value = true
  try {
    const access = await AgentService.maerskOperations.openActiveViewer(
      details.value.providerId, verificationExecutionId.value,
    )
    if (access.generation !== verificationGeneration.value ||
        (activeGeneration.value && access.generation !== activeGeneration.value)) {
      throw new Error('La generación activa cambió. Iniciá una nueva verificación antes de abrir noVNC.')
    }
    const base = new URL(String(import.meta.env.VITE_API_URL || window.location.origin), window.location.origin)
    const destination = new URL(access.url, base)
    if (destination.origin !== base.origin ||
        !destination.pathname.startsWith('/api/agents/runtime-generations/authentication/' +
          access.generation + '/viewer/')) {
      throw new Error('La dirección de noVNC no es válida.')
    }
    activeVerificationViewer.value = {
      generation: access.generation, url: destination.href, internalPort: access.internalPort,
    }
  } catch (error) {
    toast.backendError(error, 'No se pudo abrir noVNC del Worker activo. Revisá el estado de la ejecución.')
  } finally {
    viewerLoading.value = false
  }
}

async function viewProfileHealth(profileId: string) {
  if (healthLoading.value || !permissions.canRuntime('profileHealth')) return
  healthLoading.value = true
  selectedProfileId.value = profileId
  selectedHealth.value = null
  try {
    selectedHealth.value = await AgentService.maerskOperations.profileHealth(profileId)
  } catch (error) {
    toast.backendError(error, t('maerskOperations.healthFailed'))
  } finally {
    healthLoading.value = false
  }
}

function requestResume(execution: MaerskWaitingExecutionDto) {
  if (!canResume.value || resuming.value) return
  resumeTarget.value = execution
  resumeReason.value = ''
  resumeVerified.value = false
}

async function confirmResume() {
  if (!canResume.value || !resumeTarget.value || !resumeValid.value || resuming.value) return
  resuming.value = true
  try {
    const response = await AgentService.maerskOperations.resumeExecution(
      resumeTarget.value.id, resumeReason.value.trim(), resumeVerified.value,
    )
    if (!response.resumed) throw new Error(t('maerskOperations.resumeFailed'))
    resumeTarget.value = null
    resumeVerified.value = false
    resumeReason.value = ''
    toast.success(t('maerskOperations.resumeSuccess'))
    await refresh()
  } catch (error) {
    toast.backendError(error, t('maerskOperations.resumeFailed'))
  } finally {
    resuming.value = false
  }
}

function onVisible() {
  if (!document.hidden) void refresh(true)
}

onMounted(() => {
  void refresh()
  poll = setInterval(() => {
    if (!document.hidden && !confirmOpen.value && !resumeTarget.value && !verifyOpen.value) void refresh(true)
  }, 15000)
  document.addEventListener('visibilitychange', onVisible)
})
onUnmounted(() => {
  if (poll) clearInterval(poll)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <section class="grid min-w-0 gap-5 sm:gap-6">
    <DhPageHeader
      :title="t('maerskOperations.title')"
      :subtitle="t('maerskOperations.subtitle')"
      :icon="Activity"
    >
      <template #actions>
        <DhButton
          :label="t('maerskOperations.refresh')"
          :icon="RefreshCw"
          variant="secondary"
          :loading="loading"
          @click="refresh()"
        />
      </template>
    </DhPageHeader>

    <div v-if="!permissions.canViewMaerskOperations.value"
      class="rounded-2xl border border-[var(--dh-border)] p-5 text-sm text-[var(--dh-text-muted)]">
      {{ t('maerskOperations.noAccess') }}
    </div>
    <template v-else-if="details">
      <div v-if="!details.circuit.featureEnabled"
        class="flex items-start gap-3 rounded-2xl border border-amber-500/30 p-4 text-sm text-[var(--dh-text)]">
        <AlertTriangle class="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <span>{{ t('maerskOperations.disabledWarning') }}</span>
      </div>

      <p v-if="!recoveryApiAvailable" class="rounded-xl border border-amber-500/30 p-3 text-sm text-amber-600">
        {{ t('maerskOperations.apiUnavailable') }}
      </p>

      <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div v-for="metric in [
          { key: 'queued', value: details.counters.queued },
          { key: 'running', value: details.counters.running },
          { key: 'waitingForAuthentication', value: details.counters.waitingForAuthentication },
          { key: 'completed', value: details.counters.completed },
          { key: 'failed', value: details.counters.failed },
        ]" :key="metric.key"
          class="min-w-0 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-surface)] p-4">
          <p class="text-xs text-[var(--dh-text-muted)]">{{ t(`maerskOperations.${metric.key}`) }}</p>
          <strong class="mt-2 block text-3xl tabular-nums text-[var(--dh-text)]">{{ metric.value }}</strong>
        </div>
      </div>

      <section v-if="details.monitoring"
        class="min-w-0 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-surface)] p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-base font-bold text-[var(--dh-text)]">
            {{ t('maerskMonitoring.title') }}
          </h2>
          <DhBadge
            :label="details.monitoring.monitoringEnabled
              ? t('maerskMonitoring.active') : t('maerskMonitoring.disabled')"
            :variant="details.monitoring.monitoringEnabled ? 'success' : 'warning'"
          />
        </div>
        <p v-if="!details.monitoring.monitoringEnabled"
          class="mt-2 text-sm text-[var(--dh-text-muted)]">
          {{ t('maerskMonitoring.disabledHelp') }}
        </p>
        <dl class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div v-for="metric in [
            { key: 'failedInWindow', value: details.monitoring.failedInWindow },
            { key: 'queuedOverThreshold', value: details.monitoring.queuedOverThreshold },
            { key: 'runningOverThreshold', value: details.monitoring.runningOverThreshold },
          ]" :key="metric.key" class="rounded-xl border border-[var(--dh-border)] p-3">
            <dt class="text-xs text-[var(--dh-text-muted)]">{{ t(`maerskMonitoring.${metric.key}`) }}</dt>
            <dd class="mt-1 text-2xl font-bold tabular-nums text-[var(--dh-text)]">{{ metric.value }}</dd>
          </div>
          <div class="rounded-xl border border-[var(--dh-border)] p-3">
            <dt class="text-xs text-[var(--dh-text-muted)]">{{ t('maerskMonitoring.lastSuccess') }}</dt>
            <dd class="mt-1 text-sm font-semibold text-[var(--dh-text)]">{{ date(details.monitoring.lastCompletedAtUtc) }}</dd>
          </div>
        </dl>
        <h3 class="mt-5 font-semibold text-[var(--dh-text)]">
          {{ t('maerskMonitoring.alerts') }} ({{ activeHealthAlerts.length }})
        </h3>
        <p v-if="!activeHealthAlerts.length"
          class="mt-2 text-sm text-[var(--dh-text-muted)]">
          {{ details.monitoring.monitoringEnabled
            ? t('maerskMonitoring.none') : t('maerskMonitoring.notMonitoring') }}
        </p>
        <div class="mt-2 grid min-w-0 gap-2">
          <div v-for="alert in activeHealthAlerts" :key="alert.id"
            class="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--dh-border)] p-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <DhBadge :label="t(`maerskMonitoring.severity.${alert.severity}`)"
                  :variant="alert.severity === 'Critical' ? 'danger' : 'warning'" />
                <strong class="break-all text-sm text-[var(--dh-text)]">
                  {{ t(`maerskMonitoring.codes.${alert.key}`) }}
                </strong>
              </div>
              <p class="mt-1 break-all text-xs text-[var(--dh-text-muted)]">
                {{ alert.code }} · {{ date(alert.firstSeenAtUtc) }}
              </p>
              <p v-if="alert.acknowledgedAtUtc" class="mt-1 text-xs text-[var(--dh-text-muted)]">
                {{ t('maerskMonitoring.acknowledged') }}: {{ date(alert.acknowledgedAtUtc) }}
              </p>
            </div>
            <DhButton
              v-if="canAcknowledgeMaerskAlert(
                permissions.canRuntime('alertAcknowledge'), details.monitoring, alert
              )"
              :label="t('maerskMonitoring.ack')"
              variant="secondary" size="sm"
              :loading="acknowledgingId === alert.id"
              :disabled="Boolean(acknowledgingId)"
              @click="acknowledgeAlert(alert.id)"
            />
          </div>
        </div>
        <p class="mt-3 text-xs text-[var(--dh-text-muted)]">
          {{ t('maerskMonitoring.ackNote') }}
        </p>
      </section>

      <div class="rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-surface)] p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <ShieldAlert v-if="circuit?.state === 'Open'" class="h-6 w-6 shrink-0 text-red-500" />
            <ShieldCheck v-else-if="circuit?.featureEnabled && circuit?.state === 'Closed'" class="h-6 w-6 shrink-0 text-emerald-600" />
            <ShieldAlert v-else class="h-6 w-6 shrink-0 text-amber-600" />
            <div class="min-w-0">
              <h2 class="font-bold text-[var(--dh-text)]">{{ t('maerskOperations.circuitTitle') }}</h2>
              <p class="text-xs text-[var(--dh-text-muted)]">
                {{ details.providerName }} · Circuito global del proveedor
              </p>
            </div>
          </div>
          <DhBadge :label="!circuit?.featureEnabled ? 'Disabled' : (circuit?.state ?? '—')" :variant="!circuit?.featureEnabled ? 'neutral' : badgeVariant(circuit?.state ?? '')" />
        </div>
        <div class="mt-3 rounded-lg border border-[var(--dh-border)] p-3 text-sm">
          <p><strong>Worker activo registrado:</strong> {{ activeGeneration ?? 'No disponible' }}</p>
          <p v-if="activeGenerationAuth" class="mt-1 text-[var(--dh-text-muted)]">
            Verificación independiente de {{ activeGeneration }}:
            {{ activeGenerationAuth.status }}
            <span v-if="activeGenerationAuth.accountVerifiedAtUtc">
              · {{ date(activeGenerationAuth.accountVerifiedAtUtc) }}
            </span>
            (registro de comprobación, no estado en tiempo real de Chromium)
          </p>
          <p v-else class="mt-1 text-[var(--dh-text-muted)]">
            No hay comprobación independiente disponible para el Worker actual.
          </p>
          <p class="mt-2 text-xs text-[var(--dh-text-muted)]">
            El circuito protege las restricciones del proveedor, mientras que el navegador
            y la autenticación se administran exclusivamente por generación.
          </p>
        </div>
        <dl class="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt class="text-[var(--dh-text-muted)]">{{ t('maerskOperations.reason') }}</dt>
            <dd class="mt-1 break-all font-semibold text-[var(--dh-text)]">{{ circuit?.reasonCode ?? '—' }}</dd>
          </div>
          <div>
            <dt class="text-[var(--dh-text-muted)]">{{ t('maerskOperations.failures') }}</dt>
            <dd class="mt-1 font-semibold text-[var(--dh-text)]">{{ circuit?.consecutiveFailures ?? 0 }}</dd>
          </div>
          <div>
            <dt class="text-[var(--dh-text-muted)]">{{ t('maerskOperations.cooldown') }}</dt>
            <dd class="mt-1 font-semibold text-[var(--dh-text)]">{{ date(circuit?.openUntilUtc) }}</dd>
          </div>
        </dl>
        <p v-if="!circuit?.featureEnabled" class="mt-4 text-sm text-amber-600">{{ t('maerskOperations.disabledWarning') }}</p>
        <p v-else-if="circuit?.requiresOperator" class="mt-4 text-sm text-amber-600">
          {{ t('maerskOperations.operatorRequired') }}
        </p>
        <p v-else-if="circuit?.state === 'HalfOpen'" class="mt-4 text-sm text-[var(--dh-text-muted)]">
          {{ t('maerskOperations.probeInfo') }}
        </p>
        <div v-if="resetHelpVisible"
          class="mt-4 rounded-xl border border-amber-600/40 bg-[var(--dh-card)] p-4" role="status">
          <p class="text-sm font-semibold text-[var(--dh-text)]">
            Antes de liberar el circuito: verificar la generación activa
          </p>
          <p class="mt-2 text-sm text-[var(--dh-text-muted)]">
            La verificación debe ejecutarse únicamente en {{ activeGeneration ?? 'el Worker activo' }}.
            No se utilizan perfiles de generaciones retiradas. La sesión debe autenticarse
            después del bloqueo y confirmar el acceso autorizado con Maersk.
          </p>
          <p v-if="!activeProfiles.length" class="mt-2 text-sm text-amber-600">
            No hay perfiles de la generación activa registrados. Usá «Verificar sesión activa»
            para preparar una verificación con la credencial autorizada.
          </p>
          <p v-else-if="visibleAuthenticatedProfiles.length === 0" class="mt-2 text-sm text-amber-600">
            Ningún perfil del listado figura actualmente como Authenticated y con sesión vigente.
            Hace falta una autenticación satisfactoria.
          </p>
          <div v-if="originalProfilesNeedingReview.length" class="mt-3 text-sm">
            <p class="font-semibold text-amber-600">Perfiles de la generación activa que requieren revisión:</p>
            <p v-for="profile in originalProfilesNeedingReview" :key="profile.id"
              class="mt-1 text-[var(--dh-text-muted)]">
              {{ profile.name }} — {{ profile.status }}
            </p>
            <p class="mt-2 text-xs text-[var(--dh-text-muted)]">
              El backend comprueba solamente los perfiles de la generación activa.
            </p>
          </div>
          <p class="mt-2 text-xs text-[var(--dh-text-muted)]">
            Incluso si un perfil figura como Authenticated, el backend debe verificar que
            su último inicio de sesión sea posterior al bloqueo. No se libera el circuito
            si otro perfil de la generación activa permanece bloqueado o vencido.
          </p>
          <div class="mt-3 flex flex-wrap gap-2">
            <DhButton v-if="canVerify" label="Verificar sesión activa ahora"
              :icon="ShieldCheck" variant="secondary" :disabled="verifying"
              :loading="verifying" @click="requestSessionVerification" />
            <RouterLink to="/agents/browser-profiles"
              class="inline-flex min-h-11 items-center rounded-xl border border-[var(--dh-border)] px-3 py-2 text-sm font-semibold text-[var(--dh-text)]">
              Revisar perfiles registrados
            </RouterLink>
            <DhButton label="Actualizar estado" :icon="RefreshCw"
              variant="secondary" :disabled="loading" :loading="loading"
              @click="refresh()" />
          </div>
          <RouterLink v-if="verificationExecutionId" :to="'/agents/executions/' + verificationExecutionId"
            class="mt-3 inline-block text-sm font-semibold text-[var(--dh-primary)] underline">
            Consultar resultado de la verificación activa
          </RouterLink>
        </div>
        <div v-if="verificationExecutionId" class="mt-4 rounded-xl border border-[var(--dh-border)] p-3 text-sm">
          <strong>noVNC del Worker activo: {{ verificationGeneration }}</strong>
          <p class="mt-1 text-[var(--dh-text-muted)]">
            Puerto interno noVNC: <strong>{{ verificationNoVncPort ?? 'No disponible' }}</strong>.
            Este puerto no está publicado directamente en el host; ingresá mediante el visor protegido de Dhole.
            La ventana de autenticación es temporal y no libera el breaker automáticamente.
          </p>
          <DhButton label="Abrir noVNC de la generación activa" :icon="ShieldCheck"
            variant="secondary" :loading="viewerLoading" :disabled="viewerLoading || !permissions.canRuntime('circuitViewer')"
            @click="openVerificationViewer" />
        </div>
        <div class="mt-4 flex flex-wrap items-center gap-2">
          <DhButton v-if="canVerify && circuit?.requiresOperator"
            :label="t('maerskOperations.verifyOriginalSession')"
            :icon="ShieldCheck" variant="secondary" :loading="verifying"
            :disabled="verifying" @click="requestSessionVerification" />
          <DhButton v-if="canReset" :label="t('maerskOperations.reset')"
            :icon="CheckCircle2" variant="secondary" @click="requestReset" />
          <RouterLink v-if="verificationExecutionId"
            :to="'/agents/executions/' + verificationExecutionId"
            class="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--dh-primary)] underline">
            {{ t('maerskOperations.viewVerification') }}
          </RouterLink>
          <RouterLink to="/agents/browser-profiles"
            class="inline-flex min-h-11 items-center rounded-xl border border-[var(--dh-border)] px-4 text-sm font-bold text-[var(--dh-text)]">
            {{ t('maerskOperations.sessions') }}
          </RouterLink>
          <RouterLink to="/agents/executions"
            class="inline-flex min-h-11 items-center rounded-xl border border-[var(--dh-border)] px-4 text-sm font-bold text-[var(--dh-text)]">
            {{ t('maerskOperations.allExecutions') }}
          </RouterLink>
        </div>
      </div>

      <div class="grid min-w-0 gap-4 xl:grid-cols-2">
        <section class="min-w-0 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-surface)] p-4">
          <h2 class="mb-3 font-bold text-[var(--dh-text)]">Perfiles de la generación activa</h2>
          <p class="mb-3 text-xs text-[var(--dh-text-muted)]">
            Se muestran únicamente perfiles de {{ activeGeneration ?? 'la generación activa' }}.
            Los perfiles de generaciones retiradas no se reutilizan.
          </p>
          <p v-if="!activeProfiles.length" class="text-sm text-[var(--dh-text-muted)]">{{ t('maerskOperations.empty') }}</p>
          <div v-for="profile in activeProfiles" :key="profile.id"
            class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--dh-border)] py-3 first:border-0">
            <div class="min-w-0">
              <p class="break-words text-sm font-semibold text-[var(--dh-text)]">{{ profile.name }}</p>
              <p class="text-xs text-[var(--dh-text-muted)]">{{ t('maerskOperations.lastLogin') }}: {{ date(profile.lastLoginAt) }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <DhBadge :label="profile.status" :variant="badgeVariant(profile.status)" />
              <DhButton v-if="recoveryApiAvailable" :label="t('maerskOperations.profileHealth')" size="sm" variant="secondary"
                :disabled="healthLoading || !permissions.canRuntime('profileHealth')" :loading="selectedProfileId === profile.id && healthLoading"
                @click="viewProfileHealth(profile.id)" />
            </div>
          </div>
          <div v-if="selectedHealth" class="mt-3 rounded-xl border border-[var(--dh-border)] p-3 text-sm">
            <p class="font-semibold text-[var(--dh-text)]">{{ selectedHealth.profileName }}</p>
            <dl class="mt-2 grid gap-2 sm:grid-cols-2">
              <div><dt class="text-[var(--dh-text-muted)]">{{ t('maerskOperations.environment') }}</dt>
                <dd>{{ selectedHealth.environment }}</dd></div>
              <div><dt class="text-[var(--dh-text-muted)]">{{ t('maerskOperations.nextSafeAction') }}</dt>
                <dd>{{ t('maerskOperations.actions.' + selectedHealth.nextAction) }}</dd></div>
              <div><dt class="text-[var(--dh-text-muted)]">{{ t('maerskOperations.lastSuccess') }}</dt>
                <dd>{{ date(selectedHealth.lastSuccessAtUtc) }}</dd></div>
              <div><dt class="text-[var(--dh-text-muted)]">{{ t('maerskOperations.reason') }}</dt>
                <dd class="break-all">{{ selectedHealth.errorCode ?? '—' }}</dd></div>
              <div><dt class="text-[var(--dh-text-muted)]">{{ t('maerskOperations.queued') }}</dt>
                <dd>{{ selectedHealth.queued }}</dd></div>
              <div><dt class="text-[var(--dh-text-muted)]">{{ t('maerskOperations.waitingForAuthentication') }}</dt>
                <dd>{{ selectedHealth.waitingForAuthentication }}</dd></div>
            </dl>
            <p class="mt-3 text-xs text-[var(--dh-text-muted)]">
              {{ t('maerskOperations.manualVerificationNote') }}
            </p>
          </div>
        </section>
        <section class="min-w-0 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-surface)] p-4">
          <h2 class="mb-3 font-bold text-[var(--dh-text)]">{{ t('maerskOperations.incidents') }}</h2>
          <p v-if="!details.events.length" class="text-sm text-[var(--dh-text-muted)]">{{ t('maerskOperations.empty') }}</p>
          <div v-for="event in details.events" :key="event.id"
            class="flex min-w-0 justify-between gap-3 border-t border-[var(--dh-border)] py-3 first:border-0">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-[var(--dh-text)]">{{ event.eventType }}</p>
              <p class="break-all text-xs text-[var(--dh-text-muted)]">{{ event.reasonCode ?? '—' }}</p>
            </div>
            <time class="shrink-0 text-xs text-[var(--dh-text-muted)]">{{ date(event.occurredAtUtc) }}</time>
          </div>
        </section>
      </div>

      <section class="min-w-0 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-surface)] p-4">
        <h2 class="font-bold text-[var(--dh-text)]">
          {{ t('maerskOperations.waitingQueue') }} ({{ waitingExecutions.length }})
        </h2>
        <p class="mt-2 text-sm text-[var(--dh-text-muted)]">
          {{ t('maerskOperations.waitingQueueNote') }}
        </p>
        <div v-for="execution in waitingExecutions" :key="execution.id"
          class="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--dh-border)] p-3">
          <div class="min-w-0">
            <p class="text-xs text-[var(--dh-text-muted)]">{{ date(execution.createdAtUtc) }}</p>
            <RouterLink :to="'/agents/executions/' + execution.id"
              class="break-all text-sm font-semibold text-[var(--dh-primary)] underline underline-offset-2">
              {{ execution.id }}
            </RouterLink>
            <p class="mt-1 break-all text-xs text-[var(--dh-text-muted)]">
              {{ execution.errorCode ?? '—' }} · {{ execution.attempt }}/{{ execution.maxAttempts }}
            </p>
          </div>
          <DhButton v-if="canResume" :label="t('maerskOperations.resume')"
            variant="secondary" size="sm" :disabled="resuming"
            @click="requestResume(execution)" />
        </div>
      </section>

      <section class="min-w-0 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-surface)] p-4">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-bold text-[var(--dh-text)]">{{ t('maerskOperations.recentExecutions') }}</h2>
          <span class="inline-flex items-center gap-1 text-xs text-[var(--dh-text-muted)]">
            <Clock3 class="h-4 w-4" />{{ t('maerskOperations.updated') }}: {{ date(details.generatedAtUtc) }}
          </span>
        </div>
        <p v-if="!details.executions.length" class="text-sm text-[var(--dh-text-muted)]">{{ t('maerskOperations.empty') }}</p>
        <div v-else class="max-w-full overflow-x-auto">
          <DhDataTable compact :rows="details.executions"
            :columns="[
              { key: 'field0', label: t('maerskOperations.when'), group: 'Ejecución' },
              { key: 'field1', label: t('maerskOperations.status'), group: 'Ejecución' },
              { key: 'field2', label: t('maerskOperations.attempts'), group: 'Ejecución' },
              { key: 'field3', label: t('maerskOperations.reason'), group: 'Diagnóstico' },
              { key: 'field4', label: t('maerskOperations.details'), group: 'Diagnóstico' }
            ]" :row-key="(execution, rowIndex) => execution.id" :row-clickable="false">
            <template #cell-field0="{ row: execution, index: rowIndex }"><div class="whitespace-nowrap">{{ date(execution.createdAtUtc) }}</div></template>
            <template #cell-field1="{ row: execution, index: rowIndex }"><div><DhBadge :label="execution.status" :variant="badgeVariant(execution.status)" /></div></template>
            <template #cell-field2="{ row: execution, index: rowIndex }"><div class="tabular-nums">{{ execution.attempt }}/{{ execution.maxAttempts }}</div></template>
            <template #cell-field3="{ row: execution, index: rowIndex }"><div class="max-w-[200px] break-all">{{ execution.errorCode ?? '—' }}</div></template>
            <template #cell-field4="{ row: execution, index: rowIndex }"><div>
                  <RouterLink :to="`/agents/executions/${execution.id}`"
                    class="font-semibold text-[var(--dh-primary)] underline underline-offset-2">
                    {{ t('maerskOperations.view') }}
                  </RouterLink>
                </div></template>
          </DhDataTable>
        </div>
      </section>
    </template>
    <div v-else-if="loading" class="rounded-2xl border border-[var(--dh-border)] p-6 text-sm text-[var(--dh-text-muted)]">
      {{ t('maerskOperations.loading') }}
    </div>
    <div v-else class="rounded-2xl border border-[var(--dh-border)] p-6">
      <DhButton :label="t('maerskOperations.retry')" :icon="RefreshCw" @click="refresh()" />
    </div>

    <DhModal :open="Boolean(resumeTarget)" :title="t('maerskOperations.resume')" size="md"
      @close="resumeTarget = null">
      <form class="grid gap-4" @submit.prevent="confirmResume">
        <p class="text-sm text-[var(--dh-text-muted)]">
          {{ t('maerskOperations.resumeExplanation') }}
        </p>
        <p v-if="resumeTarget" class="break-all text-xs text-[var(--dh-text-muted)]">
          {{ resumeTarget.id }}
        </p>
        <DhInput v-model="resumeReason" :label="t('maerskOperations.operatorReason')" :disabled="resuming" />
        <label class="flex items-start gap-3 text-sm text-[var(--dh-text)]">
          <input v-model="resumeVerified" type="checkbox" :disabled="resuming"
            class="mt-1 h-4 w-4 shrink-0 accent-[var(--dh-primary)]" />
          <span>{{ t('maerskOperations.verified') }}</span>
        </label>
        <div class="flex flex-wrap justify-end gap-2">
          <DhButton :label="t('maerskOperations.cancel')" variant="secondary"
            :disabled="resuming" @click="resumeTarget = null" />
          <DhButton type="submit" :label="t('maerskOperations.confirmResume')"
            variant="danger" :disabled="!resumeValid || resuming" :loading="resuming" />
        </div>
      </form>
    </DhModal>

    <DhModal :open="verifyOpen" :title="t('maerskOperations.verifyOriginalSession')" size="md"
      @close="verifyOpen = false">
      <form class="grid gap-4" @submit.prevent="confirmSessionVerification">
        <p class="text-sm leading-relaxed text-[var(--dh-text-muted)]">
          {{ t('maerskOperations.verifyExplanation') }}
        </p>
        <label class="grid gap-2 text-sm font-medium text-[var(--dh-text)]">
          {{ t('maerskOperations.verifyCredential') }}
          <select v-model="selectedCredentialId" :disabled="verifying"
            class="min-h-11 w-full rounded-lg border border-[var(--dh-border)] bg-[var(--dh-surface)] px-3 py-2">
            <option v-for="credential in availableCredentials" :key="credential.id" :value="credential.id">
              {{ credential.name }}
            </option>
          </select>
        </label>
        <div class="flex flex-wrap justify-end gap-2">
          <DhButton :label="t('maerskOperations.cancel')" variant="secondary"
            :disabled="verifying" @click="verifyOpen = false" />
          <DhButton type="submit" :label="t('maerskOperations.verifyStart')"
            :disabled="!selectedCredentialId || verifying" :loading="verifying" />
        </div>
      </form>
    </DhModal>

    <DhModal :open="confirmOpen" :title="t('maerskOperations.reset')" size="md"
      @close="confirmOpen = false">
      <form class="grid gap-4" @submit.prevent="confirmReset">
        <p class="text-sm leading-relaxed text-[var(--dh-text-muted)]">
          {{ t('maerskOperations.resetExplanation') }}
        </p>
        <p v-if="circuit?.requiresOperator" class="text-sm text-amber-600">
          Este cambio solo funciona después de comprobar la sesión del Worker activo de
          Maersk posterior al bloqueo y corregir los perfiles activos no autorizados.
        </p>
        <DhButton v-if="canVerify && circuit?.requiresOperator" label="Comprobar generación activa primero"
          :icon="ShieldCheck" variant="secondary" :disabled="resetting || verifying"
          @click="verifyFromReset" />
        <DhInput v-model="operatorReason" :label="t('maerskOperations.operatorReason')" :disabled="resetting" />
        <label class="flex items-start gap-3 text-sm text-[var(--dh-text)]">
          <input v-model="verifiedWithProvider" type="checkbox" :disabled="resetting"
            class="mt-1 h-4 w-4 shrink-0 accent-[var(--dh-primary)]" />
          <span>{{ t('maerskOperations.verified') }}</span>
        </label>
        <div class="flex flex-wrap justify-end gap-2">
          <DhButton :label="t('maerskOperations.cancel')" variant="secondary"
            :disabled="resetting" @click="confirmOpen = false" />
          <DhButton type="submit" :label="t('maerskOperations.confirmReset')"
            variant="danger" :disabled="!resetValid || resetting" :loading="resetting" />
        </div>
      </form>
    </DhModal>
    <div v-if="activeVerificationViewer" class="fixed inset-0 z-[100] flex flex-col bg-[var(--dh-surface)]">
      <div class="flex items-center justify-between gap-4 border-b border-[var(--dh-border)] p-3">
        <div class="text-sm font-semibold">
          Maersk · {{ activeVerificationViewer.generation }} · noVNC puerto interno {{ activeVerificationViewer.internalPort }}
          <p class="text-xs font-normal text-[var(--dh-text-muted)]">
            Sesión protegida del Worker activo. Ingresá legítimamente a Maersk; no se omiten controles del proveedor.
          </p>
        </div>
        <DhButton label="Cerrar visor" variant="secondary" @click="activeVerificationViewer = null" />
      </div>
      <iframe :src="activeVerificationViewer.url" title="noVNC Maersk del Worker activo"
        class="min-h-0 w-full flex-1 border-0" />
    </div>
  </section>
</template>
