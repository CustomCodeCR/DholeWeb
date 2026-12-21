<script setup lang="ts">
import DhDataTable from '@/shared/components/molecules/DhDataTable.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { Download, FileSpreadsheet, RefreshCcw } from 'lucide-vue-next'
import { callEndpoint } from '@/core/api/callEndpoint'
import { fetchBlobClient } from '@/core/api/fetchBlobClient'
import { unwrapListResponse } from '@/core/api/apiResponse'
import { DhButton } from '@/shared/components/atoms'
import { DhPageHeader } from '@/shared/components/organisms'
import { useToastStore } from '@/core/stores/toastStore'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'

type CommercialStatus = 'Sent' | 'AcceptedByClient' | 'RejectedByClient'
type StatusFilter = 'All' | CommercialStatus
interface Quote {
  id: string
  rateCode: string
  quoNumber?: string | null
  idtraNumber?: string | null
  clientName?: string | null
  executiveName?: string | null
  shipmentMode: string
  polName: string
  poeName: string
  podName?: string | null
  containerTypeName?: string | null
  containerQuantity: number
  currencyValue: string
  totalSaleAmount: number
  totalCostAmount: number
  totalUtilityAmount: number
  marginPercentage: number
  createdAtUtc: string
  acceptedAtUtc?: string | null
  validFrom: string
  validTo: string
  status: CommercialStatus
}

const toast = useToastStore()
const rows = ref<Quote[]>([])
const loading = ref(false)
const exporting = ref(false)
const search = ref('')
const status = ref<StatusFilter>('All')
const month = ref('')
const dateType = ref<'created' | 'approved'>('approved')
const dateFrom = ref('')
const dateTo = ref('')
const seller = ref('')
const reconcile = ref(false)
const reconciliationPeriodReady = computed(() => Boolean(dateFrom.value && dateTo.value && !invalidDateRange.value))
const invalidDateRange = computed(() => Boolean(dateFrom.value && dateTo.value && dateFrom.value > dateTo.value))
const unassignedSeller = '__unassigned__'
const labels: Record<CommercialStatus, string> = {
  Sent: 'Enviadas', AcceptedByClient: 'Aceptadas', RejectedByClient: 'No aceptadas',
}
const statuses: CommercialStatus[] = ['Sent', 'AcceptedByClient', 'RejectedByClient']

