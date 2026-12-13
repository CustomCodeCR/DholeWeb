import type { ServiceMonitorDefinition, ServiceMonitorResult, MonitoringSnapshot } from '@/core/interfaces/monitoring'
import { ApiError } from '@/core/api/apiErrorHandler'
import { callEndpoint } from '@/core/api/callEndpoint'
import { resolveGatewayBaseUrl } from '@/core/api/sameOriginGateway'
import { normalizeServiceVersion, readHealthVersion, readReleaseVersions } from './monitoringVersions'

const gatewayUrl = resolveGatewayBaseUrl(import.meta.env.VITE_API_URL as string | undefined)

function buildGatewayHealthUrl(service: string) {
  const path = `/api/health/${encodeURIComponent(service)}`
  return gatewayUrl ? `${gatewayUrl}${path}` : path
}

const apiAndCourierMonitors: ServiceMonitorDefinition[] = [
  {
    key: 'courier',
    name: 'Galago Courier Service',
    nameKey: 'monitoring.services.courier.name',
    descriptionKey: 'monitoring.services.courier.description',
    description: 'Galago · API de casilleros y operaciones de courier.',
    url: buildGatewayHealthUrl('courier'),
    critical: true,
  },
  {
    key: 'courier-workers',
    name: 'Galago Courier Workers',
    nameKey: 'monitoring.services.courierWorkers.name',
    descriptionKey: 'monitoring.services.courierWorkers.description',
    description: 'Galago · Procesamiento de eventos y publicación Outbox.',
    url: buildGatewayHealthUrl('courier-workers'),
    critical: true,
  },
  {
    key: 'galago-web',
    name: 'Galago Web (Dhole Courier)',
    nameKey: 'monitoring.services.galagoWeb.name',
    descriptionKey: 'monitoring.services.galagoWeb.description',
    description: 'Galago · Disponibilidad y versión de la aplicación web.',
    url: buildGatewayHealthUrl('galago-web'),
    critical: true,
  },
  {
    key: 'gateway',
    name: 'API Gateway',
    description: 'Entrada principal para el frontend y los servicios.',
    url: buildGatewayHealthUrl('gateway'),
    critical: true,
  },
  {
    key: 'auth',
    name: 'Auth Service',
    description: 'Usuarios, roles, permisos y sesiones.',
    url: buildGatewayHealthUrl('auth'),
    critical: true,
  },
  {
    key: 'crm',
    name: 'CRM Service',
    description: 'Gestión de clientes, contactos, oportunidades y registros comerciales.',
    url: buildGatewayHealthUrl('crm'),
    critical: true,
  },
  {
    key: 'operations',
    name: 'Operations Service',
    description: 'Expedientes operativos, pool de equipos, asignaciones y documentos.',
    url: buildGatewayHealthUrl('operations'),
    critical: true,
  },
  {
    key: 'integrations',
    name: 'Dhole Integrations Service',
    description: 'Recepción de webhooks e integraciones de navieras.',
    url: buildGatewayHealthUrl('integrations'),
    critical: true,
  },
  {
    key: 'analytics',
    name: 'Analytics Service',
    nameKey: 'monitoring.services.analytics.name',
    description: 'Catálogo analítico, proyecciones y motor de fórmulas.',
    descriptionKey: 'monitoring.services.analytics.description',
    url: buildGatewayHealthUrl('analytics'),
    critical: true,
  },
  {
    key: 'config',
    name: 'Config Service',
    description: 'Catálogos y configuración operacional.',
    url: buildGatewayHealthUrl('config'),
    critical: true,
  },
  {
    key: 'auditlogs',
    name: 'Audit Logs Service',
    description: 'Auditoría y trazabilidad del ecosistema.',
    url: buildGatewayHealthUrl('auditlogs'),
    critical: true,
  },
  {
    key: 'pricing',
    name: 'Pricing Service',
    description: 'Tarifas FCL, importaciones y decisiones tarifarias.',
    url: buildGatewayHealthUrl('pricing'),
    critical: true,
  },
  {
    key: 'dataExtraction',
    name: 'Data Extraction',
    nameKey: 'monitoring.services.dataExtraction.name',
    description: 'Extracción interna de tarifarios.',
    descriptionKey: 'monitoring.services.dataExtraction.description',
    url: buildGatewayHealthUrl('data-extraction'),
    critical: true,
  },
  {
    key: 'ai',
    name: 'AI Service',
    nameKey: 'monitoring.services.ai.name',
    description: 'Modelos, perfiles, conexiones y ejecuciones de inteligencia artificial.',
    descriptionKey: 'monitoring.services.ai.description',
    url: buildGatewayHealthUrl('ai'),
    critical: true,
  },
  {
    key: 'agent',
    name: 'Dhole Agent Service',
    nameKey: 'monitoring.services.agent.name',
    description: 'Automatización de navieras, sesiones web, programaciones y ejecuciones.',
    descriptionKey: 'monitoring.services.agent.description',
    url: buildGatewayHealthUrl('agent'),
    critical: true,
  },
  {
    key: 'hermes',
    name: 'Hermes Agent',
    nameKey: 'monitoring.services.hermes.name',
    description: 'Motor de automatización web utilizado por Dhole Agent.',
    descriptionKey: 'monitoring.services.hermes.description',
    url: buildGatewayHealthUrl('hermes'),
    critical: false,
  },
  {
    key: 'dynamics-connector',
    name: 'Dynamics 365 Connector',
    description: 'Integración con Microsoft Dataverse, API administrativa y operaciones de Dynamics.',
    url: buildGatewayHealthUrl('dynamics-connector'),
    critical: true,
  },
  {
    key: 'reports',
    name: 'Reports Service',
    nameKey: 'monitoring.services.reports.name',
    description: 'Plantillas y generación de reportes PDF, XLSX y CSV.',
    descriptionKey: 'monitoring.services.reports.description',
    url: buildGatewayHealthUrl('reports'),
    critical: true,
  },
  {
    key: 'notifications',
    name: 'Notifications Service',
    nameKey: 'monitoring.services.notifications.name',
    description: 'Notificaciones internas, correo, programación, reintentos y plantillas.',
    descriptionKey: 'monitoring.services.notifications.description',
    url: buildGatewayHealthUrl('notifications'),
    critical: true,
  },
  {
    key: 'storage',
    name: 'Storage Service',
    nameKey: 'monitoring.services.storage.name',
    description: 'Archivos importados, correos, adjuntos y versiones.',
    descriptionKey: 'monitoring.services.storage.description',
    url: buildGatewayHealthUrl('storage'),
    critical: true,
  },
  {
    key: 'content',
    name: 'Content Service',
    nameKey: 'monitoring.services.content.name',
    descriptionKey: 'monitoring.services.content.description',
    description: 'Administración y generación de firmas corporativas.',
    url: buildGatewayHealthUrl('content'),
    critical: true,
  },
]

