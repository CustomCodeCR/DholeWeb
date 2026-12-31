<script setup lang="ts">
import { computed, onBeforeUnmount, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckCircle, AlertCircle, AlertTriangle, Info, LoaderCircle, X } from 'lucide-vue-next'
import { useToastStore } from '@/core/stores/toastStore'

const toastStore = useToastStore()
const { t } = useI18n()
const visible = computed(() => toastStore.items.filter(item => item.visible))
const icons = { success: CheckCircle, error: AlertCircle, warning: AlertTriangle, info: Info, loading: LoaderCircle }
const paused = reactive(new Set<string>())
const hovered = new Set<string>()
const focused = new Set<string>()

function interact(id: string, source: Set<string>, active: boolean) {
  if (active) source.add(id)
  else source.delete(id)
  if (hovered.has(id) || focused.has(id)) {
    paused.add(id)
    toastStore.pause(id)
  } else {
    paused.delete(id)
    toastStore.resume(id)
  }
}

function release(id: string) {
  hovered.delete(id)
  focused.delete(id)
  paused.delete(id)
}

onBeforeUnmount(() => toastStore.clear())
</script>

<template>
  <Teleport to="body">
    <div class="sr-only" aria-live="polite" aria-relevant="additions text">
      <p v-for="item in visible.filter(item => item.type !== 'error')" :key="item.id">{{ item.title }} {{ item.message }}</p>
    </div>
    <div class="sr-only" aria-live="assertive" aria-relevant="additions text">
      <p v-for="item in visible.filter(item => item.type === 'error')" :key="item.id">{{ item.title }} {{ item.message }}</p>
    </div>
    <TransitionGroup tag="div" name="toast" class="dh-toast-stack">
      <article
        v-for="item in visible"
        :key="item.id"
        class="dh-toast"
        :data-variant="item.type"
        @pointerenter="event => event.pointerType !== 'touch' && interact(item.id, hovered, true)"
        @pointerleave="interact(item.id, hovered, false)"
        @focusin="interact(item.id, focused, true)"
        @focusout="event => !(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null) && interact(item.id, focused, false)"
        @vue:unmounted="release(item.id)"
      >
        <component :is="icons[item.type]" class="dh-toast-icon" aria-hidden="true" />
        <div class="dh-toast-copy">
          <p class="dh-toast-title">{{ item.title }}</p>
          <p v-if="item.message" class="dh-toast-message">{{ item.message }}</p>
          <button v-if="item.action" class="dh-toast-action" type="button" @click="toastStore.runAction(item)">
            {{ item.action.label }}
          </button>
          <details v-if="item.traceId" class="dh-toast-trace">
            <summary>{{ t('toast.technicalDetails') }}</summary>
            <code tabindex="0">{{ item.traceId }}</code>
          </details>
        </div>
        <button class="dh-toast-close" :aria-label="t('toast.close')" type="button" @click="toastStore.dismiss(item.id)">
          <X :size="16" aria-hidden="true" />
        </button>
        <div
          v-if="item.duration > 0"
          :key="item.revision"
          class="dh-toast-duration"
          :class="{ 'is-paused': paused.has(item.id) }"
          :style="{ animationDuration: item.duration + 'ms' }"
          aria-hidden="true"
        />
      </article>
    </TransitionGroup>
  </Teleport>
</template>

<style scoped>
.dh-toast-stack {
  position: fixed;
  z-index: 10000;
  inset-block-start: max(1rem, env(safe-area-inset-top));
  inset-inline-end: max(1rem, env(safe-area-inset-right));
  width: min(24rem, calc(100% - 2rem));
  display: grid;
  gap: .5rem;
  max-block-size: calc(100dvh - 2rem);
  overflow-y: auto;
  pointer-events: none;
}

.dh-toast {
  --toast-accent: var(--dh-feedback-info);
  position: relative;
  display: grid;
  grid-template-columns: 1.25rem minmax(0, 1fr) 2rem;
  align-items: start;
  gap: .625rem;
  overflow: hidden;
  padding: .75rem .625rem .75rem .875rem;
  border: 1px solid var(--dh-border-strong);
  border-radius: var(--dh-radius-sm);
  background: var(--dh-card-solid);
  box-shadow: var(--dh-shadow-sm);
  color: var(--dh-text);
  pointer-events: auto;
}

.dh-toast[data-variant='success'] { --toast-accent: var(--dh-feedback-success); }
.dh-toast[data-variant='error'] { --toast-accent: var(--dh-feedback-error); }
.dh-toast[data-variant='warning'] { --toast-accent: var(--dh-feedback-warning); }

.dh-toast-icon { width: 1.125rem; height: 1.125rem; margin-block-start: .25rem; color: var(--toast-accent); }
.dh-toast[data-variant='loading'] .dh-toast-icon { animation: toast-spin 1s linear infinite; }
.dh-toast-copy { min-width: 0; overflow-wrap: anywhere; }
.dh-toast-title { margin: .125rem 0 0; font-size: .875rem; font-weight: 650; line-height: 1.35; }
.dh-toast-message, .dh-toast-trace { margin: .25rem 0 0; color: var(--dh-text-soft); font-size: .8125rem; line-height: 1.4; white-space: pre-line; }

.dh-toast-close {
  display: grid;
  width: 2rem;
  height: 2rem;
  margin-block-start: -.25rem;
  place-items: center;
  border-radius: .5rem;
  color: var(--dh-text-soft);
  cursor: pointer;
}

.dh-toast-action {
  margin-block-start: .375rem;
  min-height: 1.75rem;
  color: var(--dh-text);
  font-size: .8125rem;
  font-weight: 650;
  text-decoration: underline;
  text-underline-offset: .18em;
  cursor: pointer;
}

.dh-toast-trace summary { cursor: pointer; }
.dh-toast-trace code { user-select: all; }
.dh-toast-close:hover { background: var(--dh-border); color: var(--dh-text); }
.dh-toast-action:hover { color: var(--toast-accent); }
.dh-toast :focus-visible { outline: 2px solid var(--toast-accent); outline-offset: 2px; }

.dh-toast-duration {
  position: absolute;
  inset: auto 0 0;
  height: 2px;
  opacity: .45;
  background: var(--toast-accent);
  transform-origin: left;
  animation: toast-duration linear forwards;
}

.dh-toast-duration.is-paused { animation-play-state: paused; }
.toast-enter-active, .toast-leave-active { transition: opacity 160ms ease, transform 160ms ease; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(-.375rem); }
.toast-leave-active { pointer-events: none; }

@keyframes toast-duration { to { transform: scaleX(0); } }
@keyframes toast-spin { to { transform: rotate(360deg); } }

@media (max-width: 40rem) {
  .dh-toast-stack {
    inset-block-start: max(.5rem, env(safe-area-inset-top));
    inset-inline: max(.5rem, env(safe-area-inset-left)) max(.5rem, env(safe-area-inset-right));
    width: auto;
  }
}

@media (max-height: 32rem) {
  .dh-toast-stack {
    inset-inline-start: auto;
    width: min(23rem, calc(100% - 1rem));
    max-block-size: 40dvh;
  }
}

@media (prefers-reduced-motion: reduce) {
  .toast-enter-active, .toast-leave-active { transition: none; }
  .dh-toast[data-variant='loading'] .dh-toast-icon { animation: none; }
  .dh-toast-duration { display: none; }
}
</style>
