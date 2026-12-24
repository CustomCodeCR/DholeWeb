import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = path => readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('financial state is displayed independently and transition choices come from API',()=>{
  const view=source('src/modules/operations/views/OperationsCaseDetailView.vue')
  const list=source('src/modules/operations/views/OperationsCasesView.vue')
  const api=source('src/modules/operations/services/operationsApi.ts')
  assert.match(view,/record\.financialStatusOptions\.map\(option=>/)
  assert.match(view,/operationsApi\.recordFinancialStatus\(current\.id,\{expectedCaseVersion:current\.version/)
  assert.match(view,/evidence:financeEvidenceDraft\.value\.trim\(\)/)
  assert.match(list,/v-if="row\.financialStatusCode"/)
  assert.match(api,/\/financial-status/)
  assert.match(view,/section\.operationalStatusLabel \|\| statusLabel\(section\.stageStatus\)/)
})

test('management validation is independent and available for authorized stages',()=>{
  const view=source('src/modules/operations/views/OperationsCaseDetailView.vue')
  const list=source('src/modules/operations/views/OperationsCasesView.vue')
  const api=source('src/modules/operations/services/operationsApi.ts')
  assert.match(view,/managementValidationStages/)
  assert.match(view,/stage\.pending \? stage\.canResolve : stage\.canRequest/)
  assert.match(view,/operationsApi\.recordManagementValidation\(d\.caseId,d\.stageId,\{pending:d\.pending,expectedCaseVersion:d\.caseVersion,expectedStageVersion:d\.stageVersion,reason:d\.reason\.trim\(\)\}/)
  assert.match(view,/<DhModal :open="!!managementDraft"/)
  assert.match(list,/v-if="row\.managementValidationStatusCode"/)
  assert.match(list,/v-if="row\.financialStatusCode"/)
  assert.match(api,/\/stages\/\$\{encodeURIComponent\(stageId\)\}\/management-validation/)
})
