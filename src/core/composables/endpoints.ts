export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface Endpoint {
  method: HttpMethod
  path: string
  headers?: Record<string, string>
  baseUrl?: string
}

const jsonHeaders = {
  Accept: 'application/json',
  'Content-Type': 'application/json',
}

const acceptJson = {
  Accept: 'application/json',
}

export const AuthEndpoints = {
  login: { method: 'POST', path: '/api/auth/login', headers: jsonHeaders },
  changeOwnPassword: { method: 'POST', path: '/api/auth/change-password', headers: jsonHeaders },
  refreshToken: { method: 'POST', path: '/api/auth/refresh', headers: jsonHeaders },
  startImpersonation: {
    method: 'POST',
    path: '/api/auth/impersonation/{{userId}}',
    headers: acceptJson,
  },
  stopImpersonation: {
    method: 'POST',
    path: '/api/auth/impersonation/stop',
    headers: acceptJson,
  },
} satisfies Record<string, Endpoint>

export const ClientBrandingEndpoints = {
  getCurrentClientBranding: {
    method: 'GET',
    path: '/api/config/client-branding/current',
    headers: acceptJson,
  },
  getClientBranding: {
    method: 'GET',
    path: '/api/config/client-branding/clients/{{clientId}}',
    headers: acceptJson,
  },
  updateClientBranding: {
    method: 'PUT',
    path: '/api/config/client-branding/clients/{{clientId}}',
    headers: jsonHeaders,
  },
} satisfies Record<string, Endpoint>

export const UserEndpoints = {
  createUser: { method: 'POST', path: '/api/auth/users', headers: jsonHeaders },
  browseUsers: { method: 'GET', path: '/api/auth/users', headers: acceptJson },
  updateUser: { method: 'PUT', path: '/api/auth/users/{{userId}}', headers: jsonHeaders },
  deleteUser: { method: 'DELETE', path: '/api/auth/users/{{userId}}', headers: acceptJson },
  changeUserPassword: {
    method: 'PATCH',
    path: '/api/auth/users/{{userId}}/password',
    headers: jsonHeaders,
  },
  issueUserCredentials: {
    method: 'POST',
    path: '/api/auth/users/{{userId}}/access-credentials',
    headers: acceptJson,
  },
  setUserActive: {
    method: 'PATCH',
    path: '/api/auth/users/{{userId}}/active',
    headers: jsonHeaders,
  },
  setUserLocked: {
    method: 'PATCH',
    path: '/api/auth/users/{{userId}}/locked',
    headers: jsonHeaders,
  },
  getUserProfile: { method: 'GET', path: '/api/auth/users/{{userId}}/profile', headers: acceptJson },
  getUserRoles: { method: 'GET', path: '/api/auth/users/{{userId}}/roles', headers: acceptJson },
  assignRolesToUser: {
    method: 'POST',
    path: '/api/auth/users/{{userId}}/roles',
    headers: jsonHeaders,
  },
  revokeRolesFromUser: {
    method: 'POST',
    path: '/api/auth/users/{{userId}}/roles/revoke',
    headers: jsonHeaders,
  },
  getUserScopes: { method: 'GET', path: '/api/auth/users/{{userId}}/scopes', headers: acceptJson },
  assignScopesToUser: {
    method: 'POST',
    path: '/api/auth/users/{{userId}}/scopes',
    headers: jsonHeaders,
  },
  revokeScopesFromUser: {
    method: 'POST',
    path: '/api/auth/users/{{userId}}/scopes/revoke',
    headers: jsonHeaders,
  },
  getUserPermissions: {
    method: 'GET',
    path: '/api/auth/users/{{userId}}/permissions',
    headers: acceptJson,
  },
} satisfies Record<string, Endpoint>

export const RoleEndpoints = {
  createRole: { method: 'POST', path: '/api/auth/roles', headers: jsonHeaders },
  browseRoles: { method: 'GET', path: '/api/auth/roles', headers: acceptJson },
  selectRoles: { method: 'GET', path: '/api/auth/roles/select', headers: acceptJson },
  updateRole: { method: 'PUT', path: '/api/auth/roles/{{roleId}}', headers: jsonHeaders },
  deleteRole: { method: 'DELETE', path: '/api/auth/roles/{{roleId}}', headers: acceptJson },
  setRoleActive: {
    method: 'PATCH',
    path: '/api/auth/roles/{{roleId}}/active',
    headers: jsonHeaders,
  },
  getRoleScopes: { method: 'GET', path: '/api/auth/roles/{{roleId}}/scopes', headers: acceptJson },
  assignScopesToRole: {
    method: 'POST',
    path: '/api/auth/roles/{{roleId}}/scopes',
    headers: jsonHeaders,
  },
  revokeScopesFromRole: {
    method: 'POST',
    path: '/api/auth/roles/{{roleId}}/scopes/revoke',
    headers: jsonHeaders,
  },
} satisfies Record<string, Endpoint>

export const ScopeEndpoints = {
  selectScopes: { method: 'GET', path: '/api/auth/scopes/select', headers: acceptJson },
} satisfies Record<string, Endpoint>

export const SessionEndpoints = {
  getUserSessions: {
    method: 'GET',
    path: '/api/auth/sessions/users/{{userId}}',
    headers: acceptJson,
  },
  getActiveUserSessions: {
    method: 'GET',
    path: '/api/auth/sessions/users/{{userId}}/active',
    headers: acceptJson,
  },
  revokeSession: {
    method: 'PATCH',
    path: '/api/auth/sessions/{{sessionId}}/revoke',
    headers: jsonHeaders,
  },
  revokeUserSessions: {
    method: 'PATCH',
    path: '/api/auth/sessions/users/{{userId}}/revoke',
    headers: jsonHeaders,
  },
} satisfies Record<string, Endpoint>

