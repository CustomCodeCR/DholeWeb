import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

let server, createPinia, disposePinia, useToastStore, normalizeToastError, ApiError, NetworkError, handleApiResponse, i18n
before(async () => {
  server = await createServer({
    configFile: false,
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
    server: { middlewareMode: true, ws: false, watch: null },
  })
  ;({ createPinia, disposePinia } = await server.ssrLoadModule('pinia'))
  ;({ useToastStore } = await server.ssrLoadModule('/src/core/stores/toastStore.ts'))
  ;({ normalizeToastError } = await server.ssrLoadModule('/src/core/api/toastError.ts'))
  ;({ ApiError, NetworkError, handleApiResponse } = await server.ssrLoadModule('/src/core/api/apiErrorHandler.ts'))
  ;({ i18n } = await server.ssrLoadModule('/src/core/i18n/index.ts'))
})
after(async () => { await server?.close() })

test('keeps three visible, prioritizes queued errors, pauses expiry and clears timers', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 })
  const pinia = createPinia()
  const toast = useToastStore(pinia)
  const saved = toast.success('Itinerario guardado')
  assert.equal(toast.success('Itinerario guardado'), saved)
  toast.info('Solicitud recibida')
  toast.warning('Revisa las fechas')
  const queued = toast.success('Ruta guardada')
  const error = toast.error('No se pudo cargar el documento')
  assert.deepEqual(toast.items.map(item => item.duration), [4000, 5000, 7000, 4000, 10000])
  assert.equal(toast.items.filter(item => item.visible).length, 3)
  t.mock.timers.tick(1000)
  toast.pause(saved)
  t.mock.timers.tick(3000)
  assert.equal(toast.items.find(item => item.id === error).visible, false)
  toast.resume(saved)
  t.mock.timers.tick(3000)
  assert.equal(toast.items.some(item => item.id === saved), false)
  assert.equal(toast.items.find(item => item.id === error).visible, true)
  assert.equal(toast.items.find(item => item.id === queued).visible, true)
  disposePinia(pinia)
  assert.deepEqual(toast.items, [])
  t.mock.timers.tick(60_000)
})

test('updates one loading notification on response and distinguishes queued work', async () => {
  const pinia = createPinia()
  const toast = useToastStore(pinia)
  const request = Promise.withResolvers()
  const result = toast.promise(() => request.promise, {
    loading: 'Enviando la solicitud',
    success: response => ({
      type: response.status === 202 ? 'info' : 'success',
      title: response.status === 202 ? 'Solicitud en cola' : 'Solicitud enviada',
    }),
    error: 'No se pudo enviar la solicitud',
  })
  const [{ id, duration, type }] = toast.items
  assert.deepEqual([duration, type], [0, 'loading'])
  request.resolve({ status: 202 })
  await result
  assert.deepEqual(toast.items.map(item => [item.id, item.type, item.title]), [[id, 'info', 'Solicitud en cola']])
  toast.remove(id)
  assert.equal(toast.items.length, 0)
  await assert.rejects(toast.promise(() => Promise.reject(new Error('Internal failure')), {
    loading: 'Cargando documento',
    success: 'Documento cargado',
    error: 'No se pudo cargar el documento',
  }))
  assert.equal(toast.items[0].type, 'error')
  assert.doesNotMatch(toast.items[0].message, /Internal failure/)
  disposePinia(pinia)
})

test('reports failure after loading is dismissed and ignores work from a cleared session', async () => {
  const pinia = createPinia()
  const toast = useToastStore(pinia)
  for (const clear of [false, true]) {
    const request = Promise.withResolvers()
    const result = toast.promise(() => request.promise, {
      loading: 'Guardando el expediente',
      success: 'Expediente guardado',
      error: 'No se pudo guardar el expediente',
    })
    if (clear) toast.clear()
    else toast.dismiss(toast.items[0].id)
    request.reject(new Error('Remote failure'))
    await assert.rejects(result)
    assert.deepEqual(toast.items.map(item => item.type), clear ? [] : ['error'])
  }
  disposePinia(pinia)
})

test('contextual actions allow extra reading time and run only once', async () => {
  const pinia = createPinia()
  const toast = useToastStore(pinia)
  let opened = 0
  const action = { label: 'Abrir expediente', run: () => { opened++ } }
  const id = toast.show({ type: 'success', title: 'Apertura creada', action })
  assert.equal(toast.show({ type: 'success', title: 'Apertura creada', action }), id)
  assert.equal(toast.items.length, 1)
  const [item] = toast.items
  assert.equal(item.duration, 15_000)
  await Promise.all([toast.runAction(item), toast.runAction(item)])
  assert.equal(opened, 1)
  assert.equal(toast.items.length, 0)
  disposePinia(pinia)
})

test('normalizes statuses, known blockers and diagnostic IDs without rendering remote error bodies', async () => {
  const traceId = 'a'.repeat(32)
  const raw = '<html>Authorization: Bearer secret</html>'
  const messages = new Set()
  for (const status of [400, 401, 403, 404, 408, 409, 422, 429, 500, 502, 503, 504]) {
    const result = normalizeToastError(new ApiError(raw, '/test', 'POST', status, undefined, { traceId }))
    assert.equal(result.traceId, traceId)
    assert.doesNotMatch(result.message, /secret|HTML|HTTP/i)
    messages.add(result.message)
  }
  assert.equal(messages.size, 12)
  assert.match(normalizeToastError(new NetworkError('/test', 'POST', new Error(raw))).message, /conexión/)
  assert.match(normalizeToastError(new DOMException(raw, 'TimeoutError')).message, /tardó/)
  assert.match(normalizeToastError(new ApiError(raw, '/test', 'PATCH', 409, 'OPERATIONS_ORIGIN_ROUTE_ITINERARY_REVIEW_REQUIRED', { field: 'pol' })).message, /Rectificar POL/)
  assert.equal(normalizeToastError(new Error(raw), raw).traceId, undefined)
  for (const internal of ['Respuesta inesperada: <html>detalle</html>', 'Respuesta: {"detail":"falla interna"}']) {
    assert.notEqual(normalizeToastError(new Error(internal), internal).message, internal)
  }
  await assert.rejects(handleApiResponse(new Response(raw, { status: 502, headers: { 'x-trace-id': traceId } }), '/test', 'GET'), error => normalizeToastError(error).traceId === traceId)
  i18n.global.locale.value = 'en'
  assert.match(normalizeToastError(new ApiError(raw, '/test', 'PATCH', 409)).message, /Another user/)
  i18n.global.locale.value = 'es'
})
