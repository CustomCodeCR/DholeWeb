import { AUTH_SCOPES } from '@/core/auth/scopes'
export const PROFILE_SCOPES = AUTH_SCOPES.profile
import { resolveGatewayBaseUrl } from '@/core/api/sameOriginGateway'
import { useAuthStore } from '@/core/stores/authStore'
import { shallowRef } from 'vue'
import { invalidateCachedProfile, cacheLocalProfilePatch, cacheLocalProfileImage } from '@/core/utils/userProfileCache'
import { readPendingProfile, rememberPendingProfile, acknowledgePendingProfile } from '@/core/utils/localProfilePreferences'

export type ProfileSection = 'theme' | 'avatar' | 'mascot' | 'background' | 'locale' | 'shortcuts' | 'workspace'
export type ProfileImageKind = 'avatar' | 'mascot' | 'background'
export type ProfilePatch = Record<string, unknown>
export interface UserProfileSnapshot {
  preferences: Partial<Record<ProfileSection, ProfilePatch>>
  revision: number
  hasAvatar: boolean
  hasMascot: boolean
  hasBackground: boolean
  avatarVersion: number
  mascotVersion: number
  backgroundVersion: number
}
const BASE = resolveGatewayBaseUrl(import.meta.env.VITE_API_URL as string | undefined)
const PROFILE = '/api/auth/profile/me'