export const CatalogGroupEndpoints = {
  createCatalogGroup: {
    method: 'POST',
    path: '/api/config/catalog-groups',
    headers: jsonHeaders,
  },
  browseCatalogGroups: {
    method: 'GET',
    path: '/api/config/catalog-groups',
    headers: acceptJson,
  },
  selectCatalogGroups: {
    method: 'GET',
    path: '/api/config/catalog-groups/select',
    headers: acceptJson,
  },
  getCatalogGroupById: {
    method: 'GET',
    path: '/api/config/catalog-groups/{{catalogGroupId}}',
    headers: acceptJson,
  },
  updateCatalogGroup: {
    method: 'PUT',
    path: '/api/config/catalog-groups/{{catalogGroupId}}',
    headers: jsonHeaders,
  },
  deleteCatalogGroup: {
    method: 'DELETE',
    path: '/api/config/catalog-groups/{{catalogGroupId}}',
    headers: acceptJson,
  },
  setCatalogGroupActive: {
    method: 'PATCH',
    path: '/api/config/catalog-groups/{{catalogGroupId}}/active',
    headers: jsonHeaders,
  },
} satisfies Record<string, Endpoint>

export const CatalogItemEndpoints = {
  createCatalogItem: {
    method: 'POST',
    path: '/api/config/catalog-items',
    headers: jsonHeaders,
  },
  createCatalogItemForGroup: {
    method: 'POST',
    path: '/api/config/catalog-items/catalog-groups/{{catalogGroupId}}',
    headers: jsonHeaders,
  },
  browseCatalogItems: {
    method: 'GET',
    path: '/api/config/catalog-items',
    headers: acceptJson,
  },
  selectCatalogItems: {
    method: 'GET',
    path: '/api/config/catalog-items/select',
    headers: acceptJson,
  },
  getCatalogItemsByGroupSlug: {
    method: 'GET',
    path: '/api/config/catalog-items/by-group/{{catalogGroupSlug}}',
    headers: acceptJson,
  },
  getCatalogItemById: {
    method: 'GET',
    path: '/api/config/catalog-items/{{catalogItemId}}',
    headers: acceptJson,
  },
  validateCatalogItem: {
    method: 'GET',
    path: '/api/config/catalog-items/validate',
    headers: acceptJson,
  },
  updateCatalogItem: {
    method: 'PUT',
    path: '/api/config/catalog-items/{{catalogItemId}}',
    headers: jsonHeaders,
  },
  deleteCatalogItem: {
    method: 'DELETE',
    path: '/api/config/catalog-items/{{catalogItemId}}',
    headers: acceptJson,
  },
  setCatalogItemActive: {
    method: 'PATCH',
    path: '/api/config/catalog-items/{{catalogItemId}}/active',
    headers: jsonHeaders,
  },
  changeCatalogItemSortOrder: {
    method: 'PATCH',
    path: '/api/config/catalog-items/{{catalogItemId}}/sort-order',
    headers: jsonHeaders,
  },
} satisfies Record<string, Endpoint>

export const AuditLogsEndpoints = {
  browseAuditEvents: {
    method: 'GET',
    path: '/api/auditlogs/events',
    headers: acceptJson,
  },
  getAuditEventById: {
    method: 'GET',
    path: '/api/auditlogs/events/{{auditEventId}}',
    headers: acceptJson,
  },
  getAuditEventSummary: {
    method: 'GET',
    path: '/api/auditlogs/events/summary',
    headers: acceptJson,
  },
  getEntityHistory: {
    method: 'GET',
    path: '/api/auditlogs/events/entity-history',
    headers: acceptJson,
  },
  getUserHistory: {
    method: 'GET',
    path: '/api/auditlogs/events/user-history/{{userId}}',
    headers: acceptJson,
  },
  getCorrelationHistory: {
    method: 'GET',
    path: '/api/auditlogs/events/correlation-history/{{correlationId}}',
    headers: acceptJson,
  },
} satisfies Record<string, Endpoint>

