<script setup lang="ts">
import { Check, Ellipsis, Image, Palette, Plus, Upload } from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DhButton, DhColorPicker, DhInput, DhRange, DhSelect, DhSwitch } from '@/shared/components/atoms'
import DhIconButton from '@/shared/components/atoms/DhIconButton.vue'
import DhCard from '@/shared/components/molecules/DhCard.vue'
import DhDropdownMenu from '@/shared/components/molecules/DhDropdownMenu.vue'
import ThemeBackgroundThumbnail from './ThemeBackgroundThumbnail.vue'
import { defaultAppearance, usePersonalAppearanceActions } from '@/core/stores/personalAppearanceStore'
import { glassSurfaceWeights, useThemeStore } from '@/core/stores/themeStore'
import { useBrandingStore } from '@/core/stores/brandingStore'
import { useAuthStore } from '@/core/stores/authStore'
import { useToastStore } from '@/core/stores/toastStore'
import {
  blobDataUrl, canReadProfile, canUseProfile, currentProfileIdentity, effectiveProfileIdentity, deletePersonalTheme,
  duplicatePersonalTheme, PROFILE_SCOPES, readProfileImage, savePersonalTheme,
  type AppearanceSettings, type PersonalTheme,
} from '@/core/services/userProfileService'
import {
  appearanceFileLimit, appearanceImageLimit, appearanceImageTypes, hasAppearanceContrastIssue,
  isAppearanceColor, parseAppearanceTheme, type AppearanceThemeFile,
} from '@/core/utils/appearanceThemeFile'

const { t } = useI18n()
const { store, select } = usePersonalAppearanceActions()
const theme = useThemeStore()
const branding = useBrandingStore()
const auth = useAuthStore()
const toast = useToastStore()
const importInput = ref<HTMLInputElement>()
const imageInput = ref<HTMLInputElement>()
const editor = ref<HTMLElement>()
const draft = ref<(AppearanceSettings & { name: string }) | null>(null)
const editing = ref<PersonalTheme | null>(null)
const pendingDelete = ref<PersonalTheme | null>(null)
const renameOnly = ref(false)
const previewMode = ref<'light' | 'dark'>('light')
const replacement = ref<Blob>()
const useLegacyImage = ref(false)
const previewUrl = ref<string | null>(null)
const allowImage = computed(() => canUseProfile(PROFILE_SCOPES.imagesEdit))
const locked = computed(() => !store.canWrite || store.busy)
const canSave = computed(() => !locked.value && !!draft.value?.name.trim() && draft.value.name.trim().length <= 120)
const primary = computed(() => color(draft.value?.theme.primaryColor, branding.defaultPrimaryColor))
const textColors = computed(() => draft.value?.theme.textColors as { light?: unknown; dark?: unknown } | undefined)
const safeText = (mode: 'light' | 'dark') => color(textColors.value?.[mode], mode === 'light' ? '#030202' : '#ffffff')
const hasLowContrast = computed(() => !!draft.value && hasAppearanceContrastIssue(draft.value.theme, branding.defaultPrimaryColor))
const activeLowContrast = computed(() => !!store.active && hasAppearanceContrastIssue(store.active.theme, branding.defaultPrimaryColor))
const opacity = computed(() => Number(draft.value?.theme.glassOpacity ?? 50))
const overlay = computed(() => Number(draft.value?.background.overlayOpacity ?? 0.5))
const previewStyle = computed(() => {
  const tint = previewMode.value === 'dark' ? '0 0 0' : '255 255 255'
  return {
    '--dh-primary': primary.value,
    '--dh-text': safeText(previewMode.value),
    '--dh-on-primary': color(textColors.value?.[previewMode.value], '#ffffff'),
    ...glassSurfaceWeights(opacity.value),
    '--dh-blur': Number(draft.value?.theme.liquidBlur ?? 26) + 'px',
    backgroundImage: previewUrl.value
      ? `linear-gradient(rgb(${tint} / ${overlay.value}), rgb(${tint} / ${overlay.value})), url("${previewUrl.value}")`
      : undefined,
  }
})
const modeOptions = computed(() => ['light', 'dark', 'system'].map(value => ({ value, label: t('appearance.' + value) })))
const previewModes = ['light', 'dark'] as const

function retryLoad() {
  window.dispatchEvent(new CustomEvent('dhole:profile:changed'))
}

