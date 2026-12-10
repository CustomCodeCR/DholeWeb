import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
const source = readFileSync('src/modules/crm/components/CrmLeadLocations.vue', 'utf8')
test('prospect geography and exact address can be saved independently of the map', () => {
  assert.match(source, /<CrmAddressLocationFields v-model="geography"/)
  assert.match(source, /<CrmVisitMapPicker v-model="location" v-if="mapOpen"/)
  assert.match(source, /updateGeography: true/)
  assert.match(source, /\.\.\.geography\.value/)
  assert.match(source, /:disabled="saving \|\| !addressText"/)
  assert.match(source, /admin3Code: String\(item\.admin3Code/)
  assert.match(source, /snapshot\.geography/)
})
