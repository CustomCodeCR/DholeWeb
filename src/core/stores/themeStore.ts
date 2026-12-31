// src/core/stores/themeStore.ts

import { defineStore } from 'pinia'
import { type ProfilePatch } from '@/core/services/userProfileService'

export type ThemeMode = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'dhole.theme'
const LIQUID_BLUR_STORAGE_KEY = 'dhole.liquidBlur'
const GLASS_ENABLED_KEY = 'dhole.glassEnabled'
const GLASS_OPACITY_KEY = 'dhole.glassOpacity'
const DEFAULT_GLASS_OPACITY = 50
const TEXT_COLOR_STORAGE_KEY = 'dhole.textColor'
const TEXT_COLOR_LIGHT_STORAGE_KEY = 'dhole.textColor.light'
const TEXT_COLOR_DARK_STORAGE_KEY = 'dhole.textColor.dark'
let systemThemeListenerInitialized = false
const DEFAULT_LIQUID_BLUR = 26
const MIN_LIQUID_BLUR = 0
const MAX_LIQUID_BLUR = 48

function normalizeLiquidBlur(value: unknown): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return DEFAULT_LIQUID_BLUR
  return Math.min(MAX_LIQUID_BLUR, Math.max(MIN_LIQUID_BLUR, Math.round(parsed)))
}

function applyLiquidBlur(value: number) {
  const blur = normalizeLiquidBlur(value)
  const strongBlur = Math.round(blur * 1.23)
  document.documentElement.style.setProperty('--dh-blur', `${blur}px`)
  document.documentElement.style.setProperty('--dh-blur-strong', `${strongBlur}px`)
}

function normalizeGlassOpacity(value: unknown): number {
  if (value == null || value === '') return DEFAULT_GLASS_OPACITY
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, Math.round(parsed))) : DEFAULT_GLASS_OPACITY
}

export function glassSurfaceWeights(opacity: number) {
  return {
    '--dh-glass-base-weight': `${opacity < 50 ? 70 + opacity * 0.6 : 100}%`,
    '--dh-glass-solid-weight': `${Math.max(0, (opacity - 50) * 2)}%`,
  }
}

function applyGlass(enabled: boolean, opacity: number, blur: number) {
  const root = document.documentElement
  root.classList.toggle('dh-glass-disabled', !enabled)
  // Midpoint preserves the original theme-specific surface. The lower half
  // retains at least 70% of that surface for legibility.
  for (const [name, weight] of Object.entries(glassSurfaceWeights(opacity))) root.style.setProperty(name, weight)
  applyLiquidBlur(enabled ? blur : 0)
}

function normalizeTextColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())
    ? value.trim().toLowerCase()
    : null
}

function applyTextColor(value: string | null) {
  const root = document.documentElement
  const color = normalizeTextColor(value)
  if (!color) {
    for (const name of ['--dh-text', '--dh-text-soft', '--dh-text-muted', '--dh-on-primary']) {
      root.style.removeProperty(name)
    }
    return
  }

  const rgb = [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16)).join(' ')
  root.style.setProperty('--dh-text', color)
  root.style.setProperty('--dh-text-soft', `rgb(${rgb} / 0.78)`)
  root.style.setProperty('--dh-text-muted', `rgb(${rgb} / 0.56)`)
  root.style.setProperty('--dh-on-primary', color)
}

type TextColorMode = 'light' | 'dark'

function readTextColors(): Record<TextColorMode, string | null> {
  const colors = {
    light: normalizeTextColor(localStorage.getItem(TEXT_COLOR_LIGHT_STORAGE_KEY)),
    dark: normalizeTextColor(localStorage.getItem(TEXT_COLOR_DARK_STORAGE_KEY)),
  }

  // Preserve the previous single-color preference for the currently selected theme.
  const legacyColor = normalizeTextColor(localStorage.getItem(TEXT_COLOR_STORAGE_KEY))
  if (legacyColor) {
    const savedMode = localStorage.getItem(STORAGE_KEY)
    const currentTheme: TextColorMode = savedMode === 'light' || savedMode === 'dark'
      ? savedMode
      : getSystemTheme()
    if (!colors[currentTheme]) {
      colors[currentTheme] = legacyColor
    }
  }
  return colors
}

function getSystemTheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export const useThemeStore = defineStore('theme', {
  state: () => ({
    mode: 'system' as ThemeMode,
    liquidBlur: DEFAULT_LIQUID_BLUR,
    glassEnabled: true,
    glassOpacity: DEFAULT_GLASS_OPACITY,
    textColors: { light: null, dark: null } as Record<TextColorMode, string | null>,
    systemTheme: getSystemTheme(),
  }),

  getters: {
    resolvedTheme(state): 'light' | 'dark' {
      return state.mode === 'system' ? state.systemTheme : state.mode
    },
  },

  actions: {
    applyProfile(data: ProfilePatch = {}) {
      this.mode = data.mode === 'light' || data.mode === 'dark' ? data.mode : 'system'
      this.liquidBlur = data.liquidBlur == null ? DEFAULT_LIQUID_BLUR : normalizeLiquidBlur(data.liquidBlur)
      this.glassEnabled = data.glassEnabled !== false
      this.glassOpacity = normalizeGlassOpacity(data.glassOpacity)
      const colors = data.textColors as Partial<Record<TextColorMode, unknown>> | null
      this.textColors = { light: normalizeTextColor(colors?.light), dark: normalizeTextColor(colors?.dark) }
      this.applyTheme()
    },
    readLegacyAppearance() {
      const mode = localStorage.getItem(STORAGE_KEY)
      const blur = localStorage.getItem(LIQUID_BLUR_STORAGE_KEY)
      const legacy: ProfilePatch = {}
      if (mode === 'light' || mode === 'dark' || mode === 'system') legacy.mode = mode
      if (blur !== null) legacy.liquidBlur = normalizeLiquidBlur(blur)
      const glass = localStorage.getItem(GLASS_ENABLED_KEY)
      if (glass !== null) legacy.glassEnabled = glass !== 'false'
      const opacity = localStorage.getItem(GLASS_OPACITY_KEY)
      if (opacity !== null) legacy.glassOpacity = normalizeGlassOpacity(opacity)
      const colors = readTextColors()
      if (colors.light || colors.dark) legacy.textColors = {
        ...legacy.textColors as Record<string, unknown>,
        ...(colors.light ? { light: colors.light } : {}),
        ...(colors.dark ? { dark: colors.dark } : {}),
      }
      return legacy
    },
    applyTheme() {
      if (!systemThemeListenerInitialized) {
        const query = window.matchMedia('(prefers-color-scheme: dark)')
        query.addEventListener('change', (event) => {
          this.systemTheme = event.matches ? 'dark' : 'light'
          if (this.mode === 'system') this.applyTheme()
        })
        systemThemeListenerInitialized = true
      }

      this.systemTheme = getSystemTheme()
      const theme = this.resolvedTheme
      document.documentElement.classList.toggle('dark', theme === 'dark')
      applyGlass(this.glassEnabled, this.glassOpacity, this.liquidBlur)
      applyTextColor(this.textColors[theme])
    },

  },
})
