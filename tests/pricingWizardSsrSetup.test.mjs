import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createSSRApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import { renderToString } from 'vue/server-renderer'
import { createServer } from 'vite'

// Unlike text-only checks, SSR executes <script setup> through all Vite plugins.
// This catches TDZ failures that compile and bundle successfully, but make the
// production "Crear tarifa" view unusable on its very first render.
test(
  'Crear tarifa: transformed wizard mounts and resolves LCL billing volume',
  { timeout: 180_000 },
  async () => {
    // AuthStore expects browser storage even though SSR ignores onMounted.
    const memory = new Map()
    const storage = {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => {
        memory.set(key, String(value))
      },
      removeItem: (key) => {
        memory.delete(key)
      },
      clear: () => {
        memory.clear()
      },
      key: (index) => [...memory.keys()][index] ?? null,
      get length() {
        return memory.size
      },
    }
    globalThis.localStorage = storage
    globalThis.sessionStorage = storage
    const server = await createServer({
      configFile: new URL('../vite.config.ts', import.meta.url).pathname,
      server: { middlewareMode: true, hmr: false },
      appType: 'custom',
      logLevel: 'warn',
    })
    try {
      const { default: Wizard } = await server.ssrLoadModule(
        '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue',
      )
      assert.ok(Wizard?.setup, 'Vue wizard must have a setup function')
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/pricing', component: { render: () => null } }],
      })
      await router.push('/pricing')
      await router.isReady()
      for (const reservedExtraCbm of [null, 0.5]) {
        const operationsProps =
          reservedExtraCbm == null
            ? {}
            : {
                operationsReviewId: 'review-id',
                operationsMeasurementDraft: [
                  { key: 'physicalVolumeCbm', value: 2, manual: false, reservedExtraCbm },
                ],
              }
        const BillingWizard = {
          ...Wizard,
          setup(props, context) {
            const state = Wizard.setup(props, context)
            Object.assign(state.form, { modality: 'Maritime', shipmentMode: 'LCL' })
            state.cargoMeasurements.value = { physicalVolumeCbm: 2 }
            assert.equal(
              state.effectiveCargoMeasurements.value.chargeableVolumeCbm,
              2 + (reservedExtraCbm ?? 0),
            )
            state.cargoMeasurements.value.physicalVolumeCbm = 3
            assert.equal(
              state.effectiveCargoMeasurements.value.chargeableVolumeCbm,
              3 + (reservedExtraCbm ?? 0),
            )
            return state
          },
        }
        const app = createSSRApp({
          render: () => h(BillingWizard, { rateId: null, viewOnly: false, ...operationsProps }),
        })
        app.use(createPinia())
        app.use(router)
        app.use(createI18n({ legacy: false, locale: 'es', messages: { es: {} } }))
        const markup = await renderToString(app)
        assert.match(
          markup,
          /Crear tarifa|pricing-crystal-shell/,
          'Wizard needs to produce real HTML, not an error boundary',
        )
      }
      const airStages = [3, 4, 6]
      for (const stage of airStages) {
        const AirWizard = {
          ...Wizard,
          setup(props, context) {
            const state = Wizard.setup(props, context)
            // Simulate a stale maritime draft label crossing into the aerial modality.
            Object.assign(state.form, { modality: 'Air', shipmentMode: 'FCL', cargoWeightKg: 100, freeDays: 7 })
            state.step.value = stage
            assert.equal(state.shipmentModeForApi.value, 'AirConsol')
            assert.equal(state.isAirLcl.value, true)
            assert.equal(state.selectedEquipment.value, null)
            assert.equal(state.requiredStepIssues.value.some(issue => issue.key.startsWith('equipment')), false)
            assert.equal(state.isAirMaritimeCost({ name: 'Muellaje en destino', chargeBasis: 'PerShipment' }), true)
            assert.equal(state.isAirMaritimeCost({ name: 'AWB', chargeBasis: 'PerDocument' }), false)
            assert.equal(state.manualChargeBasisOptions.value.some(option => option.value === 'PerContainer'), false)
            state.cargoMeasurements.value = { physicalWeightKg: 100, physicalVolumeCbm: 1 }
            assert.ok(state.airChargeableWeightKg.value > 166 && state.airChargeableWeightKg.value < 167)
            return state
          },
        }
        const airApp = createSSRApp({ render: () => h(AirWizard) })
        airApp.use(createPinia()).use(router)
        airApp.use(createI18n({ legacy: false, locale: 'es', messages: { es: {} } }))
        const markup = await renderToString(airApp)
        assert.doesNotMatch(markup, /Muellaje en destino|Anticipado|Redestino|Agente y naviera|Días libres/i)
        if (stage === 4) assert.match(markup, /Documentos de respaldo de la solicitud/)
        if (stage === 6) {
          assert.match(markup, /Ruta aérea \/ Aeropuertos de conexión/)
          assert.match(markup, /Observaciones del transporte aéreo/)
        }
      }
    } finally {
      await server.close()
    }
  },
)

test('Operations fcdd0d97: two manual FCL freights retain their own amounts and use catalog Value', () => {
  const plugin = readFileSync(new URL('../build/pricingFclMultiCarrierCosts20261015.ts', import.meta.url), 'utf8')
  const code = plugin.match(/const STATE = String.raw`([\s\S]*?)`/)[1].split('// Recover the carrier')[0]
  const form = { equipmentId: '20DV', currencyId: 'currency', agentId: 'WWL', carrierId: 'MAERSK', manualRate: true }
  const extra = { containerTypeId: '40NOR', quantity: 1 }
  const allocations = { get value() { return [
    { containerTypeId: '20DV', quantity: 1, freightCostAmount: form.freightCost, freightSaleAmount: form.freightSale }, extra,
  ] } }
  const runtime = runInNewContext(ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText + '\n({ fclUsesEquipmentFreight, setFclEquipmentFreight, fclMoney, fclFreightTotals })', {
    props: { rateId: 'fcdd0d97-d1fa-45d2-9839-b4e814513950' }, form, shipmentModeForApi: { value: 'Fcl' },
    hasInternationalTransportService: { value: true }, multiCarrierSelectionMode: { value: false },
    fclContainerAllocations: allocations, fclExtraContainers: { value: [extra] },
    fclRatesByContainer: { value: {} }, fclSelectedImportRateIds: { value: {} }, fclProviderOverrides: { value: {} },
    rateLines: { value: [] }, catalogs: { currencies: [{ id: 'currency', code: 'CUR-2026-001', value: 'USD' }] },
    computed: get => ({ get value() { return get() } }), number: Number,
    displayValue: item => item?.value, findById: (items, id) => items.find(item => item.id === id),
  })
  assert.equal(runtime.fclUsesEquipmentFreight(), true)
  for (const [equipment, cost, sale] of [['20DV', 2580, 3000], ['40NOR', 5895, 6150]]) {
    runtime.setFclEquipmentFreight(equipment, 'cost', cost)
    runtime.setFclEquipmentFreight(equipment, 'sale', sale)
  }
  assert.deepEqual(allocations.value.map(row => [row.containerTypeId, row.freightCostAmount, row.freightSaleAmount]),
    [['20DV', 2580, 3000], ['40NOR', 5895, 6150]])
  const [total] = runtime.fclFreightTotals.value
  assert.equal(runtime.fclMoney(total.cost, total.currencyId), 'USD 8.475,00')
  assert.equal(runtime.fclMoney(total.sale, total.currencyId), 'USD 9.150,00')
  assert.equal(total.utility, 675)
  assert.equal(total.margin.toFixed(2), '7.38')
})
