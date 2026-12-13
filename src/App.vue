<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { RouterView, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import DhToastContainer from '@/shared/components/containers/DhToastContainer.vue'
import DholeVersionUpdateDialog from '@/shared/components/containers/DholeVersionUpdateDialog.vue'
import DhModalContainer from '@/shared/components/containers/DhModalContainer.vue'
import DhDrawerContainer from '@/shared/components/containers/DhDrawerContainer.vue'
import CrmDraftRecoveryModal from '@/modules/crm/components/CrmDraftRecoveryModal.vue'
import AiAssistantFloatingButton from '@/modules/ai/components/AiAssistantFloatingButton.vue'
import DhMascot from '@/shared/components/atoms/DhMascot.vue'
import { useAvatarMascotStore } from '@/core/stores/avatarMascotStore'
import { useAuthStore } from '@/core/stores/authStore'
import { useUserProfileSync } from '@/core/composables/useUserProfileSync'
import { useWorkspaceTabsStore } from '@/core/stores/workspaceTabsStore'
import { useBrandingStore } from '@/core/stores/brandingStore'
import { useToastStore } from '@/core/stores/toastStore'
import { installNativeFormValidation } from '@/core/utils/nativeFormValidation'
import { initializePricingOfflineSync, flushPricingOfflineQueue } from '@/core/offline/pricingOfflineQueue'
import {
  startNotificationRealtime,
  stopNotificationRealtime,
} from '@/core/realtime/notificationRealtime'
import {
  startUniversalRealtime,
  stopUniversalRealtime,
  refreshUniversalRealtimeCredentials,
} from '@/core/realtime/universalRealtime'

const router = useRouter()
const { t } = useI18n()
const authStore = useAuthStore()
const mascot = useAvatarMascotStore()
const tabsStore = useWorkspaceTabsStore()
const brandingStore = useBrandingStore()
const toastStore = useToastStore()
let uninstallNativeValidation: (() => void) | undefined
const isPublicRoute = computed(() => router.currentRoute.value.meta.public === true)
const isEmbedded = new URLSearchParams(window.location.search).get('dhEmbed') === '1'
useUserProfileSync(() => !isPublicRoute.value)
const profileSaveFailed = () => toastStore.warning(t('appearance.profileSaveFailed'), t('appearance.profileSaveRetry'))
const profileLoadFailed = () => toastStore.warning(t('appearance.profileLoadFailed'))

function handleAuthExpired() {
  // Public origin pages must never redirect to Login because they intentionally work
  // without a Dhole session. Clearing a stale session is fine; navigation is not.
  if (isPublicRoute.value) {
    authStore.clearSession()
    return
  }

  if (isEmbedded) {
    authStore.clearSession()
    if (window.parent !== window) {
      window.parent.location.assign('/login?expired=1')
    }
    return
  }

  void stopNotificationRealtime()
  stopUniversalRealtime()
  authStore.clearSession()
  tabsStore.clear()
  void brandingStore.loadCurrentClientBranding()

  if (router.currentRoute.value.path !== '/login') {
    router.replace({ path: '/login', query: { expired: '1' } })
  }
}

function handleAuthRefreshed(event: Event) {
  if (isPublicRoute.value) return

  const detail = (event as CustomEvent).detail

  if (!detail?.accessToken || !detail?.refreshToken || !detail?.sessionId) {
    return
  }

  // An administrator refresh happening in another API flow must not replace
  // the currently impersonated user in this tab.
  if (authStore.isImpersonating) return

  authStore.setSession(detail)
  void brandingStore.loadCurrentClientBranding()

  if (isEmbedded) return

  void startNotificationRealtime()
  refreshUniversalRealtimeCredentials()
}

onMounted(() => {
  uninstallNativeValidation = installNativeFormValidation()
  mascot.start()
  window.addEventListener('dhole:profile:save-failed', profileSaveFailed)
  window.addEventListener('dhole:profile:load-failed', profileLoadFailed)
  brandingStore.applyCachedOrDefault()

  // The public origin page is a deliberately isolated surface: no Pricing offline
  // synchronization, authenticated realtime channels, modals/drawers or AI assistant.
  if (isPublicRoute.value) {
    window.addEventListener('dhole:auth:expired', handleAuthExpired)
    return
  }

  if (isEmbedded) {
    void brandingStore.loadCurrentClientBranding()
    window.addEventListener('dhole:auth:expired', handleAuthExpired)
    window.addEventListener('dhole:auth:refreshed', handleAuthRefreshed)
    return
  }

  initializePricingOfflineSync()
  const handleOffline = () => toastStore.warning(t('connectivity.offlineTitle'), t('connectivity.offlineMessage'))
  const handleOnline = () => {
    toastStore.info(t('connectivity.onlineTitle'), t('connectivity.onlineMessage'))
    void flushPricingOfflineQueue()
  }
  window.addEventListener('offline', handleOffline)
  window.addEventListener('online', handleOnline)
  ;(window as Window & { __dholeConnectivityCleanup?: () => void }).__dholeConnectivityCleanup = () => {
    window.removeEventListener('offline', handleOffline)
    window.removeEventListener('online', handleOnline)
  }

  void brandingStore.loadCurrentClientBranding()
  void startNotificationRealtime()
  void startUniversalRealtime()

  window.addEventListener('dhole:auth:expired', handleAuthExpired)
  window.addEventListener('dhole:auth:refreshed', handleAuthRefreshed)
})

// Login normally occurs after App mounts; reconnect the universal client at
// that point rather than only on the initial page load.
watch(() => [authStore.isAuthenticated, authStore.userId, isPublicRoute.value] as const,
  ([authenticated, userId, publicRoute]) => {
    if (publicRoute || isEmbedded) return
    if (authenticated && userId) {
      void startNotificationRealtime()
      void startUniversalRealtime()
    } else {
      void stopNotificationRealtime()
      stopUniversalRealtime()
    }
  })

watch(() => [
  'dhole.notifications.hub.ticket.create', 'dhole.notifications.hub.negotiate', 'dhole.notifications.hub.connect',
  'dhole.notifications.hub.subscribe-resource', 'dhole.notifications.hub.unsubscribe-resource',
].map(scope => authStore.hasScope(scope)).join(','), () => {
  if (isPublicRoute.value || isEmbedded || !authStore.isAuthenticated) return
  void startNotificationRealtime()
  refreshUniversalRealtimeCredentials()
})

onBeforeUnmount(() => {
  uninstallNativeValidation?.()
  mascot.stop()
  window.removeEventListener('dhole:profile:save-failed', profileSaveFailed)
  window.removeEventListener('dhole:profile:load-failed', profileLoadFailed)
  if (!isPublicRoute.value && !isEmbedded) void stopNotificationRealtime()
  ;(window as Window & { __dholeConnectivityCleanup?: () => void }).__dholeConnectivityCleanup?.()
  window.removeEventListener('dhole:auth:expired', handleAuthExpired)
  window.removeEventListener('dhole:auth:refreshed', handleAuthRefreshed)
})
</script>

<template>
  <!-- Toasts are global feedback and must also be available on public auth screens such as /login. -->
  <DhToastContainer />
  <DholeVersionUpdateDialog v-if="!isEmbedded && !isPublicRoute && authStore.isAuthenticated" />

  <template v-if="!isPublicRoute">
    <DhModalContainer />
    <DhDrawerContainer />
    <CrmDraftRecoveryModal />
  </template>

  <RouterView />
  <AiAssistantFloatingButton v-if="!isPublicRoute && !isEmbedded" />
  <DhMascot v-if="authStore.isAuthenticated && !isPublicRoute && !isEmbedded" />
</template>
