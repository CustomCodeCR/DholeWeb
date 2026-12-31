import type { AppearanceSettings } from '../services/userProfileService'

export const appearanceImageTypes = ['image/jpeg', 'image/png', 'image/webp']
export const appearanceImageLimit = 25 * 1024 * 1024
export const appearanceFileLimit = Math.ceil(appearanceImageLimit / 3) * 4 + 64 * 1024
export const isAppearanceColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const onlyKeys = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).every(key => keys.includes(key))

const optionalRange = (value: unknown, max: number) =>
  value == null || typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max

const optionalColor = (value: unknown) => value == null || isAppearanceColor(value)

export interface AppearanceThemeFile extends Omit<AppearanceSettings, 'backgroundId'> {
  formatVersion: 1
  name: string
  image?: { type: string; base64: string }
}

export function parseAppearanceTheme(text: string): AppearanceThemeFile {
  const file: unknown = JSON.parse(text)
  if (!isObject(file) || !onlyKeys(file, ['formatVersion', 'name', 'theme', 'background', 'image']) ||
      file.formatVersion !== 1 || typeof file.name !== 'string' || !file.name.trim() || file.name.trim().length > 120)
    throw new Error('Invalid theme file')
  const { theme, background, image } = file
  if (!isObject(theme) || !onlyKeys(theme, ['mode', 'primaryColor', 'textColors', 'liquidBlur', 'glassEnabled', 'glassOpacity']) ||
      (theme.mode != null && !['light', 'dark', 'system'].some(mode => mode === theme.mode)) ||
      !optionalColor(theme.primaryColor) || !optionalRange(theme.liquidBlur, 48) || !optionalRange(theme.glassOpacity, 100) ||
      (theme.glassEnabled != null && typeof theme.glassEnabled !== 'boolean') ||
      (theme.textColors != null && (!isObject(theme.textColors) || !onlyKeys(theme.textColors, ['light', 'dark']) ||
        !Object.values(theme.textColors).every(optionalColor))))
    throw new Error('Invalid theme settings')
  if (!isObject(background) || !onlyKeys(background, ['overlayOpacity', 'fileName']) ||
      !optionalRange(background.overlayOpacity, 0.95) ||
      (background.fileName != null && (typeof background.fileName !== 'string' || background.fileName.length > 250)))
    throw new Error('Invalid background settings')
  if (image === undefined) return { formatVersion: 1, name: file.name.trim(), theme, background }
  if (!isObject(image) || !onlyKeys(image, ['type', 'base64']) || typeof image.type !== 'string' ||
      !appearanceImageTypes.includes(image.type) || typeof image.base64 !== 'string' ||
      !image.base64 || image.base64.length > Math.ceil(appearanceImageLimit / 3) * 4 ||
      image.base64.length % 4 !== 0 || /[^a-z0-9+/=]/i.test(image.base64))
    throw new Error('Invalid background image')
  return { formatVersion: 1, name: file.name.trim(), theme, background, image: { type: image.type, base64: image.base64 } }
}

export function appearanceContrast(foreground: string, background: string) {
  const luminance = (hex: string) => [1, 3, 5].reduce((value, offset, index) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255
    const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    return value + linear * [0.2126, 0.7152, 0.0722][index]!
  }, 0)
  const a = luminance(foreground)
  const b = luminance(background)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

export function hasAppearanceContrastIssue(theme: Record<string, unknown>, defaultPrimaryColor: string) {
  const colors = isObject(theme.textColors) ? theme.textColors : {}
  const customPrimary = isAppearanceColor(theme.primaryColor) ? theme.primaryColor : null
  const primary = customPrimary ?? defaultPrimaryColor
  return (['light', 'dark'] as const).some(mode => {
    const customText = isAppearanceColor(colors[mode]) ? colors[mode] : null
    const normalText = customText ?? (mode === 'light' ? '#030202' : '#ffffff')
    return appearanceContrast(normalText, mode === 'light' ? '#ffffff' : '#18181b') < 4.5 ||
      Boolean(customText || customPrimary) && appearanceContrast(customText ?? '#ffffff', primary) < 4.5
  })
}
