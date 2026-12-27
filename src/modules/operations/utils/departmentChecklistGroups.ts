// Presentation only: rule codes come from OperationsChecklistPolicy.
export interface ChecklistPhase { key: string; title: string; codes: readonly string[] }
export const originTimelinePhases: readonly (ChecklistPhase & { order: number })[] = [
  { key: 'nomination', title: 'Nominación', order: -10, codes: ["ORIGIN_2027_NOMINATION", "ORIGIN_2027_CONTACT", "ORIGIN_2027_ROUTE", "ORIGIN_2027_TER_01", "ORIGIN_2027_INSTRUCTIONS"] },
  { key: 'preparation', title: 'Preparación', order: 8, codes: ["ORIGIN_2027_CRD", "ORIGIN_2027_TER_03", "ORIGIN_2027_AER_01", "ORIGIN_2027_AER_05", "ORIGIN_2027_AER_10", "ORIGIN_2027_DG_ACCEPTANCE", "ORIGIN_2027_PICKUP_TRANSPORT", "PICKUP", "IMO", "OVERWEIGHT", "ORIGIN_2027_MEASUREMENTS", "ORIGIN_2027_TER_04", "ORIGIN_2027_WAREHOUSE", "ORIGIN_2027_STACKABILITY", "ORIGIN_2027_CHARGEABLE_WEIGHT", "ORIGIN_2027_LCL_CHARGEABLE_WEIGHT", "ORIGIN_2027_USA_RECEIPT", "ORIGIN_2027_USA_CONSOL_PENDING", "ORIGIN_2027_LCL_CAPACITY", "ORIGIN_WEIGHT", "EQUIPMENT", "NON_STACKABLE"] },
  { key: 'booking', title: 'Reserva', order: 19, codes: ["ORIGIN_2027_SPACE", "ORIGIN_2027_FLIGHT", "ORIGIN_2027_ROAD_CARRIER", "ORIGIN_BOOKING"] },
  { key: 'cutoffs', title: 'Cutoffs', order: 49, codes: ["ORIGIN_2027_CUTOFF", "ORIGIN_2027_SI", "ORIGIN_2027_VGM", "ORIGIN_2027_CY", "ORIGIN_2027_AER_08"] },
  { key: 'itinerary', title: 'Itinerario', order: 59, codes: ["ORIGIN_2027_TER_08", "ORIGIN_2027_AER_11", "ORIGIN_2027_USA_PRO", "ORIGIN_2027_USA_TRACKING", "ORIGIN_PLANNING"] },
  { key: 'documentation', title: 'Documentación', order: 79, codes: ["ORIGIN_2027_ORIGIN_DOCUMENTS", "ORIGIN_2027_DRAFT", "ORIGIN_2027_TER_07", "ORIGIN_2027_EXPORT_CUSTOMS", "ORIGIN_2027_USA_POD", "AIR_DOCS", "LAND_DOCS", "ORIGIN_2027_STUFFING", "ORIGIN_2027_CONSOLIDATION_CLOSE", "CONSOLIDATION"] },
  { key: 'commercial', title: 'Revisión comercial', order: 89, codes: ["ORIGIN_2027_COSTS", "ORIGIN_2027_FREE_DAYS"] },
  { key: 'departure', title: 'Salida', order: 93, codes: ["ORIGIN_2027_ON_BOARD", "ORIGIN_DEPARTURE"] },
  { key: 'handover', title: 'Transferencia', order: 98, codes: ["ORIGIN_2027_PREALERT", "ORIGIN_2027_HANDOVER", "ORIGIN_2027_TER_11", "ROUTING_HANDOFF"] },
]
const phases: Record<string, readonly ChecklistPhase[]> = {
  APERTURAS: [
    { key: 'opening', title: 'Revisión de apertura', codes: ['OPENING_REVIEW'] },
    { key: 'documents', title: 'Documentación y expediente', codes: ['OPENING_2027_INITIAL_DOCS','OPENING_2027_DIGITAL_FILE'] },
    { key: 'services', title: 'Validación de servicios', codes: [] },
  ],
  COORDINACION_ORIGEN: originTimelinePhases,
  TRANSITO: [
    { key: 'handover', title: 'Recepción e itinerario', codes: ['TRANSIT_2027_HANDOVER','TRANSIT_2027_ESTIMATES','TRANSIT_2027_ITINERARY','TRANSIT_2027_BIMODAL_BOOKING'] },
    { key: 'tracking', title: 'Seguimiento e incidencias', codes: ['TRANSIT_TRACKING','TRANSIT_2027_INCIDENTS','TRANSIT_2027_ROLLOVERS','TRANSIT_2027_CONNECTIONS','TRANSIT_2027_CONNECTION_REVIEW','TRANSIT_2027_TER_10','TRANSIT_2027_DELAY_NOTICE'] },
    { key: 'arrival', title: 'Arribo y transferencia', codes: ['ROUTE_ARRIVAL','ROUTING_HANDOFF','TRANSIT_2027_ARRIVAL_NOTICE','TRANSIT_2027_DESTINATION_HANDOVER'] },
  ],
  DESTINO: [
    { key: 'arrival', title: 'Arribo y descarga', codes: ['DES-13','DES-14','DES-15','DES-16','DES-17','DES-01','DES-02','DES-03','CRC-01','CRC-02'] },
    { key: 'free-days', title: 'Días libres y equipo', codes: ['DES-04','DES-09','CRC-05'] },
    { key: 'customs', title: 'Aduanas y liberaciones', codes: ['DES-05','DES-18','DES-06','CRC-03'] },
    { key: 'delivery', title: 'Transporte local y entrega', codes: ['DES-07','DES-08','CRC-04','DELIVERY','DESTINATION_FTL_TER_12'] },
    { key: 'closure', title: 'Incidencias y transferencia', codes: ['ROUTE_LOCAL_EXECUTION','ROUTING_HANDOFF','DES-10','DES-11','DES-19','CRC-06','CRC-07','CRC-08','DES-12'] },
  ],
  REGIONAL: [
    { key: 'coordination', title: 'Cobertura y coordinación regional', codes: ['REG-01','REG-02','REG-03'] },
    { key: 'border', title: 'Control fronterizo', codes: ['REG-BORDER'] },
    { key: 'arrival', title: 'Arribo y descarga', codes: ['DES-13','DES-14','DES-15','DES-16','DES-17','DES-01','DES-02','DES-03'] },
    { key: 'customs', title: 'Aduanas y liberaciones', codes: ['DES-05','DES-18','DES-06','REG-05','REG-06'] },
    { key: 'warehouse', title: 'Almacenaje', codes: ['REG-07'] },
    { key: 'delivery', title: 'Recolección, transporte y entrega', codes: ['REG-04','DES-07','DES-08','REG-08','DELIVERY','DESTINATION_FTL_TER_12'] },
    { key: 'connection', title: 'Seguimiento y conexión regional', codes: ['REG-09','REG-10'] },
    { key: 'free-days', title: 'Días libres y equipo', codes: ['DES-04','DES-09'] },
    { key: 'closure', title: 'Incidencias y transferencia', codes: ['ROUTE_LOCAL_EXECUTION','ROUTING_HANDOFF','DES-10','DES-11','DES-19','REG-11','DES-12'] },
  ],
  PANAMA: [
    { key: 'arrival', title: 'Arribo, puerto y almacenes', codes: ['DES-13','DES-14','DES-15','DES-16','DES-17','DES-01','DES-02','DES-03','PAN-02'] },
    { key: 'customs', title: 'Aduanas, TI y DMC', codes: ['DES-05','DES-18','DES-06','PAN-03','PAN-04','PAN-06'] },
    { key: 'delivery', title: 'Transporte local y traspasos', codes: ['DES-07','PAN-01','PAN-05','DELIVERY','DESTINATION_FTL_TER_12'] },
    { key: 'connection', title: 'Entrega o conexión multimodal', codes: ['DES-08','PAN-07','PAN-10'] },
    { key: 'free-days', title: 'Días libres y equipo', codes: ['DES-04','DES-09','PAN-09'] },
    { key: 'closure', title: 'Incidencias y liquidación operativa', codes: ['ROUTE_LOCAL_EXECUTION','ROUTING_HANDOFF','DES-10','DES-11','DES-19','PAN-11','PAN-08','DES-12'] },
  ],
  COSTA_RICA: [
    { key: 'arrival', title: 'Arribo y descarga', codes: ['DES-13','DES-14','DES-15','DES-16','DES-17','DES-01','DES-02','DES-03'] },
    { key: 'warehouse', title: 'Almacén y desconsolidación', codes: ['CRC-01','CRC-02'] },
    { key: 'customs', title: 'Aduanas y liberaciones', codes: ['DES-05','DES-18','DES-06','CRC-03'] },
    { key: 'delivery', title: 'Transporte local y entrega', codes: ['DES-07','DES-08','CRC-04','DELIVERY','DESTINATION_FTL_TER_12'] },
    { key: 'free-days', title: 'Días libres y equipo', codes: ['DES-04','DES-09','CRC-05'] },
    { key: 'closure', title: 'Incidencias y transferencia', codes: ['ROUTE_LOCAL_EXECUTION','ROUTING_HANDOFF','DES-10','DES-11','DES-19','CRC-06','CRC-07','CRC-08','DES-12'] },
  ],
  DOCUMENTACION: [
    { key: 'drafts', title: 'Confección y revisión de documentos', codes: ['DOC_2027_SEA_DRAFT','DOC_2027_AIR_DRAFT','DOC_2027_ROAD_DRAFT','DOC_2027_DRAFT_REVIEW','DOC_2027_SEA_ORIGINAL','DOC_2027_AIR_ORIGINAL','DOC_2027_ROAD_ORIGINAL'] },
    { key: 'release', title: 'Liberación y trazabilidad', codes: ['DOC_2027_SEA_RELEASE','DOC_2027_RELEASE','DOC_2027_TRACEABILITY'] },
    { key: 'record', title: 'Expediente y coordinación', codes: ['DOC_2027_DIGITAL_FILE','DOC_2027_COORDINATION','DOC_2027_STATUS'] },
  ],
}
// Destination form phases use the checklist's own group order. The API still
// decides which fields, services and checks apply; this only sorts visible cards.
const destinationFormChecklistPhases: Record<string, readonly number[]> = {
  coordination: [15], border: [16], arrival: [1,9], warehouse: [6,7,17],
  customs: [3,10,11,19], delivery: [4,12], connection: [13,18],
  'free-days': [2], closure: [5,14,8],
}
export function orderDestinationFormPhases(department: string, visible: readonly number[]): number[] {
  const order = (phases[department] ?? phases.DESTINO!).flatMap(item => destinationFormChecklistPhases[item.key] ?? [])
  const rank = (phase: number) => {
    const index = order.indexOf(phase)
    return index < 0 ? order.length : index
  }
  return [...visible].sort((a, b) => rank(a) - rank(b))
}

