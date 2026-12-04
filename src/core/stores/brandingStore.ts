import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

import { useAuthStore } from '@/core/stores/authStore'
import { resolveAppearancePrimaryColor } from '@/core/utils/localProfilePreferences'
import { ClientBrandingService } from '@/core/services/clientBrandingService'
import { ClientBackgroundStorage } from '@/core/utils/clientBackgroundStorage'
import { currentProfileIdentity, deleteProfileImage, readProfileImage, readUserProfile, saveProfileSection, uploadProfileImage, type ProfilePatch } from '@/core/services/userProfileService'
import {
  DEFAULT_CLIENT_BRANDING,
  type ClientBrandingSettings,
  type SaveClientBrandingResult,
  type UpdateClientBrandingRequest,
} from '@/core/interfaces/branding'

const CACHE_PREFIX = 'dhole.client-branding.'
const DEFAULT_CLIENT_KEY = 'default'
const MAX_LOCAL_BACKGROUND_BYTES = 25 * 1024 * 1024

const AUTH_STORAGE_KEYS = {
  clientId: 'auth.clientId',
  clientCode: 'auth.clientCode',
  clientName: 'auth.clientName',
} as const

export interface LocalBackgroundInfo {
  fileName: string
  mimeType: string
  size: number
  updatedAt: string
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function isHexColor(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())
}

function normalizeHexColor(value: string | null | undefined): string {
  return isHexColor(value) ? value.trim().toLowerCase() : DEFAULT_CLIENT_BRANDING.primaryColor
}

function hexToRgb(hex: string): string {
  const clean = normalizeHexColor(hex).replace('#', '')
  const red = Number.parseInt(clean.substring(0, 2), 16)
  const green = Number.parseInt(clean.substring(2, 4), 16)
  const blue = Number.parseInt(clean.substring(4, 6), 16)

  return `${red} ${green} ${blue}`
}

function readStorageValue(key: string): string | null {
  const value = localStorage.getItem(key)

  if (!value || value === 'undefined' || value === 'null') {
    return null
  }

  return value
}

function resolveHostnameClientKey(): string | null {
  const hostname = window.location.hostname.toLowerCase()

  if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1') {
    return null
  }

  const firstSegment = hostname.split('.')[0]

  if (!firstSegment || firstSegment === 'www') {
    return hostname
  }

  return firstSegment
}

function getCurrentClientKey(): string {
  return (
    readStorageValue(AUTH_STORAGE_KEYS.clientId) ||
    readStorageValue(AUTH_STORAGE_KEYS.clientCode) ||
    resolveHostnameClientKey() ||
    DEFAULT_CLIENT_KEY
  )
}

function cacheKey(clientKey: string): string {
  return `${CACHE_PREFIX}${clientKey}`
}

function normalizeSettings(
  input: Partial<ClientBrandingSettings> | null | undefined,
  clientKey = getCurrentClientKey(),
): ClientBrandingSettings {
  return {
    ...DEFAULT_CLIENT_BRANDING,
    ...input,
    clientId: input?.clientId ?? (readStorageValue(AUTH_STORAGE_KEYS.clientId) || null),
    clientCode: input?.clientCode ?? (readStorageValue(AUTH_STORAGE_KEYS.clientCode) || clientKey),
    clientName: input?.clientName ?? readStorageValue(AUTH_STORAGE_KEYS.clientName),
    primaryColor: normalizeHexColor(input?.primaryColor),
    // El fondo personal se sincroniza exclusivamente con Auth, no con Config.
    backgroundImageUrl: null,
    backgroundOverlayOpacity: DEFAULT_CLIENT_BRANDING.backgroundOverlayOpacity,
  }
}

function readCachedSettings(clientKey: string): ClientBrandingSettings | null {
  const raw = localStorage.getItem(cacheKey(clientKey))
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as ClientBrandingSettings
    const normalized = normalizeSettings(parsed, clientKey)

    // Migra caches anteriores que podían contener URLs/data URLs de imágenes.
    writeCachedSettings(clientKey, normalized)
    return normalized
  } catch {
    localStorage.removeItem(cacheKey(clientKey))
    return null
  }
}