export function canUseProfile(scope: string) {
  const auth = useAuthStore()
  return !!currentProfileIdentity() && auth.hasScope(scope)
}
class ProfilePermissionError extends Error {}
function requireProfileScope(scope: string) {
  if (!canUseProfile(scope)) throw new ProfilePermissionError('Profile permission denied')
}
function requestScope(path: string, method: string): string {
  if (path === '' && method === 'GET') return PROFILE_SCOPES.view
  if (path.startsWith('/preferences/') && method === 'PUT') return PROFILE_SCOPES.preferencesEdit
  if (path.startsWith('/images/')) {
    if (method === 'GET') return PROFILE_SCOPES.imagesView
    if (method === 'PUT') return PROFILE_SCOPES.imagesEdit
    if (method === 'DELETE') return PROFILE_SCOPES.imagesDelete
  }
  throw new ProfilePermissionError('Unknown profile operation')
}
export const profileWorkspace = shallowRef<ProfilePatch>({})
export function currentProfileIdentity(): string | null {
  const auth = useAuthStore()
  return auth.isAuthenticated && !auth.isImpersonating && auth.userId && auth.sessionId
    ? auth.userId + ':' + auth.sessionId : null
}
async function request(path: string, method: string, body?: BodyInit, contentType?: string) {
  const identity = currentProfileIdentity()
  if (!identity) throw new Error('No active profile session')
  const auth = useAuthStore()
  const scope = requestScope(path, method)
  requireProfileScope(scope)
  const token = await auth.ensureValidAccessToken()
  if (!token || currentProfileIdentity() !== identity) throw new Error('Profile session changed')
  requireProfileScope(scope)
  const response = await fetch(BASE + PROFILE + path, {
    method, body, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, ...(contentType ? { 'Content-Type': contentType } : {}) },
  })
  if (currentProfileIdentity() !== identity) throw new Error('Profile session changed')
  requireProfileScope(scope)
  if (response.status === 403) throw new ProfilePermissionError('Profile permission denied')
  if (!response.ok) throw new Error('Profile HTTP ' + response.status)
  return response
}
export async function readUserProfile(): Promise<UserProfileSnapshot> {
  return (await request('', 'GET')).json()
}
let mutationEpoch = 0
let owner: string | null = null
let pending = new Map<ProfileSection, ProfilePatch>()
let timer: ReturnType<typeof setTimeout> | undefined
let draining: string | null = null
let activeFlush: Promise<void> | null = null
let directWrites = 0
let failures = 0
export function profileEpoch() { return mutationEpoch }
export function profileHasPending() {
  return owner !== null && owner === currentProfileIdentity() && ((canUseProfile(PROFILE_SCOPES.preferencesEdit) && (pending.size > 0 || draining === owner)) || directWrites > 0)
}
export function resetProfileQueue(identity: string | null) {
  if (owner === identity) return
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
  owner = identity
  pending = new Map(identity ? Object.entries(readPendingProfile(identity)) as [ProfileSection, ProfilePatch][] : [])
  draining = null
  activeFlush = null
  directWrites = 0
  failures = 0
  mutationEpoch++
  if (identity && pending.size && canUseProfile(PROFILE_SCOPES.preferencesEdit)) schedule(200)
}
async function writeSection(section: ProfileSection, patch: ProfilePatch) {
  await request('/preferences/' + section, 'PUT', JSON.stringify(patch), 'application/json')
}
function notifyError() { window.dispatchEvent(new CustomEvent('dhole:profile:save-failed')) }
function notifySaved() { window.dispatchEvent(new CustomEvent('dhole:profile:changed')) }
function schedule(delay: number) {
  if (timer !== undefined) clearTimeout(timer)
  timer = setTimeout(() => { timer = undefined; void flushProfileQueue() }, delay)
}
export function queueProfileSection(section: ProfileSection, patch: ProfilePatch) {
  const identity = currentProfileIdentity()
  if (!identity) return
  if (!canUseProfile(PROFILE_SCOPES.preferencesEdit)) { notifyError(); return }
  resetProfileQueue(identity)
  invalidateCachedProfile(identity)
  mutationEpoch++
  const copy = JSON.parse(JSON.stringify(patch)) as ProfilePatch
  rememberPendingProfile(identity, section, copy)
  cacheLocalProfilePatch(identity, section, copy)
  pending.set(section, { ...pending.get(section), ...copy })
  failures = 0
  schedule(200)
}
export function flushProfileQueue(): Promise<void> {
  if (activeFlush) return activeFlush
  const task = drainProfileQueue()
  activeFlush = task
  void task.finally(() => { if (activeFlush === task) activeFlush = null })
  return task
}
async function drainProfileQueue() {
  const identity = currentProfileIdentity()
  if (!identity || owner !== identity || draining === identity || !canUseProfile(PROFILE_SCOPES.preferencesEdit)) return
  draining = identity
  try {
    while (owner === identity && currentProfileIdentity() === identity && pending.size && canUseProfile(PROFILE_SCOPES.preferencesEdit)) {
      const [section, patch] = pending.entries().next().value as [ProfileSection, ProfilePatch]
      try {
        await writeSection(section, patch)
        if (owner !== identity || currentProfileIdentity() !== identity) return
        acknowledgePendingProfile(identity, section, patch)
        if (pending.get(section) === patch) pending.delete(section)
        failures = 0
      } catch (error) {
        if (owner !== identity || currentProfileIdentity() !== identity) return
        pending.set(section, { ...patch, ...pending.get(section) })
        if (++failures === 1) notifyError()
        if (!(error instanceof ProfilePermissionError) && canUseProfile(PROFILE_SCOPES.preferencesEdit) && failures <= 5) schedule(Math.min(30_000, 1000 * 2 ** failures))
        return
      }
    }
  } finally {
    if (owner === identity && draining === identity) {
      draining = null
      if (!pending.size) notifySaved()
    }
  }
}
async function mutate(action: () => Promise<unknown>) {
  const identity = currentProfileIdentity()
  if (!identity) throw new Error('No active profile session')
  resetProfileQueue(identity)
  mutationEpoch++
  directWrites++
  try { await action() }
  finally {
    if (owner === identity) {
      directWrites--
      if (!profileHasPending()) notifySaved()
    }
  }
}
export async function saveProfileSection(section: ProfileSection, patch: ProfilePatch) {
  const identity = currentProfileIdentity()
  if (!identity) throw new Error('No active profile session')
  requireProfileScope(PROFILE_SCOPES.preferencesEdit)
  queueProfileSection(section, patch)
  await flushProfileQueue()
  if (currentProfileIdentity() !== identity || pending.has(section)) throw new Error('Profile saved locally; synchronization pending')
}
export const uploadProfileImage = (kind: ProfileImageKind, blob: Blob) =>
  mutate(async () => {
    const identity = currentProfileIdentity()!
    invalidateCachedProfile(identity)
    await request('/images/' + kind, 'PUT', blob, blob.type)
    await cacheLocalProfileImage(identity, kind, blob)
  })
export const deleteProfileImage = (kind: ProfileImageKind) =>
  mutate(async () => {
    const identity = currentProfileIdentity()!
    invalidateCachedProfile(identity)
    await request('/images/' + kind, 'DELETE')
    await cacheLocalProfileImage(identity, kind, null)
  })
export async function readProfileImage(kind: ProfileImageKind): Promise<Blob> {
  return (await request('/images/' + kind, 'GET')).blob()
}
export function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
