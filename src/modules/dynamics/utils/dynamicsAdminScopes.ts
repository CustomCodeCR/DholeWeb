export const DYNAMICS_ADMIN_ENDPOINT_SCOPES = ["dhole.dynamics.connections.view","dhole.dynamics.connections.upsert","dhole.dynamics.connections.rotate-secret","dhole.dynamics.connections.test","dhole.dynamics.console.view-overview","dhole.dynamics.console.view-jobs","dhole.dynamics.console.view-audit","dhole.dynamics.console.view-observations","dhole.dynamics.console.view-schedules","dhole.dynamics.console.view-diagnostics","dhole.dynamics.clients.view","dhole.dynamics.clients.register","dhole.dynamics.grants.view","dhole.dynamics.grants.upsert","dhole.dynamics.records.search","dhole.dynamics.records.view-detail","dhole.dynamics.records.create","dhole.dynamics.records.edit","dhole.dynamics.records.delete","dhole.dynamics.event-automations.view","dhole.dynamics.event-automations.upsert","dhole.dynamics.event-automations.view-pricing-fields","dhole.dynamics.metadata.view","dhole.dynamics.metadata.view-diff","dhole.dynamics.metadata.view-policies","dhole.dynamics.metadata.refresh","dhole.dynamics.metadata.view-choices","dhole.dynamics.metadata.refresh-alternate-keys","dhole.dynamics.metadata.create-alternate-key","dhole.dynamics.metadata.set-entity-enabled","dhole.dynamics.metadata.edit-field-policy","dhole.dynamics.metadata.bulk-enable-fields","dhole.dynamics.metadata.prepare-quote-integration","dhole.dynamics.metadata.view-schedule","dhole.dynamics.metadata.edit-schedule","dhole.dynamics.templates.view","dhole.dynamics.templates.view-detail","dhole.dynamics.templates.create-version","dhole.dynamics.templates.preview-version","dhole.dynamics.templates.activate","dhole.dynamics.templates.export","dhole.dynamics.templates.import","dhole.dynamics.references.view","dhole.dynamics.references.upsert","dhole.dynamics.allowed-actions.view","dhole.dynamics.allowed-actions.upsert","dhole.dynamics.allowed-actions.set-enabled","dhole.dynamics.jobs.view","dhole.dynamics.jobs.view-detail","dhole.dynamics.jobs.view-realtime","dhole.dynamics.sync.view","dhole.dynamics.sync.view-checkpoints","dhole.dynamics.jobs.view-stats","dhole.dynamics.job-alerts.view","dhole.dynamics.jobs.enqueue","dhole.dynamics.jobs.replay","dhole.dynamics.sync.edit","dhole.dynamics.job-retention.edit","dhole.dynamics.job-alerts.acknowledge","dhole.dynamics.job-retention.view","dhole.dynamics.job-audit.export","dhole.dynamics.saved-queries.view","dhole.dynamics.saved-queries.upsert","dhole.dynamics.saved-queries.set-enabled","dhole.dynamics.integration-keys.view","dhole.dynamics.integration-keys.create","dhole.dynamics.integration-keys.edit-access","dhole.dynamics.integration-keys.revoke","dhole.dynamics.crud-keys.view","dhole.dynamics.crud-keys.create","dhole.dynamics.crud-keys.rebind","dhole.dynamics.crud-keys.revoke","dhole.dynamics.legacy-migration.view-inventory","dhole.dynamics.legacy-migration.view-preview","dhole.dynamics.legacy-migration.view-history","dhole.dynamics.legacy-migration.import","dhole.dynamics.delete-policies.view","dhole.dynamics.delete-policies.edit","dhole.dynamics.write-operations.view","dhole.dynamics.write-operations.reconcile","dhole.dynamics.quotes.reconcile","dhole.dynamics.quote-total-grants.create","dhole.dynamics.quote-sync-ledger.view","dhole.dynamics.quote-sync-ledger.link-legacy"] as const

