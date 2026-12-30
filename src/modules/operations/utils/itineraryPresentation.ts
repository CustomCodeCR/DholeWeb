import type { OperationsItinerary, OperationsItineraryLeg, OperationsLegEstimatePatch, OperationsRouteOverviewLeg } from '../services/operationsApi'

export function currentItinerary(response: OperationsItinerary | null, caseId?: string, version?: number) {
  return response?.enabled && response.caseId === caseId && response.caseVersion === version ? response : null
}

/** Only server-authorized destination sections. Never derive one from the
 * transit route or a country name in an opening/quote. */
export function destinationSections(response: OperationsItinerary | null) {
  return [...(response?.destinations ?? [])].sort((a, b) => a.sequence - b.sequence)
}

export function formatLegEstimate(value: string | null, offset: number | null): string {
  if (!value) return ''
  const instant = Date.parse(value)
  if (!Number.isFinite(instant)) return ''
  if (offset == null || !Number.isInteger(offset) || Math.abs(offset) > 840) return new Date(instant).toISOString()
  const local = new Date(instant + offset * 60_000).toISOString().slice(0, -1)
  const magnitude = Math.abs(offset)
  return local + (offset < 0 ? '-' : '+') + String(Math.floor(magnitude / 60)).padStart(2, '0') + ':' + String(magnitude % 60).padStart(2, '0')
}

/** A calendar date reflects the stored local offset, never the browser's timezone. */
export function formatLegCalendarDate(value: string | null | undefined, offset: number | null | undefined): string {
  return formatLegEstimate(value ?? null, offset ?? null).slice(0, 10)
}

export interface LegEstimateDraft { legId: string; caseVersion: number; legVersion: number; etd: string; eta: string; initialEtd: string; initialEta: string }
export function estimateDraft(leg: OperationsItineraryLeg, caseVersion: number): LegEstimateDraft {
  const etd = formatLegCalendarDate(leg.estimatedDepartureAtUtc, leg.estimatedDepartureOffsetMinutes)
  const eta = formatLegCalendarDate(leg.estimatedArrivalAtUtc, leg.estimatedArrivalOffsetMinutes)
  return { legId: leg.id, caseVersion, legVersion: leg.version, etd, eta, initialEtd: etd, initialEta: eta }
}

const isCalendarDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value

export function buildLegEstimatePatch(response: OperationsItinerary | null, draft: LegEstimateDraft): OperationsLegEstimatePatch | null {
  const leg = response?.transit.find(x => x.id === draft.legId) ?? response?.sharedPlanningLegs?.find(x => x.id === draft.legId)
  if (!response?.enabled || !leg?.canEditEstimates || response.caseVersion !== draft.caseVersion ||
    leg.version !== draft.legVersion) return null
  const patch: OperationsLegEstimatePatch = { expectedCaseVersion: draft.caseVersion, expectedLegVersion: draft.legVersion }
  if (draft.etd !== draft.initialEtd) {
    if (draft.etd && !isCalendarDate(draft.etd)) return null
    patch.etd = draft.etd
  }
  if (draft.eta !== draft.initialEta) {
    if (draft.eta && !isCalendarDate(draft.eta)) return null
    patch.eta = draft.eta
  }
  if (draft.etd && draft.eta && draft.eta < draft.etd) return null
  return patch.etd !== undefined || patch.eta !== undefined ? patch : null
}

/** Group only approved server-provided fields. Unknown codes are retained rather
 * than guessed or discarded. Inherited values never become editable profile fields. */
