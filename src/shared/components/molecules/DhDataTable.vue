<script setup lang="ts" generic="T extends object">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import DhSkeleton from '../atoms/DhSkeleton.vue'

export interface DhTableColumn<T> {
  key: keyof T | string
  label: string
  width?: string
  sort?: 'ascending' | 'descending' | 'none'
  align?: 'left' | 'center' | 'right'
  /** Consecutive fields with the same group label share one visual column. */
  group?: string
}

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  columns?: DhTableColumn<T>[]
  rows?: T[]
  /** Matrix preserves editors, spanning cells, dynamic columns and print contracts. */
  layout?: 'records' | 'matrix' | 'print'
  compact?: boolean
  loading?: boolean
  emptyText?: string
  rowKey?: keyof T | ((row: T, index: number) => string | number)
  rowClass?: (row: T, index: number) => string | undefined
  rowClickable?: boolean
  rowExpanded?: (row: T, index: number) => boolean
  matrixStack?: boolean
  selectable?: boolean
  /** Wide records scroll as a unit with space reserved for each field. */
  stickyActions?: boolean
  tableMinWidth?: string
}>(), { columns: () => [], rows: () => [], layout: 'records', rowClickable: true, stickyActions: true })

const emit = defineEmits<{ rowClick: [row: T]; sort: [key: string] }>()
const { t } = useI18n()

const groups = computed(() => {
  const result: { key: string; label: string; columns: DhTableColumn<T>[] }[] = []
  for (const column of props.columns) {
    const previous = result.at(-1)
    if (column.group && previous?.columns[0]?.group === column.group && !isStickyActionColumn(column.key)) {
      previous.columns.push(column)
    } else {
      result.push({ key: String(column.key), label: column.group || column.label, columns: [column] })
    }
  }
  return result
})

function rowIdentity(row: T, index: number): string | number {
  const custom = typeof props.rowKey === 'function' ? props.rowKey(row, index) : props.rowKey ? row[props.rowKey] : (row as Record<string, unknown>).id
  return typeof custom === 'string' || typeof custom === 'number' ? custom : JSON.stringify(row)
}

function valueOf(row: T, key: keyof T | string): unknown {
  return row[key as keyof T]
}

function isStickyActionColumn(key: keyof T | string): boolean {
  const value = String(key).toLowerCase()
  return value === 'actions' || value === '__actions'
}

function onRowClick(event: MouseEvent, row: T) {
  const target = event.target
  const currentTarget = event.currentTarget

  if (target instanceof Element && currentTarget instanceof Element) {
    const interactive = target.closest(
      'button, a, input, select, textarea, [role="button"], [role="link"], summary, details, [contenteditable="true"], [data-row-action]',
    )

    if (interactive && interactive !== currentTarget) return
  }

  if (props.rowClickable) emit('rowClick', row)
}

function onCardKeydown(event: KeyboardEvent, row: T) {
  if (event.target !== event.currentTarget) return
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  if (props.rowClickable) emit('rowClick', row)
}
</script>

