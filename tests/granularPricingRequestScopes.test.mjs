import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const registry = readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
const guard = readFileSync(new URL('../src/core/auth/granularPricingRequestScope.ts', import.meta.url), 'utf8')
const client = readFileSync(new URL('../src/core/api/callEndpoint.ts', import.meta.url), 'utf8')

test('all 30 request and seller endpoint scopes are registered and checked by the shared client', () => {
  const expected = [
  [
    "requestViewLinked",
    "dhole.pricing.rate-requests.view-linked"
  ],
  [
    "requestViewDetail",
    "dhole.pricing.rate-requests.view-detail"
  ],
  [
    "requestAttachRate",
    "dhole.pricing.rate-requests.attach-rate"
  ],
  [
    "requestComplete",
    "dhole.pricing.rate-requests.complete"
  ],
  [
    "requestCancel",
    "dhole.pricing.rate-requests.cancel"
  ],
  [
    "requestReturnToSeller",
    "dhole.pricing.rate-requests.return-to-seller"
  ],
  [
    "requestEditWorkStatus",
    "dhole.pricing.rate-requests.edit-work-status"
  ],
  [
    "requestEditPricingRoute",
    "dhole.pricing.rate-requests.edit-pricing-route"
  ],
  [
    "requestPrepareModification",
    "dhole.pricing.rate-requests.prepare-modification"
  ],
  [
    "requestViewByRate",
    "dhole.pricing.rate-requests.view-by-rate"
  ],
  [
    "requestViewHistory",
    "dhole.pricing.rate-requests.view-history"
  ],
  [
    "requestViewOpen",
    "dhole.pricing.rate-requests.view-open"
  ],
  [
    "requestClaim",
    "dhole.pricing.rate-requests.claim"
  ],
  [
    "requestHeartbeat",
    "dhole.pricing.rate-requests.heartbeat"
  ],
  [
    "requestRelease",
    "dhole.pricing.rate-requests.release"
  ],
  [
    "requestReleaseOwn",
    "dhole.pricing.rate-requests.release-own"
  ],
  [
    "requestReleaseStale",
    "dhole.pricing.rate-requests.release-stale"
  ],
  [
    "requestCompleteRate",
    "dhole.pricing.rate-requests.complete-rate"
  ],
  [
    "requestViewMine",
    "dhole.pricing.rate-requests.view-mine"
  ],
  [
    "requestViewMineDetail",
    "dhole.pricing.rate-requests.view-mine-detail"
  ],
  [
    "requestEditMine",
    "dhole.pricing.rate-requests.edit-mine"
  ],
  [
    "sellerCreateModification",
    "dhole.pricing.seller-rates.create-modification"
  ],
  [
    "sellerViewModificationSource",
    "dhole.pricing.seller-rates.view-modification-source"
  ],
  [
    "sellerView",
    "dhole.pricing.seller-rates.view"
  ],
  [
    "sellerViewDetail",
    "dhole.pricing.seller-rates.view-detail"
  ],
  [
    "sellerViewDocument",
    "dhole.pricing.seller-rates.view-document"
  ],
  [
    "sellerMarkReceived",
    "dhole.pricing.seller-rates.mark-received"
  ],
  [
    "sellerEditStatus",
    "dhole.pricing.seller-rates.edit-status"
  ],
  [
    "sellerViewOptions",
    "dhole.pricing.seller-rates.view-options"
  ],
  [
    "sellerSelectGroup",
    "dhole.pricing.seller-rates.select-group"
  ]
]
  for (const [key, scope] of expected) {
    assert.ok(registry.includes(`${key}: '${scope}'`), scope)
    assert.equal(guard.split('PRICING_SCOPES.granularRequests.' + key + ']').length - 1, 1, scope)
  }
  assert.ok(client.includes('await assertGranularPricingRequestScope(String(endpoint.method), finalPath)'))
})
