import test from 'node:test'
import assert from 'node:assert/strict'
import { isSpecialMaritimeEquipment, specialMaritimePhysicalCbm, specialMaritimeFreightQuantity } from '../src/modules/pricing/utils/specialMaritimeEquipment.ts'

test('only exact special maritime equipment codes are recognized', () => {
  assert.equal(isSpecialMaritimeEquipment({code:'RORO'}), true)
  assert.equal(isSpecialMaritimeEquipment({slug:'break-bulk'}), true)
  assert.equal(isSpecialMaritimeEquipment({name:'40 Flat Rack'}), false)
  assert.equal(isSpecialMaritimeEquipment({code:'RORO40'}), false)
  assert.equal(isSpecialMaritimeEquipment(null), false)
})
test('physical CBM and shipment freight do not use container count or LCL weight conversion', () => {
  const cbm = specialMaritimePhysicalCbm([{quantity:2,lengthCm:500,widthCm:200,heightCm:250},{quantity:1,lengthCm:100,widthCm:100,heightCm:100}])
  assert.equal(cbm,51)
  assert.equal(specialMaritimeFreightQuantity('PerShipment',cbm),1)
  assert.equal(specialMaritimeFreightQuantity('PerCbm',cbm),51)
})
test('invalid dimensions and volume are rejected', () => {
  assert.throws(() => specialMaritimePhysicalCbm([]),RangeError)
  assert.throws(() => specialMaritimePhysicalCbm([{quantity:1,lengthCm:0,widthCm:1,heightCm:1}]),RangeError)
  assert.throws(() => specialMaritimeFreightQuantity('PerCbm',0),RangeError)
})
