import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
test('19 Operations itinerary and transit endpoint scopes have matching gates', () => {
 const scopes = read('src/core/auth/scopes.ts')
 const api = read('src/modules/operations/services/operationsApi.ts')
 const consolidation = read('src/modules/operations/services/consolidationItineraryApi.ts')
 const rows = [...api.matchAll(/\['(GET|POST|PUT)', \/(.+?)\/, OPERATIONS_SCOPES\.granular\.(\w+)\]/g)].map(([,method,pattern,key])=>[method,new RegExp(pattern),key])
 const expected = [
  [
    "GET",
    "/api/operations/cases/sample/transit/tracking",
    "transitViewTracking",
    "dhole.operations.transit.view-tracking"
  ],
  [
    "POST",
    "/api/operations/cases/sample/transit/tracking",
    "transitCreateObservation",
    "dhole.operations.transit.create-observation"
  ],
  [
    "POST",
    "/api/operations/cases/sample/transit/origin-review",
    "transitReviewOrigin",
    "dhole.operations.transit.review-origin"
  ],
  [
    "POST",
    "/api/operations/cases/sample/transit/arrival",
    "transitConfirmArrival",
    "dhole.operations.transit.confirm-arrival"
  ],
  [
    "POST",
    "/api/operations/cases/sample/transit/handoff",
    "transitHandoff",
    "dhole.operations.transit.handoff"
  ],
  [
    "GET",
    "/api/operations/cases/sample/itinerary",
    "itineraryView",
    "dhole.operations.itinerary.view"
  ],
  [
    "POST",
    "/api/operations/cases/sample/itinerary/draft",
    "itinerarySaveDraft",
    "dhole.operations.itinerary.save-draft"
  ],
  [
    "POST",
    "/api/operations/cases/sample/itinerary/sample/estimates",
    "itineraryEditEstimates",
    "dhole.operations.itinerary.edit-estimates"
  ],
  [
    "GET",
    "/api/operations/consolidation-itineraries",
    "consolidationItinerariesView",
    "dhole.operations.consolidation-itineraries.view"
  ],
  [
    "POST",
    "/api/operations/consolidation-itineraries",
    "consolidationItinerariesCreate",
    "dhole.operations.consolidation-itineraries.create"
  ],
  [
    "PUT",
    "/api/operations/consolidation-itineraries/sample",
    "consolidationItinerariesEdit",
    "dhole.operations.consolidation-itineraries.edit"
  ],
  [
    "POST",
    "/api/operations/consolidation-itineraries/sample/cases",
    "consolidationItinerariesLinkCase",
    "dhole.operations.consolidation-itineraries.link-case"
  ],
  [
    "GET",
    "/api/operations/consolidation-itineraries/sample/cases",
    "consolidationItinerariesViewCases",
    "dhole.operations.consolidation-itineraries.view-cases"
  ],
  [
    "POST",
    "/api/operations/cases/sample/origin/transfers",
    "originTransfer",
    "dhole.operations.origin.transfer"
  ],
  [
    "POST",
    "/api/operations/cases/sample/workflow/prepare",
    "workflowPrepare",
    "dhole.operations.workflow.prepare"
  ],
  [
    "POST",
    "/api/operations/cases/sample/itinerary/sample/actuals",
    "itineraryConfirmActuals",
    "dhole.operations.itinerary.confirm-actuals"
  ],
  [
    "POST",
    "/api/operations/cases/sample/itinerary/sample/destination/draft",
    "itinerarySaveDestinationDraft",
    "dhole.operations.itinerary.save-destination-draft"
  ],
  [
    "POST",
    "/api/operations/cases/sample/itinerary/sample/destination/complete",
    "itineraryCompleteDestination",
    "dhole.operations.itinerary.complete-destination"
  ],
  [
    "POST",
    "/api/operations/cases/sample/workflow/documentation/complete",
    "workflowCompleteDocumentation",
    "dhole.operations.workflow.complete-documentation"
  ]
]
 for (const [method,path,key,scope] of expected) {
  assert.ok(scopes.includes(key + ": '" + scope + "'"),scope)
  if (path.includes('/consolidation-itineraries')) assert.ok(consolidation.includes('assertOperationsScope(OPERATIONS_SCOPES.granular.' + key + ','),key)
  else assert.equal(rows.find(([verb,pattern])=>verb===method&&pattern.test(path))?.[2],key)
 }
 assert.equal(new Set(expected.map(row=>row[3])).size,19)
})
