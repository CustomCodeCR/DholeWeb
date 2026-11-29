<script setup lang="ts">
import {
  BadgeCheck,
  Ban,
  CalendarClock,
  CircleDollarSign,
  Clock3,
  Download,
  FileCheck2,
  RefreshCw,
  Send,
  TimerOff,
  WalletCards,
  XCircle,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/core/stores/authStore'
import { fetchClient } from '@/core/api/fetchConfig'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import DhDataTable, { type DhTableColumn } from '@/shared/components/molecules/DhDataTable.vue'
import DhCard from '@/shared/components/molecules/DhCard.vue'
import { useLocale } from '@/core/stores/locale'
import { PricingService } from '@/core/services/pricingService'
import { UsersService } from '@/core/services/usersService'
import { useToastStore } from '@/core/stores/toastStore'
import type {
  PricingRateDashboardDto,
  PricingRateDashboardQuery,
  RateStatus,
} from '@/core/interfaces/pricing'
import { DhBadge, DhButton, DhInput, DhSpinner } from '@/shared/components/atoms'
import { formatDate, formatMoney, statusTone } from '@/modules/pricing/utils/pricingFormat'

const router = useRouter()
const auth = useAuthStore()
type OperationsReview = { id: string; operationsRequestId: string; idtra: string; caseId: string; acceptedOptionId: string | null; quoNumber: string | null; serviceCode: string; reason: string; status: string; requestedAtUtc: string; version: number }
type OperationsReviewPage = { page: number; pageSize: number; total: number; items: OperationsReview[] }
const canReadOpsReviews = computed(() => auth.hasRole('SuperAdmin') || auth.hasRole('SuperUsuario') ||
  auth.hasScope('pricing.rate.update') || auth.hasScope('pricing.rate.approve-low-margin'))
const opsReviews = ref<OperationsReviewPage | null>(null)
const opsReviewError = ref('')
const opsReviewLoading = ref(false)
const opsReviewPage = ref(1)
const opsReviewStatus = ref('PENDING_REVIEW')
const opsReviewColumns: DhTableColumn<OperationsReview>[] = [
  { key: 'idtra', label: 'IDTRA' }, { key: 'quoNumber', label: 'QUO' },
  { key: 'reason', label: 'Solicitud / diferencias' },
  { key: 'requestedAtUtc', label: 'Fecha de solicitud' },
  { key: 'status', label: 'Estado' }, { key: 'actions', label: 'Acciones' },
]
let opsReviewSequence = 0
async function loadOperationsReviews() {
  const generation = ++opsReviewSequence
  const user = auth.userId
  if (!canReadOpsReviews.value) { opsReviews.value = null; opsReviewLoading.value = false; return }
  opsReviewLoading.value = true
  opsReviewError.value = ''
  try {
    const query = new URLSearchParams({ page: String(opsReviewPage.value), pageSize: '10', status: opsReviewStatus.value })
    const result = await fetchClient<OperationsReviewPage>(`/api/pricing/operations-reviews/?${query}`, { method: 'GET' })
    if (generation !== opsReviewSequence || user !== auth.userId || !canReadOpsReviews.value) return
    opsReviews.value = result
  } catch {
    if (generation === opsReviewSequence) {
      opsReviews.value = null
      opsReviewError.value = 'No se pudieron consultar las solicitudes de Operations. Reintenta.'
    }
  } finally { if (generation === opsReviewSequence) opsReviewLoading.value = false }
}
function setOpsReviewStatus(status: string) {
  opsReviewStatus.value = status; opsReviewPage.value = 1; void loadOperationsReviews()
}
function moveOpsReviewPage(delta: number) {
  const next = opsReviewPage.value + delta
  if (next < 1 || next > Math.max(1, Math.ceil((opsReviews.value?.total ?? 0) / 10))) return
  opsReviewPage.value = next; void loadOperationsReviews()
}
function opsReviewLabel(status: string) {
  return ({ PENDING_REVIEW: 'Pendiente de revisión', REVISION_REQUIRED: 'Requiere modificación', NO_PRICE_CHANGE_REQUIRED: 'Sin cambio de tarifa', REJECTED: 'Rechazada' } as Record<string, string>)[status] || status
}
useRealtimeListRefresh({ prefixes: ['/api/pricing', '/api/pricing/rates'], refresh: loadOperationsReviews })
function recoverOpsReviews() { void loadOperationsReviews() }
onMounted(() => {
  window.addEventListener('dhole:notification:realtime-connected', recoverOpsReviews)
  window.addEventListener('focus', recoverOpsReviews)
})
onBeforeUnmount(() => {
  ++opsReviewSequence
  window.removeEventListener('dhole:notification:realtime-connected', recoverOpsReviews)
  window.removeEventListener('focus', recoverOpsReviews)
})
watch([() => auth.userId, canReadOpsReviews], () => {
  opsReviews.value = null; opsReviewPage.value = 1; void loadOperationsReviews()
}, { immediate: true })
const localeStore = useLocale()
const toastStore = useToastStore()
const loading = ref(false)
const dashboard = ref<PricingRateDashboardDto | null>(null)
const creatorDirectory = ref<Record<string, { displayName: string; userName: string }>>({})

async function loadCreatorDirectory() {
  try {
    const users = await UsersService.browse({ pageNumber: 1, pageSize: 200 })
    creatorDirectory.value = Object.fromEntries(
      users.map((user) => [user.id, { displayName: user.displayName, userName: user.userName }]),
    )
  } catch {
    // Algunos perfiles de Pricing no tienen permiso para consultar usuarios de Auth.
    // En ese caso se conserva el identificador del creador devuelto por Pricing.
    creatorDirectory.value = {}
  }
}

function creatorDisplayName(rate: PricingRateDashboardDto['recentRates'][number]) {
  if (rate.createdByDisplayName) return rate.createdByDisplayName
  if (rate.createdByUserName) return rate.createdByUserName
  if (rate.createdByUserId) {
    const user = creatorDirectory.value[rate.createdByUserId]
    return user?.displayName || user?.userName || rate.createdByUserId
  }
  return '—'
}

function creatorUserName(rate: PricingRateDashboardDto['recentRates'][number]) {
  if (rate.createdByUserName) return rate.createdByUserName
  if (!rate.createdByUserId) return ''
  return creatorDirectory.value[rate.createdByUserId]?.userName || ''
}

function auditDisplayName(displayName?: string | null, userName?: string | null, userId?: string | null) {
  if (displayName) return displayName
  if (userName) return userName
  if (!userId) return '—'
  const user = creatorDirectory.value[userId] || creatorDirectory.value[userId.toLowerCase()]
  return user?.displayName || user?.userName || userId
}

function reviewerDisplayName(rate: PricingRateDashboardDto['recentRates'][number]) {
  return auditDisplayName(rate.reviewedByDisplayName, rate.reviewedByUserName, rate.reviewedByUserId)
}

function lastModifierDisplayName(rate: PricingRateDashboardDto['recentRates'][number]) {
  return auditDisplayName(rate.lastModifiedByDisplayName, rate.lastModifiedByUserName, rate.lastModifiedByUserId)
}

const filters = reactive({
  createdFrom: '',
  createdTo: '',
  modifiedFrom: '',
  modifiedTo: '',
  validityFrom: '',
  validityTo: '',
})
const filtersOpen = ref(false)
const activeFilterCount = computed(() => Object.values(filters).filter(Boolean).length)

const statusCards = computed(() => {
  const data = dashboard.value
  if (!data) return []

  return [
    { label: 'Abiertas', value: data.openCount, status: 'Open' as RateStatus, icon: FileCheck2 },
    { label: 'Enviadas', value: data.sentCount, status: 'Sent' as RateStatus, icon: Send },
    { label: 'Vencidas', value: data.expiredCount, status: 'Expired' as RateStatus, icon: TimerOff },
    { label: 'Aceptadas', value: data.acceptedByClientCount, status: 'AcceptedByClient' as RateStatus, icon: BadgeCheck },
    { label: 'No aceptadas', value: data.rejectedCount, status: 'RejectedByClient' as RateStatus, icon: XCircle },
    { label: 'QUO vinculadas', value: data.statuses.find((entry) => entry.status === 'QUOVinculada')?.count ?? 0, status: 'QUOVinculada' as RateStatus, icon: FileCheck2 },
    { label: 'Canceladas', value: data.statuses.find((entry) => entry.status === 'Cancelled')?.count ?? 0, status: 'Cancelled' as RateStatus, icon: XCircle },
  ]
})

function buildQuery(): PricingRateDashboardQuery {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => Boolean(value)),
  ) as PricingRateDashboardQuery
}

