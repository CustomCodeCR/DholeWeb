import test from 'node:test'
import assert from 'node:assert/strict'
import * as presentation from '../src/modules/operations/utils/itineraryPresentation.ts'
import { destinationFreeDayStatus, currentItinerary, destinationSections, formatLegEstimate, estimateDraft, buildLegEstimatePatch } from '../src/modules/operations/utils/itineraryPresentation.ts'

const leg = {
  id: 'leg-a', version: 3, canEditEstimates: true,
  estimatedDepartureAtUtc: '2026-11-28T15:00:00Z', estimatedDepartureOffsetMinutes: -360,
  estimatedArrivalAtUtc: '2026-12-01T10:00:00Z', estimatedArrivalOffsetMinutes: 480,
  actualDepartureAtUtc: null, actualArrivalAtUtc: null,
}
const itinerary = { caseId: 'case-a', caseVersion: 7, enabled: true, transit: [leg],
  destinations: [{ legId: 'leg-b', sequence: 2, countryCode: 'CR', kind: 'FINAL' },
    { legId: 'leg-a', sequence: 1, countryCode: 'PA', kind: 'ENTRY_TRANSFER' }] }

test('reject stale revisions, different IDTRA and disabled candidate', () => {
  assert.equal(currentItinerary(itinerary, 'case-b', 7), null)
  assert.equal(currentItinerary(itinerary, 'case-a', 6), null)
  assert.equal(currentItinerary({ ...itinerary, enabled: false }, 'case-a', 7), null)
  assert.equal(currentItinerary(itinerary, 'case-a', 7), itinerary)
})

test('authorized destination sections are ordered and never inferred from transit', () => {
  assert.deepEqual(destinationSections(itinerary).map(x => x.kind), ['ENTRY_TRANSFER', 'FINAL'])
  const restricted = { ...itinerary, destinations: itinerary.destinations.filter(x => x.countryCode === 'PA') }
  assert.deepEqual(destinationSections(restricted).map(x => x.countryCode), ['PA'])
  assert.deepEqual(destinationSections({ ...itinerary, destinations: [] }), [])
  assert.deepEqual(destinationSections(null), [])
  assert.equal(itinerary.destinations[0].countryCode, 'CR')
})

test('preserves original local time and offset across date boundaries', () => {
  assert.equal(formatLegEstimate('2026-11-28T02:00:00Z', -360), '2026-11-27T20:00:00.000-06:00')
  assert.equal(formatLegEstimate('2026-11-28T22:00:00Z', 480), '2026-11-29T06:00:00.000+08:00')
  assert.equal(formatLegEstimate(null, null), '')
  assert.equal(formatLegEstimate('invalid', 0), '')
})

test('changed ETA sends only ETA and optimistic versions', () => {
  const draft = estimateDraft(leg, 7)
  assert.equal(buildLegEstimatePatch(itinerary, draft), null)
  draft.eta = '2026-12-03'
  assert.deepEqual(buildLegEstimatePatch(itinerary, draft), { expectedCaseVersion: 7, expectedLegVersion: 3, eta: draft.eta })
  assert.equal(leg.actualArrivalAtUtc, null)
})

test('reject invalid, time-bearing and incoherent estimates', () => {
  for (const eta of ['2026-02-30', '2026-12-01T10:00:00', '2026-11-27']) {
    const draft = { ...estimateDraft(leg, 7), eta }
    assert.equal(buildLegEstimatePatch(itinerary, draft), null)
  }
})

test('stale leg revision or missing edit grant cannot construct a patch', () => {
  const draft = { ...estimateDraft(leg, 7), eta: '2026-12-03' }
  assert.equal(buildLegEstimatePatch({ ...itinerary, caseVersion: 8 }, draft), null)
  assert.equal(buildLegEstimatePatch({ ...itinerary, transit: [{ ...leg, version: 4 }] }, draft), null)
  assert.equal(buildLegEstimatePatch({ ...itinerary, transit: [{ ...leg, canEditEstimates: false }] }, draft), null)
})

test('destination free days use explicit calendar convention and approved condition evidence',()=>{
  const unit={start:'2026-12-10',counting:'CALENDAR_INCLUSIVE',authorizedDays:null,conditionDocumentId:null,actualReturn:null}
  assert.deepEqual(destinationFreeDayStatus(5,unit,'2026-12-12',[]),{days:5,expiry:'2026-12-14',remaining:2,alert:'DUE_SOON'})
  assert.equal(destinationFreeDayStatus(5,{...unit,counting:'CALENDAR_EXCLUSIVE'},'2026-12-12',[]).expiry,'2026-12-15')
  assert.equal(destinationFreeDayStatus(5,{...unit,authorizedDays:10,conditionDocumentId:'approved'},'2026-12-12',[]).expiry,null)
  assert.equal(destinationFreeDayStatus(5,{...unit,authorizedDays:10,conditionDocumentId:'approved'},'2026-12-12',['approved']).expiry,'2026-12-19')
  assert.equal(destinationFreeDayStatus(5,{...unit,actualReturn:'2026-12-16'},'2026-12-18',[]).alert,'RETURNED_LATE')
})

