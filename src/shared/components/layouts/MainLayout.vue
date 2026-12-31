<script setup lang="ts">
import {
  Activity,
  BarChart3,
  Bot,
  CalendarClock,
  FileCode2,
  Globe2,
  History,
  Ship,
  BadgeDollarSign,
  Bell,
  BellRing,
  BookOpen,
  BrainCircuit,
  ClipboardList,
  FolderOpen,
  Home,
  KeyRound,
  Keyboard,
  ListTree,
  ListChecks,
  LockKeyhole,
  Megaphone,
  MonitorCheck,
  Palette,
  PanelRightClose,
  ServerCog,
  Database,
  Workflow,
  TrendingUp,
  Truck,
  Settings,
  Shield,
  Users,
  FileText,
  HardDrive,
  Mail,
  Newspaper,
  ReceiptText,
  PackagePlus,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import DhSidebar, { type SidebarItem } from '@/shared/components/organisms/DhSidebar.vue'
import DhTopbar from '@/shared/components/organisms/DhTopbar.vue'
import DholeRealtimeStatus from '@/shared/components/organisms/DholeRealtimeStatus.vue'
import DhWorkspaceTabs from '@/shared/components/organisms/DhWorkspaceTabs.vue'
import DhCommandPalette, {
  type CommandItem,
} from '@/shared/components/organisms/DhCommandPalette.vue'
import { CRM_WORKSPACE_SCOPES, PRICING_SCOPES, SIGNATURE_SCOPES, SRM_CONFIG_SCOPES, VIEW_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { currentProfileIdentity, profileWorkspace, queueProfileSection } from '@/core/services/userProfileService'
import { useShortcutStore, eventToShortcut } from '@/core/stores/shortcutStore'
import { usePersonalAppearanceActions } from '@/core/stores/personalAppearanceStore'
import { useLocale } from '@/core/stores/locale'
import { useWorkspaceTabsStore } from '@/core/stores/workspaceTabsStore'
import { translateUiText } from '@/core/i18n/uiTextBridge'
import { crmEnabled } from '@/modules/crm/services/crmApi'
import { hasCrmCalendarAdministratorRole } from '@/modules/crm/model/crmCalendarAdministrator'
import { searchGlobalRecords, type GlobalSearchRecord } from '@/core/services/globalSearchService'

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'dhole.sidebar.collapsed'
const SPLIT_RATIO_STORAGE_KEY = 'dhole.workspace.splitRatio'

const router = useRouter()
const { t } = useI18n()
const authStore = useAuthStore()
const shortcutStore = useShortcutStore()
const { toggleMode } = usePersonalAppearanceActions()
const localeStore = useLocale()
const tabsStore = useWorkspaceTabsStore()

const commandOpen = ref(false)
const commandQuery = ref('')
const recordMatches = ref<GlobalSearchRecord[]>([])
const searchLoading = ref(false)
const searchFailures = ref(0)
let searchTimeout: ReturnType<typeof setTimeout> | undefined
let searchGeneration = 0
const mobileSidebarOpen = ref(false)
const splitViewportReady = ref(false)
const splitContainerRef = ref<HTMLElement | null>(null)
const splitResizing = ref(false)
let splitMediaQuery: MediaQueryList | null = null

const storedSplitRatio = Number(localStorage.getItem(SPLIT_RATIO_STORAGE_KEY) || 50)
const splitRatio = ref(Number.isFinite(storedSplitRatio) ? Math.min(70, Math.max(30, storedSplitRatio)) : 50)

const sidebarCollapsed = ref(localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true')
const isEmbedded = new URLSearchParams(window.location.search).get('dhEmbed') === '1'
const splitLayoutActive = computed(
  () => Boolean(tabsStore.splitPane && !isEmbedded && splitViewportReady.value),
)
const effectiveSidebarCollapsed = computed(() => splitLayoutActive.value || sidebarCollapsed.value)

const contentClass = computed(() => {
  return effectiveSidebarCollapsed.value ? 'pl-0 lg:pl-28' : 'pl-0 lg:pl-80'
})

const splitFrameUrl = computed(() => {
  const pane = tabsStore.splitPane
  if (!pane) return ''

  const url = new URL(pane.path, window.location.origin)
  url.searchParams.set('dhEmbed', '1')
  return url.toString()
})

let applyingProfileWorkspace = false
watch(profileWorkspace, (data) => {
  applyingProfileWorkspace = true
  sidebarCollapsed.value = data.sidebarCollapsed === true
  splitRatio.value = typeof data.splitRatio === 'number' ? Math.min(70, Math.max(30, data.splitRatio)) : 50
  applyingProfileWorkspace = false
}, { immediate: true, flush: 'sync' })
watch(sidebarCollapsed, (value) => {
  if (applyingProfileWorkspace) return
  if (!currentProfileIdentity()) localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(value))
  queueProfileSection('workspace', { sidebarCollapsed: value })
}, { flush: 'sync' })

watch(
  () => router.currentRoute.value.fullPath,
  () => {
    mobileSidebarOpen.value = false
  },
)

function syncSplitViewport(event?: MediaQueryListEvent) {
  splitViewportReady.value = event?.matches ?? splitMediaQuery?.matches ?? false
}

function updateSplitRatio(clientX: number) {
  const container = splitContainerRef.value
  if (!container) return

  const rect = container.getBoundingClientRect()
  if (rect.width <= 0) return

  const next = ((clientX - rect.left) / rect.width) * 100
  splitRatio.value = Math.min(70, Math.max(30, next))
}

function handleSplitPointerMove(event: PointerEvent) {
  if (!splitResizing.value) return
  updateSplitRatio(event.clientX)
}

function stopSplitResize() {
  if (!splitResizing.value) return

  splitResizing.value = false
  if (!currentProfileIdentity()) localStorage.setItem(SPLIT_RATIO_STORAGE_KEY, splitRatio.value.toFixed(2))
  queueProfileSection('workspace', { splitRatio: splitRatio.value })
  document.documentElement.style.cursor = ''
  document.documentElement.style.userSelect = ''
  window.removeEventListener('pointermove', handleSplitPointerMove)
  window.removeEventListener('pointerup', stopSplitResize)
  window.removeEventListener('pointercancel', stopSplitResize)
}

function startSplitResize(event: PointerEvent) {
  event.preventDefault()
  splitResizing.value = true
  updateSplitRatio(event.clientX)
  document.documentElement.style.cursor = 'col-resize'
  document.documentElement.style.userSelect = 'none'
  window.addEventListener('pointermove', handleSplitPointerMove)
  window.addEventListener('pointerup', stopSplitResize)
  window.addEventListener('pointercancel', stopSplitResize)
}

function resetSplitRatio() {
  splitRatio.value = 50
  if (!currentProfileIdentity()) localStorage.setItem(SPLIT_RATIO_STORAGE_KEY, '50')
  queueProfileSection('workspace', { splitRatio: 50 })
}

function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value
}

function toggleMobileSidebar() {
  mobileSidebarOpen.value = !mobileSidebarOpen.value
}

function canView(scope: string): boolean {
  return authStore.hasScope(scope)
}

function isSuperUser(): boolean {
  return authStore.hasRole('SuperUsuario') || authStore.hasRole('SuperUser') || authStore.hasRole('superusuario')
}

const securityChildren = computed<SidebarItem[]>(() => {
  const children: SidebarItem[] = []

  if (canView(VIEW_SCOPES.users)) {
    children.push({ label: t('sidebar.users'), path: '/auth/users', icon: Users })
  }

  if (canView(VIEW_SCOPES.roles)) {
    children.push({ label: t('sidebar.roles'), path: '/auth/roles', icon: Shield })
  }

  if (canView(VIEW_SCOPES.scopes)) {
    children.push({ label: t('sidebar.scopes'), path: '/auth/scopes', icon: KeyRound })
  }

  if (canView(VIEW_SCOPES.sessions)) {
    children.push({ label: t('sidebar.sessions'), path: '/auth/sessions', icon: MonitorCheck })
  }

  return children
})

const configChildren = computed<SidebarItem[]>(() => {
  const children: SidebarItem[] = []

  if (canView(VIEW_SCOPES.catalogs)) {
    children.push({ label: t('sidebar.catalogs'), path: '/config/catalogs', icon: ListTree })
  }

  return children
})

const pricingChildren = computed<SidebarItem[]>(() => {
  const children: SidebarItem[] = []

  const canOpenPricing =
    canView(VIEW_SCOPES.pricing) ||
    canView(VIEW_SCOPES.pricingRates) ||
    canView(VIEW_SCOPES.pricingImports) ||
    canView(VIEW_SCOPES.pricingDecisions) ||
    canView(VIEW_SCOPES.pricingCosts) ||
    canView(VIEW_SCOPES.pricingRateTerms) ||
    canView(PRICING_SCOPES.ownLclConsolidations.view)

  if (canView(VIEW_SCOPES.pricingImports)) {
    children.push({
      label: t('sidebar.emailImports'),
      path: '/pricing/email-imports',
      icon: Mail,
    })
    children.push({ label: t('sidebar.importedRates'), path: '/pricing/imports', icon: FileText })
    children.push({ label: t('sidebar.logisticsNews'), path: '/pricing/news', icon: Newspaper })
  }

  if (canOpenPricing) {
    children.push({ label: t('sidebar.pricingPanel'), path: '/pricing', icon: TrendingUp })
  }

  if (canView(VIEW_SCOPES.pricingCosts)) {
    children.push({ label: t('sidebar.costs'), path: '/pricing/costs', icon: BadgeDollarSign })
  }

  if (canView(VIEW_SCOPES.pricingRates)) {
    children.push({ label: t('sidebar.rates'), path: '/pricing/rates', icon: ReceiptText })
    children.push({ label: t('sidebar.tariffs'), path: '/pricing/tariffs', icon: BookOpen })
  }

  if (canView(VIEW_SCOPES.pricingCompetition)) {
    children.push({ label: t('sidebar.competitorRates'), path: '/pricing/competition', icon: FileText })
  }

  if (canView(PRICING_SCOPES.ownLclConsolidations.create)) {
    children.push({ label: t('sidebar.ftlTariffs'), path: '/pricing/ftl-tariffs', icon: Truck })
  }

  if (canView('pricing.rate-request.view-all')) {
    children.push({ label: t('sidebar.commercialReport'), path: '/pricing/commercial-report', icon: FileText })
  }

  if (canView(VIEW_SCOPES.pricingSellerAssignment)) {
    children.push({ label: t('sidebar.sellerVisibility'), path: '/pricing/seller-visibility', icon: Users })
  }

  if (canView(VIEW_SCOPES.pricingRateTerms)) {
    children.push({ label: t('sidebar.rateTerms'), path: '/pricing/rate-terms', icon: ListChecks })
  }

  return children
})

const reportsChildren = computed<SidebarItem[]>(() => {
  const children: SidebarItem[] = []

  if (canView(VIEW_SCOPES.reportsTemplates)) {
    children.push({
      label: t('sidebar.reportTemplates'),
      path: '/reports/templates',
      icon: FileText,
    })
  }

  return children
})

const marketingChildren = computed<SidebarItem[]>(() => {
  if (!canView(SIGNATURE_SCOPES.view)) return []
  return [{ label: t('sidebar.emailSignatures'), path: '/email-signatures', icon: Mail }]
})

const monitoringChildren = computed<SidebarItem[]>(() => {
  const children: SidebarItem[] = []

  if (canView(VIEW_SCOPES.auditLogs)) {
    children.push({
      label: t('sidebar.audits'),
      path: '/auditlogs/events',
      icon: ClipboardList,
    })
  }

  if (canView(VIEW_SCOPES.monitoring) || isSuperUser()) {
    children.push({
      label: t('sidebar.serviceMonitoring'),
      path: '/monitoring/services',
      icon: ServerCog,
    })
  }

  if (['dhole.notifications.messages.view', 'dhole.notifications.messages.create', 'dhole.notifications.history.entity.view', 'dhole.notifications.history.recipient.view'].some(canView)) {
    children.push({
      label: t('sidebar.notificationAdministration'),
      path: '/monitoring/notifications',
      icon: Bell,
    })
  }

  if (canView(VIEW_SCOPES.notificationTemplates)) {
    children.push({
      label: t('sidebar.notificationTemplates'),
      path: '/monitoring/notifications/templates',
      icon: BellRing,
    })
  }

  if (canView(VIEW_SCOPES.storage) || isSuperUser()) {
    children.push({
      label: t('sidebar.storage'),
      path: '/storage',
      icon: HardDrive,
    })
  }

  return children
})

const sidebarItems = computed<SidebarItem[]>(() => {
  const items: SidebarItem[] = [
    {
      label: t('sidebar.dashboard'),
      path: '/home',
      icon: Home,
    },
  ]

  if (canView('dhole.analytics.workspace.view')) {
    items.push({ label: t('analyticsPreview.title'), path: '/analytics', icon: BarChart3 })
  }

  // Use effective session scopes for the actual rendered CRM sidebar.
  // Customer-specific analyses, followups and credit remain inside account detail.
  if ((crmEnabled() && CRM_WORKSPACE_SCOPES.some(scope => canView(scope))) ||
      (crmEnabled() && hasCrmCalendarAdministratorRole(role => authStore.hasRole(role)))) {
    const crmChildren: SidebarItem[] = []
    if (canView('crm.account.read') || canView('crm.account.read-all'))
      crmChildren.push({ label: t('crm.nav.accounts'), path: '/crm/accounts', icon: Users })
    if (canView('crm.contact.read'))
      crmChildren.push({ label: t('crm.nav.contacts'), path: '/crm/contacts', icon: Users })
    if (canView('crm.lead.read') || canView('crm.lead.read-all'))
      crmChildren.push({ label: t('crm.nav.leads'), path: '/crm/leads', icon: Users })
    if (canView('crm.followup.manage') || canView('crm.task.manage') ||
        hasCrmCalendarAdministratorRole(role => authStore.hasRole(role)))
      crmChildren.push({ label: t('crm.nav.followups'), path: '/crm/followups', icon: CalendarClock })
    if (crmChildren.length > 0)
      items.push({ label: t('crm.title'), icon: Users, children: crmChildren })
  }

  if ((canView('operations.team.read') || canView('operations.team.manage')) || canView('operations.case.read') || canView('dhole.operations.consolidation-itineraries.view')) {
    const operationsChildren: SidebarItem[] = []
    if (canView('operations.case.read')) {
      operationsChildren.push({ label: t('operations.cases'), path: '/operations/cases', icon: FolderOpen })
    }
    if (canView('dhole.operations.consolidation-itineraries.view'))
      operationsChildren.push({ label: t('operations.itineraries'), path: '/operations/itineraries', icon: CalendarClock })
    if (canView('operations.case.read'))
      operationsChildren.push({ label: t('operations.gcf'), path: '/operations/gcf', icon: History })
    if ((canView('operations.team.read') || canView('operations.team.manage')))
      operationsChildren.push({ label: t('operations.teams'), path: '/operations/teams', icon: Users })
    items.push({ label: t('operations.title'), icon: Workflow, children: operationsChildren })
  }

  if (canView(SRM_CONFIG_SCOPES.suppliersView)) {
    items.push({ label: t('srm.title'), icon: Truck, children: [
      { label: t('srm.suppliers'), path: '/srm/suppliers', icon: Users },
    ] })
  }

    const ownConsolidationChildren: SidebarItem[] = []
  if (canView(PRICING_SCOPES.ownLclConsolidations.view)) {
    ownConsolidationChildren.push({
      label: t('sidebar.ownLcl'),
      path: '/pricing/own-lcl',
      icon: Ship,
    })
  }
  if (canView(PRICING_SCOPES.ownLclConsolidations.create)) {
    ownConsolidationChildren.push({
      label: t('sidebar.ownLtl'),
      path: '/pricing/own-ltl',
      icon: Truck,
    })
  }
  if (ownConsolidationChildren.length > 0) {
    items.push({
      label: t('sidebar.ownConsolidations'),
      icon: PackagePlus,
      children: ownConsolidationChildren,
    })
  }

  if (pricingChildren.value.length > 0) {
    items.push({ label: t('sidebar.pricing'), icon: TrendingUp, children: pricingChildren.value })
  }

  if (configChildren.value.length > 0) {
    items.push({ label: t('sidebar.config'), icon: BookOpen, children: configChildren.value })
  }

  if (marketingChildren.value.length > 0) {
    items.push({ label: t('sidebar.marketing'), icon: Megaphone, children: marketingChildren.value })
  }

  if (reportsChildren.value.length > 0) {
    items.push({ label: t('sidebar.reports'), icon: FileText, children: reportsChildren.value })
  }

  if (securityChildren.value.length > 0) {
    items.push({ label: t('sidebar.security'), icon: LockKeyhole, children: securityChildren.value })
  }

  // Keep API discovery aligned with the router; the Webhooks view still enforces explicit data scopes.
  const apiChildren: SidebarItem[] = []
  if (['dhole.gateway.third-party.endpoints.view', 'dhole.gateway.third-party.endpoints.create', 'dhole.gateway.third-party.keys.view'].some(canView)) {
    apiChildren.push({
      label: 'APIs para terceros',
      path: '/integrations/third-party',
      icon: Globe2,
    })
  }
  if (canView('dynamics.admin') || canView('dynamics.security.admin')) {
    apiChildren.push({
      label: t('sidebar.dynamics'),
      path: '/dynamics',
      icon: Database,
    })
  }
  if (['dhole.integrations.webhooks.status.view', 'dhole.integrations.webhooks.subscriptions.view', 'dhole.integrations.webhooks.receipts.view', 'dhole.integrations.carriers.status.view', 'integrations.webhooks.read', 'integrations.thirdparty.manage', 'dynamics.admin', 'dynamics.security.admin'].some(canView)) {
    apiChildren.push({
      label: 'Webhooks e integraciones de navieras',
      path: '/integrations/webhooks',
      icon: Ship,
    })
  }
  if (apiChildren.length > 0) {
    items.push({
      label: 'APIs',
      icon: Globe2,
      children: apiChildren,
    })
  }


  const agentChildren: SidebarItem[] = []
  const canManageAgent =
    canView('dhole.agent.extraction-profiles.view') ||
    canView(VIEW_SCOPES.agentProviders) ||
    canView(VIEW_SCOPES.agentDefinitions) ||
    canView(VIEW_SCOPES.agentCredentials) ||
    canView(VIEW_SCOPES.agentBrowserProfiles) ||
    canView(VIEW_SCOPES.agentSchedules) ||
    canView(VIEW_SCOPES.agentExecutions)

  if (canManageAgent) {
    if (canView('dhole.agent.extraction-profiles.view')) agentChildren.push({
      label: t('sidebar.agentProfiles'),
      path: '/agents/profiles',
      icon: Bot,
    })

    if (canView(VIEW_SCOPES.agentExecutions)) {
      agentChildren.push({
        label: t('sidebar.agentExecutions'),
        path: '/agents/executions',
        icon: History,
      })
    }

    if (canView(VIEW_SCOPES.agentExecutions) && canView(VIEW_SCOPES.agentBrowserProfiles)) {
      agentChildren.push({
        label: t('sidebar.agentGenerations'),
        path: '/agents/generations',
        icon: Workflow,
      })
    }

    const canViewAdvancedAgent =
      canView(VIEW_SCOPES.agentProviders) ||
      canView(VIEW_SCOPES.agentDefinitions) ||
      canView(VIEW_SCOPES.agentCredentials) ||
      canView(VIEW_SCOPES.agentBrowserProfiles) ||
      canView(VIEW_SCOPES.agentSchedules)

    if (canViewAdvancedAgent) {
      agentChildren.push({
        label: t('sidebar.agentAdvanced'),
        path: '/agents/advanced',
        icon: Settings,
      })
    }

    items.push({
      label: t('sidebar.agents'),
      icon: Bot,
      children: agentChildren,
    })
  }

  const canManageAi =
    canView(VIEW_SCOPES.aiConnections) ||
    canView(VIEW_SCOPES.aiModels) ||
    canView(VIEW_SCOPES.aiProfiles) ||
    canView(VIEW_SCOPES.aiPromptTemplates) ||
    canView(VIEW_SCOPES.aiExecutions) ||
    canView(VIEW_SCOPES.aiAssistant)

  if (canManageAi) {
    items.push({
      label: t('sidebar.ai'),
      icon: BrainCircuit,
      children: [
        {
          label: t('sidebar.aiCenter'),
          path: '/ai',
          icon: BrainCircuit,
        },
        ...(canView(VIEW_SCOPES.aiExecutions) ? [{
          label: 'Centro de colas',
          path: '/ai/queue',
          icon: Activity,
        }] : []),
      ],
    })
  }

  if (monitoringChildren.value.length > 0) {
    items.push({
      label: t('sidebar.monitoring'),
      icon: ServerCog,
      children: monitoringChildren.value,
    })
  }

  items.push({
    label: t('sidebar.settings'),
    icon: Settings,
    children: [
      { label: t('sidebar.appearance'), path: '/settings/appearance', icon: Palette },
      { label: t('sidebar.shortcuts'), path: '/settings/shortcuts', icon: Keyboard },
    ],
  })

  return items
})

const commands = computed<CommandItem[]>(() => {
  const result: CommandItem[] = []

  for (const item of sidebarItems.value) {
    if (item.path) {
      result.push({ id: item.path, title: item.label, description: item.path, icon: item.icon })
    }

    for (const child of item.children ?? []) {
      if (!child.path) continue
      result.push({ id: child.path, title: child.label, description: child.path, icon: child.icon })
    }
  }

  return result
})

const filteredCommands = computed(() => {
  const query = commandQuery.value.trim().toLowerCase()

  if (!query) return commands.value

  return commands.value.filter((item) =>
    `${item.title} ${item.description ?? ''}`.toLowerCase().includes(query),
  )
})

const searchItems = computed<CommandItem[]>(() => {
  const records: CommandItem[] = recordMatches.value.map((record) => ({
    id: record.path,
    title: record.title,
    description: record.description,
    category: record.category,
    kind: 'record',
    icon: ReceiptText,
  }))
  const navigation = filteredCommands.value.map((command) => ({ ...command, kind: 'navigation' as const }))
  return commandQuery.value.trim().length >= 2 ? [...records, ...navigation] : navigation
})

watch([commandQuery, commandOpen], ([query, isOpen]) => {
  if (searchTimeout) clearTimeout(searchTimeout)
  const generation = ++searchGeneration
  recordMatches.value = []
  searchFailures.value = 0
  searchLoading.value = false

  if (!isOpen || query.trim().length < 2) return

  searchLoading.value = true
  searchTimeout = setTimeout(async () => {
    try {
      const response = await searchGlobalRecords(query, (scope) => authStore.hasScope(scope))
      if (generation !== searchGeneration || !commandOpen.value) return
      recordMatches.value = response.records
      searchFailures.value = response.failedSources
    } catch {
      if (generation === searchGeneration) searchFailures.value = 1
    } finally {
      if (generation === searchGeneration) searchLoading.value = false
    }
  }, 350)
})

function selectCommand(item: CommandItem) {
  commandOpen.value = false
  commandQuery.value = ''
  router.push(item.id)
}

function logout() {
  authStore.clearSession()
  tabsStore.clear()
  router.push('/login')
}

function closeAllTabs() {
  tabsStore.clear()
  router.replace('/home')
}

function closeCurrentTab() {
  if (!tabsStore.activeKey) return

  const activeTab = tabsStore.tabs.find((tab) => tab.key === tabsStore.activeKey)

  if (!activeTab || activeTab.closable === false) return

  const key = tabsStore.activeKey

  tabsStore.closeTab(key)

  const active = tabsStore.tabs.find((x) => x.key === tabsStore.activeKey)

  router.push(active?.path ?? '/home')
}


const activePaneTitle = computed(() => {
  const tab = tabsStore.activeTab
  if (!tab) return t('sidebar.dashboard')
  if (tab.titleKey) return t(tab.titleKey)
  return translateUiText(tab.title, localeStore.getLocale())
})

const splitPaneTitle = computed(() => {
  const pane = tabsStore.splitPane
  if (!pane) return ''
  if (pane.titleKey) return t(pane.titleKey)
  return translateUiText(pane.title, localeStore.getLocale())
})

function readDraggedTabKey(event: DragEvent): string | null {
  return (
    event.dataTransfer?.getData('application/dhole-tab-key') ||
    event.dataTransfer?.getData('text/plain') ||
    null
  )
}

function handlePaneDragOver(event: DragEvent) {
  event.preventDefault()
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }
}

