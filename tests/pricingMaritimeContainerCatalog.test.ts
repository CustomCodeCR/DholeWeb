import test from 'node:test'
import assert from 'node:assert/strict'
import { maritimeContainerDimensions, maritimeEquipmentForSize, maritimeKindCode, maritimeSizeCode, mergeMaritimeCatalogRows } from '../src/modules/pricing/utils/maritimeContainerCatalog.ts'

test('conventional equipment keeps size and type even with legacy partial metadata and labels', () => {
  const rows = [
    {id:'a', code:'40HC', metadataJson:'{"size":"40","kind":"high-cube"}'},
    {id:'b', code:'40 TK'},
    {id:'c', slug:'40-open-top'},
    {id:'d', name:'40 Dry Van'},
    {id:'e', name:'40 pies Flat Rack'},
    {id:'f', code:'45HQ'},
    {id:'g', code:'RORO'},
    {id:'h', code:'BREAKBULK'},
    {id:'i', code:'ULD'},
  ]
  assert.deepEqual(maritimeEquipmentForSize(rows,'40').map(row => maritimeContainerDimensions(row)?.kindCode), ['HC','TK','OT','DV','FR'])
  assert.deepEqual(maritimeEquipmentForSize(rows,'45').map(row => row.id), ['f'])
  assert.equal(maritimeContainerDimensions(rows[6]),null)
  assert.equal(maritimeContainerDimensions(rows[7]),null)
  assert.equal(maritimeContainerDimensions(rows[8]),null)
  assert.equal(maritimeSizeCode('45 pies'),'45')
  assert.equal(maritimeKindCode('ISO Tank'),'TK')
})
test('a canonical catalog containing only special cargo must not hide conventional legacy rows or existing IDs', () => {
  const canonical = [{id:'roro',code:'RORO',isActive:true},{id:'bulk',code:'BREAKBULK',isActive:true}]
  const legacy = [{id:'40hc',code:'40HC',isActive:true},{id:'roro',code:'RORO',isActive:true},{id:'inactive',code:'40TK',isActive:false}]
  assert.deepEqual(mergeMaritimeCatalogRows(canonical, legacy).map(row => row.id), ['roro','bulk','40hc'])
})
