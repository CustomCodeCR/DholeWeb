import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checklistPhaseGroups } from '../src/modules/operations/utils/departmentChecklistGroups.ts'
test('regional checklist follows process order and does not force inventory', () => {
  const rows = ['REG-11','REG-08','REG-05','REG-01','REG-02','REG-07','REG-10'].map(code=>({code}))
  for (const country of ['GT','SV','HN','NI','CO','CW']) {
    const groups = checklistPhaseGroups('DESTINO_'+country,rows)
    assert.deepEqual(groups.flatMap(g=>g.rows.map(r=>r.code)), ['REG-01','REG-02','REG-05','REG-07','REG-08','REG-10','REG-11'])
    assert.ok(!groups.some(g=>g.key==='inventory'))
  }
  assert.equal(checklistPhaseGroups('COSTA_RICA',[{code:'CRC-01'}])[0]?.key,'warehouse')
  assert.equal(checklistPhaseGroups('PANAMA',[{code:'PAN-02'}])[0]?.key,'arrival')
})
test('regional destination uses existing shared Bento and sticky checklist', () => {
  const view = readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue',import.meta.url),'utf8')
  assert.ok(view.includes('[15,16,1,3,19,17,4,18,2,5]'))
  assert.ok(view.includes('data-operations-destination-bento'))
  assert.ok(view.includes('Single shared checklist: sticky right rail'))
})

test('Costa Rica partial has a separate scope and never substitutes final destination',()=>{ const view=readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue',import.meta.url),'utf8'); assert.ok(view.includes('section.scope.regionalCrPartial')); assert.ok(view.includes('Regional · cobertura parcial')); });

test('destination uses DH date and datetime controls and preserves valid blocked validation',()=> {
  const view=readFileSync(new URL('../src/modules/operations/views/OperationsCaseDetailView.vue',import.meta.url),'utf8')
  assert.match(view,/field\.kind==='instant'[\s\S]{0,350}type="datetime-local"/)
  assert.ok(view.includes('validate,partial:!validate'))
  assert.ok(view.includes('saveDestinationCommon(false)'))
  assert.ok(view.includes('saved.validated===false'))
  assert.ok(view.includes('Requisitos pendientes según los datos guardados'))
  assert.ok(view.includes('Arribo real heredado de Tránsito'))
  assert.ok(view.includes('section.documentaryRelease.confirmed ? dateLabel'))
})
