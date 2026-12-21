import { createRouter, createWebHistory } from 'vue-router'
import MainLayout from '@/shared/components/layouts/MainLayout.vue'
import AuthLayout from '@/shared/components/layouts/AuthLayout.vue'
import { useAuthStore } from '@/core/stores/authStore'
import { useWorkspaceTabsStore } from '@/core/stores/workspaceTabsStore'
import { AGENT_SCOPES, CRM_WORKSPACE_SCOPES, PRICING_SCOPES, SRM_CONFIG_SCOPES, VIEW_SCOPES, NOTIFICATIONS_SCOPES, DATA_EXTRACTION_SCOPES, REPORTS_SCOPES } from '@/core/auth/scopes'
import { i18n } from '@/core/i18n'
import { crmEnabled } from '@/modules/crm/services/crmApi'
import { hasCrmCalendarAdministratorRole } from '@/modules/crm/model/crmCalendarAdministrator'
import { translateUiText } from '@/core/i18n/uiTextBridge'

declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    requiresAuth?: boolean
    tabTitle?: string
    tabTitleKey?: string
    closable?: boolean
    requiredScope?: string
    requiredAnyScopes?: string[]
    calendarAdministratorAccess?: boolean
    requiredAllScopes?: string[]
    requiredRole?: string
    crmSection?: string
    srmSection?: string
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      component: AuthLayout,
      meta: { public: true },
      children: [
        {
          path: '',
          name: 'login',
          component: () => import('@/modules/auth/views/LoginView.vue'),
        },
      ],
    },

    {
      path: '/change-password',
      component: AuthLayout,
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'change-temporary-password',
          component: () => import('@/modules/auth/views/ChangeTemporaryPasswordView.vue'),
        },
      ],
    },

    {
      path: '/origin',
      name: 'public-origin-office',
      component: () => import('@/modules/pricing/views/PublicOriginOfficeView.vue'),
      meta: { public: true },
    },

    {
      path: '/',
      redirect: () => {
        const authStore = useAuthStore()
        if (!authStore.hasValidSession()) return '/login'
        return authStore.mustChangePassword ? '/change-password' : '/home'
      },
    },

    {
      path: '/',
      component: MainLayout,
      meta: { requiresAuth: true },
      children: [
        {
          path: 'email-signatures',
          name: 'email-signatures',
          component: () => import('@/modules/marketing/views/MarketingView.vue'),
          meta: { tabTitleKey: 'sidebar.emailSignatures', closable: true, requiredScope: 'dhole.content.signatures.view' },
        },
        { path: 'marketing', redirect: { name: 'email-signatures' } },
        {
          path: 'integrations/webhooks',
          name: 'integration-webhooks',
          component: () => import('@/modules/integrations/views/WebhooksView.vue'),
          meta: { tabTitle: 'Webhooks', closable: true, requiredAnyScopes: ['dhole.integrations.webhooks.status.view', 'dhole.integrations.webhooks.subscriptions.view', 'dhole.integrations.webhooks.receipts.view', 'dhole.integrations.carriers.status.view', 'integrations.webhooks.read', 'integrations.thirdparty.manage', 'dynamics.admin', 'dynamics.security.admin'] },
        },
        {
          path: 'integrations/third-party',
          name: 'third-party-apis',
          component: () => import('@/modules/integrations/views/ThirdPartyApisView.vue'),
          meta: { tabTitle: 'APIs para terceros', closable: true, requiredAnyScopes: ['dhole.gateway.third-party.endpoints.view', 'dhole.gateway.third-party.endpoints.create', 'dhole.gateway.third-party.keys.view'] },
        },
        {
          path: 'dynamics',
          name: 'dynamics-connections',
          component: () => import('@/modules/dynamics/views/DynamicsView.vue'),
          meta: { tabTitle: 'Dynamics 365', closable: true, requiredAnyScopes: ["dynamics.admin","dynamics.security.admin","dhole.dynamics.connections.view","dhole.dynamics.connections.upsert","dhole.dynamics.connections.rotate-secret","dhole.dynamics.connections.test","dhole.dynamics.console.view-overview","dhole.dynamics.console.view-jobs","dhole.dynamics.console.view-audit","dhole.dynamics.console.view-observations","dhole.dynamics.console.view-schedules","dhole.dynamics.console.view-diagnostics","dhole.dynamics.clients.view","dhole.dynamics.clients.register","dhole.dynamics.grants.view","dhole.dynamics.grants.upsert","dhole.dynamics.records.search","dhole.dynamics.records.view-detail","dhole.dynamics.records.create","dhole.dynamics.records.edit","dhole.dynamics.records.delete","dhole.dynamics.event-automations.view","dhole.dynamics.event-automations.upsert","dhole.dynamics.event-automations.view-pricing-fields"] },
        },
        {
          path: 'lab/animaciones',
          name: 'ui-motion-lab',
          component: () => import('@/modules/dashboard/views/UiMotionLabView.vue'),
          meta: { tabTitle: 'Laboratorio de animaciones', closable: true },
        },
        {
          path: 'home',
          name: 'dashboard',
          component: () => import('@/modules/dashboard/views/DashboardView.vue'),
          meta: {
            tabTitleKey: 'sidebar.dashboard',
            closable: false,
          },
        },

        {
          path: 'analytics',
          name: 'analytics',
          component: () => import('@/modules/analytics/views/AnalyticsPreviewView.vue'),
          meta: { tabTitleKey: 'analyticsPreview.title', closable: true, requiredScope: 'dhole.analytics.workspace.view' },
        },
        {
          path: 'operations/cases',
          name: 'operations-cases',
          component: () => import('@/modules/operations/views/OperationsCasesView.vue'),
          meta: { tabTitleKey: 'operations.cases', closable: true,
            requiredScope: 'operations.case.read' },
        },
        {
          path: 'operations/cases/new',
          name: 'operations-case-create',
          component: () => import('@/modules/operations/views/OperationsManualCreateView.vue'),
          meta: { tabTitle: 'Nueva apertura manual', closable: true,
            requiredScope: 'operations.case.create' },
        },
        {
          path: 'operations/cases/:id/edit',
          name: 'operations-case-edit',
          component: () => import('@/modules/operations/views/OperationsManualCreateView.vue'),
          meta: { tabTitle: 'Modificar apertura', closable: true,
            requiredAnyScopes: ['operations.case.update', 'operations.aperture.validation.review'] },
        },
        {
          path: 'operations/cases/:id',
          name: 'operations-case-detail',
          component: () => import('@/modules/operations/views/OperationsCaseDetailView.vue'),
          meta: { tabTitle: 'Expediente IDTRA', closable: true,
            requiredScope: 'operations.case.read' },
        },
        {
          path: 'operations/itineraries',
          name: 'operations-itineraries',
          component: () => import('@/modules/operations/views/OperationsItinerariesView.vue'),
          meta: { tabTitleKey: 'operations.itineraries', closable: true,
            requiredScope: 'dhole.operations.consolidation-itineraries.view',
            requiredAnyScopes: ['operations.case.read'] },
        },
        {
          path: 'operations/regional-tax',
          name: 'operations-regional-tax',
          component: () => import('@/modules/operations/views/OperationsRegionalTaxView.vue'),
          meta: { tabTitle: 'Impuestos regionales', closable: true, requiredScope: 'operations.finance.manage', requiredAnyScopes: ['operations.closure.financial.approve'] },
        },
        {
          path: 'operations/inventory',
          name: 'operations-inventory',
          component: () => import('@/modules/operations/views/OperationsInventoryView.vue'),
          meta: { tabTitle: 'Inventario regional', closable: true,
            requiredScope: 'operations.inventory.read', requiredAnyScopes: ['operations.case.read'] },
        },
        {
          path: 'operations/gcf',
          name: 'operations-gcf',
          component: () => import('@/modules/operations/views/OperationsGcfHistoryView.vue'),
          meta: { tabTitleKey: 'operations.gcf', closable: true,
            requiredScope: 'operations.case.read' },
        },
        {
          path: 'operations/teams',
          name: 'operations-teams',
          component: () => import('@/modules/operations/views/OperationsTeamsView.vue'),
          meta: { tabTitleKey: 'operations.teams', closable: true,
            requiredAnyScopes: ['operations.team.read', 'operations.team.manage'] },
        },
        {
          path: 'operations/apertures',
          name: 'operations-apertures',
          redirect: { name: 'operations-cases' },
          meta: { tabTitleKey: 'operations.apertures', closable: true,
            requiredScope: 'operations.case.read' },
        },
        {
          path: 'crm',
          name: 'crm-home',
          component: () => import('@/modules/crm/views/CrmLandingView.vue'),
          meta: { tabTitleKey: 'crm.title', closable: true, requiredAnyScopes: [...CRM_WORKSPACE_SCOPES] },
        },
        {
          path: 'crm/dashboard',
          name: 'crm-dashboard',
          component: () => import('@/modules/crm/views/CrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'crm.nav.dashboard', closable: true, crmSection: 'dashboard', requiredAnyScopes: ['crm.account.read', 'crm.lead.read', 'crm.opportunity.read', 'crm.activity.read'] },
        },
        {
          path: 'crm/accounts',
          name: 'crm-accounts',
          component: () => import('@/modules/crm/views/CrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'crm.nav.accounts', closable: true, crmSection: 'accounts', requiredAnyScopes: ['crm.account.read', 'crm.account.read-all'] },
        },
        {
          path: 'crm/accounts/:id',
          name: 'crm-accounts-detail',
          component: () => import('@/modules/crm/views/CrmRecordDetailView.vue'),
          meta: { tabTitleKey: 'crm.nav.accounts', closable: true, crmSection: 'accounts', requiredAnyScopes: ['crm.account.read', 'crm.account.read-all'] },
        },
        {
          path: 'crm/contacts',
          name: 'crm-contacts',
          component: () => import('@/modules/crm/views/CrmContactsDirectory.vue'),
          meta: { tabTitleKey: 'crm.nav.contacts', closable: true, requiredScope: 'crm.contact.read' },
        },
        {
          path: 'crm/contacts/:id',
          name: 'crm-contacts-detail',
          component: () => import('@/modules/crm/views/CrmContactDetailView.vue'),
          meta: { tabTitleKey: 'crm.nav.contacts', closable: true, requiredScope: 'crm.contact.read' },
        },
        {
          path: 'crm/leads',
          name: 'crm-leads',
          component: () => import('@/modules/crm/views/CrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'crm.nav.leads', closable: true, crmSection: 'leads', requiredAnyScopes: ['crm.lead.read', 'crm.lead.read-all'] },
        },
        {
          path: 'crm/leads/:id',
          name: 'crm-leads-detail',
          component: () => import('@/modules/crm/views/CrmRecordDetailView.vue'),
          meta: { tabTitleKey: 'crm.nav.leads', closable: true, crmSection: 'leads', requiredAnyScopes: ['crm.lead.read', 'crm.lead.read-all'] },
        },
        {
          path: 'crm/opportunities',
          name: 'crm-opportunities',
          component: () => import('@/modules/crm/views/CrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'crm.nav.opportunities', closable: true, crmSection: 'opportunities', requiredAnyScopes: ['crm.opportunity.read', 'crm.opportunity.read-all'] },
        },
        {
          path: 'crm/opportunities/:id',
          name: 'crm-opportunities-detail',
          component: () => import('@/modules/crm/views/CrmRecordDetailView.vue'),
          meta: { tabTitleKey: 'crm.nav.opportunities', closable: true, crmSection: 'opportunities', requiredAnyScopes: ['crm.opportunity.read', 'crm.opportunity.read-all'] },
        },
        {
          path: 'crm/activities',
          name: 'crm-activities',
          component: () => import('@/modules/crm/views/CrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'crm.nav.activities', closable: true, crmSection: 'activities', calendarAdministratorAccess: true, requiredAnyScopes: ['crm.activity.read', 'crm.activity.read-all'] },
        },
        {
          path: 'crm/activities/:id',
          name: 'crm-activities-detail',
          component: () => import('@/modules/crm/views/CrmRecordDetailView.vue'),
          meta: { tabTitleKey: 'crm.nav.activities', closable: true, crmSection: 'activities', calendarAdministratorAccess: true, requiredAnyScopes: ['crm.activity.read', 'crm.activity.read-all'] },
        },
        {
          path: 'crm/followups',
          name: 'crm-followups',
          component: () => import('@/modules/crm/views/CrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'crm.nav.followups', closable: true, crmSection: 'followups', calendarAdministratorAccess: true, requiredAnyScopes: ['crm.followup.manage', 'crm.task.manage'] },
        },
        {
          path: 'crm/followups/:id',
          name: 'crm-followups-detail',
          component: () => import('@/modules/crm/views/CrmRecordDetailView.vue'),
          meta: { tabTitleKey: 'crm.nav.followups', closable: true, crmSection: 'followups', calendarAdministratorAccess: true, requiredAnyScopes: ['crm.followup.manage', 'crm.task.manage'] },
        },
        {
          path: 'crm/analyses',
          name: 'crm-analyses',
          component: () => import('@/modules/crm/views/CrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'crm.nav.analyses', closable: true, crmSection: 'analyses', requiredAnyScopes: ['crm.analysis.read', 'crm.analysis.manage'] },
        },
        {
          path: 'crm/analyses/:id',
          name: 'crm-analyses-detail',
          component: () => import('@/modules/crm/views/CrmRecordDetailView.vue'),
          meta: { tabTitleKey: 'crm.nav.analyses', closable: true, crmSection: 'analyses', requiredAnyScopes: ['crm.analysis.read', 'crm.analysis.manage'] },
        },
        {
          path: 'crm/finance',
          name: 'crm-finance',
          component: () => import('@/modules/crm/views/CrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'crm.nav.finance', closable: true, crmSection: 'finance', requiredAnyScopes: ['crm.credit.read', 'crm.contract.read'] },
        },
        {
          path: 'crm/settings',
          name: 'crm-settings',
          component: () => import('@/modules/crm/views/CrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'crm.nav.settings', closable: true, crmSection: 'settings', requiredAnyScopes: ['crm.settings.manage'] },
        },
        {
          path: 'crm/settings/:id',
          name: 'crm-settings-detail',
          component: () => import('@/modules/crm/views/CrmRecordDetailView.vue'),
          meta: { tabTitleKey: 'crm.nav.settings', closable: true, crmSection: 'settings', requiredAnyScopes: ['crm.settings.manage'] },
        },

        {
          path: 'crm/contacts/:id',
          name: 'crm-contact-detail',
          component: () => import('@/modules/crm/views/CrmContactDetailView.vue'),
          meta: { tabTitleKey: 'crm.contactDetails', closable: true,
            requiredScope: 'crm.contact.read' },
        },
        {
          path: 'srm',
          name: 'srm-home',
          redirect: { name: 'srm-suppliers' },
          meta: { requiredScope: SRM_CONFIG_SCOPES.suppliersView },
        },
        {
          path: 'srm/suppliers',
          name: 'srm-suppliers',
          component: () => import('@/modules/srm/views/SrmWorkspaceView.vue'),
          meta: { tabTitleKey: 'srm.suppliers', closable: true, srmSection: 'suppliers', requiredScope: SRM_CONFIG_SCOPES.suppliersView },
        },
        // Previous SRM bookmarks route into the only available workspace.
        ...(['srm/performance', 'srm/contracts'] as const).map(path => ({
          path, redirect: { name: 'srm-suppliers' },
          meta: { requiredScope: SRM_CONFIG_SCOPES.suppliersView },
        })),

        {
          path: 'auth/users',
          name: 'auth-users',
          component: () => import('@/modules/users/views/UsersView.vue'),
          meta: {
            tabTitleKey: 'sidebar.users',
            closable: true,
            requiredScope: VIEW_SCOPES.users,
          },
        },

        {
          path: 'auth/users/:id',
          name: 'auth-user-detail',
          component: () => import('@/modules/users/views/UserDetailView.vue'),
          meta: {
            tabTitleKey: 'routes.userDetail',
            closable: true,
            requiredScope: VIEW_SCOPES.users,
          },
        },

        {
          path: 'auth/roles',
          name: 'auth-roles',
          component: () => import('@/modules/roles/views/RolesView.vue'),
          meta: {
            tabTitleKey: 'sidebar.roles',
            closable: true,
            requiredScope: VIEW_SCOPES.roles,
          },
        },

        {
          path: 'auth/roles/:id',
          name: 'auth-role-detail',
          component: () => import('@/modules/roles/views/RoleDetailView.vue'),
          meta: {
            tabTitleKey: 'routes.roleDetail',
            closable: true,
            requiredScope: VIEW_SCOPES.roles,
          },
        },

        {
          path: 'auth/scopes',
          name: 'auth-scopes',
          component: () => import('@/modules/scopes/views/ScopesView.vue'),
          meta: {
            tabTitleKey: 'sidebar.scopes',
            closable: true,
            requiredScope: VIEW_SCOPES.scopes,
          },
        },

        {
          path: 'auth/scopes/:id',
          name: 'auth-scope-detail',
          component: () => import('@/modules/scopes/views/ScopeDetailView.vue'),
          meta: {
            tabTitleKey: 'routes.scopeDetail',
            closable: true,
            requiredScope: VIEW_SCOPES.scopes,
          },
        },

        {
          path: 'auth/sessions',
          name: 'auth-sessions',
          component: () => import('@/modules/sessions/views/SessionsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.sessions',
            closable: true,
            requiredScope: VIEW_SCOPES.sessions,
          },
        },

        {
          path: 'auth/sessions/:id',
          name: 'auth-session-detail',
          component: () => import('@/modules/sessions/views/SessionDetailView.vue'),
          meta: {
            tabTitleKey: 'routes.sessionDetail',
            closable: true,
            requiredScope: VIEW_SCOPES.sessions,
          },
        },

        {
          path: 'config/catalogs',
          name: 'config-catalogs',
          component: () => import('@/modules/catalogs/views/CatalogsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.catalogs',
            closable: true,
            requiredScope: VIEW_SCOPES.catalogs,
          },
        },

        {
          path: 'pricing',
          name: 'pricing',
          component: () => import('@/modules/pricing/views/PricingOverviewView.vue'),
          meta: {
            tabTitleKey: 'sidebar.pricingPanel',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingDecisions,
          },
        },
        {
          path: 'pricing/own-lcl',
          name: 'pricing-own-lcl',
          component: () => import('@/modules/pricing/views/PricingOwnLclView.vue'),
          meta: {
            tabTitleKey: 'routes.ownLcl',
            closable: true,
            requiredScope: PRICING_SCOPES.ownLclConsolidations.view,
          },
        },
        {
          path: 'pricing/own-ltl',
          name: 'pricing-own-ltl',
          component: () => import('@/modules/pricing/views/PricingOwnLtlView.vue'),
          meta: {
            tabTitleKey: 'routes.ownLtl',
            closable: true,
            requiredScope: PRICING_SCOPES.ownLclConsolidations.create,
          },
        },
        {
          path: 'pricing/imports',
          name: 'pricing-imports',
          component: () => import('@/modules/pricing/views/PricingImportsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.importedRates',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingImports,
          },
        },
        {
          path: 'pricing/news',
          name: 'pricing-logistics-news',
          component: () => import('@/modules/pricing/views/PricingLogisticsNewsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.logisticsNews',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingImports,
          },
        },
        {
          path: 'pricing/imports/review/:batchId',
          name: 'pricing-import-review',
          component: () => import('@/modules/pricing/views/PricingImportReviewView.vue'),
          meta: {
            tabTitleKey: 'routes.importReview',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingImports,
          },
        },
        {
          path: 'pricing/email-imports',
          name: 'pricing-email-imports',
          component: () => import('@/modules/pricing/views/PricingEmailImportsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.emailImports',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingImports,
          },
        },
        {
          path: 'pricing/email-source/:batchId',
          name: 'pricing-email-source',
          component: () => import('@/modules/pricing/views/PricingEmailSourceView.vue'),
          meta: {
            tabTitleKey: 'routes.rateSource',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingRates,
          },
        },
        {
          path: 'pricing/seller-rates/:rateId',
          name: 'pricing-seller-rate-detail',
          component: () => import('@/modules/pricing/views/PricingSellerRateDetailView.vue'),
          meta: {
            tabTitle: 'Tarifa · Wizard',
            closable: true,
            requiredScope: 'pricing.rate-request.create',
          },
        },
        {
          path: 'pricing/rates/:rateId/wizard',
          name: 'pricing-rate-wizard',
          component: () => import('@/modules/pricing/views/PricingOverviewView.vue'),
          meta: {
            tabTitleKey: 'routes.rateWizard',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingRates,
          },
        },
        {
          path: 'pricing/rates',
          name: 'pricing-rates',
          component: () => import('@/modules/pricing/views/PricingRatesView.vue'),
          meta: {
            tabTitleKey: 'sidebar.rates',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingRates,
          },
        },
        {
          path: 'pricing/operations-reviews',
          name: 'pricing-operations-reviews',
          component: () => import('@/modules/pricing/views/PricingOperationsReviewsView.vue'),
          meta: {
            tabTitle: 'Revisiones de Operations',
            closable: true,
            requiredScope: 'pricing.rate.update',
          },
        },
        {
          path: 'pricing/linked-seller-requests',
          name: 'pricing-linked-seller-requests',
          component: () => import('@/modules/pricing/views/PricingLinkedSellerRequestsView.vue'),
          meta: {
            tabTitle: 'Solicitudes cotizadas',
            closable: true,
            requiredScope: 'pricing.rate.update',
          },
        },
        {
          path: 'pricing/tariffs',
          name: 'pricing-tariffs',
          component: () => import('@/modules/pricing/views/PricingTariffsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.tariffs',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingRates,
          },
        },
        {
          path: 'pricing/rate-comparisons/:comparisonId',
          name: 'pricing-rate-comparison',
          component: () => import('@/modules/pricing/views/PricingRateComparisonView.vue'),
          meta: {
            tabTitleKey: 'routes.rateComparison',
            closable: true,
            requiredScope: PRICING_SCOPES.rateComparisons.viewDetail,
          },
        },
        {
          path: 'pricing/ftl-tariffs',
          name: 'pricing-ftl-tariffs',
          component: () => import('@/modules/pricing/views/PricingFtlTariffsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.ftlTariffs',
            closable: true,
            requiredScope: PRICING_SCOPES.ownLclConsolidations.create,
          },
        },
        {
          path: 'pricing/commercial-report',
          name: 'pricing-commercial-report',
          component: () => import('@/modules/pricing/views/PricingCommercialReportView.vue'),
          meta: {
            tabTitleKey: 'sidebar.commercialReport',
            closable: true,
            requiredScope: 'pricing.rate-request.view-all',
          },
        },
        {
          path: 'pricing/seller-visibility',
          name: 'pricing-seller-visibility',
          component: () => import('@/modules/pricing/views/PricingSellerVisibilityView.vue'),
          meta: {
            tabTitleKey: 'sidebar.sellerVisibility',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingSellerAssignment,
          },
        },
        {
          path: 'pricing/competition',
          name: 'pricing-competition',
          component: () => import('@/modules/pricing/views/PricingCompetitorTariffsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.competitorRates',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingCompetition,
          },
        },
        {
          path: 'pricing/competition/analysis',
          name: 'pricing-competitor-analysis',
          component: () => import('@/modules/pricing/views/PricingCompetitorAnalysisView.vue'),
          meta: {
            tabTitleKey: 'sidebar.competitorAnalysis',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingCompetitorAnalysis,
          },
        },
        {
          path: 'pricing/costs',
          name: 'pricing-costs',
          component: () => import('@/modules/pricing/views/PricingCostsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.costs',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingCosts,
          },
        },
        {
          path: 'pricing/rate-terms',
          name: 'pricing-rate-terms',
          component: () => import('@/modules/pricing/views/PricingRateTermsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.rateTerms',
            closable: true,
            requiredScope: VIEW_SCOPES.pricingRateTerms,
          },
        },


        {
          path: 'monitoring/notifications',
          name: 'notifications',
          component: () => import('@/modules/notifications/views/NotificationsView.vue'),
          meta: { tabTitleKey: 'notifications.tabs.messages', closable: true, requiredAnyScopes: ['dhole.notifications.messages.view', 'dhole.notifications.messages.create', 'dhole.notifications.history.entity.view', 'dhole.notifications.history.recipient.view'] },
        },
        {
          path: 'monitoring/notifications/new',
          name: 'notifications-create',
          component: () => import('@/modules/notifications/views/NotificationCreateView.vue'),
          meta: { tabTitleKey: 'notifications.tabs.newMessage', closable: true, requiredScope: NOTIFICATIONS_SCOPES.messages.create },
        },
        {
          path: 'monitoring/notifications/templates',
          name: 'notifications-templates',
          component: () => import('@/modules/notifications/views/NotificationTemplatesView.vue'),
          meta: { tabTitleKey: 'notifications.tabs.templates', closable: true, requiredScope: VIEW_SCOPES.notificationTemplates },
        },
        {
          path: 'monitoring/notifications/templates/new',
          name: 'notifications-template-create',
          component: () => import('@/modules/notifications/views/NotificationTemplateDesignerView.vue'),
          meta: { tabTitleKey: 'notifications.tabs.newTemplate', closable: true, requiredScope: NOTIFICATIONS_SCOPES.templates.create },
        },
        {
          path: 'monitoring/notifications/templates/:id',
          name: 'notifications-template-designer',
          component: () => import('@/modules/notifications/views/NotificationTemplateDesignerView.vue'),
          meta: { tabTitleKey: 'notifications.tabs.designer', closable: true, requiredScope: NOTIFICATIONS_SCOPES.templates.viewDetail },
        },

        // Backward-compatible redirects for bookmarks created before Notifications moved into Monitoring.
        { path: 'notifications', redirect: '/monitoring/notifications' },
        { path: 'notifications/new', redirect: '/monitoring/notifications/new' },
        { path: 'notifications/templates', redirect: '/monitoring/notifications/templates' },
        { path: 'notifications/templates/new', redirect: '/monitoring/notifications/templates/new' },
        { path: 'notifications/templates/:id', redirect: (to) => `/monitoring/notifications/templates/${String(to.params.id)}` },

        {
          path: 'reports/templates',
          name: 'reports-templates',
          component: () => import('@/modules/reports/views/ReportTemplatesView.vue'),
          meta: {
            tabTitleKey: 'sidebar.reportTemplates',
            closable: true,
            requiredScope: VIEW_SCOPES.reportsTemplates,
          },
        },
        {
          path: 'reports/templates/new',
          name: 'reports-template-create',
          component: () => import('@/modules/reports/views/ReportTemplateDesignerView.vue'),
          meta: {
            tabTitleKey: 'routes.reportTemplateNew',
            closable: true,
            requiredScope: REPORTS_SCOPES.templates.create,
          },
        },
        {
          path: 'reports/templates/:id',
          name: 'reports-template-designer',
          component: () => import('@/modules/reports/views/ReportTemplateDesignerView.vue'),
          meta: {
            tabTitleKey: 'routes.reportDesigner',
            closable: true,
            requiredScope: REPORTS_SCOPES.templates.viewDetail,
          },
        },

        {
          path: 'auditlogs/events',
          name: 'auditlogs-events',
          component: () => import('@/modules/auditlogs/views/AuditLogsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.audits',
            closable: true,
            requiredScope: VIEW_SCOPES.auditLogs,
          },
        },

        {
          path: 'monitoring/services',
          name: 'monitoring-services',
          component: () => import('@/modules/monitoring/views/ServicesMonitoringView.vue'),
          meta: {
            tabTitleKey: 'sidebar.serviceMonitoring',
            closable: true,
            requiredScope: VIEW_SCOPES.monitoring,
          },
        },

        {
          path: 'storage',
          name: 'storage',
          component: () => import('@/modules/storage/views/StorageView.vue'),
          meta: {
            tabTitleKey: 'sidebar.storage',
            closable: true,
            requiredScope: VIEW_SCOPES.storage,
          },
        },


        {
          path: 'agents',
          redirect: () => {
            const auth = useAuthStore()
            if (auth.hasScope('dhole.agent.extraction-profiles.view')) return '/agents/profiles'
            if ([VIEW_SCOPES.agentProviders, VIEW_SCOPES.agentDefinitions, VIEW_SCOPES.agentCredentials, VIEW_SCOPES.agentBrowserProfiles, VIEW_SCOPES.agentSchedules].some(scope => auth.hasScope(scope))) return '/agents/advanced'
            return '/agents/executions'
          },
          meta: {
            requiredAnyScopes: [
              'dhole.agent.extraction-profiles.view',
              VIEW_SCOPES.agentProviders,
              VIEW_SCOPES.agentDefinitions,
              VIEW_SCOPES.agentCredentials,
              VIEW_SCOPES.agentBrowserProfiles,
              VIEW_SCOPES.agentSchedules,
              VIEW_SCOPES.agentExecutions,
            ],
          },
        },
        {
          path: 'agents/profiles',
          name: 'agent-profiles',
          component: () => import('@/modules/agent/views/AgentProfilesView.vue'),
          meta: {
            tabTitleKey: 'sidebar.agentProfiles',
            closable: true,
            requiredScope: 'dhole.agent.extraction-profiles.view',
          },
        },
        {
          path: 'agents/profiles/new',
          name: 'agent-profile-new',
          component: () => import('@/modules/agent/views/AgentProfileWizardView.vue'),
          meta: {
            tabTitleKey: 'routes.agentProfileNew',
            closable: true,
            requiredScope: 'dhole.agent.extraction-profiles.create',
          },
        },
        {
          path: 'agents/profiles/:id',
          name: 'agent-profile-detail',
          component: () => import('@/modules/agent/views/AgentProfileDetailView.vue'),
          meta: {
            tabTitleKey: 'routes.agentProfileDetail',
            closable: true,
            requiredScope: 'dhole.agent.extraction-profiles.view-detail',
          },
        },
        {
          path: 'agents/profiles/:id/edit',
          name: 'agent-profile-edit',
          component: () => import('@/modules/agent/views/AgentProfileWizardView.vue'),
          meta: {
            tabTitleKey: 'routes.agentProfileEdit',
            closable: true,
            requiredAllScopes: ['dhole.agent.extraction-profiles.view-detail', 'dhole.agent.extraction-profiles.edit'],
          },
        },
        {
          path: 'agents/generations',
          name: 'agent-generation-orchestrator',
          component: () => import('@/modules/agent/views/AgentGenerationOrchestratorView.vue'),
          meta: {
            tabTitleKey: 'sidebar.agentGenerations',
            closable: true,
            requiredAllScopes: [AGENT_SCOPES.runtime.generationsView, AGENT_SCOPES.browserProfiles.legacyView],
          },
        },
        {
          path: 'agents/maersk',
          name: 'agent-maersk-operations',
          component: () => import('@/modules/agent/views/MaerskOperationsView.vue'),
          meta: {
            tabTitleKey: 'maerskOperations.title',
            closable: true,
            requiredAllScopes: [AGENT_SCOPES.runtime.operationsView, AGENT_SCOPES.browserProfiles.legacyView],
          },
        },
        {
          path: 'agents/executions',
          name: 'agent-executions',
          component: () => import('@/modules/agent/views/AgentExecutionsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.agentExecutions',
            closable: true,
            requiredScope: VIEW_SCOPES.agentExecutions,
          },
        },
        {
          path: 'agents/executions/:id',
          name: 'agent-execution-detail',
          component: () => import('@/modules/agent/views/AgentExecutionDetailView.vue'),
          meta: {
            tabTitleKey: 'routes.agentExecutionDetail',
            closable: true,
            requiredScope: AGENT_SCOPES.executions.viewDetail,
          },
        },
        {
          path: 'agents/advanced',
          name: 'agent-advanced-settings',
          component: () => import('@/modules/agent/views/AgentAdvancedSettingsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.agentAdvanced',
            closable: true,
            requiredAnyScopes: [
              VIEW_SCOPES.agentProviders,
              VIEW_SCOPES.agentDefinitions,
              VIEW_SCOPES.agentCredentials,
              VIEW_SCOPES.agentBrowserProfiles,
              VIEW_SCOPES.agentSchedules,
            ],
          },
        },

        // Legacy technical routes remain available for bookmarks and advanced configuration.
        {
          path: 'agents/providers',
          name: 'agent-providers',
          component: () => import('@/modules/agent/views/AgentProvidersView.vue'),
          meta: { tabTitleKey: 'routes.agentProviders', closable: true, requiredScope: VIEW_SCOPES.agentProviders },
        },
        {
          path: 'agents/definitions',
          name: 'agent-definitions',
          component: () => import('@/modules/agent/views/AgentDefinitionsView.vue'),
          meta: { tabTitleKey: 'routes.agentDefinitions', closable: true, requiredScope: VIEW_SCOPES.agentDefinitions },
        },
        {
          path: 'agents/credentials',
          name: 'agent-credentials',
          component: () => import('@/modules/agent/views/AgentCredentialsView.vue'),
          meta: { tabTitleKey: 'routes.agentCredentials', closable: true, requiredScope: VIEW_SCOPES.agentCredentials },
        },
        {
          path: 'agents/browser-profiles',
          name: 'agent-browser-profiles',
          component: () => import('@/modules/agent/views/AgentBrowserProfilesView.vue'),
          meta: { tabTitleKey: 'routes.agentBrowserProfiles', closable: true, requiredScope: VIEW_SCOPES.agentBrowserProfiles },
        },
        {
          path: 'agents/schedules',
          name: 'agent-schedules',
          component: () => import('@/modules/agent/views/AgentSchedulesView.vue'),
          meta: { tabTitleKey: 'routes.agentSchedules', closable: true, requiredScope: VIEW_SCOPES.agentSchedules },
        },

        {
          path: 'agents',
          redirect: () => {
            const auth = useAuthStore()
            if (auth.hasScope('dhole.agent.extraction-profiles.view')) return '/agents/profiles'
            if ([VIEW_SCOPES.agentProviders, VIEW_SCOPES.agentDefinitions, VIEW_SCOPES.agentCredentials, VIEW_SCOPES.agentBrowserProfiles, VIEW_SCOPES.agentSchedules].some(scope => auth.hasScope(scope))) return '/agents/advanced'
            return '/agents/executions'
          },
          meta: {
            requiredAnyScopes: [
              'dhole.agent.extraction-profiles.view',
              VIEW_SCOPES.agentProviders,
              VIEW_SCOPES.agentDefinitions,
              VIEW_SCOPES.agentCredentials,
              VIEW_SCOPES.agentBrowserProfiles,
              VIEW_SCOPES.agentSchedules,
              VIEW_SCOPES.agentExecutions,
            ],
          },
        },
        {
          path: 'agents/profiles',
          name: 'agent-profiles',
          component: () => import('@/modules/agent/views/AgentProfilesView.vue'),
          meta: {
            tabTitleKey: 'sidebar.agentProfiles',
            closable: true,
            requiredScope: 'dhole.agent.extraction-profiles.view',
          },
        },
        {
          path: 'agents/profiles/new',
          name: 'agent-profile-new',
          component: () => import('@/modules/agent/views/AgentProfileWizardView.vue'),
          meta: {
            tabTitleKey: 'routes.agentProfileNew',
            closable: true,
            requiredScope: 'dhole.agent.extraction-profiles.create',
          },
        },
        {
          path: 'agents/profiles/:id',
          name: 'agent-profile-detail',
          component: () => import('@/modules/agent/views/AgentProfileDetailView.vue'),
          meta: {
            tabTitleKey: 'routes.agentProfileDetail',
            closable: true,
            requiredScope: 'dhole.agent.extraction-profiles.view-detail',
          },
        },
        {
          path: 'agents/profiles/:id/edit',
          name: 'agent-profile-edit',
          component: () => import('@/modules/agent/views/AgentProfileWizardView.vue'),
          meta: {
            tabTitleKey: 'routes.agentProfileEdit',
            closable: true,
            requiredAllScopes: ['dhole.agent.extraction-profiles.view-detail', 'dhole.agent.extraction-profiles.edit'],
          },
        },
        {
          path: 'agents/generations',
          name: 'agent-generation-orchestrator',
          component: () => import('@/modules/agent/views/AgentGenerationOrchestratorView.vue'),
          meta: {
            tabTitleKey: 'sidebar.agentGenerations',
            closable: true,
            requiredAllScopes: [AGENT_SCOPES.runtime.generationsView, AGENT_SCOPES.browserProfiles.legacyView],
          },
        },
        {
          path: 'agents/maersk',
          name: 'agent-maersk-operations',
          component: () => import('@/modules/agent/views/MaerskOperationsView.vue'),
          meta: {
            tabTitleKey: 'maerskOperations.title',
            closable: true,
            requiredAllScopes: [AGENT_SCOPES.runtime.operationsView, AGENT_SCOPES.browserProfiles.legacyView],
          },
        },
        {
          path: 'agents/executions',
          name: 'agent-executions',
          component: () => import('@/modules/agent/views/AgentExecutionsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.agentExecutions',
            closable: true,
            requiredScope: VIEW_SCOPES.agentExecutions,
          },
        },
        {
          path: 'agents/executions/:id',
          name: 'agent-execution-detail',
          component: () => import('@/modules/agent/views/AgentExecutionDetailView.vue'),
          meta: {
            tabTitleKey: 'routes.agentExecutionDetail',
            closable: true,
            requiredScope: AGENT_SCOPES.executions.viewDetail,
          },
        },
        {
          path: 'agents/advanced',
          name: 'agent-advanced-settings',
          component: () => import('@/modules/agent/views/AgentAdvancedSettingsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.agentAdvanced',
            closable: true,
            requiredAnyScopes: [
              VIEW_SCOPES.agentProviders,
              VIEW_SCOPES.agentDefinitions,
              VIEW_SCOPES.agentCredentials,
              VIEW_SCOPES.agentBrowserProfiles,
              VIEW_SCOPES.agentSchedules,
            ],
          },
        },

        // Legacy technical routes remain available for bookmarks and advanced configuration.
        {
          path: 'agents/providers',
          name: 'agent-providers',
          component: () => import('@/modules/agent/views/AgentProvidersView.vue'),
          meta: { tabTitleKey: 'routes.agentProviders', closable: true, requiredScope: VIEW_SCOPES.agentProviders },
        },
        {
          path: 'agents/definitions',
          name: 'agent-definitions',
          component: () => import('@/modules/agent/views/AgentDefinitionsView.vue'),
          meta: { tabTitleKey: 'routes.agentDefinitions', closable: true, requiredScope: VIEW_SCOPES.agentDefinitions },
        },
        {
          path: 'agents/credentials',
          name: 'agent-credentials',
          component: () => import('@/modules/agent/views/AgentCredentialsView.vue'),
          meta: { tabTitleKey: 'routes.agentCredentials', closable: true, requiredScope: VIEW_SCOPES.agentCredentials },
        },
        {
          path: 'agents/browser-profiles',
          name: 'agent-browser-profiles',
          component: () => import('@/modules/agent/views/AgentBrowserProfilesView.vue'),
          meta: { tabTitleKey: 'routes.agentBrowserProfiles', closable: true, requiredScope: VIEW_SCOPES.agentBrowserProfiles },
        },
        {
          path: 'agents/schedules',
          name: 'agent-schedules',
          component: () => import('@/modules/agent/views/AgentSchedulesView.vue'),
          meta: { tabTitleKey: 'routes.agentSchedules', closable: true, requiredScope: VIEW_SCOPES.agentSchedules },
        },

        {
          path: 'ai/queue',
          name: 'ai-queue-control',
          component: () => import('@/modules/ai/views/QueueControlCenterView.vue'),
          meta: { tabTitle: 'Centro de colas', closable: true, requiredAnyScopes: [VIEW_SCOPES.aiExecutions, DATA_EXTRACTION_SCOPES.queue.viewJobs, DATA_EXTRACTION_SCOPES.queue.viewOverview] },
        },
        {
          path: 'ai',
          name: 'ai-console',
          component: () => import('@/modules/ai/views/AiConsoleView.vue'),
          meta: {
            tabTitleKey: 'ai.center',
            closable: true,
            requiredAnyScopes: [
              VIEW_SCOPES.aiConnections,
              VIEW_SCOPES.aiModels,
              VIEW_SCOPES.aiProfiles,
              VIEW_SCOPES.aiPromptTemplates,
              VIEW_SCOPES.aiExecutions,
              VIEW_SCOPES.aiAssistant,
            ],
          },
        },

        {
          path: 'settings',
          name: 'settings',
          component: () => import('@/modules/settings/views/SettingsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.settings',
            closable: true,
          },
        },

        {
          path: 'settings/appearance',
          name: 'settings-appearance',
          component: () => import('@/modules/settings/views/AppearanceSettingsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.appearance',
            closable: true,
          },
        },

        {
          path: 'settings/shortcuts',
          name: 'settings-shortcuts',
          component: () => import('@/modules/settings/views/ShortcutSettingsView.vue'),
          meta: {
            tabTitleKey: 'sidebar.shortcuts',
            closable: true,
          },
        },

        {
          path: 'settings/pricing-selects',
          name: 'settings-pricing-selects',
          component: () => import('@/modules/settings/views/PricingSelectSettingsView.vue'),
          meta: {
            tabTitleKey: 'routes.pricingSelects',
            closable: true,
            requiredScope: VIEW_SCOPES.catalogs,
          },
        },
      ],
    },

    {
      path: '/:pathMatch(.*)*',
      redirect: '/home',
    },
  ],
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  await authStore.initialize()

  const isPublic = to.meta.public === true
  if ((to.path === '/crm' || to.path.startsWith('/crm/')) && !crmEnabled()) return '/home'
  const hasSession = authStore.hasValidSession()

  if (!hasSession && to.path === '/change-password') {
    return '/login'
  }

  if (hasSession && authStore.mustChangePassword && to.path !== '/change-password') {
    return '/change-password'
  }

  if (to.path === '/login' && hasSession) {
    return authStore.mustChangePassword ? '/change-password' : '/home'
  }

  if (!isPublic && !hasSession) {
    return '/login'
  }

  const requiredScope = typeof to.meta.requiredScope === 'string' ? to.meta.requiredScope : null
  const requiredAnyScopes = Array.isArray(to.meta.requiredAnyScopes)
    ? to.meta.requiredAnyScopes.filter((scope): scope is string => typeof scope === 'string')
    : []
  const requiredAllScopes = Array.isArray(to.meta.requiredAllScopes)
    ? to.meta.requiredAllScopes.filter((scope): scope is string => typeof scope === 'string')
    : []
  const requiredRole = typeof to.meta.requiredRole === 'string' ? to.meta.requiredRole : null

  if (!isPublic && requiredScope && !authStore.hasScope(requiredScope)) {
    return '/home'
  }

  if (
    !isPublic &&
    requiredAnyScopes.length > 0 &&
    !requiredAnyScopes.some((scope) => authStore.hasScope(scope)) &&
    !(to.meta.calendarAdministratorAccess &&
      hasCrmCalendarAdministratorRole(role => authStore.hasRole(role)))
  ) {
    return '/home'
  }

  if (!isPublic && requiredAllScopes.some((scope) => !authStore.hasScope(scope))) {
    return '/home'
  }

  if (!isPublic && requiredRole && !authStore.hasRole(requiredRole)) {
    return '/home'
  }

  return true
})

router.afterEach((to, _from, failure) => {
  // Failed/aborted navigations must never resurrect a closed workspace tab.
  if (failure) return
  if (to.meta.public === true || to.path === '/change-password' || to.query.dhEmbed === '1') return

  const tabsStore = useWorkspaceTabsStore()

  const locale = i18n.global.locale.value === 'en' ? 'en' : 'es'
  const rawTitle = String(to.meta.tabTitle ?? to.name ?? i18n.global.t('common.view'))

  tabsStore.openTab({
    key: to.fullPath,
    path: to.fullPath,
    title: to.meta.tabTitleKey
      ? String(i18n.global.t(to.meta.tabTitleKey))
      : translateUiText(rawTitle, locale),
    titleKey: typeof to.meta.tabTitleKey === 'string' ? to.meta.tabTitleKey : undefined,
    closable: Boolean(to.meta.closable ?? true),
  })
})

export default router