<template>
  <!-- Matrices retain one semantic DOM for editable inputs, spanning cells and dynamic columns. -->
  <table v-if="layout !== 'records'" :class="layout === 'matrix' ? ['dh-matrix-table w-full text-left text-sm', matrixStack && 'dh-matrix-stack'] : ''" v-bind="$attrs"><slot /></table>
  <div v-else class="min-w-0" v-bind="$attrs">
    <!-- Mobile: every generic table becomes a readable record card. This keeps
         the complete data set visible without forcing a 700+ px horizontal table. -->
    <div class="dh-data-table-mobile grid gap-3">
      <div v-if="selectable && $slots['header-selection']" class="flex items-center gap-2 px-2 py-1">
        <slot name="header-selection" />
      </div>
      <div
        v-if="loading"
        class="rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-10 text-center text-sm font-semibold text-[var(--dh-text-muted)] shadow-[var(--dh-shadow-sm)]"
      >
        <template v-if="!stickyActions">
          <span class="sr-only" role="status">{{ t('common.loading') }}</span>
          <DhSkeleton height="1rem" width="66%" />
          <DhSkeleton class="mt-3" height="1rem" width="90%" />
        </template>
        <template v-else>{{ t('common.loading') }}</template>
      </div>

      <div
        v-else-if="rows.length === 0"
        class="rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-10 text-center text-sm font-semibold text-[var(--dh-text-muted)] shadow-[var(--dh-shadow-sm)]"
      >
        {{ emptyText ?? t('common.noData') }}
      </div>

      <template v-else>
        <article
          v-for="(row, rowIndex) in rows"
          :key="rowIdentity(row, rowIndex)"
           :role="rowClickable ? 'button' : undefined"
          :tabindex="rowClickable ? 0 : undefined"
          :class="rowClass?.(row, rowIndex)"
          class="min-w-0 touch-manipulation overflow-hidden rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 shadow-[var(--dh-shadow-sm)] transition active:scale-[0.995]"
          @click="onRowClick($event, row)"
          @keydown="onCardKeydown($event, row)"
        >
          <dl class="grid min-w-0 gap-3">
            <div
              v-for="column in columns"
              :key="String(column.key)"
              class="grid min-w-0 gap-1 border-b border-[var(--dh-border)] pb-3 last:border-b-0 last:pb-0"
              :class="isStickyActionColumn(column.key) && 'pt-1'"
            >
              <dt class="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
                {{ column.label }}
              </dt>
              <dd
                class="min-w-0 break-words text-sm font-semibold text-[var(--dh-text-soft)] [overflow-wrap:anywhere]"
                :class="[
                  column.align === 'center' && 'text-center',
                  column.align === 'right' && 'text-right',
                ]"
              >
                <slot :name="`cell-${String(column.key)}`" :row="row" :index="rowIndex" :value="valueOf(row, column.key)">
                  {{ valueOf(row, column.key) }}
                </slot>
              </dd>
            </div>
          </dl>
          <div v-if="rowExpanded?.(row, rowIndex) && $slots['row-details']" class="mt-3 border-t border-[var(--dh-border)] pt-3" data-row-action><slot name="row-details" :row="row" :index="rowIndex" /></div>
        </article>
      </template>
    </div>

    <!-- Tablet/desktop: preserve the dense table experience with contained
         horizontal scrolling for genuinely wide operational datasets. -->
    <div
      class="dh-data-table-desktop dh-scrollbar max-w-full overflow-x-auto rounded-[28px] border border-[var(--dh-border)] sm:block"
      :class="[!stickyActions && 'dh-record-table-scroll', compact ? '' : 'bg-[var(--dh-card)] shadow-[var(--dh-shadow-sm)] backdrop-blur-xl']"
    >
      <table class="w-full border-collapse text-left text-sm" :style="{ minWidth: tableMinWidth }">
        <thead class="bg-black/[0.035] text-xs text-[var(--dh-text-muted)] dark:bg-white/[0.05]">
          <tr>
            <th
              v-for="group in groups"
              :key="group.key"
              scope="col"
              :data-dh-action="isStickyActionColumn(group.key) ? '' : undefined"
              class="font-black uppercase tracking-[0.1em]"
              :aria-sort="group.columns.length === 1 ? group.columns[0]?.sort : undefined"
              :style="{ width: !stickyActions || group.columns.length === 1 ? group.columns[0]?.width : undefined,
                minWidth: !stickyActions ? group.columns[0]?.width : undefined }"
              :class="[
                compact ? 'px-3 py-3' : 'px-4 py-3 md:px-5 md:py-4 md:tracking-[0.12em]',
                group.columns[0]?.align === 'center' && 'text-center',
                group.columns[0]?.align === 'right' && 'text-right',
                stickyActions && isStickyActionColumn(group.key) &&
                  'sticky right-0 z-20 border-l border-[var(--dh-border)] bg-[var(--dh-card)] shadow-[-10px_0_18px_-18px_rgba(0,0,0,0.45)]',
              ]"
            >
              <template v-if="$slots[`header-${group.key}`]"><slot :name="`header-${group.key}`" /></template>
              <template v-else-if="group.columns.length === 1 && group.columns[0]?.sort">
                <button type="button" class="inline-flex items-center gap-1 text-left dh-focus-primary" @click="emit('sort', group.key)">
                  {{ group.label }} <span aria-hidden="true">{{ group.columns[0].sort === 'ascending' ? '↑' : group.columns[0].sort === 'descending' ? '↓' : '↕' }}</span>
                </button>
              </template>
              <template v-else>
                {{ group.label }}
                <div v-if="group.columns.some(column => column.sort)" class="mt-1 flex flex-wrap gap-2 normal-case tracking-normal">
                  <template v-for="column in group.columns" :key="String(column.key)">
                    <button v-if="column.sort" type="button" class="text-left dh-focus-primary" @click="emit('sort', String(column.key))">
                      {{ column.label }} <span aria-hidden="true">{{ column.sort === 'ascending' ? '↑' : column.sort === 'descending' ? '↓' : '↕' }}</span>
                    </button>
                  </template>
                </div>
              </template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading">
            <td :colspan="groups.length" class="px-5 py-12 text-center font-semibold text-[var(--dh-text-muted)]">
              <template v-if="!stickyActions">
                <span class="sr-only" role="status">{{ t('common.loading') }}</span>
                <DhSkeleton height="1rem" width="75%" />
                <DhSkeleton class="mt-3" height="1rem" width="95%" />
              </template>
              <template v-else>{{ t('common.loading') }}</template>
            </td>
          </tr>
          <tr v-else-if="rows.length === 0">
            <td :colspan="groups.length" class="px-5 py-12 text-center font-semibold text-[var(--dh-text-muted)]">
              {{ emptyText ?? t('common.noData') }}
            </td>
          </tr>
          <template v-else>
            <template v-for="(row, rowIndex) in rows" :key="rowIdentity(row, rowIndex)">
            <tr
              class="border-t border-[var(--dh-border)] transition hover:bg-[var(--dh-card-hover)]"
              :class="[rowClickable && 'cursor-pointer', rowClass?.(row, rowIndex)]"
              @click="onRowClick($event, row)"
            >
              <td
                v-for="group in groups"
                :key="group.key"
                :data-dh-action="isStickyActionColumn(group.key) ? '' : undefined"
                class="min-w-0 align-top break-words text-[var(--dh-text-soft)] [overflow-wrap:anywhere]"
                :class="[
                  compact ? 'px-3 py-3' : 'px-4 py-3 md:px-5 md:py-4',
                  group.columns[0]?.align === 'center' && 'text-center',
                  group.columns[0]?.align === 'right' && 'text-right',
                  stickyActions && isStickyActionColumn(group.key) &&
                    'sticky right-0 z-10 border-l border-[var(--dh-border)] bg-[var(--dh-card)] shadow-[-10px_0_18px_-18px_rgba(0,0,0,0.45)]',
                ]"
              >
                <div v-for="(column, fieldIndex) in group.columns" :key="String(column.key)"
                  :class="group.columns.length > 1 && (fieldIndex === 0 ? 'font-bold text-[var(--dh-text)]' : 'mt-1 text-xs text-[var(--dh-text-muted)]')">
                  <span v-if="group.columns.length > 1 && fieldIndex > 0" class="mr-1 font-semibold">{{ column.label }}:</span>
                  <slot :name="`cell-${String(column.key)}`" :row="row" :index="rowIndex" :value="valueOf(row, column.key)">
                    {{ valueOf(row, column.key) }}
                  </slot>
                </div>
              </td>
            </tr>
            <tr v-if="rowExpanded?.(row, rowIndex) && $slots['row-details']" class="border-t border-[var(--dh-border)] bg-[var(--dh-input)]">
              <td :colspan="groups.length" class="p-4"><slot name="row-details" :row="row" :index="rowIndex" /></td>
            </tr>
            </template>
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>