function dropTabToMain(event: DragEvent) {
  event.preventDefault()
  const key = readDraggedTabKey(event)
  if (!key) return

  const tab = tabsStore.moveTabToMain(key)
  if (tab) {
    router.push(tab.path)
  }
}

function dropTabToSplit(event: DragEvent) {
  event.preventDefault()
  const key = readDraggedTabKey(event)
  if (!key) return

  const wasActive = tabsStore.activeKey === key
  tabsStore.openSplitPane(key)

  if (wasActive) {
    router.push(tabsStore.activeTab?.path ?? '/home')
  }
}

function closeMainPane() {
  const activeTab = tabsStore.activeTab

  if (activeTab?.closable) {
    tabsStore.closeTab(activeTab.key)
  }

  const promoted = tabsStore.promoteSplitPaneToMain()
  const next = promoted ?? tabsStore.activeTab

  router.push(next?.path ?? '/home')
}

function dispatchShortcut(name: string) {
  window.dispatchEvent(new CustomEvent(name))
}

function isShortcutRecorderTarget(event: KeyboardEvent): boolean {
  const target = event.target

  return (
    target instanceof Element && Boolean(target.closest('[data-dhole-shortcut-recorder="true"]'))
  )
}

function handleShortcut(event: KeyboardEvent) {
  if (isShortcutRecorderTarget(event)) return

  const keys = eventToShortcut(event)
  const shortcut = shortcutStore.byKeys(keys)

  if (!shortcut) return

  event.preventDefault()
  event.stopPropagation()
  event.stopImmediatePropagation()

  if (shortcut.action === 'global.search') {
    commandOpen.value = true
    return
  }

  if (shortcut.action === 'record.create') {
    dispatchShortcut('dhole:create')
    return
  }

  if (shortcut.action === 'record.save') {
    dispatchShortcut('dhole:save')
    return
  }

  if (shortcut.action === 'tab.close') {
    closeCurrentTab()
    return
  }

  if (shortcut.action === 'tab.closeAll') {
    closeAllTabs()
    return
  }

  if (shortcut.action === 'theme.toggle') {
    void toggleMode()
    return
  }

  if (shortcut.action === 'locale.toggle') {
    localeStore.toggleLocale()
  }
}

