import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { summaryMeasure, isPendingOperationsTask, operationsChecklistProgress, collaborationTaskTeam, commercialComparisonCounts, isOperationsCaseOnHold, summaryLifecycleSteps, summaryDepartmentState, summaryTaskIdentity, nextSummaryMilestone, summaryGroupCode, summaryOperationLabel, summaryLocationLabels, assignedChecklistTeams, scopedChecklistTasks, summaryRoutePoints, documentationReferencePlans } from '../src/modules/operations/utils/caseOverview.ts'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('missing measurements are not zero and units are displayed together', () => {
  assert.equal(summaryMeasure('', 'KG'), '')
  assert.equal(summaryMeasure('100', 'LB'), '100 LB')
  assert.equal(summaryMeasure('35.315', 'CFT'), '35.315 CFT')
  assert.equal(summaryMeasure('0', 'KG'), '0 KG')
})
test('pending tasks exclude completed and cancelled tasks', () => {
  assert.equal(isPendingOperationsTask({status:'PENDING',completedAtUtc:null}), true)
  assert.equal(isPendingOperationsTask({status:'COMPLETED',completedAtUtc:null}), false)
  assert.equal(isPendingOperationsTask({status:'CANCELLED',completedAtUtc:null}), false)
  assert.equal(isPendingOperationsTask({status:'PENDING',completedAtUtc:'2026-11-26'}), false)
})
test('compact drawer excludes operational detail and full summary retains authoritative completeness', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const drawer = read('src/modules/operations/views/OperationsCasesView.vue')
  assert.ok(detail.includes('title="Información logística"') && detail.includes('title="Datos de apertura"'))
  assert.ok(detail.indexOf('title="Información comercial / QUO"') < detail.indexOf('title="Validación de apertura"'))
  assert.match(detail, /fieldAliases/)
  assert.match(detail, /operationsApi\.openingCompleteness\(detail\.id\)/)
  assert.match(detail, /Checklist operativo ·/)
  assert.match(detail, /title="Historial de anotaciones internas"/)
  assert.match(drawer, /title="Trámites vinculados"/)
  assert.match(drawer, /title="Cuenta y contactos"/)
  assert.doesNotMatch(drawer, /drawerEstimatedWeight|drawerActualWeight|drawerPendingTasks/)
  assert.match(drawer, /useOperationsCaseRealtime/)
  assert.doesNotMatch(drawer, /openingMissing/)
})

test('comparison counts are descriptive and never synthesize a backend HOLD', () => {
  assert.deepEqual(commercialComparisonCounts([{status:'MATCH'}, {status:'CHANGED'}, ...Array.from({length:6}, () => ({status:'UNCONFIRMED'}))]), {match:1,changed:1,unconfirmed:6})
  assert.equal(isOperationsCaseOnHold('IN_PROGRESS'), false)
  assert.equal(isOperationsCaseOnHold(undefined), false)
  assert.equal(isOperationsCaseOnHold('HOLD'), true)
  assert.equal(isOperationsCaseOnHold('ON_HOLD'), true)
})


test('checklist progress excludes skipped and cancelled tasks from applicable totals', () => {
  const task = status => ({status, completedAtUtc: null})
  assert.deepEqual(operationsChecklistProgress([]), {total:0, completed:0, percent:0})
  assert.deepEqual(operationsChecklistProgress([task('COMPLETED'), task('PENDING'), task('CANCELLED'), task('SKIPPED')]), {total:2, completed:1, percent:50})
  assert.deepEqual(operationsChecklistProgress([task('DONE'), {...task('IN_PROGRESS'), completedAtUtc:'2026-11-28'}]), {total:2, completed:2, percent:100})
})

