export const AUTH_SCOPES = {
  account: {
    systemAccessView: 'dhole.auth.system-access.view',
    passwordEdit: 'dhole.auth.account.password.edit',
  },
  profile: {
    view: 'dhole.auth.profile.view',
    preferencesEdit: 'dhole.auth.profile.preferences.edit',
    imagesView: 'dhole.auth.profile.images.view',
    imagesEdit: 'dhole.auth.profile.images.edit',
    imagesDelete: 'dhole.auth.profile.images.delete',
  },
  databaseMaintenance: {
    catalogView: 'dhole.auth.database-maintenance.catalog.view',
    truncate: 'dhole.auth.database-maintenance.truncate',
    reseedEnvironment: 'dhole.auth.database-maintenance.reseed-environment',
  },

  operationsDirectory: {
    view: 'dhole.auth.operations-directory.view',
    auditActorsView: 'dhole.auth.operations-audit-actors.view',
    eligibilityView: 'dhole.auth.operations-eligibility.view',
  },

  versionUpdateNotifications: {
    meView: 'dhole.auth.version-update-notifications.me.view',
    meEdit: 'dhole.auth.version-update-notifications.me.edit',
    usersView: 'dhole.auth.version-update-notifications.users.view',
    usersEdit: 'dhole.auth.version-update-notifications.users.edit',
    globalEdit: 'dhole.auth.version-update-notifications.global.edit',
  },

  users: {
    create: 'dhole.auth.users.create',
    view: 'dhole.auth.users.view',
    rolesView: 'dhole.auth.users.roles.view',
    scopesView: 'dhole.auth.users.scopes.view',
    permissionsView: 'dhole.auth.users.permissions.view',
    profileView: 'dhole.auth.users.profile.view',
    realtimeAccess: 'dhole.auth.users.realtime-access',
    realtimeAccessOthers: 'dhole.auth.users.realtime-access.others',
    update: 'dhole.auth.users.edit',
    delete: 'dhole.auth.users.delete',
    setActive: 'dhole.auth.users.set-active',
    setLocked: 'dhole.auth.users.set-locked',
    changePassword: 'dhole.auth.users.change-password',
    sendCredentials: 'dhole.auth.users.send-credentials',
    impersonate: 'dhole.auth.users.impersonate',
    rolesAssign: 'dhole.auth.users.roles.assign',
    rolesRevoke: 'dhole.auth.users.roles.revoke',
    scopesAssign: 'dhole.auth.users.scopes.assign',
    scopesRevoke: 'dhole.auth.users.scopes.revoke',
  },

  roles: {
    create: 'dhole.auth.roles.create',
    view: 'dhole.auth.roles.view',
    select: 'dhole.auth.roles.select',
    scopesView: 'dhole.auth.roles.scopes.view',
    update: 'dhole.auth.roles.edit',
    delete: 'dhole.auth.roles.delete',
    setActive: 'dhole.auth.roles.set-active',
    scopesAssign: 'dhole.auth.roles.scopes.assign',
    scopesRevoke: 'dhole.auth.roles.scopes.revoke',
  },

  scopes: {
    view: 'dhole.auth.scopes.select',
    setActive: 'auth.scopes.set-active',
  },

  sessions: {
    view: 'dhole.auth.sessions.view',
    viewActive: 'dhole.auth.sessions.view-active',
    revoke: 'dhole.auth.sessions.revoke',
    revokeAll: 'dhole.auth.sessions.revoke-all',
  },
} as const

export const OPERATIONS_CONFIG_SCOPES = {
  destinationProfilesResolve: 'dhole.config.operations.destination-profiles.resolve',
  routeLocationsResolve: 'dhole.config.operations.route-locations.resolve',
  transitionRulesView: 'dhole.config.operations.transition-rules.view',
} as const

export const SRM_CONFIG_SCOPES = {
  supplierTypesView: 'dhole.config.srm.supplier-types.view',
  legacyPartnersView: 'dhole.config.srm.legacy-partners.view',
  legacyPartnersImport: 'dhole.config.srm.legacy-partners.import',
  haciendaLookup: 'dhole.config.srm.hacienda.lookup',
  followupsView: 'dhole.config.srm.supplier-followups.view',
  followupsCreate: 'dhole.config.srm.supplier-followups.create',
  routesView: 'dhole.config.srm.supplier-routes.view',
  routesCreate: 'dhole.config.srm.supplier-routes.create',
  routesEdit: 'dhole.config.srm.supplier-routes.edit',
  routesDelete: 'dhole.config.srm.supplier-routes.delete',
  suppliersView: 'dhole.config.srm.suppliers.view',
  suppliersCreate: 'dhole.config.srm.suppliers.create',
  suppliersEdit: 'dhole.config.srm.suppliers.edit',
  suppliersDelete: 'dhole.config.srm.suppliers.delete',
  bankAccountsView: 'dhole.config.srm.supplier-bank-accounts.view',
  bankAccountsEdit: 'dhole.config.srm.supplier-bank-accounts.edit',
  evaluationsView: 'dhole.config.srm.evaluations.view',
  evaluationsCreate: 'dhole.config.srm.evaluations.create',
  contractsView: 'dhole.config.srm.contracts.view',
  contractsCreate: 'dhole.config.srm.contracts.create',
  pricingSuppliersView: 'dhole.config.srm.pricing-suppliers.view',
  pricingSupplierCoverageView: 'dhole.config.srm.pricing-supplier-coverage.view',
  operationsRoadSupplierCoverageView: 'dhole.config.srm.operations-road-supplier-coverage.view',
} as const

