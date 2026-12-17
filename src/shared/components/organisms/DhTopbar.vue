<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { NOTIFICATIONS_SCOPES } from '@/core/auth/scopes'
import { Bell, CheckCheck, Languages, LoaderCircle, LogOut, Menu, Moon, Search, Settings, Sun, UserRoundX } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { APP_VERSION, APP_CHANNEL, APP_VERSION_DETAIL } from '@/core/version'
import DhIconButton from '@/shared/components/atoms/DhIconButton.vue'
import DhAvatar from '@/shared/components/atoms/DhAvatar.vue'
import DhCard from '@/shared/components/molecules/DhCard.vue'
import { useAvatarAppearanceStore } from '@/core/stores/avatarAppearanceStore'
import { useAvatarMascotStore } from '@/core/stores/avatarMascotStore'
import { useThemeStore } from '@/core/stores/themeStore'
import { useLocale } from '@/core/stores/locale'
import { useAuthStore } from '@/core/stores/authStore'
import { useShortcutStore } from '@/core/stores/shortcutStore'
import { NotificationsService } from '@/core/services/notificationsService'
import type { NotificationInboxItemDto } from '@/core/interfaces/notifications'
import { resolveNotificationDestination } from '@/core/utils/notificationNavigation'

const { t } = useI18n()
const router = useRouter()
const themeStore = useThemeStore()
const localeStore = useLocale()
const authStore = useAuthStore()
const shortcutStore = useShortcutStore()
const emit = defineEmits<{ search: []; logout: []; navigation: [] }>()

const displayName = computed(() => authStore.userDisplayName || t('topbar.unknownUser'))
const displayEmail = computed(() => authStore.email || t('topbar.activeSession'))
const avatarTapTrigger = ref(0)
const avatarAppearance = useAvatarAppearanceStore()
const avatarMascot = useAvatarMascotStore()
// Profile identity is coordinated by App.
onMounted(() => avatarAppearance.start())
onBeforeUnmount(() => avatarAppearance.stop())
const searchShortcut = computed(() => shortcutStore.byAction('global.search')?.keys ?? 'ctrl+k')

// Share the actual sticky header clearance with content-level sticky elements.
const topbarRef = ref<HTMLElement | null>(null)
let topbarResizeObserver: ResizeObserver | undefined
function updateStickyHeaderOffset() {
  const header = topbarRef.value
  if (!header) return
  const style = getComputedStyle(header)
  const offset = style.position === 'sticky'
    ? header.getBoundingClientRect().height + (parseFloat(style.top) || 0) + 8
    : 8
  document.documentElement.style.setProperty('--dh-sticky-header-offset', `${offset}px`)
}
onMounted(() => {
  updateStickyHeaderOffset()
  if (topbarRef.value && typeof ResizeObserver !== 'undefined') {
    topbarResizeObserver = new ResizeObserver(updateStickyHeaderOffset)
    topbarResizeObserver.observe(topbarRef.value)
  }
  window.addEventListener('resize', updateStickyHeaderOffset)
})
onBeforeUnmount(() => {
  topbarResizeObserver?.disconnect()
  window.removeEventListener('resize', updateStickyHeaderOffset)
  document.documentElement.style.removeProperty('--dh-sticky-header-offset')
})

const inboxRoot = ref<HTMLElement | null>(null)
const inboxPanel = ref<HTMLElement | null>(null)
const inboxOpen = ref(false)
const inboxLoading = ref(false)
const inboxLoadingMore = ref(false)
const inboxItems = ref<NotificationInboxItemDto[]>([])
const inboxPage = ref(1)
const inboxPageSize = 20
const inboxTotal = ref(0)
const unreadCount = ref(0)
const expandedRecipientId = ref<string | null>(null)
const stoppingImpersonation = ref(false)
const canViewInbox = computed(() => authStore.hasScope(NOTIFICATIONS_SCOPES.inbox.view))
const canViewUnreadCount = computed(() => authStore.hasScope(NOTIFICATIONS_SCOPES.inbox.unreadCountView))
const canMarkRead = computed(() => authStore.hasScope(NOTIFICATIONS_SCOPES.inbox.markRead))
const canMarkAllRead = computed(() => authStore.hasScope(NOTIFICATIONS_SCOPES.inbox.markAllRead))
let inboxGeneration = 0
let disposed = false
const hasMoreNotifications = computed(() => inboxItems.value.length < inboxTotal.value)
const unreadBadge = computed(() => unreadCount.value > 99 ? '99+' : String(unreadCount.value))

