<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { anchoredDropdownStyle } from '@/core/utils/anchoredDropdown'
import { Anchor, Check, ChevronDown, PlaneTakeoff, Search, Truck, Warehouse, X } from 'lucide-vue-next'

interface LocationOption {
  value: string
  label: string
  searchText?: string
}

const props = withDefaults(defineProps<{
  modelValue: string
  modelValues?: string[]
  multiple?: boolean
  showChips?: boolean
  label: string
  placeholder?: string
  searchPlaceholder?: string
  options: LocationOption[]
  terminalType?: 'CY' | 'SD' | 'APT' | 'WHS'
  optional?: boolean
  error?: string
  disabled?: boolean
}>(), {
  placeholder: 'Seleccione una ubicación',
  searchPlaceholder: 'Buscar ciudad, puerto o país…',
  terminalType: 'CY',
  optional: false,
  disabled: false,
  multiple: false,
  showChips: true,
  modelValues: () => [],
})

const emit = defineEmits<{ 'update:modelValue': [value: string]; 'update:modelValues': [value: string[]]; open: [] }>()

const root = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const open = ref(false)
const menuRef = ref<HTMLDivElement | null>(null)
const menuStyle = ref<Record<string, string>>({})
function positionMenu() {
  if (!open.value || !input.value) return
  const topbar = document.querySelector('.dh-app-topbar')?.getBoundingClientRect().bottom ?? 0
  const style = anchoredDropdownStyle(input.value.getBoundingClientRect(), window.innerWidth, window.innerHeight, topbar)
  if (!style) { closeSearch(); return }
  menuStyle.value = style
}
watch(open, async visible => { if (visible) { await nextTick(); positionMenu() } })
const query = ref('')
const typing = ref(false)

const selected = computed(() => props.options.find((option) => option.value === props.modelValue) ?? null)
const multiSelected = computed(() => props.options.filter((option) => props.modelValues.includes(option.value)))
const icon = computed(() => {
  if (props.terminalType === 'WHS') return Warehouse
  if (props.terminalType === 'APT') return PlaneTakeoff
  return props.terminalType === 'SD' ? Truck : Anchor
})

function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const filteredOptions = computed(() => {
  const needle = normalize(query.value)
  if (!needle || (!typing.value && selected.value)) return props.options.slice(0, 80)
  const tokens = needle.split(' ').filter(Boolean)
  return props.options
    .filter((option) => {
      const haystack = normalize(`${option.label} ${option.searchText ?? ''}`)
      return tokens.every((token) => haystack.includes(token))
    })
    .slice(0, 80)
})

function selectedText() {
  return props.multiple ? '' : (selected.value?.label ?? '')
}

function openSearch() {
  if (props.disabled) return
  if (!open.value) {
    open.value = true
    typing.value = false
    query.value = selectedText()
    // The parent may refresh this catalog when an existing wizard is reopened.
    emit('open')
  }
  void nextTick(() => input.value?.select())
}

function handleInput(event: Event) {
  if (props.disabled) return
  typing.value = true
  query.value = (event.target as HTMLInputElement).value
  open.value = true
}

function choose(option: LocationOption) {
  if (props.disabled) return
  if (props.multiple) {
    const next = props.modelValues.includes(option.value)
      ? props.modelValues.filter((value) => value !== option.value)
      : [...props.modelValues, option.value]
    emit('update:modelValues', next)
    query.value = ''
    typing.value = true
    open.value = true
    void nextTick(() => input.value?.focus())
    return
  }
  emit('update:modelValue', option.value)
  query.value = option.label
  typing.value = false
  open.value = false
}

function clearSelection() {
  if (props.disabled) return
  emit('update:modelValue', '')
  query.value = ''
  typing.value = true
  open.value = true
  void nextTick(() => input.value?.focus())
}

function closeSearch() {
  open.value = false
  typing.value = false
  query.value = selectedText()
}

function onDocumentPointerDown(event: MouseEvent | TouchEvent) {
  const target = event.target as Node | null
  if (target && !root.value?.contains(target) && !menuRef.value?.contains(target)) closeSearch()
}

watch(selected, () => {
  if (!typing.value) query.value = selectedText()
}, { immediate: true })

watch(() => props.options, () => {
  if (!typing.value) query.value = selectedText()
})

watch(() => props.disabled, (disabled) => {
  if (disabled) closeSearch()
})

