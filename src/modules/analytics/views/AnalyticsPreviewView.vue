<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { BarChart3, Calculator, Database, RefreshCw } from 'lucide-vue-next'
import { useAuthStore } from '@/core/stores/authStore'
import DhPageHeader from '@/shared/components/organisms/DhPageHeader.vue'
import DhCard from '@/shared/components/molecules/DhCard.vue'
import DhButton from '@/shared/components/atoms/DhButton.vue'
import DhInput from '@/shared/components/atoms/DhInput.vue'
import DhEmptyState from '@/shared/components/atoms/DhEmptyState.vue'
import { getAnalyticsStatus, getAnalyticsDatasets, previewAnalyticsFormula, type AnalyticsStatus, type AnalyticsDataset, type FormulaResult } from '../services/analyticsApi'

const { t, locale } = useI18n()
const auth = useAuthStore()
const viewAllowed = computed(() => auth.hasScope('analytics.dashboard.view'))
const catalogAllowed = computed(() => viewAllowed.value && auth.hasScope('analytics.datasource.query'))
const formulaAllowed = computed(() => viewAllowed.value && auth.hasScope('analytics.formula.create'))
const status = ref<AnalyticsStatus | null>(null)
const datasets = ref<AnalyticsDataset[]>([])
const error = ref(false)
const catalogError = ref(false)
const busy = ref(false)
const formulaBusy = ref(false)
const formulaError = ref(false)
const expression = ref('SAFE_DIVIDE(SUM(utility_usd), SUM(sale_usd))*100')
const result = ref<FormulaResult | null>(null)
let generation = 0
let formulaGeneration = 0
async function refresh() {
  const request = ++generation
  status.value = null
  datasets.value = []
  error.value = false
  catalogError.value = false
  if (!viewAllowed.value) { busy.value = false; return }
  busy.value = true
  try {
    const response = await getAnalyticsStatus()
    if (request !== generation || !viewAllowed.value) return
    if (response.service !== 'DholeAnalyticsService') throw new Error('Unexpected service')
    status.value = response
    if (catalogAllowed.value) {
      try {
        const items = await getAnalyticsDatasets()
        if (request === generation && catalogAllowed.value) datasets.value = items
      } catch { if (request === generation) catalogError.value = true }
    }
  } catch { if (request === generation) error.value = true }
  finally { if (request === generation) busy.value = false }
}
async function calculate() {
  if (!formulaAllowed.value || !status.value || !expression.value.trim() || expression.value.length > 4096) return
  const request = ++formulaGeneration
  const submitted = expression.value
  formulaBusy.value = true
  formulaError.value = false
  result.value = null
  try {
    const response = await previewAnalyticsFormula(submitted)
    if (request === formulaGeneration && formulaAllowed.value && expression.value === submitted && response.sampleData) result.value = response
  } catch { if (request === formulaGeneration) formulaError.value = true }
  finally { if (request === formulaGeneration) formulaBusy.value = false }
}
watch([viewAllowed, catalogAllowed, formulaAllowed], () => {
  formulaGeneration++; formulaBusy.value = false; result.value = null; formulaError.value = false
  void refresh()
})
watch(expression, () => { formulaGeneration++; formulaBusy.value = false; result.value = null; formulaError.value = false })
onMounted(() => { void refresh(); window.addEventListener('focus', refresh) })
onBeforeUnmount(() => { generation++; formulaGeneration++; window.removeEventListener('focus', refresh) })
</script>

<template>
  <div class="flex min-w-0 flex-col gap-5">
    <DhPageHeader :title="t('analyticsPreview.title')" :subtitle="t('analyticsPreview.subtitle')" :icon="BarChart3" hide-excel-export>
      <template #actions>
        <DhButton :label="t('analyticsPreview.retry')" :icon="RefreshCw" variant="secondary" :loading="busy" @click="refresh" />
      </template>
    </DhPageHeader>
    <DhCard :title="t('analyticsPreview.status')" :icon="BarChart3">
      <p v-if="busy" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ t('analyticsPreview.loading') }}</p>
      <p v-else-if="error || !status" role="alert" class="text-sm text-[var(--dh-text)]">{{ t('analyticsPreview.error') }}</p>
      <div v-else class="space-y-2 text-[var(--dh-text)]">
        <p class="font-bold">{{ t('analyticsPreview.ready') }}</p>
        <p class="text-sm">{{ t('analyticsPreview.version') }} {{ status.version }}</p>
      </div>
      <p class="mt-3 text-sm text-[var(--dh-text-muted)]">{{ t('analyticsPreview.catalogNote') }}</p>
    </DhCard>
    <DhCard :title="t('analyticsPreview.catalog')" :icon="Database">
      <p v-if="!catalogAllowed" class="text-sm text-[var(--dh-text-muted)]">{{ t('analyticsPreview.noCatalog') }}</p>
      <p v-else-if="busy" role="status" class="text-sm text-[var(--dh-text-muted)]">{{ t('analyticsPreview.loading') }}</p>
      <p v-else-if="catalogError || error" role="alert" class="text-sm text-[var(--dh-text)]">{{ t('analyticsPreview.error') }}</p>
      <DhEmptyState v-else-if="!datasets.length" :title="t('analyticsPreview.catalogEmpty')" :icon="Database" />
      <div v-else class="grid gap-3 sm:grid-cols-2">
        <DhCard v-for="dataset in datasets" :key="dataset.key + ':' + dataset.schemaVersion" padding="sm" :title="locale.startsWith('es') ? dataset.nameEs : dataset.nameEn">
          <p v-for="field in dataset.fields" :key="field.key" class="break-words text-sm text-[var(--dh-text-muted)]">{{ locale.startsWith('es') ? field.nameEs : field.nameEn }}</p>
        </DhCard>
      </div>
    </DhCard>
    <DhCard :title="t('analyticsPreview.formula')" :subtitle="t('analyticsPreview.formulaNote')" :icon="Calculator">
      <p v-if="!formulaAllowed" class="text-sm text-[var(--dh-text-muted)]">{{ t('analyticsPreview.noFormula') }}</p>
      <template v-else>
        <div class="grid gap-3 sm:grid-cols-2">
          <DhCard v-for="row in [{ sale: 100, utility: 50, state: 'HOLD' }, { sale: 300, utility: 50, state: 'DONE' }]" :key="row.state" :title="t('analyticsPreview.sample')" padding="sm">
            <p class="text-sm text-[var(--dh-text)]">{{ t('analyticsPreview.sale') }}: {{ row.sale }}</p>
            <p class="text-sm text-[var(--dh-text)]">{{ t('analyticsPreview.utility') }}: {{ row.utility }}</p>
            <p class="text-sm text-[var(--dh-text-muted)]">{{ row.state }}</p>
          </DhCard>
        </div>
        <form class="mt-4 flex flex-col gap-3" @submit.prevent="calculate">
          <DhInput v-model="expression" :label="t('analyticsPreview.expression')" :error="formulaError ? t('analyticsPreview.invalid') : undefined" />
          <DhButton type="submit" :label="t('analyticsPreview.evaluate')" :loading="formulaBusy" :disabled="!status || !expression.trim() || expression.length > 4096" />
        </form>
        <DhCard v-if="result" class="mt-4" :title="t('analyticsPreview.result')" padding="sm">
          <p aria-live="polite" class="break-words text-2xl font-black text-[var(--dh-text)]">{{ result.value === null || result.value === '' ? t('analyticsPreview.emptyResult') : result.value }} {{ result.unit }}</p>
        </DhCard>
      </template>
    </DhCard>
  </div>
</template>