function color(input: unknown, fallback: string) { return isAppearanceColor(input) ? input : fallback }
function copy(settings: AppearanceSettings): AppearanceSettings {
  return { theme: { ...settings.theme }, background: { ...settings.background }, backgroundId: settings.backgroundId }
}

async function openEditor(item?: PersonalTheme, current = false, rename = false) {
  const source = item ?? (current ? store.effective : defaultAppearance())
  replacement.value = undefined
  useLegacyImage.value = current && !source.backgroundId && branding.hasLocalBackground
  editing.value = item ?? null
  renameOnly.value = rename
  draft.value = { ...copy(source), name: item?.name ?? '' }
  previewMode.value = source.theme.mode === 'light' || source.theme.mode === 'dark' ? source.theme.mode : theme.resolvedTheme
  await nextTick()
  editor.value?.focus()
}

function closeEditor() {
  draft.value = null
  replacement.value = undefined
  editing.value = null
  useLegacyImage.value = false
}

watch(() => effectiveProfileIdentity(), () => { closeEditor(); pendingDelete.value = null })
watch([() => draft.value?.backgroundId, replacement, useLegacyImage], async ([id, file, legacy], _, onCleanup) => {
  let cancelled = false
  let url: string | undefined
  onCleanup(() => {
    cancelled = true
    if (url) URL.revokeObjectURL(url)
  })
  previewUrl.value = null
  try {
    const image = file ?? (id ? await store.image(id) : null)
    if (!cancelled) previewUrl.value = image ? url = URL.createObjectURL(image) : legacy ? branding.localBackgroundUrl : null
  } catch (error) {
    if (!cancelled) toast.backendError(error, t('personalThemes.failed'))
  }
}, { flush: 'post' })

async function save(asNew = false, apply = false) {
  if (!draft.value || !canSave.value) return
  const identity = currentProfileIdentity()
  const item = asNew ? null : editing.value
  const input = { ...copy(draft.value), name: draft.value.name.trim(), version: item?.version, activate: apply }
  const image = replacement.value
  const legacy = useLegacyImage.value
  const saved = await store.perform(async () => {
    const data = image ?? (legacy ? await readProfileImage('background') : undefined)
    if (currentProfileIdentity() !== identity) return
    await savePersonalTheme(input, item?.id, data)
  }, t(apply ? 'personalThemes.applied' : 'personalThemes.saved'), t('personalThemes.failed'))
  if (saved) closeEditor()
}

function chooseImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !draft.value) return
  if (!appearanceImageTypes.includes(file.type) || file.size > appearanceImageLimit) {
    toast.warning(t('personalThemes.invalidImage'))
    return
  }
  replacement.value = file
  useLegacyImage.value = false
  draft.value.backgroundId = null
  draft.value.background.fileName = file.name.slice(0, 250)
}
function removeImage() {
  if (!draft.value) return
  draft.value.backgroundId = null
  delete draft.value.background.fileName
  replacement.value = undefined
  useLegacyImage.value = false
}
function textColor(mode: 'light' | 'dark', value: string | null) {
  if (!draft.value || (value !== null && !isAppearanceColor(value))) return
  draft.value.theme.textColors = { ...textColors.value, [mode]: value }
}
function setMode(value: string | number) {
  if (!draft.value || (value !== 'light' && value !== 'dark' && value !== 'system')) return
  draft.value.theme.mode = value
  previewMode.value = value === 'system' ? theme.systemTheme : value
}

async function legacyTheme() {
  const identity = currentProfileIdentity()
  if (!identity || locked.value) return
  try {
    const legacy = await branding.readLegacyBackground()
    if (currentProfileIdentity() !== identity) return
    await openEditor()
    if (!draft.value || currentProfileIdentity() !== identity) return
    draft.value.name = t('personalThemes.currentName')
    draft.value.theme = theme.readLegacyAppearance()
    if (legacy && allowImage.value) {
      replacement.value = legacy.blob
      draft.value.background = { overlayOpacity: legacy.overlayOpacity, fileName: legacy.fileName.slice(0, 250) }
    }
  } catch (error) { toast.backendError(error, t('personalThemes.failed')) }
}

