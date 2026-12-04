import type { ServiceMonitorDefinition, ServiceMonitorResult } from '@/core/interfaces/monitoring'
import { readHealthVersion, readReleaseVersions } from './monitoringVersions'

const gatewayUrl = normalizeBaseUrl((import.meta.env.VITE_API_URL as string | undefined) ?? '')

function normalizeBaseUrl(value: string) {
  return value.endsWith('/') ? value.slice(0, -1) : value
}

function buildGatewayHealthUrl(service: string) {
  const path = `/api/health/${encodeURIComponent(service)}`
  return gatewayUrl ? `${gatewayUrl}${path}` : path
}

export const serviceMonitors: ServiceMonitorDefinition[] = [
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
    description: 'Mercadeo, CMS, medios, SEO, menús y publicación de contenido.',
    url: buildGatewayHealthUrl('content'),
    critical: true,
  },
]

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
    const startedAt = performance.now()

    try {
      const response = await fetch(service.url, {
        method: 'GET',
        cache: 'no-store',
      })

      let reportedVersion: string | null = null
      if (response.ok) {
        try {
          reportedVersion = readHealthVersion(await response.clone().json(), response.headers)
        } catch {
          reportedVersion = readHealthVersion(null, response.headers)
        }
      }

      return {
        ...service,
        version: reportedVersion ?? registeredVersion,
        versionSource: reportedVersion ? 'runtime' : registeredVersion ? 'registered' : 'unavailable',
        status: response.ok ? 'online' : service.key === 'galago-web' && response.status === 424 ? 'unknown' : 'offline',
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
        status: 'offline',
        statusCode: null,
        latencyMs: Math.round(performance.now() - startedAt),
        checkedAt: new Date().toISOString(),
        errorMessage: error instanceof Error ? error.message : 'No se pudo conectar con el servicio.',
      }
    }
  },

  async checkAll(): Promise<ServiceMonitorResult[]> {
    const versions = await registeredVersions()
    return Promise.all(serviceMonitors.map((service) => this.checkService(service, versions[service.key] ?? null)))
  },
}
