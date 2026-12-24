/**
 * Presentation labels only. Backend owns case, department and origin transitions.
 * Do not treat DRAFT as an operative stage or publish origin statuses to clients.
 */
const originLabels: Record<string, string> = {
  ORIGIN_TRANSFER_PENDING: 'Zarpe confirmado · transferencia pendiente',
  ORIGIN_COORDINATION: 'Coordinación en Origen',
  CARGO_PICKUP: 'Recolecta de carga',
  ORIGIN_WAREHOUSE: 'Carga en WHS de origen',
  BOOKING_READY: 'Booking listo',
  PORT_OF_LOADING: 'Carga en puerto de salida',
  PREPARING_DISPATCH: 'Preparando envío',
  DEPARTURE_AIRPORT: 'Carga en aeropuerto de salida',
  IN_TRANSIT: 'En tránsito',
}
const stageLabels: Record<string, string> = {
  PENDING: 'Pendiente',
  PENDING_PRICING: 'Pendiente de Pricing', REVIEWING: 'Recotización requerida', RESOLVED_NO_PRICE_CHANGE: 'Conciliado sin cambio de precio', RESOLVED_MODIFIED: 'Tarifa modificada y costos conciliados',
  READY: 'Listo para iniciar',
  IN_PROGRESS: 'En proceso',
  ON_HOLD: 'En espera', HOLD: 'En espera',
  COMPLETED: 'Completado', CANCELLED: 'Cancelado',
  SKIPPED: 'No aplica',
  ACCEPTED: 'Aceptada', APPROVED: 'Aprobado', REJECTED: 'Rechazado',
  APERTURAS: 'Aperturas', COORDINACION_ORIGEN: 'Coordinación Origen', DOCUMENTACION: 'Documentación', TRANSITO: 'Tránsito', PANAMA: 'Panamá', COSTA_RICA: 'Costa Rica', FINANZAS: 'Finanzas',
}
const apertureLabels: Record<string, string> = {
  DRAFT: 'Apertura por completar',
  PENDING_VALIDATION: 'Pendiente de validación',
  APERTURA_REQUIERE_CAMBIOS: 'Requiere correcciones',
  APERTURA_VALIDADA: 'Apertura validada',
}
export function operationsLabel(value: string | null | undefined): string {
  if (!value) return 'Pendiente'
  if (/^DESTINO_[A-Z]{2}$/.test(value)) {
    return new Intl.DisplayNames(['es'], { type: 'region' }).of(value.slice(8)) || value.slice(8)
  }
  return originLabels[value] ?? stageLabels[value] ??
    apertureLabels[value] ?? value.replaceAll('_', ' ')
}
export function departmentStatusLabel(
  departmentCode: string | null | undefined,
  departmentStatus: string | null | undefined,
  caseStatus: string | null | undefined,
  originStatusCode?: string | null,
): string {
  if (caseStatus === 'CANCELLED') return 'Cancelado'
  if (departmentCode === 'COORDINACION_ORIGEN' && originStatusCode === 'IN_TRANSIT' && !['COMPLETED','SKIPPED'].includes(departmentStatus || ''))
    return 'Zarpe confirmado · transferencia pendiente'
  if (departmentCode === 'COORDINACION_ORIGEN' && originStatusCode)
    return operationsLabel(originStatusCode)
  if (departmentCode === 'TRANSITO' && departmentStatus === 'IN_PROGRESS')
    return operationsLabel('IN_TRANSIT')
  if (departmentCode === 'APERTURAS' && caseStatus && apertureLabels[caseStatus])
    return apertureLabels[caseStatus]
  const status = departmentStatus || caseStatus
  return operationsLabel(status === 'ACTIVE' || status === 'OPEN' ? 'PENDING' : status)
}

/** Use the server's selected persisted stage, including an explicit null.
 * The legacy fallback is only for rolling deployment against an older API. */