async function importTheme(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const identity = currentProfileIdentity()
  let warn = false
  const saved = await store.perform(async () => {
    if (file.size > appearanceFileLimit) throw new Error(t('personalThemes.invalidFile'))
    const imported = parseAppearanceTheme(await file.text())
    warn = hasAppearanceContrastIssue(imported.theme, branding.defaultPrimaryColor)
    let image: Blob | undefined
    if (imported.image) {
      if (!allowImage.value) throw new Error(t('personalThemes.imageDenied'))
      const data = Uint8Array.from(atob(imported.image.base64), char => char.charCodeAt(0))
      if (data.length > appearanceImageLimit) throw new Error(t('personalThemes.invalidImage'))
      image = new Blob([data], { type: imported.image.type })
    }
    if (currentProfileIdentity() === identity) await savePersonalTheme({
      name: imported.name, theme: imported.theme, background: imported.background, backgroundId: null,
    }, undefined, image)
  }, '', t('personalThemes.invalidFile'))
  if (saved) {
    if (warn) toast.warning(t('personalThemes.imported'), t('personalThemes.lowContrast'))
    else toast.success(t('personalThemes.imported'))
  }
}

async function exportTheme(item: PersonalTheme, includeImage: boolean) {
  const identity = currentProfileIdentity()
  await store.perform(async () => {
    const file: AppearanceThemeFile = { formatVersion: 1, name: item.name, theme: item.theme, background: item.background }
    if (includeImage && item.backgroundId) {
      const image = await store.image(item.backgroundId)
      if (!image) throw new Error(t('personalThemes.imageDenied'))
      file.image = { type: image.type, base64: (await blobDataUrl(image)).split(',')[1]! }
    } else {
      delete (file.background = { ...file.background }).fileName
    }
    if (currentProfileIdentity() !== identity) return
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = item.name + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, '', t('personalThemes.failed'))
}

function actions(item: PersonalTheme) {
  const entries = [{ action: 'preview', label: t('appearance.preview') }]
  if (!store.canWrite) return entries
  entries.push(
    { action: 'edit', label: t('personalThemes.edit') },
    { action: 'rename', label: t('personalThemes.rename') },
    { action: 'duplicate', label: t('personalThemes.duplicate') },
    { action: 'export', label: t('personalThemes.export') },
  )
  if (item.backgroundId) entries.push({ action: 'exportImage', label: t('personalThemes.exportImage') })
  return [...entries, { action: 'delete', label: t('personalThemes.delete'), danger: true }]
}

async function run(action: string, item: PersonalTheme) {
  if (action === 'preview' || action === 'edit' || action === 'rename') await openEditor(item, false, action === 'rename')
  if (locked.value) return
  if (action === 'duplicate') await store.perform(() => duplicatePersonalTheme(item.id), t('personalThemes.duplicated'), t('personalThemes.failed'))
  if (action === 'delete') pendingDelete.value = item
  if (action === 'export' || action === 'exportImage') await exportTheme(item, action === 'exportImage')
}

async function remove() {
  const item = pendingDelete.value
  if (!item) return
  const done = await store.perform(() => deletePersonalTheme(item.id, item.version), t('personalThemes.deleted'), t('personalThemes.failed'))
  if (done) {
    pendingDelete.value = null
    if (editing.value?.id === item.id) closeEditor()
  }
}
</script>

<template>
  <DhCard :title="t('personalThemes.title')" :icon="Palette" :aria-busy="store.busy">
    <p v-if="auth.isImpersonating" class="mb-4 text-sm">{{ t('personalThemes.readOnly') }}</p>
    <div v-else class="mb-4 flex flex-wrap gap-2">
      <DhButton :icon="Plus" :label="t('personalThemes.new')" :disabled="locked" @click="openEditor()" />
      <DhButton variant="secondary" :label="t('personalThemes.saveCurrent')" :disabled="locked" @click="openEditor(undefined, true)" />
      <DhButton variant="secondary" :icon="Upload" :label="t('personalThemes.import')" :disabled="locked" @click="importInput?.click()" />
      <DhButton variant="secondary" :label="t('personalThemes.restore')" :disabled="locked" @click="select(null)" />
      <input ref="importInput" type="file" accept=".json,application/json" hidden @change="importTheme" />
    </div>

    <div v-if="store.loadFailed" class="mb-3 flex flex-wrap items-center gap-2">
      <p role="status" class="text-sm">{{ t('personalThemes.failed') }}</p>
      <DhButton variant="secondary" :label="t('personalThemes.retry')" @click="retryLoad" />
    </div>
    <p v-if="activeLowContrast" class="mb-3 text-sm text-[var(--dh-feedback-warning)]">{{ t('personalThemes.lowContrast') }}</p>
    <p v-if="!canReadProfile(PROFILE_SCOPES.view)" class="text-sm">{{ t('personalThemes.unavailable') }}</p>
    <p v-else-if="!store.ready && !store.loadFailed" role="status" class="text-sm">{{ t('personalThemes.loading') }}</p>
    <p v-else-if="store.ready && !store.library.length" class="text-sm">{{ t(auth.isImpersonating ? 'personalThemes.default' : 'personalThemes.empty') }}</p>
    <div v-else-if="store.library.length" class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-3">
      <DhCard v-for="item in store.library" :key="item.id" as="article" surface="flat" padding="sm"
        class="space-y-3 rounded-[var(--dh-radius-md)] border border-[var(--dh-border)] bg-[var(--dh-card)]"
        :class="{ 'border-[var(--dh-primary)]': item.active }">
        <ThemeBackgroundThumbnail :background-id="item.backgroundId" :style="{ backgroundColor: color(item.theme.primaryColor, branding.defaultPrimaryColor) }" />
        <div class="flex flex-wrap items-start justify-between gap-1.5">
          <h3 class="min-w-0 break-words text-sm font-bold [overflow-wrap:anywhere]">{{ item.name }}</h3>
          <span v-if="item.active" class="inline-flex items-center gap-1 text-xs font-semibold" aria-current="true">
            <Check class="h-4 w-4" aria-hidden="true" />{{ t('personalThemes.active') }}
          </span>
        </div>
        <div class="flex gap-2">
          <span v-for="(swatch, index) in [color(item.theme.primaryColor, branding.defaultPrimaryColor), color((item.theme.textColors as Record<string, unknown>)?.light, '#030202'), color((item.theme.textColors as Record<string, unknown>)?.dark, '#ffffff')]"
            :key="index" role="img" :aria-label="t(['appearance.primaryColor', 'appearance.lightTextColor', 'appearance.darkTextColor'][index]!) + ' ' + swatch"
            :title="swatch" class="h-5 w-5 rounded-full border border-[var(--dh-border-strong)]" :style="{ backgroundColor: swatch }" />
        </div>
        <div class="flex items-center justify-between gap-2">
          <DhButton v-if="!auth.isImpersonating" :label="t('personalThemes.apply')" :disabled="locked || item.active" @click="select(item)" />
          <DhDropdownMenu portaled :items="actions(item)" @select="run($event, item)">
            <DhIconButton :icon="Ellipsis" variant="secondary" :label="t('personalThemes.actions', { name: item.name })" />
          </DhDropdownMenu>
        </div>
        <div v-if="pendingDelete?.id === item.id" class="space-y-2 rounded-[var(--dh-radius-sm)] border border-[var(--dh-border)] p-3" role="group" :aria-label="t('personalThemes.confirmDelete')">
          <p class="text-sm">{{ t('personalThemes.confirmDelete') }}</p>
          <div class="flex flex-wrap gap-2">
            <DhButton :label="t('personalThemes.delete')" variant="danger" :disabled="locked" @click="remove" />
            <DhButton :label="t('common.cancel')" variant="secondary" @click="pendingDelete = null" />
          </div>
        </div>
      </DhCard>
    </div>

    <section v-if="draft" ref="editor" tabindex="-1" @keydown.esc.stop="closeEditor"
      class="mt-6 space-y-4 border-t border-[var(--dh-border)] pt-5">
      <h3 class="text-base font-bold">{{ t(renameOnly ? 'personalThemes.rename' : editing ? 'personalThemes.editor' : 'personalThemes.new') }}</h3>
      <DhInput v-model="draft.name" :label="t('personalThemes.name')" :disabled="locked" />
      <div v-if="!renameOnly" class="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,1fr)]">
        <div class="space-y-4">
          <DhSelect :model-value="String(draft.theme.mode ?? 'system')" :options="modeOptions" :label="t('appearance.theme')" @update:model-value="setMode" />
          <div class="grid min-w-0 gap-3 sm:grid-cols-2">
            <div>
              <DhColorPicker :model-value="primary" :label="t('appearance.primaryColor')"
                @update:model-value="value => { if (draft && isAppearanceColor(value)) draft.theme.primaryColor = value }" />
              <DhButton variant="ghost" :label="t('appearance.restoreColor')" @click="draft.theme.primaryColor = null" />
            </div>
            <div v-for="mode in previewModes" :key="mode">
              <DhColorPicker :model-value="safeText(mode)" :label="t(mode === 'light' ? 'appearance.lightTextColor' : 'appearance.darkTextColor')"
                @update:model-value="textColor(mode, $event)" />
              <DhButton variant="ghost" :label="t('appearance.restoreTextColor')" @click="textColor(mode, null)" />
            </div>
          </div>
          <p v-if="hasLowContrast" role="status" class="text-sm text-[var(--dh-feedback-warning)]">{{ t('personalThemes.lowContrast') }}</p>
          <DhSwitch :model-value="draft.theme.glassEnabled !== false" :label="t('appearance.glassEnabled')" @update:model-value="draft.theme.glassEnabled = $event" />
          <DhRange :model-value="opacity" :label="t('appearance.glassOpacity')" :value-label="opacity + '%'" :help="t('appearance.glassOpacityHelp')" @update:model-value="draft.theme.glassOpacity = $event" />
          <DhRange :model-value="Number(draft.theme.liquidBlur ?? 26)" :label="t('appearance.blur')" :value-label="Number(draft.theme.liquidBlur ?? 26) + ' px'" :max="48" @update:model-value="draft.theme.liquidBlur = $event" />
          <div class="flex flex-wrap gap-2">
            <DhButton :icon="Image" variant="secondary" :label="t('appearance.selectImage')" :disabled="!auth.isImpersonating && (!allowImage || locked)" @click="imageInput?.click()" />
            <DhButton v-if="replacement || draft.backgroundId || useLegacyImage" variant="secondary" :label="t('appearance.removeBackground')" @click="removeImage" />
            <input ref="imageInput" type="file" :accept="appearanceImageTypes.join(',')" hidden @change="chooseImage" />
          </div>
          <DhRange :model-value="overlay" :label="t('appearance.overlayLabel')" :value-label="Math.round(overlay * 100) + '%'" :max="0.95" :step="0.01" @update:model-value="draft.background.overlayOpacity = $event" />
        </div>
        <div class="min-w-0 space-y-2">
          <div class="flex flex-wrap items-center gap-2" role="group" :aria-label="t('appearance.preview')">
            <DhButton v-for="mode in previewModes" :key="mode" variant="secondary" :label="t('appearance.' + mode)"
              :aria-pressed="previewMode === mode" @click="previewMode = mode" />
          </div>
          <div :class="{ dark: previewMode === 'dark' }" class="personal-theme-preview relative isolate grid min-h-56 content-end overflow-hidden rounded-[var(--dh-radius-md)] bg-cover bg-center p-3 sm:p-5" :style="previewStyle">
            <div class="space-y-2 rounded-[var(--dh-radius-sm)] p-4 text-[var(--dh-text)]"
              :class="draft.theme.glassEnabled !== false ? 'dh-glass' : 'bg-[var(--dh-card-solid)]'">
              <p class="break-words text-base font-bold [overflow-wrap:anywhere]">{{ draft.name || t('appearance.preview') }}</p>
              <p class="text-sm">{{ t('personalThemes.previewText') }}</p>
              <span class="inline-block rounded-lg bg-[var(--dh-primary)] px-3 py-1.5 text-sm font-semibold text-[var(--dh-on-primary)]">{{ t('personalThemes.previewAction') }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap gap-2">
        <DhButton v-if="!auth.isImpersonating" :label="t(editing ? 'personalThemes.saveChanges' : 'personalThemes.saveNew')" :disabled="!canSave" @click="save()" />
        <DhButton v-if="editing && !renameOnly && !auth.isImpersonating" variant="secondary" :label="t('personalThemes.saveNew')" :disabled="!canSave" @click="save(true)" />
        <DhButton v-if="!renameOnly && !auth.isImpersonating" variant="secondary" :label="t('personalThemes.saveApply')" :disabled="!canSave" @click="save(false, true)" />
        <DhButton variant="ghost" :label="t('common.cancel')" @click="closeEditor" />
      </div>
    </section>
    <DhButton v-if="!auth.isImpersonating" class="mt-4" variant="ghost" :label="t('personalThemes.legacy')" :disabled="locked" @click="legacyTheme" />
  </DhCard>
</template>

<style scoped>
.personal-theme-preview { background-color: #f3f4f7; --dh-card: rgb(255 255 255 / 0.42); --dh-card-solid: #fff; }
.personal-theme-preview.dark { background-color: #050505; --dh-card: rgb(255 255 255 / 0.085); --dh-card-solid: #18181b; }
</style>
