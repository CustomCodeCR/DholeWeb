/** DTOs of the existing Operations routing-plan and routing-execution endpoints. */
export interface RoutingLegInput {
  id: string
  fromLocationId: string
  toLocationId: string
  transport: string
  destinationKind: 'NONE' | 'FINAL' | 'ENTRY_TRANSFER'
  serviceLineId: string | null
  shipment: string | null
}
export interface RoutingProposal {
  expectedCaseVersion: number
  legs: RoutingLegInput[]
  entryHubServiceLineId: string | null
}
export interface RoutingPlanStage {
  id: string; sequence: number; kind: string; locationId: string; locationLabel: string; country: string
  locationRole?: string | null
  legId: string | null; transport: string; shipment: string | null; department: string
  teamId: string | null; teamName: string | null; state: string
  plannedStart: string | null; plannedEnd: string | null; actualStart: string | null; actualEnd: string | null
  previousStageId: string | null; requiresTeamTransfer: boolean; hubServiceLineId: string | null
}
export interface RoutingSegment {
  id: string; sequence: number; fromLocationId: string; toLocationId: string
  fromCountry: string; toCountry: string; transport: string; shipment: string | null; provisional: boolean
}
export interface RoutingPlan {
  caseId: string; caseVersion: number; stages: RoutingPlanStage[]; segments: RoutingSegment[]
  participatingTeamIds: string[]; requiresReview: boolean; reviewReasons: string[]
}
export interface RoutingCheck {
  code: string; title: string; blocking: boolean; transitionOnly: boolean; requiresActual: boolean
  missingFacts?: string[]
  automatic?: boolean; evidence?: string | null; completedBy?: string | null; completedAt?: string | null; actualAt?: string | null
}
export interface RoutingStage {
  id: string; planStageId: string; sequence: number; kind: string; department: string
  teamId: string; assigneeId: string | null; state: string; version: number
  startedAtUtc: string | null; completedAtUtc: string | null
  assignmentPendingReason?: string | null
  canReadWorkspace?: boolean; canEdit?: boolean; canAssign?: boolean; canCheck?: boolean; canTransfer?: boolean
  assignmentOptions?: string[] | null; transferBlockers?: string[]; plan: RoutingPlanStage; checklist: RoutingCheck[]
}
export interface RoutingExecution {
  caseId: string; caseVersion: number; state: string; version: number; requiresReview: boolean; stages: RoutingStage[]
}
export interface RoutingCommand {
  expectedCaseVersion: number; expectedStageVersion: number; requestId: string
  action: 'CHECK' | 'ASSIGN' | 'ADVANCE'
  ruleCode?: string; evidence?: string; actualAt?: string; userId?: string; completed?: boolean
}
export interface RoutingReceipt { caseId: string; caseVersion: number; stageVersion: number; state?: string; routeState?: string; duplicate?: boolean }
export interface RoutingPreparationReceipt { caseId: string; caseVersion: number; routeVersion: number; state: string }
export function isRoutingPreparationReceipt(value: RoutingPreparationReceipt | RoutingPlan): value is RoutingPreparationReceipt {
  return 'routeVersion' in value && Number.isInteger(value.routeVersion) && typeof value.state === 'string'
}
export const orderedRoutingStages = <T extends { sequence: number }>(rows: readonly T[]): T[] => [...rows].sort((a,b)=>a.sequence-b.sequence)
export function routingProposalKey(proposal: RoutingProposal): string { return JSON.stringify(proposal) }
export function routingPreviewCurrent(plan: RoutingPlan | null, previewKey: string, proposal: RoutingProposal): boolean {
  return !!plan && plan.caseVersion === proposal.expectedCaseVersion && previewKey === routingProposalKey(proposal)
}
export function routingCommandVersions(execution: RoutingExecution, stage: RoutingStage) {
  return { expectedCaseVersion: execution.caseVersion, expectedStageVersion: stage.version }
}


const assignmentPendingMessages: Record<string, string> = {
  NO_AVAILABLE_MEMBER: 'El equipo no tiene operativos disponibles.',
  NO_AUTHORIZED_MEMBER: 'Ningún operativo disponible tiene autorización.',
  AUTH_UNAVAILABLE: 'La autorización no se pudo verificar. Se reintentará la asignación.',
}

export function routingAssignmentPendingMessage(reason: string | null | undefined): string | null {
  return reason ? assignmentPendingMessages[reason] ?? null : null
}

export function routingActionAllowed(stage: RoutingStage, action: RoutingCommand['action']): boolean {
  if (action === 'CHECK') return stage.canCheck === true
  if (action === 'ASSIGN') return stage.canAssign === true
  return stage.canTransfer === true && stage.transferBlockers?.length === 0
}

