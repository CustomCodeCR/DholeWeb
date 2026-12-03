import { defineStore } from 'pinia'
import { currentProfileIdentity, queueProfileSection, type ProfilePatch } from '@/core/services/userProfileService'

export type LocaleCode = 'es' | 'en'

const STORAGE_KEY = 'dhole.locale'

function savedLocale(): LocaleCode {
  const stored = localStorage.getItem(STORAGE_KEY)
  return stored === 'en' ? 'en' : 'es'
}

export const useLocale = defineStore('locale', {
  state: () => ({
    locale: savedLocale(),
  }),

  actions: {
    getLocale(): LocaleCode {
      return this.locale
    },

    applyProfile(data: ProfilePatch = {}) { this.locale = data.locale === 'en' ? 'en' : 'es' },
    importLegacyPreferences() { this.setLocale(savedLocale()) },
    setLocale(locale: LocaleCode) {
      this.locale = locale
      if (!currentProfileIdentity()) localStorage.setItem(STORAGE_KEY, locale)
      queueProfileSection('locale', { locale })
    },

    toggleLocale() {
      this.setLocale(this.locale === 'es' ? 'en' : 'es')
    },
  },
})