const workerKeys = ['auth', 'crm', 'operations', 'analytics', 'config', 'auditlogs', 'pricing',
  'dataExtraction', 'ai', 'agent', 'dynamics-connector', 'reports', 'notifications', 'storage', 'content', 'integrations'] as const
export function monitorKind(key: string): 'api' | 'worker' | 'web' {
  return key.endsWith('-workers') ? 'worker' : key === 'web' || key.endsWith('-web') ? 'web' : 'api'
}
export function monitorEcosystem(key: string): 'dhole' | 'galago' {
  return ['courier', 'courier-workers', 'galago-web'].includes(key) ? 'galago' : 'dhole'
}
const observedOnly = (key: string) => monitorKind(key) === 'worker' && key !== 'courier-workers'
export const serviceMonitors: ServiceMonitorDefinition[] = [
  ...apiAndCourierMonitors,
  { key: 'web', name: 'Dhole ERP Web', description: 'Dhole ERP', descriptionKey: 'monitoring.webDescription', url: buildGatewayHealthUrl('web'), critical: true },
  { key: 'pangolin-web', name: 'Pangolin Web', description: 'Sitio web corporativo', descriptionKey: 'monitoring.webDescription', url: buildGatewayHealthUrl('pangolin-web'), critical: false },
  ...workerKeys.map((key) => {
    const parent = apiAndCourierMonitors.find((item) => item.key === key)!
    return { key: key + '-workers', name: parent.name.replace(/ Service$/, '') + ' Workers',
      description: 'Procesamiento en segundo plano.', descriptionKey: 'monitoring.workerDescription',
      url: gatewayUrl + '/api/monitoring/status', critical: parent.critical }
  }),
]
function unknownResult(service: ServiceMonitorDefinition, version: string | null, reason: string): ServiceMonitorResult {
  return { ...service, status: 'unknown', statusCode: null, latencyMs: null, version,
    versionSource: version ? 'registered' : 'unavailable', checkedAt: '', reason }
}

const registryUrl = gatewayUrl ? `${gatewayUrl}/api/system/versions` : '/api/system/versions'

async function registeredVersions(): Promise<Record<string, string>> {
  try {
    const response = await fetch(registryUrl, { method: 'GET', cache: 'no-store' })
    return response.ok ? readReleaseVersions(await response.json()) : {}
  } catch {
    return {}
  }
}

