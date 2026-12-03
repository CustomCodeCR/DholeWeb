import { watch, onMounted, onBeforeUnmount } from 'vue'
import { useAuthStore } from '@/core/stores/authStore'
import { useThemeStore } from '@/core/stores/themeStore'
import { useLocale } from '@/core/stores/locale'
import { useShortcutStore } from '@/core/stores/shortcutStore'
import { useAvatarAppearanceStore } from '@/core/stores/avatarAppearanceStore'
import { useAvatarMascotStore } from '@/core/stores/avatarMascotStore'
import { useBrandingStore } from '@/core/stores/brandingStore'
import { blobDataUrl, currentProfileIdentity, flushProfileQueue, profileEpoch, profileHasPending,
  profileWorkspace, queueProfileSection, readProfileImage, readUserProfile, resetProfileQueue } from '@/core/services/userProfileService'

/** REST is authoritative; realtime sends only an invalidation. Never apply a response across sessions. */
export function useUserProfileSync(enabled: () => boolean) {
  const auth = useAuthStore()
  const theme = useThemeStore()
  const locale = useLocale()
  const shortcuts = useShortcutStore()
  const avatar = useAvatarAppearanceStore()
  const mascot = useAvatarMascotStore()
  const branding = useBrandingStore()
  let current: string | null = null
  let revision = -1, avatarVersion = -1, mascotVersion = -1, backgroundVersion = -1
  let loadGeneration = 0
  let warned = false
  async function reload() {
    const identity = currentProfileIdentity()
    if (!enabled() || !identity || current !== identity || profileHasPending()) return
    const generation = ++loadGeneration
    const epoch = profileEpoch()
    try {
      const snapshot = await readUserProfile()
      if (currentProfileIdentity() !== identity || generation !== loadGeneration || epoch !== profileEpoch() || profileHasPending()) return
      if (snapshot.revision === revision) return
      if (snapshot.revision === 0 && revision === -1) {
        // Only account-keyed avatar and mascot data migrate automatically.
        // Shared browser/tenant backgrounds and colors require an explicit user action.
        const id = auth.userId
        if (id) {
          const encoded = encodeURIComponent(id)
          const avatarKey = 'dhole.blobatar.mode.v1:' + encoded
          const mascotKey = 'dhole.blobatar.mascot.v1:' + encoded + ':'
          const hasAvatar = localStorage.getItem(avatarKey) !== null ||
            localStorage.getItem('dhole.blobatar.expression.v1:' + encoded) !== null
          const hasMascot = ['name','movement','visible','position','accessories','accessory'].some(k => localStorage.getItem(mascotKey+k) !== null)
          const legacyPhoto = mascot.photo
          if (hasAvatar) queueProfileSection('avatar', { automatic: avatar.automatic, expression: avatar.expression })
          if (hasMascot) queueProfileSection('mascot', { name: mascot.name, movement: mascot.movement,
            accessories: mascot.accessories, visible: mascot.visible, position: mascot.position })
          if (legacyPhoto) await mascot.setPhoto(legacyPhoto)
          if (hasAvatar || hasMascot || legacyPhoto) { await flushProfileQueue(); return }
        }
      }
      const [photo, petPhoto, background] = await Promise.all([
        snapshot.avatarVersion === avatarVersion ? undefined : snapshot.hasAvatar ? readProfileImage('avatar').then(blobDataUrl) : null,
        snapshot.mascotVersion === mascotVersion ? undefined : snapshot.hasMascot ? readProfileImage('mascot').then(blobDataUrl) : null,
        snapshot.backgroundVersion === backgroundVersion ? undefined : snapshot.hasBackground ? readProfileImage('background') : null,
      ])
      if (currentProfileIdentity() !== identity || generation !== loadGeneration || epoch !== profileEpoch() || profileHasPending()) return
      const prefs = snapshot.preferences
      theme.applyProfile(prefs.theme)
      locale.applyProfile(prefs.locale)
      shortcuts.applyProfile(prefs.shortcuts)
      avatar.applyProfile(prefs.avatar)
      mascot.applyProfile(prefs.mascot, photo, petPhoto)
      branding.applyProfileAppearance(prefs.theme, prefs.background, background)
      profileWorkspace.value = prefs.workspace ?? {}
      revision = snapshot.revision
      avatarVersion = snapshot.avatarVersion
      mascotVersion = snapshot.mascotVersion
      backgroundVersion = snapshot.backgroundVersion
      warned = false
    } catch {
      if (currentProfileIdentity() === identity && !warned) {
        warned = true
        window.dispatchEvent(new CustomEvent('dhole:profile:load-failed'))
      }
    }
  }
  function changeIdentity() {
    const identity = enabled() ? currentProfileIdentity() : null
    if (identity === current) return
    current = identity
    loadGeneration++
    resetProfileQueue(identity)
    revision = avatarVersion = mascotVersion = backgroundVersion = -1
    warned = false
    branding.resetProfileAppearance()
    theme.applyProfile()
    locale.applyProfile()
    shortcuts.applyProfile()
    profileWorkspace.value = {}
    avatar.selectUser(identity ? auth.userId : null)
    mascot.selectUser(identity ? auth.userId : null)
    if (identity) void reload()
  }
  const stop = watch(() => [enabled(), auth.userId, auth.sessionId, auth.isAuthenticated, auth.isImpersonating], changeIdentity, { immediate: true })
  const onReload = () => { void reload() }
  const onOnline = () => { void flushProfileQueue().then(reload) }
  const onVisibility = () => { if (!document.hidden) onReload() }
  let reconciliationTimer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    window.addEventListener('dhole:profile:changed', onReload)
    window.addEventListener('dhole:notification:realtime-connected', onReload)
    reconciliationTimer = setInterval(onVisibility, 60_000)
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisibility)
    onReload()
  })
  onBeforeUnmount(() => {
    stop()
    window.removeEventListener('dhole:profile:changed', onReload)
    window.removeEventListener('dhole:notification:realtime-connected', onReload)
    if (reconciliationTimer !== undefined) clearInterval(reconciliationTimer)
    window.removeEventListener('online', onOnline)
    document.removeEventListener('visibilitychange', onVisibility)
  })
}
