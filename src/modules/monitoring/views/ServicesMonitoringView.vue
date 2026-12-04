<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Activity, RefreshCcw, ServerCog } from 'lucide-vue-next'
import { DhBadge, DhButton } from '@/shared/components/atoms'
import { DhDataTable, DhTabs, type DhTabItem, type DhTableColumn } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import { MonitoringService, monitorKind, monitorEcosystem } from '@/core/services/monitoringService'
import type { ServiceMonitorResult, MonitoringSnapshot, MonitoringIncident } from '@/core/interfaces/monitoring'
import { useToastStore } from '@/core/stores/toastStore'
import { useViewShortcuts } from '@/core/composables/useViewShortcuts'

const { t } = useI18n()

const loading = ref(false)
const services = ref<ServiceMonitorResult[]>([])
const snapshot = ref<MonitoringSnapshot | null>(null)
const ecosystem = ref('all')
const kind = ref('all')
const toast = useToastStore()
const subscribed = ref<boolean | null>(null)
const updatingSubscription = ref(false)
async function loadSubscription() { try { subscribed.value = await MonitoringService.getSubscription() } catch { subscribed.value = null } }
async function toggleSubscription() {
  if (subscribed.value === null || updatingSubscription.value) return
  updatingSubscription.value = true
  try { subscribed.value = await MonitoringService.setSubscription(!subscribed.value); toast.success(t('monitoring.subscriptionSaved')) }
  catch { toast.error(t('monitoring.subscriptionError')) }
  finally { updatingSubscription.value = false }
}
let timer: number | undefined
let disposed = false
let seen: Set<string> | null = null
const activeIncidents = computed(() => services.value.filter(s => s.incidentActive || s.status === 'offline'))
const ecosystems = computed<DhTabItem[]>(() => ['all', 'dhole', 'galago'].map(key => ({key, label: t('monitoring.ecosystems.' + key)})))
const kinds = computed<DhTabItem[]>(() => ['all','api','worker','web','incident'].map(key => ({key, label: t('monitoring.kinds.' + key)})))
const displayed = computed(() => services.value.filter(s => (ecosystem.value === 'all' || monitorEcosystem(s.key) === ecosystem.value) && (kind.value === 'all' || (kind.value === 'incident' && (s.incidentActive || s.status === 'offline')) || monitorKind(s.key) === kind.value)).slice().sort((a,b) => {
  const priority = (s: ServiceMonitorResult) => s.status === 'offline' || s.incidentActive ? 0 : s.status === 'unknown' ? 1 : 2
  return priority(a)-priority(b) || a.name.localeCompare(b.name)
}))
const history = computed(() => [...(snapshot.value?.incidents ?? [])].reverse())
const incidentColumns = computed<DhTableColumn<MonitoringIncident>[]>(() => [{key:'key',label:t('monitoring.service')},{key:'status',label:t('common.status')},{key:'at',label:t('monitoring.checkedAt')},{key:'reason',label:t('monitoring.detail')}])
function serviceName(key: string) { const item = services.value.find(s=>s.key===key); return item?.nameKey ? t(item.nameKey) : item?.name ?? key }

const columns = computed<DhTableColumn<ServiceMonitorResult>[]>(() => [
  { key: 'name', label: t('monitoring.service') },
  { key: 'kind', label: t('monitoring.kind'), align: 'center' },
  { key: 'version', label: t('monitoring.version'), align: 'center' },
  { key: 'status', label: t('common.status'), align: 'center' },
  { key: 'latencyMs', label: t('monitoring.latency'), align: 'center' },
  { key: 'statusCode', label: t('monitoring.statusCode'), align: 'center' },
  { key: 'checkedAt', label: t('monitoring.checkedAt') },
  { key: 'url', label: t('monitoring.target') },
])

const onlineCount = computed(() => services.value.filter((service) => service.status === 'online').length)
const offlineCount = computed(() => services.value.filter((service) => service.status === 'offline').length)
const unknownCount = computed(() => services.value.filter((service) => service.status === 'unknown').length)
const averageLatency = computed(() => {
  const latencies = services.value
    .filter(service => service.status === 'online')
    .map((service) => service.latencyMs ?? 0)
    .filter((latency) => latency > 0)

  if (!latencies.length) return null

  return Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length)
})

function statusVariant(status: ServiceMonitorResult['status']) {
  if (status === 'online') return 'success'
  if (status === 'offline') return 'danger'
  return 'neutral'
}

function formatDate(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'medium' }).format(date)
}