test('checklist can target a catalog team without an assigned stage and retains explicit owner on reassignment', () => {
  const opening = {id:'opening',stageIds:['stage1']}
  const origin = {id:'origin',stageIds:[]}
  const teams = [opening,origin]
  assert.equal(collaborationTaskTeam({ownerTeamId:'origin',caseStageId:null},teams),origin)
  assert.equal(collaborationTaskTeam({ownerTeamId:'origin',caseStageId:'stage1'},teams),origin)
  assert.equal(collaborationTaskTeam({caseStageId:'stage1'},teams),opening)
  assert.equal(collaborationTaskTeam({ownerTeamId:'unavailable',caseStageId:'stage1'},teams),undefined)
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  assert.match(detail, /v-model="manualStage" :options="manualStageOptions"/)
  assert.match(detail, /collaborationTask\(id,\{requestId:manualRequestId.value,teamId,stageId:manualStage.value/)
  assert.doesNotMatch(detail, /flatMap\(t => t.stageIds.map/)
})


test('summary prioritizes real stages and pending tasks while retaining expandable details', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const summary = detail.slice(detail.indexOf('<div v-if="selectedTab === \'RESUMEN\'" class="space-y-4">'), detail.indexOf('<div v-else-if="selectedTab === \'QUO\'"'))
  assert.ok(summary.indexOf('Progreso del trámite') < summary.indexOf('title="Información logística"'))
  assert.doesNotMatch(summary, /Historial de anotaciones internas|Bitácora interna/)
  assert.doesNotMatch(summary, /summaryChecklistGroups/)
  assert.match(summary, /summarySteps/)
  assert.match(summary, /Ver checklist del equipo/)
  assert.doesNotMatch(summary, /<details\b/)
  assert.match(summary, /operations\.audit\.read/)
})


test('visual lifecycle includes uncreated future steps without implying completion', () => {
  const rows = summaryLifecycleSteps([{id:'a',departmentCode:'APERTURAS',status:'SKIPPED'},{id:'o',departmentCode:'COORDINACION_ORIGEN',status:'IN_PROGRESS'}], 'o', 'ACTIVE')
  assert.deepEqual(rows.map(r => r.state), ['skipped','current','pending','pending','pending'])
  assert.equal(rows[2].hint, 'Por iniciar')
  assert.equal(summaryLifecycleSteps([],null,'ACTIVE').every(r => r.state === 'pending'),true)
})
test('visual summary connects the route and uses compact audit presentation', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  assert.match(detail, /Ruta de origen a destino/)
  assert.match(detail, /summaryRoutePoints/)
  assert.match(detail, /border-dashed/)
  assert.match(detail, /:events="audit" :users="actors"/)
  assert.match(detail, /aria-label="Etapas del trámite"/)
})

test('consolidated summary uses server totals and remains a read-only checklist projection', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const summary = detail.slice(detail.indexOf('<div v-if="selectedTab === \'RESUMEN\'" class="space-y-4">'), detail.indexOf('<div v-else-if="selectedTab === \'QUO\'"'))
  assert.doesNotMatch(summary, /summaryChecklistGroups/)
  assert.match(summary, /summaryChecklist\?\.pending/)
  assert.doesNotMatch(summary, /label="Crear actividad"/)
  assert.match(detail, /group\.pageSize/)
  assert.equal(summaryDepartmentState('NOT_APPLICABLE'),'No aplica')
  const row = {id:'1',caseStageId:'leg1',ruleCode:'TRACK'}
  assert.equal(summaryTaskIdentity(row),summaryTaskIdentity({...row,id:'2'}))
  assert.notEqual(summaryTaskIdentity(row),summaryTaskIdentity({...row,caseStageId:'leg2'}))
})
test('next milestone is dated, pending and not already fulfilled', () => {
  const rows = [
    {title:'done',status:'COMPLETED',plannedAtUtc:'2026-12-01',actualAtUtc:null},
    {title:'later',status:'PENDING',plannedAtUtc:'2026-12-12',actualAtUtc:null},
    {title:'next',status:'PENDING',plannedAtUtc:'2026-12-09',actualAtUtc:null},
  ]
  assert.equal(nextSummaryMilestone(rows)?.title,'next')
  assert.equal(nextSummaryMilestone([]),undefined)
})

