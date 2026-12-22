<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RefreshCw, AlertCircle } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import DhButton from '@/shared/components/atoms/DhButton.vue'
import { useVersionUpdateNotificationStore } from '@/core/stores/versionUpdateNotificationStore'
import {
  normalizeWebBuild,
  requiresWebUpdate,
  webBuildKey,
  webUpdateUrl,
  verifyWebUpdate,
  WEB_UPDATE_QUERY,
  WEB_UPDATE_ATTEMPT,
  type WebBuildVersion,
} from '@/core/version/webBuildUpdate'

const { t } = useI18n()
const notificationSettings = useVersionUpdateNotificationStore()
const currentBuild: WebBuildVersion = {
  version: __DHOLE_WEB_VERSION__,
  commit: (import.meta.env.VITE_BUILD_SHA ?? '').slice(0, 12),
}
const availableBuild = ref<WebBuildVersion | null>(null)
const dismissedKey = ref<string | null>(null)
const visible = computed(() =>
  notificationSettings.effectiveEnabled && availableBuild.value !== null && webBuildKey(availableBuild.value) !== dismissedKey.value,
)
const dialog = ref<HTMLDialogElement | null>(null)
const confirming = ref(false)
const updating = ref(false)
const updateError = ref(false)
let navigationTimer: number | undefined
watch([dialog, visible], ([element, show]) => {
  if (!element) return
  if (show && !element.open) element.showModal()
  else if (!show && element.open) element.close()
}, { flush: 'post', immediate: true })
let pollTimer: number | undefined
let checking = false
let active = true

async function checkForUpdate() {
  if (!active || checking || updating.value || document.visibilityState === 'hidden' || !navigator.onLine) return
  checking = true
  try {
    await notificationSettings.refresh()
    if (!active || updating.value) return
    if (!notificationSettings.effectiveEnabled) {
      availableBuild.value = null
      return
    }
    const response = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    // Vite dev and misconfigured SPAs may return HTML instead of the build manifest.
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return
    const remote = normalizeWebBuild(await response.json())
    if (!active || !remote || updating.value) return
    availableBuild.value = requiresWebUpdate(currentBuild, remote) ? remote : null
  } catch {
    // An offline/transient network failure is not an update.
  } finally {
    checking = false
  }
}

function checkWhenVisible() {
  if (document.visibilityState === 'visible') void checkForUpdate()
}

async function updateNow() {
  if (updating.value || !availableBuild.value) return
  // There is no universal dirty-form registry. Require explicit consent before
  // leaving this document; the existing form guards remain active.
  if (!confirming.value) {
    confirming.value = true
    return
  }
  confirming.value = false
  updating.value = true
  updateError.value = false
  try {
    const response = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store', headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('manifest')
    const target = normalizeWebBuild(await response.json())
    if (!target || !requiresWebUpdate(currentBuild, target)) throw new Error('manifest')
    if (!active) return
    const attempt = String(Date.now())
    sessionStorage.setItem(WEB_UPDATE_ATTEMPT, JSON.stringify({ target, attempt }))
    navigationTimer = window.setTimeout(() => {
      try { sessionStorage.removeItem(WEB_UPDATE_ATTEMPT) } catch { /* Unavailable storage. */ }
      updating.value = false
      updateError.value = true
    }, 15_000)
    window.location.replace(webUpdateUrl(window.location.href, attempt))
  } catch {
    if (!active) return
    if (navigationTimer !== undefined) window.clearTimeout(navigationTimer)
    updating.value = false
    updateError.value = true
  }
}

function verifyAttempt() {
  const url = new URL(window.location.href)
  const attempt = url.searchParams.get(WEB_UPDATE_QUERY)
  if (!attempt) return
  try {
    const raw = sessionStorage.getItem(WEB_UPDATE_ATTEMPT)
    if (raw) {
      const previous = JSON.parse(raw) as { attempt?: string; target?: unknown }
      if (previous.attempt === attempt) {
        const target = normalizeWebBuild(previous.target)
        sessionStorage.removeItem(WEB_UPDATE_ATTEMPT)
        if (target && !verifyWebUpdate(target, currentBuild)) {
          availableBuild.value = target
          updateError.value = true
        }
      }
    }
  } catch { /* Storage restrictions must not prevent startup. */ }
  url.searchParams.delete(WEB_UPDATE_QUERY)
  window.history.replaceState(window.history.state, '', url)
}

