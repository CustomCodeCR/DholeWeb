import { watch, onMounted, onBeforeUnmount } from 'vue'
import { readCachedProfile, cachedProfileWithPending, writeCachedProfile, invalidateCachedProfile, readCachedProfileImage, writeCachedProfileImage } from '@/core/utils/userProfileCache'
import { readDeviceAppearance, rememberDeviceAppearance } from '@/core/utils/localProfilePreferences'
import { useAuthStore } from '@/core/stores/authStore'
import { useThemeStore } from '@/core/stores/themeStore'
import { useLocale } from '@/core/stores/locale'
import { useShortcutStore } from '@/core/stores/shortcutStore'
import { useAvatarAppearanceStore } from '@/core/stores/avatarAppearanceStore'
import { useAvatarMascotStore } from '@/core/stores/avatarMascotStore'
import { usePersonalAppearanceStore } from '@/core/stores/personalAppearanceStore'
import { useBrandingStore } from '@/core/stores/brandingStore'
import { PROFILE_SCOPES, canUseProfile, blobDataUrl, currentProfileIdentity, effectiveProfileIdentity, canReadProfile, migratePersonalAppearance, flushProfileQueue, profileEpoch, profileHasPending,
  profileWorkspace, queueProfileSection, readProfileImage, readUserProfile, resetProfileQueue, type UserProfileSnapshot, type ProfileImageKind } from '@/core/services/userProfileService'