async function loadDashboard() {
  try {
    loading.value = true
    dashboard.value = await PricingService.getRateDashboard(buildQuery())
    await loadCreatorDirectory()
  } catch (error) {
    toastStore.backendError(error, 'No se pudo cargar el dashboard de Pricing.')
  } finally {
    loading.value = false
  }
}

function clearFilters() {
  Object.assign(filters, {
    createdFrom: '',
    createdTo: '',
    modifiedFrom: '',
    modifiedTo: '',
    validityFrom: '',
    validityTo: '',
  })
  void loadDashboard()
}

function commercialStatus(status: RateStatus): RateStatus {
  if (['PendingApproval', 'ApprovedByManagement', 'RejectedByManagement', 'RequestedByClient', 'Open'].includes(status)) return 'Open'
  if (status === 'Closed' || status === 'RejectedByClient') return 'RejectedByClient'
  return status
}

function openStatus(status: RateStatus | null) {
  if (!status) return
  router.push({ path: '/pricing/rates', query: { status: commercialStatus(status) } })
}

function openRate(rateId: string) {
  router.push({
    name: 'pricing-rate-wizard',
    params: { rateId },
    query: { mode: 'view' },
  })
}

function statusLabel(status: RateStatus) {
  return (
    {
      Open: 'Abierta',
      Sent: 'Enviada',
      Expired: 'Vencida',
      AcceptedByClient: 'Aceptada',
      RejectedByClient: 'No aceptada',
      QUOVinculada: 'Cliente aceptó otra QUO',
      Cancelled: 'Cancelada',
    } as Record<string, string>
  )[commercialStatus(status)] ?? 'Abierta'
}

