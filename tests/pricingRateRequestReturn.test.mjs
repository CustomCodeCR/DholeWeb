import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const panel = read('src/modules/pricing/components/PricingRateRequestsPanel.vue')
const seller = read('src/modules/dashboard/components/SellerRoleDashboard.vue')
const edit = read('src/modules/pricing/views/PricingSellerRateRequestView.vue')
const transform = read('build/pricingSellerRequestEdit.ts')
const service = read('src/modules/pricing/services/rateRequestLeaseService.ts')
const navigation = read('src/core/utils/notificationNavigation.ts')

test('Pricing requires return reason and a valid lease, next to Continue', () => {
  assert.match(panel, /Devolver tarifa/)
  assert.match(panel, /returnReason\.trim\(\)\.length < 10/)
  assert.match(panel, /RateRequestLeaseService\.returnToSeller\(request\.id, reason\)/)
  assert.match(service, /return-to-seller/)
  assert.match(service, /X-Rate-Request-Lease/)
})

test('Seller dashboard shows reason and allows editing returned requests', () => {
  assert.match(seller, /Devuelta por Pricing/)
  assert.match(seller, /request\.returnReason \|\| request\.payload\?\.pricingReturn\?\.reason/)
  assert.match(seller, /Corregir y reenviar/)
  assert.match(edit, /\['Open', 'Returned'\]\.includes\(request\.status\)/)
  assert.match(transform, /'Returned'\]\.includes\(request\.status\)/)
  assert.match(navigation, /pricing\.rate-request\.returned/)
})

test('Seller can inspect audit history and Pricing dialog uses an opaque surface', () => {
  assert.match(seller, /pricingReturnHistory/)
  assert.match(seller, /Historial de devoluciones/)
  assert.match(panel, /dark:bg-\[#14211d\]/)
})

test('Return dialog does not display the internal request UUID', () => {
  assert.doesNotMatch(panel, /Solicitud \{\{ returnTarget\.id \}\}/)
  assert.match(panel, /Devolver tarifa/)
})

test('Returned request details use the existing DhModal instead of expanding table rows', () => {
  assert.match(seller, /import \{ DhModal \} from '@\/shared\/components\/organisms'/)
  assert.match(seller, /label="Ver devolución"/)
  assert.match(seller, /@click="request.status === 'Returned' && canEditRequest\(request\) \? editRequest\(request\) : selectedReturnRequest = request"/)
  assert.match(seller, /<DhModal[\s\S]*?:open="selectedReturnRequest !== null"/)
  assert.match(seller, /surface="solid"/)
  assert.match(seller, /selectedReturnHistory\.length/)
  assert.match(seller, /entry\.returnedByName/)
  assert.match(seller, /entry\.returnedAtUtc/)
  assert.match(seller, /entry\.reason/)
  assert.doesNotMatch(seller, /<details v-if="request\.payload\?\.pricingReturnHistory/)
})

const duplicateTransform = read('build/pricingSellerRequestDuplicate.ts')

test('Returned seller request opens the shared edit wizard with server return context above it', () => {
  assert.match(edit, /const returnedRequest = ref<SellerEditContext/)
  assert.match(edit, /returnedRequest\.value = request\.status === 'Returned' \? request : null/)
  assert.match(edit, /<section v-if="returnedRequest"[\s\S]*Motivo de la devolución actual[\s\S]*Historial de devoluciones[\s\S]*<PricingAlternativeWizardCrystal seller-request-mode/)
  assert.match(edit, /:seller-edit-request-id="sellerEditRequestId"/)
  assert.match(transform, /sellerReturnedRequest\.value = request\.status === 'Returned'/)
  assert.match(duplicateTransform, /sellerReturnedRequest \? 'Volver a enviar a Pricing' : 'Guardar cambios'/)
  assert.match(transform, /props\.sellerEditRequestId \? 'PUT' : 'POST'/)
})
