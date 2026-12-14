import test from 'node:test'
import assert from 'node:assert/strict'
import { quotedCatalogId, uniqueCatalogIdentity, validCatalogId } from '../src/modules/operations/utils/operationalCostIdentity.ts'
const first = '11111111-1111-4111-8111-111111111111'
const second = '22222222-2222-4222-8222-222222222222'
const quote = { id:first, code:'CNSHA', name:'Shanghai, China' }
test('historical quote identities resolve saved labels and codes without guessing', () => {
  for (const current of [[], ['Shanghai, China'], ['CNSHA'], ['CNSHA · Shanghai, China'], ['CNSHA','Shanghai, China']])
    assert.equal(quotedCatalogId(current,quote),first)
  assert.equal(quotedCatalogId(['Ningbo, China'],quote),'')
  assert.equal(quotedCatalogId(['CNSHA','Ningbo, China'],quote),'')
  assert.equal(quotedCatalogId([second],quote),'')
  assert.equal(validCatalogId('00000000-0000-0000-0000-000000000000'),'')
})
test('catalog lookup honors stable codes and refuses ambiguous labels', () => {
  const rows = [
    { id:first, code:'CNSHA', label:'Shanghái, China', value:'Shanghai China', slug:'shanghai', isActive:true },
    { id:second, code:'OTHER', label:'Shanghai, China', value:'Shanghai China', slug:'other', isActive:true }
  ]
  assert.equal(uniqueCatalogIdentity(rows,['CNSHA','Shanghai, China']),first)
  assert.equal(uniqueCatalogIdentity(rows,['Shanghai, China']),'')
  assert.equal(uniqueCatalogIdentity(rows,['Ningbo']),'')
  assert.equal(uniqueCatalogIdentity([rows[0]],['Shanghai, China']),first)
})
