export const DYNAMICS_ADMIN_ENDPOINT_SCOPES = ["dhole.dynamics.connections.view","dhole.dynamics.connections.upsert","dhole.dynamics.connections.rotate-secret","dhole.dynamics.connections.test","dhole.dynamics.console.view-overview","dhole.dynamics.console.view-jobs","dhole.dynamics.console.view-audit","dhole.dynamics.console.view-observations","dhole.dynamics.console.view-schedules","dhole.dynamics.console.view-diagnostics","dhole.dynamics.clients.view","dhole.dynamics.clients.register","dhole.dynamics.grants.view","dhole.dynamics.grants.upsert","dhole.dynamics.records.search","dhole.dynamics.records.view-detail","dhole.dynamics.records.create","dhole.dynamics.records.edit","dhole.dynamics.records.delete","dhole.dynamics.event-automations.view","dhole.dynamics.event-automations.upsert","dhole.dynamics.event-automations.view-pricing-fields"] as const

// Return a scope only for the endpoints migrated in batch 54. Other paths keep their own legacy policies.
export function dynamicsAdminEndpointScope(path: string, method = 'GET'): string | undefined {
  const route = path.replace(/^\/api\/dynamics-admin\//, '').split('?')[0] ?? ''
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
