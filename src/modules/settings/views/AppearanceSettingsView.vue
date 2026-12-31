<script setup lang="ts">
import { Check, Palette, RotateCcw, Smile, X } from 'lucide-vue-next'
import PersonalThemesPanel from '../components/PersonalThemesPanel.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DhButton, DhSelect, DhInput, DhSwitch } from '@/shared/components/atoms'
import DhAvatar from '@/shared/components/atoms/DhAvatar.vue'
import DhMascotAccessory from '@/shared/components/atoms/DhMascotAccessory.vue'
import { DhCard } from '@/shared/components/molecules'
import { DhPageHeader } from '@/shared/components/organisms'
import { useThemeStore } from '@/core/stores/themeStore'
import { useAuthStore } from '@/core/stores/authStore'
import { AVATAR_EXPRESSIONS, useAvatarAppearanceStore, type AvatarExpression } from '@/core/stores/avatarAppearanceStore'
import { useAvatarMascotStore, type MascotMovement } from '@/core/stores/avatarMascotStore'
import { MASCOT_ACCESSORIES, MASCOT_ACCESSORY_CATEGORIES, MASCOT_ACCESSORY_CATEGORY, type MascotAccessory } from '@/shared/components/atoms/mascotAccessoryCatalog'
import { useLocale, type LocaleCode } from '@/core/stores/locale'
import { useShortcutStore } from '@/core/stores/shortcutStore'
import { useWorkspaceTabsStore } from '@/core/stores/workspaceTabsStore'
import { useToastStore } from '@/core/stores/toastStore'

const { t } = useI18n()
const themeStore = useThemeStore()
const toastStore = useToastStore()
const authStore = useAuthStore()
const avatarAppearance = useAvatarAppearanceStore()
const avatarMascot = useAvatarMascotStore()
const mascotNameDraft = ref('')
const profileFileInput = ref<HTMLInputElement | null>(null)
const mascotFileInput = ref<HTMLInputElement | null>(null)
const profileUploadBusy = ref(false)
const profileUploadError = ref('')
watch(() => avatarMascot.name, value => { mascotNameDraft.value = value }, { immediate: true })
const avatarPreviewTrigger = ref(0)
const avatarMoodLabel = computed(() => avatarAppearance.expression
  ? t('appearance.avatarMoods.' + avatarAppearance.expression)
  : t('appearance.avatarNeutral'),
)
const avatarExpressionOptions = computed(() => AVATAR_EXPRESSIONS.map(mood => ({ value: mood, label: t('appearance.avatarMoods.' + mood) })))
function selectAvatarExpression(value: string | number) {
  avatarAppearance.setExpression(value as AvatarExpression)
}
// Profile identity is coordinated by App.
onMounted(() => { avatarAppearance.start(); avatarMascot.start() })
onBeforeUnmount(() => { avatarAppearance.stop(); avatarMascot.stop() })
function cycleAvatarExpression() {
  avatarPreviewTrigger.value += 1
  avatarAppearance.nextExpression()
}
const mascotMovementOptions = computed(() => [
  { value: 'fixed', label: t('appearance.mascotFixed') },
  { value: 'roam', label: t('appearance.mascotRoaming') },
])

function setMascotMovement(value: string | number) {
  avatarMascot.setMovement(value as MascotMovement)
}

const mascotCategory = ref<(typeof MASCOT_ACCESSORY_CATEGORIES)[number]>('basic')
const mascotVisibleAccessories = computed(() => MASCOT_ACCESSORIES.filter(
  (kind): kind is Exclude<MascotAccessory, 'none'> => kind !== 'none' && MASCOT_ACCESSORY_CATEGORY[kind] === mascotCategory.value,
))