export const CONFIG_SCOPES = {
  catalogGroups: {
    create: 'dhole.config.catalog-groups.create',
    view: 'dhole.config.catalog-groups.view',
    viewDetail: 'dhole.config.catalog-groups.view-detail',
    update: 'dhole.config.catalog-groups.edit',
    delete: 'dhole.config.catalog-groups.delete',
    setActive: 'dhole.config.catalog-groups.set-active',
  },

  catalogItems: {
    create: 'dhole.config.catalog-items.create',
    view: 'dhole.config.catalog-items.view',
    viewDetail: 'dhole.config.catalog-items.view-detail',
    viewByGroup: 'dhole.config.catalog-items.view-by-group',
    createForGroup: 'dhole.config.catalog-items.create-for-group',
    update: 'dhole.config.catalog-items.edit',
    delete: 'dhole.config.catalog-items.delete',
    setActive: 'dhole.config.catalog-items.set-active',
    changeSortOrder: 'dhole.config.catalog-items.change-sort-order',
    validate: 'dhole.config.catalog-items.validate',
  },

  catalogSelects: {
    view: 'dhole.config.catalog-groups.select',
    select: 'dhole.config.catalog-items.select',
    realtimeAccess: 'dhole.config.catalog-items.realtime-access',
  },
} as const

export const AUDITLOGS_SCOPES = {
  events: {
    view: 'dhole.auditlogs.events.view',
    viewSummary: 'dhole.auditlogs.events.view-summary',
    viewDetail: 'dhole.auditlogs.events.view-detail',
    export: 'auditlogs.events.export',
  },
  entityHistory: {
    view: 'dhole.auditlogs.entity-history.view',
  },
  userHistory: {
    view: 'dhole.auditlogs.user-history.view',
  },
  correlationHistory: { view: 'dhole.auditlogs.correlation-history.view' },
  pricingRateHistory: { view: 'dhole.auditlogs.pricing-rate-history.view' },
} as const