export const MonitoringService = {
  async checkService(service: ServiceMonitorDefinition, registeredVersion: string | null = null): Promise<ServiceMonitorResult> {
    if (observedOnly(service.key)) return unknownResult(service, registeredVersion, 'observer_unavailable')
    const startedAt = performance.now()

    try {
      const response = await fetch(service.url, {
        method: 'GET',
        cache: 'no-store',
      })

      const unverified = [400, 401, 403, 429, 431].includes(response.status) || response.headers.get('content-type')?.includes('text/html') === true
      const notConfigured = monitorKind(service.key) === 'web' && [404, 424].includes(response.status)
      let reportedVersion: string | null = null
      let unhealthy = false
      if (response.ok) {
        try {
          const payload = await response.clone().json()
          reportedVersion = readHealthVersion(payload, response.headers)
          unhealthy = ['unhealthy', 'unavailable', 'notready'].includes(String(payload?.status ?? '').toLowerCase())
        } catch {
          reportedVersion = readHealthVersion(null, response.headers)
        }
      }

      return {
        ...service,
        version: reportedVersion ?? registeredVersion,
        versionSource: reportedVersion ? 'runtime' : registeredVersion ? 'registered' : 'unavailable',
        status: unverified || notConfigured ? 'unknown' : response.ok && !unhealthy ? 'online' : 'offline',
        reason: notConfigured ? 'not_configured' : unverified ? 'probe_unavailable' : unhealthy ? 'unhealthy' : undefined,
        verification: service.key === 'courier-workers' ? 'health' : 'http',
        statusCode: response.status,
        latencyMs: Math.round(performance.now() - startedAt),
        checkedAt: new Date().toISOString(),
        errorMessage: response.ok ? null : `HTTP ${response.status}`,
      }
    } catch (error) {
      return {
        ...service,
        version: registeredVersion,
        versionSource: registeredVersion ? 'registered' : 'unavailable',
        status: 'unknown',
        reason: 'probe_unavailable',
        statusCode: null,
        latencyMs: Math.round(performance.now() - startedAt),
        checkedAt: new Date().toISOString(),
        errorMessage: error instanceof Error ? error.message : 'No se pudo conectar con el servicio.',
      }
    }
  },

  async checkAll(): Promise<ServiceMonitorResult[]> {
    const versions = await registeredVersions()
    const versionFor = (service: ServiceMonitorDefinition) => versions[service.key] ?? (service.key.endsWith('-workers') ? versions[service.key.slice(0, -8)] : null) ?? null
    const gateway = serviceMonitors.find((service) => service.key === 'gateway')!
    const gatewayResult = await this.checkService(gateway, versions[gateway.key] ?? null)
    return Promise.all(serviceMonitors.map((service) => service.key === 'gateway' ? gatewayResult
      : gatewayResult.status !== 'online' ? unknownResult(service, versionFor(service), 'gateway_unavailable')
      : this.checkService(service, versionFor(service))))
  },

  async getSubscription(): Promise<boolean> {
    const data = await callEndpoint<{enabled: boolean}>({ method: 'GET', path: '/api/monitoring/subscriptions/me' })
    return data.enabled === true
  },

  async setSubscription(enabled: boolean): Promise<boolean> {
    const data = await callEndpoint<{enabled: boolean}>({ method: 'PUT', path: '/api/monitoring/subscriptions/me' }, { body: {enabled} })
    return data.enabled === true
  },

  async getOverview(): Promise<{services: ServiceMonitorResult[]; snapshot: MonitoringSnapshot | null}> {
    let snapshot: MonitoringSnapshot | null = null
    try {
      const data = await callEndpoint<MonitoringSnapshot>({ method: 'GET', path: '/api/monitoring/status' })
      if (data?.schemaVersion === 1 && data.checks && Array.isArray(data.incidents)) snapshot = data
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) throw error
      // Observer unavailable: retain the legacy public probe fallback, never on authorization denial.
    }
    if (!snapshot) return { services: await this.checkAll(), snapshot: null }
    const versions = await registeredVersions()
    return { snapshot, services: await Promise.all(serviceMonitors.map(async (service) => {
      const check = snapshot!.checks[service.key]
      const registered = versions[service.key] ?? (service.key.endsWith('-workers') ? versions[service.key.slice(0, -8)] : null) ?? null
      if (!check || !['online', 'offline', 'unknown'].includes(check.status) || (check.status === 'unknown' && monitorKind(service.key) === 'web')) {
        return monitorKind(service.key) !== 'worker' ? this.checkService(service, registered) : unknownResult(service, registered, 'observer_unavailable')
      }
      const runtime = normalizeServiceVersion(check.version)
      if (service.key === 'content' && !runtime) return this.checkService(service, registered)
      return { ...service, ...check, url: check.target || service.url, version: runtime ?? registered,
        versionSource: runtime ? 'runtime' : registered ? 'registered' : 'unavailable' }
    })) }
  },
}
