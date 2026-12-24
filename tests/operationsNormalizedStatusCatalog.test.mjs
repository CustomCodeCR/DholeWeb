import { test } from 'node:test'
import assert from 'node:assert/strict'
import { operationalStatusOptions, managementStatusChoices, isOwnManagementRevision } from '../src/modules/operations/utils/caseOverview.ts'

test('operational states preserve backend order and stage grouping', () => {
  assert.deepEqual(operationalStatusOptions(['IN_TRANSIT', 'ORIGIN_COORDINATION', 'PENDING'], ['IN_TRANSIT'], [
    { code: 'ORIGIN_COORDINATION', label: 'Coordinación en Origen', stage: 'Origen' },
    { code: 'IN_TRANSIT', label: 'En tránsito', stage: 'Tránsito' },
    { code: 'FIN_BILLING', label: 'Facturación', stage: 'Finanzas' },
  ]), [
    { value: 'ORIGIN_COORDINATION', label: 'Coordinación en Origen', group: 'Origen' },
    { value: 'IN_TRANSIT', label: 'En tránsito', group: 'Tránsito' },
    { value: 'PENDING', label: 'Pendiente', group: 'Estados anteriores' },
  ])
})

test('older API remains filterable without inventing new states', () => {
  assert.deepEqual(operationalStatusOptions(['READY'], ['READY'], []), [
    { value: 'READY', label: 'Listo para iniciar', group: undefined },
  ])
})


test('management validation is offered only by backend eligibility and never replaces logistics options', () => {
  const regular = [{value:'ORIGIN_COORDINATION',label:'Coordinación en Origen'},{value:'BOOKING_READY',label:'Booking listo'}]
  const label='Validación de gerencia'
  assert.deepEqual(managementStatusChoices(regular,'ORIGIN_COORDINATION',label,{pending:false,canRequest:false,canResolve:false}),regular)
  assert.deepEqual(managementStatusChoices(regular,'ORIGIN_COORDINATION',label,{pending:false,canRequest:true,canResolve:false}),[...regular,{value:'MANAGEMENT_VALIDATION',label}])
  assert.deepEqual(managementStatusChoices(regular,'ORIGIN_COORDINATION',label,{pending:true,canRequest:false,canResolve:true}),[regular[0],{value:'MANAGEMENT_VALIDATION',label}])
})


test('management status selector saves directly without modal or summary request card', async () => {
  const {readFileSync}=await import('node:fs')
  const view=readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue',import.meta.url),'utf8')
  assert.match(view,/selectStageStatus\(stage\.stageId,String\(\$event\)/)
  assert.match(view,/await operationsApi\.recordManagementValidation/)
  assert.doesNotMatch(view,/managementDraft|openManagementValidation|Solicitar validación|Resolver validación/)
})

test('only the exact committed management revision can rebase an open draft', () => {
  const current={id:'case',version:7}, detail={id:'case',version:8}
  const write={baseVersion:7,baseStageVersion:3,saved:{caseId:'case',caseVersion:8,stageVersion:4,duplicate:false}}
  assert.equal(isOwnManagementRevision(current,detail,write),true)
  assert.equal(isOwnManagementRevision(current,{...detail,version:9},write),false)
  assert.equal(isOwnManagementRevision({...current,version:6},detail,write),false)
  assert.equal(isOwnManagementRevision(current,detail,{...write,saved:{...write.saved,duplicate:true}}),false)
  assert.equal(isOwnManagementRevision(current,detail,{...write,saved:{...write.saved,stageVersion:5}}),false)
  assert.equal(isOwnManagementRevision(current,detail,{...write,saved:{...write.saved,caseId:'other'} }),false)
})

test('management write reload preserves open drafts and defers its realtime invalidation', async () => {
  const {readFileSync}=await import('node:fs')
  const view=readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue',import.meta.url),'utf8')
  assert.match(view,/await load\(true,\{baseVersion:current.version,baseStageVersion:row.stageVersion,saved\}\)/)
  assert.match(view,/if \(managementWrite && isOwnManagementRevision\(record.value,detail,managementWrite\)\) \{[\s\S]*?record.value = detail[\s\S]*?return/)
  assert.match(view,/if \(managementBusy.value\) \{ managementRefreshPending=true; return \}/)
})
