import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { incotermRouteNodeActive, incotermRouteVisualization } from '../src/modules/pricing/utils/pricingIncotermPerspective.ts'

const terms = ['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP']
test('all maritime terms have valid independent cost and risk markers', () => {
  for (const term of terms) {
    const route = incotermRouteVisualization(term, 'Maritime')!
    assert.ok(route)
    assert.ok(route.riskIndex >= 0 && route.riskIndex <= route.costIndex)
    assert.ok(route.costIndex < route.nodes.length)
    assert.equal(route.nodes.find(n => n.key === 'freight')?.icon, 'ship')
  }
})
test('C terms transfer risk in origin but pay freight to destination', () => {
  for (const term of ['CFR', 'CIF', 'CPT', 'CIP']) {
    const route = incotermRouteVisualization(term, 'Maritime')!
    assert.ok(route.riskIndex < route.costIndex)
    assert.equal(route.nodes[route.riskIndex]?.key, ['CFR','CIF'].includes(term) ? 'onboard' : 'carrier')
  }
})
test('EXW is origin, DPU includes unloading; DAP/DDP do not', () => {
  for (const modality of ['Maritime','Air','Land','Multimodal']) {
    for (const [term,key] of [['EXW','seller'],['DAP','delivery'],['DDP','delivery'],['DPU','unloaded']] as const) {
      const r = incotermRouteVisualization(term, modality)!
      assert.equal(r.nodes[r.costIndex]?.key, key)
      assert.equal(r.costIndex, r.riskIndex)
    }
  }
})
test('air and road have no port nodes and exclude sea-only terms', () => {
  for (const [mode,icon] of [['Air','plane'],['Land','truck']] as const) {
    for (const term of ['FAS','FOB','CFR','CIF']) assert.equal(incotermRouteVisualization(term, mode), null)
    for (const term of ['EXW','FCA','CPT','CIP','DAP','DPU','DDP']) {
      const r = incotermRouteVisualization(term, mode)!
      assert.equal(r.nodes.find(n => n.key === 'freight')?.icon, icon)
      assert.ok(r.nodes.every(n => n.icon !== 'ship' && n.icon !== 'port'))
    }
  }
  assert.equal(incotermRouteVisualization('unknown', 'Maritime'), null)
  assert.ok(incotermRouteVisualization('EXW', ''))
})
test('existing wizard uses reactive direction, modality and term without extra selectors', () => {
  const source = readFileSync(new URL('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue', import.meta.url), 'utf8')
  assert.match(source, /incotermRouteVisualization\(\s*selectedIncotermCode\.value, form\.modality, shipmentModeForApi\.value,/)
  assert.ok(source.includes('data-incoterm-route-svg'))
  assert.ok(source.includes("operationType === 'Import' ? 0.48 : 1"))
  assert.ok(source.includes("operationType === 'Export' ? 0.48 : 1"))
  assert.ok(source.includes('data-risk-marker'))
})

test('restored modality aliases and shipment fallback keep the chart visible', () => {
  assert.ok(incotermRouteVisualization('EXW', 'MARÍTIMO', 'FCL'))
  assert.ok(incotermRouteVisualization('EXW', '', 'FCL'))
  assert.equal(incotermRouteVisualization('EXW', 'Aéreo', 'LCL')?.nodes.find(n => n.key === 'freight')?.icon, 'plane')
  assert.equal(incotermRouteVisualization('EXW', '', 'LTL')?.nodes.find(n => n.key === 'freight')?.icon, 'truck')
})

test('universally applicable terms never hide when restored transport metadata is incomplete', () => {
  for (const term of ['EXW','FCA','CPT','CIP','DAP','DPU','DDP']) {
    for (const mode of ['', 'unknown', 'Maritime', 'Air', 'Land']) {
      const route = incotermRouteVisualization(term, mode)
      assert.ok(route, term + '/' + mode)
      assert.ok(route.nodes.length >= 8)
    }
  }
  assert.equal(incotermRouteVisualization('EXW', 'TRANSPORTE MARÍTIMO', 'Fcl')?.nodes.find(n => n.key === 'freight')?.icon, 'ship')
  assert.equal(incotermRouteVisualization('EXW', 'unknown', 'Fcl')?.nodes.find(n => n.key === 'freight')?.icon, 'ship')
  assert.equal(incotermRouteVisualization('EXW', 'Air', 'Lcl')?.nodes.find(n => n.key === 'freight')?.icon, 'plane')
})
test('the panel contains only the diagram, legend and concise explanation', () => {
  const source = readFileSync(new URL('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /Seleccione un Incoterm compatible con la modalidad para ver el recorrido/)
  assert.doesNotMatch(source, /Los seis bloques de servicios permanecen disponibles/)
  assert.doesNotMatch(source, /Requisito de \{\{ selectedIncotermCode \}\}/)
  assert.ok(source.includes('v-else-if="maritimeIncotermIncompatible"'))
})

test('node emphasis follows commercial perspective and cost boundary, not risk boundary', () => {
  for (const term of terms) {
    const route = incotermRouteVisualization(term, 'Maritime')!
    for (let index = 0; index < route.nodes.length; index++) {
      assert.equal(incotermRouteNodeActive(index, route.costIndex, 'Import'), index >= route.costIndex)
      assert.equal(incotermRouteNodeActive(index, route.costIndex, 'Export'), index <= route.costIndex)
      assert.equal(incotermRouteNodeActive(index, route.costIndex, ''), false)
    }
  }
})
