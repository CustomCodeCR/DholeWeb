import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { setImmediate } from 'node:timers/promises'
import ts from 'typescript'
import { computed, effectScope, nextTick, ref, watch } from 'vue'
const root = new URL('../src/modules/marketing/signatures/', import.meta.url)
const renderer = fs.readFileSync(new URL('signatureRenderer.ts', root), 'utf8')
const artwork = fs.readFileSync(new URL('signatureArtwork.ts', root), 'utf8')
const images = fs.readFileSync(new URL('signatureImages.ts', root), 'utf8')

test('reloads server pages, ignores superseded results and recovers after deletion', async () => {
  const view = fs.readFileSync(new URL('../components/MarketingEmailSignaturesWorkspace.vue', root), 'utf8')
  const source = view.split('</script>')[0].replace(/^<script.*>\n|^import .*\n/gm, '')
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const requests = []
  let refresh
  const scope = effectScope()
  try {
    const { page, pageSize, search, rows, total, load } = scope.run(() => vm.runInNewContext(
      js + '\n({ page, pageSize, search, rows, total, load })',
      {
        computed, ref, watch, AbortController,
        onMounted: fn => fn(), onBeforeUnmount() {},
        window: { addEventListener() {} },
        useLocale: () => ({ locale: 'es' }),
        useAuthStore: () => ({ hasScope: () => true }),
        useToastStore: () => ({}),
        useRealtimeListRefresh: options => { refresh = options.refresh },
        SignatureService: {
          list: (search, page, size, signal) => new Promise(resolve => {
            requests.push({ query: [search, page, size], signal, resolve })
          }),
        },
      },
    ))
    assert.deepEqual(requests[0].query, ['', 1, 25])
    await load()
    assert.equal(requests.length, 1)

    page.value = 2
    await nextTick()
    assert.deepEqual(requests[1].query, ['', 2, 25])
    assert.ok(requests[0].signal.aborted)
    requests[1].resolve({ items: [{ id: 'page-2' }], totalCount: 26 })
    requests[0].resolve({ items: [{ id: 'stale' }], totalCount: 45 })
    await setImmediate()
    assert.equal(rows.value[0].id, 'page-2')
    assert.equal(total.value, 26)

    void refresh()
    requests[2].resolve({ items: [], totalCount: 25 })
    await setImmediate()
    assert.equal(page.value, 1)
    assert.deepEqual(requests[3].query, ['', 1, 25])

    pageSize.value = 100
    search.value = '  ventas  '
    await nextTick()
    assert.deepEqual(requests[4].query, ['ventas', 1, 100])
    assert.equal(requests.length, 5)
  } finally {
    scope.stop()
  }
})
test('preserves source vector lettering and original artwork', () => {
  assert.match(renderer, /fitted\(a, 600, 108\)/)
  assert.match(renderer, /fitted\(b, 535, 108\)/)
  assert.match(renderer, /signatureResolutions = \[4096, 2048, 1600\]/)
  assert.match(artwork, /"Ñ":/)
  assert.match(images, /data:image\/webp;base64,/)
  assert.ok(images.length > 850000)
})
test('omits missing contact groups and centers remaining data', () => {
  assert.match(renderer, /if \(phones.length\)/)
  assert.match(renderer, /if \(email\)/)
  assert.match(renderer, /526 - total \/ 2/)
})

test('only the signature workspace is mounted in the retired marketing view', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/views/MarketingView.vue', import.meta.url), 'utf8')
  assert.match(view, /<MarketingEmailSignaturesWorkspace/)
  assert.doesNotMatch(view, /MarketingVisualEditor|MarketingContentWorkspace|MarketingResourceTab/)
  const routes = fs.readFileSync(new URL('../src/core/router/index.ts', import.meta.url), 'utf8')
  assert.match(routes, /path: 'email-signatures'/)
})

