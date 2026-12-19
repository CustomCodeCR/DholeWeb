import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url), 'utf8')
test('documentation uses existing DH cards and one sticky checklist, with responsive stacking', () => {
  assert.ok(view.includes("selectedTab === 'DOCUMENTACION' ? 'grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(300px,30%)]'"))
  assert.ok(view.includes("selectedTab === 'DOCUMENTACION' ? 'xl:sticky xl:top-24 xl:max-h-"))
  assert.equal(view.split('<DhCard v-if="showDepartmentChecklist"').length, 2)
  for (const label of ['Información del expediente','data-unified-document-registry title="Documentación"','label="Generar documento"','title="Historial de versiones"','title="Eliminar documento"','title="Nueva versión"']) assert.ok(view.includes(label))
  assert.ok(view.includes('protectedDocuments.value?.caseId === caseId.value'))
  assert.ok(view.includes('b.versionNumber - a.versionNumber'))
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