export function workspaceResponsibility<T extends {id:string;departmentCode:string;status:string;startedAtUtc?:string|null}>(
  workspace?: {currentStageId?:string|null;stages:readonly T[]} | null,
): T | undefined {
  if (!workspace) return undefined
  const stages = workspace.stages
  if (workspace.currentStageId !== undefined) return stages.find(s => s.id === workspace.currentStageId)
  const active = stages.filter(s => isActiveChecklistStage(s.status))
  const destination = (s:T) => s.departmentCode.startsWith('DESTINO_') || ['PANAMA','COSTA_RICA'].includes(s.departmentCode)
  const cargo = (s:T) => destination(s) || ['COORDINACION_ORIGEN','TRANSITO'].includes(s.departmentCode)
  const primary = active.filter(cargo)
  const rank = (s:T) => destination(s) ? 3 : s.departmentCode === 'TRANSITO' ? 2 : s.departmentCode === 'COORDINACION_ORIGEN' ? 1 : 0
  const best = (candidates:T[]) => [...candidates].sort((a,b) => rank(b)-rank(a) ||
    Number(b.status === 'IN_PROGRESS')-Number(a.status === 'IN_PROGRESS') ||
    (Date.parse(b.startedAtUtc || '') || 0)-(Date.parse(a.startedAtUtc || '') || 0) ||
    a.departmentCode.localeCompare(b.departmentCode) || a.id.localeCompare(b.id))[0]
  if (primary.length) return best(primary)
  const closed = (s:T) => ['COMPLETED','SKIPPED'].includes(s.status)
  const originClosed = stages.some(s => s.departmentCode === 'COORDINACION_ORIGEN' && s.status === 'COMPLETED')
  const transit = stages.filter(s => s.departmentCode === 'TRANSITO')
  const arrived = transit.some(s => s.status === 'COMPLETED') || (originClosed && transit.every(closed))
  const queued = stages.filter(s => s.status === 'PENDING' && (
    s.departmentCode === 'COORDINACION_ORIGEN' && stages.filter(a => a.departmentCode === 'APERTURAS').every(closed) ||
    s.departmentCode === 'TRANSITO' && originClosed ||
    destination(s) && (arrived || stages.some(a => destination(a) && a.status === 'COMPLETED'))))
  return best(queued) || best(stages.filter(s => s.departmentCode === 'APERTURAS' && !closed(s) && s.status !== 'WAITING_ARRIVAL')) ||
    best(active.filter(s => !cargo(s) && s.departmentCode !== 'APERTURAS')) ||
    best(stages.filter(s => !cargo(s) && s.status === 'PENDING')) ||
    best(stages.filter(s => cargo(s) && s.status === 'COMPLETED'))
}

/** A missing measurement must never be presented as a measured zero. */
export function summaryMeasure(value: string, unit: string): string {
  return value ? [value, unit].filter(Boolean).join(' ') : ''
}

/** Only unfinished tasks belong in the operational pending queue. */
export function isPendingOperationsTask(task: { status: string; completedAtUtc: string | null }): boolean {
  return !task.completedAtUtc && !['COMPLETED', 'DONE', 'CANCELLED', 'SKIPPED'].includes(task.status)
}

/** Completion is based on applicable persisted tasks, not on opening-field completeness. */
export function operationsChecklistProgress(tasks: ReadonlyArray<{ status: string; completedAtUtc: string | null }>) {
  const applicable = tasks.filter(task => !['CANCELLED', 'SKIPPED'].includes(task.status))
  const completed = applicable.filter(task => !!task.completedAtUtc || ['COMPLETED', 'DONE'].includes(task.status)).length
  return { total: applicable.length, completed, percent: applicable.length ? Math.round(100 * completed / applicable.length) : 0 }
}

/** The UI reflects the persisted case status, never infers a server lock from row counts. */
export function isOperationsCaseOnHold(status?: string | null): boolean {
  return status === 'HOLD' || status === 'ON_HOLD'
}

/** Counts are descriptive comparisons, not commercial impact or permission decisions. */
export function commercialComparisonCounts(rows: ReadonlyArray<{ status: string }>) {
  return rows.reduce((counts, row) => {
    if (row.status === 'MATCH') counts.match++
    else if (row.status === 'CHANGED') counts.changed++
    else if (row.status === 'UNCONFIRMED') counts.unconfirmed++
    return counts
  }, { match: 0, changed: 0, unconfirmed: 0 })
}

/** Prefer explicit checklist ownership; older tasks continue to follow their existing stage. */
export function collaborationTaskTeam<T extends {id:string;stageIds:readonly string[]}>(task:{ownerTeamId?:string|null;caseStageId:string|null},teams:readonly T[]):T|undefined {
  return task.ownerTeamId ? teams.find(t => t.id === task.ownerTeamId) :
    teams.find(t => task.caseStageId !== null && t.stageIds.includes(task.caseStageId))
}