const destinationPhases = [
  {key:'arrival',title:'1. Arribo y descarga', fields: {
    ARRIVAL:'Arribo efectivo', TERMINAL:'Terminal de llegada', ARRIVAL_TERMINAL:'Terminal de llegada',
    DISCHARGE:'Descarga', DISCHARGE_DATE:'Fecha de descarga', WAREHOUSE:'Almacén fiscal o general',
    PLANNED_WAREHOUSE_ENTRY:'Fecha programada de ingreso', ACTUAL_WAREHOUSE_ENTRY:'Fecha real de ingreso',
    WAREHOUSE_ENTRY_REFERENCE:'Referencia de ingreso', ESTIMATED_DECONSOLIDATION:'Fecha estimada de desconsolidación',
    ACTUAL_DECONSOLIDATION:'Fecha real de desconsolidación', DECONSOLIDATION_REFERENCE:'Referencia de desconsolidación',
  }},
  {key:'free-days',title:'2. Días libres y devolución de equipo', fields:{
    FREE_DAYS:'Días libres negociados', FREE_DAYS_START:'Inicio de días libres', FREE_DAYS_EXPIRY:'Vencimiento de días libres',
    FREE_DAYS_REMAINING:'Días libres restantes', FREE_DAYS_ALERT:'Alerta de vencimiento',
    PLANNED_EQUIPMENT_RETURN:'Fecha programada de devolución', ACTUAL_EQUIPMENT_RETURN:'Fecha real de devolución',
    EQUIPMENT_RETURN_LOCATION:'Lugar de devolución', EQUIPMENT_RETURN_PROOF:'Comprobante de devolución', SURCHARGES:'Sobrecostos',
  }},
  {key:'customs',title:'3. Aduanas y liberaciones',fields:{
    CUSTOMS_AGENCY:'Agencia aduanal', CUSTOMS_DECLARATION:'Número de declaración aduanera',
    CUSTOMS_STATUS:'Estado de trámite aduanal', CUSTOMS_SUBMISSION_DATE:'Fecha de presentación',
    CUSTOMS_RELEASE_DATE:'Fecha de liberación aduanal', CUSTOMS_RELEASE_PROOF:'Evidencia de liberación aduanal',
    RELEASE:'Liberación', DOCUMENTARY_RELEASE:'Liberación documental', DOCUMENTARY_RELEASE_DATE:'Fecha de liberación documental',
    DOCUMENTARY_EVIDENCE:'Evidencia documental', TRANSIT_DOCUMENTS:'Documentos de tránsito',
  }},
  {key:'delivery',title:'4. Transporte local y entrega',fields:{
    ROAD_TRANSPORT:'Transporte terrestre', LOCAL_CARRIER:'Transportista local', PICKUP_LOCATION:'Lugar de retiro',
    DELIVERY_ADDRESS:'Dirección de entrega', DELIVERY_CONTACT:'Contacto de entrega',
    PLANNED_PICKUP:'Fecha programada de retiro', ACTUAL_PICKUP:'Fecha real de retiro',
    PLANNED_DELIVERY:'Fecha programada de entrega', ACTUAL_DELIVERY:'Fecha real de entrega',
    DELIVERY_RECIPIENT:'Persona que recibe', DELIVERY_PROOF:'Comprobante de entrega', DELIVERY_NOTES:'Observaciones de entrega',
    SEAL:'Marchamo', DEPARTURE:'Salida del tramo',
  }},
] as const

const destinationDateCodes = new Set(['DISCHARGE_DATE','PLANNED_WAREHOUSE_ENTRY','ACTUAL_WAREHOUSE_ENTRY','ESTIMATED_DECONSOLIDATION','ACTUAL_DECONSOLIDATION','FREE_DAYS_START','PLANNED_EQUIPMENT_RETURN','ACTUAL_EQUIPMENT_RETURN','CUSTOMS_SUBMISSION_DATE','CUSTOMS_RELEASE_DATE','PLANNED_PICKUP','ACTUAL_PICKUP','PLANNED_DELIVERY','ACTUAL_DELIVERY'])
export function destinationFieldType(code: string): 'date' | 'text' {
  return destinationDateCodes.has(code) ? 'date' : 'text'
}

export function destinationFieldGroups(codes: readonly string[]) {
  const remaining = new Set(codes)
  const groups = destinationPhases.map(phase => ({
    key:phase.key as string, title:phase.title as string,
    fields:Object.entries(phase.fields).filter(([code]) => remaining.delete(code)).map(([code,label]) => ({code,label:label as string})),
  }))
  if (remaining.size) groups.push({key:'other',title:'5. Requisitos adicionales del perfil',fields:[...remaining].map(code=>({code,label:code}))})
  return groups
}