export const PRICING_SCOPES = {
  granularRequests: {
    requestViewLinked: 'dhole.pricing.rate-requests.view-linked',
    requestViewDetail: 'dhole.pricing.rate-requests.view-detail',
    requestAttachRate: 'dhole.pricing.rate-requests.attach-rate',
    requestComplete: 'dhole.pricing.rate-requests.complete',
    requestCancel: 'dhole.pricing.rate-requests.cancel',
    requestReturnToSeller: 'dhole.pricing.rate-requests.return-to-seller',
    requestEditWorkStatus: 'dhole.pricing.rate-requests.edit-work-status',
    requestEditPricingRoute: 'dhole.pricing.rate-requests.edit-pricing-route',
    requestPrepareModification: 'dhole.pricing.rate-requests.prepare-modification',
    requestViewByRate: 'dhole.pricing.rate-requests.view-by-rate',
    requestViewHistory: 'dhole.pricing.rate-requests.view-history',
    requestViewOpen: 'dhole.pricing.rate-requests.view-open',
    requestClaim: 'dhole.pricing.rate-requests.claim',
    requestHeartbeat: 'dhole.pricing.rate-requests.heartbeat',
    requestRelease: 'dhole.pricing.rate-requests.release',
    requestReleaseOwn: 'dhole.pricing.rate-requests.release-own',
    requestReleaseStale: 'dhole.pricing.rate-requests.release-stale',
    requestCompleteRate: 'dhole.pricing.rate-requests.complete-rate',
    requestViewMine: 'dhole.pricing.rate-requests.view-mine',
    requestViewMineDetail: 'dhole.pricing.rate-requests.view-mine-detail',
    requestEditMine: 'dhole.pricing.rate-requests.edit-mine',
    sellerCreateModification: 'dhole.pricing.seller-rates.create-modification',
    sellerViewModificationSource: 'dhole.pricing.seller-rates.view-modification-source',
    sellerView: 'dhole.pricing.seller-rates.view',
    sellerViewDetail: 'dhole.pricing.seller-rates.view-detail',
    sellerViewDocument: 'dhole.pricing.seller-rates.view-document',
    sellerMarkReceived: 'dhole.pricing.seller-rates.mark-received',
    sellerEditStatus: 'dhole.pricing.seller-rates.edit-status',
    sellerViewOptions: 'dhole.pricing.seller-rates.view-options',
    sellerSelectGroup: 'dhole.pricing.seller-rates.select-group',
  },
  granularRates: {
    viewDashboard: 'dhole.pricing.rates.view-dashboard',
    viewDetail: 'dhole.pricing.rates.view-detail',
    viewRevisions: 'dhole.pricing.rates.view-revisions',
    viewReportTemplate: 'dhole.pricing.rates.view-report-template',
    viewUsdCrc: 'dhole.pricing.rates.view-usd-crc',
    viewEurUsd: 'dhole.pricing.rates.view-eur-usd',
    createGroup: 'dhole.pricing.rates.create-group',
    viewGroup: 'dhole.pricing.rates.view-group',
    selectGroup: 'dhole.pricing.rates.select-group',
    duplicate: 'dhole.pricing.rates.duplicate',
    rejectMargin: 'dhole.pricing.rates.reject-margin',
    resendRevision: 'dhole.pricing.rates.resend-revision',
    retryAcceptanceEmail: 'dhole.pricing.rates.retry-acceptance-email',
    resendAcceptanceEmail: 'dhole.pricing.rates.resend-acceptance-email',
  },
  competitorAnalysis: {
    manage: 'pricing.competitor-analysis.manage',
  },

  workspace: {
    access: 'pricing.workspace.access',
  },

  costs: {
    create: 'pricing.cost.create',
    view: 'pricing.cost.view',
    update: 'pricing.cost.update',
    delete: 'pricing.cost.delete',
    setActive: 'pricing.cost.set-active',
    select: 'pricing.cost.select',
  },

  rateTerms: {
    create: 'pricing.rate-term.create',
    view: 'pricing.rate-term.view',
    update: 'pricing.rate-term.update',
    delete: 'pricing.rate-term.delete',
    setActive: 'pricing.rate-term.set-active',
    select: 'pricing.rate-term.select',
  },

  importFclRates: {
    review: 'pricing.import-fcl-rate.review',
    create: 'pricing.import-fcl-rate.create',
    view: 'pricing.import-fcl-rate.view',
    approve: 'pricing.import-fcl-rate.approve',
    reject: 'pricing.import-fcl-rate.reject',
    delete: 'pricing.import-fcl-rate.delete',
    createAsRate: 'pricing.import-fcl-rate.create-as-rate',
  },

  ownLclConsolidations: {
    create: 'pricing.own-lcl-consolidation.create',
    update: 'pricing.own-lcl-consolidation.update',
    view: 'pricing.own-lcl-consolidation.view',
  },

  sellerAssignments: {
    manage: 'pricing.seller.assignment.manage',
  },

  sale: {
    withdraw: 'pricing.sale.withdraw',
  },

  rates: {
    create: 'pricing.rate.create',
    view: 'pricing.rate.view',
    update: 'pricing.rate.update',
    delete: 'pricing.rate.delete',
    setActive: 'pricing.rate.set-active',
    select: 'pricing.rate.select',
    approveLowMargin: 'pricing.rate.approve-low-margin',
    approveFreight: 'pricing.rate.approve-freight',
    generateReport: 'pricing.rate.report.generate',
    exportReport: 'pricing.rate.report.export',
  },

  fclRateDetails: {
    create: 'pricing.fcl-rate-detail.create',
    update: 'pricing.fcl-rate-detail.update',
    delete: 'pricing.fcl-rate-detail.delete',
  },

  rateCostDetails: {
    create: 'pricing.rate-cost-detail.create',
    update: 'pricing.rate-cost-detail.update',
    delete: 'pricing.rate-cost-detail.delete',
  },

  fclDecisions: {
    create: 'pricing.fcl-decisions.create',
    view: 'pricing.fcl-decisions.view',
    delete: 'pricing.fcl-decisions.delete',
  },

  marketBenchmark: {
    view: 'pricing.market-benchmark.view',
    calculate: 'pricing.market-benchmark.calculate',
  },

  autoPricing: {
    view: 'pricing.auto-pricing.view',
    calculate: 'pricing.auto-pricing.calculate',
    apply: 'pricing.auto-pricing.apply',
    override: 'pricing.auto-pricing.override',
    approve: 'pricing.auto-pricing.approve',
  },

  // Backward-compatible aliases for older UI code.
  fclRateImports: {
    create: 'pricing.import-fcl-rate.create',
    view: 'pricing.import-fcl-rate.view',
    approve: 'pricing.import-fcl-rate.approve',
    reject: 'pricing.import-fcl-rate.reject',
    delete: 'pricing.import-fcl-rate.delete',
  },

  fclRates: {
    create: 'pricing.rate.create',
    view: 'pricing.rate.view',
    update: 'pricing.rate.update',
    delete: 'pricing.rate.delete',
    setActive: 'pricing.rate.set-active',
    expire: 'pricing.rate.update',
    validate: 'pricing.rate.view',
  },

  dashboard: {
    view: 'pricing.workspace.access',
  },

  selects: {
    view: 'pricing.rate.select',
  },
} as const

export const AI_SCOPES = {
  connections: {
    create: 'ai.connection.create',
    view: 'ai.connection.view',
    update: 'ai.connection.update',
    delete: 'ai.connection.delete',
    setActive: 'ai.connection.set-active',
    test: 'ai.connection.test',
    discoverModels: 'ai.connection.discover-models',
  },
  models: {
    create: 'ai.model.create',
    view: 'ai.model.view',
    update: 'ai.model.update',
    delete: 'ai.model.delete',
    setActive: 'ai.model.set-active',
  },
  profiles: {
    create: 'ai.profile.create',
    view: 'ai.profile.view',
    update: 'ai.profile.update',
    delete: 'ai.profile.delete',
    setActive: 'ai.profile.set-active',
    configureModels: 'ai.profile.configure-models',
  },
  promptTemplates: {
    create: 'ai.prompt-template.create',
    view: 'ai.prompt-template.view',
    update: 'ai.prompt-template.update',
    delete: 'ai.prompt-template.delete',
    setActive: 'ai.prompt-template.set-active',
  },
  executions: {
    view: 'ai.execution.view',
    execute: 'ai.execution.execute',
    cancel: 'ai.execution.cancel',
  },
} as const