onMounted(() => {
  window.addEventListener('scroll', positionMenu, true)
  window.addEventListener('resize', positionMenu)
  document.addEventListener('mousedown', onDocumentPointerDown)
  document.addEventListener('touchstart', onDocumentPointerDown, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', positionMenu, true)
  window.removeEventListener('resize', positionMenu)
  document.removeEventListener('mousedown', onDocumentPointerDown)
  document.removeEventListener('touchstart', onDocumentPointerDown)
})
</script>

<template>
  <div ref="root" class="relative min-w-0"
    :data-dh-whs-menu-open="terminalType === 'WHS' && open && !disabled ? 'true' : undefined">
    <label class="block">
      <span class="mb-1.5 block text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
        {{ label }}<span v-if="optional" class="normal-case tracking-normal"> (opcional)</span>
      </span>
      <span class="relative block">
        <component
          :is="icon"
          class="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-[var(--dh-primary)]"
          :class="terminalType === 'APT' ? 'h-5 w-5' : 'h-4 w-4'"
        />
        <input
          ref="input"
          :value="query"
          type="search"
          autocomplete="off"
          :disabled="disabled"
          :aria-invalid="Boolean(error)"
          :class="error ? '!border-red-500 ring-2 ring-red-500/20' : ''"
          class="h-11 w-full rounded-[18px] border border-[var(--dh-border)] bg-[var(--dh-input)] pl-10 pr-24 text-sm font-semibold text-[var(--dh-text)] shadow-[var(--dh-shadow-sm)] outline-none transition dh-focus-primary disabled:cursor-not-allowed disabled:opacity-70"
          :placeholder="multiple && multiSelected.length ? `${multiSelected.length} POE seleccionados · buscar otro` : (open ? searchPlaceholder : placeholder)"
          @focus="openSearch"
          @click="openSearch"
          @input="handleInput"
          @keydown.escape.prevent="closeSearch"
          @keydown.down.prevent="open = !disabled"
        />
        <span
          v-if="!multiple && modelValue && selected"
          class="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 rounded-full border border-[var(--dh-border)] bg-[var(--dh-card)] px-2 py-0.5 text-[10px] font-black text-[var(--dh-text-muted)]"
        >
          {{ terminalType }}
        </span>
        <button
          v-if="!multiple && modelValue && !disabled"
          type="button"
          class="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-[var(--dh-text-muted)] hover:bg-[rgb(var(--dh-primary-rgb)/0.08)]"
          aria-label="Limpiar selección"
          @mousedown.prevent
          @click="clearSelection"
        >
          <X class="h-4 w-4" />
        </button>
        <ChevronDown
          v-else-if="!disabled"
          class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dh-text-muted)]"
        />
      </span>
    </label>
    <p v-if="error" role="alert" class="mt-1 text-xs font-semibold text-red-500">{{ error }}</p>

    <Teleport to="body">
    <div
      v-if="open && !disabled"
      ref="menuRef"
      :style="menuStyle"
      class="pricing-location-menu fixed z-[120] max-h-72 w-full overflow-auto rounded-[18px] border border-[var(--dh-border-strong)] p-1.5 shadow-2xl"
      @keydown.escape.stop="closeSearch"
    >
      <div v-if="filteredOptions.length" class="space-y-1">
        <button
          v-for="option in filteredOptions"
          :key="option.value"
          type="button"
          class="pricing-location-option flex min-h-11 w-full items-center gap-3 rounded-[14px] px-3 py-2 text-left transition"
          :class="(multiple ? modelValues.includes(option.value) : option.value === modelValue) ? 'pricing-location-option--selected' : ''"
          :aria-pressed="multiple ? modelValues.includes(option.value) : option.value === modelValue"
          @mousedown.prevent
          @click="choose(option)"
        >
          <component
            :is="icon"
            class="shrink-0 text-[var(--dh-primary)]"
            :class="terminalType === 'APT' ? 'h-5 w-5' : 'h-4 w-4'"
          />
          <span class="min-w-0 flex-1 truncate text-sm font-bold">{{ option.label }}</span>
          <Check v-if="multiple && modelValues.includes(option.value)" class="h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
          <span class="shrink-0 text-[10px] font-black text-[var(--dh-text-muted)]">({{ terminalType }})</span>
        </button>
      </div>
      <div v-else class="flex min-h-20 items-center justify-center gap-2 px-4 text-center text-xs font-semibold text-[var(--dh-text-muted)]">
        <Search class="h-4 w-4" /> No hay coincidencias para “{{ query }}”.
      </div>
    </div>
    </Teleport>
    <div v-if="multiple && showChips && multiSelected.length" class="mt-2 flex flex-wrap gap-1.5" aria-label="POE seleccionados">
      <button
        v-for="option in multiSelected"
        :key="option.value"
        type="button"
        class="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--dh-border)] bg-[var(--dh-card)] px-2.5 py-1 text-xs font-bold text-[var(--dh-text)]"
        :aria-label="`Quitar ${option.label} de los destinos POE`"
        @click="choose(option)"
      >
        <span class="max-w-[220px] truncate">{{ option.label }}</span>
        <X class="h-3.5 w-3.5 shrink-0" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.pricing-location-menu {
  background-color: var(--dh-card-solid, #ffffff);
  color: var(--dh-text, #030202);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.pricing-location-option {
  color: inherit;
}

.pricing-location-option:hover {
  background-color: var(--dh-card-hover, #f3f4f6);
}

.pricing-location-option--selected {
  background-color: rgb(var(--dh-primary-rgb) / 0.10);
}

:global(.dark) .pricing-location-menu {
  background-color: var(--dh-card-solid, #18181b);
  color: var(--dh-text, #ffffff);
}

:global(.dark) .pricing-location-option:hover {
  background-color: #27272a;
}

:global(.dark) .pricing-location-option--selected {
  background-color: rgb(var(--dh-primary-rgb) / 0.16);
}
</style>