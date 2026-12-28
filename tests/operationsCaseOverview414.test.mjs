import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { departmentStatusLabel, effectiveOperationsStatus, operationsLabel, operationsStageState, workspaceResponsibility } from '../src/modules/operations/utils/caseOverview.ts'

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('visible operative status comes from its department rather than raw DRAFT', () => {
  assert.equal(departmentStatusLabel('APERTURAS', 'PENDING', 'DRAFT'), 'Apertura por completar')
  assert.equal(departmentStatusLabel('APERTURAS', 'PENDING', 'PENDING_VALIDATION'), 'Pendiente de validación')
  assert.equal(departmentStatusLabel('COORDINACION_ORIGEN', 'IN_PROGRESS', 'ACTIVE', 'BOOKING_READY'), 'Booking listo')
  assert.equal(departmentStatusLabel('TRANSITO', 'IN_PROGRESS', 'ACTIVE'), 'En tránsito')
  assert.equal(departmentStatusLabel('COORDINACION_ORIGEN', 'IN_PROGRESS', 'ACTIVE', 'IN_TRANSIT'), 'Zarpe confirmado · transferencia pendiente')
  assert.equal(departmentStatusLabel('COORDINACION_ORIGEN', 'COMPLETED', 'ACTIVE', 'IN_TRANSIT'), 'En tránsito')
})

test('list and drawer expose CRM identity, team, operative and dual validators', () => {
  const view = source('src/modules/operations/views/OperationsCasesView.vue')
  const api = source('src/modules/operations/services/operationsApi.ts')
  assert.match(view, /operationsApi\.caseAccountLabels\(missing\)/)
  assert.match(api, /ids: ids.join\(','\), operations: 'true'/)
  assert.doesNotMatch(view, /crmPath\('accounts', id\)/)
  assert.match(view, /cell-teamName/)
  assert.match(view, /cell-assignedUserId/)
  assert.match(view, /cell-departmentStatus/)
  assert.match(view, /workspace\.validators/)
  assert.match(view, /supervisorUserIds/)
  assert.match(view, /assigned-executive/)
  assert.doesNotMatch(view, /Cuenta CRM ·/)
})

test('full expediente shows responsible actors, origin stage and grouped opening data', () => {
  const detail = source('src/modules/operations/views/OperationsCaseDetailView.vue')
  assert.match(detail, /currentDepartmentStatus/)
  assert.match(detail, /responsibleName\(stage\.assignedUserId\)/)
  assert.match(detail, /workspace\.validators/)
  assert.match(detail, /supervisorUserIds/)
  assert.match(detail, /openingSections/)
  assert.match(detail, /Pendiente de Coordinación Origen/)
  assert.doesNotMatch(detail, /statusLabel\(record\.status\)/)
})

test('case client contract includes real stage status, assignee and validation actors', () => {
  const api = source('src/modules/operations/services/operationsApi.ts')
  assert.match(api, /departmentStatus\?: string \| null/)
  assert.match(api, /assignedUserId\?: string \| null/)
  assert.match(api, /originStatusCode\?: string \| null/)
  assert.match(api, /validators: Array</)
  assert.match(api, /caseTabs: \(id: string\)/)
  assert.match(api, /auditActors: \(ids: string\[\]\)/)
})


test('workspace follows the authoritative stage even when Documentation is in progress', () => {
  const doc = {id:'doc',departmentCode:'DOCUMENTACION',status:'IN_PROGRESS'}
  const panama = {id:'pa',departmentCode:'PANAMA',status:'READY'}
  const guatemala = {id:'gt',departmentCode:'DESTINO_GT',status:'PENDING'}
  assert.equal(workspaceResponsibility({currentStageId:'pa',stages:[doc,panama,guatemala]}),panama)
  assert.equal(workspaceResponsibility({currentStageId:'gt',stages:[doc,panama,guatemala]}),guatemala)
  assert.equal(workspaceResponsibility({currentStageId:null,stages:[doc,panama,guatemala]}),undefined)
  assert.equal(workspaceResponsibility({currentStageId:'missing',stages:[doc,panama]}),undefined)
  assert.equal(workspaceResponsibility({stages:[doc,panama,guatemala]}),undefined)
  assert.equal(operationsLabel('DESTINO_GT'),'Guatemala')
})
test('missing and explicit responsibilities do not promote other stages', () => {
  const doc = {id:'doc',departmentCode:'DOCUMENTACION',status:'IN_PROGRESS'}
  const transit = {id:'transit',departmentCode:'TRANSITO',status:'IN_PROGRESS'}
  const future = {id:'gt',departmentCode:'DESTINO_GT',status:'WAITING_ARRIVAL'}
  const panama = {id:'pa',departmentCode:'PANAMA',status:'PENDING'}
  assert.equal(workspaceResponsibility({stages:[doc,transit,future,panama]}),undefined)
  assert.equal(workspaceResponsibility({currentStageId:'transit',stages:[doc,{...transit,status:'COMPLETED'},future,panama]})?.id,'transit' )
  assert.match(source('src/modules/operations/views/OperationsCasesView.vue'), /workspaceResponsibility\(selectedWorkspace.value\)/)
  assert.match(source('src/modules/operations/views/OperationsCaseDetailView.vue'), /workspaceResponsibility\(workspace.value\)/)
})

test('operational text is independent of stage lifecycle, including missing data', () => {
  assert.equal(effectiveOperationsStatus('Confirmado por Operations', 'IN_TRANSIT'), 'Confirmado por Operations')
  assert.equal(effectiveOperationsStatus(undefined, 'IN_TRANSIT'), 'En tránsito')
  assert.equal(effectiveOperationsStatus(), 'Estado operativo no informado')
  assert.equal(operationsStageState('PENDING').label, 'Prevista')
  assert.equal(operationsStageState('WAITING_ARRIVAL').label, 'Prevista')
  assert.equal(operationsStageState('READY').variant, 'primary')
  assert.equal(operationsStageState('COMPLETED').variant, 'success')
})
