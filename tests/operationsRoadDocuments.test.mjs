import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
const itinerary = read('src/modules/operations/views/OperationsItinerariesView.vue')
const api = read('src/modules/operations/services/operationsApi.ts')
const itineraryApi = read('src/modules/operations/services/consolidationItineraryApi.ts')

test('road document editing reuses the existing documentation card and DH components', () => {
  for (const token of ['roadDocumentVisible', 'roadDocumentColumns', 'DhDataTable', 'DhInput', 'DhSelect', 'DhTextarea',
    'Factura comercial', 'Packing List', 'Orden de carga', 'Flete internacional', 'Seguro (solo si aplica)'])
    assert.ok(detail.includes(token), token)
  assert.match(detail, /expectedCaseVersion: snapshot.caseVersion, expectedDraftVersion: snapshot.draftVersion/)
  assert.match(detail, /OPERATIONS_ROAD_DRAFT_VERSION_CONFLICT/)
  assert.match(detail, /resetRoadDocument\(\); origin.value = null/)
  assert.match(api, /\/road-document-draft/)
})

test('generic HTML cannot be used for terrestrial manifest preparation', () => {
  assert.match(detail, /roadDocumentApplicable.value && item.code === 'CARGO_MANIFEST'/)
  assert.match(detail, /plantilla DOCX original/)
  assert.match(detail, /!roadDocumentSnapshot.issuanceEnabled/)
})

test('itinerary reads complete server manifest projection rather than visible page totals', () => {
  assert.match(itineraryApi, /\/road-manifest-preparation/)
  assert.match(detail, /consolidationItineraryApi.roadManifestPreparation\(id\)/)
  assert.match(detail, /caseManifestRows/)
  assert.match(detail, /manifestPreparation.blockers/)
  assert.match(detail, /!manifestPreparation.issuanceEnabled/)
  assert.match(itinerary, /useOperationsDashboardRealtime\(reconcile\)/)
  assert.doesNotMatch(itinerary, /setInterval\(/)
})

 test('road document visibility requires transport and shipment, and stays within the case', () => {
  assert.match(detail, /supportsRoadDocuments\(record.value.modalityCode, record.value.openingDataJson\)/)
  assert.match(detail, /selectedTab.value === 'DOCUMENTACION' && roadDocumentApplicable.value/)
  assert.doesNotMatch(itinerary, /Preparación de manifiestos terrestres/)
  assert.match(detail, /Preparación de manifiestos terrestres/)
})

 test('OCR operates only within the case and requires explicit review', () => {
  assert.match(api, /\/road-document-ocr/)
  assert.match(detail, /COMMERCIAL_INVOICE','PACKING_LIST','LOADING_ORDER/)
  assert.match(detail, /expectedCaseVersion: snapshot.caseVersion/)
  assert.match(detail, /function applyRoadOcrField/)
  assert.match(detail, /!form.reviewedFields\[field.key\]/)
  assert.match(detail, /roadDocumentForm.value.lines.length === 0/)
  assert.match(detail, /ocrSourceVersionIds/)
  assert.match(detail, /result.versionId === source.versionId/)
  assert.doesNotMatch(itinerary, /Analizar documentos \(OCR\)/)
})

test('road Word preview uses authorized binary download and saved versions', () => {
  assert.ok(api.includes('fetchProtectedBlob'))
  assert.ok(api.includes('/road-document-preview/'))
  assert.ok(detail.includes('snapshot.caseVersion, snapshot.draftVersion'))
  assert.ok(detail.includes('roadDocumentDirty.value || roadDocumentStale.value'))
  assert.ok(detail.includes('application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
  assert.ok(detail.includes('Carta porte · Word'))
  assert.ok(detail.includes('Manifiesto por carga · Word'))
  assert.ok(detail.includes('URL.revokeObjectURL(url)'))
})

test('grouped preview uses complete authorized snapshot and actual DOCX/PDF responses', () => {
  assert.ok(itineraryApi.includes('downloadRoadManifestPreview'))
  assert.ok(itineraryApi.includes('previewNumber: number, snapshotToken, format'))
  assert.ok(detail.includes('snapshot.previewBlockers?.length'))
  assert.ok(detail.includes('caseManifestRows.value.some'))
  assert.ok(detail.includes('manifestPreparation.value === snapshot'))
  assert.ok(detail.includes('downloadGroupedManifest(row, \'pdf\')'))
  assert.ok(detail.includes('Carta porte · PDF'))
  assert.ok(detail.includes('Manifiesto por carga · PDF'))
  assert.ok(detail.includes("format === 'pdf' ? 'application/pdf'"))
})


test('road download surfaces template and renderer failures without discarding their codes', () => {
  const fetcher = read('src/core/api/fetchConfig.ts')
  assert.ok(fetcher.includes('OPERATIONS_ROAD_[A-Z_]{1,70}'))
  for (const code of ['OPERATIONS_ROAD_TEMPLATE_REVIEW_REQUIRED', 'OPERATIONS_ROAD_TEMPLATE_UNAVAILABLE', 'OPERATIONS_ROAD_TEMPLATE_INVALID', 'OPERATIONS_ROAD_PDF_LAYOUT_UNAVAILABLE', 'OPERATIONS_ROAD_PDF_BUSY', 'OPERATIONS_ROAD_PDF_CONVERSION_FAILED']) assert.ok(detail.includes(code), code)
  assert.ok(detail.includes('roadDocumentError.value = roadPreviewErrorMessage(error)'))
  assert.ok(detail.includes('manifestError.value = roadPreviewErrorMessage(error, true)'))
})


test('road document downloads no longer require manual template activation', () => {
  assert.ok(detail.includes('Descarga la carta porte y el manifiesto en Word o PDF con el formato original.'))
  assert.ok(!detail.includes('la descarga requiere las plantillas originales habilitadas en el servidor'))
})

 test('road printable fields use the server projection and are grouped by owner', () => {
  assert.ok(detail.includes('roadDocumentSnapshot.value?.inheritedFields'))
  assert.ok(!detail.includes('const roadPartyAddresses ='))
  assert.ok(detail.includes('roadInheritedGroups'))
  assert.ok(detail.includes('Discrepancias por revisar'))
  assert.ok(detail.includes('estimatedWeightKg.value'))
})

test('physical cargo places are independent editable fields, not inherited route labels', () => {
  for (const key of ['loadingPlace', 'unloadingPlace', 'finalDeliveryPlace'])
    assert.ok(detail.includes(':model-value="roadDocumentForm.reviewedFields.' + key + " ?? ''\""))
  assert.ok(detail.includes("keys: ['cargoOrigin','destination','exitCustoms','entryCustoms','loadingDate']"))
  assert.ok(detail.includes('roadOtherEditableKeys'))
})
