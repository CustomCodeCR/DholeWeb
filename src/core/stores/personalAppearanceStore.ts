import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { useI18n } from 'vue-i18n'
import { hasAppearanceContrastIssue } from '@/core/utils/appearanceThemeFile'
import { readCachedProfileImage, writeCachedProfileImage } from '@/core/utils/userProfileCache'
import { useAuthStore } from './authStore'
import { useThemeStore } from './themeStore'
import { useBrandingStore } from './brandingStore'
import { useToastStore } from './toastStore'
import {
  activatePersonalTheme, canReadProfile, canUseProfile, currentProfileIdentity, effectiveProfileIdentity,
  PROFILE_SCOPES, readAppearanceBackground, readProfileImage, savePersonalTheme,
  type AppearanceSettings, type PersonalTheme, type ProfilePatch, type UserProfileSnapshot,
} from '@/core/services/userProfileService'

export const defaultAppearance = (): AppearanceSettings => ({ theme: {}, background: {}, backgroundId: null })

export const usePersonalAppearanceStore = defineStore('personalAppearance', () => {
  const auth = useAuthStore()
  const theme = useThemeStore()
  const branding = useBrandingStore()
  const toast = useToastStore()
  const library = shallowRef<PersonalTheme[]>([])
  const active = computed(() => library.value.find(item => item.active))
  const effective = shallowRef<AppearanceSettings>(defaultAppearance())
  const ready = ref(false)
  const loadFailed = ref(false)
  const busy = ref(false)
  const canWrite = computed(() => ready.value && canUseProfile(PROFILE_SCOPES.preferencesEdit))
  const images = new Map<string, Promise<Blob>>()
  let owner: string | null = null
  let generation = 0
  let activeBackgroundId: string | null = null

  function reset(identity: string | null) {
    owner = identity
    generation++
    images.clear()
    activeBackgroundId = null
    library.value = []
    effective.value = defaultAppearance()
    ready.value = false
    loadFailed.value = false
    busy.value = false
  }

  async function loadImage(identity: string, id: string, thumbnail: boolean) {
    const cache = currentProfileIdentity() === identity && !thumbnail
    if (cache) {
      const existing = await readCachedProfileImage(identity, 'background', id)
      if (existing) return existing
    }
    if (effectiveProfileIdentity() !== identity) throw new Error('Profile session changed')
    const blob = await readAppearanceBackground(id, thumbnail)
    if (cache && currentProfileIdentity() === identity) void writeCachedProfileImage(identity, 'background', id, blob)
    return blob
  }

  async function image(id: string, thumbnail = false) {
    const identity = effectiveProfileIdentity()
    const scope = generation
    if (!identity || identity !== owner || !canReadProfile(PROFILE_SCOPES.imagesView)) return null
    const key = thumbnail && !images.has(id) ? id + ':thumb' : id
    let pending = images.get(key)
    if (!pending) {
      pending = loadImage(identity, id, thumbnail)
      if (images.size >= 10) images.delete(images.keys().next().value!)
    }
    images.delete(key)
    images.set(key, pending)
    try {
      const blob = await pending
      return generation === scope && effectiveProfileIdentity() === identity ? blob : null
    } catch (error) {
      if (images.get(key) === pending) images.delete(key)
      throw error
    }
  }

  function apply(settings: AppearanceSettings, blob?: Blob | null) {
    effective.value = settings
    theme.applyProfile(settings.theme)
    branding.applyProfileAppearance(settings.theme, settings.background, blob)
    if (blob !== undefined) activeBackgroundId = settings.backgroundId
  }

  function sync(snapshot: UserProfileSnapshot, background?: Blob | null) {
    library.value = snapshot.themes ?? []
    apply({
      theme: snapshot.preferences.theme ?? {},
      background: snapshot.preferences.background ?? {},
      backgroundId: snapshot.backgroundId ?? null,
    }, background)
  }

  async function perform(action: () => Promise<unknown>, success: string, failure: string) {
    const identity = currentProfileIdentity()
    const scope = generation
    if (!identity || !canWrite.value || busy.value) return false
    busy.value = true
    try {
      await action()
      if (generation !== scope || currentProfileIdentity() !== identity) return false
      if (success) toast.success(success)
      return true
    } catch (error) {
      if (generation === scope && currentProfileIdentity() === identity) toast.backendError(error, failure)
      return false
    } finally {
      if (generation === scope) busy.value = false
    }
  }

  async function select(item: PersonalTheme | null, success: string, failure: string, contrastWarning: string) {
    const identity = currentProfileIdentity()
    const warn = !!item && hasAppearanceContrastIssue(item.theme, branding.defaultPrimaryColor)
    const applied = await perform(async () => {
      const settings = item ?? defaultAppearance()
      const data = settings.backgroundId && settings.backgroundId === activeBackgroundId && branding.hasLocalBackground ? undefined
        : settings.backgroundId ? await image(settings.backgroundId) : null
      if (currentProfileIdentity() !== identity) return
      await activatePersonalTheme(item?.id ?? null)
      if (currentProfileIdentity() !== identity) return
      library.value = library.value.map(theme => ({ ...theme, active: theme.id === item?.id }))
      apply(settings, data)
    }, warn ? '' : success, failure)
    if (applied && warn) toast.warning(success, contrastWarning)
    return applied
  }

  async function changeMode(mode: ProfilePatch['mode'], name: string, failure: string) {
    if (!auth.isAuthenticated || auth.isImpersonating || !canWrite.value) return
    const item = active.value
    const identity = currentProfileIdentity()
    const input = {
      ...effective.value, name: item?.name ?? name, version: item?.version, activate: true,
      theme: { ...effective.value.theme, mode },
    }
    await perform(async () => {
      const image = !input.backgroundId && branding.hasLocalBackground ? await readProfileImage('background') : undefined
      if (currentProfileIdentity() === identity) await savePersonalTheme(input, item?.id, image)
    }, '', failure)
  }

  return { library, active, effective, ready, loadFailed, busy, canWrite, image, reset, sync, perform, select, changeMode }
})

export function usePersonalAppearanceActions() {
  const store = usePersonalAppearanceStore()
  const theme = useThemeStore()
  const { t } = useI18n()
  return {
    store,
    select: (item: PersonalTheme | null) => store.select(item, t('personalThemes.applied'), t('personalThemes.failed'), t('personalThemes.lowContrast')),
    toggleMode: () => store.changeMode(theme.resolvedTheme === 'dark' ? 'light' : 'dark',
      t('personalThemes.currentName'), t('personalThemes.failed')),
  }
}