const granularDynamicsRoutes: ReadonlyArray<readonly [string, RegExp, string]> = [
  ['GET', /^connections\/[^\/]+\/delete-policies\/[^\/]+\/?$/, 'dhole.dynamics.delete-policies.view'],
  ['PUT', /^connections\/[^\/]+\/delete-policies\/[^\/]+\/?$/, 'dhole.dynamics.delete-policies.edit'],
  ['GET', /^connections\/[^\/]+\/write-operations\/[^\/]+\/?$/, 'dhole.dynamics.write-operations.view'],
  ['POST', /^connections\/[^\/]+\/write-operations\/[^\/]+\/reconcile\/?$/, 'dhole.dynamics.write-operations.reconcile'],
  ['POST', /^connections\/[^\/]+\/dhole\/quotes\/[^\/]+\/reconcile\/?$/, 'dhole.dynamics.quotes.reconcile'],
  ['POST', /^connections\/[^\/]+\/quote-total-grants\/[^\/]+\/?$/, 'dhole.dynamics.quote-total-grants.create'],
  ['GET', /^connections\/[^\/]+\/quote-sync-ledger\/[^\/]+\/[^\/]+\/?$/, 'dhole.dynamics.quote-sync-ledger.view'],
  ['POST', /^connections\/[^\/]+\/quote-sync-ledger\/[^\/]+\/[^\/]+\/link-legacy\/?$/, 'dhole.dynamics.quote-sync-ledger.link-legacy'],
  ['GET', /^connections\/[^\/]+\/saved-queries\/?$/, 'dhole.dynamics.saved-queries.view'],
  ['POST', /^connections\/[^\/]+\/saved-queries\/?$/, 'dhole.dynamics.saved-queries.upsert'],
  ['PUT', /^connections\/[^\/]+\/saved-queries\/[^\/]+\/enabled\/?$/, 'dhole.dynamics.saved-queries.set-enabled'],
  ['GET', /^connections\/[^\/]+\/integration-keys\/?$/, 'dhole.dynamics.integration-keys.view'],
  ['POST', /^connections\/[^\/]+\/integration-keys\/?$/, 'dhole.dynamics.integration-keys.create'],
  ['PUT', /^connections\/[^\/]+\/integration-keys\/[^\/]+\/access\/?$/, 'dhole.dynamics.integration-keys.edit-access'],
  ['DELETE', /^connections\/[^\/]+\/integration-keys\/[^\/]+\/?$/, 'dhole.dynamics.integration-keys.revoke'],
  ['GET', /^connections\/[^\/]+\/crud-keys\/?$/, 'dhole.dynamics.crud-keys.view'],
  ['POST', /^connections\/[^\/]+\/crud-keys\/?$/, 'dhole.dynamics.crud-keys.create'],
  ['PUT', /^connections\/[^\/]+\/crud-keys\/[^\/]+\/rebind\/?$/, 'dhole.dynamics.crud-keys.rebind'],
  ['DELETE', /^connections\/[^\/]+\/crud-keys\/[^\/]+\/?$/, 'dhole.dynamics.crud-keys.revoke'],
  ['GET', /^connections\/[^\/]+\/legacy-migration\/inventory\/?$/, 'dhole.dynamics.legacy-migration.view-inventory'],
  ['GET', /^connections\/[^\/]+\/legacy-migration\/preview\/?$/, 'dhole.dynamics.legacy-migration.view-preview'],
  ['GET', /^connections\/[^\/]+\/legacy-migration\/history\/?$/, 'dhole.dynamics.legacy-migration.view-history'],
  ['POST', /^connections\/[^\/]+\/legacy-migration\/import\/?$/, 'dhole.dynamics.legacy-migration.import'],
  ['GET', /^connections\/[^\/]+\/metadata\/?$/, 'dhole.dynamics.metadata.view'],
  ['GET', /^connections\/[^\/]+\/metadata\/diff\/?$/, 'dhole.dynamics.metadata.view-diff'],
  ['GET', /^connections\/[^\/]+\/metadata\/policies\/?$/, 'dhole.dynamics.metadata.view-policies'],
  ['POST', /^connections\/[^\/]+\/metadata\/refresh\/?$/, 'dhole.dynamics.metadata.refresh'],
  ['POST', /^connections\/[^\/]+\/metadata\/entities\/[^\/]+\/choices\/?$/, 'dhole.dynamics.metadata.view-choices'],
  ['POST', /^connections\/[^\/]+\/metadata\/entities\/[^\/]+\/alternate-keys\/refresh\/?$/, 'dhole.dynamics.metadata.refresh-alternate-keys'],
  ['POST', /^connections\/[^\/]+\/metadata\/entities\/[^\/]+\/alternate-keys\/?$/, 'dhole.dynamics.metadata.create-alternate-key'],
  ['PUT', /^connections\/[^\/]+\/metadata\/entities\/[^\/]+\/enabled\/?$/, 'dhole.dynamics.metadata.set-entity-enabled'],
  ['PUT', /^connections\/[^\/]+\/metadata\/entities\/[^\/]+\/fields\/[^\/]+\/policy\/?$/, 'dhole.dynamics.metadata.edit-field-policy'],
  ['PUT', /^connections\/[^\/]+\/metadata\/entities\/[^\/]+\/fields\/bulk-enable\/?$/, 'dhole.dynamics.metadata.bulk-enable-fields'],
  ['POST', /^connections\/[^\/]+\/metadata\/quote-integration\/prepare\/?$/, 'dhole.dynamics.metadata.prepare-quote-integration'],
  ['GET', /^connections\/[^\/]+\/metadata\/schedule\/?$/, 'dhole.dynamics.metadata.view-schedule'],
  ['PUT', /^connections\/[^\/]+\/metadata\/schedule\/?$/, 'dhole.dynamics.metadata.edit-schedule'],
  ['GET', /^connections\/[^\/]+\/templates\/?$/, 'dhole.dynamics.templates.view'],
  ['GET', /^connections\/[^\/]+\/templates\/[^\/]+\/?$/, 'dhole.dynamics.templates.view-detail'],
  ['POST', /^connections\/[^\/]+\/templates\/[^\/]+\/versions\/?$/, 'dhole.dynamics.templates.create-version'],
  ['POST', /^connections\/[^\/]+\/templates\/[^\/]+\/versions\/[^\/]+\/preview\/?$/, 'dhole.dynamics.templates.preview-version'],
  ['PUT', /^connections\/[^\/]+\/templates\/[^\/]+\/active\/?$/, 'dhole.dynamics.templates.activate'],
  ['GET', /^connections\/[^\/]+\/templates\/[^\/]+\/export\/?$/, 'dhole.dynamics.templates.export'],
  ['POST', /^connections\/[^\/]+\/templates\/import\/?$/, 'dhole.dynamics.templates.import'],
  ['GET', /^connections\/[^\/]+\/references\/[^\/]+\/[^\/]+\/[^\/]+\/?$/, 'dhole.dynamics.references.view'],
  ['PUT', /^connections\/[^\/]+\/references\/?$/, 'dhole.dynamics.references.upsert'],
  ['GET', /^connections\/[^\/]+\/allowed-actions\/?$/, 'dhole.dynamics.allowed-actions.view'],
  ['POST', /^connections\/[^\/]+\/allowed-actions\/?$/, 'dhole.dynamics.allowed-actions.upsert'],
  ['PUT', /^connections\/[^\/]+\/allowed-actions\/[^\/]+\/[^\/]+\/enabled\/?$/, 'dhole.dynamics.allowed-actions.set-enabled'],
  ['GET', /^operations\/jobs\/?$/, 'dhole.dynamics.jobs.view'],
  ['GET', /^operations\/jobs\/[^\/]+\/?$/, 'dhole.dynamics.jobs.view-detail'],
  ['GET', /^operations\/realtime\/jobs\/[^\/]+\/?$/, 'dhole.dynamics.jobs.view-realtime'],
  ['GET', /^operations\/sync\/[^\/]+\/?$/, 'dhole.dynamics.sync.view'],
  ['GET', /^operations\/sync\/[^\/]+\/checkpoints\/?$/, 'dhole.dynamics.sync.view-checkpoints'],
  ['GET', /^operations\/stats\/?$/, 'dhole.dynamics.jobs.view-stats'],
  ['GET', /^operations\/alerts\/?$/, 'dhole.dynamics.job-alerts.view'],
  ['POST', /^operations\/jobs\/[^\/]+\/?$/, 'dhole.dynamics.jobs.enqueue'],
  ['POST', /^operations\/jobs\/[^\/]+\/[^\/]+\/replay\/?$/, 'dhole.dynamics.jobs.replay'],
  ['PUT', /^operations\/sync\/[^\/]+\/?$/, 'dhole.dynamics.sync.edit'],
  ['PUT', /^operations\/retention\/?$/, 'dhole.dynamics.job-retention.edit'],
  ['POST', /^operations\/alerts\/[^\/]+\/ack\/?$/, 'dhole.dynamics.job-alerts.acknowledge'],
  ['GET', /^operations\/retention\/?$/, 'dhole.dynamics.job-retention.view'],
  ['GET', /^operations\/audit\/export\/?$/, 'dhole.dynamics.job-audit.export'],
]

