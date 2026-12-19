import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checklistPhaseGroups } from '../src/modules/operations/utils/departmentChecklistGroups.ts'
test('Panama checklist follows local flow without changing Costa Rica', () => {
  const codes = ['PAN-08','PAN-09','PAN-10','PAN-05','PAN-04','PAN-02','PAN-01','PAN-03','PAN-07','PAN-06','PAN-11']
  const groups = checklistPhaseGroups('PANAMA', codes.map(code => ({code})))
  assert.deepEqual(groups.map(g=>g.key), ['arrival','customs','delivery','connection','free-days','closure'])
  assert.deepEqual(groups.flatMap(g=>g.rows.map(r=>r.code)), ['PAN-02','PAN-03','PAN-04','PAN-06','PAN-01','PAN-05','PAN-07','PAN-10','PAN-09','PAN-11','PAN-08'])
  assert.equal(checklistPhaseGroups('COSTA_RICA',[{code:'CRC-01'}])[0]?.key,'warehouse')
})
test('Panama uses shared DH cards and the existing sticky destination checklist', () => {
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue', import.meta.url),'utf8')
  assert.ok(view.includes('[1,9,10,11,3,4,12,13,2,5,14]'))
  assert.match(view, /v-if="field.kind.endsWith\('-list'\)"[\s\S]{0,180}<DhMultiSelect/)
  assert.ok(view.includes('No hay documentos registrados para este requisito.'))
  assert.ok(view.includes('La liquidación operativa no sustituye la aprobación financiera.'))
  assert.ok(view.includes('data-operations-destination-bento'))
  assert.ok(view.includes('Las gestiones de este tramo no acreditan la entrega en el destino final.'))
  assert.ok(view.includes('Single shared checklist: sticky right rail'))
})