export const ScrapingEndpoints = {
  browseScrapingSources: { method: 'GET', path: '/api/scraping/sources', headers: acceptJson },
  selectScrapingSources: {
    method: 'GET',
    path: '/api/scraping/sources/select',
    headers: acceptJson,
  },
  createScrapingSource: { method: 'POST', path: '/api/scraping/sources', headers: jsonHeaders },
  updateScrapingSource: {
    method: 'PUT',
    path: '/api/scraping/sources/{{sourceId}}',
    headers: jsonHeaders,
  },
  setScrapingSourceActive: {
    method: 'PATCH',
    path: '/api/scraping/sources/{{sourceId}}/active',
    headers: jsonHeaders,
  },
  deleteScrapingSource: {
    method: 'DELETE',
    path: '/api/scraping/sources/{{sourceId}}',
    headers: acceptJson,
  },

  browseScrapingCredentials: {
    method: 'GET',
    path: '/api/scraping/credentials',
    headers: acceptJson,
  },
  createScrapingCredential: {
    method: 'POST',
    path: '/api/scraping/credentials',
    headers: jsonHeaders,
  },
  updateScrapingCredential: {
    method: 'PUT',
    path: '/api/scraping/credentials/{{credentialId}}',
    headers: jsonHeaders,
  },
  rotateScrapingCredentialSecret: {
    method: 'PATCH',
    path: '/api/scraping/credentials/{{credentialId}}/secret',
    headers: jsonHeaders,
  },
  setScrapingCredentialActive: {
    method: 'PATCH',
    path: '/api/scraping/credentials/{{credentialId}}/active',
    headers: jsonHeaders,
  },
  deleteScrapingCredential: {
    method: 'DELETE',
    path: '/api/scraping/credentials/{{credentialId}}',
    headers: acceptJson,
  },

  browseScrapingJobs: { method: 'GET', path: '/api/scraping/jobs', headers: acceptJson },
  createScrapingJob: { method: 'POST', path: '/api/scraping/jobs', headers: jsonHeaders },
  startScrapingJob: {
    method: 'POST',
    path: '/api/scraping/jobs/{{jobId}}/start',
    headers: jsonHeaders,
  },
  completeScrapingJob: {
    method: 'POST',
    path: '/api/scraping/jobs/{{jobId}}/complete',
    headers: jsonHeaders,
  },
  failScrapingJob: {
    method: 'POST',
    path: '/api/scraping/jobs/{{jobId}}/fail',
    headers: jsonHeaders,
  },
  cancelScrapingJob: {
    method: 'POST',
    path: '/api/scraping/jobs/{{jobId}}/cancel',
    headers: jsonHeaders,
  },

  browseScrapingRuns: { method: 'GET', path: '/api/scraping/runs', headers: acceptJson },
  createScrapingRun: { method: 'POST', path: '/api/scraping/runs', headers: jsonHeaders },
  startScrapingRun: {
    method: 'POST',
    path: '/api/scraping/runs/{{runId}}/start',
    headers: jsonHeaders,
  },
  completeScrapingRun: {
    method: 'POST',
    path: '/api/scraping/runs/{{runId}}/complete',
    headers: jsonHeaders,
  },
  failScrapingRun: {
    method: 'POST',
    path: '/api/scraping/runs/{{runId}}/fail',
    headers: jsonHeaders,
  },
  retryScrapingRun: {
    method: 'POST',
    path: '/api/scraping/runs/{{runId}}/retry',
    headers: jsonHeaders,
  },

  browseScrapedEvidences: { method: 'GET', path: '/api/scraping/evidences', headers: acceptJson },
  createScrapedEvidence: { method: 'POST', path: '/api/scraping/evidences', headers: jsonHeaders },
  deleteScrapedEvidence: {
    method: 'DELETE',
    path: '/api/scraping/evidences/{{evidenceId}}',
    headers: acceptJson,
  },

  browseScrapedRateCandidates: {
    method: 'GET',
    path: '/api/scraping/rate-candidates',
    headers: acceptJson,
  },
  createScrapedRateCandidate: {
    method: 'POST',
    path: '/api/scraping/rate-candidates',
    headers: jsonHeaders,
  },
  normalizeScrapedRateCandidate: {
    method: 'POST',
    path: '/api/scraping/rate-candidates/{{candidateId}}/normalize',
    headers: jsonHeaders,
  },
  approveScrapedRateCandidate: {
    method: 'POST',
    path: '/api/scraping/rate-candidates/{{candidateId}}/approve',
    headers: jsonHeaders,
  },
  rejectScrapedRateCandidate: {
    method: 'POST',
    path: '/api/scraping/rate-candidates/{{candidateId}}/reject',
    headers: jsonHeaders,
  },
  sendScrapedRateCandidateToPricing: {
    method: 'POST',
    path: '/api/scraping/rate-candidates/{{candidateId}}/send-to-pricing',
    headers: jsonHeaders,
  },

  browseExtractionRules: {
    method: 'GET',
    path: '/api/scraping/extraction-rules',
    headers: acceptJson,
  },
  createExtractionRule: {
    method: 'POST',
    path: '/api/scraping/extraction-rules',
    headers: jsonHeaders,
  },
  updateExtractionRule: {
    method: 'PUT',
    path: '/api/scraping/extraction-rules/{{ruleId}}',
    headers: jsonHeaders,
  },
  approveExtractionRule: {
    method: 'POST',
    path: '/api/scraping/extraction-rules/{{ruleId}}/approve',
    headers: jsonHeaders,
  },
  rejectExtractionRule: {
    method: 'POST',
    path: '/api/scraping/extraction-rules/{{ruleId}}/reject',
    headers: jsonHeaders,
  },
  setExtractionRuleActive: {
    method: 'PATCH',
    path: '/api/scraping/extraction-rules/{{ruleId}}/active',
    headers: jsonHeaders,
  },
  deleteExtractionRule: {
    method: 'DELETE',
    path: '/api/scraping/extraction-rules/{{ruleId}}',
    headers: acceptJson,
  },

  executeManualWebScraping: {
    method: 'POST',
    path: '/api/scraping/web/manual',
    headers: jsonHeaders,
  },
  bootstrapWebScrapingAuth: {
    method: 'POST',
    path: '/api/scraping/web/auth/bootstrap',
    headers: jsonHeaders,
  },
} satisfies Record<string, Endpoint>