async function load() {
  if (loading.value || disposed) return
  loading.value = true

  try {
    const overview = await MonitoringService.getOverview()
    if (disposed) return
    services.value = overview.services
    snapshot.value = overview.snapshot
    if (overview.snapshot) {
      const incidents = overview.snapshot.incidents
      if (seen) for (const item of incidents) {
        if (seen.has(item.id)) continue
        if (item.status === 'offline') toast.error(t('monitoring.downAlert'), serviceName(item.key))
        else toast.success(t('monitoring.recoveredAlert'), serviceName(item.key))
      }
      seen = new Set(incidents.map(item => item.id))
    }
  } finally {
    loading.value = false
  }
}

useViewShortcuts({ save: load, refresh: load })

function onVisibility() { if (!document.hidden) void load() }
onMounted(() => {
  void load()
  void loadSubscription()
  timer = window.setInterval(() => { if (!document.hidden) void load() }, 30000)
  document.addEventListener('visibilitychange', onVisibility)
})
onUnmounted(() => { disposed = true; if (timer !== undefined) window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility) })
</script>

<template>
  <section class="space-y-6">
    <DhPageHeader :title="t('monitoring.title')" :subtitle="t('monitoring.subtitle')" :icon="ServerCog">
      <template #actions>
        <DhButton :icon="RefreshCcw" :label="t('common.refresh')" variant="secondary" :loading="loading" @click="load" />
      </template>
    </DhPageHeader>

    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <article class="dh-glass dh-liquid rounded-[32px] p-5">
        <p class="text-sm font-black text-[var(--dh-text-muted)]">{{ t('monitoring.total') }}</p>
        <h2 class="mt-3 text-3xl font-black text-[var(--dh-text)]">{{ services.length }}</h2>
        <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('monitoring.totalHint') }}</p>
      </article>
      <article class="dh-glass dh-liquid rounded-[32px] p-5">
        <div class="flex items-center justify-between">
          <p class="text-sm font-black text-[var(--dh-text-muted)]">{{ t('monitoring.online') }}</p>
          <Activity class="h-5 w-5 text-green-500" />
        </div>
        <h2 class="mt-3 text-3xl font-black text-[var(--dh-text)]">{{ onlineCount }}</h2>
        <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('monitoring.onlineHint') }}</p>
      </article>

      <article class="dh-glass dh-liquid rounded-[32px] p-5">
        <div class="flex items-center justify-between">
          <p class="text-sm font-black text-[var(--dh-text-muted)]">{{ t('monitoring.offline') }}</p>
          <Activity class="h-5 w-5 text-red-500" />
        </div>
        <h2 class="mt-3 text-3xl font-black text-[var(--dh-text)]">{{ offlineCount }}</h2>
        <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('monitoring.offlineHint') }}</p>
        <p v-if="unknownCount" class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('monitoring.notVerified') }}: {{ unknownCount }}</p>
      </article>

      <article class="dh-glass dh-liquid rounded-[32px] p-5">
        <div class="flex items-center justify-between">
          <p class="text-sm font-black text-[var(--dh-text-muted)]">{{ t('monitoring.averageLatency') }}</p>
          <ServerCog class="h-5 w-5 text-[var(--dh-primary)]" />
        </div>
        <h2 class="mt-3 text-3xl font-black text-[var(--dh-text)]">{{ averageLatency == null ? '—' : averageLatency + ' ms' }}</h2>
        <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('monitoring.averageLatencyHint') }}</p>
      </article>
    </div>

    <section class="dh-glass dh-liquid rounded-[32px] p-5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-black text-[var(--dh-text)]">{{ t('monitoring.alerts') }}</h2>
        <DhBadge :label="snapshot ? t('monitoring.observerOnline') : t('monitoring.observerUnavailable')" :variant="snapshot ? 'success' : 'neutral'" />
      </div>
      <p class="text-sm text-[var(--dh-text-muted)]">{{ t('monitoring.lastScan') }}: {{ formatDate(snapshot?.checkedAt ?? null) }} · {{ t('monitoring.autoRefresh') }}</p>
      <p v-if="!snapshot?.notificationConfigured" class="text-sm font-semibold text-[var(--dh-text-muted)]">{{ t('monitoring.alertsNotConfigured') }}</p>
      <p v-else-if="snapshot" class="text-sm text-[var(--dh-text-muted)]">{{ t('monitoring.alertsConfigured') }} · {{ t('monitoring.pendingAlerts') }}: {{ snapshot.pendingNotifications }}</p>
      <div class="flex flex-wrap items-center gap-3">
        <DhButton v-if="subscribed !== null" :label="t(subscribed ? 'monitoring.disableMyAlerts' : 'monitoring.enableMyAlerts')" variant="secondary" :loading="updatingSubscription" @click="toggleSubscription" />
        <span class="text-xs text-[var(--dh-text-muted)]">{{ t(subscribed === null ? 'monitoring.subscriptionUnavailable' : subscribed ? 'monitoring.subscribed' : 'monitoring.notSubscribed') }}</span>
        <DhButton v-if="subscribed === null" :label="t('common.refresh')" variant="secondary" @click="loadSubscription" />
      </div>
      <div v-if="activeIncidents.length" class="flex flex-wrap gap-2">
        <DhBadge v-for="item in activeIncidents" :key="item.key" :label="serviceName(item.key)" :variant="item.status === 'offline' ? 'danger' : 'neutral'" />
      </div>
      <p v-else class="text-sm text-[var(--dh-text-muted)]">{{ t('monitoring.noObservedIncidents') }}</p>
    </section>
    <section class="dh-glass dh-liquid rounded-[32px] p-5 space-y-4">
      <DhTabs v-model="ecosystem" :items="ecosystems" :aria-label="t('monitoring.ecosystem')" />
      <DhTabs v-model="kind" :items="kinds" :aria-label="t('monitoring.kind')" />
      <DhDataTable :columns="columns" :rows="displayed" :loading="loading && !services.length" :empty-text="t('monitoring.empty')">
        <template #cell-name="{ row }">
          <div>
            <p class="font-black text-[var(--dh-text)]">{{ row.nameKey ? t(row.nameKey) : row.name }}</p>
            <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ row.descriptionKey ? t(row.descriptionKey) : row.description }}</p>
          </div>
        </template>

        <template #cell-kind="{ row }">
          <DhBadge :label="t('monitoring.kinds.' + monitorKind(row.key))" variant="neutral" />
        </template>
        <template #cell-version="{ row }">
          <div class="flex flex-col items-center gap-0.5">
            <span class="font-bold text-[var(--dh-text)]">{{ row.version ? `v${row.version}` : '—' }}</span>
            <span class="text-[10px] text-[var(--dh-text-muted)]">
              {{ t(`monitoring.versionSources.${row.versionSource}`) }}
            </span>
          </div>
        </template>

        <template #cell-status="{ row }">
          <div class="flex flex-col items-center gap-1">
            <DhBadge :label="row.status === 'online' && row.verification === 'process' ? t('monitoring.processRunning') : row.status === 'unknown' ? t(row.reason === 'not_configured' ? 'monitoring.notConfigured' : 'monitoring.notVerified') : t('monitoring.statuses.' + row.status)" :variant="row.status === 'online' && row.verification === 'process' ? 'neutral' : statusVariant(row.status)" />
            <span v-if="row.reason" class="text-xs text-[var(--dh-text-muted)]">{{ t('monitoring.reasons.' + row.reason) }}</span>
          </div>
        </template>

        <template #cell-latencyMs="{ value }">{{ value == null ? '—' : value + ' ms' }}</template>
        <template #cell-statusCode="{ value }">{{ value ?? '—' }}</template>
        <template #cell-checkedAt="{ value }">{{ formatDate(value ? String(value) : null) }}</template>
        <template #cell-url="{ value }"><span class="line-clamp-1 max-w-sm">{{ value }}</span></template>
      </DhDataTable>
    </section>
    <section v-if="snapshot" class="dh-glass dh-liquid rounded-[32px] p-5 space-y-3">
      <h2 class="text-base font-black text-[var(--dh-text)]">{{ t('monitoring.history') }}</h2>
      <DhDataTable :columns="incidentColumns" :rows="history" :empty-text="t('monitoring.noObservedIncidents')">
        <template #cell-key="{ row }">{{ serviceName(row.key) }}</template>
        <template #cell-status="{ row }"><DhBadge :label="t(row.status === 'offline' ? 'monitoring.downAlert' : 'monitoring.recoveredAlert')" :variant="statusVariant(row.status)" /></template>
        <template #cell-at="{ value }">{{ formatDate(String(value)) }}</template>
        <template #cell-reason="{ row }">{{ row.reason ? t('monitoring.reasons.' + row.reason) : '—' }}</template>
      </DhDataTable>
    </section>
  </section>
</template>