export function checklistPhaseGroups<T extends { code: string | null }>(department: string, rows: readonly T[]) {
  const phaseDepartment = department === 'DESTINO_PA' ? 'PANAMA' : department === 'DESTINO_CR' ? (rows.some(row => row.code?.startsWith('REG-')) ? 'REGIONAL' : 'COSTA_RICA') : /^DESTINO_(GT|SV|HN|NI|CO|CW)$/.test(department) ? 'REGIONAL' : department.startsWith('DESTINO_') ? 'DESTINO' : department
  const definitions = [...(phases[phaseDepartment] ?? []), { key: 'other', title: 'Otras actividades', codes: [] }]
  const buckets = new Map(definitions.map(phase => [phase.key, [] as T[]]))
  for (const row of rows) {
    const phase = department === 'APERTURAS' && row.code?.startsWith('SERVICE:')
      ? definitions.find(item => item.key === 'services')
      : definitions.find(item => row.code !== null && item.codes.includes(row.code))
    buckets.get(phase?.key ?? 'other')!.push(row)
  }
  return definitions.map(phase => {
    const rank = (row: T) => { const i = row.code === null ? -1 : phase.codes.indexOf(row.code); return i < 0 ? phase.codes.length : i }
    return { key: phase.key, title: phase.title, rows: [...buckets.get(phase.key)!].sort((a,b) => rank(a) - rank(b)) }
  }).filter(phase => phase.rows.length > 0)
}

