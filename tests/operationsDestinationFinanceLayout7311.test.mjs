import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const s = readFileSync('src/modules/operations/views/OperationsCaseDetailView.vue', 'utf8')
test('Finance shares the case route projection with Summary and uses the authorized cost view', () => {
  assert.ok(s.includes('data-finance-route-summary class="min-w-0 order-[20] 2xl:col-span-2"'))
  assert.ok(s.includes("operations.cost.read') && ['EDITABLE','READ_ONLY'].includes(level('QUO'))"))
  assert.ok(s.includes('data-finance-cost-summary'))
  assert.ok(s.includes("selectedTab === 'FINANZAS' && showDepartmentChecklist"))
})
test('Destination and HUB have stable owner and leg identity without changing action permissions', () => {
  assert.ok(s.includes('data-destination-scope :data-destination-country="section.scope.country" :data-hub-owner-stage="section.scope.stageId"'))
  assert.ok(s.includes('data-panama-road-card :data-hub-owner-stage="leg.ownerStageId" :data-hub-leg-id="leg.id"'))
  assert.ok(s.includes('authorizedDestinationStageIds.value.has(leg.ownerStageId)'))
  assert.ok(s.includes('v-if="leg.canConfirmActuals"'))
})