test('hub labels show the reference of that exact leg and never a case-wide fallback', () => {
  const pa = { sequence: 2, fromCountryCode: 'PA', consolidationReference: 'PA-LTL-015', mblReference: null }
  const cr = { sequence: 3, fromCountryCode: 'CR', consolidationReference: 'CRC-LTL-023', mblReference: null }
  assert.equal(presentation.hubLegLabel(pa), 'HUB Panamá · Consolidado PA-LTL-015')
  assert.equal(presentation.hubLegLabel(cr), 'HUB CRC · Consolidado CRC-LTL-023')
  assert.equal(presentation.hubLegLabel({ ...cr, consolidationReference: null }), 'HUB CRC')
  assert.equal(presentation.hubLegLabel({ sequence: 1, fromCountryCode: 'CN', mblReference: 'MBL-001' }), 'Ruta inicial · MBL MBL-001')
})

test('POL correction sends only verified selection, reason and optimistic revision', () => {
  const selected = { id: 'catalog-qingdao', code: 'POL-QA', label: 'Qingdao, China' }
  const draft = { caseId: 'case-a', version: 21, selected, reason: ' Corrección documental ' }
  assert.deepEqual(presentation.buildPolCorrectionPayload(draft, 'case-a', 21), {
    expectedVersion: 21, generalEdit: true, route: { pol: selected }, routeCorrectionReason: 'Corrección documental'
  })
  assert.deepEqual(presentation.buildPolCorrectionPayload(draft, 'case-a', 21, false), {
    expectedVersion: 21, generalEdit: false, route: { pol: selected }, routeCorrectionReason: 'Corrección documental'
  })
  assert.equal(presentation.buildPolCorrectionPayload(draft, 'case-a', 22), null)
  assert.equal(presentation.buildPolCorrectionPayload(draft, 'case-b', 21), null)
  assert.equal(presentation.buildPolCorrectionPayload({ ...draft, reason: ' ' }, 'case-a', 21), null)
})

test('regional plan generates exact three LCL legs, with both real HUB services and no estimated actuals', () => {
  const stops=[{id:'cn',countryCode:'CN',terminalType:'CY'},{id:'pa',countryCode:'PA',terminalType:'CY'},
    {id:'cr',countryCode:'CR',terminalType:'SD'},{id:'hn',countryCode:'HN',terminalType:'SD'}]
  const stages=[{id:'pa-stage',departmentCode:'PANAMA',status:'WAITING_ARRIVAL'},
    {id:'cr-stage',departmentCode:'COSTA_RICA',status:'WAITING_ARRIVAL'},
    {id:'hn-stage',departmentCode:'DESTINO_HN',status:'WAITING_ARRIVAL'}]
  const legs=presentation.buildStandardHubLegs(['CN','PA','CR','HN'],stops,['p-service','c-service'],stages,'transit','LCL')
  assert.deepEqual(legs.map(x=>[x.fromLocationId,x.toLocationId,x.transportCode,x.destinationStageId,x.destinationServiceLineId]),[
    ['cn','pa','MARITIME','pa-stage','p-service'],['pa','cr','ROAD','cr-stage','c-service'],['cr','hn','ROAD','hn-stage',null]
  ])
  assert.equal(presentation.buildStandardHubLegs(['CN','PA','CR','HN'],stops,['p-service','p-service'],stages,'transit','LCL'),null)
  assert.equal(presentation.buildStandardHubLegs(['CN','PA','CR','HN'],stops.slice(0,3),['p-service','c-service'],stages,'transit','LCL'),null)
  const fcl=presentation.buildStandardHubLegs(['CN','PA','HN'],[stops[0],stops[1],stops[3]],['p-service'],stages,'transit','FCL')
  assert.equal(fcl.length,2)
  const ltl=presentation.buildStandardHubLegs(['PA','CR','HN'],stops.slice(1),['c-service'],stages,'transit','LTL')
  assert.deepEqual(ltl.map(x=>x.transportCode),['ROAD','ROAD'])
})

test('shared planning estimate does not require execution projection and rejects stale version', () => {
  const shared = {...leg, canConfirmActuals:false, canLinkConsolidation:false}
  const response = {...itinerary, transit:[], sharedPlanningLegs:[shared]}
  const draft = {...estimateDraft(shared, 7), eta:'2026-12-03'}
  assert.deepEqual(buildLegEstimatePatch(response,draft),{expectedCaseVersion:7,expectedLegVersion:3,eta:draft.eta})
  assert.equal(buildLegEstimatePatch({...response,caseVersion:8},draft),null)
  assert.equal(buildLegEstimatePatch({...response,sharedPlanningLegs:[{...shared,canEditEstimates:false}]},draft),null)
})

test('date-only editing preserves the historical local day and explicit clearing', () => {
  assert.equal(presentation.formatLegCalendarDate('2026-11-28T02:00:00Z', -360), '2026-11-27')
  assert.equal(presentation.formatLegCalendarDate('2026-11-28T22:00:00Z', 480), '2026-11-29')
  const draft = estimateDraft(leg, 7)
  assert.equal(draft.etd, '2026-11-28')
  assert.equal(draft.eta, '2026-12-01')
  draft.eta = ''
  assert.deepEqual(buildLegEstimatePatch(itinerary, draft), { expectedCaseVersion: 7, expectedLegVersion: 3, eta: '' })
})