function writeCachedSettings(clientKey: string, value: ClientBrandingSettings) {
  const cacheValue = normalizeSettings(value, clientKey)
  localStorage.setItem(cacheKey(clientKey), JSON.stringify(cacheValue))
}

function toCssUrl(value: string): string {
  return `url("${value.replace(/["\\\n\r]/g, '')}")`
}

function applyBrandingCssVariables(settings: ClientBrandingSettings) {
  const root = document.documentElement
  const color = normalizeHexColor(settings.primaryColor)

  root.style.setProperty('--dh-primary', color)
  root.style.setProperty('--dh-primary-rgb', hexToRgb(color))
}

function applyBackgroundCss(imageUrl: string | null, overlayOpacity: number) {
  const root = document.documentElement
  root.style.setProperty(
    '--dh-client-background-image',
    imageUrl ? toCssUrl(imageUrl) : 'linear-gradient(transparent, transparent)',
  )
  root.style.setProperty(
    '--dh-client-background-overlay-opacity',
    String(clamp(overlayOpacity, 0, 0.95)),
  )
  document.body.classList.toggle('dh-has-client-background', Boolean(imageUrl))
}

export const useBrandingStore = defineStore('branding', () => {
  const settings = ref<ClientBrandingSettings>(normalizeSettings(DEFAULT_CLIENT_BRANDING))
  const loading = ref(false)
  const saving = ref(false)
  const lastLoadFailed = ref(false)
  const lastSaveSynced = ref<boolean | null>(null)

  const localBackgroundUrl = ref<string | null>(null)
  const localBackgroundInfo = ref<LocalBackgroundInfo | null>(null)
  const localBackgroundOverlayOpacity = ref(
    Number(DEFAULT_CLIENT_BRANDING.backgroundOverlayOpacity ?? 0.5),
  )
  const localBackgroundLoading = ref(false)
  let activeObjectUrl: string | null = null
  let personalColor: string | null = null
  let corporateSettings = normalizeSettings(DEFAULT_CLIENT_BRANDING)

  const clientKey = computed(() => getCurrentClientKey())
  const clientLabel = computed(
    () =>
      settings.value.clientName ||
      settings.value.clientCode ||
      settings.value.clientId ||
      clientKey.value,
  )
  const hasLocalBackground = computed(() => Boolean(localBackgroundUrl.value))

  function revokeActiveObjectUrl() {
    if (activeObjectUrl) {
      URL.revokeObjectURL(activeObjectUrl)
      activeObjectUrl = null
    }
  }

  function setBackgroundFromBlob(blob: Blob, info: LocalBackgroundInfo, overlayOpacity: number) {
    revokeActiveObjectUrl()
    activeObjectUrl = URL.createObjectURL(blob)
    localBackgroundUrl.value = activeObjectUrl
    localBackgroundInfo.value = info
    localBackgroundOverlayOpacity.value = clamp(overlayOpacity, 0, 0.95)
    applyBackgroundCss(activeObjectUrl, localBackgroundOverlayOpacity.value)
  }

  function clearBackgroundState() {
    revokeActiveObjectUrl()
    localBackgroundUrl.value = null
    localBackgroundInfo.value = null
    localBackgroundOverlayOpacity.value = Number(
      DEFAULT_CLIENT_BRANDING.backgroundOverlayOpacity ?? 0.5,
    )
    applyBackgroundCss(null, localBackgroundOverlayOpacity.value)
  }

  function apply(settingsToApply: ClientBrandingSettings) {
    const normalized = normalizeSettings(settingsToApply, clientKey.value)
    settings.value = normalized
    applyBrandingCssVariables(normalized)
    applyBackgroundCss(localBackgroundUrl.value, localBackgroundOverlayOpacity.value)
  }

  function effectivePrimaryColor(base: ClientBrandingSettings): string {
    return resolveAppearancePrimaryColor(base.primaryColor, personalColor, useAuthStore().isAuthenticated)
  }

  function applyCachedOrDefault() {
    const currentKey = clientKey.value
    const cached = readCachedSettings(currentKey)
    corporateSettings = cached ?? normalizeSettings(DEFAULT_CLIENT_BRANDING, currentKey)
    apply({ ...corporateSettings, primaryColor: effectivePrimaryColor(corporateSettings) })
  }

  function applyProfileAppearance(theme: ProfilePatch = {}, background: ProfilePatch = {}, blob?: Blob | null) {
    personalColor = typeof theme.primaryColor === 'string' && isHexColor(theme.primaryColor) ? normalizeHexColor(theme.primaryColor) : null
    apply({ ...corporateSettings, primaryColor: effectivePrimaryColor(corporateSettings) })
    const opacity = typeof background.overlayOpacity === 'number' ? clamp(background.overlayOpacity, 0, 0.95) : Number(DEFAULT_CLIENT_BRANDING.backgroundOverlayOpacity ?? 0.5)
    if (blob === null) clearBackgroundState()
    else if (blob !== undefined) setBackgroundFromBlob(blob, {
      fileName: typeof background.fileName === 'string' ? background.fileName : 'background',
      mimeType: blob.type, size: blob.size, updatedAt: new Date().toISOString(),
    }, opacity)
    else {
      if (localBackgroundInfo.value && typeof background.fileName === 'string')
        localBackgroundInfo.value = { ...localBackgroundInfo.value, fileName: background.fileName }
      previewLocalBackgroundOverlay(opacity)
    }
  }

  function resetProfileAppearance() {
    personalColor = null
    clearBackgroundState()
    apply({ ...corporateSettings, primaryColor: effectivePrimaryColor(corporateSettings) })
  }

  async function loadLocalBackground() {
    const identity = currentProfileIdentity()
    if (!identity) { resetProfileAppearance(); return }
    localBackgroundLoading.value = true
    try {
      const profile = await readUserProfile()
      const blob = profile.hasBackground ? await readProfileImage('background') : null
      if (currentProfileIdentity() === identity) applyProfileAppearance(profile.preferences.theme, profile.preferences.background, blob)
    } finally { localBackgroundLoading.value = false }
  }

  async function importLegacyBackground() {
    const identity = currentProfileIdentity()
    if (!identity) return
    const record = await ClientBackgroundStorage.get(clientKey.value)
    if (record && currentProfileIdentity() === identity) {
      await setLocalBackground(new File([record.blob], record.fileName, { type: record.mimeType }), record.overlayOpacity)
    }
  }

  async function initialize() {
    applyCachedOrDefault()
    await loadCurrentClientBranding()
  }

  async function loadCurrentClientBranding(): Promise<ClientBrandingSettings> {
    const currentKey = clientKey.value
    const cached = readCachedSettings(currentKey)

    if (cached) {
      corporateSettings = cached
      apply({ ...cached, primaryColor: effectivePrimaryColor(cached) })
    }

    loading.value = true
    lastLoadFailed.value = false

    try {
      const remote = await ClientBrandingService.getCurrent(currentKey)
      const normalized = normalizeSettings(remote ?? cached ?? DEFAULT_CLIENT_BRANDING, currentKey)

      writeCachedSettings(currentKey, normalized)
      corporateSettings = normalized
      apply({ ...normalized, primaryColor: effectivePrimaryColor(normalized) })
      return settings.value
    } catch {
      lastLoadFailed.value = true
      const fallback = cached ?? normalizeSettings(DEFAULT_CLIENT_BRANDING, currentKey)
      corporateSettings = fallback
      apply({ ...fallback, primaryColor: effectivePrimaryColor(fallback) })
      return settings.value
    } finally {
      loading.value = false
    }
  }

  function preview(input: Partial<ClientBrandingSettings>) {
    apply(normalizeSettings({ ...settings.value, ...input }, clientKey.value))
  }

  function resetPreview() {
    const currentKey = clientKey.value
    apply(normalizeSettings(DEFAULT_CLIENT_BRANDING, currentKey))
  }

  function previewLocalBackgroundOverlay(value: number) {
    localBackgroundOverlayOpacity.value = clamp(Number(value), 0, 0.95)
    applyBackgroundCss(localBackgroundUrl.value, localBackgroundOverlayOpacity.value)
  }

  async function persistLocalBackgroundOverlay(value: number) {
    const opacity = clamp(Number(value), 0, 0.95)
    const identity = currentProfileIdentity()
    await saveProfileSection('background', { overlayOpacity: opacity })
    if (currentProfileIdentity() === identity) previewLocalBackgroundOverlay(opacity)
  }

  async function setLocalBackground(file: File, overlayOpacity = localBackgroundOverlayOpacity.value) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
      throw new Error('Seleccione una imagen JPG, PNG o WEBP.')
    if (file.size > MAX_LOCAL_BACKGROUND_BYTES) throw new Error('La imagen supera el límite de 25 MB.')
    const identity = currentProfileIdentity()
    const opacity = clamp(Number(overlayOpacity), 0, 0.95)
    localBackgroundLoading.value = true
    try {
      await uploadProfileImage('background', file)
      if (currentProfileIdentity() !== identity) return
      await saveProfileSection('background', { overlayOpacity: opacity, fileName: file.name.slice(0, 250) })
      if (currentProfileIdentity() !== identity) return
      setBackgroundFromBlob(file, { fileName: file.name, mimeType: file.type,
        size: file.size, updatedAt: new Date().toISOString() }, opacity)
    } finally { localBackgroundLoading.value = false }
  }

  async function removeLocalBackground() {
    const identity = currentProfileIdentity()
    await deleteProfileImage('background')
    if (currentProfileIdentity() === identity) clearBackgroundState()
  }

  async function saveForCurrentClient(input: UpdateClientBrandingRequest): Promise<SaveClientBrandingResult> {
    const identity = currentProfileIdentity()
    const color = normalizeHexColor(input.primaryColor)
    saving.value = true
    lastSaveSynced.value = null
    if (!identity) {
      saving.value = false
      lastSaveSynced.value = false
      return { synced: false, settings: settings.value, error: new Error('No active profile session') }
    }
    personalColor = color
    apply({ ...corporateSettings, primaryColor: color })
    try {
      await saveProfileSection('theme', { primaryColor: color })
      if (currentProfileIdentity() !== identity) throw new Error('Profile session changed')
      personalColor = color
      apply({ ...corporateSettings, primaryColor: color })
      lastSaveSynced.value = true
      return { synced: true, settings: settings.value }
    } catch (error) {
      if (currentProfileIdentity() === identity) apply({ ...corporateSettings, primaryColor: effectivePrimaryColor(corporateSettings) })
      lastSaveSynced.value = false
      return { synced: false, settings: settings.value, error }
    } finally { saving.value = false }
  }

  return {
    settings,
    loading,
    saving,
    lastLoadFailed,
    lastSaveSynced,
    clientKey,
    clientLabel,
    localBackgroundUrl,
    localBackgroundInfo,
    localBackgroundOverlayOpacity,
    localBackgroundLoading,
    hasLocalBackground,
    apply,
    applyCachedOrDefault,
    initialize,
    loadCurrentClientBranding,
    loadLocalBackground,
    applyProfileAppearance,
    resetProfileAppearance,
    importLegacyBackground,
    preview,
    resetPreview,
    previewLocalBackgroundOverlay,
    persistLocalBackgroundOverlay,
    setLocalBackground,
    removeLocalBackground,
    saveForCurrentClient,
  }
})