/** Expected lifecycle checkpoints; missing stages are never marked complete or unlocked. */
export function summaryLifecycleSteps(stages: ReadonlyArray<{id:string;departmentCode:string;status:string;completedAtUtc?:string|null}>, currentId?: string | null, caseStatus?: string | null, apertureType?: string | null) {
  const groups = [
    { key:'opening', label:'Apertura', codes:['APERTURAS'] },
    { key:'origin', label:'Origen', codes:['COORDINACION_ORIGEN'] },
    { key:'transit', label:'Tránsito', codes:['TRANSITO'] },
    { key:'destination', label:'Destino', codes:['PANAMA','COSTA_RICA','DESTINO'] },
    { key:'close', label:'Cierre', codes:['FINANZAS','CIERRE'] },
  ]
  return groups.map(group => {
    const matches = stages.filter(stage => group.codes.includes(stage.departmentCode) || (group.key === 'destination' && stage.departmentCode.startsWith('DESTINO_')))
    const active = matches.some(stage => stage.id === currentId && !['COMPLETED','SKIPPED'].includes(stage.status))
    // Manual direct-to-origin creation persists a closed SKIPPED aperture; the API treats it as validated.
    // Only this recorded opening milestone is presented as completed; genuine skipped stages stay skipped.
    const manualOpeningFinalized = group.key === 'opening' && apertureType === 'MANUAL' &&
      matches.length > 0 && matches.every(stage => stage.status === 'SKIPPED' && Boolean(stage.completedAtUtc))
    const completed = manualOpeningFinalized || (matches.length > 0 && matches.every(stage => ['COMPLETED','SKIPPED'].includes(stage.status)) && matches.some(stage => stage.status === 'COMPLETED'))
    const skipped = matches.length > 0 && matches.every(stage => stage.status === 'SKIPPED')
    const closed = group.key === 'close' && ['CLOSED','COMPLETED'].includes(caseStatus || '')
    const state = closed || completed ? 'completed' : skipped ? 'skipped' : active ? 'current' : 'pending'
    return {key:group.key,label:group.label,state,hint:state === 'completed' ? 'Completado' : state === 'skipped' ? 'No aplica' : state === 'current' ? 'En proceso' : matches.length ? 'Pendiente' : 'Por iniciar'}
  })
}

/** Summary presentation only. The API owns applicability and totals. */
export function summaryDepartmentLabel(code: string): string {
  const labels: Record<string,string> = { APERTURAS:'Aperturas', COORDINACION_ORIGEN:'Coordinación de Origen', DOCUMENTACION:'Documentación', TRANSITO:'Tránsito', COSTA_RICA:'Operaciones Costa Rica', PANAMA:'Operaciones Panamá', REGIONAL:'Operaciones Regionales', FINANZAS:'Finanzas', OTROS:'Otras actividades' }
  return labels[code] || (code.startsWith('DESTINO_') ? 'Operaciones Regionales · ' + operationsLabel(code) : operationsLabel(code))
}
export function summaryDepartmentState(state: string): string {
  return ({NOT_APPLICABLE:'No aplica', ACTIVE:'Etapa registrada', HISTORICAL:'Histórico', PLANNED:'Prevista', UNRESOLVED:'Por confirmar', UNCONFIGURED:'Sin checklist configurado'} as Record<string,string>)[state] || 'Sin consultar'
}
export function summaryTaskIdentity(task: {id:string;caseStageId:string|null;ownerTeamId?:string|null;ruleCode:string|null}): string {
  return task.ruleCode ? (task.caseStageId ? 'stage:' + task.caseStageId : 'team:' + (task.ownerTeamId || '')) + ':' + task.ruleCode : 'custom:' + task.id
}
export function nextSummaryMilestone<T extends {status:string;plannedAtUtc:string|null;actualAtUtc:string|null}>(milestones: readonly T[]): T | undefined {
  return milestones.filter(m => !m.actualAtUtc && !['COMPLETED','DONE','CANCELLED','SKIPPED'].includes(m.status) && m.plannedAtUtc && Number.isFinite(Date.parse(m.plannedAtUtc))).sort((a,b) => Date.parse(a.plannedAtUtc!) - Date.parse(b.plannedAtUtc!))[0]
}