export function routingTransferReason(code: string, title?: string): string {
  if (code === 'OPERATIONS_STAGE_COSTS_PENDING') return 'Revisa en la QUO los costos exigibles de esta etapa y de las anteriores.'
  if (code === 'OPERATIONS_COST_ASSIGNMENT_REQUIRED') return 'Hay costos operativos sin una etapa o un equipo responsable verificado.'
  if (code === 'OPERATIONS_COMMERCIAL_REVIEW_REQUIRED') return 'Completa la revisión comercial antes de transferir.'
  if (code === 'OPERATIONS_MANAGEMENT_VALIDATION_PENDING') return 'La etapa tiene una validación de gerencia pendiente.'
  if (code === 'TEAM_NOT_ASSIGNED') return 'Asignar equipo responsable'
  if (code === 'SERVICE_LOCATION_UNRESOLVED' || code === 'ONWARD_SCOPE_UNRESOLVED') return routingReviewMessage(code)
  return title || 'Revisa los requisitos pendientes de la etapa.'
}

const routingReviewLabel: Record<string, string> = {
  ACCEPTED_SCOPE_UNRESOLVED: 'El alcance de la QUO aceptada está pendiente de confirmación.',
  INVALID_COMMERCIAL_SCOPE: 'Completa el embarque y las ubicaciones de la ruta.',
  INCOTERM_UNRESOLVED: 'Selecciona un Incoterm.',
  INCOTERM_TRANSPORT_CONFLICT: 'El Incoterm no corresponde al transporte seleccionado.',
  OPERATION_TYPE_UNRESOLVED: 'Selecciona el sentido de operación.',
  SERVICE_LOCATION_UNRESOLVED: 'Confirma la ubicación que corresponde al servicio contratado.',
  ONWARD_SCOPE_UNRESOLVED: 'Verifica la ubicación final y el itinerario o el servicio que respalda el tramo después del POE.',
  ONWARD_PHYSICAL_ROUTE_REQUIRED: 'Registra los tramos verificados después del POE.',
  PHYSICAL_ROUTE_REQUIRED: 'Registra los tramos del itinerario.',
  LOCATION_CATALOG_UNAVAILABLE: 'El catálogo de ubicaciones está temporalmente indisponible. Reintenta la consulta.',
  LOCATION_CATALOG_CONFIGURATION_INVALID: 'El servicio de ubicaciones no está configurado correctamente.',
  LOCATION_CATALOG_COMMUNICATION_FAILED: 'No se pudo conectar con el servicio de ubicaciones.',
  LOCATION_CATALOG_INVALID_RESPONSE: 'El servicio de ubicaciones devolvió una respuesta incompatible.',
  LOCATION_CATALOG_TIMEOUT: 'El servicio de ubicaciones tardó demasiado en responder. Reintenta la consulta.',
  LOCATION_CATALOG_ACCESS_DENIED: 'El servicio de ubicaciones rechazó la autorización. Solicita la revisión de permisos.',
  LOCATION_NOT_FOUND: 'No se encontró la ubicación. Revisa el país, el nombre y el código registrados.',
  LOCATION_REFERENCE_INVALID: 'La referencia geográfica es inválida. Selecciona una ubicación vigente.',
  LOCATION_AMBIGUOUS: 'Hay varias ubicaciones posibles. Confirma el país y selecciona la ubicación exacta.',
  OPENING_LOCATION_IDENTITY_UNVERIFIED: 'Confirma la ubicación registrada en el catálogo.',
  ROUTE_LOCATION_MISSING: 'Completa las ubicaciones faltantes en Aperturas o en el itinerario.',
  ENTRY_HUB_SERVICE_REQUIRED: 'Selecciona el servicio autorizado para transferir en el HUB de entrada.',
  LEG_SHIPMENT_UNRESOLVED: 'Confirma el tipo de embarque del tramo indicado.',
  LOCATION_UNVERIFIED: 'Confirma las ubicaciones en el catálogo.',
  NO_LOCATED_OPERATIONAL_SERVICE: 'No se ha definido un servicio para una etapa operativa.',
  TEAM_COVERAGE_UNRESOLVED: 'El catálogo de equipos no tiene cobertura inequívoca para una etapa.',
  PANAMA_CR_HUB_REQUIRED: 'Registra la conexión en Costa Rica.',
}

export function routingReviewMessage(reason: string, fallback = reason): string {
  const [code, ...details] = reason.split(':')
  const message = code ? routingReviewLabel[code] : undefined
  return message && details.length ? `${message} (${details.join(' · ')})` : message || fallback
}
