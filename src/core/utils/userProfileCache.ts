import { ClientBackgroundStorage } from '@/core/utils/clientBackgroundStorage'
import type { UserProfileSnapshot, ProfileImageKind } from '@/core/services/userProfileService'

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
export function invalidateCachedProfile(identity: string) {
  const cached = readCachedProfile(identity)
  if (cached) writeCachedProfile(identity, cached.snapshot, true)
}
const imageKey = (identity: string, kind: ProfileImageKind) => ownerKey(identity) + ':' + kind
export async function readCachedProfileImage(identity: string, kind: ProfileImageKind, version: number): Promise<Blob | null> {
  try {
    const record = await ClientBackgroundStorage.get(imageKey(identity, kind))
    return record?.fileName === String(version) && record.blob instanceof Blob ? record.blob : null
  } catch { return null }
}
export async function writeCachedProfileImage(identity: string, kind: ProfileImageKind, version: number, blob: Blob | null) {
  try {
    const clientKey = imageKey(identity, kind)
    if (!blob) { await ClientBackgroundStorage.remove(clientKey); return }
    await ClientBackgroundStorage.save({ clientKey, blob, fileName: String(version), mimeType: blob.type,
      size: blob.size, overlayOpacity: 0, updatedAt: new Date().toISOString() })
  } catch { /* do not block UI when browser storage is unavailable */ }
}