/** Canonical operation direction is distinct from the source of an assignment. */
export function summaryOperationLabel(data: Record<string,unknown>): string {
  const labels: Record<string,string> = {IMPORT:'Importación',IMPORTACION:'Importación',EXPORT:'Exportación',EXPORTACION:'Exportación',TRANSITDOMESTIC:'Tránsito / doméstico',OTHER:'Tránsito / doméstico'}
  for (const raw of [data.operationType,data.operationDirection,data.provenance]) {
    const code = String(raw ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase()
    if (labels[code]) return labels[code]
  }
  return ''
}
export function summaryGroupCode(code: string): string {
  if (code === 'DESTINO_CR') return 'COSTA_RICA'
  if (code === 'DESTINO_PA') return 'PANAMA'
  return code.startsWith('DESTINO_') || ['CENTROAMERICA','OPERACIONES_REGIONALES'].includes(code) ? 'REGIONAL' : code
}
export function summaryLocationLabels(points: unknown, fallback: unknown): string {
  const addresses = Array.isArray(points) ? points.flatMap(point => point && typeof point === 'object' &&
    typeof point.address === 'string' && point.address.trim() ? [point.address.trim()] : []) : []
  return [...new Set(addresses)].join(' · ') || (typeof fallback === 'string' ? fallback.trim() : '')
}

/** Never choose a team solely because it shares a department code. */
export function isActiveChecklistStage(status: string): boolean {
  return ['READY','IN_PROGRESS','PENDING_VALIDATION','CHANGES_REQUIRED'].includes(status)
}
export function assignedChecklistTeams<T extends {id:string;departmentCode:string;canFollow:boolean;stageIds:readonly string[]}>(
  stages: readonly {id:string;departmentCode:string;status:string;teamId:string|null}[], teams:readonly T[], tab:string, currentTeamId:string|null, currentStageId?:string|null): T[] {
  if (tab === 'RESUMEN') return teams.filter(team => team.canFollow && team.id === currentTeamId &&
    stages.some(stage => stage.teamId === team.id && isActiveChecklistStage(stage.status) && (!currentStageId || stage.id === currentStageId) && team.stageIds.includes(stage.id)))
  const stageIds = new Set(stages.filter(stage => isActiveChecklistStage(stage.status) && (tab === 'DESTINO'
    ? ['PANAMA','COSTA_RICA','REGIONAL','DESTINO'].includes(summaryGroupCode(stage.departmentCode))
    : stage.departmentCode === tab)).map(stage => stage.id))
  return teams.filter(team => team.canFollow && stages.some(stage => stageIds.has(stage.id) && stage.teamId === team.id && team.stageIds.includes(stage.id)))
}
/** Explicit ownership wins after reassignment; no cross-team or skipped activities. */
export function scopedChecklistTasks<T extends {id:string;caseStageId:string|null;ownerTeamId?:string|null;ruleCode:string|null;status:string;completedAtUtc:string|null}>(
  tasks:readonly T[], stages:readonly {id:string;status:string}[], team?:{id:string;stageIds:readonly string[];canFollow:boolean}, activeStageIds?:ReadonlySet<string>):T[] {
  if (!team?.canFollow) return []
  const skipped = new Set(stages.filter(stage => stage.status === 'SKIPPED').map(stage => stage.id))
  const unique = new Map<string,T>()
  for (const task of tasks) {
    if (['CANCELLED','SKIPPED'].includes(task.status) || task.caseStageId && skipped.has(task.caseStageId)) continue
    if (activeStageIds && (task.caseStageId ? !activeStageIds.has(task.caseStageId) : !activeStageIds.size)) continue
    if (task.ownerTeamId ? task.ownerTeamId !== team.id : !task.caseStageId || !team.stageIds.includes(task.caseStageId)) continue
    const key = summaryTaskIdentity(task)
    const old = unique.get(key)
    if (!old || (isPendingOperationsTask(old) && !isPendingOperationsTask(task))) unique.set(key,task)
  }
  return [...unique.values()]
}

/** Direct road/air shipments do not acquire a fictitious third terminal. */
export function summaryRoutePoints(transport: string, route: {pol:string;poe:string;pod:string}) {
  const clean = (value:string) => {
    const text = value.trim()
    return /^(por confirmar|no aplica|sin registrar|—|-|n\/a|null|undefined)$/i.test(text) ? '' : text
  }
  const pol = clean(route.pol), poe = clean(route.poe), pod = clean(route.pod)
  const air = transport === 'AIR'
  const road = transport === 'ROAD'
  const direct = air || road
  const roadVia = road && poe && pod && poe.toLowerCase() !== pod.toLowerCase()
  if (direct) return [
    {label:'Origen',value:pol || 'Por confirmar'},
    {label:'Destino',value:roadVia ? `${pod} · vía ${poe}` : poe || pod || 'Por confirmar'},
  ]
  return [{label:'POL · Salida',value:pol || 'Por confirmar'},{label:'POE · Entrada',value:poe || 'Por confirmar'},{label:'POD · Destino',value:pod || 'Por confirmar'}]
}

/** Transversal documentation reference comes from the case-authorized API, never from invented task IDs. */
export function documentationReferencePlans(
  plans: readonly { departmentCode: string; state: string; rules: readonly { code: string; title: string }[] }[],
  registered: readonly { ruleCode: string | null }[],
  teamPlans: readonly { stageId: string; teamId: string; code: string; title: string }[],
) {
  const result = [...teamPlans]
  const seen = new Set([...registered.map(task => task.ruleCode), ...teamPlans.map(plan => plan.code)])
  for (const plan of plans) {
    if (plan.departmentCode !== 'DOCUMENTACION' || ['NOT_APPLICABLE','HISTORICAL'].includes(plan.state)) continue
    for (const rule of plan.rules) {
      if (seen.has(rule.code)) continue
      seen.add(rule.code)
      result.push({stageId:'documentation-reference',teamId:'',code:rule.code,title:rule.title})
    }
  }
  return result
}


/** Planned equipment is meaningful only for full-load case modalities. */
export function quickSummaryEquipment(modality: string, raw: unknown): string | null {
  if (!['FCL', 'FTL'].includes(modality)) return null
  const counts = new Map<string, number>()
  if (Array.isArray(raw)) for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const quantity = Number(row.quantity)
    const type = String(row.equipmentName || row.equipmentType || '').trim()
    if (!Number.isSafeInteger(quantity) || quantity < 1 || !type) continue
    counts.set(type, (counts.get(type) || 0) + quantity)
  }
  return [...counts].map(([type, quantity]) => quantity + ' × ' + type).join(' + ') || 'Por confirmar'
}