function updateLater() {
  if (updating.value) return
  updateError.value = false
  confirming.value = false
  if (availableBuild.value) dismissedKey.value = webBuildKey(availableBuild.value)
}

onMounted(() => {
  active = true
  verifyAttempt()
  void checkForUpdate()
  pollTimer = window.setInterval(() => void checkForUpdate(), 60_000)
  document.addEventListener('visibilitychange', checkWhenVisible)
  window.addEventListener('focus', checkWhenVisible)
  window.addEventListener('online', checkWhenVisible)
  // Reconcile after SignalR reconnect; periodic REST polling remains the offline fallback.
  window.addEventListener('dhole:notification:realtime-connected', checkWhenVisible)
  window.addEventListener('dhole:version-update-policy:changed', checkWhenVisible)
})

onBeforeUnmount(() => {
  active = false
  if (dialog.value?.open) dialog.value.close()
  if (navigationTimer !== undefined) window.clearTimeout(navigationTimer)
  if (pollTimer !== undefined) window.clearInterval(pollTimer)
  document.removeEventListener('visibilitychange', checkWhenVisible)
  window.removeEventListener('focus', checkWhenVisible)
  window.removeEventListener('online', checkWhenVisible)
  window.removeEventListener('dhole:notification:realtime-connected', checkWhenVisible)
  window.removeEventListener('dhole:version-update-policy:changed', checkWhenVisible)
})
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="dhole-version-update-title"
      aria-describedby="dhole-version-update-description"
      class="dh-version-update fixed inset-0 m-0 h-full max-h-none w-full max-w-none items-center justify-center overflow-y-auto border-0 bg-transparent p-4"
      @cancel.prevent="updateLater"
    >
      <section
        v-if="availableBuild"
        class="dh-glass-strong w-full max-w-md rounded-[var(--dh-radius-xl)] border border-[var(--dh-border)] bg-[var(--dh-card-solid)] p-5 shadow-[var(--dh-shadow-lg)] sm:p-7"
      >
        <div class="mb-4 flex items-center gap-3">
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--dh-primary)]/10 text-[var(--dh-primary)]">
            <AlertCircle class="h-6 w-6" />
          </span>
          <h2 id="dhole-version-update-title" class="text-lg font-bold text-[var(--dh-text)]">
            {{ t('app.updateRequiredTitle') }}
          </h2>
        </div>
        <p id="dhole-version-update-description" class="text-sm leading-relaxed text-[var(--dh-text)]">
          {{ t('app.updateRequiredDescription', { version: availableBuild.version }) }}
        </p>
        <div class="my-4 grid grid-cols-2 gap-3 rounded-2xl bg-[var(--dh-input)] p-3 text-xs text-[var(--dh-text-muted)]">
          <div>{{ t('app.updateInstalled') }}<strong class="mt-1 block text-sm text-[var(--dh-text)]">v{{ currentBuild.version }}</strong></div>
          <div>{{ t('app.updateAvailable') }}<strong class="mt-1 block text-sm text-[var(--dh-text)]">v{{ availableBuild.version }}</strong></div>
        </div>
        <p class="mb-5 text-xs leading-relaxed text-[var(--dh-text-muted)]">{{ t('app.updateRequiredUnsaved') }}</p>
        <p v-if="confirming" role="status" class="mb-3 text-sm text-[var(--dh-text)]">{{ t('app.updateConfirm') }}</p>
        <p v-if="updateError" role="alert" class="mb-3 text-sm text-red-500">{{ t('app.updateFailed') }}</p>
        <div class="flex flex-wrap justify-end gap-2">
          <DhButton variant="secondary" :disabled="updating" :label="t('app.updateLater')" @click="updateLater" />
          <DhButton :icon="RefreshCw" :loading="updating" :label="t('app.updateNow')" @click="updateNow" />
        </div>
      </section>
    </dialog>
  </Teleport>
</template>

<style scoped>
.dh-version-update[open] { display: flex; }
.dh-version-update::backdrop {
  background: rgb(0 0 0 / 55%);
  -webkit-backdrop-filter: blur(var(--blur-sm));
  backdrop-filter: blur(var(--blur-sm));
}
</style>
