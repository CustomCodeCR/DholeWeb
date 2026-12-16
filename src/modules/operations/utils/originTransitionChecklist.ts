import type { OpeningFieldStatus, OperationsOriginTransitionChecklist, OperationsOriginTransferRequest, OperationsTransitionCheck } from '../services/operationsApi'

export function currentTransitionChecklist(response: OperationsOriginTransitionChecklist | null,
  caseId: string | undefined, caseVersion: number | undefined, stageVersion: number | undefined) {
  return response && response.caseId === caseId && response.caseVersion === caseVersion &&
    response.stageVersion === stageVersion ? response : null
}

export function transitionCheckStatus(check: OperationsTransitionCheck): OpeningFieldStatus {
  if (check.state === 'NOT_APPLICABLE' && !check.blocks) return 'NO_APLICA'
  if (check.state === 'CONFIRMED' && !check.blocks) return 'CONFIRMADO'
  return check.blocks ? 'PENDIENTE_BLOQUEANTE' : 'PENDIENTE_PERMITIDO'
}

export function buildOriginTransferRequest(checklist: OperationsOriginTransitionChecklist | null,
  requestId: string): OperationsOriginTransferRequest | null {
  const rule = checklist?.evaluation
  if (!checklist?.executionEnabled || !checklist.canExecute || !rule?.canTransfer ||
      rule.state !== 'READY' || rule.mode !== 'MANUAL' || !rule.ruleId ||
      rule.ruleVersion == null || rule.ruleVersion < 1 || !rule.ruleFingerprint ||
      !/^[0-9A-F]{64}$/.test(rule.ruleFingerprint) || !requestId || rule.checks.some(c => c.blocks)) return null
  return { requestId, expectedCaseVersion: checklist.caseVersion, expectedStageVersion: checklist.stageVersion,
    ruleId: rule.ruleId, ruleVersion: rule.ruleVersion, ruleFingerprint: rule.ruleFingerprint }
}

export function transitionChecklistLabel(state: string): string {
  return ({
    READY: 'Checklist sin bloqueantes', BLOCKED: 'Requisitos bloqueantes pendientes',
    NO_APPROVED_RULE: 'No existe una regla aprobada aplicable',
    RULE_CONFLICT: 'Reglas de igual especificidad en conflicto',
    INVALID_CONFIGURATION: 'Configuración inválida',
    CONFIG_UNAVAILABLE: 'Configuración no disponible',
    LEG_UNRESOLVED: 'Tramo pendiente de resolución',
  } as Record<string, string>)[state] ?? 'Estado pendiente de verificación'
}

export function transitionReasonLabel(reason: string): string {
  return ({
    NOT_APPLICABLE: 'No aplica por configuración',
    ESTIMATE_RECORDED: 'Fecha estimada registrada',
    ESTIMATE_MISSING_OR_INVALID: 'Fecha estimada faltante o inválida',
    INCONSISTENT_ESTIMATES: 'ETD y ETA incoherentes o de precisión diferente',
    APPROVED_EVIDENCE_REGISTERED: 'Salida real registrada con evidencia aprobada',
    ACTUAL_DEPARTURE_EVIDENCE_REQUIRED: 'Falta salida real con evidencia aprobada',
    APPROVED_DOCUMENT: 'Documento aprobado',
    APPROVED_DOCUMENT_REQUIRED: 'Falta un documento aprobado',
    ACCEPTED_QUOTE_RECONCILED: 'Cotización aceptada y conciliada',
    ACCEPTED_QUOTE_REQUIRED_OR_UNRESOLVED: 'Falta cotización aceptada o conciliación comercial',
    REGISTERED_REVIEW_OUTSTANDING: 'Existe una revisión comercial registrada pendiente',
    NO_OUTSTANDING_REGISTERED_REVIEW: 'Sin revisiones comerciales registradas pendientes; no confirma conciliación de costos',
    SOURCE_NOT_IMPLEMENTED: 'Fuente aún no verificable',
  } as Record<string, string>)[reason] ?? 'Motivo pendiente de verificación'
}
