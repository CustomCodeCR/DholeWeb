import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { hasCustomerRelationship } from '../src/modules/crm/model/crmAccountRelationships.ts'

const read = path => readFileSync('src/modules/crm/' + path, 'utf8')
const workspace = read('views/CrmWorkspaceView.vue')
const editor = read('components/CrmAccountEditor.vue')
const hub = read('components/CrmAccountHub.vue')
const leadDetail = read('views/CrmRecordDetailView.vue')
const forms = read('model/crmForms.ts')

test('classification follows the exact Cliente code in any position', () => {
  const nonCustomers = ['Consignee', 'Shipper', 'Notify', 'Proveedor', 'Competidor', 'Colaborador',
    'Agente', 'Transportista', 'Otro']
  for (const code of [...nonCustomers, nonCustomers.join(', '), 'Cliente antiguo', '', null]) {
    assert.equal(hasCustomerRelationship(code), false, String(code))
  }
  for (const code of ['Cliente', 'Cliente, Shipper', 'Cliente, Proveedor', 'Proveedor, cLiEnTe ']) {
    assert.equal(hasCustomerRelationship(code), true, code)
  }
})

test('creation and editing mount fields and validate category only with Cliente', () => {
  assert.match(workspace, /!accountHasCustomer\.value && field\.key === 'categoryCode'/)
  assert.match(workspace, /<DhSelect v-if="accountHasCustomer" label="Categoría \*"/)
  assert.match(workspace, /<CrmExecutivePicker v-if="accountHasCustomer && !edited/)
  assert.match(editor, /<DhSelect v-if="accountHasCustomer" label="Categoría" :disabled="!can\('crm\.account\.category\.manage'\)"/)
  assert.match(editor, /<CrmExecutivePicker v-if="accountHasCustomer && canSelectNewExecutive"/)
  assert.match(editor, /accountHasCustomer\.value \? \{ categoryCode \} : \{\}/)
  assert.match(forms, /!hasCustomerRelationship\(values\.relationshipTypeCode\)\) delete result\.categoryCode/)
  assert.match(forms, /section === 'accounts' && hasCustomerRelationship\(values\.relationshipTypeCode\)\)\)/)
})

test('detail and conversion use eligible classification and preserve category permissions', () => {
  assert.match(hub, /accountHasCustomer \? \[compactRow\('Categoría'/)
  assert.match(hub, /accountHasCustomer \? \[compactRow\('Vendedor asignado'/)
  assert.match(workspace, /accountHasCustomer\.value && !edited\.value && !can\('crm\.account\.category\.manage'\)/)
  assert.match(leadDetail, /<DhSelect v-if="hasCustomerRelationship\(record\.relationshipTypeCode\)" label="Categoría" :disabled="!can\('crm\.account\.category\.manage'\)"/)
})