onMounted(() => {
  splitMediaQuery = window.matchMedia('(min-width: 1024px)')
  syncSplitViewport()
  splitMediaQuery.addEventListener('change', syncSplitViewport)

  window.addEventListener('keydown', handleShortcut, { capture: true })
})

onBeforeUnmount(() => {
  ++searchGeneration
  if (searchTimeout) clearTimeout(searchTimeout)
  splitMediaQuery?.removeEventListener('change', syncSplitViewport)
  splitMediaQuery = null
  stopSplitResize()
  window.removeEventListener('keydown', handleShortcut, { capture: true })
})
</script>

<template>
  <div v-if="isEmbedded" class="min-h-screen p-2 sm:p-4">
    <RouterView />
  </div>

  <div v-else class="min-h-screen">
    <DhSidebar
      :items="sidebarItems"
      :collapsed="effectiveSidebarCollapsed"
      :mobile-open="mobileSidebarOpen"
      @toggle-collapse="toggleSidebar"
      @close="mobileSidebarOpen = false"
    />

    <div class="min-h-screen min-w-0 pr-0 transition-[padding] duration-300 sm:pr-2 lg:pr-4" :class="contentClass">
      <DhTopbar @navigation="toggleMobileSidebar" @search="commandOpen = true" @logout="logout" />
      <DholeRealtimeStatus />
      <DhWorkspaceTabs />

      <main class="min-w-0 p-2 sm:p-4">
        <div
          v-if="splitLayoutActive"
          ref="splitContainerRef"
          class="flex min-w-0 items-stretch"
        >
          <section
            class="dh-glass dh-liquid min-h-[calc(100vh-10rem)] min-w-0 shrink-0 overflow-hidden rounded-[24px] sm:rounded-[32px]"
            :style="{ flexBasis: `${splitRatio}%` }"
            @dragover="handlePaneDragOver"
            @drop="dropTabToMain"
          >
            <div class="flex items-center justify-between border-b border-[var(--dh-border)] bg-[var(--dh-shell)] px-4 py-3">
              <h2 class="truncate text-sm font-black text-[var(--dh-text)]">{{ activePaneTitle }}</h2>

              <button
                class="rounded-2xl p-2 text-[var(--dh-text-muted)] transition hover:bg-[var(--dh-card-hover)] hover:text-[var(--dh-text)]"
                :title="t('tabs.closePane')"
                :aria-label="t('tabs.closePane')"
                @click="closeMainPane"
              >
                <PanelRightClose class="h-4 w-4" />
              </button>
            </div>

            <div class="h-[calc(100vh-14rem)] overflow-y-auto p-2 sm:p-4 dh-scrollbar">
              <RouterView />
            </div>
          </section>

          <button
            type="button"
            class="group relative mx-1 w-3 shrink-0 cursor-col-resize touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--dh-primary)]"
            :title="t('tabs.resizeSplit')"
            :aria-label="t('tabs.resizeSplit')"
            @pointerdown="startSplitResize"
            @dblclick="resetSplitRatio"
          >
            <span class="absolute inset-y-5 left-1/2 w-1 -translate-x-1/2 rounded-full bg-[var(--dh-border)] transition group-hover:bg-[var(--dh-primary)]" />
          </button>

          <section
            class="dh-glass dh-liquid min-h-[calc(100vh-10rem)] min-w-0 flex-1 overflow-hidden rounded-[24px] sm:rounded-[32px]"
            @dragover="handlePaneDragOver"
            @drop="dropTabToSplit"
          >
            <div class="flex items-center justify-between border-b border-[var(--dh-border)] bg-[var(--dh-shell)] px-4 py-3">
              <h2 class="truncate text-sm font-black text-[var(--dh-text)]">{{ splitPaneTitle }}</h2>

              <button
                class="rounded-2xl p-2 text-[var(--dh-text-muted)] transition hover:bg-[var(--dh-card-hover)] hover:text-[var(--dh-text)]"
                :title="t('tabs.closeSplit')"
                :aria-label="t('tabs.closeSplit')"
                @click="tabsStore.closeSplitPane()"
              >
                <PanelRightClose class="h-4 w-4" />
              </button>
            </div>

            <iframe
              :key="tabsStore.splitPane?.path"
              :src="splitFrameUrl"
              class="h-[calc(100vh-14rem)] w-full border-0 bg-transparent"
              :title="t('tabs.splitWorkspace')"
            />
          </section>
        </div>

        <RouterView v-else />
      </main>
    </div>

    <DhCommandPalette
      v-model:query="commandQuery"
      :open="commandOpen"
      :items="searchItems"
      :loading="searchLoading"
      :failed-sources="searchFailures"
      @close="commandOpen = false"
      @select="selectCommand"
    />
  </div>
</template>
