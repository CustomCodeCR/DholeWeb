import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Component } from 'vue'

import {
  CircleDollarSign,
  BarChart3,
  BookOpen,
  ClipboardList,
  KeyRound,
  LayoutDashboard,
  ListTree,
  ListChecks,
  MonitorCog,
  Settings,
  Shield,
  TrendingUp,
  Users,
  FileText,
  Mail,
  Megaphone,
  BrainCircuit,
  HardDrive,
  Bell,
  BellRing,
  Truck,
  PackagePlus,
  Database,
  Globe2,
} from 'lucide-vue-next'
import { useAuthStore } from '@/core/stores/authStore'
import { CRM_WORKSPACE_SCOPES, PRICING_SCOPES, SRM_CONFIG_SCOPES, VIEW_SCOPES, DATA_EXTRACTION_SCOPES, AGENT_SCOPES } from '@/core/auth/scopes'
import { crmEnabled } from '@/modules/crm/services/crmApi'
import { hasCrmCalendarAdministratorRole } from '@/modules/crm/model/crmCalendarAdministrator'

export interface SidebarItem {
  labelKey: string
  icon: Component
  to?: string
  name?: string
  requiredScope?: string
  requiredAnyScopes?: string[]
  requiredAllScopes?: string[]
  requiredRole?: string
  children?: SidebarItem[]
}

export interface SidebarSection {
  sectionKey?: string
  items: SidebarItem[]
}

export interface SidebarItemView extends SidebarItem {
  label: string
  children?: SidebarItemView[]
}

export interface SidebarSectionView {
  section: string
  items: SidebarItemView[]
}