async function refreshInbox() {
  if (disposed || inboxLoading.value || (!canViewInbox.value && !canViewUnreadCount.value)) return
  const generation = inboxGeneration
  inboxLoading.value = true
  try {
    const [page, unread] = await Promise.allSettled([
      canViewInbox.value ? NotificationsService.browseInbox({ pageNumber: 1, pageSize: inboxPageSize }) : Promise.resolve(null),
      canViewUnreadCount.value ? NotificationsService.getUnreadInboxCount() : Promise.resolve(null),
    ])
    if (disposed || generation !== inboxGeneration) return
    if (canViewInbox.value && page.status === 'fulfilled' && page.value) {
      inboxItems.value = page.value.items
      inboxPage.value = 1
      inboxTotal.value = page.value.totalCount ?? page.value.items.length
    } else if (!canViewInbox.value) {
      inboxItems.value = []; inboxTotal.value = 0
    }
    if (canViewUnreadCount.value && unread.status === 'fulfilled' && unread.value !== null) unreadCount.value = unread.value
    else if (!canViewUnreadCount.value) unreadCount.value = 0
  } finally {
    if (generation === inboxGeneration) inboxLoading.value = false
  }
}

async function loadMoreNotifications() {
  if (disposed || !canViewInbox.value || inboxLoadingMore.value || !hasMoreNotifications.value) return
  const generation = inboxGeneration
  inboxLoadingMore.value = true
  try {
    const nextPage = inboxPage.value + 1
    const page = await NotificationsService.browseInbox({ pageNumber: nextPage, pageSize: inboxPageSize })
    if (disposed || generation !== inboxGeneration || !canViewInbox.value) return
    const known = new Set(inboxItems.value.map((item) => item.recipientId))
    inboxItems.value.push(...page.items.filter((item) => !known.has(item.recipientId)))
    inboxPage.value = nextPage
    inboxTotal.value = page.totalCount ?? inboxTotal.value
  } catch {
    // Retry on the next explicit request.
  } finally {
    if (generation === inboxGeneration) inboxLoadingMore.value = false
  }
}

async function persistNotificationRead(item: NotificationInboxItemDto) {
  if (disposed || !canMarkRead.value || item.readAtUtc) return
  const generation = inboxGeneration
  try {
    await NotificationsService.markInboxRead(item.recipientId)
    if (disposed || generation !== inboxGeneration || !canMarkRead.value) return
    item.readAtUtc = new Date().toISOString()
    if (canViewUnreadCount.value) unreadCount.value = Math.max(0, unreadCount.value - 1)
  } catch {
    // Leave it unread so the user can retry if the request failed.
  }
}

async function openNotification(item: NotificationInboxItemDto) {
  if (!canViewInbox.value || disposed) return
  const generation = inboxGeneration
  const destination = resolveNotificationDestination(item)

  if (destination && router.resolve(destination).matched.length > 0) {
    try {
      await router.push(destination)
      // Route guards can redirect an unauthorized user to /home.
      // Only mark it read as a successful navigation when the target was opened.
      if (!disposed && generation === inboxGeneration && canViewInbox.value && router.currentRoute.value.path === router.resolve(destination).path) {
        inboxOpen.value = false
        void persistNotificationRead(item)
      }
    } catch {
      // Do not mark it read if navigation failed.
    }
    return
  }

  // Older/generic notifications without a real destination remain expandable.
  expandedRecipientId.value = expandedRecipientId.value === item.recipientId ? null : item.recipientId
  await persistNotificationRead(item)
}

async function markAllNotificationsRead() {
  if (disposed || !canMarkAllRead.value) return
  const generation = inboxGeneration
  try {
    await NotificationsService.markAllInboxRead()
    if (disposed || generation !== inboxGeneration || !canMarkAllRead.value) return
    const now = new Date().toISOString()
    inboxItems.value.forEach((item) => {
      if (!item.readAtUtc) item.readAtUtc = now
    })
    unreadCount.value = 0
  } catch {
    // Leave the current state untouched if persistence fails.
  }
}

function toggleInbox() {
  if (!canViewInbox.value) return
  inboxOpen.value = !inboxOpen.value
  if (inboxOpen.value) void refreshInbox()
}

