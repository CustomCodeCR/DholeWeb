import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/modules/pricing/components/PricingAlternativeWizardCrystal.vue', import.meta.url), 'utf8')
const fn = (name) => {
  const start = source.indexOf('function ' + name + '(')
  assert.ok(start >= 0)
  const end = source.indexOf('\n}', start)
  return source.slice(start, end + 2)
    .replaceAll(': RateLine[]', '').replaceAll(': RateLine', '').replaceAll(': string', '')
}
const { isCrcCustomsLine, removeEmptyCrcCustomsFallback } = new Function('number', fn('normalizeCatalogValue') + '\n' + fn('isCrcCustomsLine') + '\n' + fn('removeEmptyCrcCustomsFallback') + '\nreturn { isCrcCustomsLine, removeEmptyCrcCustomsFallback }')(Number)
const service = 'CUSTOMS_CR'
const agency = { key:'coloader:agency', name:'Servicio de agencia', section:'destination_charges', costDetailType:'DestinationCharge', currencyName:'Colón costarricense', currencyCode:'CRC', manual:false, included:true, costAmount:40000, saleAmount:40000, serviceIds:[] }
const placeholder = { key:'service:customs-cr', name:'Servicio de aduanas (Costa Rica)', section:'destination_charges', costDetailType:'CustomsCharge', currencyCode:'USD', currencyName:'USD', serviceIds:[service], manual:false, included:true, costAmount:0, saleAmount:0 }
test('air LCL agency from coloader counts without manual flag or service IDs', () => {
  assert.equal(isCrcCustomsLine(agency, service), true)
  assert.equal(isCrcCustomsLine({...agency, section:'origin_charges'}, service), false)
  assert.equal(isCrcCustomsLine({...agency, name:'Manejos'}, service), false)
  assert.equal(isCrcCustomsLine({...agency, currencyCode:'USD', currencyName:'USD'}, service), false)
  assert.equal(isCrcCustomsLine({...agency, serviceIds:['OTHER']}, service), false)
})
test('only redundant unpriced automatic line is removed', () => {
  const rows = [{...placeholder}, {...agency}]
  removeEmptyCrcCustomsFallback(rows, service)
  assert.deepEqual(rows, [agency])
  const noPrice = [{...placeholder}, {...agency, saleAmount:0}]
  removeEmptyCrcCustomsFallback(noPrice, service)
  assert.equal(noPrice.length, 2)
  const excluded = [{...placeholder}, {...agency, included:false}]
  removeEmptyCrcCustomsFallback(excluded, service)
  assert.equal(excluded.length, 2)
  const saved = [{...placeholder, detailId:'saved'}, {...agency}]
  removeEmptyCrcCustomsFallback(saved, service)
  assert.equal(saved.length, 2)
  const edited = [{...placeholder, costAmount:10}, {...agency}]
  removeEmptyCrcCustomsFallback(edited, service)
  assert.equal(edited.length, 2)
})
test('save checks any included priced customs line rather than first match', () => {
  assert.match(source, /const hasPricedCustoms = includedLines\.value\.some\(\(line\) =>\s*isCrcCustomsLine\(line, customsService\.id\) && number\(line\.saleAmount\) > 0\)/)
  assert.match(source, /if \(!hasPricedCustoms\)/)
})
