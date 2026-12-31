<script setup lang="ts">
import { ref, watch } from 'vue'
import { Check, Palette } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { usePersonalAppearanceActions } from '@/core/stores/personalAppearanceStore'
import { useAuthStore } from '@/core/stores/authStore'
import { useBrandingStore } from '@/core/stores/brandingStore'
import { isAppearanceColor } from '@/core/utils/appearanceThemeFile'
import { effectiveProfileIdentity, type PersonalTheme } from '@/core/services/userProfileService'

const { t } = useI18n()
const { store, select } = usePersonalAppearanceActions()
const auth = useAuthStore()
const branding = useBrandingStore()
const menu = ref<HTMLDetailsElement>()
const trigger = ref<HTMLElement>()

function close(restoreFocus = false) {
  if (!menu.value?.open) return
  menu.value.open = false
  if (restoreFocus) trigger.value?.focus()
}
function handleFocusOut(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !menu.value?.contains(event.relatedTarget)) close()
}
function choose(item: PersonalTheme | null) {
  close(true)
  void select(item)
}
watch(() => effectiveProfileIdentity(), () => close())
</script>

<template>
  <details ref="menu" class="relative" @keydown.esc.stop="close(true)"
    @focusout="handleFocusOut">
    <summary ref="trigger"
      class="dh-glass grid size-11 cursor-pointer list-none place-items-center rounded-[var(--dh-radius-sm)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--dh-primary)] [&::-webkit-details-marker]:hidden"
      :aria-label="t('personalThemes.picker', { name: store.active?.name ?? t('personalThemes.default') })"
      :title="t('personalThemes.picker', { name: store.active?.name ?? t('personalThemes.default') })">
      <Palette class="size-5" aria-hidden="true" />
    </summary>
    <div class="dh-glass-strong absolute right-0 z-40 mt-2 w-60 max-w-[calc(100vw-5rem)] rounded-[var(--dh-radius-md)] p-2
      max-sm:fixed max-sm:left-1/2 max-sm:right-auto max-sm:-translate-x-1/2"
      @keydown.esc.stop="close(true)">
      <p class="break-words px-2 py-1 text-sm font-bold [overflow-wrap:anywhere]">{{ store.active?.name ?? t('personalThemes.default') }}</p>
      <p v-if="auth.isImpersonating" class="px-2 text-xs">{{ t('personalThemes.readOnly') }}</p>
      <div v-else class="dh-scrollbar max-h-[min(50dvh,16rem)] overflow-y-auto">
        <button v-for="item in store.library" :key="item.id" type="button"
          :aria-current="item.active || undefined" :disabled="!store.canWrite || store.busy"
          class="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-[var(--dh-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
          @click="choose(item)">
          <span class="size-4 shrink-0 rounded-full border border-[var(--dh-border-strong)]" aria-hidden="true"
            :style="{ backgroundColor: isAppearanceColor(item.theme.primaryColor) ? item.theme.primaryColor : branding.defaultPrimaryColor }" />
          <span class="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{{ item.name }}</span>
          <Check v-if="item.active" class="size-4 shrink-0" aria-hidden="true" />
        </button>
        <button type="button" :disabled="!store.canWrite || store.busy"
          class="flex min-h-11 w-full items-center rounded-lg px-2 text-left text-sm hover:bg-[var(--dh-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
          @click="choose(null)">{{ t('personalThemes.restore') }}</button>
      </div>
      <RouterLink to="/settings/appearance" class="flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold hover:bg-[var(--dh-card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2" @click="close()">
        {{ t('personalThemes.title') }}
      </RouterLink>
    </div>
  </details>
</template>