async function handleProfilePhotoChange(event: Event, kind: 'avatar' | 'mascot' = 'avatar') {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  profileUploadError.value = ''
  if (!/^(image\/jpeg|image\/png|image\/webp)$/.test(file.type) || file.size > 8 * 1024 * 1024) {
    profileUploadError.value = t('appearance.mascotImageError')
    return
  }
  profileUploadBusy.value = true
  const userId = authStore.userId
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new window.Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Cannot decode image'))
      image.src = objectUrl
    })
    const ratio = Math.min(1, 256 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas not available')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    await avatarMascot.setPhoto(canvas.toDataURL('image/jpeg', 0.8), kind)
    if (authStore.userId === userId) toastStore.success(kind === 'avatar' ? 'Foto de perfil actualizada' : 'Imagen de mascota actualizada')
  } catch (cause) {
    profileUploadError.value = t('appearance.mascotSaveError')
    if (authStore.userId === userId) toastStore.backendError(cause, profileUploadError.value)
  } finally {
    URL.revokeObjectURL(objectUrl)
    profileUploadBusy.value = false
  }
}

async function removeProfilePhoto(kind: 'avatar' | 'mascot') {
  const userId = authStore.userId
  try {
    await avatarMascot.setPhoto(null, kind)
    if (authStore.userId === userId) toastStore.success(kind === 'avatar' ? 'Foto de perfil retirada' : 'Imagen de mascota retirada')
  } catch (cause) {
    profileUploadError.value = t('appearance.mascotSaveError')
    if (authStore.userId === userId) toastStore.backendError(cause, profileUploadError.value)
  }
}
const localeStore = useLocale()
const shortcutStore = useShortcutStore()
const tabsStore = useWorkspaceTabsStore()
const localeOptions: { value: LocaleCode; label: string }[] = [
  { value: 'es', label: 'appearance.spanish' },
  { value: 'en', label: 'appearance.english' },
]

</script>