/** Newest authorized history record, without mutating the API response. */
export function latestQuickSummaryEntry<T extends { id: string }>(rows: readonly T[], timestamp: (row: T) => string): T | undefined {
  return [...rows].filter(row => Number.isFinite(Date.parse(timestamp(row))))
    .sort((a, b) => Date.parse(timestamp(b)) - Date.parse(timestamp(a)) || b.id.localeCompare(a.id))[0]
}

/** Server catalog ordering wins. Unknown legacy statuses remain filterable during
 * rolling deployment; never fabricate new options or infer stage authorization. */
export function operationalStatusOptions(
  available: readonly string[], selected: readonly string[],
  catalog: readonly { code: string; label: string; stage: string }[],
): { value: string; label: string; group?: string }[] {
  const allowed = new Set([...available, ...selected])
  const known = catalog.filter(item => allowed.delete(item.code))
    .map(item => ({ value: item.code, label: item.label, group: item.stage }))
  return [...known, ...Array.from(allowed, value => ({
    value, label: operationsLabel(value), group: catalog.length ? 'Estados anteriores' : undefined,
  }))]
}


/** Management review is a reversible, audited overlay, not a logistic transition. */
export const MANAGEMENT_VALIDATION_CODE = 'MANAGEMENT_VALIDATION'
export function managementStatusChoices(choices: readonly {value:string;label:string}[], current:string, label?:string|null, stage?:{pending:boolean;canRequest:boolean;canResolve:boolean}) {
  if (!label || !stage || (!stage.pending && !stage.canRequest)) return [...choices]
  const regular = stage.pending ? [{value:current,label:choices.find(item=>item.value===current)?.label || operationsLabel(current)}] : [...choices]
  return [...regular.filter(item=>item.value!==MANAGEMENT_VALIDATION_CODE),{value:MANAGEMENT_VALIDATION_CODE,label}]
}

/** Only an exact, nonduplicate, isolated acknowledgement may advance an open draft's revision. */
export function isOwnManagementRevision(current:{id:string;version:number},detail:{id:string;version:number},write:{baseVersion:number;baseStageVersion:number;saved:{caseId:string;caseVersion:number;stageVersion:number;duplicate:boolean}}):boolean {
  const {saved,baseVersion,baseStageVersion}=write
  return !saved.duplicate && current.id===detail.id && saved.caseId===detail.id && current.version===baseVersion && saved.caseVersion===baseVersion+1 && saved.stageVersion===baseStageVersion+1 && detail.version===saved.caseVersion
}
