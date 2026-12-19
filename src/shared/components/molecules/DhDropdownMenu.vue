<script setup lang="ts">
import type { Component } from 'vue'
import { ref, onMounted, onBeforeUnmount } from 'vue'

export interface DhDropdownItem {
  label: string
  icon?: Component
  danger?: boolean
  disabled?: boolean
  action: string
}

const props = defineProps<{
  items: DhDropdownItem[]
  portaled?: boolean
}>()

const emit = defineEmits<{
  select: [action: string]
}>()

const open = ref(false)
const anchor = ref<HTMLElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const position = ref<Record<string,string>>({})
function toggle() {
  if (!props.items.length) return
  if (open.value) { open.value = false; return }
  if (props.portaled && anchor.value) {
    const rect = anchor.value.getBoundingClientRect()
    const width = Math.min(224, window.innerWidth - 24)
    const below = window.innerHeight - rect.bottom - 12
    const above = rect.top - 12
    const up = below < 224 && above > below
    position.value = { width: width + 'px', left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)) + 'px', maxHeight: Math.max(48, Math.min(384, up ? above : below)) + 'px', ...(up ? { bottom: (window.innerHeight - rect.top + 4) + 'px' } : { top: (rect.bottom + 4) + 'px' }) }
  }
  open.value = true
}
function outside(event: PointerEvent) {
  if (props.portaled && event.target instanceof Node && !anchor.value?.contains(event.target) && !menu.value?.contains(event.target)) open.value = false
}
function onScroll(event: Event) { if (props.portaled && (!(event.target instanceof Node) || !menu.value?.contains(event.target))) open.value = false }
function close() { if (props.portaled) open.value = false }
function escape(event: KeyboardEvent) { if (event.key === 'Escape') close() }
onMounted(() => { if (props.portaled) { document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape); window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', close) } })
onBeforeUnmount(() => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', close) })

function select(item: DhDropdownItem) {
  if (item.disabled) return
  emit('select', item.action)
  open.value = false
}
</script>

<template>
  <div ref="anchor" class="relative inline-flex min-w-0">
    <div class="min-w-0" @click="toggle">
      <slot />
    </div>

    <Teleport to="body" :disabled="!portaled">
    <Transition name="dropdown">
      <div
        v-if="open" ref="menu"
        class="dh-glass-strong dh-scrollbar overflow-y-auto overscroll-contain rounded-2xl p-2"
        :class="portaled ? 'fixed z-[100]' : 'absolute right-0 top-full z-40 mt-2 max-h-[min(70dvh,24rem)] w-56 max-w-[calc(100vw-1rem)]'"
        :style="portaled ? position : undefined"
      >
        <button
          v-for="item in items"
          :key="item.action"
          type="button"
          :disabled="item.disabled"
          class="flex w-full min-w-0 items-start gap-2 rounded-xl px-3 py-2 text-left text-sm transition disabled:opacity-40"
          :class="[
            item.danger
              ? 'text-red-500 hover:bg-red-500/10'
              : 'text-[var(--dh-text-soft)] hover:bg-black/5 dark:hover:bg-white/10',
          ]"
          @click="select(item)"
        >
          <component :is="item.icon" v-if="item.icon" class="mt-0.5 h-4 w-4 shrink-0" />
          <span class="min-w-0 break-words">{{ item.label }}</span>
        </button>
      </div>
    </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.dropdown-enter-active,
.dropdown-leave-active {
  transition: all 160ms ease;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}
</style>