export const PricingEndpoints = {
  browseCosts: { method: 'GET', path: '/api/pricing/costs', headers: acceptJson },
  selectCosts: { method: 'GET', path: '/api/pricing/costs/select', headers: acceptJson },
  selectWizardCosts: { method: 'GET', path: '/api/pricing/costs/wizard-bundle', headers: acceptJson },
  exportActiveCostsExcel: {
    method: 'GET',
    path: '/api/pricing/costs/export.xlsx',
    headers: {
      Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
  },
  getCostById: { method: 'GET', path: '/api/pricing/costs/{{costId}}', headers: acceptJson },
  createCost: { method: 'POST', path: '/api/pricing/costs', headers: jsonHeaders },
  updateCost: { method: 'PUT', path: '/api/pricing/costs/{{costId}}', headers: jsonHeaders },
  setCostActive: {
    method: 'PATCH',
    path: '/api/pricing/costs/{{costId}}/active',
    headers: jsonHeaders,
  },
  deleteCost: { method: 'DELETE', path: '/api/pricing/costs/{{costId}}', headers: acceptJson },

  browseCompetitorTariffs: {
    method: 'GET',
    path: '/api/pricing/competitor-tariffs',
    headers: acceptJson,
  },
  matchCompetitorTariffs: {
    method: 'GET',
    path: '/api/pricing/competitor-tariffs/matching',
    headers: acceptJson,
  },
  getCompetitorTariff: {
    method: 'GET',
    path: '/api/pricing/competitor-tariffs/{{competitorTariffId}}',
    headers: acceptJson,
  },
  createCompetitorTariff: {
    method: 'POST',
    path: '/api/pricing/competitor-tariffs',
    headers: jsonHeaders,
  },
  updateCompetitorTariff: {
    method: 'PUT',
    path: '/api/pricing/competitor-tariffs/{{competitorTariffId}}',
    headers: jsonHeaders,
  },
  deleteCompetitorTariff: {
    method: 'DELETE',
    path: '/api/pricing/competitor-tariffs/{{competitorTariffId}}',
    headers: acceptJson,
  },
  importCompetitorTariff: {
    method: 'POST',
    path: '/api/pricing/competitor-tariffs/import',
    headers: acceptJson,
  },
  setCompetitorTariffRoutes: {
    method: 'PUT',
    path: '/api/pricing/competitor-tariffs/{{competitorTariffId}}/routes',
    headers: jsonHeaders,
  },
  getCompetitorTariffObservations: {
    method: 'GET',
    path: '/api/pricing/competitor-tariffs/{{competitorTariffId}}/observations',
    headers: acceptJson,
  },
  reviewCompetitorTariffObservation: {
    method: 'PUT',
    path: '/api/pricing/competitor-tariffs/{{competitorTariffId}}/observations/{{observationId}}',
    headers: jsonHeaders,
  },

  browseImportRates: { method: 'GET', path: '/api/pricing/import-rates', headers: acceptJson },
  getPricingDecisionDashboard: {
    method: 'GET',
    path: '/api/pricing/import-rates/decision-dashboard',
    headers: acceptJson,
  },
  selectImportRates: {
    method: 'GET',
    path: '/api/pricing/import-rates/select',
    headers: acceptJson,
  },
  getImportRateById: {
    method: 'GET',
    path: '/api/pricing/import-rates/{{importRateId}}',
    headers: acceptJson,
  },
  createImportRate: { method: 'POST', path: '/api/pricing/import-rates', headers: jsonHeaders },
  extractImportRates: {
    method: 'POST',
    path: '/api/pricing/import-rates/extract',
    headers: acceptJson,
  },
  approveImportRates: {
    method: 'POST',
    path: '/api/pricing/import-rates/approve',
    headers: jsonHeaders,
  },
  approveImportRate: {
    method: 'POST',
    path: '/api/pricing/import-rates/{{importRateId}}/approve',
    headers: acceptJson,
  },
  assignImportRatePoe: {
    method: 'PUT',
    path: '/api/pricing/import-rates/{{importRateId}}/poe',
    headers: jsonHeaders,
  },
  reviewImportRate: {
    method: 'PUT',
    path: '/api/pricing/import-rates/{{importRateId}}/review',
    headers: jsonHeaders,
  },
  rejectImportRates: {
    method: 'POST',
    path: '/api/pricing/import-rates/reject',
    headers: jsonHeaders,
  },
  rejectImportRate: {
    method: 'POST',
    path: '/api/pricing/import-rates/{{importRateId}}/reject',
    headers: jsonHeaders,
  },
  deleteImportRates: { method: 'DELETE', path: '/api/pricing/import-rates', headers: jsonHeaders },

  browseRateTermItems: {
    method: 'GET',
    path: '/api/pricing/rate-term-items',
    headers: acceptJson,
  },
  createRateTermItem: {
    method: 'POST',
    path: '/api/pricing/rate-term-items',
    headers: jsonHeaders,
  },
  updateRateTermItem: {
    method: 'PUT',
    path: '/api/pricing/rate-term-items/{{rateTermItemId}}',
    headers: jsonHeaders,
  },
  setRateTermItemActive: {
    method: 'PATCH',
    path: '/api/pricing/rate-term-items/{{rateTermItemId}}/set-active',
    headers: jsonHeaders,
  },
  deleteRateTermItem: {
    method: 'DELETE',
    path: '/api/pricing/rate-term-items/{{rateTermItemId}}',
    headers: acceptJson,
  },
  selectRateTermItems: {
    method: 'GET',
    path: '/api/pricing/rate-term-items/select',
    headers: acceptJson,
  },
  browseCarrierFreeDayRules: { method: 'GET', path: '/api/pricing/carrier-free-day-rules', headers: acceptJson },
  resolveCarrierFreeDayRule: { method: 'GET', path: '/api/pricing/carrier-free-day-rules/resolve/{{carrierId}}', headers: acceptJson },
  createCarrierFreeDayRule: { method: 'POST', path: '/api/pricing/carrier-free-day-rules', headers: jsonHeaders },
  updateCarrierFreeDayRule: { method: 'PUT', path: '/api/pricing/carrier-free-day-rules/{{ruleId}}', headers: jsonHeaders },
  deleteCarrierFreeDayRule: { method: 'DELETE', path: '/api/pricing/carrier-free-day-rules/{{ruleId}}', headers: acceptJson },
  browseRateTermBlocks: { method: 'GET', path: '/api/pricing/rate-term-blocks', headers: acceptJson },
  resolveRateTermBlocks: { method: 'GET', path: '/api/pricing/rate-term-blocks/resolve', headers: acceptJson },
  createRateTermBlock: { method: 'POST', path: '/api/pricing/rate-term-blocks', headers: jsonHeaders },
  updateRateTermBlock: { method: 'PUT', path: '/api/pricing/rate-term-blocks/{{blockId}}', headers: jsonHeaders },
  deleteRateTermBlock: { method: 'DELETE', path: '/api/pricing/rate-term-blocks/{{blockId}}', headers: acceptJson },
  browseRates: { method: 'GET', path: '/api/pricing/rates', headers: acceptJson },
  getRateDashboard: { method: 'GET', path: '/api/pricing/rates/dashboard', headers: acceptJson },
  getUsdCrcExchangeRate: { method: 'GET', path: '/api/pricing/rates/exchange-rate/usd-crc', headers: acceptJson },
  getEurUsdExchangeRate: { method: 'GET', path: '/api/pricing/rates/exchange-rate/eur-usd', headers: acceptJson },
  getRateById: { method: 'GET', path: '/api/pricing/rates/{{rateId}}', headers: acceptJson },
  getRateReportTemplateDefinition: {
    method: 'GET',
    path: '/api/pricing/rates/report-template-definition',
    headers: acceptJson,
  },
  generateRateDocument: {
    method: 'POST',
    path: '/api/pricing/rates/{{rateId}}/documents',
    headers: jsonHeaders,
  },
  createRate: { method: 'POST', path: '/api/pricing/rates', headers: jsonHeaders },
  updateRate: { method: 'PUT', path: '/api/pricing/rates/{{rateId}}', headers: jsonHeaders },
  duplicateRate: {
    method: 'POST',
    path: '/api/pricing/rates/{{rateId}}/duplicate',
    headers: jsonHeaders,
  },
  approveRateMargin: {
    method: 'POST',
    path: '/api/pricing/rates/{{rateId}}/margin/approve',
    headers: acceptJson,
  },
  rejectRateMargin: {
    method: 'POST',
    path: '/api/pricing/rates/{{rateId}}/margin/reject',
    headers: jsonHeaders,
  },
  setRateStatus: {
    method: 'PATCH',
    path: '/api/pricing/rates/{{rateId}}/status',
    headers: jsonHeaders,
  },
  calculateMarketBenchmark: {
    method: 'POST',
    path: '/api/pricing/market-benchmark/calculate',
    headers: jsonHeaders,
  },
  diagnoseMarketCoverage: {
    method: 'POST',
    path: '/api/pricing/market-benchmark/coverage',
    headers: jsonHeaders,
  },
  getRateMarketBenchmark: {
    method: 'GET',
    path: '/api/pricing/rates/{{rateId}}/market-benchmark',
    headers: acceptJson,
  },
  calculateAutoPricing: {
    method: 'POST',
    path: '/api/pricing/rates/{{rateId}}/auto-pricing/calculate',
    headers: jsonHeaders,
  },
  recalculateAutoPricing: {
    method: 'POST',
    path: '/api/pricing/rates/{{rateId}}/auto-pricing/recalculate',
    headers: jsonHeaders,
  },
  getAutoPricing: {
    method: 'GET',
    path: '/api/pricing/rates/{{rateId}}/auto-pricing',
    headers: acceptJson,
  },
  applyAutoPricing: {
    method: 'POST',
    path: '/api/pricing/rates/{{rateId}}/auto-pricing/apply',
    headers: jsonHeaders,
  },
  overrideAutoPricing: {
    method: 'POST',
    path: '/api/pricing/rates/{{rateId}}/auto-pricing/override',
    headers: jsonHeaders,
  },
  approveAutoPricing: {
    method: 'POST',
    path: '/api/pricing/rates/{{rateId}}/auto-pricing/approve',
    headers: jsonHeaders,
  },

  deleteRates: { method: 'DELETE', path: '/api/pricing/rates', headers: jsonHeaders },
} satisfies Record<string, Endpoint>

export const DataExtractionEmailEndpoints = {
  browseEmailAccounts: {
    method: 'GET',
    path: '/api/data-extraction/email/accounts',
    headers: acceptJson,
  },
  browseEmailMessages: {
    method: 'GET',
    path: '/api/data-extraction/email/messages',
    headers: acceptJson,
  },
  getEmailMessage: {
    method: 'GET',
    path: '/api/data-extraction/email/messages/{{messageId}}',
    headers: acceptJson,
  },
  reprocessEmailMessage: {
    method: 'POST',
    path: '/api/data-extraction/email/messages/{{messageId}}/reprocess',
    headers: acceptJson,
  },
  sendEmailExtractionToPricing: {
    method: 'POST',
    path: '/api/data-extraction/email/extraction-jobs/{{jobId}}/send-to-pricing',
    headers: acceptJson,
  },
  browseEmailExtractionJobs: {
    method: 'GET',
    path: '/api/data-extraction/email/extraction-jobs',
    headers: acceptJson,
  },
} satisfies Record<string, Endpoint>

export const AiEndpoints = {
  browseConnections: { method: 'GET', path: '/api/ai/connections', headers: acceptJson },
  getConnection: {
    method: 'GET',
    path: '/api/ai/connections/{{connectionId}}',
    headers: acceptJson,
  },
  createConnection: { method: 'POST', path: '/api/ai/connections', headers: jsonHeaders },
  updateConnection: {
    method: 'PUT',
    path: '/api/ai/connections/{{connectionId}}',
    headers: jsonHeaders,
  },
  setConnectionActive: {
    method: 'PATCH',
    path: '/api/ai/connections/{{connectionId}}/active',
    headers: jsonHeaders,
  },
  testConnection: {
    method: 'POST',
    path: '/api/ai/connections/{{connectionId}}/test',
    headers: acceptJson,
  },
  discoverModels: {
    method: 'POST',
    path: '/api/ai/connections/{{connectionId}}/discover-models',
    headers: acceptJson,
  },
  deleteConnection: {
    method: 'DELETE',
    path: '/api/ai/connections/{{connectionId}}',
    headers: acceptJson,
  },

  browseModels: { method: 'GET', path: '/api/ai/models', headers: acceptJson },
  getModel: { method: 'GET', path: '/api/ai/models/{{modelId}}', headers: acceptJson },
  createModel: { method: 'POST', path: '/api/ai/models', headers: jsonHeaders },
  updateModel: { method: 'PUT', path: '/api/ai/models/{{modelId}}', headers: jsonHeaders },
  setModelActive: {
    method: 'PATCH',
    path: '/api/ai/models/{{modelId}}/active',
    headers: jsonHeaders,
  },
  deleteModel: { method: 'DELETE', path: '/api/ai/models/{{modelId}}', headers: acceptJson },

  browseProfiles: { method: 'GET', path: '/api/ai/profiles', headers: acceptJson },
  getProfile: { method: 'GET', path: '/api/ai/profiles/{{profileId}}', headers: acceptJson },
  createProfile: { method: 'POST', path: '/api/ai/profiles', headers: jsonHeaders },
  updateProfile: { method: 'PUT', path: '/api/ai/profiles/{{profileId}}', headers: jsonHeaders },
  configureProfileModels: {
    method: 'PUT',
    path: '/api/ai/profiles/{{profileId}}/models',
    headers: jsonHeaders,
  },
  setProfileActive: {
    method: 'PATCH',
    path: '/api/ai/profiles/{{profileId}}/active',
    headers: jsonHeaders,
  },
  deleteProfile: { method: 'DELETE', path: '/api/ai/profiles/{{profileId}}', headers: acceptJson },

  browsePromptTemplates: { method: 'GET', path: '/api/ai/prompt-templates', headers: acceptJson },
  getPromptTemplate: {
    method: 'GET',
    path: '/api/ai/prompt-templates/{{promptTemplateId}}',
    headers: acceptJson,
  },
  createPromptTemplate: { method: 'POST', path: '/api/ai/prompt-templates', headers: jsonHeaders },
  updatePromptTemplate: {
    method: 'PUT',
    path: '/api/ai/prompt-templates/{{promptTemplateId}}',
    headers: jsonHeaders,
  },
  setPromptTemplateActive: {
    method: 'PATCH',
    path: '/api/ai/prompt-templates/{{promptTemplateId}}/active',
    headers: jsonHeaders,
  },
  deletePromptTemplate: {
    method: 'DELETE',
    path: '/api/ai/prompt-templates/{{promptTemplateId}}',
    headers: acceptJson,
  },

  browseExecutions: { method: 'GET', path: '/api/ai/executions', headers: acceptJson },
  getExecution: { method: 'GET', path: '/api/ai/executions/{{executionId}}', headers: acceptJson },
  executeChat: { method: 'POST', path: '/api/ai/executions/chat', headers: jsonHeaders },
  executeFileChat: { method: 'POST', path: '/api/ai/executions/chat-file', headers: acceptJson },
  executeStructured: {
    method: 'POST',
    path: '/api/ai/executions/structured',
    headers: jsonHeaders,
  },
  executeEmbeddings: {
    method: 'POST',
    path: '/api/ai/executions/embeddings',
    headers: jsonHeaders,
  },
  cancelExecution: {
    method: 'POST',
    path: '/api/ai/executions/{{executionId}}/cancel',
    headers: jsonHeaders,
  },
} satisfies Record<string, Endpoint>


export const AgentEndpoints = {
  agentHealth: { method: 'GET', path: '/api/health/agent', headers: acceptJson },
  browseProviders: { method: 'GET', path: '/api/agents/providers', headers: acceptJson },
  getProvider: { method: 'GET', path: '/api/agents/providers/{{providerId}}', headers: acceptJson },
  createProvider: { method: 'POST', path: '/api/agents/providers', headers: jsonHeaders },
  updateProvider: { method: 'PUT', path: '/api/agents/providers/{{providerId}}', headers: jsonHeaders },
  setProviderActive: {
    method: 'PATCH',
    path: '/api/agents/providers/{{providerId}}/active',
    headers: jsonHeaders,
  },

  browseDefinitions: { method: 'GET', path: '/api/agents/definitions', headers: acceptJson },
  getDefinition: { method: 'GET', path: '/api/agents/definitions/{{definitionId}}', headers: acceptJson },
  createDefinition: { method: 'POST', path: '/api/agents/definitions', headers: jsonHeaders },
  updateDefinition: { method: 'PUT', path: '/api/agents/definitions/{{definitionId}}', headers: jsonHeaders },
  setDefinitionActive: {
    method: 'PATCH',
    path: '/api/agents/definitions/{{definitionId}}/active',
    headers: jsonHeaders,
  },

  browseCredentials: { method: 'GET', path: '/api/agents/credentials', headers: acceptJson },
  getCredential: { method: 'GET', path: '/api/agents/credentials/{{credentialId}}', headers: acceptJson },
  createCredential: { method: 'POST', path: '/api/agents/credentials', headers: jsonHeaders },
  updateCredential: { method: 'PUT', path: '/api/agents/credentials/{{credentialId}}', headers: jsonHeaders },
  setCredentialActive: {
    method: 'PATCH',
    path: '/api/agents/credentials/{{credentialId}}/active',
    headers: jsonHeaders,
  },
  verifyCredential: {
    method: 'POST',
    path: '/api/agents/credentials/{{credentialId}}/verify',
    headers: acceptJson,
  },

  browseExtractionProfiles: {
    method: 'GET',
    path: '/api/agents/extraction-profiles',
    headers: acceptJson,
  },
  getExtractionProfile: {
    method: 'GET',
    path: '/api/agents/extraction-profiles/{{profileId}}',
    headers: acceptJson,
  },
  createExtractionProfile: {
    method: 'POST',
    path: '/api/agents/extraction-profiles',
    headers: jsonHeaders,
  },
  updateExtractionProfile: {
    method: 'PUT',
    path: '/api/agents/extraction-profiles/{{profileId}}',
    headers: jsonHeaders,
  },
  setExtractionProfileActive: {
    method: 'PATCH',
    path: '/api/agents/extraction-profiles/{{profileId}}/active',
    headers: jsonHeaders,
  },
  deleteExtractionProfile: {
    method: 'DELETE',
    path: '/api/agents/extraction-profiles/{{profileId}}',
    headers: acceptJson,
  },

  browseExtractionRoutes: {
    method: 'GET',
    path: '/api/agents/extraction-profiles/{{profileId}}/routes',
    headers: acceptJson,
  },
  createExtractionRoute: {
    method: 'POST',
    path: '/api/agents/extraction-profiles/{{profileId}}/routes',
    headers: jsonHeaders,
  },
  updateExtractionRoute: {
    method: 'PUT',
    path: '/api/agents/extraction-profiles/{{profileId}}/routes/{{routeId}}',
    headers: jsonHeaders,
  },
  deleteExtractionRoute: {
    method: 'DELETE',
    path: '/api/agents/extraction-profiles/{{profileId}}/routes/{{routeId}}',
    headers: acceptJson,
  },

  browseExtractionEquipment: {
    method: 'GET',
    path: '/api/agents/extraction-profiles/{{profileId}}/equipment',
    headers: acceptJson,
  },
  createExtractionEquipment: {
    method: 'POST',
    path: '/api/agents/extraction-profiles/{{profileId}}/equipment',
    headers: jsonHeaders,
  },
  updateExtractionEquipment: {
    method: 'PUT',
    path: '/api/agents/extraction-profiles/{{profileId}}/equipment/{{equipmentId}}',
    headers: jsonHeaders,
  },
  deleteExtractionEquipment: {
    method: 'DELETE',
    path: '/api/agents/extraction-profiles/{{profileId}}/equipment/{{equipmentId}}',
    headers: acceptJson,
  },

  browseEndpointCaptures: {
    method: 'GET',
    path: '/api/agents/extraction-profiles/{{profileId}}/captures',
    headers: acceptJson,
  },
  createEndpointCapture: {
    method: 'POST',
    path: '/api/agents/extraction-profiles/{{profileId}}/captures',
    headers: jsonHeaders,
  },
  updateEndpointCapture: {
    method: 'PUT',
    path: '/api/agents/extraction-profiles/{{profileId}}/captures/{{captureId}}',
    headers: jsonHeaders,
  },
  deleteEndpointCapture: {
    method: 'DELETE',
    path: '/api/agents/extraction-profiles/{{profileId}}/captures/{{captureId}}',
    headers: acceptJson,
  },
  testEndpointCapture: {
    method: 'POST',
    path: '/api/agents/extraction-profiles/{{profileId}}/captures/{{captureId}}/test',
    headers: jsonHeaders,
  },

  browseExtractionFields: {
    method: 'GET',
    path: '/api/agents/extraction-profiles/{{profileId}}/fields',
    headers: acceptJson,
  },
  createExtractionField: {
    method: 'POST',
    path: '/api/agents/extraction-profiles/{{profileId}}/fields',
    headers: jsonHeaders,
  },
  updateExtractionField: {
    method: 'PUT',
    path: '/api/agents/extraction-profiles/{{profileId}}/fields/{{fieldId}}',
    headers: jsonHeaders,
  },
  deleteExtractionField: {
    method: 'DELETE',
    path: '/api/agents/extraction-profiles/{{profileId}}/fields/{{fieldId}}',
    headers: acceptJson,
  },

  previewExtractionPrompt: {
    method: 'POST',
    path: '/api/agents/extraction-profiles/{{profileId}}/prompt-preview',
    headers: jsonHeaders,
  },

  acknowledgeMaerskAlert: {
    method: 'POST',
    path: '/api/agents/maersk/alerts/{{alertId}}/acknowledge',
    headers: acceptJson,
  },
  getMaerskProfileHealth: {
    method: 'GET',
    path: '/api/agents/maersk/profiles/{{profileId}}/health',
    headers: acceptJson,
  },
  getMaerskWaitingExecutions: {
    method: 'GET',
    path: '/api/agents/maersk/executions/waiting',
    headers: acceptJson,
  },
  resumeMaerskExecution: {
    method: 'POST',
    path: '/api/agents/maersk/executions/{{executionId}}/resume',
    headers: jsonHeaders,
  },
  getMaerskOperations: {
    method: 'GET',
    path: '/api/agents/maersk/operations',
    headers: acceptJson,
  },
  getMaerskCircuit: {
    method: 'GET',
    path: '/api/agents/maersk-circuit/{{providerId}}',
    headers: acceptJson,
  },
  resetMaerskCircuit: {
    method: 'POST',
    path: '/api/agents/maersk-circuit/{{providerId}}/reset',
    headers: jsonHeaders,
  },
  verifyOriginalMaerskSession: {
    method: 'POST',
    path: '/api/agents/maersk-circuit/{{providerId}}/verify-session',
    headers: jsonHeaders,
  },
  browseBrowserProfiles: { method: 'GET', path: '/api/agents/browser-profiles', headers: acceptJson },
  getBrowserProfile: { method: 'GET', path: '/api/agents/browser-profiles/{{profileId}}', headers: acceptJson },
  createBrowserProfile: { method: 'POST', path: '/api/agents/browser-profiles', headers: jsonHeaders },
  authenticateBrowserProfile: {
    method: 'POST',
    path: '/api/agents/browser-profiles/{{profileId}}/authenticate',
    headers: acceptJson,
  },
  repairBrowserProfileSession: {
    method: 'POST',
    path: '/api/agents/browser-profiles/{{profileId}}/repair-session',
    headers: acceptJson,
  },

  browseSchedules: { method: 'GET', path: '/api/agents/schedules', headers: acceptJson },
  getSchedule: { method: 'GET', path: '/api/agents/schedules/{{scheduleId}}', headers: acceptJson },
  createSchedule: { method: 'POST', path: '/api/agents/schedules', headers: jsonHeaders },
  updateSchedule: { method: 'PUT', path: '/api/agents/schedules/{{scheduleId}}', headers: jsonHeaders },
  setScheduleActive: {
    method: 'PATCH',
    path: '/api/agents/schedules/{{scheduleId}}/active',
    headers: jsonHeaders,
  },
  runSchedule: {
    method: 'POST',
    path: '/api/agents/schedules/{{scheduleId}}/run',
    headers: acceptJson,
  },

  browseAgentExecutions: { method: 'GET', path: '/api/agents/executions', headers: acceptJson },
  getAgentExecution: {
    method: 'GET',
    path: '/api/agents/executions/{{executionId}}',
    headers: acceptJson,
  },
  getAgentExecutionPrompt: {
    method: 'GET',
    path: '/api/agents/executions/{{executionId}}/prompt',
    headers: acceptJson,
  },
  getAgentExecutionResult: {
    method: 'GET',
    path: '/api/agents/executions/{{executionId}}/result',
    headers: acceptJson,
  },
  createAgentExecution: { method: 'POST', path: '/api/agents/executions', headers: jsonHeaders },
  cancelAgentExecution: {
    method: 'POST',
    path: '/api/agents/executions/{{executionId}}/cancel',
    headers: acceptJson,
  },
} satisfies Record<string, Endpoint>

export const ReportsEndpoints = {
  browseTemplates: { method: 'GET', path: '/api/reports/templates', headers: acceptJson },
  getTemplate: {
    method: 'GET',
    path: '/api/reports/templates/{{templateId}}',
    headers: acceptJson,
  },
  createTemplate: { method: 'POST', path: '/api/reports/templates', headers: jsonHeaders },
  updateTemplate: {
    method: 'PUT',
    path: '/api/reports/templates/{{templateId}}',
    headers: jsonHeaders,
  },
  deleteTemplate: {
    method: 'DELETE',
    path: '/api/reports/templates/{{templateId}}',
    headers: acceptJson,
  },
  previewTemplate: {
    method: 'GET',
    path: '/api/reports/templates/{{templateId}}/preview.pdf',
    headers: { Accept: 'application/pdf' },
  },
  generateReport: {
    method: 'POST',
    path: '/api/reports/templates/{{templateId}}/generate',
    headers: jsonHeaders,
  },
} satisfies Record<string, Endpoint>

export const NotificationsEndpoints = {
  browseNotificationMessages: {
    method: 'GET',
    path: '/api/notifications/messages',
    headers: acceptJson,
  },
  getNotificationMessage: {
    method: 'GET',
    path: '/api/notifications/messages/{{notificationId}}',
    headers: acceptJson,
  },
  createNotificationMessage: {
    method: 'POST',
    path: '/api/notifications/messages',
    headers: jsonHeaders,
  },
  sendAccessCredentialsEmail: {
    method: 'POST',
    path: '/api/notifications/messages/access-credentials',
    headers: jsonHeaders,
  },
  cancelNotificationMessage: {
    method: 'POST',
    path: '/api/notifications/messages/{{notificationId}}/cancel',
    headers: acceptJson,
  },
  notificationHistoryByEntity: {
    method: 'GET',
    path: '/api/notifications/messages/history/entity',
    headers: acceptJson,
  },
  notificationHistoryByRecipient: {
    method: 'GET',
    path: '/api/notifications/messages/history/recipient',
    headers: acceptJson,
  },
  browseNotificationTemplates: {
    method: 'GET',
    path: '/api/notifications/templates',
    headers: acceptJson,
  },
  getNotificationTemplate: {
    method: 'GET',
    path: '/api/notifications/templates/{{templateId}}',
    headers: acceptJson,
  },
  createNotificationTemplate: {
    method: 'POST',
    path: '/api/notifications/templates',
    headers: jsonHeaders,
  },
  updateNotificationTemplate: {
    method: 'PUT',
    path: '/api/notifications/templates/{{templateId}}',
    headers: jsonHeaders,
  },
  setNotificationTemplateActive: {
    method: 'PATCH',
    path: '/api/notifications/templates/{{templateId}}/active',
    headers: jsonHeaders,
  },
  deleteNotificationTemplate: {
    method: 'DELETE',
    path: '/api/notifications/templates/{{templateId}}',
    headers: acceptJson,
  },
} satisfies Record<string, Endpoint>

export const Endpoints = {
  ...AuthEndpoints,
  ...ClientBrandingEndpoints,
  ...UserEndpoints,
  ...RoleEndpoints,
  ...ScopeEndpoints,
  ...SessionEndpoints,
  ...CatalogGroupEndpoints,
  ...CatalogItemEndpoints,
  ...AuditLogsEndpoints,
  ...ScrapingEndpoints,
  ...PricingEndpoints,
  ...DataExtractionEmailEndpoints,
  ...AiEndpoints,
  ...AgentEndpoints,
  ...ReportsEndpoints,
  ...NotificationsEndpoints,
} satisfies Record<string, Endpoint>
