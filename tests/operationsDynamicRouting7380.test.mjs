import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {orderedRoutingStages, routingPreviewCurrent, routingProposalKey, routingCommandVersions, isRoutingPreparationReceipt, routingAssignmentPendingMessage, routingReviewMessage, routingActionAllowed} from '../src/modules/operations/utils/routingContract.ts'
const view=readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue',import.meta.url),'utf8')
const api=readFileSync(new URL('../src/modules/operations/services/operationsApi.ts',import.meta.url),'utf8')
const client=readFileSync(new URL('../src/modules/operations/composables/useDynamicRouting.ts',import.meta.url),'utf8')
test('repeated HUB instances remain ordered and distinct, regardless of same owner',()=>{
  const rows=[{id:'hub-2',sequence:4,department:'REGIONAL'},{id:'hub-1',sequence:2,department:'REGIONAL'},{id:'origin',sequence:1,department:'COORDINACION_ORIGEN'}]
  assert.deepEqual(orderedRoutingStages(rows).map(x=>x.id),['origin','hub-1','hub-2'])
  assert.equal(rows[0].id,'hub-2')
})
test('navigation preserves the persisted order of HUBs, destination and transversal transit', () => {
  const rows = [
    { id: 'transit', sequence: 5, state: 'PENDING', kind: 'TRANSVERSAL' },
    { id: 'origin', sequence: 1, state: 'READY', kind: 'ORIGIN' },
    { id: 'old-hub', sequence: 2, state: 'SUPERSEDED', kind: 'HUB' },
    { id: 'hub-1', sequence: 2, state: 'PENDING', kind: 'HUB' },
    { id: 'hub-2', sequence: 3, state: 'PENDING', kind: 'HUB' },
    { id: 'destination', sequence: 4, state: 'PENDING', kind: 'DESTINATION' },
  ]
  const source = view.slice(view.indexOf('const routingTabStages ='), view.indexOf('const routingTabDetails ='))
  const tabs = Function('computed', 'orderedRoutingStages', 'routing', source + '; return routingTabStages')(
    calculate => calculate(), orderedRoutingStages, { stages: { value: rows } },
  )
  assert.deepEqual(tabs.map(stage => stage.id), ['origin', 'hub-1', 'hub-2', 'destination', 'transit'])
})

test('preview binds exact legs and case version; any edit invalidates confirmation',()=>{
  const proposal={expectedCaseVersion:15,legs:[{id:'leg-a',fromLocationId:'POL',toLocationId:'HUB',transport:'MARITIME',destinationKind:'ENTRY_TRANSFER',serviceLineId:'service',shipment:'LCL'}],entryHubServiceLineId:null}
  const plan={caseVersion:15,requiresReview:false}
  const key=routingProposalKey(proposal)
  assert.equal(routingPreviewCurrent(plan,key,proposal),true)
  assert.equal(routingPreviewCurrent(plan,key,{...proposal,expectedCaseVersion:16}),false)
  assert.equal(routingPreviewCurrent(plan,key,{...proposal,legs:[{...proposal.legs[0],toLocationId:'OTHER'}]}),false)
  assert.equal(routingPreviewCurrent(plan,'',proposal),false)
})
test('non-persisted plan or unresolved scope is never a successful preparation',()=>{
  assert.equal(isRoutingPreparationReceipt({caseId:'c',caseVersion:2,requiresReview:true,reviewReasons:['SCOPE_UNRESOLVED']}),false)
  assert.equal(isRoutingPreparationReceipt({caseId:'c',caseVersion:3,routeVersion:1,state:'PREPARED'}),true)
})
test('commands use authoritative case and instance versions',()=>{
  assert.deepEqual(routingCommandVersions({caseVersion:21},{version:4}),{expectedCaseVersion:21,expectedStageVersion:4})
})
test('existing endpoints, role gates, realtime and exact stage identities are wired without local routing rules',()=>{
  for(const path of ['routing-plan','routing-plan/preview','routing-plan/prepare','routing-execution','routing-execution/stages/']) assert.ok(api.includes(path))
  assert.match(view,/const route = workspace.value\?\.summaryStages/)
  assert.match(view,/const projected = workspace.value\?\.summaryLegs/)
  assert.match(view,/const completed = \(allArrived \|\| !legs.length\) && transit.every/)
  const summary = view.slice(view.indexOf('data-operations-summary-bento'), view.indexOf('data-finance-route-summary'))
  assert.ok(summary.length > 0)
  assert.match(summary, /Progreso del trámite/)
  assert.equal(view.match(/<OperationsStageSummary/g)?.length, 1)
  assert.match(view, /<OperationsStageSummary[^>]+data-finance-route-summary/)
  assert.match(view,/v-for="stage in \[selectedRoutingStage\]" :key="stage.id"/)
  assert.doesNotMatch(view,/Checklist y transferencia/)
  assert.match(view,/aria-label="Checklist del equipo"[\s\S]*data-routing-check/)
  assert.match(view,/routing.command\(stage,'ADVANCE'\)/)
  assert.match(view,/if \(routingViewAllowed.value\) void routing.refresh\(\)/)
  assert.match(view,/routing.reset\(\)/)
  assert.match(view,/const id=stage.plan.legId/)
  assert.match(view,/leg.id=id \|\| crypto.randomUUID\(\)/)
  assert.match(view,/v-show="routingWorkspaceAvailable"/)
  assert.doesNotMatch(view,/Consultar ruta operativa/)
  assert.match(client,/state.pending\?\.key===fingerprint/)
  assert.match(client,/state.execution.caseVersion !== deps.context\(\)\?\.version/)
  assert.doesNotMatch(client,/\b(?:Incoterm|EXW|CIF|DDP|CPT)\b/)
})

