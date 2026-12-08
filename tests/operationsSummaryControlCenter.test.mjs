import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { summaryMeasure, isPendingOperationsTask, operationsChecklistProgress, collaborationTaskTeam, commercialComparisonCounts, isOperationsCaseOnHold, summaryLifecycleSteps, summaryDepartmentState, summaryTaskIdentity, nextSummaryMilestone } from '../src/modules/operations/utils/caseOverview.ts'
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
  assert.ok(detail.indexOf('title="Información logística"') < detail.indexOf('title="Datos de apertura"'))
  assert.ok(detail.indexOf('title="Cotización y seguimiento comercial"') < detail.indexOf('title="Validación de apertura"'))
  assert.match(detail, /fieldAliases/)
  assert.match(detail, /operationsApi\.openingCompleteness\(detail\.id\)/)
  assert.match(detail, /title="Checklist operativo"/)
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
  assert.match(detail, /v-model="taskTeamId" :options="managerOptions"/)
  assert.match(detail, /collaborationTask\(id,\{requestId:crypto.randomUUID\(\),teamId,title/)
  assert.doesNotMatch(detail, /flatMap\(t => t.stageIds.map/)
})


test('summary prioritizes real stages and pending tasks while retaining expandable details', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const summary = detail.slice(detail.indexOf('<div v-if="selectedTab === \'RESUMEN\'" class="space-y-4">'), detail.indexOf('<div v-else-if="selectedTab === \'QUO\'"'))
  assert.ok(summary.indexOf('Progreso del trámite') < summary.indexOf('title="Información logística"'))
  assert.ok(summary.indexOf('title="Pendientes operativos"') < summary.indexOf('Historial de anotaciones internas'))
  assert.match(summary, /pendingSummaryTasks\.slice\(0,5\)/)
  assert.match(summary, /summarySteps/)
  assert.match(summary, /Ver checklist completo/)
  assert.match(summary, /<details/)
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
  assert.match(detail, /aria-label="Ruta POL, POE y POD"/)
  assert.match(detail, /border-dashed/)
  assert.match(detail, /:events="latestAudit" :users="actors" compact/)
  assert.match(detail, /aria-label="Etapas del trámite"/)
})

test('consolidated summary uses server totals and remains a read-only checklist projection', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const summary = detail.slice(detail.indexOf('<div v-if="selectedTab === \'RESUMEN\'" class="space-y-4">'), detail.indexOf('<div v-else-if="selectedTab === \'QUO\'"'))
  assert.match(summary, /summaryChecklist\.departments|summaryChecklist\?\.departments/)
  assert.match(summary, /summaryChecklist\.pending/)
  assert.doesNotMatch(summary, /label="Crear actividad"/)
  assert.match(summary, /summaryTaskCurrentPage/)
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
