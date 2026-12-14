import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveOperationalCatalogIdentity } from '../src/modules/operations/utils/operationalCatalogIdentity.ts'
const rows = [
  {id:'a',code:'CNSHA_CY',slug:'shanghai-cy',label:'Shanghai, China',value:'Shanghai, China',isActive:true},
  {id:'b',code:'CNSHA_SD',slug:'shanghai-sd',label:'Shanghai, China',value:'Shanghai, China',isActive:true},
]
test('saved catalog code wins over duplicate POL label', () => {
  assert.equal(resolveOperationalCatalogIdentity(rows,['CNSHA_CY','Shanghai, China']), 'a')
  assert.equal(resolveOperationalCatalogIdentity(rows,['Shanghai, China']), null)
})
test('legacy inactive location is not selected by label', () => {
  assert.equal(resolveOperationalCatalogIdentity([{...rows[0],isActive:false}],['CNSHA_CY']), null)
})
