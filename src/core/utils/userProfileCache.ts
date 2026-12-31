import { ClientBackgroundStorage } from '@/core/utils/clientBackgroundStorage'
import type { UserProfileSnapshot, ProfileImageKind, ProfileSection, ProfilePatch } from '@/core/services/userProfileService'

import { emptyLocalProfile, mergeLocalPreferences, readPendingProfile, rememberDeviceAppearance } from '@/core/utils/localProfilePreferences'

const PREFIX = 'dhole.auth.profile.v1:'
const ownerKey = (identity: string) => PREFIX + encodeURIComponent(identity.split(':')[0] ?? identity)
interface CachedProfile { snapshot: UserProfileSnapshot; dirty: boolean }
export function readCachedProfile(identity: string): CachedProfile | null {
  try {
    const value = JSON.parse(localStorage.getItem(ownerKey(identity)) ?? 'null') as CachedProfile | null
    if (!value || !Number.isSafeInteger(value.snapshot?.revision) || value.snapshot.revision < 0 ||
      !value.snapshot.preferences || typeof value.snapshot.preferences !== 'object') return null
    for (const kind of ['avatar', 'mascot', 'background'] as const) {
      const field = kind + 'Version' as 'avatarVersion' | 'mascotVersion' | 'backgroundVersion'
      if (!Number.isSafeInteger(value.snapshot[field])) return null
    }
    return value
  } catch { return null }
}
export function writeCachedProfile(identity: string, snapshot: UserProfileSnapshot, dirty = false) {
  try { localStorage.setItem(ownerKey(identity), JSON.stringify({ snapshot, dirty })) }
  catch { /* quota/private mode: REST remains authoritative */ }
}
export function cacheLocalProfilePatch(identity: string, section: ProfileSection, patch: ProfilePatch) {
  const snapshot = readCachedProfile(identity)?.snapshot ?? emptyLocalProfile()
  const preferences = mergeLocalPreferences(snapshot.preferences, { [section]: patch })
  writeCachedProfile(identity, { ...snapshot, preferences }, true)
  if (section === 'theme' || section === 'locale') rememberDeviceAppearance({ [section]: patch })
}
export function cachedProfileWithPending(identity: string) {
  const cached = readCachedProfile(identity)
  const { theme: _theme, background: _background, ...pending } = readPendingProfile(identity)
  if (!cached && !Object.keys(pending).length) return null
  const snapshot = cached?.snapshot ?? emptyLocalProfile()
  return { snapshot: { ...snapshot, preferences: mergeLocalPreferences(snapshot.preferences, pending) },
    dirty: !cached || cached.dirty || Object.keys(pending).length > 0 }
}
export function invalidateCachedProfile(identity: string) {
  const cached = readCachedProfile(identity)
  if (cached) writeCachedProfile(identity, cached.snapshot, true)
}
const imageKey = (identity: string, kind: ProfileImageKind) => ownerKey(identity) + ':' + kind
export async function readCachedProfileImage(identity: string, kind: ProfileImageKind, version: number | string): Promise<Blob | null> {
  try {
    const record = await ClientBackgroundStorage.get(imageKey(identity, kind))
    return record?.fileName === String(version) && record.blob instanceof Blob ? record.blob : null
  } catch { return null }
}
export async function writeCachedProfileImage(identity: string, kind: ProfileImageKind, version: number | string, blob: Blob | null) {
  try {
    const clientKey = imageKey(identity, kind)
    if (!blob) { await ClientBackgroundStorage.remove(clientKey); return }
    await ClientBackgroundStorage.save({ clientKey, blob, fileName: String(version), mimeType: blob.type,
      size: blob.size, overlayOpacity: 0, updatedAt: new Date().toISOString() })
  } catch { /* do not block UI when browser storage is unavailable */ }
}

/** A successful image mutation returns HTTP 204 without its server version.
 * Use a provisional local version until the next canonical snapshot arrives. */
export async function cacheLocalProfileImage(identity: string, kind: ProfileImageKind, blob: Blob | null) {
  const provisionalVersion = -1
  await writeCachedProfileImage(identity, kind, provisionalVersion, blob)
  const snapshot = readCachedProfile(identity)?.snapshot ?? emptyLocalProfile()
  const field = kind + 'Version' as 'avatarVersion' | 'mascotVersion' | 'backgroundVersion'
  const flag = kind === 'avatar' ? 'hasAvatar' : kind === 'mascot' ? 'hasMascot' : 'hasBackground'
  writeCachedProfile(identity, { ...snapshot, [field]: provisionalVersion, [flag]: blob !== null }, true)
}
