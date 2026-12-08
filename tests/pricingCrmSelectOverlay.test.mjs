import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = readFileSync(new URL('../src/modules/pricing/components/PricingCrmClientSelect.vue', import.meta.url), 'utf8')
test('CRM popover escapes glass-card clipping and preserves inline mode', () => {
  assert.match(source, /<Teleport to="body" :disabled="inlineResults">/)
  assert.match(source, /fixed z-\[120\]/)
  assert.match(source, /getBoundingClientRect\(\)/)
  assert.match(source, /window.addEventListener\('scroll', positionMenu, true\)/)
  assert.match(source, /window.removeEventListener\('scroll', positionMenu, true\)/)
  assert.match(source, /menuRef.value\?\.contains\(target\)/)
})

test('location selectors also escape ancestor clipping', () => {
  const location = readFileSync(new URL('../src/modules/pricing/components/PricingLocationSearchSelect.vue', import.meta.url), 'utf8')
  assert.match(location, /<Teleport to="body">/)
  assert.match(location, /pricing-location-menu fixed z-\[120\]/)
  assert.match(location, /anchoredDropdownStyle\(input.value.getBoundingClientRect\(\)/)
  assert.match(location, /!menuRef.value\?\.contains\(target\)/)
})
