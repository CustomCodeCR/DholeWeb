<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ApiError } from '@/core/api/apiErrorHandler'
import { ChevronRight } from 'lucide-vue-next'
import { DhButton, DhSkeleton } from '@/shared/components/atoms'
import { DhCard, DhDataTable, type DhTableColumn } from '@/shared/components/molecules'
import { useToastStore } from '@/core/stores/toastStore'
import { formatMoney } from '@/modules/pricing/utils/pricingFormat'
import { getQuoteFinancialDetail, type QuoteFinancialDetail, type QuoteFinancialLine } from '../services/operationsQuoteFinancialApi'
import { chargeBasisLabel, costCategoryLabel } from '../utils/costCheckPresentation'

const props = defineProps<{ caseId: string; caseVersion: number; quoteId: string; optionId: string; revision: number }>()
const toast = useToastStore()
const detail = ref<QuoteFinancialDetail>()
const loading = ref(true)
const retry = ref(0)
const error = ref('')
const commercialConditions = computed(() => detail.value?.conditions)

watch(() => [props.caseId, props.caseVersion, props.quoteId, props.optionId, props.revision, retry.value] as const,
  async ([caseId, caseVersion, quoteId, optionId, revision], _, onCleanup) => {
    const request = new AbortController()
    onCleanup(() => request.abort())
    detail.value = undefined
    loading.value = true
    error.value = ''
    try {
      const result = await getQuoteFinancialDetail(caseId, caseVersion, request.signal)
      if (request.signal.aborted) return
      if (result.caseId !== caseId || result.caseVersion !== caseVersion || result.quoteId !== quoteId || result.optionId !== optionId || result.revision !== revision)
        throw new Error('La vinculación comercial cambió.')
      detail.value = result
    } catch (cause) {
      if (request.signal.aborted) return
      const status = cause instanceof ApiError ? cause.status : undefined
      switch (status) {
        case 401:
          error.value = 'La sesión no es válida. Vuelva a iniciar sesión.'
          break
        case 403:
          error.value = 'No tiene autorización para consultar el detalle financiero de esta QUO.'
          break
        case 404:
          error.value = 'No se encontró la revisión vinculada de la QUO.'
          break
        case 409:
          error.value = 'La vinculación comercial cambió. Vuelva a abrir el trámite.'
          break
        default:
          error.value = status && status >= 500
            ? 'El servicio de detalle financiero no está disponible.'
            : 'No se pudo consultar el detalle financiero de la QUO.'
      }
      toast.error(error.value)
    } finally {
      if (!request.signal.aborted) loading.value = false
    }
  }, { immediate: true },
)

const columns: DhTableColumn<QuoteFinancialLine>[] = [
  { key: 'name', label: 'Concepto' }, { key: 'supplier', label: 'Proveedor' },
  { key: 'chargeBasis', label: 'Unidad de cobro' }, { key: 'quantity', label: 'Cantidad', align: 'right' },
  { key: 'currency', label: 'Moneda' },
  { key: 'unitCost', label: 'Unitario', group: 'Costo', align: 'right' },
  { key: 'cost', label: 'Total', group: 'Costo', align: 'right' },
  { key: 'unitSale', label: 'Unitaria', group: 'Venta', align: 'right' },
  { key: 'sale', label: 'Subtotal', group: 'Venta', align: 'right' },
  { key: 'tax', label: 'Impuestos', group: 'Venta', align: 'right' },
  { key: 'total', label: 'Total', group: 'Venta', align: 'right' },
  { key: 'utility', label: 'Utilidad', align: 'right' }, { key: 'margin', label: 'Margen', align: 'right' },
  { key: 'notes', label: 'Observaciones' },
]

const quantity = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 6 })
const percent = new Intl.NumberFormat('es-CR', { style: 'percent', maximumFractionDigits: 2 })
function categoryLabel(category: string) {
  const label = costCategoryLabel(category)
  if (category === 'PortCharge') return 'Cargos portuarios'
  return label === 'Categoría por confirmar' ? category : label
}
</script>

