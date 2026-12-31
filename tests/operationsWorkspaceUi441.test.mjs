import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('operations reuses shared tables, prioritizes validation and retains quote and ACL guards', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  assert.match(detail, /<DhDataTable[^>]+:sticky-actions="false" :columns="costColumns" :rows="group\.rows"/)
  assert.match(detail, /#cell-actions="\{ row \}"/)
  assert.match(detail, /auth.hasScope\('operations.cost.read'\)/)
  assert.match(detail, /<OperationsApertureValidationPanel/)
  assert.match(detail, /Responsabilidad por confirmar/)
  assert.doesNotMatch(detail, /Opción comercial aceptada: \{\{ quote.quoteOptionId/)
  assert.match(detail, /<DhTabs :model-value="selectedRoutingId \|\| selectedTab"/)
})
test('shared drawer uses opaque theme background and operations uses shared responsive table', () => {
  const drawer = read('src/shared/components/organisms/DhDrawer.vue')
  assert.match(drawer, /bg-\[var\(--dh-bg\)\]/)
  assert.match(drawer, /<slot name="footer"\s*\/>/)
  const dashboard = read('src/modules/dashboard/components/OperationsRoleDashboard.vue')
  assert.match(dashboard, /<DhDataTable v-else :columns="recentColumns"/)
  const cases = read('src/modules/operations/views/OperationsCasesView.vue')
  assert.match(cases, /label="Procedencia"/)
  assert.match(cases, /openingText\('clientPoReference'\)/)
})

test('accepted commercial data uses actual quote number, scoped snapshot and readable labels', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const cases = read('src/modules/operations/views/OperationsCasesView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  const helper = read('src/modules/operations/utils/commercialPresentation.ts')
  const audit = read('src/modules/operations/utils/operationsAudit.ts')
  assert.match(cases, /row\.quoteNumber/)
  assert.doesNotMatch(cases, />Ver QUO</)
  assert.match(detail, /snapshotCosts\.value\.length \? snapshotCosts\.value/)
  assert.match(detail, /auth\.hasScope\('operations\.finance\.manage'\)/)
  assert.match(api, /snapshotItems\?: OperationsSnapshotCost\[\]/)
  assert.match(helper, /rate\.revisionNumber !== quote\.snapshotVersion/)
  assert.match(helper, /normalizeIncotermCode/)
  assert.match(audit, /'quoteid', 'acceptedoptionid', 'sourceeventid'/)
})

test('automatic Aperturas pool displays every pending reviewer with authorized labels', () => {
  const cases = read('src/modules/operations/views/OperationsCasesView.vue')
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const api = read('src/modules/operations/services/operationsApi.ts')
  assert.match(cases, /v-for="id in row.pendingValidatorIds"/)
  assert.match(cases, /result\.people/)
  assert.match(cases, /caseClientNames\[row.id\]/)
  assert.match(detail, /work\.people/)
  assert.match(api, /pendingValidatorIds\?: string\[\]/)
})

test('automatic opening requires only one approval and sends to Origin', () => {
  const panel = read('src/modules/operations/components/OperationsApertureValidationPanel.vue')
  const dashboard = read('src/modules/dashboard/components/OperationsRoleDashboard.vue')
  assert.match(panel, /Equipo previsto/)
  assert.doesNotMatch(panel, /segunda aprobación|segundo operativo/)
  assert.match(dashboard, /Math\.min\(1, row\.approvedReviews\) \+ ' \/ 1'/)
})

test('commercial snapshot cost metadata and terms use shared controls and the QUO financial permission', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  const costTable = detail.slice(detail.indexOf('title="Costos de la QUO"'), detail.indexOf('data-operational-workspace'))
  assert.match(costTable, /#cell-unitCost/)
  assert.match(costTable, /chargeBasisLabel\(row\.chargeBasis\)/)
  assert.match(costTable, /row\.quantity/)
  assert.match(costTable, /amountLabel\(row\.unitCost\)/)
  assert.match(detail, /key: 'costDetailType'/)
  assert.match(detail, /auth\.hasScope\(OPERATIONS_SCOPES\.quote\.viewFinancialDetail\)/)
  const financial = read('src/modules/operations/components/OperationsQuoteFinancialDetail.vue')
  assert.match(financial, /title="Condiciones de la QUO aceptada"/)
  assert.match(financial, /detail\.value = undefined/)
  assert.match(financial, /detail\.value\?\.conditions/)
})


test('origin consolidates logistics fields and places controls beside the main workspace', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  assert.match(detail, /2xl:grid-cols-\[minmax\(0,2fr\)_minmax\(320px,1fr\)\]/)
  assert.match(detail, /title: 'Información real de mercancía', padding: 'sm'/)
  assert.match(detail, /originInlineWeight && originCargoGroup\(group.title\)/)
  assert.match(detail, /title: 'Información real de mercancía', padding: 'sm', class: 'min-w-0 order-\[14\] 2xl:col-span-2/)
  assert.match(detail, /amountLabel\(confirmedWeightKg\)/)
  assert.match(detail, /amountLabel\(estimatedWeightKg\)/)
  assert.doesNotMatch(detail, /title="Perfil operativo y tránsito estimado"/)
  assert.match(detail, /<h3 class="text-sm font-bold" :class="originBento \? 'sr-only' : ''">Peso de la mercancía<\/h3>/)
  assert.match(detail, /label: 'Días de tránsito estimados', value: estimatedTransitLabel/)
  // Non-Bento profiles retain the original sidebar; maritime and FTL use the shared Bento controls.
  const sidebarStart = detail.indexOf(`<div v-if="selectedTab !== 'DOCUMENTACION'" :class="originBento || selectedTab === 'TRANSITO' || selectedTab === 'APERTURAS' || selectedTab === 'FINANZAS' ? 'contents' : 'min-w-0 space-y-4'">`)
  assert.ok(sidebarStart >= 0, 'shared department controls must retain the non-maritime sidebar')
  const sidebarEnd = detail.indexOf('data-unified-document-registry', sidebarStart)
  assert.ok(sidebarEnd > sidebarStart, 'the registry remains outside the shared controls')
  const sidebar = detail.slice(sidebarStart, sidebarEnd)
  assert.match(sidebar, /title="Transferencia operativa" class="order-\[99\]/)
  assert.match(detail, /const originMaritimeBento = computed\(\(\) => selectedTab.value === 'COORDINACION_ORIGEN' && originMaritimeProfile.value\)/)
  assert.doesNotMatch(sidebar, /title="Transferencia a Tránsito"/)
  assert.match(detail, /data-unified-document-registry title="Documentación"/)
  assert.match(detail, /@click="finishOriginEditing"/)
  assert.match(detail, /@click="openDocumentAction\('upload'\)"/)
  assert.match(detail, /routing.command\(stage,'ADVANCE'\)/)
})


test('case header shows urgency beside refresh using the server capability', () => {
  const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
  assert.match(detail, /<DhBadge v-if="record\?\.isUrgent" variant="danger">CARGA URGENTE<\/DhBadge>/)
  assert.match(detail, /<DhButton v-if="record\?\.canManageUrgency"[^>]*'Quitar urgencia' : 'Marcar como urgente'[^>]*\/>\s*<DhButton[^>]*label="Actualizar"/)
})

test('operational dashboard and validation queue show urgency alongside existing status', () => {
  for (const view of ['dashboard/components/OperationsRoleDashboard', 'operations/views/OperationsAperturesView']) {
    const source = read('src/modules/' + view + '.vue')
    assert.match(source, /<DhBadge v-if="row\.isUrgent" variant="danger"[^>]*>CARGA URGENTE<\/DhBadge>/)
    assert.match(source, /#cell-status=/)
  }
})
