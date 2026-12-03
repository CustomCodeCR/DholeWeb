import { resolveGatewayBaseUrl } from '@/core/api/sameOriginGateway'
import { useAuthStore } from '@/core/stores/authStore'
import { shallowRef } from 'vue'
import { invalidateCachedProfile } from '@/core/utils/userProfileCache'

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
  const token = await auth.ensureValidAccessToken()
  if (!token || currentProfileIdentity() !== identity) throw new Error('Profile session changed')
  const response = await fetch(BASE + PROFILE + path, {
    method, body, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, ...(contentType ? { 'Content-Type': contentType } : {}) },
  })
  if (currentProfileIdentity() !== identity) throw new Error('Profile session changed')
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
let directWrites = 0
let failures = 0
export function profileEpoch() { return mutationEpoch }
export function profileHasPending() {
  return owner !== null && owner === currentProfileIdentity() && (pending.size > 0 || draining === owner || directWrites > 0)
}
export function resetProfileQueue(identity: string | null) {
  if (owner === identity) return
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
  owner = identity
  pending = new Map()
  draining = null
  directWrites = 0
  failures = 0
  mutationEpoch++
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
  resetProfileQueue(identity)
  invalidateCachedProfile(identity)
  mutationEpoch++
  const copy = JSON.parse(JSON.stringify(patch)) as ProfilePatch
  pending.set(section, { ...pending.get(section), ...copy })
  failures = 0
  schedule(200)
}
export async function flushProfileQueue() {
  const identity = currentProfileIdentity()
  if (!identity || owner !== identity || draining === identity) return
  draining = identity
  try {
    while (owner === identity && currentProfileIdentity() === identity && pending.size) {
      const [section, patch] = pending.entries().next().value as [ProfileSection, ProfilePatch]
      pending.delete(section)
      try {
        await writeSection(section, patch)
        failures = 0
      } catch {
        if (owner !== identity || currentProfileIdentity() !== identity) return
        pending.set(section, { ...patch, ...pending.get(section) })
        if (++failures === 1) notifyError()
        if (failures <= 5) schedule(Math.min(30_000, 1000 * 2 ** failures))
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
export const saveProfileSection = (section: ProfileSection, patch: ProfilePatch) =>
  mutate(() => writeSection(section, patch))
export const uploadProfileImage = (kind: ProfileImageKind, blob: Blob) =>
  mutate(() => request('/images/' + kind, 'PUT', blob, blob.type))
export const deleteProfileImage = (kind: ProfileImageKind) =>
  mutate(() => request('/images/' + kind, 'DELETE'))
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
