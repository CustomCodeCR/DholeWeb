import { ApiError } from '@/core/api/apiErrorHandler'

import type { OpeningFieldStatus } from '../services/operationsApi'

const labels: Record<OpeningFieldStatus, string> = {
  CONFIRMADO: 'Confirmado',
  PENDIENTE_PERMITIDO: 'Pendiente permitido',
  PENDIENTE_BLOQUEANTE: 'Pendiente bloqueante',
  NO_APLICA: 'No aplica',
}
const variants = {
  CONFIRMADO: 'success',
  PENDIENTE_PERMITIDO: 'warning',
  PENDIENTE_BLOQUEANTE: 'danger',
  NO_APLICA: 'neutral',
} as const
const fields: Record<string, string> = {
  accountId: 'Cliente CRM', modality: 'Modalidad', transportType: 'Transporte', shipmentType: 'Tipo de embarque',
  provenance: 'Origen de solicitud', clientPoReference: 'Referencia del cliente', crmDivisionId: 'División CRM',
  cargoNature: 'Naturaleza de la carga', cabysCode: 'CABYS', packageType: 'Tipo de bulto', packageCount: 'Cantidad de bultos',
  agentReference: 'Agente', merchantReference: 'Merchant', etm: 'ETD', eta: 'ETA', observations: 'Observaciones',
  contactIds: 'Contactos operativos', services: 'Servicios', supportDocuments: 'Documentos de respaldo',
  operationDirection: 'Sentido de operación', pol: 'POL / origen', poe: 'POE / entrada',
  pod: 'POD / destino final', polTerminalType: 'Terminal de origen',
  poeTerminalType: 'Terminal de entrada', podTerminalType: 'Terminal de destino',
  incoterm: 'Incoterm', equipment: 'Tipo y cantidad de equipo', equipmentConditions: 'Condiciones por contenedor', cargoDescription: 'Descripción de carga',
  estimatedWeight: 'Peso estimado', actualWeight: 'Peso real', actualWeightInput: 'Restricción de peso real',
  dimensions: 'Dimensiones', volume: 'Volumen', deliveryLocations: 'Puntos de entrega',
  destinationAddress: 'Dirección de entrega', portHandlingMode: 'Operación portuaria',
  whsName: 'WHS', pickupLocations: 'Puntos de recolecta', pickupAddress: 'Dirección de recolecta',
  imoClass: 'Clase IMO', unNumber: 'Número UN', overweightNotes: 'Observaciones de sobrepeso',
  stackable: 'Estibabilidad', consolidation: 'Consolidación', carrierReference: 'Naviera',
  haulageMode: 'Transporte en destino', roadCarrierReference: 'Transportista terrestre', executiveUserId: 'Ejecutivo comercial', isImo: 'Carga IMO', overweight: 'Sobrepeso',
  bookingNumber: 'Número de booking', blNumber: 'Número de BL', containerNumber: 'Número de contenedor',
  airline: 'Aerolínea', openingData: 'Datos de apertura', shippers: 'Shipper', consignee: 'Consignatario', notify: 'Notify',
}
export const openingFieldLabel = (code: string) => fields[code] ?? code
export const openingStatusLabel = (status: OpeningFieldStatus) => labels[status] ?? status
export const openingStatusVariant = (status: OpeningFieldStatus) => variants[status] ?? 'neutral'

export function openingChecklistError(cause: unknown): string {
  if (cause instanceof ApiError) {
    if (cause.status === 403) return 'No tienes permiso para completar tareas en esta etapa de Aperturas.'
    if (cause.code === 'OPERATIONS_CHECKLIST_VERSION_CONFLICT') return 'La tarea cambió. Consulta su estado actualizado antes de reintentar.'
    if (cause.code === 'OPERATIONS_CHECKLIST_STAGE_NOT_ACTIVE') return 'La tarea no pertenece a una etapa activa de Aperturas.'
    return cause.message + (cause.code ? ' (' + cause.code + ')' : '')
  }
  return cause instanceof Error ? cause.message : 'No se pudo guardar la tarea de Aperturas.'
}
