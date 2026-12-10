import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import * as maritimeCatalog from '../src/modules/pricing/utils/maritimeContainerCatalog.ts'

const source = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('opening the cost drawer refreshes canonical carrier options', () => {
  assert.match(source('src/modules/pricing/components/PricingCostFormDrawer.vue'), /const catalogs = usePricingCatalogs\(true\)/)
  assert.match(source('src/modules/pricing/components/PricingCostFormDrawer.vue'), /onMounted\(\(\) => \{[\s\S]*?catalogs\.loadAll\(\)/)
  assert.match(source('build/pricingCostMultiPortSelection.ts'), /await catalogs\.loadAll\(\)/)
  assert.match(source('src/core/services/catalogItemsService.ts'), /!query\?\.search && !isCarrierCatalog/)
})

test('forced refresh after a pending load cannot be overwritten by the older carrier snapshot', async () => {
  const old = { id: 'msc', label: 'MSC', value: 'MSC', code: 'MSC', slug: 'msc', isActive: true }
  const seaboard = { id: 'seaboard-id', label: 'SEABOARD', value: 'SEABOARD', code: 'NAV-2026-012', slug: 'seaboard', isActive: true }
  const inactive = { ...seaboard, id: 'inactive', isActive: false }
  let resolveFirst
  let carrierRequests = 0
  const context = {
    exports: {},
    require: (name) => {
      if (name === 'vue') return { ref: (value) => ({ value }), computed: (fn) => ({ get value() { return fn() } }) }
      if (name.endsWith('/maritimeContainerCatalog')) return maritimeCatalog
      if (name.endsWith('/catalogItemsService')) return { CatalogItemsService: { selectMaritimeEquipment: async () => [], select: ({ catalogGroupSlug }) => {
        if (catalogGroupSlug !== 'carriers') return Promise.resolve([])
        carrierRequests++
        if (carrierRequests === 1) return new Promise(resolve => { resolveFirst = resolve })
        return Promise.resolve([old, seaboard, inactive])
      } } }
      throw new Error(name)
    },
  }
  const compiled = ts.transpileModule(source('src/modules/pricing/composables/usePricingCatalogs.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  vm.runInNewContext(compiled, context)
  const catalogs = context.exports.usePricingCatalogs()
  const initial = catalogs.loadAll()
  const refreshed = context.exports.usePricingCatalogs(true).loadAll()
  assert.equal(carrierRequests, 1)
  resolveFirst([old])
  await Promise.all([initial, refreshed])
  assert.equal(carrierRequests, 2)
  assert.deepEqual(JSON.parse(JSON.stringify(catalogs.carrierOptions.value)), [
    { label: 'MSC', value: 'msc' }, { label: 'SEABOARD', value: 'seaboard-id' },
  ])
})