export const AGENT_SCOPES = {
  runtime: {
    circuitView: 'dhole.agent.maersk-circuit.view',
    circuitViewer: 'dhole.agent.maersk-circuit.viewer-access',
    circuitVerify: 'dhole.agent.maersk-circuit.verify-session',
    circuitReset: 'dhole.agent.maersk-circuit.reset',
    operationsView: 'dhole.agent.maersk-operations.view',
    alertAcknowledge: 'dhole.agent.maersk-alerts.acknowledge',
    profileHealth: 'dhole.agent.maersk-profiles.view-health',
    waitingView: 'dhole.agent.maersk-executions.view-waiting',
    resume: 'dhole.agent.maersk-executions.resume',
    generationsView: 'dhole.agent.runtime-generations.view',
    register: 'dhole.agent.runtime-generations.register',
    requestChange: 'dhole.agent.runtime-generations.request-change',
    editRule: 'dhole.agent.runtime-generations.edit-rule',
    actionsView: 'dhole.agent.runtime-actions.view',
    actionsExecute: 'dhole.agent.runtime-actions.execute',
    standbyView: 'dhole.agent.standby-authentication.view',
    standbyViewer: 'dhole.agent.standby-authentication.viewer-access',
    standbyCredentials: 'dhole.agent.standby-authentication.view-credentials',
    standbyPrepare: 'dhole.agent.standby-authentication.prepare',
    standbyInspect: 'dhole.agent.standby-authentication.inspect',
    standbyRestart: 'dhole.agent.standby-authentication.restart',
    standbyComplete: 'dhole.agent.standby-authentication.complete',
  },
  providers: {
    view: 'dhole.agent.providers.view',
    viewDetail: 'dhole.agent.providers.view-detail',
    create: 'dhole.agent.providers.create',
    edit: 'dhole.agent.providers.edit',
    setActive: 'dhole.agent.providers.set-active',
    manage: 'agent.providers.manage',
  },
  definitions: {
    view: 'dhole.agent.definitions.view',
    viewDetail: 'dhole.agent.definitions.view-detail',
    create: 'dhole.agent.definitions.create',
    edit: 'dhole.agent.definitions.edit',
    setActive: 'dhole.agent.definitions.set-active',
    manage: 'agent.definitions.manage',
  },
  credentials: {
    view: 'dhole.agent.credentials.view',
    viewDetail: 'dhole.agent.credentials.view-detail',
    create: 'dhole.agent.credentials.create',
    edit: 'dhole.agent.credentials.edit',
    setActive: 'dhole.agent.credentials.set-active',
    manage: 'agent.credentials.manage',
    verify: 'dhole.agent.credentials.verify',
  },
  extractionProfiles: {
    view: 'dhole.agent.extraction-profiles.view',
    viewDetail: 'dhole.agent.extraction-profiles.view-detail',
    create: 'dhole.agent.extraction-profiles.create',
    edit: 'dhole.agent.extraction-profiles.edit',
    setActive: 'dhole.agent.extraction-profiles.set-active',
    delete: 'dhole.agent.extraction-profiles.delete',
    promptPreview: 'dhole.agent.extraction-profiles.prompt-preview',
  },
  routes: {
    view: 'dhole.agent.routes.view',
    create: 'dhole.agent.routes.create',
    edit: 'dhole.agent.routes.edit',
    delete: 'dhole.agent.routes.delete',
    manage: 'agent.routes.manage',
  },
  equipment: {
    view: 'dhole.agent.equipment.view',
    create: 'dhole.agent.equipment.create',
    edit: 'dhole.agent.equipment.edit',
    delete: 'dhole.agent.equipment.delete',
    manage: 'agent.equipment.manage',
  },
  captureRules: {
    view: 'dhole.agent.capture-rules.view',
    create: 'dhole.agent.capture-rules.create',
    edit: 'dhole.agent.capture-rules.edit',
    delete: 'dhole.agent.capture-rules.delete',
    test: 'dhole.agent.capture-rules.test',
    manage: 'agent.capture-rules.manage',
  },
  extractionFields: {
    view: 'dhole.agent.extraction-fields.view',
    create: 'dhole.agent.extraction-fields.create',
    edit: 'dhole.agent.extraction-fields.edit',
    delete: 'dhole.agent.extraction-fields.delete',
    manage: 'agent.extraction-fields.manage',
  },
  prompts: {
    manage: 'agent.prompts.manage',
  },
  browserProfiles: {
    view: 'dhole.agent.browser-profiles.view',
    viewDetail: 'dhole.agent.browser-profiles.view-detail',
    create: 'dhole.agent.browser-profiles.create',
    authenticate: 'dhole.agent.browser-profiles.authenticate',
    repairSession: 'dhole.agent.browser-profiles.repair-session',
    legacyView: 'agent.browser-profiles.view',
    legacyAuthenticate: 'agent.browser-profiles.authenticate',
  },
  schedules: {
    view: 'dhole.agent.schedules.view',
    viewDetail: 'dhole.agent.schedules.view-detail',
    create: 'dhole.agent.schedules.create',
    update: 'dhole.agent.schedules.edit',
    setActive: 'dhole.agent.schedules.set-active',
    delete: 'agent.schedules.delete',
    execute: 'dhole.agent.schedules.execute',
  },
  executions: {
    view: 'dhole.agent.executions.view',
    viewDetail: 'dhole.agent.executions.view-detail',
    viewPrompt: 'dhole.agent.executions.view-prompt',
    viewResult: 'dhole.agent.executions.view-result',
    create: 'dhole.agent.executions.create',
    cancel: 'dhole.agent.executions.cancel',
    cancelQueued: 'dhole.agent.executions.cancel-queued',
    legacyView: 'agent.executions.view',
    legacyCreate: 'agent.executions.create',
  },
} as const