test('summary resolves the real operation direction, multiple addresses and territorial groups', () => {
  assert.equal(summaryOperationLabel({provenance:'CLIENT',operationDirection:'IMPORT'}),'Importación')
  assert.equal(summaryOperationLabel({provenance:'Export'}),'Exportación')
  assert.equal(summaryOperationLabel({provenance:'CLIENT'}),'')
  assert.equal(summaryLocationLabels([{address:'A'},{address:'B'},{address:'A'}],'old'),'A · B')
  assert.equal(summaryLocationLabels([], 'old'),'old')
  assert.equal(summaryGroupCode('DESTINO_PA'),'PANAMA')
  assert.equal(summaryGroupCode('DESTINO_GT'),'REGIONAL')
  assert.equal(summaryDepartmentState('UNCONFIGURED'),'Sin checklist configurado')
})
test('full-width grouped checklist and independent logistics/document sections preserve the canonical records', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const summary = detail.slice(detail.indexOf('<div v-if="selectedTab === \'RESUMEN\'" class="space-y-4">'),detail.indexOf('<div v-else-if="selectedTab === \'QUO\'"'))
  for (const title of ['Información general','Información comercial / QUO','Responsables','Información logística']) assert.ok(summary.includes('title="'+title+'"'),title)
  assert.match(summary,/summaryDetailSections/)
  assert.doesNotMatch(summary,/summaryChecklistGroups/)
  assert.match(detail,/departmentChecklistPages\[group.key\]/)
  assert.match(summary,/id="summary-document-registry"/)
  assert.match(detail,/unifiedDocumentRows\(currentDocumentRegistryRows\(protectedDocuments.value, caseId.value, protectedDocumentRows.value\), linkedCaseDocuments.value, documentLabel\)/)
  assert.doesNotMatch(summary,/title="Datos del embarque"/)
})

test('one assigned authorized team owns the checklist even with multiple same-department teams', () => {
  const stages = [{id:'s1',departmentCode:'COORDINACION_ORIGEN',status:'IN_PROGRESS',teamId:'a'},{id:'s2',departmentCode:'COORDINACION_ORIGEN',status:'READY',teamId:'b'},{id:'skip',departmentCode:'TRANSITO',status:'SKIPPED',teamId:'a'}]
  const teams = [{id:'a',departmentCode:'COORDINACION_ORIGEN',canFollow:true,stageIds:['s1']},{id:'b',departmentCode:'COORDINACION_ORIGEN',canFollow:true,stageIds:['s2']},{id:'c',departmentCode:'COORDINACION_ORIGEN',canFollow:true,stageIds:[]}]
  assert.deepEqual(assignedChecklistTeams(stages,teams,'RESUMEN','a').map(t=>t.id),['a'])
  assert.deepEqual(assignedChecklistTeams(stages,teams,'RESUMEN',null),[])
  assert.deepEqual(assignedChecklistTeams(stages,teams,'RESUMEN','c'),[])
  assert.deepEqual(assignedChecklistTeams(stages,teams,'COORDINACION_ORIGEN','a').map(t=>t.id),['a','b'])
  const task = (id,stage,owner,code,status='PENDING') => ({id,caseStageId:stage,ownerTeamId:owner,ruleCode:code,status,completedAtUtc:null})
  const rows = [task('1','s1',null,'R'),task('2','s1',null,'R','COMPLETED'),task('3','s1','b','X'),task('4','s2','a','Y'),task('5','s2',null,'Z'),task('6','skip','a','Q'),task('7',null,'a',null)]
  assert.deepEqual(scopedChecklistTasks(rows,stages,teams[0]).map(t=>t.id),['2','4','7'])
  assert.deepEqual(scopedChecklistTasks(rows,stages,{...teams[0],canFollow:false}),[])
})
test('summary no longer repeats global checklist or account and trace fields', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const summary = detail.slice(detail.indexOf('<div v-if="selectedTab === \'RESUMEN\'" class="space-y-4">'),detail.indexOf('<div v-else-if="selectedTab === \'QUO\'"'))
  assert.doesNotMatch(summary,/summaryChecklistGroups|title="Última actividad"|>Información del cliente<|key: 'PO \/ referencia cliente'|key: 'División CRM'/)
  assert.match(detail,/checklistTeam\?\.name/)
  assert.match(detail,/teamChecklistPlans/)
  assert.equal(detail.split('<DhCard v-if="showDepartmentChecklist"').length,2)
})