/** Remove display-only numbering, keeping rule codes and task identity intact. */
export function checklistDisplayTitle(title: string): string {
  return title.replace(/^\s*[A-Z]{2,12}-\d{1,4}\s*[·:–—-]\s*/u, '').trim() || title
}

// Shared timeline presentation uses the existing checklist categories. The
// server remains the authority for applicable tasks, scopes and transitions.
export function operationalTimelinePhases(department: 'COORDINACION_ORIGEN' | 'TRANSITO') {
  if (department === 'COORDINACION_ORIGEN') return originTimelinePhases
  return phases.TRANSITO!.map((phase, index) => ({ ...phase, order: [-10, 19, 90][index]! }))
}
export function destinationTimelineCategory(phase: number): string | undefined {
  return Object.keys(destinationFormChecklistPhases).find(key => destinationFormChecklistPhases[key]!.includes(phase))
}

/** Group the applicable form cards under the same numbered checklist headings. */
export function destinationTimelineGroups(department: string, visible: readonly number[]) {
  const definitions = phases[department] ?? phases.DESTINO!
  const grouped = new Map<string, { key: string; title: string; phases: number[] }>()
  for (const phase of orderDestinationFormPhases(department, visible)) {
    const key = destinationTimelineCategory(phase) ?? 'phase-' + phase
    const title = definitions.find(definition => definition.key === key)?.title
      ?? Object.values(phases).flat().find(definition => definition.key === key)?.title
      ?? 'Fase operativa'
    const group = grouped.get(key) ?? { key, title, phases: [] }
    group.phases.push(phase)
    grouped.set(key, group)
  }
  return [...grouped.values()]
}