export const STORAGE_SCOPES = {
  operationsDocuments: {
    create: 'dhole.storage.operations-documents.create',
    viewRegistration: 'dhole.storage.operations-documents.view-registration',
    download: 'dhole.storage.operations-documents.download',
  },
  files: {
    create: 'storage.files.create',
    view: 'dhole.storage.files.view',
    viewSummary: 'dhole.storage.files.view-summary',
    viewDetail: 'dhole.storage.files.view-detail',
    viewByEntity: 'dhole.storage.files.view-by-entity',
    download: 'storage.files.download',
    delete: 'dhole.storage.files.delete',
    version: 'storage.files.version',
  },
  versions: {
    create: 'dhole.storage.versions.create',
    setCurrent: 'dhole.storage.versions.set-current',
  },
  providers: {
    view: 'dhole.storage.providers.view',
    viewDetail: 'dhole.storage.providers.view-detail',
    create: 'dhole.storage.providers.create',
    update: 'dhole.storage.providers.edit',
    setActive: 'dhole.storage.providers.set-active',
  },
} as const

export const REPORTS_SCOPES = {
  templates: {
    create: 'dhole.reports.templates.create',
    view: 'dhole.reports.templates.view',
    viewDetail: 'dhole.reports.templates.view-detail',
    viewByCode: 'dhole.reports.templates.view-by-code',
    update: 'dhole.reports.templates.edit',
    delete: 'dhole.reports.templates.delete',
    downloadPreview: 'dhole.reports.templates.download-preview',
    renderPreview: 'dhole.reports.templates.render-preview',
  },
  reports: {
    generate: 'dhole.reports.reports.generate',
    generateByCode: 'dhole.reports.reports.generate-by-code',
  },
} as const

export const NOTIFICATIONS_SCOPES = {
  hub: {
    ticketCreate: 'dhole.notifications.hub.ticket.create',
    negotiate: 'dhole.notifications.hub.negotiate',
    connect: 'dhole.notifications.hub.connect',
    subscribeResource: 'dhole.notifications.hub.subscribe-resource',
    unsubscribeResource: 'dhole.notifications.hub.unsubscribe-resource',
  },
  inbox: {
    view: 'dhole.notifications.inbox.view',
    unreadCountView: 'dhole.notifications.inbox.unread-count.view',
    markRead: 'dhole.notifications.inbox.mark-read',
    markAllRead: 'dhole.notifications.inbox.mark-all-read',
  },
  messages: {
    create: 'dhole.notifications.messages.create',
    view: 'dhole.notifications.messages.view',
    viewDetail: 'dhole.notifications.messages.view-detail',
    cancel: 'dhole.notifications.messages.cancel',
  },
  templates: {
    view: 'dhole.notifications.templates.view',
    viewDetail: 'dhole.notifications.templates.view-detail',
    create: 'dhole.notifications.templates.create',
    edit: 'dhole.notifications.templates.edit',
    setActive: 'dhole.notifications.templates.set-active',
    delete: 'dhole.notifications.templates.delete',
  },
  history: {
    entityView: 'dhole.notifications.history.entity.view',
    recipientView: 'dhole.notifications.history.recipient.view',
  },
} as const

export const DATA_EXTRACTION_SCOPES = {
  queue: {
    viewOverview: 'dhole.data-extraction.queue.view-overview',
    viewJobs: 'dhole.data-extraction.queue-jobs.view',
    retryJob: 'dhole.data-extraction.queue-jobs.retry',
  },
} as const

export const MONITORING_SCOPES = {
  services: {
    view: 'dhole.gateway.monitoring.status.view',
  },
  subscriptions: {
    view: 'dhole.gateway.monitoring.subscriptions.view',
    edit: 'dhole.gateway.monitoring.subscriptions.edit',
  },
} as const

export const SIGNATURE_SCOPES = {
  view: 'dhole.content.signatures.view',
  viewDetail: 'dhole.content.signatures.view-detail',
  subscribe: 'dhole.content.signatures.subscribe',
  create: 'dhole.content.signatures.create',
  edit: 'dhole.content.signatures.edit',
  delete: 'dhole.content.signatures.delete',
} as const

// Retired CMS components are kept for recovery, never mounted by the router.
export const CONTENT_SCOPES = {
  view: 'cms.view',
  create: 'cms.create',
  edit: 'cms.edit',
  delete: 'cms.delete',
  publish: 'cms.publish',
  media: {
    upload: 'cms.media.upload',
    delete: 'cms.media.delete',
  },
  pages: {
    edit: 'cms.pages.edit',
  },
  news: {
    edit: 'cms.news.edit',
  },
  banners: {
    edit: 'cms.banners.edit',
  },
  seo: {
    edit: 'cms.seo.edit',
  },
  settings: {
    edit: 'cms.settings.edit',
  },
  navigation: {
    edit: 'cms.navigation.edit',
  },
  collections: {
    edit: 'cms.collections.edit',
  },
  forms: {
    view: 'cms.forms.view',
    edit: 'cms.forms.edit',
  },
  submissions: {
    view: 'cms.submissions.view',
  },
  leads: {
    view: 'cms.leads.view',
    edit: 'cms.leads.edit',
  },
  meetings: {
    view: 'cms.meetings.view',
    edit: 'cms.meetings.edit',
  },
  campaigns: {
    view: 'cms.campaigns.view',
    edit: 'cms.campaigns.edit',
  },
  redirects: {
    edit: 'cms.redirects.edit',
  },
  reviews: {
    submit: 'cms.reviews.submit',
    approve: 'cms.reviews.approve',
  },
} as const

