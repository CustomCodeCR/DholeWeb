import { defineStore } from 'pinia'
import { ref } from 'vue'
import { queueProfileSection, type ProfilePatch } from '@/core/services/userProfileService'

export const AVATAR_EXPRESSIONS = [
  'mad', 'happy', 'sad', 'surprised', 'wink', 'sleepy', 'smug',
  'unsure', 'scared', 'love', 'shy', 'sick', 'thinking', 'idle',
  'stressed', 'tired', 'resigned',
  'achicopalado', 'emperrado', 'emocionado', 'nostalgico', 'desesperado',
  'aburrido', 'pereza', 'celoso', 'avergonzado', 'culpable',
  'orgulloso', 'curioso', 'asqueado', 'preocupado', 'decepcionado',
  'irritado', 'impaciente', 'ojosLlorosos', 'arrogante', 'melancolico',
  'humillado', 'miserable', 'abrumado', 'vulnerable', 'rechazado',
  'desilusionado', 'alarmado', 'horrorizado', 'pasmado', 'irritable',
  'desconcertado', 'desmotivado', 'resentido', 'agobiado', 'temeroso',
  'incomodo',
  'cringe', 'burlon', 'picaro', 'paranoico', 'disociado',
] as const

export type AvatarExpression = (typeof AVATAR_EXPRESSIONS)[number]
export const AVATAR_AUTO_INTERVAL_MS = 30_000

// A single store keeps the topbar and Appearance preview synchronized.
export const useAvatarAppearanceStore = defineStore('avatarAppearance', () => {
  const userId = ref<string | null>(null)
  const expression = ref<AvatarExpression | null>(null)
  const automatic = ref(true)

  let consumers = 0
  let rotationTimer: ReturnType<typeof setInterval> | null = null
  let reducedMotionQuery: MediaQueryList | null = null

  const keyFor = (kind: 'mode' | 'expression') =>
    userId.value ? 'dhole.blobatar.' + kind + '.v1:' + encodeURIComponent(userId.value) : null

  function readSetting(key: string | null): string | null {
    if (!key || typeof window === 'undefined') return null
    try { return window.localStorage.getItem(key) } catch { return null }
  }

  function saveSetting(key: string | null, value: string) {
    if (!key || typeof window === 'undefined') return
    try { window.localStorage.setItem(key, value) } catch { /* Storage may be disabled. */ }
  }

  function stopRotation() {
    if (rotationTimer !== null) clearInterval(rotationTimer)
    rotationTimer = null
  }

  function rotate() {
    const current = AVATAR_EXPRESSIONS.indexOf(expression.value as AvatarExpression)
    expression.value = AVATAR_EXPRESSIONS[(current + 1) % AVATAR_EXPRESSIONS.length] ?? 'mad'
    saveSetting(keyFor('expression'), expression.value)
  }

  function syncRotation() {
    stopRotation()
    if (consumers < 1 || !userId.value || !automatic.value ||
        typeof document === 'undefined' || document.hidden || reducedMotionQuery?.matches) return
    rotationTimer = setInterval(rotate, AVATAR_AUTO_INTERVAL_MS)
  }

  function selectUser(id: string | number | null | undefined) {
    const nextId = String(id ?? '').trim() || null
    if (userId.value === nextId) return
    stopRotation()
    userId.value = nextId
    automatic.value = readSetting(keyFor('mode')) !== 'fixed'
    const saved = readSetting(keyFor('expression'))
    expression.value = AVATAR_EXPRESSIONS.find((mood) => mood === saved) ?? null
    syncRotation()
  }

  function applyProfile(data: ProfilePatch = {}) {
    automatic.value = data.automatic !== false
    expression.value = AVATAR_EXPRESSIONS.find(mood => mood === data.expression) ?? null
    syncRotation()
  }

  function setAutomatic(value: boolean) {
    automatic.value = value
    saveSetting(keyFor('mode'), value ? 'auto' : 'fixed')
    queueProfileSection('avatar', { automatic: value, expression: expression.value })
    syncRotation()
  }

  function setExpression(mood: AvatarExpression) {
    if (!AVATAR_EXPRESSIONS.includes(mood)) return
    expression.value = mood
    saveSetting(keyFor('expression'), mood)
    automatic.value = false
    saveSetting(keyFor('mode'), 'fixed')
    queueProfileSection('avatar', { automatic: false, expression: mood })
    syncRotation()
  }

  function nextExpression() {
    rotate()
    if (!automatic.value) queueProfileSection('avatar', { expression: expression.value })
    syncRotation()
  }

  function handleStorage(event: StorageEvent) {
    if (userId.value) return // Auth is authoritative for signed-in preferences.
    if (event.key === keyFor('mode')) automatic.value = event.newValue !== 'fixed'
    if (event.key === keyFor('expression')) {
      expression.value = AVATAR_EXPRESSIONS.find((mood) => mood === event.newValue) ?? null
    }
    if (event.key === keyFor('mode') || event.key === keyFor('expression')) syncRotation()
  }

  function start() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return
    consumers += 1
    if (consumers === 1) {
      reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
      reducedMotionQuery.addEventListener('change', syncRotation)
      document.addEventListener('visibilitychange', syncRotation)
      window.addEventListener('storage', handleStorage)
    }
    syncRotation()
  }

  function stop() {
    consumers = Math.max(0, consumers - 1)
    if (consumers || typeof window === 'undefined' || typeof document === 'undefined') return
    stopRotation()
    reducedMotionQuery?.removeEventListener('change', syncRotation)
    reducedMotionQuery = null
    document.removeEventListener('visibilitychange', syncRotation)
    window.removeEventListener('storage', handleStorage)
  }

  return { userId, expression, automatic, selectUser, applyProfile, setAutomatic, nextExpression, setExpression, start, stop }
})