<template>
  <section aria-label="Detalle financiero de la QUO" :aria-busy="loading" class="space-y-3">
    <DhCard v-if="loading || !detail" title="Detalle financiero" padding="sm">
      <DhSkeleton v-if="loading" class="h-10 w-full" />
      <div v-else class="flex flex-wrap items-center justify-between gap-2">
        <p role="status" class="text-sm text-[var(--dh-text-muted)]">{{ error }}</p>
        <DhButton size="sm" variant="secondary" label="Reintentar" @click="retry++" />
      </div>
    </DhCard>
    <template v-else>
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 class="text-sm font-bold">Detalle financiero</h3>
        <p class="text-xs text-[var(--dh-text-muted)]">{{ detail.quoNumber || detail.quoteId }} · Revisión {{ detail.revision }}</p>
      </div>
      <p class="break-all text-xs text-[var(--dh-text-muted)]">Alternativa {{ detail.rateCode || detail.optionId }}</p>
      <div class="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <DhCard padding="compact">
          <p class="text-xs text-[var(--dh-text-muted)]">Costo total</p>
          <p class="text-right font-semibold tabular-nums">{{ formatMoney(detail.summary.cost, detail.summary.currency) }}</p>
        </DhCard>
        <DhCard padding="compact">
          <p class="text-xs text-[var(--dh-text-muted)]">Venta total</p>
          <p class="text-right font-semibold tabular-nums text-[var(--dh-primary)]">{{ formatMoney(detail.summary.sale, detail.summary.currency) }}</p>
          <p v-if="detail.summary.tax" class="text-right text-xs tabular-nums text-[var(--dh-text-muted)]">
            {{ formatMoney(detail.summary.total, detail.summary.currency) }} con impuestos
          </p>
        </DhCard>
        <DhCard padding="compact">
          <p class="text-xs text-[var(--dh-text-muted)]">Utilidad bruta</p>
          <p class="text-right font-bold tabular-nums">{{ formatMoney(detail.summary.utility, detail.summary.currency) }}</p>
        </DhCard>
        <DhCard padding="compact">
          <p class="text-xs text-[var(--dh-text-muted)]">Margen bruto</p>
          <p class="text-right font-bold tabular-nums">{{ percent.format(detail.marginPercentage / 100) }}</p>
        </DhCard>
      </div>

      <DhCard title="Desglose por moneda" padding="sm">
        <p v-if="detail.exchangeRate || detail.summary.tax" class="mb-2 flex flex-wrap gap-x-4 text-xs text-[var(--dh-text-muted)]">
          <span v-if="detail.exchangeRate">Tipo de cambio aplicado · {{ formatMoney(detail.exchangeRate, 'CRC') }} por USD</span>
          <span v-if="detail.summary.tax">Impuestos en {{ detail.summary.currency }} · {{ formatMoney(detail.summary.tax, detail.summary.currency) }}</span>
        </p>
        <DhDataTable compact :row-clickable="false" row-key="currency" :rows="detail.currencies"
          :columns="[
            { key: 'currency', label: 'Moneda' }, { key: 'cost', label: 'Costo', align: 'right' },
            { key: 'sale', label: 'Venta sin impuestos', align: 'right' }, { key: 'tax', label: 'Impuestos', align: 'right' },
            { key: 'total', label: 'Venta total', align: 'right' }, { key: 'utility', label: 'Utilidad', align: 'right' },
          ]">
          <template #cell-cost="{ row }">{{ formatMoney(row.cost, row.currency) }}</template>
          <template #cell-sale="{ row }">{{ formatMoney(row.sale, row.currency) }}</template>
          <template #cell-tax="{ row }">{{ formatMoney(row.tax, row.currency) }}</template>
          <template #cell-total="{ row }"><strong class="text-[var(--dh-primary)]">{{ formatMoney(row.total, row.currency) }}</strong></template>
          <template #cell-utility="{ row }"><strong>{{ formatMoney(row.utility, row.currency) }}</strong></template>
        </DhDataTable>
      </DhCard>

      <DhCard title="Rubros cotizados" padding="sm">
        <p v-if="!detail.categories.length" class="text-sm text-[var(--dh-text-muted)]">La cotización no contiene rubros.</p>
        <details v-for="category in detail.categories" :key="category.category"
          class="group mb-2 rounded-lg border border-[var(--dh-border)] last:mb-0">
          <summary class="flex cursor-pointer list-none flex-wrap items-baseline gap-x-4 gap-y-2 rounded-lg p-3 text-sm focus-visible:outline focus-visible:outline-[var(--dh-primary)]">
            <span class="flex items-center gap-2 font-semibold">
              <ChevronRight :size="16" aria-hidden="true" class="shrink-0 group-open:rotate-90" />
              {{ categoryLabel(category.category) }}
            </span>
            <span v-for="total in category.totals" :key="total.currency"
              class="ml-auto flex flex-wrap justify-end gap-x-3 gap-y-1 text-right text-xs tabular-nums">
              <span>Costo {{ formatMoney(total.cost, total.currency) }}</span>
              <span class="font-semibold text-[var(--dh-primary)]">Venta {{ formatMoney(total.total, total.currency) }}</span>
              <span class="font-semibold">Utilidad {{ formatMoney(total.utility, total.currency) }}</span>
              <span v-if="total.tax">Impuestos {{ formatMoney(total.tax, total.currency) }}</span>
            </span>
          </summary>
          <DhDataTable compact :row-clickable="false" :sticky-actions="false" table-min-width="78rem"
            :columns="columns" :rows="category.lines">
            <template #cell-supplier="{ row }">{{ row.supplier || '—' }}</template>
            <template #cell-chargeBasis="{ row }">{{ chargeBasisLabel(row.chargeBasis) === 'Unidad por confirmar' ? row.chargeBasis : chargeBasisLabel(row.chargeBasis) }}</template>
            <template #cell-quantity="{ row }">{{ quantity.format(row.quantity) }}</template>
            <template #cell-currency="{ row }">{{ row.totals.currency }}</template>
            <template #cell-unitCost="{ row }">{{ formatMoney(row.unitCost, row.totals.currency) }}</template>
            <template #cell-cost="{ row }">{{ formatMoney(row.totals.cost, row.totals.currency) }}</template>
            <template #cell-unitSale="{ row }">{{ formatMoney(row.unitSale, row.totals.currency) }}</template>
            <template #cell-sale="{ row }">{{ formatMoney(row.totals.sale, row.totals.currency) }}</template>
            <template #cell-tax="{ row }">{{ formatMoney(row.totals.tax, row.totals.currency) }}</template>
            <template #cell-total="{ row }"><strong class="text-[var(--dh-primary)]">{{ formatMoney(row.totals.total, row.totals.currency) }}</strong></template>
            <template #cell-utility="{ row }"><strong>{{ formatMoney(row.totals.utility, row.totals.currency) }}</strong></template>
            <template #cell-margin="{ row }">{{ percent.format(row.totals.margin / 100) }}</template>
            <template #cell-notes="{ row }"><span class="whitespace-pre-line">{{ row.notes || '—' }}</span></template>
          </DhDataTable>
        </details>
      </DhCard>
      <DhCard v-if="commercialConditions && (commercialConditions.includes || commercialConditions.excludes || commercialConditions.subjectTo)" title="Condiciones de la QUO aceptada" padding="sm" class="min-w-0">
        <div class="grid gap-3 lg:grid-cols-3">
          <DhCard v-for="term in [{ label: 'Incluye', value: commercialConditions.includes }, { label: 'No incluye', value: commercialConditions.excludes }, { label: 'Sujeto a', value: commercialConditions.subjectTo }].filter(term => term.value)" :key="term.label" :title="term.label" padding="compact" class="min-w-0">
            <p class="whitespace-pre-wrap break-words text-sm">{{ term.value }}</p>
          </DhCard>
        </div>
      </DhCard>
    </template>
  </section>
</template>