export const VIEW_SCOPES = {
  users: AUTH_SCOPES.users.view,
  roles: AUTH_SCOPES.roles.view,
  scopes: AUTH_SCOPES.scopes.view,
  sessions: AUTH_SCOPES.sessions.view,

  catalogs: CONFIG_SCOPES.catalogGroups.view,

  auditLogs: AUDITLOGS_SCOPES.events.view,

  pricing: PRICING_SCOPES.workspace.access,
  pricingRates: PRICING_SCOPES.rates.view,
  pricingImports: PRICING_SCOPES.importFclRates.review,
  pricingDecisions: PRICING_SCOPES.workspace.access,
  pricingCompetition: PRICING_SCOPES.rates.view,
  pricingCompetitorAnalysis: PRICING_SCOPES.competitorAnalysis.manage,
  pricingCosts: PRICING_SCOPES.costs.view,
  pricingRateTerms: PRICING_SCOPES.rateTerms.view,
  pricingSellerAssignment: PRICING_SCOPES.sellerAssignments.manage,

  aiConnections: AI_SCOPES.connections.view,
  aiModels: AI_SCOPES.models.view,
  aiProfiles: AI_SCOPES.profiles.view,
  aiPromptTemplates: AI_SCOPES.promptTemplates.view,
  aiExecutions: AI_SCOPES.executions.view,
  aiAssistant: AI_SCOPES.executions.execute,

  agentProviders: AGENT_SCOPES.providers.view,
  agentDefinitions: AGENT_SCOPES.definitions.view,
  agentCredentials: AGENT_SCOPES.credentials.view,
  agentBrowserProfiles: AGENT_SCOPES.browserProfiles.view,
  agentSchedules: AGENT_SCOPES.schedules.view,
  agentExecutions: AGENT_SCOPES.executions.view,

  storage: STORAGE_SCOPES.files.view,
  monitoring: MONITORING_SCOPES.services.view,
  reportsTemplates: REPORTS_SCOPES.templates.view,
  notifications: NOTIFICATIONS_SCOPES.messages.view,
  notificationTemplates: NOTIFICATIONS_SCOPES.templates.view,
  marketing: CONTENT_SCOPES.view,
} as const

// CRM navigation is visible only when a real workspace section is authorized.
export const CRM_WORKSPACE_SCOPES = [
  'crm.account.read', 'crm.account.read-all',
  'crm.contact.read',
  'crm.lead.read', 'crm.lead.read-all',
  'crm.opportunity.read', 'crm.opportunity.read-all',
  'crm.activity.read', 'crm.activity.read-all',
  'crm.followup.manage', 'crm.task.manage',
  'crm.analysis.read', 'crm.analysis.manage',
  'crm.credit.read', 'crm.contract.read',
  'crm.settings.manage',
] as const