function formatDateTime(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return formatDate(value)
  return new Intl.DateTimeFormat((localeStore.locale === 'en' ? 'en-US' : 'es-CR'), {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function currencyDisplayValue(currencyCode?: string | null) {
  if (!currencyCode) return '—'

  const summary = dashboard.value?.financials.find(
    (financial) => financial.currencyCode === currencyCode,
  )

  return summary?.currencyName || currencyCode
}

const acceptedModeDefinitions = [
  { key: 'Fcl', label: 'Marítimo completo', shortLabel: 'FCL' },
  { key: 'Lcl', label: 'Marítimo consolidado', shortLabel: 'LCL' },
  { key: 'Ftl', label: 'Terrestre completo', shortLabel: 'FTL' },
  { key: 'Ltl', label: 'Terrestre consolidado', shortLabel: 'LTL' },
  { key: 'Air', label: 'Aéreo', shortLabel: 'AIR' },
] as const

const acceptedModeRows = computed(() => dashboard.value?.acceptedByMode ?? [])
const acceptedModeCards = computed(() => acceptedModeDefinitions.map((mode) => ({
  ...mode,
  rateCount: acceptedModeRows.value
    .filter((row) => row.shipmentMode === mode.key)
    .reduce((total, row) => total + row.rateCount, 0),
})))

function acceptedModeLabel(shipmentMode: string) {
  return acceptedModeDefinitions.find((mode) => mode.key === shipmentMode)?.label ?? shipmentMode
}

function acceptedModeMargin(totalSale: number, totalUtility: number) {
  return totalSale > 0 ? `${(totalUtility * 100 / totalSale).toFixed(2)}%` : '—'
}

function downloadAcceptedModeReport() {
  if (!acceptedModeRows.value.length) return

  // CSV con separador punto y coma para Excel; nunca mezclar importes de divisas distintas.
  const lines: Array<Array<string | number>> = [
    ['Modalidad', 'Moneda', 'Tarifas aceptadas', 'Costo', 'Venta', 'Utilidad', 'Margen (%)'],
    ...acceptedModeRows.value.map((item) => [
      acceptedModeLabel(item.shipmentMode),
      item.currencyName,
      item.rateCount,
      item.totalCostAmount,
      item.totalSaleAmount,
      item.totalUtilityAmount,
      item.totalSaleAmount > 0 ? (item.totalUtilityAmount * 100 / item.totalSaleAmount).toFixed(2) : '',
    ]),
  ]
  const escapeCsv = (value: string | number) => {
    const text = String(value)
    const safe = /^[=+@-]/.test(text) ? `'${text}` : text
    return `"${safe.replaceAll('"', '""')}"`
  }
  const csv = String.fromCharCode(0xFEFF)
    + lines.map((line) => line.map(escapeCsv).join(';')).join(String.fromCharCode(13, 10))
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `dhole-tarifas-aceptadas-por-modalidad-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

onMounted(loadDashboard)
</script>

<template>
  <section class="space-y-4">
    <div class="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div class="min-w-0">
        <p class="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--dh-primary)]">{{ localeStore.locale === 'en' ? 'Role dashboard' : 'Dashboard por rol' }}</p>
        <h2 class="mt-1 text-2xl font-black text-[var(--dh-text)]">Pricing</h2>
        <p class="mt-1 text-sm font-semibold text-[var(--dh-text-muted)]">
          Estado comercial, vigencia y utilidad de las tarifas oficiales.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <DhButton
          :label="`Filtros${activeFilterCount ? ` (${activeFilterCount})` : ''}`"
          :icon="CalendarClock"
          variant="secondary"
          @click="filtersOpen = !filtersOpen"
        />
        <DhButton
          label="Actualizar"
          :icon="RefreshCw"
          variant="secondary"
          :loading="loading"
          @click="() => { void loadDashboard(); void loadOperationsReviews() }"
        />
      </div>
    </div>

    <DhCard v-if="canReadOpsReviews" title="Solicitudes de modificación desde Operations" subtitle="Revisiones comerciales y recotizaciones vinculadas a una QUO y un IDTRA.">
      <div class="mb-3 flex flex-wrap items-center gap-2">
        <DhButton size="sm" :variant="opsReviewStatus === 'PENDING_REVIEW' ? 'primary' : 'secondary'" label="Pendientes" @click="setOpsReviewStatus('PENDING_REVIEW')" />
        <DhButton size="sm" :variant="opsReviewStatus === 'REVISION_REQUIRED' ? 'primary' : 'secondary'" label="Requieren modificación" @click="setOpsReviewStatus('REVISION_REQUIRED')" />
        <DhButton size="sm" :variant="opsReviewStatus === '' ? 'primary' : 'secondary'" label="Todas" @click="setOpsReviewStatus('')" />
        <DhBadge v-if="opsReviews" :label="`${opsReviews.total} solicitudes`" variant="neutral" />
        <DhButton size="sm" variant="ghost" label="Actualizar" :icon="RefreshCw" :loading="opsReviewLoading" @click="loadOperationsReviews" />
        <DhButton v-if="auth.hasScope('pricing.rate.update')" size="sm" label="Revisar solicitudes" @click="router.push({ name: 'pricing-operations-reviews' })" />
      </div>
      <p v-if="opsReviewError" role="alert" class="mb-2 text-sm text-[var(--dh-text-muted)]">{{ opsReviewError }}</p>
      <DhDataTable v-else :columns="opsReviewColumns" :rows="opsReviews?.items || []" :loading="opsReviewLoading" empty-text="No hay solicitudes de Operations en este estado.">
        <template #cell-quoNumber="{ row }">{{ row.quoNumber || 'QUO vinculada' }}</template>
        <template #cell-reason="{ row }"><p class="min-w-48 whitespace-pre-wrap break-words">{{ row.reason }}</p></template>
        <template #cell-requestedAtUtc="{ row }">{{ formatDateTime(row.requestedAtUtc) }}</template>
        <template #cell-status="{ row }"><DhBadge :label="opsReviewLabel(row.status)" :variant="row.status === 'REJECTED' ? 'danger' : row.status === 'NO_PRICE_CHANGE_REQUIRED' ? 'success' : 'warning'" /></template>
        <template #cell-actions="{ row }"><DhButton v-if="row.acceptedOptionId" size="sm" variant="secondary" label="Ver QUO" @click="openRate(row.acceptedOptionId)" /></template>
      </DhDataTable>
      <div v-if="opsReviews && opsReviews.total > 10" class="mt-3 flex flex-wrap items-center justify-end gap-2">
        <DhButton size="sm" variant="secondary" label="Anterior" :disabled="opsReviewPage <= 1 || opsReviewLoading" @click="moveOpsReviewPage(-1)" />
        <span class="text-xs">Página {{ opsReviewPage }}</span>
        <DhButton size="sm" variant="secondary" label="Siguiente" :disabled="opsReviewPage * 10 >= opsReviews.total || opsReviewLoading" @click="moveOpsReviewPage(1)" />
      </div>
    </DhCard>

    <section
      v-if="filtersOpen"
      class="rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:rounded-[28px]"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <CalendarClock class="h-5 w-5 text-[var(--dh-primary)]" />
          <div>
            <h3 class="font-black text-[var(--dh-text)]">Filtros de fecha</h3>
            <p class="mt-0.5 text-xs font-semibold text-[var(--dh-text-muted)]">
              Limite el dashboard por creación, modificación o vigencia.
            </p>
          </div>
        </div>
        <DhBadge v-if="activeFilterCount" :label="`${activeFilterCount} activos`" variant="primary" />
      </div>

      <div class="mt-4 grid gap-3 lg:grid-cols-3">
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DhInput v-model="filters.createdFrom" type="date" label="Creada desde" />
          <DhInput v-model="filters.createdTo" type="date" label="Creada hasta" />
        </div>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DhInput v-model="filters.modifiedFrom" type="date" label="Modificada desde" />
          <DhInput v-model="filters.modifiedTo" type="date" label="Modificada hasta" />
        </div>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DhInput v-model="filters.validityFrom" type="date" label="Vigencia desde" />
          <DhInput v-model="filters.validityTo" type="date" label="Vigencia hasta" />
        </div>
      </div>

      <div class="mt-3 flex flex-wrap justify-end gap-2">
        <DhButton label="Limpiar" variant="ghost" size="sm" @click="clearFilters" />
        <DhButton label="Aplicar filtros" size="sm" :loading="loading" @click="loadDashboard" />
      </div>
    </section>

    <div v-if="loading && !dashboard" class="flex min-h-48 items-center justify-center">
      <DhSpinner label="Cargando dashboard..." />
    </div>

    <template v-else-if="dashboard">
      <div class="grid grid-cols-2 gap-2.5 lg:grid-cols-5 lg:gap-3">
        <button
          v-for="card in statusCards"
          :key="card.label"
          type="button"
          :disabled="!card.status"
          class="group min-w-0 rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-[rgb(var(--dh-primary-rgb)/0.35)] enabled:hover:shadow-lg last:col-span-2 lg:last:col-span-1"
          @click="openStatus(card.status)"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[rgb(var(--dh-primary-rgb)/0.1)] text-[var(--dh-primary)]">
              <component :is="card.icon" class="h-4.5 w-4.5" />
            </span>
            <span class="text-2xl font-black tabular-nums text-[var(--dh-text)]">{{ card.value }}</span>
          </div>
          <p class="mt-2 truncate text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">
            {{ card.label }}
          </p>
        </button>
      </div>

      <section
        v-if="dashboard.acceptedByMode"
        class="overflow-hidden rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)]"
      >
        <div class="flex flex-col gap-3 border-b border-[var(--dh-border)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex min-w-0 items-center gap-2">
            <BadgeCheck class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
            <div class="min-w-0">
              <h3 class="font-black text-[var(--dh-text)]">Reporte de tarifas aceptadas por modalidad</h3>
              <p class="mt-0.5 text-xs font-semibold text-[var(--dh-text-muted)]">
                Solo aceptadas por el cliente. Aéreo incluye Air y AirConsol. Aplican los filtros del dashboard.
              </p>
            </div>
          </div>
          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <DhBadge :label="`${dashboard.acceptedByClientCount} aceptadas`" variant="success" />
            <DhButton
              label="Exportar CSV"
              :icon="Download"
              variant="secondary"
              size="sm"
              :disabled="!acceptedModeRows.length"
              @click="downloadAcceptedModeReport"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2.5 p-3 md:grid-cols-3 xl:grid-cols-5">
          <article
            v-for="mode in acceptedModeCards"
            :key="mode.key"
            class="min-w-0 rounded-[18px] bg-[var(--dh-input)] p-3"
          >
            <p class="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">{{ mode.shortLabel }}</p>
            <p class="mt-1 text-xs font-bold text-[var(--dh-text)]">{{ mode.label }}</p>
            <p class="mt-3 text-2xl font-black tabular-nums text-[var(--dh-text)]">{{ mode.rateCount }}</p>
            <p class="text-[11px] font-semibold text-[var(--dh-text-muted)]">tarifas aceptadas</p>
          </article>
        </div>

        <div v-if="acceptedModeRows.length" class="overflow-x-auto border-t border-[var(--dh-border)]">
          <table class="w-full min-w-[790px] text-left text-xs">
            <thead class="bg-[var(--dh-input)] text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">
              <tr>
                <th class="px-4 py-3">Modalidad</th>
                <th class="px-4 py-3">Moneda</th>
                <th class="px-4 py-3 text-right">Aceptadas</th>
                <th class="px-4 py-3 text-right">Costo</th>
                <th class="px-4 py-3 text-right">Venta</th>
                <th class="px-4 py-3 text-right">Utilidad</th>
                <th class="px-4 py-3 text-right">Margen</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--dh-border)]">
              <tr v-for="(item, index) in acceptedModeRows" :key="`${item.shipmentMode}:${item.currencyCode}:${index}`">
                <td class="px-4 py-3 font-bold text-[var(--dh-text)]">{{ acceptedModeLabel(item.shipmentMode) }}</td>
                <td class="px-4 py-3 font-semibold text-[var(--dh-text-muted)]">{{ item.currencyName }}</td>
                <td class="px-4 py-3 text-right font-black tabular-nums text-[var(--dh-text)]">{{ item.rateCount }}</td>
                <td class="px-4 py-3 text-right tabular-nums text-[var(--dh-text)]">{{ formatMoney(item.totalCostAmount, item.currencyName) }}</td>
                <td class="px-4 py-3 text-right tabular-nums text-[var(--dh-text)]">{{ formatMoney(item.totalSaleAmount, item.currencyName) }}</td>
                <td class="px-4 py-3 text-right font-bold tabular-nums text-green-600 dark:text-green-400">{{ formatMoney(item.totalUtilityAmount, item.currencyName) }}</td>
                <td class="px-4 py-3 text-right font-bold tabular-nums text-[var(--dh-text)]">{{ acceptedModeMargin(item.totalSaleAmount, item.totalUtilityAmount) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="border-t border-[var(--dh-border)] p-5 text-center text-sm font-semibold text-[var(--dh-text-muted)]">
          No hay tarifas aceptadas dentro de los filtros seleccionados.
        </p>
      </section>

      <section class="grid gap-3 xl:grid-cols-[minmax(0,1.15fr)_minmax(420px,0.85fr)]">
        <div class="min-w-0 rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
          <div class="flex items-start gap-2">
            <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[rgb(var(--dh-primary-rgb)/0.1)] text-[var(--dh-primary)]">
              <CircleDollarSign class="h-5 w-5" />
            </span>
            <div class="min-w-0">
              <h3 class="font-black text-[var(--dh-text)]">Utilidad proyectada por moneda</h3>
              <p class="mt-0.5 text-xs font-semibold text-[var(--dh-text-muted)]">
                Abiertas, enviadas y aceptadas. Excluye no aceptadas y vencidas.
              </p>
            </div>
          </div>

          <div
            v-if="dashboard.financials.length"
            class="mt-3 grid gap-3"
            :class="dashboard.financials.length > 1 ? '2xl:grid-cols-2' : 'grid-cols-1'"
          >
            <article
              v-for="financial in dashboard.financials"
              :key="financial.currencyId"
              class="min-w-0 rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-input)] p-3.5"
            >
              <div class="flex min-w-0 items-center justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">Moneda</p>
                  <p class="mt-0.5 truncate text-lg font-black text-[var(--dh-text)]">{{ financial.currencyName }}</p>
                </div>
                <DhBadge class="shrink-0" :label="`${financial.rateCount} tarifas`" variant="neutral" />
              </div>

              <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-2">
                <div class="min-w-0 rounded-xl bg-black/[0.025] p-2.5 dark:bg-white/[0.035]">
                  <p class="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Utilidad</p>
                  <p class="mt-1 truncate text-base font-black text-green-600 dark:text-green-400">
                    {{ formatMoney(financial.totalUtilityAmount, financial.currencyName) }}
                  </p>
                </div>
                <div class="min-w-0 rounded-xl bg-black/[0.025] p-2.5 dark:bg-white/[0.035]">
                  <p class="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Margen</p>
                  <p class="mt-1 text-base font-black text-[var(--dh-text)]">{{ financial.averageMarginPercentage.toFixed(2) }}%</p>
                </div>
                <div class="min-w-0 rounded-xl bg-black/[0.025] p-2.5 dark:bg-white/[0.035]">
                  <p class="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Costo</p>
                  <p class="mt-1 truncate text-sm font-black text-[var(--dh-text)]">{{ formatMoney(financial.totalCostAmount, financial.currencyName) }}</p>
                </div>
                <div class="min-w-0 rounded-xl bg-black/[0.025] p-2.5 dark:bg-white/[0.035]">
                  <p class="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Venta</p>
                  <p class="mt-1 truncate text-sm font-black text-[var(--dh-text)]">{{ formatMoney(financial.totalSaleAmount, financial.currencyName) }}</p>
                </div>
              </div>
            </article>
          </div>

          <p
            v-else
            class="mt-3 rounded-[18px] border border-dashed border-[var(--dh-border)] p-5 text-center text-sm font-semibold text-[var(--dh-text-muted)]"
          >
            No hay tarifas dentro de los filtros seleccionados.
          </p>
        </div>

        <div class="min-w-0 rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
          <div class="flex items-center gap-2">
            <span class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[rgb(var(--dh-primary-rgb)/0.1)] text-[var(--dh-primary)]">
              <Clock3 class="h-5 w-5" />
            </span>
            <h3 class="font-black text-[var(--dh-text)]">Actividad</h3>
          </div>

          <div class="mt-3 grid grid-cols-2 gap-2">
            <div class="rounded-[18px] bg-[var(--dh-input)] p-3">
              <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Total de tarifas</p>
              <p class="mt-1.5 text-2xl font-black tabular-nums text-[var(--dh-text)]">{{ dashboard.totalRates }}</p>
            </div>
            <div class="rounded-[18px] bg-[var(--dh-input)] p-3">
              <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Abiertas</p>
              <p class="mt-1.5 text-2xl font-black tabular-nums text-yellow-600 dark:text-yellow-400">{{ dashboard.openCount }}</p>
            </div>
            <div class="rounded-[18px] bg-[var(--dh-input)] p-3">
              <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Última creación</p>
              <p class="mt-1.5 text-xs font-black leading-5 text-[var(--dh-text)]">{{ formatDateTime(dashboard.lastCreatedAtUtc) }}</p>
            </div>
            <div class="rounded-[18px] bg-[var(--dh-input)] p-3">
              <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[var(--dh-text-muted)]">Última modificación</p>
              <p class="mt-1.5 text-xs font-black leading-5 text-[var(--dh-text)]">{{ formatDateTime(dashboard.lastModifiedAtUtc) }}</p>
            </div>
          </div>
        </div>
      </section>

      <section class="overflow-hidden rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)]">
        <div class="flex items-center justify-between gap-3 border-b border-[var(--dh-border)] px-4 py-3.5">
          <div class="flex min-w-0 items-center gap-2">
            <WalletCards class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
            <div class="min-w-0">
              <h3 class="truncate font-black text-[var(--dh-text)]">Tarifas con actividad reciente</h3>
              <p class="mt-0.5 text-xs font-semibold text-[var(--dh-text-muted)]">
                Últimas tarifas creadas o modificadas.
              </p>
            </div>
          </div>
          <DhButton label="Ver todas" variant="ghost" size="sm" @click="router.push('/pricing/rates')" />
        </div>

        <div class="grid gap-2.5 p-3 lg:hidden">
          <button
            v-for="rate in dashboard.recentRates"
            :key="`mobile:${rate.id}`"
            type="button"
            class="min-w-0 rounded-[18px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-3 text-left transition active:scale-[0.995]"
            @click="openRate(rate.id)"
          >
            <div class="flex min-w-0 items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="break-all text-xs font-black text-[var(--dh-text)]">{{ rate.quoNumber || rate.rateCode }}</p>
                <p class="mt-1 truncate text-[11px] font-semibold text-[var(--dh-text-muted)]">
                  {{ rate.clientName || rate.carrierName || 'Sin cliente' }}
                </p>
              </div>
              <DhBadge class="shrink-0" :label="statusLabel(rate.status)" :variant="statusTone(rate.status)" />
            </div>

            <p class="mt-3 break-words text-sm font-black leading-5 text-[var(--dh-text)]">
              {{ rate.polName }} → {{ rate.poeName }} → {{ rate.podName }}
            </p>
            <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ rate.containerTypeName }}</p>

            <div class="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div class="rounded-xl bg-[var(--dh-input)] p-2.5">
                <p class="text-[9px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Cotizado por</p>
                <p class="mt-1 truncate font-black text-[var(--dh-text)]">{{ creatorDisplayName(rate) }}</p>
              </div>
              <div class="rounded-xl bg-[var(--dh-input)] p-2.5">
                <p class="text-[9px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Revisado por</p>
                <p class="mt-1 break-words font-black text-[var(--dh-text)]">{{ reviewerDisplayName(rate) }}</p>
              </div>
              <div class="rounded-xl bg-[var(--dh-input)] p-2.5">
                <p class="text-[9px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Última modificación por</p>
                <p class="mt-1 break-words font-black text-[var(--dh-text)]">{{ lastModifierDisplayName(rate) }}</p>
              </div>
              <div class="rounded-xl bg-[var(--dh-input)] p-2.5">
                <p class="text-[9px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Utilidad</p>
                <p class="mt-1 truncate font-black text-green-600 dark:text-green-400">
                  {{ formatMoney(rate.totalUtilityAmount, currencyDisplayValue(rate.currencyCode)) }}
                </p>
              </div>
              <div class="rounded-xl bg-[var(--dh-input)] p-2.5">
                <p class="text-[9px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Modificada</p>
                <p class="mt-1 font-semibold text-[var(--dh-text)]">{{ formatDateTime(rate.updatedAtUtc) }}</p>
              </div>
              <div class="rounded-xl bg-[var(--dh-input)] p-2.5">
                <p class="text-[9px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">Vigencia</p>
                <p class="mt-1 font-semibold text-[var(--dh-text)]">{{ formatDate(rate.validFrom) }} – {{ formatDate(rate.validTo) }}</p>
              </div>
            </div>
          </button>

          <p
            v-if="!dashboard.recentRates.length"
            class="rounded-[18px] border border-dashed border-[var(--dh-border)] p-6 text-center text-sm font-semibold text-[var(--dh-text-muted)]"
          >
            No hay tarifas para mostrar.
          </p>
        </div>

        <div class="hidden overflow-x-auto lg:block">
          <table class="w-full min-w-[1260px] table-fixed text-left text-sm">
            <colgroup>
              <col class="w-[14%]" />
              <col class="w-[23%]" />
              <col class="w-[11%]" />
              <col class="w-[13%]" />
              <col class="w-[8%]" />
              <col class="w-[16%]" />
              <col class="w-[9%]" />
              <col class="w-[6%]" />
            </colgroup>
            <thead class="bg-[var(--dh-input)] text-[10px] font-black uppercase tracking-[0.08em] text-[var(--dh-text-muted)]">
              <tr>
                <th class="px-4 py-3">Tarifa</th>
                <th class="px-4 py-3">Ruta</th>
                <th class="px-4 py-3">Cotizado por</th>
                <th class="px-4 py-3">Revisado por</th>
                <th class="px-4 py-3">Estado</th>
                <th class="px-4 py-3">Actividad</th>
                <th class="px-4 py-3">Vigencia</th>
                <th class="px-4 py-3 text-right">Utilidad</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--dh-border)]">
              <tr
                v-for="rate in dashboard.recentRates"
                :key="rate.id"
                class="cursor-pointer transition hover:bg-black/[0.025] dark:hover:bg-white/[0.035]"
                @click="openRate(rate.id)"
              >
                <td class="px-4 py-3 align-top">
                  <p class="break-all font-black text-[var(--dh-text)]">{{ rate.quoNumber || rate.rateCode }}</p>
                  <p class="mt-1 truncate text-xs font-semibold text-[var(--dh-text-muted)]">{{ rate.clientName || rate.carrierName || 'Sin cliente' }}</p>
                </td>
                <td class="px-4 py-3 align-top">
                  <p class="break-words font-semibold leading-5 text-[var(--dh-text)]">
                    {{ rate.polName }} → {{ rate.poeName }} → {{ rate.podName }}
                  </p>
                  <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ rate.containerTypeName }}</p>
                </td>
                <td class="px-4 py-3 align-top">
                  <p class="break-words font-black text-[var(--dh-text)]">{{ creatorDisplayName(rate) }}</p>
                  <p
                    v-if="creatorUserName(rate) && creatorUserName(rate).toLowerCase() !== creatorDisplayName(rate).toLowerCase()"
                    class="mt-1 truncate text-xs font-semibold text-[var(--dh-text-muted)]"
                  >
                    @{{ creatorUserName(rate) }}
                  </p>
                </td>
                <td class="px-4 py-3 align-top">
                  <p class="break-words font-black text-[var(--dh-text)]">{{ reviewerDisplayName(rate) }}</p>
                </td>
                <td class="px-4 py-3 align-top">
                  <DhBadge :label="statusLabel(rate.status)" :variant="statusTone(rate.status)" />
                </td>
                <td class="px-4 py-3 align-top text-[11px] font-semibold leading-4 text-[var(--dh-text-muted)]">
                  <p>Creada: {{ formatDateTime(rate.createdAtUtc) }}</p>
                  <p class="mt-1">Modificada: {{ formatDateTime(rate.updatedAtUtc) }}</p>
                  <p class="mt-1 break-words">Modificó: {{ lastModifierDisplayName(rate) }}</p>
                </td>
                <td class="px-4 py-3 align-top text-[11px] font-semibold leading-4 text-[var(--dh-text-muted)]">
                  {{ formatDate(rate.validFrom) }} – {{ formatDate(rate.validTo) }}
                </td>
                <td class="px-4 py-3 text-right align-top font-black text-green-600 dark:text-green-400">
                  <span class="whitespace-nowrap">{{ formatMoney(rate.totalUtilityAmount, currencyDisplayValue(rate.currencyCode)) }}</span>
                </td>
              </tr>
              <tr v-if="!dashboard.recentRates.length">
                <td colspan="8" class="px-5 py-10 text-center font-semibold text-[var(--dh-text-muted)]">
                  No hay tarifas para mostrar.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </section>
</template>