test('direct land and air routes omit inapplicable POD without inventing a destination', () => {
  const direct = [{label:'Origen',value:'Miami'},{label:'Destino',value:'San José'}]
  for (const transport of ['AIR','ROAD']) {
    assert.deepEqual(summaryRoutePoints(transport,{pol:'Miami',poe:'San José',pod:''}),direct)
    assert.deepEqual(summaryRoutePoints(transport,{pol:'Miami',poe:'San José',pod:'Por confirmar'}),direct)
    assert.deepEqual(summaryRoutePoints(transport,{pol:'Miami',poe:'San José',pod:'San José'}),direct)
    assert.deepEqual(summaryRoutePoints(transport,{pol:'Miami',poe:'',pod:'San José'}),direct)
  }
  assert.equal(summaryRoutePoints('MARITIME',{pol:'Shanghai',poe:'Balboa',pod:''}).length,3)
  assert.equal(summaryRoutePoints('MULTIMODAL',{pol:'Shanghai',poe:'Balboa',pod:'San José'}).length,3)
  assert.deepEqual(summaryRoutePoints('ROAD',{pol:'Managua',poe:'Peñas Blancas',pod:'San José'}), [{label:'Origen',value:'Managua'},{label:'Destino',value:'San José · vía Peñas Blancas'}])
})


test('summary bento is compact with a sticky team-scoped checklist and direct drill-downs', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const summary = detail.slice(detail.indexOf('<div v-if="selectedTab === \'RESUMEN\'" class="space-y-4">'), detail.indexOf('<div v-else-if="selectedTab === \'QUO\'"'))
  const cards = ['Información general','Apertura','Información comercial / QUO','Documentación','Origen','Tránsito','Destino','Responsables']
  const positions = cards.map(title => summary.indexOf('title="' + title + '"'))
  assert.ok(positions.every((position,index) => position >= 0 && (index === 0 || position > positions[index - 1])))
  assert.match(summary, /data-operations-summary-bento/)
  assert.match(summary, /xl:grid-cols-12/)
  assert.match(detail, /xl:sticky xl:top-4/)
  assert.match(detail, /selectedTab === 'RESUMEN' \? 'section' : 'details'/)
  assert.doesNotMatch(summary, /<details\b/)
  assert.equal((detail.match(/<OperationsApertureValidationPanel\b/g) || []).length, 1)
  assert.match(summary, /summaryDetail = 'documentos'/)
  assert.match(summary, /summaryDetail = 'historial'/)
  assert.match(summary, /:events="audit" :users="actors"/)
  const panel = read('src/modules/operations/components/OperationsApertureValidationPanel.vue')
  assert.match(panel, /:disabled="!readyToApprove"/)
})

test('approved reference uses compact 7/5 and 4/4/4 grid with no extra logistics row', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const grid = detail.slice(detail.indexOf('data-operations-summary-bento'),detail.indexOf('<DhModal :open="summaryDetail !== null"'))
  assert.match(grid,/xl:col-span-7/)
  assert.match(grid,/xl:col-span-5/)
  assert.equal((grid.match(/xl:col-span-4/g)||[]).length,3)
  assert.doesNotMatch(grid,/title="Información logística"/)
  assert.match(grid,/pathLength="100"/)
  assert.match(detail,/Checklist del equipo actual/)
})

test('active stage scope excludes future, historical and other-department tasks even for the same team', () => {
  const stages = [{id:'open',departmentCode:'APERTURAS',status:'PENDING_VALIDATION',teamId:'a'},{id:'future',departmentCode:'COORDINACION_ORIGEN',status:'PENDING',teamId:'a'},{id:'past',departmentCode:'DOCUMENTACION',status:'COMPLETED',teamId:'a'}]
  const team = {id:'a',departmentCode:'APERTURAS',canFollow:true,stageIds:['open','future','past']}
  assert.deepEqual(assignedChecklistTeams(stages,[team],'COORDINACION_ORIGEN','a'),[])
  assert.deepEqual(assignedChecklistTeams(stages,[team],'RESUMEN','a','open'),[team])
  const rows = stages.map(s=>({id:s.id,caseStageId:s.id,ownerTeamId:'a',ruleCode:s.id,status:'PENDING',completedAtUtc:null}))
  assert.deepEqual(scopedChecklistTasks(rows,stages,team,new Set(['open'])).map(t=>t.id),['open'])
})


