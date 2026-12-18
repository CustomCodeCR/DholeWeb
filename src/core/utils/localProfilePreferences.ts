import type { ProfilePatch, ProfileSection, UserProfileSnapshot } from '../services/userProfileService'

type Preferences = Partial<Record<ProfileSection, ProfilePatch>>
const JOURNAL = 'dhole.auth.profile.pending.v1:'
const DEVICE = 'dhole.erp.device-appearance.v1'
const userKey = (identity: string) => encodeURIComponent(identity.split(':')[0] ?? identity)
const sections: ProfileSection[] = ['theme', 'avatar', 'mascot', 'background', 'locale', 'shortcuts', 'workspace']
function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback } catch { return fallback }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage disabled or full */ }
}
export function readPendingProfile(identity: string): Preferences {
  const raw = read<Preferences>(JOURNAL + userKey(identity), {})
  return Object.fromEntries(sections.filter(s => raw?.[s] && typeof raw[s] === 'object' && !Array.isArray(raw[s])).map(s => [s, raw[s]]))
}
export function rememberPendingProfile(identity: string, section: ProfileSection, patch: ProfilePatch) {
  const current = readPendingProfile(identity)
  current[section] = { ...current[section], ...patch }
  write(JOURNAL + userKey(identity), current)
}
export function acknowledgePendingProfile(identity: string, section: ProfileSection, sent: ProfilePatch) {
  const current = readPendingProfile(identity)
  const remaining = { ...current[section] }
  for (const key of Object.keys(sent)) {
    if (JSON.stringify(remaining[key]) === JSON.stringify(sent[key])) delete remaining[key]
  }
  if (Object.keys(remaining).length) current[section] = remaining
  else delete current[section]
  write(JOURNAL + userKey(identity), current)
}
export function mergeLocalPreferences(base: Preferences, overlay: Preferences): Preferences {
  const result = { ...base }
  for (const section of sections) {
    if (overlay[section]) result[section] = { ...result[section], ...overlay[section] }
  }
  return result
}
export function emptyLocalProfile(): UserProfileSnapshot {
  return { preferences: {}, revision: 0, hasAvatar: false, hasMascot: false, hasBackground: false,
    avatarVersion: 0, mascotVersion: 0, backgroundVersion: 0 }
}
// Only non-identifying presentation preferences are visible on the signed-out screen.
export function readDeviceAppearance(): Pick<Preferences, 'theme' | 'locale'> {
  const raw = read<Preferences>(DEVICE, {})
  return { theme: sanitizeDeviceTheme(raw?.theme), locale: validLocale(raw?.locale) }
}
function validColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
}
function sanitizeDeviceTheme(theme: ProfilePatch | undefined): ProfilePatch {
  const result: ProfilePatch = {}
  if (!theme || typeof theme !== 'object') return result
  if (theme.mode === 'light' || theme.mode === 'dark' || theme.mode === 'system') result.mode = theme.mode
  if (typeof theme.liquidBlur === 'number' && Number.isFinite(theme.liquidBlur)) result.liquidBlur = Math.min(48, Math.max(0, theme.liquidBlur))
  if (typeof theme.glassEnabled === 'boolean') result.glassEnabled = theme.glassEnabled
  if (typeof theme.glassOpacity === 'number' && Number.isFinite(theme.glassOpacity)) result.glassOpacity = Math.min(100, Math.max(0, theme.glassOpacity))
  if (validColor(theme.primaryColor) || theme.primaryColor === null) result.primaryColor = theme.primaryColor
  if (theme.textColors && typeof theme.textColors === 'object') {
    const colors = theme.textColors as ProfilePatch
    result.textColors = Object.fromEntries(['light','dark'].filter(key => validColor(colors[key]) || colors[key] === null).map(key => [key, colors[key]]))
  }
  return result
}
function validLocale(locale: ProfilePatch | undefined): ProfilePatch {
  return locale?.locale === 'es' || locale?.locale === 'en' ? { locale: locale.locale } : {}
}
export function resolveAppearancePrimaryColor(corporateColor: string, personalColor: string | null, authenticated: boolean): string {
  const deviceColor = readDeviceAppearance().theme?.primaryColor
  return (authenticated ? (validColor(personalColor) ? personalColor : corporateColor)
    : validColor(deviceColor) ? deviceColor : corporateColor)
}
export function rememberDeviceAppearance(preferences: Preferences, replace = false) {
  const theme = preferences.theme
  const locale = preferences.locale
  const existing = replace ? { theme: {}, locale: {} } : readDeviceAppearance()
  const allowed = sanitizeDeviceTheme(theme)
  const language = validLocale(locale)
  write(DEVICE, { theme: { ...existing.theme, ...allowed }, locale: Object.keys(language).length ? language : existing.locale })
}
