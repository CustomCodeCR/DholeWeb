import { computed, reactive, watch } from 'vue'
import { ApiError } from '@/core/api/apiErrorHandler'
import { operationsApi, type OperationsTeam } from '../services/operationsApi'
import { isRoutingPreparationReceipt, orderedRoutingStages, routingCommandVersions, routingPreviewCurrent, routingProposalKey,
  type RoutingExecution, type RoutingPlan, type RoutingProposal, type RoutingLegInput, type RoutingStage, type RoutingCheck, type RoutingCommand } from '../utils/routingContract'

type Option = { value: string; label: string }
type Context = { id: string; companyId: string; version: number; actor: string; session: string }
type Dependencies = {
  api?: Pick<typeof operationsApi, 'routingExecution'|'routingPlan'|'previewRoutingPlan'|'prepareRoutingPlan'|'routingStageCommand'|'teams'|'auditActors'>
  context: () => Context | null
  canRead: () => boolean
  canPlan: () => boolean
  canPrepare: () => boolean
  canAssign: () => boolean
  canCheck: () => boolean
  canTransfer: () => boolean
  canOriginTransfer: () => boolean
  locations: () => Promise<Option[]>
  refreshCase: () => Promise<void>
}
function failure(cause: unknown): string {
  if (!(cause instanceof ApiError)) return 'No se pudo confirmar la respuesta. Actualiza la ruta antes de continuar.'
  const labels: Record<number, string> = {401:'La sesión expiró.',403:'Acción no autorizada o preparación dinámica no habilitada.',404:'La ruta o etapa ya no está disponible.',409:'El servidor rechazó el cambio por estado, checklist o versión. Consulta la ruta actualizada.',400:'El servidor rechazó los datos enviados.'}
  return (labels[cause.status ?? 0] || 'No se pudo consultar o guardar la ruta.') + (cause.code ? ' · '+cause.code : '')
}
export function useDynamicRouting(deps: Dependencies) {
  const api = deps.api ?? operationsApi
  const state = reactive({
    open: false, stageId: '', execution: null as RoutingExecution | null, plan: null as RoutingPlan | null,
    legs: [] as RoutingLegInput[], entryHubServiceLineId: '', previewKey: '', locations: [] as Option[],
    teams: [] as OperationsTeam[], names: {} as Record<string,string>, loading: false, catalogLoading: false,
    busy: false, error: '', catalogError: '', notice: '', unavailable: false, readFailed: false,
    evidence: {} as Record<string,string>, actual: {} as Record<string,string>, assignee: {} as Record<string,string>,
    pending: null as { key: string; input: RoutingCommand } | null
  })
  let generation = 0, readGeneration = 0
  const identity = () => { const c = deps.context(); return c ? [c.id,c.actor,c.session].join(':') : '' }
  const valid = (token: number, key: string) => generation === token && identity() === key && deps.canRead()
  const stages = computed(() => orderedRoutingStages(state.execution?.stages ?? []))
  const selectedStage = computed(() => stages.value.find(stage => stage.id === state.stageId)
    ?? stages.value.find(stage => ['READY', 'IN_PROGRESS'].includes(stage.state)) ?? stages.value[0])
  const planning = computed(() => deps.canPlan() && !state.readFailed)
  const proposal = computed<RoutingProposal>(() => ({
    expectedCaseVersion: deps.context()?.version ?? -1,
    legs: state.legs.map(l=>({...l, shipment:l.shipment || null, serviceLineId:l.serviceLineId || null})),
    entryHubServiceLineId: state.entryHubServiceLineId || null
  }))
  const previewCurrent = computed(() => routingPreviewCurrent(state.plan,state.previewKey,proposal.value))
  const canPrepare = computed(() => planning.value && deps.canPrepare() && previewCurrent.value && state.plan?.requiresReview === false && !state.busy)
  function reset() {
    generation++; readGeneration++
    Object.assign(state,{open:false,stageId:'',execution:null,plan:null,legs:[],entryHubServiceLineId:'',previewKey:'',locations:[],teams:[],names:{},loading:false,catalogLoading:false,busy:false,error:'',catalogError:'',notice:'',unavailable:false,readFailed:false,evidence:{},actual:{},assignee:{},pending:null})
  }
  async function refresh() {
    const c = deps.context()
    if (!c || !deps.canRead()) { reset(); return }
    const token = generation, key = identity(), read = ++readGeneration
    const current = () => valid(token,key) && read === readGeneration
    state.loading = true
    try {
      const result = await api.routingExecution(c.id)
      if (!current()) return
      state.execution = result; state.unavailable = false; state.readFailed = false
      const ids = [...new Set(result.stages.flatMap(s=>s.assigneeId && !state.names[s.assigneeId] ? [s.assigneeId] : []))]
      if(ids.length) void api.auditActors(ids).then(names=>{if(current()) Object.assign(state.names,Object.fromEntries(names.items.map(p=>[p.id,p.displayName || p.userName])))}).catch(()=>{})
    } catch (cause) {
      if (!current()) return
      state.execution = null
      state.unavailable = cause instanceof ApiError && cause.status === 404
      state.readFailed = !state.unavailable
      if (!state.unavailable) { state.error = failure(cause); state.plan = null; state.previewKey = ''; state.legs = []; state.entryHubServiceLineId = ''; state.locations = []; state.teams = []; state.names = {}; state.pending = null; state.evidence = {}; state.actual = {}; state.assignee = {} }
    } finally { if (current()) state.loading = false }
  }
  async function loadCatalogs() {
    const c = deps.context(), token = generation, key = identity()
    if (!c || !valid(token,key) || state.catalogLoading) return
    state.catalogLoading = true; state.catalogError = ''
    try {
      if (deps.canPlan()) {
        try { const options = await deps.locations(); if(valid(token,key)) state.locations = options }
        catch { if(valid(token,key)) state.catalogError = 'No se pudo consultar el catálogo de terminales autorizado.' }
      }
      if (deps.canAssign()) {
        try { const teams = await api.teams(); if(valid(token,key)) state.teams = teams.filter(t=>t.companyId===c.companyId && t.isActive) }
        catch { if(valid(token,key)) state.catalogError += ' No se pudieron consultar los equipos autorizados.' }
      }
      const ids = [...new Set([...state.teams.flatMap(t=>t.members.map(m=>m.userId)),...stages.value.flatMap(s=>s.assigneeId?[s.assigneeId]:[])])]
      if (ids.length) {
        try { const names = await api.auditActors(ids); if(valid(token,key)) state.names = Object.fromEntries(names.items.map(p=>[p.id,p.displayName || p.userName])) }
        catch { /* ID real sigue visible si no hay permiso de consulta de nombres. */ }
      }
    } finally { if(valid(token,key)) state.catalogLoading = false }
  }
  async function show() {
    state.open = !state.open
    if (!state.open) return
    if (!state.readFailed) await loadCatalogs()
  }
  function addLeg() {
    state.legs.push({id:crypto.randomUUID(),fromLocationId:state.legs.at(-1)?.toLocationId || '',toLocationId:'',transport:'',destinationKind:'NONE',serviceLineId:null,shipment:null})
  }
  function removeLeg(index: number) { state.legs.splice(index,1) }
  async function preview(existing = false) {
    const c = deps.context(), token = generation, key = identity()
    if (!c || !planning.value || state.busy || state.loading) return
    state.busy = true; state.error = ''; state.notice = ''; state.previewKey = ''
    const request = structuredClone(proposal.value)
    try {
      const result = existing ? await api.routingPlan(c.id) : await api.previewRoutingPlan(c.id,request)
      if (!valid(token,key)) return
      state.plan = result
      if (!existing) state.previewKey = routingProposalKey(request)
      else state.notice = 'Vista del plan calculado por el servidor. Para preparar o revisar, confirma una propuesta explícita.'
    } catch(cause) { if(valid(token,key)) { state.plan = null; state.error = failure(cause); if(cause instanceof ApiError && cause.status===409) { await refresh(); if(valid(token,key)) await deps.refreshCase() } } }
    finally { if(valid(token,key)) state.busy = false }
  }
  async function prepare() {
    const c = deps.context(), token = generation, key = identity()
    if (!c || !canPrepare.value || state.loading) return
    const request = structuredClone(proposal.value)
    state.busy = true; state.error = ''; state.notice = ''
    try {
      const result = await api.prepareRoutingPlan(c.id,request)
      if (!valid(token,key)) return
      state.previewKey = ''
      if (!isRoutingPreparationReceipt(result)) { state.plan = result; state.error = 'El servidor no confirmó la preparación. Consulta los motivos de revisión.'; return }
      state.plan = null; state.notice = 'Ruta confirmada por el servidor: '+result.state
      await refresh(); if(valid(token,key)) await deps.refreshCase()
    } catch(cause) { if(valid(token,key)) { state.error = failure(cause); state.previewKey = ''; if(cause instanceof ApiError && cause.status===409) { await refresh(); if(valid(token,key)) await deps.refreshCase() } } }
    finally { if(valid(token,key)) state.busy = false }
  }
  const checkKey = (stage: RoutingStage, check: RoutingCheck) => stage.id+':'+check.code
  function canAct(stage: RoutingStage, action: RoutingCommand['action']) {
    if (!state.execution || state.execution.state !== 'ACTIVE' || stage.canEdit !== true || state.execution.requiresReview || state.loading || state.busy || state.readFailed) return false
    if (state.execution.caseVersion !== deps.context()?.version) return false
    return action === 'CHECK' ? deps.canCheck() : action === 'ASSIGN' ? deps.canAssign() : deps.canTransfer() && (stage.kind !== 'ORIGIN' || deps.canOriginTransfer())
  }
  function memberOptions(stage: RoutingStage): Option[] {
    return (state.teams.find(team=>team.id===stage.teamId)?.members ?? []).filter(m=>m.isAvailable).map(m=>({value:m.userId,label:state.names[m.userId] || m.userId}))
  }
  async function command(stage: RoutingStage, action: RoutingCommand['action'], check?: RoutingCheck) {
    const c = deps.context(), execution = state.execution, token = generation, key = identity()
    if (!c || !execution || !canAct(stage,action)) return
    let fields: Pick<RoutingCommand,'ruleCode'|'evidence'|'actualAt'|'userId'> = {}
    if(action==='CHECK' && check) {
      if(check.completedBy || check.transitionOnly) return
      const k=checkKey(stage,check), evidence=state.evidence[k]?.trim(), actual=state.actual[k]
      if(!evidence || (check.requiresActual && (!actual || !Number.isFinite(Date.parse(actual))))) return
      fields={ruleCode:check.code,evidence,...(check.requiresActual && actual ? {actualAt:new Date(actual).toISOString()} : {})}
    } else if(action==='ASSIGN') {
      const userId=state.assignee[stage.id]; if(!userId) return
      fields={userId}
    }
    const payload={...routingCommandVersions(execution,stage),action,...fields}
    const fingerprint=JSON.stringify([stage.id,payload])
    const input=state.pending?.key===fingerprint ? {...state.pending.input} : {...payload,requestId:crypto.randomUUID()}
    state.pending={key:fingerprint,input}
    state.busy=true; state.error=''; state.notice=''
    try {
      await api.routingStageCommand(c.id,stage.id,input)
      if(!valid(token,key)) return
      state.pending=null; state.notice='Movimiento confirmado por el servidor.'
      if(check) { delete state.evidence[checkKey(stage,check)]; delete state.actual[checkKey(stage,check)] }
      await refresh(); if(valid(token,key)) await deps.refreshCase()
    } catch(cause) {
      if(!valid(token,key)) return
      state.error=failure(cause)
      if(cause instanceof ApiError && cause.status && cause.status<500) state.pending=null
      if(cause instanceof ApiError && [401,403,404,409].includes(cause.status ?? 0)) { await refresh(); if(valid(token,key)) await deps.refreshCase() }
    } finally { if(valid(token,key)) state.busy=false }
  }
  watch([identity,deps.canRead],()=>{reset(); if(deps.canRead() && deps.context()) void refresh()},{immediate:true})
  watch(() => stages.value.some(stage => ['READY', 'IN_PROGRESS'].includes(stage.state)) && deps.canAssign(), available => {
    if (available && state.teams.length === 0) void loadCatalogs()
  })
  watch(()=>deps.context()?.version,(version,old)=>{ if(version!==old && deps.canRead() && deps.context()) void refresh() })
  return {state,stages,selectedStage,planning,previewCurrent,canPrepare,show,refresh,reset,loadCatalogs,addLeg,removeLeg,preview,prepare,checkKey,canAct,memberOptions,command}
}