test('documentation reference is visible without assignment and does not fabricate task progress or duplicate rules', () => {
  const rule = (code) => ({code,title:code})
  const doc = {departmentCode:'DOCUMENTACION',state:'WAITING_ASSIGNMENT',rules:[rule('DOC_2027_DIGITAL_FILE'),rule('DOC_2027_DRAFT_REVIEW'),rule('DOC_2027_STATUS')]}
  const origin = {departmentCode:'COORDINACION_ORIGEN',state:'PLANNED',rules:[rule('ORIGIN_2027_TEST')]}
  const plans = documentationReferencePlans([doc,origin],[],[])
  assert.equal(plans.length,3)
  assert.ok(plans.every(p => p.stageId === 'documentation-reference' && p.teamId === ''))
  const team = {stageId:'stage',teamId:'team',...rule('DOC_2027_DRAFT_REVIEW')}
  assert.deepEqual(documentationReferencePlans([doc],[{ruleCode:'DOC_2027_DIGITAL_FILE'}],[team]).map(p=>p.code),['DOC_2027_DRAFT_REVIEW','DOC_2027_STATUS'])
  assert.deepEqual(documentationReferencePlans([{...doc,state:'HISTORICAL'}],[],[]),[])
  assert.deepEqual(documentationReferencePlans([{...doc,state:'NOT_APPLICABLE'}],[],[]),[])
  const view = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  assert.match(view,/documentationReferencePlans\(snapshot.checklistPlans/)
  assert.match(view,/task: null, planned: true as const/)
})


test('manual opening finalized before direct origin is completed in summary, not skipped', () => {
  const opening = {id:'a',departmentCode:'APERTURAS',status:'SKIPPED',completedAtUtc:'2026-12-09T12:00:00Z'}
  const origin = {id:'o',departmentCode:'COORDINACION_ORIGEN',status:'IN_PROGRESS'}
  const transit = {id:'t',departmentCode:'TRANSITO',status:'SKIPPED',completedAtUtc:'2026-12-09T12:00:00Z'}
  const rows = summaryLifecycleSteps([opening,origin,transit], 'o', 'OPEN', 'MANUAL')
  assert.deepEqual(rows.map(r => r.state), ['completed','current','skipped','pending','pending'])
  assert.equal(rows[0].hint, 'Completado')
  assert.equal(summaryLifecycleSteps([opening,origin], 'o', 'OPEN', 'AUTOMATIC')[0].state, 'skipped')
  assert.equal(summaryLifecycleSteps([{...opening,completedAtUtc:null},origin], 'o', 'OPEN', 'MANUAL')[0].state, 'skipped')
  assert.equal(summaryLifecycleSteps([{...opening,status:'COMPLETED'},origin], 'o', 'OPEN', 'AUTOMATIC')[0].state, 'completed')
})

test('customer status and manual tasks use DH controls and the stage-scoped collaboration contract', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.match(detail, /Status Cliente \/ Notas para el cliente/)
  assert.match(detail, /<DhTextarea :model-value="customerStatusDraft"/)
  assert.match(detail, /label="Añadir tarea"/)
  assert.match(detail, /v-model="manualAssignee"/)
  assert.match(detail, /v-model="manualBlocking"/)
  assert.match(api, /collaborationEditCustomerStatus/)
  assert.match(api, /expectedVersion: number; body: string/)
})


test('private log is shared inside authorized operational stages with instance-scoped session draft', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const customer = detail.indexOf('label="Status Cliente / Notas para el cliente"')
  const log = detail.indexOf('title="Bitácora interna"')
  assert.ok(customer >= 0 && log > detail.indexOf('<OperationsStageTimeline') && log > detail.indexOf('title="Historial del trámite"'))
  assert.ok(log < detail.lastIndexOf('</OperationsStageTimeline>'))
  assert.match(detail.slice(log, detail.lastIndexOf('</OperationsStageTimeline>')), /<DhTextarea[^>]*:rows="8"/)
  assert.match(detail, /operationsApi\.collaborationNote\(id,body\)/)
  assert.match(detail, /sessionStorage\.setItem\(key, JSON\.stringify/)
  assert.match(detail, /sessionStorage\.removeItem\(key\)/)
  assert.match(detail, /stageId:selectedNoteStage\.value/)
  assert.doesNotMatch(detail, /summaryDetail = 'notas'/)
})
