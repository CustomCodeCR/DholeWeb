export interface ServiceMonitorDefinition extends Record<string, unknown> {
  key: string
  name: string
  description: string
  nameKey?: string
  descriptionKey?: string
  url: string
  critical: boolean
}

export interface ServiceMonitorResult extends ServiceMonitorDefinition {
  status: 'online' | 'offline' | 'unknown'
  statusCode?: number | null
  latencyMs?: number | null
  version: string | null
  versionSource: 'runtime' | 'registered' | 'unavailable'
  checkedAt: string
  verification?: 'http' | 'process' | 'health'
  reason?: string
  incidentActive?: boolean
  evidence?: string[]
  errorMessage?: string | null
}

export interface MonitoringIncident extends Record<string, unknown> {
  id: string
  key: string
  status: 'online' | 'offline'
  at: string
  reason?: string
}
export interface MonitoringSnapshot {
  schemaVersion: number
  checkedAt: string
  environment: string
  checks: Record<string, {
    status: ServiceMonitorResult['status']
    verification: 'http' | 'process' | 'health'
    reason?: string
    statusCode?: number | null
    latencyMs?: number | null
    version?: string | null
    checkedAt: string
    incidentActive?: boolean
    evidence?: string[]
    target?: string
  }>
  incidents: MonitoringIncident[]
  notificationConfigured: boolean
  subscriptionAvailable?: boolean
  pendingNotifications: number
}
