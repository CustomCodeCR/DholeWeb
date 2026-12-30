<script setup lang="ts">
import { CheckCircle, AlertCircle, AlertTriangle, Info, X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useToastStore, type ToastType } from '@/core/stores/toastStore'

const { t } = useI18n()
const toastStore = useToastStore()

function iconByType(type: ToastType) {
  if (type === 'success') return CheckCircle
  if (type === 'error') return AlertCircle
  if (type === 'warning') return AlertTriangle
  return Info
}
</script>

<template>
  <Teleport to="body">
    <div aria-live="polite" aria-relevant="additions" class="pointer-events-none fixed left-2 right-2 top-[max(0.5rem,env(safe-area-inset-top))] z-[120] flex flex-col gap-3 sm:left-auto sm:right-5 sm:top-5 sm:w-[360px]">
      <TransitionGroup name="toast">
        <article
          v-for="toast in toastStore.items"
          :key="toast.id"
          class="pointer-events-auto break-words rounded-[var(--dh-radius-lg)] border border-[var(--dh-border-strong)] border-l-4 bg-[var(--dh-card-solid)] p-4 shadow-[var(--dh-shadow-lg)]"
          :class="[
            toast.type === 'success' && 'border-l-green-500',
            toast.type === 'error' && 'border-l-red-500',
            toast.type === 'warning' && 'border-l-yellow-500',
            toast.type === 'info' && 'border-l-[var(--dh-primary)]',
          ]"
        >
          <div class="flex gap-3">
            <component
              :is="iconByType(toast.type)"
              aria-hidden="true"
              class="mt-0.5 h-5 w-5 shrink-0"
              :class="[
                toast.type === 'success' && 'text-green-700 dark:text-green-400',
                toast.type === 'error' && 'text-red-700 dark:text-red-400',
                toast.type === 'warning' && 'text-amber-700 dark:text-amber-400',
                toast.type === 'info' && 'text-[var(--dh-primary)]',
              ]"
            />

            <div class="min-w-0 flex-1">
              <h4 class="text-sm font-bold text-[var(--dh-text)]">
                {{ toast.title }}
              </h4>

              <p v-if="toast.message" class="mt-1 text-sm leading-5 text-[var(--dh-text)]">
                {{ toast.message }}
              </p>
            </div>

            <button
              type="button"
              :aria-label="t('common.close')"
              class="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl p-1 text-[var(--dh-text)] hover:bg-black/5 dark:hover:bg-white/10"
              @click="toastStore.remove(toast.id)"
            >
              <X aria-hidden="true" class="h-4 w-4" />
            </button>
          </div>
        </article>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: all 180ms ease;
}

@media (prefers-reduced-motion: reduce) {
  .toast-enter-active, .toast-leave-active { transition: none; }
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(16px) scale(0.98);
}
</style>
