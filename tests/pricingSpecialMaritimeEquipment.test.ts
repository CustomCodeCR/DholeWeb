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

import { patchSpecialMaritimeCargoTitle } from '../build/pricingSpecialMaritimeEquipment.ts'

test('final cargo title accepts the Miami/air transform without losing its air or LTL/LCL branches', () => {
  const legacy = "shipmentModeForApi === 'Ltl' ? 'LTL' : 'LCL'"
  for (const expression of [legacy, "isAirLcl ? 'Aérea' : " + legacy]) {
    const title = '<p>Medidas de la carga {{ ' + expression + ' }}</p>'
    assert.equal(patchSpecialMaritimeCargoTitle(title), '<p>Medidas de la carga {{ specialMaritimeMode ? displayValue(selectedEquipment) : (' + expression + ') }}</p>')
    assert.throws(() => patchSpecialMaritimeCargoTitle(title + title), /ambiguous/)
  }
  assert.throws(() => patchSpecialMaritimeCargoTitle('<p>unexpected</p>'), /missing/)
})

import { specialMaritimeUnitWeightForTotal } from '../src/modules/pricing/utils/specialMaritimeEquipment.ts'

test('changing P3 weight updates the single physical line, including quantity and zero', () => {
  assert.equal(specialMaritimeUnitWeightForTotal(15001, 1), 15001)
  assert.equal(specialMaritimeUnitWeightForTotal(15001, 2) * 2, 15001)
  assert.equal(specialMaritimeUnitWeightForTotal(0, 1), 0)
  assert.throws(() => specialMaritimeUnitWeightForTotal(100, 0), RangeError)
})

import { patchSpecialMaritimePrimaryWeightInput } from '../build/pricingSpecialMaritimeEquipment.ts'

test('primary P3 weight input patch accepts quoted arrow handlers and preserves other inputs', () => {
  const tag = '<DhInput :model-value="fclUnitWeight(form.equipmentId, 0)" type="number" min="0" step="1" label="Peso (kg) *" @update:model-value="(value) => setFclUnitWeight(form.equipmentId, 0, Number(value))" />'
  const other = tag.replaceAll('form.equipmentId', 'row.containerTypeId')
  const patched = patchSpecialMaritimePrimaryWeightInput(tag + '\n' + other)
  assert.ok(patched.includes(':disabled="specialMaritimeMode && consolidatedCargoLines.length !== 1"'))
  assert.ok(patched.includes('Peso total (editar líneas en pantalla 4)'))
  assert.ok(patched.endsWith(other))
  assert.ok(patched.includes('@update:model-value="(value) => setFclUnitWeight(form.equipmentId, 0, Number(value))"'))
  const disabled = patchSpecialMaritimePrimaryWeightInput(tag.replace('<DhInput', '<DhInput :disabled="viewOnly"'))
  assert.ok(disabled.includes(':disabled="(viewOnly) || (specialMaritimeMode && consolidatedCargoLines.length !== 1)"'))
  assert.throws(() => patchSpecialMaritimePrimaryWeightInput(other), /missing/)
})

import { specialMaritimeFreightLineBasis, specialMaritimeContainerChargeAllowed } from '../src/modules/pricing/utils/specialMaritimeEquipment.ts'
import { patchSpecialMaritimeProviderUi } from '../build/pricingSpecialMaritimeEquipment.ts'

test('special freight uses actual physical CBM and never a container quantity', () => {
  const volume = specialMaritimePhysicalCbm([{quantity: 1, lengthCm: 1508, widthCm: 962, heightCm: 1560}])
  assert.ok(volume > 2263 && volume < 2264)
  assert.equal(specialMaritimeFreightLineBasis('PerContainer', 'PerCbm'), 'PerCbm')
  assert.equal(specialMaritimeFreightLineBasis('PerShipment', 'PerCbm'), 'PerShipment')
  assert.equal(specialMaritimeFreightQuantity('PerCbm', volume) * 30, volume * 30)
  assert.equal(specialMaritimeFreightQuantity('PerShipment', volume) * 30, 30)
  assert.equal(specialMaritimeContainerChargeAllowed('PerContainer'), false)
  assert.equal(specialMaritimeContainerChargeAllowed('PerTeu'), false)
  assert.equal(specialMaritimeContainerChargeAllowed('PerDocument'), true)
})

test('P6 special basis sits outside the cost wrapper and FCL tariff card is hidden', () => {
  const cost = '<div data-required-field="freightCost"><DhInput v-model.number="form.freightCost" label="Costo" /></div>'
  const card = '<div v-if="shipmentModeForApi === \'Fcl\' && (form.modality === \'Maritime\' || form.modality === \'Multimodal\') && (form.manualRate || !form.selectedImportRateId)">Crear flete marítimo manual</div>'
  const output = patchSpecialMaritimeProviderUi(cost + card)
  assert.ok(output.indexOf('Base de cobro del flete') < output.indexOf('data-required-field="freightCost"'))
  assert.ok(output.includes(cost))
  assert.ok(output.includes('v-if="!specialMaritimeMode && shipmentModeForApi'))
})

import { recoverSpecialMaritimeSellerCargo } from '../src/modules/pricing/utils/specialMaritimeEquipment.ts'

test('historical RoRo request recovers original 16500 kg and exact measurements without relying on draft state', () => {
  const form = { cargoPackages:1, cargoPallets:1, cargoWeightKg:16500, cargoLengthCm:1508, cargoWidthCm:962, cargoHeightCm:1560 }
  const recovered = recoverSpecialMaritimeSellerCargo(form, {}, { consolidatedCargoLines: [] })
  assert.ok(recovered)
  assert.equal(recovered[0]?.weightKg,16500)
  assert.equal(recovered[0]?.heightCm,1560)
  assert.equal(specialMaritimePhysicalCbm(recovered), 2263.08576)
  assert.equal(specialMaritimeFreightQuantity('PerCbm',specialMaritimePhysicalCbm(recovered))*30,67892.5728)
  assert.equal(recoverSpecialMaritimeSellerCargo({...form,cargoPackages:2}),null)
  assert.equal(recoverSpecialMaritimeSellerCargo({...form,cargoHeightCm:0}),null)
  assert.equal(recoverSpecialMaritimeSellerCargo(form,{}, {consolidatedCargoLines:[{quantity:1,weightKg:16500,length:0,width:962,height:1560}]}),null)
})

test('explicit original cargo rows take precedence and convert storage inches exactly once', () => {
  const recovered = recoverSpecialMaritimeSellerCargo({}, {}, {cargoDimensionStorageUnit:'in',consolidatedCargoLines:[{quantity:2,weightKg:1000,length:100,width:50,height:50},{quantity:1,weightKg:500,length:10,width:20,height:30}]})
  assert.ok(recovered)
  assert.equal(recovered[0]?.lengthCm,254)
  assert.equal(recovered.reduce((sum,line)=>sum+line.quantity*line.weightKg,0),2500)
})