// Routes not migrated yet keep their existing policies.
export function dynamicsAdminEndpointScope(path: string, method = 'GET'): string | undefined {
  const route = path.replace(/^\/api\/dynamics-admin\//, '').split('?')[0] ?? ''
  const granular = granularDynamicsRoutes.find(([verb, pattern]) => verb === method.toUpperCase() && pattern.test(route))
  if (granular) return granular[2]
  let action: string | undefined
  if (route === 'connections') action = method === 'GET' ? 'connections.view' : method === 'POST' ? 'connections.upsert' : undefined
  else if (/^connections\/[^/]+\/secret$/.test(route) && method === 'PUT') action = 'connections.rotate-secret'
  else if (/^connections\/[^/]+\/test$/.test(route) && method === 'POST') action = 'connections.test'
  else if (route === 'clients') action = method === 'GET' ? 'clients.view' : method === 'POST' ? 'clients.register' : undefined
  else if (route === 'grants') action = method === 'GET' ? 'grants.view' : method === 'POST' ? 'grants.upsert' : undefined
  else if (/^console\/(overview|jobs|audit|observations|schedules|diagnostics)$/.test(route) && method === 'GET') action = 'console.view-' + route.split('/')[1]
  else if (/^console\/records\/[^/]+\/search$/.test(route) && method === 'POST') action = 'records.search'
  else if (/^console\/records\/[^/]+\/[^/]+$/.test(route)) action = ({ GET: 'records.view-detail', PATCH: 'records.edit', DELETE: 'records.delete' } as Record<string,string>)[method]
  else if (/^console\/records\/[^/]+$/.test(route) && method === 'POST') action = 'records.create'
  else if (/^connections\/[^/]+\/event-automations$/.test(route)) action = method === 'GET' ? 'event-automations.view' : method === 'POST' ? 'event-automations.upsert' : undefined
  else if (/^connections\/[^/]+\/event-automations\/pricing-fields$/.test(route) && method === 'GET') action = 'event-automations.view-pricing-fields'
  return action ? 'dhole.dynamics.' + action : undefined
}