/** Date-only arithmetic: no browser-local timezone conversion or invented counting convention. */
export function destinationFreeDayStatus(quotedDays: number | null, unit: {start:string|null;counting:string|null;authorizedDays:number|null;conditionDocumentId:string|null;actualReturn:string|null}, today:string, approvedConditionIds: readonly string[]) {
  const days=unit.authorizedDays!=null ? (unit.conditionDocumentId && approvedConditionIds.includes(unit.conditionDocumentId) ? unit.authorizedDays : null) : quotedDays
  const date=(raw:string|null) => {
    if(!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
    const n=Date.parse(raw+'T00:00:00Z')
    return Number.isFinite(n) && new Date(n).toISOString().slice(0,10)===raw ? n : null
  }
  const start=date(unit.start), end=date(unit.actualReturn || today)
  if(days==null || !Number.isInteger(days) || days<0 || days>365 || start==null || end==null || !['CALENDAR_INCLUSIVE','CALENDAR_EXCLUSIVE'].includes(unit.counting || ''))
    return {days,expiry:null,remaining:null,alert:'PENDING'}
  const due=start+(unit.counting==='CALENDAR_INCLUSIVE'?Math.max(0,days-1):days)*86400000
  const remaining=(due-end)/86400000
  return {days,expiry:new Date(due).toISOString().slice(0,10),remaining,
    alert:unit.actualReturn?(remaining<0?'RETURNED_LATE':'RETURNED'):remaining<0?'EXPIRED':remaining===0?'DUE_TODAY':remaining<=3?'DUE_SOON':'OK'}
}

/** The server supplies a per-leg association, never inherited from the opening. */
export function hubLegLabel(leg: Pick<OperationsRouteOverviewLeg, 'sequence' | 'fromCountryCode' | 'consolidationReference' | 'mblReference'>): string {
  const base = leg.sequence === 1 ? 'Ruta inicial' : leg.fromCountryCode === 'PA' ? 'HUB Panamá' : leg.fromCountryCode === 'CR' ? 'HUB CRC' : 'Conexión'
  return [base, leg.consolidationReference?.trim() ? 'Consolidado ' + leg.consolidationReference.trim() : null,
    leg.mblReference?.trim() ? 'MBL ' + leg.mblReference.trim() : null].filter(Boolean).join(' · ')
}

export interface PolCorrectionDraft {
  caseId: string; version: number; selected: {id:string;code:string;label:string} | null; reason: string
}
export function buildPolCorrectionPayload(draft: PolCorrectionDraft | null, caseId?: string, version?: number, generalEdit = true) {
  const reason=draft?.reason.trim()
  if (!draft?.selected || draft.caseId!==caseId || draft.version!==version || !reason || reason.length>1000) return null
  return {expectedVersion:draft.version,generalEdit,route:{pol:draft.selected},routeCorrectionReason:reason}
}

export type HubStop = { id:string; countryCode:string; terminalType:string }
export function buildStandardHubLegs(countries:readonly string[], stops:readonly HubStop[], services:readonly string[],
  stages:readonly {id:string;departmentCode:string;status:string}[], transitId:string, shipment:string) {
  if(!transitId||countries.length<2||countries.length>4||stops.length!==countries.length||
    services.length!==countries.length-2||services.some(x=>!x)||new Set(services).size!==services.length||
    new Set(stops.map(x=>x.id)).size!==stops.length||stops.some((x,i)=>!x.id||x.countryCode!==countries[i])) return null
  if(!['FCL','LCL','LTL'].includes(shipment)) return null
  const department=(country:string)=>country==='PA'?'PANAMA':country==='CR'?'COSTA_RICA':'DESTINO_'+country
  const legs=[]
  for(let i=0;i<stops.length-1;i++){
    const from=stops[i],to=stops[i+1],final=i===stops.length-2
    if(!from||!to)return null
    const service=final?null:services[i]
    if(!final&&!service)return null
    const mode=shipment==='LTL'||i>0?'ROAD':'MARITIME'
    if(mode==='MARITIME'?(from.terminalType!=='CY'||to.terminalType!=='CY'):!['SD','CY','APT'].includes(from.terminalType)||!['SD','CY','APT'].includes(to.terminalType))return null
    const receiver=stages.find(x=>x.departmentCode===department(to.countryCode)&&x.status==='WAITING_ARRIVAL')
    if(!receiver)return null
    legs.push({fromLocationId:from.id,toLocationId:to.id,transportCode:mode,transitStageId:transitId,
      destinationKind:final?'FINAL' as const:'ENTRY_TRANSFER' as const,destinationStageId:receiver.id,destinationServiceLineId:service??null})
  }
  return legs
}
