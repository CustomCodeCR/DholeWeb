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
  assert.match(edit, /Historial de devoluciones/)
  assert.match(panel, /dark:bg-\[#14211d\]/)
})

test('Return dialog does not display the internal request UUID', () => {
  assert.doesNotMatch(panel, /Solicitud \{\{ returnTarget\.id \}\}/)
  assert.match(panel, /Devolver tarifa/)
})

test('Every return opens a full workspace instead of the legacy modal', () => {
  assert.match(seller, /label="Ver devolución"/)
  assert.match(seller, /@click="openReturnWorkspace\(request\)"/)
  assert.match(seller, /function openReturnWorkspace[\s\S]*?if \(canEditRequest\(request\)\)[\s\S]*?editRequest\(request\)[\s\S]*?selectedReturnRequestId\.value = request\.id/)
  assert.match(seller, /:read-only-request=/)
  assert.match(seller, /selectedReturnRequest = computed/)
  assert.doesNotMatch(seller, /title="Detalle de la devolución"/)
  assert.match(edit, /v-if="!isReadOnly" seller-request-mode/)
  assert.match(edit, /entry\.returnedByName/)
  assert.match(edit, /entry\.returnedAtUtc/)
  assert.match(edit, /entry\.reason/)
})

const duplicateTransform = read('build/pricingSellerRequestDuplicate.ts')

test('Returned seller request opens the shared edit wizard with server return context above it', () => {
  assert.match(edit, /const returnedRequest = computed/)
  assert.match(edit, /loadedEditContext\.value = request\.status === 'Returned'[\s\S]*pricingReturnHistory\?\.length \? request : null/)
  assert.match(edit, /<section v-if="returnedRequest"[\s\S]*Motivo de la devolución actual[\s\S]*Historial de devoluciones[\s\S]*<PricingAlternativeWizardCrystal v-if="!isReadOnly" seller-request-mode/)
  assert.match(edit, /:seller-edit-request-id="sellerEditRequestId"/)
  assert.match(transform, /sellerReturnedRequest\.value = request\.status === 'Returned'/)
  assert.match(duplicateTransform, /sellerReturnedRequest \? 'Volver a enviar a Pricing' : 'Guardar cambios'/)
  assert.match(transform, /props\.sellerEditRequestId \? 'PUT' : 'POST'/)
})

test('pending modification linked to a QUO is editable in both seller views without creating another request', () => {
  const detail = read('src/modules/pricing/views/PricingSellerRateDetailView.vue')
  assert.match(seller, /request.kind === 'Modification' && request.status === 'Open' && !request.preparedRevisionNumber/)
  assert.match(seller, /if \(existing\) \{ editRequest\(existing\); return \}/)
  assert.match(seller, /Editar modificación/)
  assert.match(detail, /requestId: editableModificationId.value/)
  assert.match(edit, /request.kind === 'Modification' && request.status === 'Open' && !request.preparedRevisionNumber/)
  assert.match(transform, /modification && request.status === 'Open' && !prepared/)
  assert.match(transform, /!modification && requestWithOwner.poeId/)
  assert.match(transform, /props\.sellerEditRequestId \? 'PUT' : 'POST'/)
})
