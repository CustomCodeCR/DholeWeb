<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
const props = withDefaults(defineProps<{
  page: number
  pageSize: number
  total: number
  pageSizeOptions?: readonly number[]
  visibleCount?: number
}>(), { pageSize: 10, pageSizeOptions: () => [10, 25, 50] })
const emit = defineEmits<{ 'update:page': [value: number]; 'update:pageSize': [value: number] }>()
const { t, locale } = useI18n()
const sizes = computed(() => [...new Set([...props.pageSizeOptions, props.pageSize])].sort((a,b) => a-b))
const offset = computed(() => (props.page - 1) * props.pageSize)
const first = computed(() => props.total && props.visibleCount !== 0 ? Math.min(offset.value + 1, props.total) : 0)
const last = computed(() => props.visibleCount === 0 ? 0 : Math.min(offset.value + (props.visibleCount ?? props.pageSize), props.total))
function totalPages() { return Math.max(1, Math.ceil(props.total / props.pageSize)) }
function go(page: number) { if (page < 1 || page > totalPages()) return; emit('update:page', page) }
</script>

<template>
  <div class="flex min-w-0 flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4">
    <p class="text-xs font-bold text-[var(--dh-text-muted)]">{{ locale === 'en' ? 'Showing' : 'Mostrando' }} {{ first }}–{{ last }} {{ locale === 'en' ? 'of' : 'de' }} {{ t('common.recordCount', { count: total }) }}</p>
    <div class="flex w-full min-w-0 flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-start">
      <button class="inline-flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-2 hover:bg-[var(--dh-card-hover)] disabled:opacity-40 sm:min-h-9 sm:min-w-9" :aria-label="t('common.previousPage')" :disabled="page <= 1" @click="go(page - 1)"><ChevronLeft class="h-4 w-4" /></button>
      <span class="shrink-0 text-xs font-black text-[var(--dh-text-soft)]">{{ page }} / {{ totalPages() }}</span>
      <button class="inline-flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-2 hover:bg-[var(--dh-card-hover)] disabled:opacity-40 sm:min-h-9 sm:min-w-9" :aria-label="t('common.nextPage')" :disabled="page >= totalPages()" @click="go(page + 1)"><ChevronRight class="h-4 w-4" /></button>
      <select :aria-label="t('common.rowsPerPage')" :value="pageSize" class="h-11 min-w-[4.5rem] rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-2 text-base font-bold sm:h-9 sm:text-xs" @change="emit('update:pageSize', Number(($event.target as HTMLSelectElement).value))">
        <option v-for="size in sizes" :key="size" :value="size">{{ size }}</option>
      </select>
    </div>
  </div>
</template>
