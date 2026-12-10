import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const workspace = readFileSync('src/modules/crm/views/CrmWorkspaceView.vue', 'utf8')

test('CRM account search explicitly supports commercial name, legal name and tax identifier', () => {
  assert.match(workspace, /Buscar por nombre, razón social o cédula/)
  assert.match(workspace, /Buscar cuentas o prospectos por nombre, razón social o cédula, o por dirección/)
})

test('CRM account search sends query to server before pagination and retains authorized filters', () => {
  assert.match(workspace, /page: page\.value, pageSize: pageSize\.value, q: search\.value\.trim\(\)/)
  assert.match(workspace, /@keyup\.enter="page=1;load\(\)"/)
  assert.match(workspace, /isIdentityDirectory\.value && dateFilterInvalid\.value/)
  assert.match(workspace, /@click="page=1;load\(\)"/)
  assert.match(workspace, /accountSellerFilter\.value\.join\(','\)/)
})