<style scoped>
/* Specialised tables keep their existing semantic rows and local editing controls. */
.dh-matrix-table { border-collapse: collapse; color: var(--dh-text-soft); table-layout: auto; }
.dh-matrix-table :deep(thead) { background: var(--dh-input); color: var(--dh-text-muted); }
.dh-matrix-table :deep(th) { font-weight: 700; }
.dh-matrix-table :deep(th), .dh-matrix-table :deep(td) { vertical-align: top; overflow-wrap: anywhere; }
.dh-matrix-table :deep(input), .dh-matrix-table :deep(select) { max-width: 100%; }
.dh-matrix-table :deep(tbody tr) { border-top: 1px solid var(--dh-border); }
.dh-matrix-table :deep(tbody tr:hover) { background: var(--dh-card-hover); }

.dh-data-table-mobile {
  display: none;
}

.dh-data-table-desktop {
  display: block;
  /* Keep wide tables horizontally contained without trapping the page's vertical wheel scroll. */
  overscroll-behavior-x: contain;
  overscroll-behavior-y: auto;
}

.dh-record-table-scroll th, .dh-record-table-scroll td {
  min-inline-size: 7rem;
  overflow-wrap: break-word;
}

.dh-record-table-scroll [data-dh-action] {
  inline-size: 1%;
  min-inline-size: max-content;
  white-space: nowrap;
}

@media (max-width: 639px) {
  /* Matrix editors have one input per field (no hidden duplicate form). Stacking
     is only enabled for explicitly labelled rectangular rows. */
  .dh-matrix-table.dh-matrix-stack { display: block; min-width: 0 !important; }
  .dh-matrix-stack :deep(thead) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .dh-matrix-stack :deep(tbody), .dh-matrix-stack :deep(tfoot) { display: block; }
  .dh-matrix-stack :deep(tbody tr), .dh-matrix-stack :deep(tfoot tr) { display: grid; padding: 0.75rem; gap: 0.5rem; }
  .dh-matrix-stack :deep(td[data-dh-label]), .dh-matrix-stack :deep(th[data-dh-label]) {
    display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1.2fr);
    gap: 0.5rem; align-items: center; min-width: 0; text-align: start; padding: 0.25rem 0;
  }
  .dh-matrix-stack :deep([data-dh-label]::before) { content: attr(data-dh-label); font-size: 0.75rem; font-weight: 700; color: var(--dh-text-muted); }
  .dh-matrix-stack :deep([data-dh-label] > *) { min-width: 0; }

  .dh-data-table-mobile {
    display: grid;
  }

  .dh-data-table-desktop {
    display: none;
  }
}
</style>