/** REST is authoritative; realtime sends only an invalidation. Never apply a response across sessions. */
export function useUserProfileSync(enabled: () => boolean) {
  const auth = useAuthStore()
  const theme = useThemeStore()
  const locale = useLocale()
  const shortcuts = useShortcutStore()
  const avatar = useAvatarAppearanceStore()
  const mascot = useAvatarMascotStore()
  const branding = useBrandingStore()
  const appearance = usePersonalAppearanceStore()
  let current: string | null = null
  let revision = -1, avatarVersion = -2, mascotVersion = -2, backgroundVersion = -2
  let activeBackgroundId: string | null = null
  let migrated = false
  let loadGeneration = 0
  let warned = false
  let refreshRequested = false
  let running = false
  let connectedOnce = false
  let imageAccess = false
  async function image(identity: string, kind: ProfileImageKind, version: number, exists: boolean, cacheOnly: boolean) {
    if (!canReadProfile(PROFILE_SCOPES.imagesView) || !exists) return null
    if (auth.isImpersonating) return readProfileImage(kind)
    const cached = await readCachedProfileImage(identity, kind, version)
    if (cached) return cached
    if (cacheOnly) return undefined
    const blob = await readProfileImage(kind)
    return blob
  }
  async function reload(force = false) {
    if (force) refreshRequested = true
    if (running) return
    const requested = refreshRequested
    const identity = effectiveProfileIdentity()
    if (!enabled() || !canReadProfile(PROFILE_SCOPES.view) || !identity || current !== identity || (profileHasPending() && (requested || !cachedProfileWithPending(identity)))) return
    refreshRequested = false
    running = true
    const generation = ++loadGeneration
    const epoch = profileEpoch()
    try {
      const privatePreview = auth.isImpersonating
      const cached = privatePreview ? null : cachedProfileWithPending(identity)
      if (!privatePreview && !migrated && !profileHasPending()) {
        migrated = true
        try {
          if (await migratePersonalAppearance(identity)) refreshRequested = true
        } catch {
          window.dispatchEvent(new CustomEvent('dhole:profile:save-failed'))
        }
      }
      const cacheOnly = !requested && !refreshRequested && !!cached && !appearance.ready
      if (cacheOnly && cached.dirty) refreshRequested = true
      const snapshot: UserProfileSnapshot = cacheOnly ? cached.snapshot : await readUserProfile()
      if (effectiveProfileIdentity() !== identity || !canReadProfile(PROFILE_SCOPES.view) || generation !== loadGeneration || epoch !== profileEpoch() || (!cacheOnly && profileHasPending())) return
      if (snapshot.revision === revision && !cacheOnly && !cached?.dirty && appearance.ready) {
        if (!privatePreview) writeCachedProfile(identity, snapshot)
        return
      }
      if (!cacheOnly && snapshot.revision === 0 && revision === -1 && canUseProfile(PROFILE_SCOPES.preferencesEdit)) {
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
          if (legacyPhoto && canUseProfile(PROFILE_SCOPES.imagesEdit)) await mascot.setPhoto(legacyPhoto)
          if (hasAvatar || hasMascot || (legacyPhoto && canUseProfile(PROFILE_SCOPES.imagesEdit))) { await flushProfileQueue(); return }
        }
      }
      const [avatarBlob, mascotBlob, background] = await Promise.all([
        snapshot.avatarVersion === avatarVersion ? undefined : image(identity, 'avatar', snapshot.avatarVersion, snapshot.hasAvatar, cacheOnly),
        snapshot.mascotVersion === mascotVersion ? undefined : image(identity, 'mascot', snapshot.mascotVersion, snapshot.hasMascot, cacheOnly),
        snapshot.backgroundId
          ? snapshot.backgroundId === activeBackgroundId ? undefined
            : cacheOnly ? undefined : await appearance.image(snapshot.backgroundId)
          : activeBackgroundId === null && snapshot.backgroundVersion === backgroundVersion ? undefined
            : image(identity, 'background', snapshot.backgroundVersion, snapshot.hasBackground, cacheOnly),
      ])
      const photo = avatarBlob ? await blobDataUrl(avatarBlob) : avatarBlob
      const petPhoto = mascotBlob ? await blobDataUrl(mascotBlob) : mascotBlob
      if (effectiveProfileIdentity() !== identity || !canReadProfile(PROFILE_SCOPES.view) || generation !== loadGeneration || epoch !== profileEpoch() || (!cacheOnly && profileHasPending())) return
      const missing = canReadProfile(PROFILE_SCOPES.imagesView) && ((snapshot.hasAvatar && avatarBlob === undefined && avatarVersion !== snapshot.avatarVersion)
        || (snapshot.hasMascot && mascotBlob === undefined && mascotVersion !== snapshot.mascotVersion)
        || (snapshot.hasBackground && background === undefined && backgroundVersion !== snapshot.backgroundVersion))
      const prefs = snapshot.preferences
      if (!privatePreview) {
        rememberDeviceAppearance(prefs, true)
        locale.applyProfile(prefs.locale)
        shortcuts.applyProfile(prefs.shortcuts)
        profileWorkspace.value = prefs.workspace ?? {}
      }
      appearance.sync(snapshot, background)
      avatar.applyProfile(prefs.avatar)
      mascot.applyProfile(prefs.mascot, photo, petPhoto)
      if (!cacheOnly) {
        appearance.ready = true
        appearance.loadFailed = false
      }
      revision = missing ? -1 : snapshot.revision
      if (avatarBlob !== undefined) avatarVersion = snapshot.avatarVersion
      if (mascotBlob !== undefined) mascotVersion = snapshot.mascotVersion
      if (background !== undefined) {
        activeBackgroundId = snapshot.backgroundId ?? null
        backgroundVersion = snapshot.backgroundVersion
      }
      if (!cacheOnly && !privatePreview) {
        if (avatarBlob !== undefined) await writeCachedProfileImage(identity, 'avatar', snapshot.avatarVersion, avatarBlob)
        if (mascotBlob !== undefined) await writeCachedProfileImage(identity, 'mascot', snapshot.mascotVersion, mascotBlob)
        if (!snapshot.backgroundId && background !== undefined) await writeCachedProfileImage(identity, 'background', snapshot.backgroundVersion, background)
        if (effectiveProfileIdentity() !== identity || !canReadProfile(PROFILE_SCOPES.view) || generation !== loadGeneration || epoch !== profileEpoch() || profileHasPending()) return
        writeCachedProfile(identity, snapshot)
      }
      if (cacheOnly || missing) refreshRequested = true
      warned = false
    } catch {
      if (effectiveProfileIdentity() === identity && generation === loadGeneration) {
        refreshRequested = false
        appearance.loadFailed = true
      }
      if (effectiveProfileIdentity() === identity && generation === loadGeneration && !warned) {
        warned = true
        window.dispatchEvent(new CustomEvent('dhole:profile:load-failed'))
      }
    } finally {
      running = false
      if (refreshRequested && current && !profileHasPending()) void reload(true)
      else if (current && current !== identity) void reload()
    }
  }
  function changeIdentity() {
    const session = enabled() ? currentProfileIdentity() : null
    const identity = enabled() && effectiveProfileIdentity() && canReadProfile(PROFILE_SCOPES.view) ? effectiveProfileIdentity() : null
    const nextImageAccess = !!identity && canReadProfile(PROFILE_SCOPES.imagesView)
    resetProfileQueue(session)
    if (identity === current && nextImageAccess === imageAccess) return
    imageAccess = nextImageAccess
    current = identity
    connectedOnce = false
    refreshRequested = false
    loadGeneration++
    revision = -1
    avatarVersion = mascotVersion = backgroundVersion = -2
    warned = false
    activeBackgroundId = null
    migrated = false
    appearance.reset(identity)
    branding.resetProfileAppearance()
    if (!identity && !auth.isAuthenticated) {
      const device = readDeviceAppearance()
      theme.applyProfile(device.theme)
      locale.applyProfile(device.locale)
      branding.applyProfileAppearance(device.theme, {}, null)
    } else {
      const cached = identity && !auth.isImpersonating ? cachedProfileWithPending(identity)?.snapshot.preferences : undefined
      if (cached) rememberDeviceAppearance(cached, true)
      theme.applyProfile(cached?.theme)
      locale.applyProfile(cached?.locale)
      branding.applyProfileAppearance(cached?.theme, cached?.background)
    }
    shortcuts.applyProfile()
    profileWorkspace.value = {}
    avatar.selectUser(session ? auth.userId : null)
    mascot.selectUser(session ? auth.userId : null)
    if (!imageAccess) mascot.applyProfile({}, null, null)
    if (identity) void reload()
  }
  const stop = watch(() => [enabled(), auth.userId, auth.sessionId, auth.isAuthenticated, auth.isImpersonating,
    canReadProfile(PROFILE_SCOPES.view), canReadProfile(PROFILE_SCOPES.imagesView),
    canUseProfile(PROFILE_SCOPES.preferencesEdit)], () => {
    changeIdentity()
    if (canUseProfile(PROFILE_SCOPES.preferencesEdit)) void flushProfileQueue().then(() => reload(true))
  }, { immediate: true })
  const onReload = () => {
    if (current && !auth.isImpersonating) invalidateCachedProfile(current)
    void reload(true)
  }
  const onConnected = () => {
    // A connection may have missed changes while the app was closed or offline.
    // Reconcile once per connection, never on a fixed polling interval.
    if (!connectedOnce && revision === -1 && running && current && !readCachedProfile(current)) {
      connectedOnce = true
      return
    }
    connectedOnce = true
    onReload()
  }
  const onOnline = () => { void flushProfileQueue().then(() => reload(true)) }
  const onStorage = (event: StorageEvent) => {
    if (auth.isImpersonating || !current || event.key !== 'dhole.auth.profile.v1:' + encodeURIComponent(current.split(':')[0] ?? current)) return
    // SignalR is the cross-device source. A newer confirmed local snapshot can
    // hydrate another tab without a database request.
    if (!profileHasPending() && readCachedProfile(current)?.snapshot.revision !== revision) void reload()
  }
  onMounted(() => {
    window.addEventListener('dhole:profile:changed', onReload)
    window.addEventListener('dhole:notification:realtime-connected', onConnected)
    window.addEventListener('online', onOnline)
    window.addEventListener('storage', onStorage)
    if (revision < 0 && !running) void reload()
  })
  onBeforeUnmount(() => {
    stop()
    window.removeEventListener('dhole:profile:changed', onReload)
    window.removeEventListener('dhole:notification:realtime-connected', onConnected)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('storage', onStorage)
  })
}
