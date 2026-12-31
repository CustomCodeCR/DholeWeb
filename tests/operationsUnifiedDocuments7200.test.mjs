import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
const source = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8')
const view = source('modules/operations/views/OperationsCaseDetailView.vue')
const viewer = source('modules/storage/components/StorageFileViewer.vue')
const storage = source('core/services/storageService.ts')
const api = source('modules/operations/services/operationsApi.ts')
test('one authorized, server-labelled registry is reused in all operational areas', () => {
  assert.equal(view.split('data-unified-document-registry').length,2)
  assert.match(view,/operationalDocumentRows\(protectedDocuments.value, caseId.value\)/)
  assert.match(view,/documentCatalog\.value\.find\(item => item.code === code\)/)
  assert.match(view,/registeredStorageIds/)
  assert.match(view,/currentDocumentRegistryRows\(protectedDocuments.value, caseId.value, protectedDocumentRows.value\)/)
  assert.match(view,/data-unified-document-registry title="Documentación"/)
  assert.match(view,/label: 'Versión'/)
  assert.match(view,/\{ key: 'uploadedBy', group: 'Carga documental', label: 'Subido por' \}/)
  assert.match(view,/formatCaseLastUpdate\(row.uploadedAtUtc\)/)
  assert.doesNotMatch(view,/const documentTypeLabels:/)
})
test('multi-format intake does not depend on preview; each file has its own classification', () => {
  const queue = view.slice(view.indexOf('function queueCaseDocuments'),view.indexOf('async function uploadCaseDocuments'))
  for (const ext of ['doc','docx','xls','xlsx','pdf','jpg','jpeg','png','webp','gif','tiff','tif','bmp','heic','heif'])
    assert.match(view,new RegExp('\\.'+ext+'[,\']'))
  assert.match(queue,/uploadableFileName\(file.name\)/)
  assert.doesNotMatch(queue,/previewMimes|previewableFileName/)
  assert.match(view,/const documentTypeCode = documentFileType\(file\)/)
  assert.match(view,/documentFileTypes.set\(file, String\(\$event/)
  assert.match(view,/masterDocumentId: family\?\.value \|\| documentFileMaster\(file\)/)
})
test('protected preview accepts only sanitized representations, with a separate authorized original download', () => {
  assert.match(viewer,/getOperationsDocumentPreview\(props.operationsOwnerStageId, props.id\)/)
  assert.match(viewer,/mime === 'text\/plain'/)
  assert.match(viewer,/mime === 'image\/png'/)
  assert.match(viewer,/Vista previa no disponible. Descargue el original/)
  assert.match(viewer,/downloadOperationsDocument\(props.operationsOwnerStageId, props.id, props.fileName\)/)
  assert.match(storage,/operations-documents.*\/preview/)
  assert.match(storage,/assertProtectedDocumentScopes\(STORAGE_SCOPES.operationsDocuments.download, OPERATIONS_SCOPES.granular.documentAccessCheckRead/)
  assert.doesNotMatch(viewer,/v-html/)
})
test('document removal uses permission flags and version concurrency on the protected API', () => {
  assert.match(view,/row.canRemoveVersion/)
  assert.match(view,/operationsApi.removeCaseDocumentVersion\(id, row.documentId, row.id, \{ expectedVersion: row.documentVersion, reason \}\)/)
  assert.match(api,/documents\/v2\/\$\{documentId\}\/versions\/\$\{versionId\}\/remove/)
  assert.match(view,/Confirmar eliminación/)
  assert.match(view,/void refreshDocumentProjection\(\)/)
  assert.doesNotMatch(view,/setInterval\(/)
})
test('document registry removes review and comment actions, preserving audit and API history', () => {
  assert.doesNotMatch(view,/title="Comentar documento"|title="Revisar documento"|title="Estado documental"/)
  assert.match(api,/documents\/v2\/\$\{documentId\}\/comments/)
  assert.match(view,/entry.comment/)
  assert.match(view,/title="Historial de versiones"/)
  assert.match(view,/documentDefinition\(row.documentTypeCode\)\?\.versioned === true/)
  assert.match(view,/title="Nueva versión"/)
  assert.match(view,/title="Eliminar documento"/)
  assert.match(view,/pagedRegistryRows/)
})
test('all system-generated types remain visible without authorizing unapproved templates', () => {
  assert.match(view,/systemGenerationCatalog = computed\(\(\) => documentCatalog.value.filter\(item => !item.legacy && item.generatedBySystem\)\)/)
  assert.match(view,/v-for="item in systemGenerationCatalog"/)
  assert.match(view,/approvedGenericDraftTypes: readonly string\[\] = \[\]/)
  assert.match(view,/approvedGenericDraftTypes.includes\(item.code\)/)
  assert.match(view,/return 'Sin plantilla'/)
  assert.match(view,/v-if="canGenerateCaseDocuments" class="space-y-3"/)
})

test('upload comments are per-file with general fallback and rendered only on authorized rows', () => {
  assert.match(view, /documentFileComments\.value\.get\(file\)\?\.trim\(\) \|\| documentUploadComment\.value\.trim\(\)/)
  assert.match(view, /comment: documentFileComment\(file\) \|\| null/)
  assert.match(view, /row\.operational\?\.comment/)
  assert.match(view, /filterDocumentRegistry\(unifiedRegistryRows\.value, documentTypeFilter\.value, documentSearch\.value, protectedDocumentRows\.value\)/)
})

test('a recovered document association allows navigation and real stage edits still block it', () => {
  const select = view.slice(view.indexOf('function selectCaseTab('), view.indexOf('function openStageCosts('))
    .replace('key: string','key')
  const state = Object.fromEntries([
    'commonDraft', 'destinationDraft', 'transitFormOpen', 'originEditing', 'originSaveDirty',
    'originPlanningSaving', 'originPlanningDirty', 'weightDirty', 'cargoEdit', 'originGcfDirty', 'legDirty', 'legSaving', 'standardHubDraft', 'cargoBusy', 'documentationEditing',
    'documentOnlyAccess', 'openingCompleted', 'selectedRoutingStage', 'costWorkspaceStageId', 'editing',
  ].map(key => [key, { value: false }]))
  Object.assign(state, {
    routingTabStages: { value: [{ id: 'stage', kind: 'ORIGIN' }] },
    selectedRoutingId: { value: 'stage' }, selectedTab: { value: 'COORDINACION_ORIGEN' },
    documentUploadPending: { value: { storageFileId: 'existing-asset' } },
    documentUploadFiles: { value: [] }, documentUploadBusy: { value: false },
    routing: { state: { busy: false } }, error: { value: '' },
    level: () => 'EDITABLE', tabs: [{ code: 'RESUMEN' }, { code: 'QUO' }],
    originPartialSnapshot: false,
  })
  const navigate = runInNewContext(select + '\nselectCaseTab', state)
  state.originEditing.value = true
  state.originSaveDirty.value = true
  navigate('RESUMEN')
  assert.equal(state.selectedTab.value, 'COORDINACION_ORIGEN')
  assert.match(state.error.value, /Guarde o cancele/)
  state.originSaveDirty.value = false
  navigate('RESUMEN')
  navigate('QUO')
  assert.equal(state.selectedTab.value, 'QUO')
  assert.equal(state.error.value, '')
  assert.equal(state.documentUploadPending.value.storageFileId, 'existing-asset')
})