export const OPERATIONS_SCOPES = {
  granular: {
    transitViewTracking: 'dhole.operations.transit.view-tracking',
    transitCreateObservation: 'dhole.operations.transit.create-observation',
    transitReviewOrigin: 'dhole.operations.transit.review-origin',
    transitConfirmArrival: 'dhole.operations.transit.confirm-arrival',
    transitHandoff: 'dhole.operations.transit.handoff',
    itineraryView: 'dhole.operations.itinerary.view',
    itinerarySaveDraft: 'dhole.operations.itinerary.save-draft',
    itineraryEditEstimates: 'dhole.operations.itinerary.edit-estimates',
    consolidationItinerariesView: 'dhole.operations.consolidation-itineraries.view',
    consolidationItinerariesCreate: 'dhole.operations.consolidation-itineraries.create',
    consolidationItinerariesEdit: 'dhole.operations.consolidation-itineraries.edit',
    consolidationItinerariesLinkCase: 'dhole.operations.consolidation-itineraries.link-case',
    consolidationItinerariesViewCases: 'dhole.operations.consolidation-itineraries.view-cases',
    originTransfer: 'dhole.operations.origin.transfer',
    workflowPrepare: 'dhole.operations.workflow.prepare',
    itineraryConfirmActuals: 'dhole.operations.itinerary.confirm-actuals',
    itinerarySaveDestinationDraft: 'dhole.operations.itinerary.save-destination-draft',
    itineraryCompleteDestination: 'dhole.operations.itinerary.complete-destination',
    workflowCompleteDocumentation: 'dhole.operations.workflow.complete-documentation',
    aperturesViewCreateContext: 'dhole.operations.apertures.view-create-context',
    casesViewContacts: 'dhole.operations.cases.view-contacts',
    casesViewDetail: 'dhole.operations.cases.view-detail',
    casesViewExtractionJobs: 'dhole.operations.cases.view-extraction-jobs',
    dashboardView: 'dhole.operations.dashboard.view',
    casesViewTabs: 'dhole.operations.cases.view-tabs',
    casesViewTabsV2: 'dhole.operations.cases.view-tabs-v2',
    casesViewWorkspace: 'dhole.operations.cases.view-workspace',
    costsView: 'dhole.operations.costs.view',
    costsViewOrigin: 'dhole.operations.costs.view-origin',
    originConfirmWeight: 'dhole.operations.origin.confirm-weight',
    originViewProfile: 'dhole.operations.origin.view-profile',
    originEditPlanning: 'dhole.operations.origin.edit-planning',
    originEditProgress: 'dhole.operations.origin.edit-progress',
    apertureDraftsView: 'dhole.operations.aperture-drafts.view',
    apertureDraftsSave: 'dhole.operations.aperture-drafts.save',
    apertureDraftsDelete: 'dhole.operations.aperture-drafts.delete',
    originViewTransitionChecklist: 'dhole.operations.origin.view-transition-checklist',
    aperturesViewCompleteness: 'dhole.operations.apertures.view-completeness',
    aperturesViewDraft: 'dhole.operations.apertures.view-draft',
    collaborationView: 'dhole.operations.collaboration.view',
    collaborationCreateNote: 'dhole.operations.collaboration.create-note',
    collaborationCreateAttachment: 'dhole.operations.collaboration.create-attachment',
    collaborationCreateInstruction: 'dhole.operations.collaboration.create-instruction',
    collaborationCreateFollowup: 'dhole.operations.collaboration.create-followup',
    collaborationCreateTask: 'dhole.operations.collaboration.create-task',
    collaborationEditTask: 'dhole.operations.collaboration.edit-task',
    collaborationDeleteTask: 'dhole.operations.collaboration.delete-task',
    collaborationCompleteTask: 'dhole.operations.collaboration.complete-task',
    documentAccessCheckUpload: 'dhole.operations.document-access.check-upload',
    documentAccessCheckRead: 'dhole.operations.document-access.check-read',
    documentsView: 'dhole.operations.documents.view',
    documentsCreate: 'dhole.operations.documents.create',
    documentsReview: 'dhole.operations.documents.review',
    roadDocumentsViewReference: 'dhole.operations.road-documents.view-reference',
    roadDocumentsViewDraft: 'dhole.operations.road-documents.view-draft',
    roadDocumentsViewPreview: 'dhole.operations.road-documents.view-preview',
    roadDocumentsEditDraft: 'dhole.operations.road-documents.edit-draft',
    roadDocumentsAnalyze: 'dhole.operations.road-documents.analyze',
    roadDocumentsViewManifest: 'dhole.operations.road-documents.view-manifest',
    documentsCreateLegacy: 'dhole.operations.documents.create-legacy',
    documentsCreateExtraction: 'dhole.operations.documents.create-extraction',
    customerNotificationsView: 'dhole.operations.customer-notifications.view',
    customerNotificationsSend: 'dhole.operations.customer-notifications.send',
  },
  cases: { create: 'operations.case.create', read: 'operations.case.read', readAll: 'operations.case.read-all', update: 'operations.case.update', delete: 'operations.case.delete' },
  consolidationItineraries: { read: 'operations.consolidation-itinerary.read', manage: 'operations.consolidation-itinerary.manage' },
  teams: { manage: 'operations.team.manage', read: 'operations.team.read', assign: 'operations.team.member.assign', remove: 'operations.team.member.remove' },
  departments: { transit: 'operations.transit.manage', centralAmerica: 'operations.central-america.manage', land: 'operations.land.manage', costaRica: 'operations.costa-rica.manage', panama: 'operations.panama.manage' },
  assignments: { manage: 'operations.assignment.manage' },
  apertureValidations: {
    assign: 'operations.aperture.validation.assign',
    review: 'operations.aperture.validation.review',
  },
  audit: { read: 'operations.audit.read' },
  aperture: { update: 'operations.aperture.update' },
  quote: { read: 'operations.pricing.quote.read', link: 'operations.pricing.quote.link' },
  crm: { accountSelect: 'operations.crm.account.select', contactRead: 'operations.crm.contact.read' },
  catalog: { cabysRead: 'operations.catalog.cabys.read' },
  origin: { read: 'operations.origin.read', update: 'operations.origin.update', departureConfirm: 'operations.origin.departure.confirm' },
  documents: { manage: 'operations.document.manage' },
  costs: { read: 'operations.cost.read' },
  finance: { manage: 'operations.finance.manage' },
  internalNotes: { read: 'operations.internal-note.read', create: 'operations.internal-note.create' },
  carrierConnections: {
    read: 'operations.carrier.connection.read', manage: 'operations.carrier.connection.manage',
  },
  realtime: { read: 'operations.realtime.read' },
} as const

export const THIRD_PARTY_SCOPES = {
  status: 'dhole.gateway.third-party.status.view',
  catalog: 'dhole.gateway.third-party.catalog.view',
  services: 'dhole.gateway.third-party.services.view',
  discover: 'dhole.gateway.third-party.routes.discover',
  resolve: 'dhole.gateway.third-party.routes.resolve',
  view: 'dhole.gateway.third-party.endpoints.view',
  create: 'dhole.gateway.third-party.endpoints.create',
  edit: 'dhole.gateway.third-party.endpoints.edit',
  endpointKeys: 'dhole.gateway.third-party.endpoint-keys.view',
  endpointKeyCreate: 'dhole.gateway.third-party.endpoint-keys.create',
  keys: 'dhole.gateway.third-party.keys.view',
  keyCreate: 'dhole.gateway.third-party.keys.create',
  assign: 'dhole.gateway.third-party.keys.assign-endpoints',
  revoke: 'dhole.gateway.third-party.keys.revoke',
  preview: 'dhole.gateway.third-party.preview.execute',
} as const

export const GATEWAY_OPERATIONS_REALTIME_SCOPES = {
  ticketCreate: 'dhole.gateway.operations.realtime-ticket.create',
  eventsView: 'dhole.gateway.operations.realtime-events.view',
} as const

