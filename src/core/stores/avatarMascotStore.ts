import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { currentProfileIdentity, deleteProfileImage, queueProfileSection, uploadProfileImage, type ProfilePatch } from '@/core/services/userProfileService'
import { MASCOT_ACCESSORIES, MASCOT_ACCESSORY_SLOT, normalizeMascotAccessories, type MascotAccessory } from '@/shared/components/atoms/mascotAccessoryCatalog'

export type MascotMovement = 'fixed' | 'roam'
export { MASCOT_ACCESSORIES } from '@/shared/components/atoms/mascotAccessoryCatalog'
export type { MascotAccessory } from '@/shared/components/atoms/mascotAccessoryCatalog'
export interface MascotPosition { x: number; y: number }

const DEFAULT_POSITION: MascotPosition = { x: 0.88, y: 0.72 }
const KEY_PREFIX = 'dhole.blobatar.mascot.v1:'
const DEFAULT_NAME = 'Blobatar'

function normalizeName(value: string): string {
  return value.trim().slice(0, 32) || DEFAULT_NAME
}

function normalizedPosition(value: MascotPosition): MascotPosition {
  return {
    x: Math.max(0, Math.min(1, Number.isFinite(value.x) ? value.x : DEFAULT_POSITION.x)),
    y: Math.max(0, Math.min(1, Number.isFinite(value.y) ? value.y : DEFAULT_POSITION.y)),
  }
}

