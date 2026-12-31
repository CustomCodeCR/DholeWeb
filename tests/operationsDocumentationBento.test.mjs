import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('documentation uses existing DH cards and the shared registry', () => {
  for (const label of ['Equipos y mercancías','data-unified-document-registry title="Documentación"','label="Generar documento"','title="Historial de versiones"','title="Eliminar versión"','title="Agregar versión"']) assert.ok(view.includes(label))
  assert.ok(view.includes('protectedDocuments.value?.caseId === caseId.value'))
  assert.ok(view.includes('documentaryVersion(b) - documentaryVersion(a)'))
  assert.doesNotMatch(view,/title="Estado documental"|title="Recepción y generación"/)
  assert.ok(view.includes('originPartyLabel(party.key)'))
  assert.doesNotMatch(view,/setInterval\(/)
})


test('protected document upload identity is independent of filename and retained until acknowledgement', () => {
  const storage = readFileSync(new URL('../src/core/services/storageService.ts', import.meta.url), 'utf8')
  assert.match(storage, /new WeakMap<File, Map<string, string>>\(\)/)
  assert.match(storage, /requests\.get\(ownerKey\) \?\? crypto\.randomUUID\(\)/)
  assert.match(storage, /body\.append\('uploadId', uploadId\)/)
  assert.match(storage, /if \(!uploaded\?\.id\) throw new Error/)
  assert.match(storage, /requests\.delete\(ownerKey\)/)
})