test('does not present failed signature queries as an empty directory', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue', import.meta.url), 'utf8')
  assert.ok(view.includes('HTTP 404'))
  assert.ok(view.includes('v-if="!listError"'))
  assert.ok(view.includes("signatureError(error, revision.value ? 'update' : 'create')"))
})

test('signature UI uses the dedicated CRUD permissions, never retired CMS scopes', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue', import.meta.url), 'utf8')
  const router = fs.readFileSync(new URL('../src/core/router/index.ts', import.meta.url), 'utf8')
  const sidebar = fs.readFileSync(new URL('../src/core/composables/useSidebarItems.ts', import.meta.url), 'utf8')
  for (const action of ['view','view-detail','subscribe','create','edit','delete']) assert.ok(view.includes('dhole.content.signatures.' + action))
  assert.ok(router.includes("requiredScope: 'dhole.content.signatures.view'"))
  assert.ok(sidebar.includes("requiredScope: 'dhole.content.signatures.view'"))
  assert.doesNotMatch(view, /cms\./)
})

test('rendered DH sidebar groups signatures under Marketing with the dedicated read scope', () => {
  const layout = fs.readFileSync(new URL('../src/shared/components/layouts/MainLayout.vue', import.meta.url), 'utf8')
  const sidebar = fs.readFileSync(new URL('../src/core/composables/useSidebarItems.ts', import.meta.url), 'utf8')
  const scopes = fs.readFileSync(new URL('../src/core/auth/scopes.ts', import.meta.url), 'utf8')
  assert.match(scopes, /SIGNATURE_SCOPES = \{\s*view: 'dhole\.content\.signatures\.view'/)
  assert.match(layout, /const marketingChildren = computed<SidebarItem\[\]>\(\(\) => \{\s*if \(!canView\(SIGNATURE_SCOPES\.view\)\) return \[\]\s*return \[\{ label: t\('sidebar\.emailSignatures'\), path: '\/email-signatures', icon: Mail \}\]/)
  assert.match(layout, /if \(marketingChildren\.value\.length > 0\) \{\s*items\.push\(\{ label: t\('sidebar\.marketing'\), icon: Megaphone, children: marketingChildren\.value \}\)/)
  assert.doesNotMatch(layout, /VIEW_SCOPES\.marketing/)
  assert.match(sidebar, /labelKey: 'sidebar\.marketing',[\s\S]*?name: 'marketing-root',[\s\S]*?children: \[[\s\S]*?labelKey: 'sidebar\.emailSignatures',[\s\S]*?requiredScope: 'dhole\.content\.signatures\.view'/)
  for (const locale of ['es', 'en']) {
    const messages = JSON.parse(fs.readFileSync(new URL(`../src/core/i18n/${locale}.json`, import.meta.url), 'utf8'))
    assert.ok(messages.sidebar.marketing)
    assert.ok(messages.sidebar.emailSignatures)
  }
})


test('exports vector lettering directly at twice the former pixel dimensions and wraps long job titles', () => {
  assert.match(renderer, /export function signatureJobLines/)
  assert.ok(renderer.includes('maxLines = 4'))
  assert.ok(renderer.includes('310 + i * 29'))
  assert.ok(renderer.includes('renderTo(output, data)'))
  assert.ok(renderer.includes('target.width / signatureWidth'))
  assert.doesNotMatch(renderer, /drawImage\(canvas,/)
})
test('both copy and download require a confirmed saved revision with no unsaved changes', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue', import.meta.url), 'utf8')
  assert.ok(view.includes('revision.value > 0 && !dirty.value'))
  assert.ok(view.includes('if (!png || png.size > signaturePngMaxBytes || !canExport.value || !valid()) return'))
  assert.ok(view.includes("new ClipboardItem({ 'image/png': png })"))
  assert.ok(view.includes('URL.createObjectURL(png)'))
  assert.ok(view.includes("tr('Peso final', 'Final size')"))
  assert.equal(view.split(':disabled="!canExport"').length - 1, 2)
  assert.ok(view.includes('form.value = toForm(result); initial.value = JSON.stringify(form.value)'))
})


test('signature preview omits redundant export guidance and template metadata', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue', import.meta.url), 'utf8')
  assert.doesNotMatch(view, /Guarda la firma para habilitar|Plantilla Castro Fallas|Save the signature to enable|Castro Fallas template/)
  assert.ok(view.includes('revision.value > 0 && !dirty.value'))
  assert.equal(view.split(':disabled="!canExport"').length - 1, 2)
})


test('job titles follow the mandatory word-count rule with real vector glyph metrics', () => {
  const compile = (source, imports = {}) => {
    const exports = {}
    const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    vm.runInNewContext(js, { exports, require: name => imports[name] })
    return exports
  }
  const vector = compile(artwork)
  const { signatureJobLines, glyphRun } = compile(renderer, { './signatureArtwork': vector, './signatureImages': {} })
  for (const title of ['Gerente', 'Gerente Comercial', 'Internacionalización Extraordinariamente', '  Gerente   Comercial  ']) {
    const result = signatureJobLines(title)
    assert.equal(result.lines.length, 1, title)
    assert.equal(result.lines.join(' '), title.trim().toLocaleUpperCase('es').replace(/\s+/g, ' '))
    assert.ok(result.size > 0 && result.size <= 25)
  }
  for (const title of ['Jefe de TI', 'Gerente de Desarrollo', 'Gerente de Desarrollo e IA', 'Coordinador Internacional de Operaciones Logísticas y Administración de Proyectos', 'A B C D E F G H I J']) {
    const { lines, size } = signatureJobLines(title)
    assert.ok(lines.length >= 2 && lines.length <= 4, title)
    assert.equal(lines.join(' '), title.toLocaleUpperCase('es'))
    for (const line of lines) {
      const run = glyphRun(line, 'details')
      assert.ok((run.right - run.left) * size / run.units <= 432.000001, title)
    }
  }
  assert.equal(signatureJobLines('  ').lines.length, 0)
})

 test('signature detail and realtime are independent from listing', () => {
  const view = fs.readFileSync(new URL('../src/modules/marketing/components/MarketingEmailSignaturesWorkspace.vue', import.meta.url), 'utf8')
  const rt = fs.readFileSync(new URL('../src/core/realtime/universalRealtime.ts', import.meta.url), 'utf8')
  assert.ok(view.includes('await SignatureService.get(row.id)'))
  assert.ok(view.includes('watch(canDetail'))
  assert.ok(view.includes('canDetail.value && revision.value > 0'))
  assert.ok(rt.includes('auth.hasScope(SIGNATURE_SCOPES.subscribe)'))
  assert.ok(rt.includes('syncSignatureInvalidations()'))
})

test('indexed PNG keeps exact white lettering and encodes valid rows without metadata', async () => {
  const source = fs.readFileSync(new URL('signaturePng.worker.ts', root), 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const encode = vm.runInNewContext(js + '\nindexedPng', {
    self: {}, Blob, CompressionStream, Response, TextEncoder,
  })
  const png = await encode({
    data: Uint8ClampedArray.from([255, 255, 255, 255, 180, 25, 32, 255, 255, 255, 255, 255]),
    width: 3,
    height: 1,
  }, 250_000)
  assert.equal(png.type, 'image/png')
  const bytes = Buffer.from(await png.arrayBuffer())
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  const chunks = new Map()
  for (let offset = 8; offset < bytes.length;) {
    const size = bytes.readUInt32BE(offset)
    chunks.set(bytes.toString('ascii', offset + 4, offset + 8), bytes.subarray(offset + 8, offset + 8 + size))
    offset += size + 12
  }
  assert.deepEqual([...chunks.keys()], ['IHDR', 'sRGB', 'PLTE', 'IDAT', 'IEND'])
  assert.deepEqual([...chunks.get('PLTE')], [255, 255, 255, 180, 25, 32])
  const { inflateSync } = await import('node:zlib')
  assert.deepEqual([...inflateSync(chunks.get('IDAT'))], [0, 0, 1, 0])
})