<template>
  <section class="space-y-4 sm:space-y-6">
    <DhPageHeader
      :title="t('appearance.title')"
      :subtitle="t('appearance.subtitle')"
      :icon="Palette"
    />

    <PersonalThemesPanel />
    <fieldset :disabled="authStore.isImpersonating" class="min-w-0 space-y-4 sm:space-y-6">
      <DhCard :title="t('appearance.language')" :subtitle="t('appearance.languageHelp')">
        <div class="grid gap-3 sm:grid-cols-2">
          <DhCard
            v-for="option in localeOptions"
            :key="option.value"
            as="button"
            :interactive="true"
            padding="sm"
            class="relative"
            :class="localeStore.locale === option.value && 'dh-primary-selected'"
            @click="localeStore.setLocale(option.value)"
          >
            <p class="text-sm font-black text-[var(--dh-text)]">{{ t(option.label) }}</p>
            <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
              {{ option.value.toUpperCase() }}
            </p>
            <Check
              v-if="localeStore.locale === option.value"
              class="absolute right-4 top-4 h-4 w-4 text-[var(--dh-primary)]"
            />
          </DhCard>
        </div>
      </DhCard>

    <DhCard :title="t('appearance.avatarTitle')" :subtitle="t('appearance.avatarHelp')" :icon="Smile">
      <div class="grid items-center gap-6 lg:grid-cols-[minmax(15rem,19rem)_minmax(0,1fr)]">
        <div class="flex min-w-0 flex-col items-center gap-4 rounded-[28px] border border-[var(--dh-border)] bg-[var(--dh-input)] p-6">
          <button
            type="button"
            class="relative flex h-48 w-48 touch-manipulation items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dh-primary)] focus-visible:ring-offset-4"
            :aria-label="t('appearance.avatarNext')"
            :title="t('appearance.avatarNext')"
            @click="cycleAvatarExpression"
          >
            <DhAvatar
              :id="authStore.userId"
              :name="authStore.userDisplayName || t('topbar.unknownUser')"
              size="xl"
              status="online"
              animate="always"
              :follow-cursor="true"
              :dark-backdrop="themeStore.resolvedTheme === 'dark'"
              :mood="avatarAppearance.expression ?? 'auto'"
              :controlled-expressions="true"
              :tap-trigger="avatarPreviewTrigger"
            />
          </button>
          <div class="text-center">
            <p class="text-base font-black text-[var(--dh-text)]" aria-live="polite">{{ avatarMoodLabel }}</p>
            <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('appearance.avatarPreviewHelp') }}</p>
          </div>
        </div>
        <div class="min-w-0 space-y-4">
          <p class="text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
            {{ t('appearance.avatarBehavior') }}
          </p>
          <div class="flex flex-wrap gap-3" role="group" :aria-label="t('appearance.avatarBehavior')">
            <DhButton
              :label="t('appearance.avatarAuto')"
              :variant="avatarAppearance.automatic ? 'primary' : 'secondary'"
              :aria-pressed="avatarAppearance.automatic"
              @click="avatarAppearance.setAutomatic(true)"
            />
            <DhButton
              :label="t('appearance.avatarFixed')"
              :variant="!avatarAppearance.automatic ? 'primary' : 'secondary'"
              :aria-pressed="!avatarAppearance.automatic"
              @click="avatarAppearance.setAutomatic(false)"
            />
          </div>
          <p class="max-w-xl text-sm font-semibold leading-6 text-[var(--dh-text-muted)]">
            {{ avatarAppearance.automatic ? t('appearance.avatarAutoHelp') : t('appearance.avatarFixedHelp') }}
          </p>
          <DhSelect
            :model-value="avatarAppearance.expression"
            :label="t('appearance.avatarChoose')"
            :placeholder="t('appearance.avatarChoose')"
            :options="avatarExpressionOptions"
            @update:model-value="selectAvatarExpression"
          />
          <DhButton
            :label="t('appearance.avatarNext')"
            :icon="RotateCcw"
            variant="secondary"
            @click="cycleAvatarExpression"
          />
          <p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('appearance.avatarStorageHelp') }}</p>
        </div>
      </div>
    </DhCard>

    <DhCard :title="t('appearance.mascotTitle')" :subtitle="t('appearance.mascotHelp')" :icon="Smile">
      <div class="grid min-w-0 gap-6 lg:grid-cols-[minmax(220px,260px)_minmax(0,1fr)]">
        <div class="flex min-w-0 flex-col items-center gap-3">
          <div
            class="relative flex w-full min-h-[240px] items-center justify-center overflow-hidden rounded-[28px] border border-[var(--dh-border)] bg-[var(--dh-input)] p-5 shadow-[var(--dh-shadow-sm)]"
            :aria-label="t('appearance.mascotPreview')"
            role="img"
          >
            <div class="absolute inset-0 opacity-30" style="background:radial-gradient(circle at 50% 65%,var(--dh-primary),transparent 65%)"></div>
            <div class="relative flex h-48 w-48 items-center justify-center">
              <DhAvatar
                :id="authStore.userId"
                :src="avatarMascot.mascotPhoto"
                :name="avatarMascot.name"
                size="xl"
                animate="always"
                :mood="avatarAppearance.expression ?? 'auto'"
                :controlled-expressions="true"
                :transparent-backdrop="true"
              />
              <div class="pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2">
                <DhMascotAccessory :kinds="avatarMascot.accessories" />
              </div>
            </div>
            <span class="absolute bottom-3 left-3 rounded-full border border-[var(--dh-border)] bg-[var(--dh-card)] px-3 py-1 text-xs font-semibold text-[var(--dh-text)]">
              {{ t('appearance.mascotLivePreview') }}
            </span>
          </div>
          <div v-if="avatarMascot.photo" class="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-[var(--dh-border)]">
            <img :src="avatarMascot.photo" :alt="t('appearance.mascotProfilePhoto')" class="h-full w-full object-cover" />
          </div>
          <input
            ref="profileFileInput"
            type="file"
            class="sr-only"
            accept="image/jpeg,image/png,image/webp"
            :aria-label="t('appearance.mascotUpload')"
            @change="handleProfilePhotoChange"
          />
          <DhButton
            :label="t(avatarMascot.photo ? 'appearance.mascotChangePhoto' : 'appearance.mascotUpload')"
            :disabled="profileUploadBusy"
            @click="profileFileInput?.click()"
          />
          <DhButton
            v-if="avatarMascot.photo"
            :label="t('appearance.mascotRemovePhoto')"
            variant="secondary"
            @click="removeProfilePhoto('avatar')"
          />
          <input ref="mascotFileInput" type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" @change="(event) => handleProfilePhotoChange(event, 'mascot')" />
          <DhButton :label="t('appearance.mascotCustomImage')" variant="secondary" :disabled="profileUploadBusy" @click="mascotFileInput?.click()" />
          <DhButton v-if="avatarMascot.mascotPhoto" :label="t('appearance.mascotRemoveCustomImage')" variant="secondary" @click="removeProfilePhoto('mascot')" />
        </div>
        <div class="min-w-0 space-y-5">
          <p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('appearance.mascotLocalHelp') }}</p>
          <p v-if="profileUploadError" class="text-sm font-semibold text-red-500" role="alert">{{ profileUploadError }}</p>
          <div class="flex flex-wrap items-end gap-2">
            <div class="min-w-[160px] flex-1">
              <DhInput
                v-model="mascotNameDraft"
                :label="t('appearance.mascotName')"
                :placeholder="t('appearance.mascotNamePlaceholder')"
              />
            </div>
            <DhButton :label="t('appearance.mascotSaveName')" variant="secondary" @click="avatarMascot.setName(mascotNameDraft)" />
          </div>

          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="text-base font-black text-[var(--dh-text)]">{{ t('appearance.mascotAccessoryTitle') }}</h3>
                <p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('appearance.mascotAccessoryCombineHelp') }}</p>
              </div>
              <span class="rounded-full border border-[var(--dh-primary)]/40 px-3 py-1 text-xs font-bold text-[var(--dh-primary)]">
                {{ t('appearance.mascotCombineHint') }}
              </span>
            </div>
            <div class="flex min-h-12 flex-wrap items-center gap-2 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-input)] p-3">
              <span class="mr-1 text-xs font-black text-[var(--dh-text)]">
                {{ t('appearance.mascotSelectedAccessories', { count: avatarMascot.accessories.length }) }}
              </span>
              <span v-if="!avatarMascot.accessories.length" class="text-xs text-[var(--dh-text-muted)]">
                {{ t('appearance.mascotNoAccessories') }}
              </span>
              <button
                v-for="kind in avatarMascot.accessories"
                :key="kind"
                type="button"
                class="inline-flex items-center gap-2 rounded-full border border-[var(--dh-primary)]/40 bg-[var(--dh-primary)]/10 px-3 py-1 text-xs font-bold text-[var(--dh-text)] hover:bg-[var(--dh-primary)]/20 focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)]"
                :aria-label="t('appearance.mascotRemoveAccessory', { accessory: t('appearance.mascotAccessories.' + kind) })"
                @click="avatarMascot.toggleAccessory(kind)"
              >
                {{ t('appearance.mascotAccessories.' + kind) }}
                <X :size="13" aria-hidden="true" />
              </button>
              <button
                v-if="avatarMascot.accessories.length"
                type="button"
                class="ml-auto text-xs font-semibold text-[var(--dh-text-muted)] underline hover:text-[var(--dh-text)]"
                @click="avatarMascot.setAccessories([])"
              >
                {{ t('appearance.mascotClearAccessories') }}
              </button>
            </div>

            <div class="flex min-w-0 gap-2 overflow-x-auto pb-1" role="tablist" :aria-label="t('appearance.mascotAccessoryCategoriesTitle')">
              <button
                v-for="category in MASCOT_ACCESSORY_CATEGORIES"
                :key="category"
                type="button"
                role="tab"
                :aria-selected="mascotCategory === category"
                :class="mascotCategory === category ? 'border-[var(--dh-primary)] bg-[var(--dh-primary)]/15 text-[var(--dh-text)]' : 'border-[var(--dh-border)] bg-[var(--dh-input)] text-[var(--dh-text-muted)]'"
                class="shrink-0 rounded-xl border px-3 py-2 text-xs font-bold transition-colors hover:border-[var(--dh-primary)] focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)]"
                @click="mascotCategory = category"
              >
                {{ t('appearance.mascotAccessoryCategories.' + category) }}
              </button>
            </div>

            <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              <button
                v-for="kind in mascotVisibleAccessories"
                :key="kind"
                type="button"
                class="relative flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-[20px] border p-3 transition-all hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)]"
                :class="avatarMascot.accessories.includes(kind) ? 'border-[var(--dh-primary)] bg-[var(--dh-primary)]/10 shadow-[var(--dh-shadow-sm)]' : 'border-[var(--dh-border)] bg-[var(--dh-input)] hover:border-[var(--dh-primary)]/60'"
                :aria-pressed="avatarMascot.accessories.includes(kind)"
                :aria-label="t('appearance.mascotAccessories.' + kind)"
                @click="avatarMascot.toggleAccessory(kind)"
              >
                <span
                  class="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full border"
                  :class="avatarMascot.accessories.includes(kind) ? 'border-[var(--dh-primary)] bg-[var(--dh-primary)] text-white' : 'border-[var(--dh-border)]'"
                  aria-hidden="true"
                >
                  <Check v-if="avatarMascot.accessories.includes(kind)" :size="13" />
                </span>
                <span class="relative flex h-[74px] w-[74px] items-center justify-center" aria-hidden="true">
                  <span class="absolute left-3 top-3 h-[50px] w-[50px] rounded-[42%] bg-slate-200 shadow-sm">
                    <span class="absolute left-3 top-7 h-1 w-1.5 rounded-full bg-slate-800"></span>
                    <span class="absolute right-3 top-7 h-1 w-1.5 rounded-full bg-slate-800"></span>
                  </span>
                  <DhMascotAccessory :kind="kind" />
                </span>
                <span class="text-center text-xs font-bold leading-4 text-[var(--dh-text)]">
                  {{ t('appearance.mascotAccessories.' + kind) }}
                </span>
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-end gap-3 border-t border-[var(--dh-border)] pt-4">
            <div class="min-w-[180px] flex-1">
              <DhSelect
                :model-value="avatarMascot.movement"
                :label="t('appearance.mascotMovement')"
                :options="mascotMovementOptions"
                @update:model-value="setMascotMovement"
              />
            </div>
            <DhButton
              :label="t(avatarMascot.visible ? 'appearance.mascotHide' : 'appearance.mascotShow')"
              variant="secondary"
              @click="avatarMascot.setVisible(!avatarMascot.visible)"
            />
          </div>
          <p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('appearance.mascotDragHelp') }}</p>
        </div>
      </div>
    </DhCard>

    <DhCard
      :title="t('appearance.localPreferences')"
      :subtitle="t('appearance.localPreferencesHelp')"
    >
      <div class="flex flex-wrap gap-3">
        <DhButton
          :label="t('personalThemes.importDeviceSettings')"
          variant="secondary"
          @click="localeStore.importLegacyPreferences(); shortcutStore.importLegacyPreferences()"
        />
        <DhButton
          :label="t('appearance.resetWorkspace')"
          variant="secondary"
          @click="tabsStore.clear()"
        />
        <DhButton
          :label="t('appearance.resetShortcuts')"
          variant="secondary"
          @click="shortcutStore.reset()"
        />
      </div>
    </DhCard>
    </fieldset>
  </section>
</template>