/** Per-account preferences, with legacy user-keyed cache for migration. */
export const useAvatarMascotStore = defineStore('avatarMascot', () => {
  const userId = ref<string | null>(null)
  const photo = ref<string | null>(null)
  const mascotPhoto = ref<string | null>(null)
  const name = ref(DEFAULT_NAME)
  const movement = ref<MascotMovement>('fixed')
  const accessories = ref<Exclude<MascotAccessory, 'none'>[]>([])
  // Preserve the historical single-accessory API for older consumers.
  const accessory = computed<MascotAccessory>(() => accessories.value[0] ?? 'none')
  const visible = ref(true)
  const position = ref<MascotPosition>({ ...DEFAULT_POSITION })
  let consumers = 0

  function keyFor(kind: 'photo' | 'name' | 'movement' | 'visible' | 'position' | 'accessory' | 'accessories'): string | null {
    return userId.value ? KEY_PREFIX + encodeURIComponent(userId.value) + ':' + kind : null
  }

  function read(kind: Parameters<typeof keyFor>[0]): string | null {
    const key = keyFor(kind)
    if (!key || typeof window === 'undefined') return null
    try { return window.localStorage.getItem(key) } catch { return null }
  }

  function write(kind: Parameters<typeof keyFor>[0], value: string | null) {
    const key = keyFor(kind)
    if (!key || typeof window === 'undefined') return
    // The photo upload must report quota errors rather than pretending to save.
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  }

  function hydrate() {
    const savedPhoto = read('photo')
    photo.value = savedPhoto && /^data:image\/(?:png|jpeg|webp);base64,/i.test(savedPhoto)
      ? savedPhoto : null
    name.value = normalizeName(read('name') ?? DEFAULT_NAME)
    movement.value = read('movement') === 'roam' ? 'roam' : 'fixed'
    // Upgrade existing browser data transparently; only the explicit multi-select key wins.
    const storedAccessories = read('accessories')
    try {
      const parsed: unknown = storedAccessories === null ? null : JSON.parse(storedAccessories)
      accessories.value = normalizeMascotAccessories(Array.isArray(parsed) ? parsed : [read('accessory')])
    } catch {
      accessories.value = normalizeMascotAccessories([read('accessory')])
    }
    visible.value = read('visible') !== 'false'
    try {
      const saved = JSON.parse(read('position') || 'null')
      position.value = saved && typeof saved.x === 'number' && typeof saved.y === 'number'
        ? normalizedPosition(saved) : { ...DEFAULT_POSITION }
    } catch {
      position.value = { ...DEFAULT_POSITION }
    }
  }

  function selectUser(value: string | number | null | undefined) {
    const next = String(value ?? '').trim() || null
    if (userId.value === next) return
    userId.value = next
    mascotPhoto.value = null
    hydrate()
  }

  function applyProfile(data: ProfilePatch = {}, avatarImage?: string | null, mascotImage?: string | null) {
    name.value = normalizeName(typeof data.name === 'string' ? data.name : DEFAULT_NAME)
    movement.value = data.movement === 'roam' ? 'roam' : 'fixed'
    accessories.value = normalizeMascotAccessories(Array.isArray(data.accessories) ? data.accessories : [])
    visible.value = data.visible !== false
    const saved = data.position as Partial<MascotPosition> | null
    position.value = saved && typeof saved.x === 'number' && typeof saved.y === 'number'
      ? normalizedPosition({ x: saved.x, y: saved.y }) : { ...DEFAULT_POSITION }
    if (avatarImage !== undefined) photo.value = avatarImage
    if (mascotImage !== undefined) mascotPhoto.value = mascotImage
  }

  async function setPhoto(dataUrl: string | null, kind: 'avatar' | 'mascot' = 'avatar') {
    if (dataUrl !== null &&
      (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(dataUrl) || dataUrl.length > 750_000))
      throw new Error('Invalid or oversized profile image')
    const identity = currentProfileIdentity()
    if (!identity) throw new Error('No active profile session')
    if (dataUrl === null) await deleteProfileImage(kind)
    else {
      const image = await (await fetch(dataUrl)).blob()
      if (currentProfileIdentity() !== identity) throw new Error('Profile session changed')
      await uploadProfileImage(kind, image)
    }
    if (currentProfileIdentity() !== identity) return
    if (kind === 'avatar') {
      try { write('photo', dataUrl) } catch { /* server remains authoritative */ }
      photo.value = dataUrl
    } else mascotPhoto.value = dataUrl
  }

  function setName(value: string) {
    name.value = normalizeName(value)
    write('name', name.value)
    queueProfileSection('mascot', { name: name.value })
  }

  function setMovement(value: MascotMovement) {
    movement.value = value === 'roam' ? 'roam' : 'fixed'
    write('movement', movement.value)
    queueProfileSection('mascot', { movement: movement.value })
  }

  function setAccessories(values: readonly MascotAccessory[]) {
    accessories.value = normalizeMascotAccessories(values)
    write('accessories', JSON.stringify(accessories.value))
    write('accessory', accessories.value[0] ?? 'none')
    queueProfileSection('mascot', { accessories: accessories.value })
  }

  function toggleAccessory(value: MascotAccessory) {
    if (value === 'none') { setAccessories([]); return }
    if (accessories.value.includes(value)) {
      setAccessories(accessories.value.filter(kind => kind !== value))
      return
    }
    const slot = MASCOT_ACCESSORY_SLOT[value]
    setAccessories([...accessories.value.filter(kind => MASCOT_ACCESSORY_SLOT[kind] !== slot), value])
  }

  /** Backwards-compatible replacement of all accessories by one selected item. */
  function setAccessory(value: MascotAccessory) {
    setAccessories(MASCOT_ACCESSORIES.includes(value) ? [value] : [])
  }

  function setVisible(value: boolean) {
    visible.value = Boolean(value)
    write('visible', String(visible.value))
    queueProfileSection('mascot', { visible: visible.value })
  }

  function setPosition(value: MascotPosition, persist = true) {
    position.value = normalizedPosition(value)
    if (persist) {
      write('position', JSON.stringify(position.value))
      queueProfileSection('mascot', { position: position.value })
    }
  }

  function handleStorage(event: StorageEvent) {
    if (userId.value) return // Auth is authoritative for signed-in preferences.
    if (userId.value && event.key?.startsWith(KEY_PREFIX + encodeURIComponent(userId.value) + ':'))
      hydrate()
  }

  function start() {
    if (typeof window === 'undefined') return
    consumers += 1
    if (consumers === 1) window.addEventListener('storage', handleStorage)
  }

  function stop() {
    consumers = Math.max(0, consumers - 1)
    if (consumers === 0 && typeof window !== 'undefined')
      window.removeEventListener('storage', handleStorage)
  }

  return { userId, photo, mascotPhoto, name, movement, accessory, accessories, visible, position,
    selectUser, applyProfile, setPhoto, setName, setMovement, setAccessory, setAccessories, toggleAccessory, setVisible, setPosition, start, stop }
})
