import assert from 'node:assert/strict'
import test from 'node:test'
import { createSSRApp, h } from 'vue'
import { createI18n } from 'vue-i18n'
import { renderToString } from 'vue/server-renderer'
import { createServer } from 'vite'
import { parse } from 'vue/compiler-sfc'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

test('live templates use the shared DH table, excluding archived wizard and generated print HTML', () => {
  const root = new URL('../src/modules/', import.meta.url).pathname
  const files = readdirSync(root, { recursive: true }).filter(file => file.endsWith('.vue') && !file.includes('/existing/'))
  const violations = files.filter(file => {
    const template = parse(readFileSync(join(root, file), 'utf8')).descriptor.template
    return template && /<(?:table(?=[\s>])|DhDataTable\b[^>]*\bnative(?=[\s=>]))/.test(template.content)
  })
  assert.deepEqual(violations, [])
})

test('real DH table renders grouped slots, sort controls, matrix editable rows and empty state', { timeout: 120000 }, async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, plugins: [(await import('@vitejs/plugin-vue')).default()], server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'warn' })
  try {
    const { default: Table } = await server.ssrLoadModule('/src/shared/components/molecules/DhDataTable.vue')
    const render = async (props, slots) => {
      const app = createSSRApp({ render: () => h(Table, props, slots) })
      app.use(createI18n({ legacy: false, locale: 'es', messages: { es: { common: { loading: 'Cargando', noData: 'Sin datos' } } } }))
      return renderToString(app)
    }
    const cols = [{ key: 'id', label: 'IDTRA', group: 'Expediente' }, { key: 'client', label: 'Cliente', group: 'Expediente' }, { key: 'date', label: 'Fecha', sort: 'ascending' }, { key: 'actions', label: 'Acciones' }]
    const html = await render({ columns: cols, rows: [{ id: 'IDTRA123', client: 'Cliente ejemplo', date: '2026-12-21' }] }, {
      'cell-client': ({ value }) => h('strong', value),
      'cell-actions': () => h('button', { type: 'button' }, 'Consultar')
    })
    assert.match(html, /Expediente/)
    assert.match(html, /<strong[^>]*>Cliente ejemplo<\/strong>/)
    assert.match(html, /aria-sort="ascending"/)
    assert.match(html, /Consultar/)
    assert.equal((html.match(/<th /g) || []).length, 3, 'desktop grouping reduces the visible column count without losing fields')
    const native = await render({ layout: 'matrix', class: 'cost-editor' }, { default: () => [h('thead', [h('tr', [h('th','Costo')])]), h('tbody', [h('tr', [h('td',[h('input',{value:'42'})])])]), h('tfoot',[h('tr',[h('td','Total')])])] })
    assert.match(native, /<table[^>]*dh-matrix-table[^>]*cost-editor/)
    assert.match(native, /<input[^>]*value="42"/)
    assert.match(native, /<tfoot>/)
    assert.equal((native.match(/<table/g) || []).length,1)
    const operational = await render({ columns: cols, rows: [{ id: 'IDTRA123' }], stickyActions: false }, {
      'cell-actions': () => h('button', { type: 'button' }, 'Consultar')
    })
    assert.match(operational, /dh-record-table-scroll/)
    assert.match(operational, /data-dh-action/)
    assert.doesNotMatch(operational, /sticky right-0/)
    const pending = await render({ columns: cols, loading: true, stickyActions: false })
    assert.match(pending, /aria-hidden="true"[^>]*animate-pulse/)
    assert.match(pending, /role="status"[^>]*>Cargando/)
    const empty = await render({ columns: cols, rows: [], emptyText: 'Sin expedientes' })
    assert.match(empty, /colspan="3"/)
    assert.match(empty, /Sin expedientes/)
  } finally { await server.close() }
})