function openSettings() {
  inboxOpen.value = false
  void router.push('/settings')
}

async function stopImpersonation() {
  if (stoppingImpersonation.value || !authStore.isImpersonating) return

  stoppingImpersonation.value = true
  try {
    await authStore.stopImpersonation()
    await router.push('/')
  } finally {
    stoppingImpersonation.value = false
  }
}

function formatNotificationDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(localeStore.locale === 'en' ? 'en-US' : 'es-CR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function handleOutsidePointer(event: PointerEvent) {
  if (!inboxOpen.value) return
  const target = event.target
  if (!(target instanceof Node)) return

  if (inboxRoot.value?.contains(target) || inboxPanel.value?.contains(target)) return
  inboxOpen.value = false
}

function handleRealtimeNotification() {
  void refreshInbox()
}

watch([canViewInbox, canViewUnreadCount, canMarkRead, canMarkAllRead, () => authStore.userId], () => {
  ++inboxGeneration
  inboxItems.value = []; inboxTotal.value = 0; inboxPage.value = 1; unreadCount.value = 0
  inboxLoading.value = false; inboxLoadingMore.value = false; expandedRecipientId.value = null
  if (!canViewInbox.value) inboxOpen.value = false
  void refreshInbox()
})
onMounted(() => {
  document.addEventListener('pointerdown', handleOutsidePointer)
  window.addEventListener('dhole:notification:received', handleRealtimeNotification)
  void refreshInbox()
})

onBeforeUnmount(() => {
  disposed = true; ++inboxGeneration
  document.removeEventListener('pointerdown', handleOutsidePointer)
  window.removeEventListener('dhole:notification:received', handleRealtimeNotification)
})
</script>