test('dynamic workspaces bind navigation and existing forms to the selected instance',()=>{
  assert.match(view,/model-value="selectedRoutingId \|\| selectedTab"/)
  assert.match(view,/s.id === \(selectedRoutingId.value/)
  assert.match(view,/row.scope.stageId === selectedRoutingId.value/)
  assert.match(view,/operationsApi.caseTransitTracking\(detail.id, undefined, transitInstance\)/)
  assert.match(view,/owner.stageId === selectedRoutingId.value/)
  assert.doesNotMatch(view,/data-routing-workspace-boundary/)
})


test('receiver assignment explains the server reason and tolerates older responses', () => {
  assert.match(routingAssignmentPendingMessage('NO_AVAILABLE_MEMBER'), /disponibles/)
  assert.match(routingAssignmentPendingMessage('NO_AUTHORIZED_MEMBER'), /autorización/)
  assert.match(routingAssignmentPendingMessage('AUTH_UNAVAILABLE'), /reintentará/)
  assert.equal(routingAssignmentPendingMessage(undefined), null)
  assert.equal(routingAssignmentPendingMessage('UNKNOWN'), null)
  assert.match(view, /routingAssignmentPendingMessage\(stage.assignmentPendingReason\)/)
})

test('route commands require server permissions and an explicit clear transfer gate', () => {
  assert.equal(routingActionAllowed({ canEdit: true }, 'CHECK'), false)
  assert.equal(routingActionAllowed({ canCheck: true }, 'CHECK'), true)
  assert.equal(routingActionAllowed({ canAssign: false }, 'ASSIGN'), false)
  assert.equal(routingActionAllowed({ canTransfer: true }, 'ADVANCE'), false)
  assert.equal(routingActionAllowed({ canTransfer: true, transferBlockers: ['CHECK'] }, 'ADVANCE'), false)
  assert.equal(routingActionAllowed({ canTransfer: true, transferBlockers: [] }, 'ADVANCE'), true)
})

test('routing review preserves the reported coverage details and guides the authorized editor', () => {
  assert.match(routingReviewMessage('TEAM_COVERAGE_UNRESOLVED:HUB:CR'), /cobertura.*HUB · CR/)
  assert.match(routingReviewMessage('ROUTE_LOCATION_MISSING:POL'), /Completa.*POL/)
  assert.equal(routingReviewMessage('NEW_BACKEND_REASON'), 'NEW_BACKEND_REASON')
})