const SIDEBAR_NAVIGATION: SidebarSection[] = [
  {
    items: [
      {
        labelKey: 'sidebar.dashboard',
        icon: LayoutDashboard,
        to: '/home',
        name: 'dashboard',
      },
      {
        labelKey: 'analyticsPreview.title',
        icon: BarChart3,
        to: '/analytics',
        name: 'analytics',
        requiredScope: 'dhole.analytics.workspace.view',
      },
      {
        labelKey: 'sidebar.apis',
        icon: Globe2,
        name: 'apis-root',
        children: [
          {
            labelKey: 'Webhooks',
            icon: Globe2,
            to: '/integrations/webhooks',
            name: 'integration-webhooks',
            requiredAnyScopes: ['dhole.integrations.webhooks.status.view', 'dhole.integrations.webhooks.subscriptions.view', 'dhole.integrations.webhooks.receipts.view', 'dhole.integrations.carriers.status.view', 'integrations.webhooks.read', 'integrations.thirdparty.manage', 'dynamics.admin', 'dynamics.security.admin'],
          },
          {
            labelKey: 'sidebar.thirdPartyApis',
            icon: Globe2,
            to: '/integrations/third-party',
            name: 'third-party-apis',
            requiredAnyScopes: ['dhole.gateway.third-party.endpoints.view', 'dhole.gateway.third-party.endpoints.create', 'dhole.gateway.third-party.keys.view'],
          },
          {
            labelKey: 'sidebar.dynamics',
            icon: Database,
            to: '/dynamics',
            name: 'dynamics-connections',
            requiredAnyScopes: ["dynamics.admin","dynamics.security.admin","dhole.dynamics.connections.view","dhole.dynamics.connections.upsert","dhole.dynamics.connections.rotate-secret","dhole.dynamics.connections.test","dhole.dynamics.console.view-overview","dhole.dynamics.console.view-jobs","dhole.dynamics.console.view-audit","dhole.dynamics.console.view-observations","dhole.dynamics.console.view-schedules","dhole.dynamics.console.view-diagnostics","dhole.dynamics.clients.view","dhole.dynamics.clients.register","dhole.dynamics.grants.view","dhole.dynamics.grants.upsert","dhole.dynamics.records.search","dhole.dynamics.records.view-detail","dhole.dynamics.records.create","dhole.dynamics.records.edit","dhole.dynamics.records.delete","dhole.dynamics.event-automations.view","dhole.dynamics.event-automations.upsert","dhole.dynamics.event-automations.view-pricing-fields"],
          },
        ],
      },
      {
        labelKey: 'crm.title',
        icon: Users,
        to: '/crm',
        name: 'crm-root',
        requiredAnyScopes: [...CRM_WORKSPACE_SCOPES],
        children: [
          { labelKey: 'crm.nav.accounts', icon: Users, to: '/crm/accounts', name: 'crm-accounts', requiredAnyScopes: ['crm.account.read', 'crm.account.read-all'] },
          { labelKey: 'crm.nav.contacts', icon: Users, to: '/crm/contacts', name: 'crm-contacts', requiredScope: 'crm.contact.read' },
          { labelKey: 'crm.nav.leads', icon: Users, to: '/crm/leads', name: 'crm-leads', requiredAnyScopes: ['crm.lead.read', 'crm.lead.read-all'] },
          { labelKey: 'crm.nav.followups', icon: ClipboardList, to: '/crm/followups', name: 'crm-followups', requiredAnyScopes: ['crm.followup.manage', 'crm.task.manage'] },
        ],
      },
      {
        labelKey: 'srm.title',
        icon: Truck,
        name: 'srm-root',
        requiredScope: SRM_CONFIG_SCOPES.suppliersView,
        children: [
          { labelKey: 'srm.suppliers', icon: Users, to: '/srm/suppliers', name: 'srm-suppliers', requiredScope: SRM_CONFIG_SCOPES.suppliersView },
        ],
      },
      {
        labelKey: 'sidebar.marketing',
        icon: Megaphone,
        name: 'marketing-root',
        children: [
          {
            labelKey: 'sidebar.emailSignatures',
            icon: Mail,
            to: '/email-signatures',
            name: 'email-signatures',
            requiredScope: 'dhole.content.signatures.view',
          },
        ],
      },
      {
        labelKey: 'sidebar.security',
        icon: Shield,
        name: 'security',
        children: [
          {
            labelKey: 'sidebar.users',
            icon: Users,
            to: '/auth/users',
            name: 'users',
            requiredScope: VIEW_SCOPES.users,
          },
          {
            labelKey: 'sidebar.roles',
            icon: Shield,
            to: '/auth/roles',
            name: 'roles',
            requiredScope: VIEW_SCOPES.roles,
          },
          {
            labelKey: 'sidebar.scopes',
            icon: KeyRound,
            to: '/auth/scopes',
            name: 'scopes',
            requiredScope: VIEW_SCOPES.scopes,
          },
          {
            labelKey: 'sidebar.sessions',
            icon: MonitorCog,
            to: '/auth/sessions',
            name: 'sessions',
            requiredScope: VIEW_SCOPES.sessions,
          },
        ],
      },
      {
        labelKey: 'sidebar.config',
        icon: BookOpen,
        name: 'config',
        children: [
          {
            labelKey: 'sidebar.catalogs',
            icon: ListTree,
            to: '/config/catalogs',
            name: 'catalogs',
            requiredScope: VIEW_SCOPES.catalogs,
          },
        ],
      },
      {
        labelKey: 'sidebar.pricing',
        icon: TrendingUp,
        name: 'pricing',
        children: [
          {
            labelKey: 'sidebar.requestRate',
            icon: FileText,
            to: '/pricing/request-rate',
            name: 'pricing-seller-rate-request',
            requiredScope: 'pricing.rate-request.create',
          },
          {
            labelKey: 'sidebar.pricingPanel',
            icon: TrendingUp,
            to: '/pricing',
            name: 'pricing',
            requiredScope: VIEW_SCOPES.pricing,
          },
          {
            labelKey: 'sidebar.costs',
            icon: CircleDollarSign,
            to: '/pricing/costs',
            name: 'pricing-costs',
            requiredScope: VIEW_SCOPES.pricingCosts,
          },
          {
            labelKey: 'sidebar.ownConsolidations',
            icon: PackagePlus,
            name: 'pricing-own-consolidations',
            children: [
              {
                labelKey: 'sidebar.ownLcl',
                icon: PackagePlus,
                to: '/pricing/own-lcl',
                name: 'pricing-own-lcl',
                requiredScope: PRICING_SCOPES.ownLclConsolidations.create,
              },
              {
                labelKey: 'sidebar.ownLtl',
                icon: Truck,
                to: '/pricing/own-ltl',
                name: 'pricing-own-ltl',
                requiredScope: PRICING_SCOPES.ownLclConsolidations.create,
              },
            ],
          },
          {
            labelKey: 'sidebar.importedRates',
            icon: FileText,
            to: '/pricing/imports',
            name: 'pricing-imports',
            requiredScope: VIEW_SCOPES.pricingImports,
          },
          {
            labelKey: 'sidebar.emailImports',
            icon: Mail,
            to: '/pricing/email-imports',
            name: 'pricing-email-imports',
            requiredScope: VIEW_SCOPES.pricingImports,
          },
          {
            labelKey: 'sidebar.ftlTariffs',
            icon: Truck,
            to: '/pricing/ftl-tariffs',
            name: 'pricing-ftl-tariffs',
            requiredScope: PRICING_SCOPES.ownLclConsolidations.create,
          },
          {
            labelKey: 'sidebar.commercialReport',
            icon: FileText,
            to: '/pricing/commercial-report',
            name: 'pricing-commercial-report',
            requiredScope: 'pricing.rate-request.view-all',
          },
          {
            labelKey: 'sidebar.sellerVisibility',
            icon: Users,
            to: '/pricing/seller-visibility',
            name: 'pricing-seller-visibility',
            requiredScope: VIEW_SCOPES.pricingSellerAssignment,
          },
          {
            labelKey: 'sidebar.competitorRates',
            icon: FileText,
            to: '/pricing/competition',
            name: 'pricing-competition',
            requiredScope: VIEW_SCOPES.pricingCompetition,
          },
          {
            labelKey: 'sidebar.competitorAnalysis',
            icon: BarChart3,
            to: '/pricing/competition/analysis',
            name: 'pricing-competitor-analysis',
            requiredScope: VIEW_SCOPES.pricingCompetitorAnalysis,
          },
          {
            labelKey: 'sidebar.rateTerms',
            icon: ListChecks,
            to: '/pricing/rate-terms',
            name: 'pricing-rate-terms',
            requiredScope: VIEW_SCOPES.pricingRateTerms,
          },
        ],
      },

      {
        labelKey: 'sidebar.reports',
        icon: FileText,
        name: 'reports',
        children: [
          {
            labelKey: 'sidebar.reportTemplates',
            icon: FileText,
            to: '/reports/templates',
            name: 'reports-templates',
            requiredScope: VIEW_SCOPES.reportsTemplates,
          },
        ],
      },
      {
        labelKey: 'sidebar.aiCenter',
        icon: BrainCircuit,
        to: '/ai',
        name: 'ai-console',
        requiredAnyScopes: [
          VIEW_SCOPES.aiConnections,
          VIEW_SCOPES.aiModels,
          VIEW_SCOPES.aiProfiles,
          VIEW_SCOPES.aiPromptTemplates,
          VIEW_SCOPES.aiExecutions,
          VIEW_SCOPES.aiAssistant,
        ],
      },

      {
        labelKey: 'ai.queueOperations',
        icon: BrainCircuit,
        to: '/ai/queue',
        name: 'ai-queue-control',
        requiredAnyScopes: [VIEW_SCOPES.aiExecutions, DATA_EXTRACTION_SCOPES.queue.viewJobs, DATA_EXTRACTION_SCOPES.queue.viewOverview],
      },
      {
        labelKey: 'sidebar.monitoring',
        icon: MonitorCog,
        name: 'monitoring',
        children: [
          {
            labelKey: 'sidebar.audits',
            icon: ClipboardList,
            to: '/auditlogs/events',
            name: 'audits',
            requiredScope: VIEW_SCOPES.auditLogs,
          },
          {
            labelKey: 'sidebar.agentGenerations',
            icon: MonitorCog,
            to: '/agents/generations',
            name: 'agent-generation-orchestrator',
            requiredAllScopes: [AGENT_SCOPES.runtime.generationsView, AGENT_SCOPES.browserProfiles.legacyView],
          },
          {
            labelKey: 'maerskOperations.title',
            icon: MonitorCog,
            to: '/agents/maersk',
            name: 'agent-maersk-operations',
            requiredAllScopes: [AGENT_SCOPES.runtime.operationsView, AGENT_SCOPES.browserProfiles.legacyView],
          },
          {
            labelKey: 'sidebar.serviceMonitoring',
            icon: MonitorCog,
            to: '/monitoring/services',
            name: 'monitoring-services',
            requiredScope: VIEW_SCOPES.monitoring,
          },
          {
            labelKey: 'sidebar.notificationAdministration',
            icon: Bell,
            to: '/monitoring/notifications',
            name: 'notifications',
            requiredAnyScopes: ['dhole.notifications.messages.view', 'dhole.notifications.messages.create', 'dhole.notifications.history.entity.view', 'dhole.notifications.history.recipient.view'],
          },
          {
            labelKey: 'sidebar.notificationTemplates',
            icon: BellRing,
            to: '/monitoring/notifications/templates',
            name: 'notifications-templates',
            requiredScope: VIEW_SCOPES.notificationTemplates,
          },
          {
            labelKey: 'sidebar.storage',
            icon: HardDrive,
            to: '/storage',
            name: 'storage',
            requiredScope: VIEW_SCOPES.storage,
          },
        ],
      },
      {
        labelKey: 'sidebar.settings',
        icon: Settings,
        to: '/settings',
        name: 'settings',
      },
    ],
  },
]