<template>
  <header
    ref="topbarRef"
    class="dh-app-topbar sticky top-2 z-30 mx-2 flex min-h-16 min-w-0 items-center gap-1.5 rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-shell)] px-2 py-2 shadow-[var(--dh-shadow-md)] backdrop-blur-2xl sm:top-4 sm:mx-4 sm:min-h-[76px] sm:rounded-[34px] sm:px-4"
  >
    <DhIconButton
      :icon="Menu"
      :label="t('sidebar.expand')"
      variant="secondary"
      class="shrink-0 lg:hidden"
      @click="emit('navigation')"
    />

    <button
      type="button"
      class="group flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 text-left text-sm font-semibold text-[var(--dh-text-muted)] shadow-[var(--dh-shadow-sm)] transition hover:border-[var(--dh-primary)] hover:bg-[var(--dh-card-hover)] sm:h-12 sm:gap-3 sm:rounded-[22px] sm:px-4 lg:max-w-[460px]"
      :aria-label="t('topbar.searchPlaceholder')"
      @click="emit('search')"
    >
      <Search class="h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
      <span class="hidden truncate sm:block">{{ t('topbar.searchPlaceholder') }}</span>
      <span class="truncate sm:hidden">{{ t('common.search') }}</span>
      <kbd class="ml-auto hidden rounded-xl border border-[var(--dh-border)] bg-white/70 px-2 py-1 text-[10px] font-black uppercase text-[var(--dh-text-muted)] dark:bg-white/10 md:block">
        {{ searchShortcut }}
      </kbd>
    </button>


    <div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
      <div
        v-if="authStore.isImpersonating"
        class="flex min-w-0 items-center gap-1.5 rounded-[18px] border border-amber-400/50 bg-amber-400/10 p-1 text-amber-700 dark:text-amber-300 sm:px-2"
      >
        <span class="hidden max-w-40 truncate text-xs font-black lg:block">
          {{ t('topbar.impersonating', { name: displayName }) }}
        </span>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-[14px] px-2 text-xs font-black transition hover:bg-amber-400/20"
          :disabled="stoppingImpersonation"
          :title="t('topbar.stopImpersonation')"
          @click="stopImpersonation"
        >
          <LoaderCircle v-if="stoppingImpersonation" class="h-4 w-4 animate-spin" />
          <UserRoundX v-else class="h-4 w-4" />
          <span class="hidden md:inline">{{ t('topbar.stopImpersonation') }}</span>
        </button>
      </div>

      <DhIconButton :icon="Languages" :label="t('topbar.language')" variant="secondary" @click="localeStore.toggleLocale()" />
      <DhIconButton :icon="themeStore.resolvedTheme === 'dark' ? Sun : Moon" :label="t('topbar.theme')" variant="secondary" class="dh-topbar-optional-mobile" @click="themeStore.toggleTheme()" />
      <DhIconButton :icon="Settings" :label="t('topbar.settings')" :title="`${t('topbar.settings')} · ${APP_VERSION_DETAIL}`" variant="secondary" class="dh-topbar-settings-mobile" @click="openSettings" />

      <div v-if="canViewInbox || canViewUnreadCount" ref="inboxRoot" class="relative">
        <div class="relative">
          <DhIconButton
            :icon="Bell"
            :label="t('topbar.notifications')"
            :disabled="!canViewInbox"
            variant="secondary"
            @click="toggleInbox"
          />
          <span
            v-if="canViewUnreadCount && unreadCount > 0"
            class="pointer-events-none absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[var(--dh-primary)] px-1 text-[10px] font-black text-white shadow-sm"
          >
            {{ unreadBadge }}
          </span>
        </div>
      </div>

      <Teleport to="body">
        <section
          v-if="canViewInbox && inboxOpen"
          ref="inboxPanel"
          class="fixed inset-x-2 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] top-[calc(env(safe-area-inset-top)+5rem)] z-[100] flex min-w-0 flex-col overflow-hidden rounded-[24px] border border-[var(--dh-border)] bg-[var(--dh-card-solid)] shadow-[var(--dh-shadow-lg)] sm:bottom-auto sm:left-auto sm:right-4 sm:top-[6.25rem] sm:max-h-[72vh] sm:w-[430px]"
        >
          <div class="flex min-w-0 items-center justify-between gap-2 border-b border-[var(--dh-border)] px-3 py-3 sm:gap-3 sm:px-4">
            <div class="min-w-0 flex-1">
              <h2 class="truncate text-sm font-black text-[var(--dh-text)]">{{ t('topbar.notificationCenter') }}</h2>
              <p v-if="canViewUnreadCount" class="truncate text-xs font-semibold text-[var(--dh-text-muted)]">
                {{ unreadCount > 0 ? t('topbar.unreadCount', { count: unreadCount }) : t('topbar.allCaughtUp') }}
              </p>
            </div>
            <button
              v-if="canMarkAllRead && (!canViewUnreadCount || unreadCount > 0)"
              type="button"
              class="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-black text-[var(--dh-primary)] transition hover:bg-[var(--dh-card-hover)] sm:px-2.5 sm:text-xs"
              @click="markAllNotificationsRead"
            >
              <CheckCheck class="h-4 w-4 shrink-0" />
              <span>{{ t('topbar.markAllRead') }}</span>
            </button>
          </div>

          <div class="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain p-2">
            <div v-if="inboxLoading && inboxItems.length === 0" class="flex items-center justify-center gap-2 py-10 text-sm font-semibold text-[var(--dh-text-muted)]">
              <LoaderCircle class="h-4 w-4 animate-spin" />
              {{ t('topbar.loadingNotifications') }}
            </div>

            <div v-else-if="inboxItems.length === 0" class="px-4 py-10 text-center">
              <Bell class="mx-auto mb-3 h-7 w-7 text-[var(--dh-text-muted)]" />
              <p class="text-sm font-black text-[var(--dh-text)]">{{ t('topbar.noNotifications') }}</p>
              <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ t('topbar.noNotificationsHint') }}</p>
            </div>

            <div v-else class="space-y-1.5">
              <button
                v-for="item in inboxItems"
                :key="item.recipientId"
                type="button"
                class="w-full min-w-0 overflow-hidden rounded-[18px] border px-3 py-3 text-left transition hover:bg-[var(--dh-card-hover)]"
                :class="item.readAtUtc ? 'border-transparent bg-transparent' : 'border-[var(--dh-border)] bg-[var(--dh-card)]'"
                @click="openNotification(item)"
              >
                <div class="flex min-w-0 items-start gap-2.5 sm:gap-3">
                  <span
                    class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                    :class="item.readAtUtc ? 'bg-[var(--dh-border)]' : 'bg-[var(--dh-primary)]'"
                  />
                  <div class="min-w-0 flex-1 overflow-hidden">
                    <div class="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                      <p
                        class="min-w-0 break-words text-sm leading-5 text-[var(--dh-text)] [overflow-wrap:anywhere]"
                        :class="item.readAtUtc ? 'font-bold' : 'font-black'"
                      >
                        {{ item.subject || t('topbar.newNotification') }}
                      </p>
                      <time class="shrink-0 whitespace-nowrap text-[10px] font-bold text-[var(--dh-text-muted)]">
                        {{ formatNotificationDate(item.createdAtUtc) }}
                      </time>
                    </div>
                    <p
                      v-if="item.body"
                      class="mt-1 min-w-0 whitespace-pre-line break-words text-xs font-semibold leading-5 text-[var(--dh-text-muted)] [overflow-wrap:anywhere]"
                      :class="expandedRecipientId === item.recipientId ? '' : 'max-h-10 overflow-hidden'"
                    >
                      {{ item.body }}
                    </p>
                  </div>
                </div>
              </button>

              <button
                v-if="hasMoreNotifications"
                type="button"
                class="mt-2 flex w-full items-center justify-center gap-2 rounded-[16px] border border-[var(--dh-border)] px-3 py-2.5 text-xs font-black text-[var(--dh-text-muted)] transition hover:bg-[var(--dh-card-hover)] hover:text-[var(--dh-text)]"
                :disabled="inboxLoadingMore"
                @click="loadMoreNotifications"
              >
                <LoaderCircle v-if="inboxLoadingMore" class="h-4 w-4 animate-spin" />
                {{ inboxLoadingMore ? t('topbar.loadingPrevious') : t('topbar.viewPrevious') }}
              </button>
            </div>
          </div>
        </section>
      </Teleport>

      <DhCard
        as="div"
        padding="compact"
        data-testid="topbar-version"
        class="hidden h-11 w-fit shrink-0 items-center justify-center lg:flex"
      >
        <div class="flex flex-col items-center justify-center whitespace-nowrap text-center" :title="APP_VERSION_DETAIL" :aria-label="APP_VERSION_DETAIL">
          <span class="text-xs font-bold leading-none text-[var(--dh-text)]">v{{ APP_VERSION }}</span>
          <span v-if="APP_CHANNEL !== 'production'" class="mt-1 text-[10px] font-medium leading-none text-[var(--dh-text-muted)]">{{ APP_CHANNEL }}</span>
        </div>
      </DhCard>

      <div class="flex items-center gap-1 rounded-[20px] border p-1 transition-colors duration-200 sm:ml-1 sm:gap-3 sm:rounded-[24px] sm:px-3 sm:py-2"
        :class="themeStore.resolvedTheme === 'dark'
          ? 'border-white/15 bg-black shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
          : 'border-slate-200 bg-white/95 shadow-[0_8px_24px_rgba(15,23,42,0.09)]'">
        <button
          type="button"
          :aria-label="`${displayName}. Cambiar expresión del avatar`"
          :title="`${displayName} · Clic para cambiar expresión`"
          class="hidden shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dh-primary)] focus-visible:ring-offset-2 sm:inline-flex"
          :class="themeStore.resolvedTheme === 'dark' ? 'focus-visible:ring-offset-black' : 'focus-visible:ring-offset-white'"
          @click="avatarTapTrigger += 1; avatarAppearance.nextExpression()"
        >
          <DhAvatar :src="avatarMascot.photo" :id="authStore.userId" :name="displayName" status="online" animate="always" :follow-cursor="true" :dark-backdrop="themeStore.resolvedTheme === 'dark'" :tap-trigger="avatarTapTrigger" :preview-expressions="true" :controlled-expressions="true" :mood="avatarAppearance.expression ?? 'auto'" />
        </button>
        <div class="hidden min-w-0 xl:block">
          <p class="max-w-40 truncate text-sm font-black" :class="themeStore.resolvedTheme === 'dark' ? 'text-white' : 'text-slate-900'">{{ displayName }}</p>
          <p class="max-w-40 truncate text-xs font-semibold" :class="themeStore.resolvedTheme === 'dark' ? 'text-white/65' : 'text-slate-600'">{{ displayEmail }}</p>
        </div>
        <DhIconButton :icon="LogOut" :label="t('topbar.logout')" variant="ghost" size="sm" @click="emit('logout')" />
      </div>
    </div>
  </header>
</template>
