import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { formatCaseLastUpdate } from '../src/modules/operations/utils/caseLastUpdate.ts'

test('formats actual UTC instants in Costa Rica including seconds and day rollover', () => {
  assert.equal(formatCaseLastUpdate('2026-12-17T21:41:00Z'), '17/12/2026 15:41:00')
  assert.equal(formatCaseLastUpdate('2026-12-18T00:05:09Z'), '17/12/2026 18:05:09')
  assert.equal(formatCaseLastUpdate('2026-12-18T06:00:00Z'), '18/12/2026 00:00:00')
  assert.equal(formatCaseLastUpdate(undefined), '—')
  assert.equal(formatCaseLastUpdate('not a date'), '—')
})

test('drawer displays the backend value between Operativo and Servicios and reloads on SignalR', () => {
  const source = readFileSync(new URL('../src/modules/operations/views/OperationsCasesView.vue', import.meta.url), 'utf8')
  const card = source.slice(source.indexOf('title="Expediente operativo"'), source.indexOf('title="Cuenta y contactos"'))
  assert.ok(card.indexOf('Operativo</p>') < card.indexOf('Última actualización'))
  assert.ok(card.indexOf('Última actualización') < card.indexOf('Servicios</p>'))
  assert.match(card, /<Clock\b/)
  assert.match(card, /formatCaseLastUpdate\(selected.updatedAtUtc\)/)
  assert.match(source, /useOperationsCaseRealtime\(selectedCaseId,[\s\S]*?refreshSelected\(\)/)
})