// Las ventas se atribuyen al día y mes comerciales de Costa Rica.
function businessDateKey(value?: string | null): string {
  if (!value) return ''
  const instant = new Date(value)
  if (Number.isNaN(instant.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Costa_Rica', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}
// Missing or invalid acceptance dates are explicitly unallocated, never inferred.
function outsideAcceptancePeriod(row: Quote, from: string, to: string): boolean {
  if (row.status !== 'AcceptedByClient') return false
  const key = businessDateKey(row.acceptedAtUtc)
  return !key || key < from || key > to
}
function startReconciliation() {
  clearFilters()
  const today = businessDateKey(new Date().toISOString())
  const year = Number(today.slice(0, 4))
  const currentMonth = Number(today.slice(5, 7))
  const previous = new Date(Date.UTC(year, currentMonth - 2, 1))
  const end = new Date(Date.UTC(year, currentMonth, 0))
  dateFrom.value = previous.toISOString().slice(0, 10)
  dateTo.value = end.toISOString().slice(0, 10)
  status.value = 'AcceptedByClient'
  reconcile.value = true
}
const monthOptions = computed(() =>
  [...new Set(rows.value
    .map((row) => businessDateKey(dateType.value === 'approved' ? row.acceptedAtUtc : row.createdAtUtc).slice(0, 7))
    .filter((value): value is string => Boolean(value && /^\d{4}-\d{2}$/.test(value))))]
    .sort((a, b) => b.localeCompare(a))
    .map((value) => ({
      value,
      label: new Intl.DateTimeFormat('es-CR', { month: 'long', year: 'numeric', timeZone: 'America/Costa_Rica' })
        .format(new Date(`${value}-01T12:00:00Z`)),
    })),
)
const sellerOptions = computed(() => {
  const sellers = new Map<string, string>()
  for (const row of rows.value) {
    const name = row.executiveName?.trim()
    if (name) sellers.set(name.toLocaleLowerCase('es'), name)
  }
  return [...sellers.values()].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }))
})
const hasUnassignedSeller = computed(() => rows.value.some((row) => !row.executiveName?.trim()))
const filteredWithoutStatus = computed(() => {
  if (invalidDateRange.value || (reconcile.value && !reconciliationPeriodReady.value)) return []
  const needle = search.value.trim().toLocaleLowerCase('es')
  const selectedSeller = seller.value.toLocaleLowerCase('es')
  return rows.value.filter((row) => {
    const selectedDate = businessDateKey(dateType.value === 'approved' ? row.acceptedAtUtc : row.createdAtUtc)
    if (dateType.value === 'approved' && (month.value || dateFrom.value || dateTo.value) && row.status !== 'AcceptedByClient') return false
    const matchesDate = reconcile.value
      ? outsideAcceptancePeriod(row, dateFrom.value, dateTo.value)
      : (!month.value || selectedDate.slice(0, 7) === month.value) &&
        (!dateFrom.value || Boolean(selectedDate && selectedDate >= dateFrom.value)) &&
        (!dateTo.value || Boolean(selectedDate && selectedDate <= dateTo.value))
    return (
    matchesDate &&
    (!selectedSeller ||
      (selectedSeller === unassignedSeller
        ? !row.executiveName?.trim()
        : row.executiveName?.trim().toLocaleLowerCase('es') === selectedSeller)) &&
    (!needle || [
      row.rateCode, row.quoNumber, row.idtraNumber, row.clientName, row.executiveName,
      row.polName, row.poeName, row.podName, row.containerTypeName,
    ].filter(Boolean).join(' ').toLocaleLowerCase('es').includes(needle))
    )
  })
})
const filtered = computed(() => filteredWithoutStatus.value.filter((row) =>
  status.value === 'All' || status.value === row.status,
))
const count = (state: StatusFilter) => state === 'All'
  ? filteredWithoutStatus.value.length
  : filteredWithoutStatus.value.filter((row) => row.status === state).length
