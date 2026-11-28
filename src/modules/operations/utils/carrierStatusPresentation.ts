import type { OperationsCarrierSyncStatus } from '../services/operationsApi'

/** Only show the status of the currently visible case and revision.
 * An unknown future state must not be rendered as a successful sync. */
export function carrierStatusPresentation(
  response: OperationsCarrierSyncStatus | null,
  caseId: string | undefined, version: number | undefined,
  unavailable = false,
): { label: string; detail: string; variant: 'neutral' | 'warning' } | null {
  if (unavailable) return { label: 'Estado no disponible',
    detail: 'No se pudo verificar la integración. Se conserva el flujo operativo existente.', variant: 'warning' }
  if (!response || response.caseId !== caseId || response.caseVersion !== version) return null
  if (response.enabled !== false || response.lastSuccessfulSyncAt !== null)
    return { label: 'Estado pendiente de verificación', detail: 'No se ha verificado una sincronización en esta versión.', variant: 'warning' }
  switch (response.state) {
    case 'NOT_CONFIGURED': return { label: 'Sin configurar',
      detail: 'La vinculación y homologación de naviera para este expediente están pendientes.', variant: 'neutral' }
    case 'REVIEW_REQUIRED': return { label: 'Revisión requerida',
      detail: 'La modalidad o el tramo todavía no tienen una vinculación verificable.', variant: 'warning' }
    case 'CAPABILITY_NOT_AVAILABLE': return { label: 'Fuera del alcance actual',
      detail: 'La integración marítima de esta fase no aplica a este transporte.', variant: 'neutral' }
    default: return { label: 'Estado pendiente de verificación',
      detail: 'No se ha verificado una sincronización en esta versión.', variant: 'warning' }
  }
}