export const CRM_GRANULAR_SCOPES = {
  followupPoliciesView: 'dhole.crm.followup-policies.view',
  followupPoliciesUpsert: 'dhole.crm.followup-policies.upsert',
  followupsView: 'dhole.crm.followups.view',
  followupsViewDetail: 'dhole.crm.followups.view-detail',
  followupsViewOrigin: 'dhole.crm.followups.view-origin',
  followupsCreate: 'dhole.crm.followups.create',
  followupsViewInvitees: 'dhole.crm.followups.view-invitees',
  followupsEditInvitees: 'dhole.crm.followups.edit-invitees',
  followupsEditDetails: 'dhole.crm.followups.edit-details',
  followupsReschedule: 'dhole.crm.followups.reschedule',
  followupsComplete: 'dhole.crm.followups.complete',
  followupsReopen: 'dhole.crm.followups.reopen',
  followupsCancel: 'dhole.crm.followups.cancel',
  followupsArchive: 'dhole.crm.followups.archive',
  followupsViewHistory: 'dhole.crm.followups.view-history',
  followupsViewParentActivity: 'dhole.crm.followups.view-parent-activity',
  remindersView: 'dhole.crm.reminders.view',
  messagingViewOutbox: 'dhole.crm.messaging.view-outbox',
  remindersReplay: 'dhole.crm.reminders.replay',
  accountsViewFilterOptions: 'dhole.crm.accounts.view-filter-options',
  accountsViewLabels: 'dhole.crm.accounts.view-labels',
  accountsViewDetail: 'dhole.crm.accounts.view-detail',
  accountsViewChangeHistory: 'dhole.crm.accounts.view-change-history',
  accountsEditLogo: 'dhole.crm.accounts.edit-logo',
  accountsViewAssignments: 'dhole.crm.accounts.view-assignments',
  accountsViewAssignedExecutive: 'dhole.crm.accounts.view-assigned-executive',
  accountsViewAssignedExecutives: 'dhole.crm.accounts.view-assigned-executives',
  accountsViewQuoteDeliveryPreference: 'dhole.crm.accounts.view-quote-delivery-preference',
  accountsEditQuoteDeliveryPreference: 'dhole.crm.accounts.edit-quote-delivery-preference',
  accountsViewBusinessActivities: 'dhole.crm.accounts.view-business-activities',
  accountsCreateBusinessActivity: 'dhole.crm.accounts.create-business-activity',
  contactsViewByAccount: 'dhole.crm.contacts.view-by-account',
  contactsViewOperations: 'dhole.crm.contacts.view-operations',
  contactsEditRoleFlags: 'dhole.crm.contacts.edit-role-flags',
  contactsLinkAccount: 'dhole.crm.contacts.link-account',
  contactsViewDetail: 'dhole.crm.contacts.view-detail',
  contactsViewLinkedAccounts: 'dhole.crm.contacts.view-linked-accounts',
  contactsViewPreferences: 'dhole.crm.contacts.view-preferences',
  contactsEditPreferences: 'dhole.crm.contacts.edit-preferences',
  contactsViewConsents: 'dhole.crm.contacts.view-consents',
  opportunitiesViewDetail: 'dhole.crm.opportunities.view-detail',
  opportunitiesMoveStage: 'dhole.crm.opportunities.move-stage',
  opportunitiesViewStageHistory: 'dhole.crm.opportunities.view-stage-history',
  opportunitiesViewContacts: 'dhole.crm.opportunities.view-contacts',
  opportunitiesAddContact: 'dhole.crm.opportunities.add-contact',
  opportunitiesViewNegotiations: 'dhole.crm.opportunities.view-negotiations',
  opportunitiesCreateNegotiation: 'dhole.crm.opportunities.create-negotiation',
  leadsView: 'dhole.crm.leads.view',
  leadsViewAssignedExecutives: 'dhole.crm.leads.view-assigned-executives',
  leadsViewDetail: 'dhole.crm.leads.view-detail',
  leadsViewChangeHistory: 'dhole.crm.leads.view-change-history',
  leadsViewOpportunities: 'dhole.crm.leads.view-opportunities',
  leadsViewQuotes: 'dhole.crm.leads.view-quotes',
  leadContactsView: 'dhole.crm.lead-contacts.view',
  leadContactsCreate: 'dhole.crm.lead-contacts.create',
  leadContactsEdit: 'dhole.crm.lead-contacts.edit',
  leadContactsDelete: 'dhole.crm.lead-contacts.delete',
  leadAddressesView: 'dhole.crm.lead-addresses.view',
  leadAddressesCreate: 'dhole.crm.lead-addresses.create',
  leadAddressesEdit: 'dhole.crm.lead-addresses.edit',
  activitiesView: 'dhole.crm.activities.view',
  activitiesViewBitacora: 'dhole.crm.activities.view-bitacora',
  activitiesViewDetail: 'dhole.crm.activities.view-detail',
  activitiesEdit: 'dhole.crm.activities.edit',
  activitiesEditDetails: 'dhole.crm.activities.edit-details',
  activitiesComplete: 'dhole.crm.activities.complete',
  activitiesReschedule: 'dhole.crm.activities.reschedule',
  activitiesCancel: 'dhole.crm.activities.cancel',
  activitiesViewNotes: 'dhole.crm.activities.view-notes',
  activitiesCreateNote: 'dhole.crm.activities.create-note',
  activitiesCreateNoteCommitments: 'dhole.crm.activities.create-note-commitments',
  activitiesViewCommitments: 'dhole.crm.activities.view-commitments',
  activitiesViewParticipants: 'dhole.crm.activities.view-participants',
  activitiesAddParticipant: 'dhole.crm.activities.add-participant',
  activitiesRemoveParticipant: 'dhole.crm.activities.remove-participant',
  activitiesViewReport: 'dhole.crm.activities.view-report',
  calendarViewLabels: 'dhole.crm.calendar.view-labels',
  calendarViewUsers: 'dhole.crm.calendar.view-users',
  calendarViewInvitees: 'dhole.crm.calendar.view-invitees',
} as const