const hasActiveFilters = computed(() =>
  Boolean(reconcile.value || dateType.value !== 'approved' || month.value || dateFrom.value || dateTo.value || seller.value || search.value.trim() || status.value !== 'All'),
)
function clearFilters() {
  reconcile.value = false
  dateType.value = 'approved'
  month.value = ''
  dateFrom.value = ''
  dateTo.value = ''
  seller.value = ''
  status.value = 'All'
  search.value = ''
}
// Evitar que una fecha anterior continúe filtrando al cambiar su significado.
watch(dateType, () => {
  if (reconcile.value && dateType.value === 'approved') return
  reconcile.value = false
  month.value = ''
  dateFrom.value = ''
  dateTo.value = ''
})
const filterOptions = computed(() => [
  { key: 'All' as StatusFilter, label: 'Todas', count: count('All') },
  ...statuses.map((key) => ({ key: key as StatusFilter, label: labels[key], count: count(key) })),
])
const totals = computed(() => {
  const values = new Map<string, { sale: number; utility: number; count: number }>()
  for (const row of filtered.value) {
    if (row.status !== 'AcceptedByClient') continue
    const currency = row.currencyValue?.trim().toUpperCase() || 'SIN MONEDA'
    const value = values.get(currency) ?? { sale: 0, utility: 0, count: 0 }
    value.sale += Number(row.totalSaleAmount || 0)
    value.utility += Number(row.totalUtilityAmount || 0)
    value.count += 1
    values.set(currency, value)
  }
  return [...values].sort(([a], [b]) => a.localeCompare(b))
})
const reconciliationMissingCount = computed(() => filtered.value.filter(row => !businessDateKey(row.acceptedAtUtc)).length)
function reconciliationReason(row: Quote) {
  return businessDateKey(row.acceptedAtUtc) ? 'Fuera del período' : 'Sin fecha de aceptación válida'
}
const amount = (value: number, currency: string) =>
  (currency || '—') + ' ' + Number(value || 0).toLocaleString('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function date(value?: string | null) {
  if (!value) return '—'
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.getTime()) ? value : new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium', timeZone: 'America/Costa_Rica' }).format(timestamp)
}
function reportQuery() {
  const params = new URLSearchParams()
  if (status.value !== 'All') params.set('status', status.value)
  params.set('dateType', dateType.value)
  if (month.value) params.set('month', month.value)
  if (dateFrom.value) params.set('fromDate', dateFrom.value)
  if (dateTo.value) params.set('toDate', dateTo.value)
  if (seller.value) params.set('seller', seller.value)
  if (search.value.trim()) params.set('search', search.value.trim())
  const query = params.toString()
  return query ? '?' + query : ''
}
let loadGeneration = 0
async function load() {
  const generation = ++loadGeneration
  loading.value = true
  try {
    const response = await callEndpoint<unknown>({
      method: 'GET',
      path: '/api/pricing/rates/commercial-report',
      headers: { Accept: 'application/json' },
    })
    if (generation === loadGeneration) rows.value = unwrapListResponse<Quote>(response)
  } catch (error) {
    if (generation !== loadGeneration) return
    // Preserve the last successful commercial report during transient failures.
    toast.backendError(error, 'No se pudieron consultar las cotizaciones de todos los vendedores.')
  } finally {
    if (generation === loadGeneration) loading.value = false
  }
}
// Export exactly the diagnostic rows shown, without changing the REST Excel contract.
// Protect spreadsheet applications from formula injection in text cells.
function exportReconciliationCsv() {
  const cell = (value: unknown) => {
    const raw = String(value ?? '')
    const safe = /^[\s]*[=+\-@]/.test(raw) ? "'" + raw : raw
    return '"' + safe.replace(/"/g, '""') + '"'
  }
  const data = [
    ['QUO', 'IDTRA', 'Cliente', 'Vendedor', 'Creación', 'Aceptación', 'Moneda', 'Venta', 'Utilidad', 'Motivo'],
    ...filtered.value.map(row => [
      row.quoNumber || row.rateCode, row.idtraNumber, row.clientName, row.executiveName,
      businessDateKey(row.createdAtUtc), businessDateKey(row.acceptedAtUtc), row.currencyValue,
      row.totalSaleAmount, row.totalUtilityAmount, reconciliationReason(row),
    ]),
  ]
  const blob = new Blob(['\uFEFF', data.map(row => row.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'conciliacion-cotizaciones-' + dateFrom.value + '-' + dateTo.value + '.csv'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function exportExcel() {
  if (exporting.value || invalidDateRange.value) return
  if (reconcile.value) {
    if (reconciliationPeriodReady.value) exportReconciliationCsv()
    return
  }
  exporting.value = true
  try {
    const blob = await fetchBlobClient('/api/pricing/rates/commercial-report.xlsx' + reportQuery(), {
      method: 'GET',
      headers: { Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'reporte-cotizaciones-' + new Date().toISOString().slice(0, 10) + '.xlsx'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast.success('Reporte generado', 'El Excel contiene las cotizaciones del filtro seleccionado.')
  } catch (error) {
    toast.backendError(error, 'No se pudo exportar el reporte de cotizaciones.')
  } finally {
    exporting.value = false
  }
}
useRealtimeListRefresh({ prefixes: ['/api/pricing'], refresh: load })
onMounted(load)
</script>

<template>
  <section class="min-w-0 space-y-5">
    <DhPageHeader
      title="Reporte de cotizaciones"
      subtitle="Consulta por fecha de creación o aceptación del cliente. La venta aprobada se reconoce en el mes de aceptación y los importes se separan por moneda."
      :icon="FileSpreadsheet"
      :hide-excel-export="true"
    >
      <template #actions>
        <div class="flex flex-wrap gap-2">
          <DhButton label="Actualizar" :icon="RefreshCcw" variant="secondary" :loading="loading" @click="load" />
          <DhButton :label="reconcile ? 'Exportar conciliación CSV' : 'Exportar Excel'" :icon="Download" :loading="exporting" :disabled="loading || invalidDateRange || (reconcile && !reconciliationPeriodReady)" @click="exportExcel" />
        </div>
      </template>
    </DhPageHeader>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-[var(--dh-text-muted)]">Localice ventas aceptadas fuera del período o sin fecha de aceptación registrada.</p>
      <DhButton v-if="!reconcile" label="Conciliar ventas por período" variant="secondary" :disabled="loading" @click="startReconciliation" />
      <DhButton v-else label="Volver al reporte" variant="secondary" @click="clearFilters" />
    </div>
    <div v-if="reconcile" role="status" class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 text-sm">
      <p class="font-bold">Conciliación: aceptadas fuera del período seleccionado</p>
      <p class="text-[var(--dh-text-muted)]">Seleccione las fechas inicial y final. Se incluyen aceptadas sin fecha válida; no se modifica ninguna fecha histórica.</p>
      <p v-if="reconciliationPeriodReady" class="mt-2 font-semibold">{{ filtered.length }} diferencias · {{ reconciliationMissingCount }} sin fecha válida · {{ filtered.length - reconciliationMissingCount }} de otros períodos</p>
    </div>
    <div class="grid gap-3 sm:grid-cols-4">
      <button
        v-for="item in filterOptions" :key="item.key" type="button"
        class="rounded-2xl border p-4 text-left transition hover:border-[var(--dh-primary)]"
        :class="status === item.key ? 'border-[var(--dh-primary)] bg-black/5 dark:bg-white/10' : 'border-[var(--dh-border)] bg-[var(--dh-card)]'"
        @click="status = reconcile ? 'AcceptedByClient' : item.key"
      >
        <span class="block text-xs font-bold text-[var(--dh-text-muted)]">{{ item.label }}</span>
        <span class="mt-1 block text-2xl font-black text-[var(--dh-text)]">{{ item.count }}</span>
      </button>
    </div>

    <section class="rounded-3xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <label class="flex min-w-0 flex-col gap-1 text-xs font-bold text-[var(--dh-text-muted)]">
          Buscar por fecha de
          <select
            v-model="dateType" :disabled="reconcile"
            class="w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]"
          >
            <option value="approved">Aprobación del cliente</option>
            <option value="created">Creación de cotización</option>
          </select>
        </label>
        <label class="flex min-w-0 flex-col gap-1 text-xs font-bold text-[var(--dh-text-muted)]">
          Mes
          <select
            v-model="month" :disabled="reconcile"
            class="w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]"
          >
            <option value="">Todos los meses</option>
            <option v-for="item in monthOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </label>
        <label class="flex min-w-0 flex-col gap-1 text-xs font-bold text-[var(--dh-text-muted)]">
          Fecha inicial
          <input
            v-model="dateFrom" type="date" :max="dateTo || undefined"
            class="w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]"
          />
        </label>
        <label class="flex min-w-0 flex-col gap-1 text-xs font-bold text-[var(--dh-text-muted)]">
          Fecha final
          <input
            v-model="dateTo" type="date" :min="dateFrom || undefined"
            class="w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]"
          />
        </label>
        <label class="flex min-w-0 flex-col gap-1 text-xs font-bold text-[var(--dh-text-muted)]">
          Vendedor
          <select
            v-model="seller"
            class="w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]"
          >
            <option value="">Todos los vendedores</option>
            <option v-for="name in sellerOptions" :key="name" :value="name">{{ name }}</option>
            <option v-if="hasUnassignedSeller" :value="unassignedSeller">Sin vendedor indicado</option>
          </select>
        </label>
        <label class="flex min-w-0 flex-col gap-1 text-xs font-bold text-[var(--dh-text-muted)]">
          Estado
          <select
            v-model="status" :disabled="reconcile"
            class="w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]"
          >
            <option value="All">Todos los estados</option>
            <option v-for="state in statuses" :key="state" :value="state">{{ labels[state] }}</option>
          </select>
        </label>
      </div>
      <p v-if="invalidDateRange" role="alert" class="mt-3 text-sm font-semibold text-red-600 dark:text-red-400">
        La fecha inicial no puede ser posterior a la fecha final.
      </p>
      <div class="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label class="flex min-w-0 flex-1 flex-col gap-1 text-xs font-bold text-[var(--dh-text-muted)]">
          Buscar por cotización, cliente, vendedor o ruta
          <input
            v-model="search" type="search" placeholder="Buscar cotizaciones..."
            class="w-full rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-2.5 text-sm text-[var(--dh-text)] outline-none focus:border-[var(--dh-primary)]"
          />
        </label>
        <div class="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          <button
            type="button" :disabled="!hasActiveFilters"
            class="rounded-xl border border-[var(--dh-border)] px-3 py-2.5 text-sm font-semibold text-[var(--dh-text)] transition hover:border-[var(--dh-primary)] disabled:cursor-not-allowed disabled:opacity-50"
            @click="clearFilters"
          >
            Limpiar filtros
          </button>
          <p class="whitespace-nowrap text-sm font-bold text-[var(--dh-text-muted)]">{{ filtered.length }} cotizaciones</p>
        </div>
      </div>

      <p class="mt-3 text-xs text-[var(--dh-text-muted)]">
        Para consultar la venta del mes, seleccione «Aprobación del cliente». Las cotizaciones sin aceptación no se contabilizan como venta. Las revisiones conservan la fecha original de aceptación.
      </p>
      <div v-if="totals.length" class="mt-4 flex flex-wrap gap-3">
        <div v-for="[currency, total] in totals" :key="currency" class="rounded-xl bg-black/5 px-3 py-2 dark:bg-white/5">
          <span class="block text-[10px] font-bold uppercase text-[var(--dh-text-muted)]">Venta aprobada · {{ currency }}</span>
          <span class="text-sm font-black text-[var(--dh-text)]">{{ amount(total.sale, currency) }}</span>
          <span class="block text-xs text-[var(--dh-text-muted)]">{{ total.count }} ventas · Utilidad: {{ amount(total.utility, currency) }}</span>
        </div>
      </div>

      <div class="mt-4 overflow-x-auto">
        <DhDataTable native class="w-full min-w-[1170px] text-left text-sm">
          <thead class="border-b border-[var(--dh-border)] text-xs uppercase text-[var(--dh-text-muted)]">
            <tr>
              <th class="px-3 py-3">Cotización</th>
              <th class="px-3 py-3">Cliente / Vendedor</th>
              <th class="px-3 py-3">Ruta / Equipo</th>
              <th class="px-3 py-3">Creación</th>
              <th class="px-3 py-3">Aprobación</th>
              <th class="px-3 py-3">Venta</th>
              <th class="px-3 py-3">Utilidad</th>
              <th class="px-3 py-3">Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filtered" :key="row.id" class="border-b border-[var(--dh-border)]">
              <td class="px-3 py-3">
                <strong class="block">{{ row.quoNumber || row.rateCode }}</strong>
                <span class="text-xs text-[var(--dh-text-muted)]">{{ row.idtraNumber || row.rateCode }}</span>
              </td>
              <td class="px-3 py-3">
                <span class="block font-semibold">{{ row.clientName || '—' }}</span>
                <span class="text-xs text-[var(--dh-text-muted)]">{{ row.executiveName || 'Sin vendedor indicado' }}</span>
              </td>
              <td class="px-3 py-3">
                <span class="block">{{ [row.polName, row.poeName, row.podName].filter(Boolean).join(' → ') }}</span>
                <span class="text-xs text-[var(--dh-text-muted)]">{{ row.shipmentMode }} · {{ row.containerQuantity }} × {{ row.containerTypeName }}</span>
              </td>
              <td class="px-3 py-3">{{ date(row.createdAtUtc) }}</td>
              <td class="px-3 py-3">{{ row.status === 'AcceptedByClient' ? (businessDateKey(row.acceptedAtUtc) ? date(row.acceptedAtUtc) : 'Sin fecha válida') : '—' }}<span v-if="reconcile" class="block text-xs text-[var(--dh-text-muted)]">{{ reconciliationReason(row) }}</span></td>
              <td class="px-3 py-3 font-bold">{{ amount(row.totalSaleAmount, row.currencyValue) }}</td>
              <td class="px-3 py-3">{{ amount(row.totalUtilityAmount, row.currencyValue) }}</td>
              <td class="px-3 py-3 font-bold">{{ labels[row.status] }}</td>
            </tr>
            <tr v-if="!loading && !filtered.length">
              <td colspan="8" class="px-3 py-12 text-center text-[var(--dh-text-muted)]">No hay cotizaciones para los filtros seleccionados.</td>
            </tr>
            <tr v-if="loading">
              <td colspan="8" class="px-3 py-12 text-center text-[var(--dh-text-muted)]">Cargando cotizaciones...</td>
            </tr>
          </tbody>
        </DhDataTable>
      </div>
    </section>
  </section>
</template>
