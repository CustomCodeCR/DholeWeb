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
  evidence?: string | null; completedBy?: string | null; completedAt?: string | null; actualAt?: string | null
}
export interface RoutingStage {
  id: string; planStageId: string; sequence: number; kind: string; department: string
  teamId: string; assigneeId: string | null; state: string; version: number
  startedAtUtc: string | null; completedAtUtc: string | null
  assignmentPendingReason?: string | null
  canEdit?: boolean; canAssign?: boolean; canCheck?: boolean; canTransfer?: boolean
  assignmentOptions?: string[] | null; transferBlockers?: string[]; plan: RoutingPlanStage; checklist: RoutingCheck[]
}
export interface RoutingExecution {
  caseId: string; caseVersion: number; state: string; version: number; requiresReview: boolean; stages: RoutingStage[]
}
export interface RoutingCommand {
  expectedCaseVersion: number; expectedStageVersion: number; requestId: string
  action: 'CHECK' | 'ASSIGN' | 'ADVANCE'
  ruleCode?: string; evidence?: string; actualAt?: string; userId?: string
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
  if (code === 'OPERATIONS_COMMERCIAL_REVIEW_REQUIRED') return 'Completa la revisión comercial antes de transferir.'
  if (code === 'OPERATIONS_MANAGEMENT_VALIDATION_PENDING') return 'La etapa tiene una validación de gerencia pendiente.'
  return title || code
}