export function useSidebarItems() {
  const { t } = useI18n()
  const authStore = useAuthStore()

  const navigation = computed<SidebarSectionView[]>(() =>
    SIDEBAR_NAVIGATION.map((section) => ({
      section: section.sectionKey ? t(section.sectionKey) : '',
      items: section.items
        .map((item) => mapItem(item, t, authStore))
        .filter((item): item is SidebarItemView => item !== null),
    })).filter((section) => section.items.length > 0),
  )

  return {
    navigation,
  }
}

function mapItem(
  item: SidebarItem,
  t: (key: string) => string,
  authStore: ReturnType<typeof useAuthStore>,
): SidebarItemView | null {
  if (item.name === 'crm-root' && !crmEnabled()) return null

  if (item.requiredScope && !authStore.hasScope(item.requiredScope)) {
    return null
  }

  if (item.requiredAnyScopes?.length && !item.requiredAnyScopes.some((scope) => authStore.hasScope(scope)) &&
      !(['crm-root','crm-followups'].includes(item.name ?? '') &&
        hasCrmCalendarAdministratorRole(role => authStore.hasRole(role)))) {
    return null
  }

  if (item.requiredAllScopes?.some((scope) => !authStore.hasScope(scope))) {
    return null
  }

  if (item.requiredRole && !authStore.hasRole(item.requiredRole)) {
    return null
  }

  const children = item.children
    ?.map((child) => mapItem(child, t, authStore))
    .filter((child): child is SidebarItemView => child !== null)

  if (item.children && (!children || children.length === 0)) {
    return null
  }

  return {
    ...item,
    label: item.name === 'apis-root' ? 'APIs' : item.name === 'third-party-apis' ? 'APIs para terceros' : item.name === 'integration-webhooks' ? 'Webhooks e integraciones de navieras' : t(item.labelKey),
    children,
  }
}

export { SIDEBAR_NAVIGATION }