type DestinationReferenceRule = { stageId: string; teamId: string; code: string; title: string }
type DestinationReferenceSection = { stageId: string; stageStatus: string; checks: readonly { code: string; title: string }[] }

/** Preview only server-supplied rule definitions, not task identities or execution permissions. */
export function destinationReferencePlans(
  sections: readonly DestinationReferenceSection[],
  registered: readonly { caseStageId: string | null; ruleCode: string | null }[],
  teamPlans: readonly DestinationReferenceRule[],
  fallbackDepartment: string,
  references: readonly { departmentCode: string; code: string; title: string; count: number }[],
): DestinationReferenceRule[] {
  const plans = new Map<string, DestinationReferenceRule>()
  const actual = new Set(registered.map(task => task.caseStageId + ':' + task.ruleCode))
  const add = (plan: DestinationReferenceRule) => {
    const key = plan.stageId + ':' + plan.code
    if (!actual.has(key) && !plans.has(key)) plans.set(key, plan)
  }
  teamPlans.forEach(add)
  for (const section of sections) {
    if (['COMPLETED','SKIPPED','CANCELLED'].includes(section.stageStatus)) continue
    for (const check of section.checks) add({ stageId: section.stageId, teamId: '', code: check.code, title: check.title })
  }
  if (!sections.length && !plans.size && !registered.length) {
    for (const reference of references.filter(row => row.departmentCode === fallbackDepartment))
      add({ stageId: 'reference:' + fallbackDepartment, teamId: '', code: reference.code, title: reference.title })
  }
  return [...plans.values()]
}

export function destinationReferenceSteps(department: string, rules: readonly { code: string }[]) {
  const groups = checklistPhaseGroups(department, rules)
  const definitions = phases[department] ?? phases.DESTINO!
  // Even before the server can provide rules, show the standard phase structure,
  // without fabricating applicable tasks or reporting false completion.
  const visible = groups.length ? groups : definitions.map(phase => ({ ...phase, rows: [] }))
  return visible.map((group, index) => ({
    key: group.key, title: group.title, id: String(index + 1).padStart(2, '0'),
    order: index * 20 + 10, total: 0, completed: 0, planned: group.rows.length,
  }))
}
