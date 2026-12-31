import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { parse, compileScript } from 'vue/compiler-sfc'
import { transpileModule, ModuleKind, ScriptTarget } from 'typescript'
import { createRenderer, h, nextTick, ref } from 'vue'
import {
  previewCargo,
  reorderCargoLine,
  moveCargoLine,
  cargoComplete,
  upsertCargoLine,
  openingCargoSnapshot,
  openingCargoTopology,
  previewCargoSnapshot,
} from '../src/modules/operations/utils/cargoDetail.ts'

const basic = (id = 'line', equipmentId = null) => ({
  id,
  equipmentId,
  cabysCode: null,
  cabysDescription: null,
  commercialDescription: 'Mercancía',
  packageTypeId: 'pkg',
  packageCode: 'BOX',
  packageName: 'Caja',
  quantity: 3,
  gross: { value: 350, unit: 'KG', isTotal: false },
  net: { value: 300, unit: 'KG', isTotal: false },
  volume: null,
  size: { length: 120, width: 100, height: 150, unit: 'CM' },
  stackable: true,
})
test('consolidated and air preview calculates per-box and line totals; unknown values stay unknown', () => {
  const p = previewCargo(basic())
  assert.equal(p.grossKg, 1050)
  assert.equal(p.netKg, 900)
  assert.ok(Math.abs(p.volumeCbm - 5.4) < 1e-10)
  assert.equal(previewCargo({ ...basic(), gross: null, size: null }).grossKg, null)
  assert.equal(
    previewCargo({ ...basic(), gross: { value: 150, unit: 'LB', isTotal: true } }).grossKg,
    150 * 0.45359237,
  )
})
test('ENTREPISO confirms without dimensions and retains manual volume with partial dimensions in every modality', () => {
  for (const modality of ['FCL', 'FTL', 'LCL', 'LTL', 'AIR']) {
    const full = ['FCL', 'FTL'].includes(modality)
    const line = {
      ...basic('entrepiso', full ? 'one' : null),
      commercialDescription: 'ENTREPISO',
      quantity: 2,
      gross: { value: 2368, unit: 'KG', isTotal: true },
      net: null,
      volume: { value: 10.35, unit: 'CBM', isTotal: true },
      stackable: full ? null : true,
    }
    for (const size of [
      null,
      { length: 120, width: null, height: 150, unit: 'CM' },
      { length: 120, width: 100, height: 150, unit: null },
    ]) {
      const row = previewCargo({ ...line, size })
      assert.equal(row.grossKg, 2368)
      assert.equal(row.volumeCbm, 10.35)
      assert.equal(
        cargoComplete({
          modality,
          lines: [row],
          equipment: full ? [{ equipment: { id: 'one' } }] : [],
        }),
        true,
      )
    }
    assert.equal(previewCargo(line).volumeCbm, 10.35)
    assert.equal(line.volume.value, 10.35)
  }
})
test('FTL and FCL calculate line totals by equipment and retire legacy amounts when reconciled', () => {
  for (const modality of ['FTL', 'FCL']) {
    const draft = openingCargoSnapshot(
      { equipmentIds: ['one', 'two'], lines: [] },
      modality,
      6000,
      9,
    )
    draft.equipment[0].equipment.historical = {
      packageCount: 50,
      weightValue: 700,
      weightUnit: 'KG',
    }
    draft.equipment[1].equipment.historical = {
      packageCount: 4,
      weightValue: 20,
      weightUnit: 'LB',
      volumeValue: 10,
      volumeUnit: 'CFT',
    }
    const line = {
      ...basic('a', 'one'),
      net: null,
      gross: { value: 100, unit: 'LB', isTotal: true },
      volume: { value: 20, unit: 'CFT', isTotal: true },
      stackable: null,
    }
    const second = {
      ...line,
      id: 'b',
      quantity: 2,
      gross: { value: 5, unit: 'KG', isTotal: true },
      volume: { value: 1, unit: 'CBM', isTotal: true },
    }
    const saved = previewCargoSnapshot(draft, [line, second])
    assert.equal(saved.physicalTotals.packages, 9)
    assert.ok(Math.abs(saved.physicalTotals.grossKg - (120 * 0.45359237 + 5)) < 1e-10)
    assert.ok(Math.abs(saved.physicalTotals.volumeCbm - (30 * 0.028316846592 + 1)) < 1e-10)
    assert.equal(draft.equipment[0].equipment.cargoReconciled, undefined)
    const removed = previewCargoSnapshot(saved, [])
    assert.deepEqual(removed.physicalTotals, { packages: 4, grossKg: null, volumeCbm: null })
    assert.equal(removed.equipment[0].equipment.historical.weightValue, 700)
  }
})
test('full equipment relocation and scoped reordering preserve identity and quantity', () => {
  const rows = [basic('a', 'one'), basic('b', 'two'), basic('c', 'one')]
  const order = reorderCargoLine(rows, 'c', -1)
  assert.deepEqual(
    order.map((r) => r.id),
    ['c', 'b', 'a'],
  )
  const moved = moveCargoLine(order, 'c', 'two')
  assert.deepEqual(
    moved.map((r) => r.equipmentId),
    ['two', 'two', 'one'],
  )
  assert.equal(new Set(moved.map((r) => r.id)).size, 3)
  assert.equal(upsertCargoLine(moved, { ...moved[0], quantity: 4 }).length, 3)
})
test('confirmation requires defined cargo values and each planned equipment', () => {
  const line = {
    ...basic('a', 'one'),
    size: null,
    stackable: null,
    volume: { value: 2, unit: 'CBM', isTotal: true },
  }
  const snapshot = {
    modality: 'FCL',
    lines: [previewCargo(line)],
    equipment: [{ equipment: { id: 'one' } }, { equipment: { id: 'two' } }],
  }
  assert.equal(cargoComplete(snapshot), false)
  snapshot.lines.push(previewCargo({ ...line, id: 'b', equipmentId: 'two' }))
  assert.equal(cargoComplete(snapshot), true)
  snapshot.lines[0] = previewCargo({ ...line, net: null })
  assert.equal(cargoComplete(snapshot), true)
})
// Compile and mount the production SFC with an in-memory Vue renderer. Only DH view
// primitives and HTTP dependencies are substituted; all cargo form callbacks run.
function node(type, text = '') {
  return { type, text, props: {}, children: [], parent: null }
}
const renderer = createRenderer({
  createElement: (tag) => node(tag),
  createText: (text) => node('#text', text),
  createComment: (text) => node('#comment', text),
  insert(child, parent, anchor) {
    if (child.parent) {
      const old = child.parent.children
      old.splice(old.indexOf(child), 1)
    }
    child.parent = parent
    const i = anchor ? parent.children.indexOf(anchor) : -1
    i < 0 ? parent.children.push(child) : parent.children.splice(i, 0, child)
  },
  remove(child) {
    if (child.parent) {
      const a = child.parent.children
      const i = a.indexOf(child)
      if (i >= 0) a.splice(i, 1)
      child.parent = null
    }
  },
  setText(n, text) {
    n.text = text
  },
  setElementText(n, text) {
    n.text = text
    n.children = []
  },
  parentNode: (n) => n.parent,
  nextSibling: (n) => n.parent?.children[n.parent.children.indexOf(n) + 1] || null,
  patchProp(n, key, _previous, value) {
    n.props[key] = value
  },
})
const tree = (n) => [n, ...n.children.flatMap(tree)]
const settle = async () => {
  await new Promise((resolve) => setImmediate(resolve))
  await nextTick()
  await nextTick()
}
const get = (root, kind, label) =>
  tree(root).find(
    (n) => n.type === kind && (n.props.label === label || n.props['aria-label'] === label),
  ) || tree(root).find((n) => n.type === kind && n.props.title === label)
const click = async (root, label, index = 0) => {
  const b =
    index === 0
      ? get(root, 'button', label)
      : tree(root).filter(
          (n) =>
            n.type === 'button' &&
            (n.props.label === label || n.props['aria-label'] === label || n.props.title === label),
        )[index]
  assert.ok(b, 'Missing ' + label)
  assert.ok(!b.props.disabled, 'Disabled ' + label)
  b.props.onClick?.({})
  await settle()
}
const input = async (root, label, value) => {
  const i = get(root, 'input', label)
  assert.ok(i, 'Missing input ' + label)
  i.props.onInput(value)
  await settle()
}
const submit = async (root) => {
  const f = tree(root).find((n) => n.type === 'form')
  assert.ok(f)
  f.props.onSubmit({ preventDefault() {} })
  await settle()
}

test('shared cargo SFC mounts, edits, duplicates, moves, reorders, deletes and enforces read-only', async () => {
  const source = readFileSync(
    new URL('../src/modules/operations/components/OperationsCargoDetail.vue', import.meta.url),
    'utf8',
  )
  const { descriptor, errors } = parse(source)
  assert.deepEqual(errors, [])
  const compiled = compileScript(descriptor, { id: 'cargo-detail-test', inlineTemplate: true })
  const stubs = `
    import {h} from 'vue';
    const mock=globalThis.__cargoMock;
    const toastText=(key)=>key;
    const useToastStore=()=>({
      success:(message)=>mock.feedback.push(['success', message]),
      backendError:(_cause, message)=>mock.feedback.push(['error', message]),
    });
    const operationsApi=mock.api, CatalogItemsService={select:async()=>[{id:'pkg',label:'Caja',code:'BOX',isActive:true}]};
    class ApiError extends Error {}
    const DhButton={inheritAttrs:false,props:['label','disabled','loading'],emits:['click'],setup(p,{attrs,emit,slots}){return()=>h('button',{...attrs,label:p.label,disabled:p.disabled||p.loading,onClick:e=>emit('click',e)},slots.default?.())}};
    const field={props:['modelValue','label'],emits:['update:modelValue'],setup(p,{emit}){return()=>h('input',{label:p.label,value:p.modelValue,onInput:v=>emit('update:modelValue',v)})}};
    const DhInput=field,DhSelect=field,DhTextarea=field,DhCargoMeasurements=field;
    const DhCard={props:['title'],setup(p,{slots}){return()=>h('section',{title:p.title},[slots.actions?.(),slots.default?.()])}};
    const DhBadge={setup(_,{slots}){return()=>h('span',slots.default?.())}};
    const DhModal={props:['open'],setup(p,{slots}){return()=>p.open?h('dialog',[slots.default?.(), slots.footer?.()]):null}};
    const DhDataTable={props:['columns','rows'],setup(p,{slots}){return()=>h('table',p.rows.flatMap(row=>p.columns.map(col=>h('cell',{key:row.id+col.key},slots['cell-'+col.key]?.({row})||[]))))}};
  `
  const script = compiled.content
    .replace(
      /import DhCargoMeasurements from ['"]@\/shared\/components\/molecules\/DhCargoMeasurements.vue['"]/g,
      '',
    )
    .replace(
      /import\s*\{[^}]*\}\s*from\s*['"]@\/shared\/components\/(?:atoms|molecules|organisms)['"]/g,
      '',
    )
    .replace(/import\s*\{[^}]*\}\s*from\s*['"]@\/core\/services\/catalogItemsService['"]/g, '')
    .replace(/import\s*\{[^}]*\}\s*from\s*['"]@\/core\/stores\/toastStore['"]/g, '')
    .replace(/import\s*\{[^}]*\}\s*from\s*['"]@\/core\/api\/apiErrorHandler['"]/g, '')
    .replace(/import\s*\{[^}]*\}\s*from\s*['"]\.\.\/services\/operationsApi['"]/g, '')
    .replace(
      /from\s*['"]\.\.\/utils\/cargoDetail['"]/g,
      "from '../src/modules/operations/utils/cargoDetail.ts'",
    )
  const code = transpileModule(stubs + script, {
    compilerOptions: { module: ModuleKind.ESNext, target: ScriptTarget.ESNext },
  }).outputText
  const file = new URL('./.cargo-ui-' + process.pid + '.mjs', import.meta.url)
  const equipment = ['one', 'two'].map((id, position) => ({
    equipment: { id, position, number: null },
    totals: { packages: 0 },
  }))
  let modality = 'FCL',
    lines = [],
    version = 1,
    confirmedAtUtc = null
  const read = () => ({
    version,
    modality,
    airFactor: 6000,
    lines: lines.map(previewCargo),
    equipment: modality === 'FCL' ? equipment : [],
    legacyTotals: {},
    totalsSource: lines.length ? 'DETAIL' : 'LEGACY',
    totals: null,
    canEdit: true,
    canConfirm: true,
    confirmedAtUtc,
    teams: [],
  })
  let rejectNextSave = false
  const feedback = []
  globalThis.__cargoMock = {
    feedback,
    api: {
      cargoDetail: async () => read(),
      saveCargoDetail: async (_id, body) => {
        assert.equal(body.expectedVersion, version)
        if (rejectNextSave) {
          rejectNextSave = false
          throw new Error('Test save failure')
        }
        lines = body.lines
        assert.equal(new Set(lines.map((l) => l.id)).size, lines.length)
        version++
        if (body.confirm) confirmedAtUtc = '2026-12-20T00:00:00Z'
        return read()
      },
      cargoCabys: async () => ({ cabys: [] }),
    },
  }
  let app, readOnly, draftApp, managedApp, entrepisoApp
  try {
    writeFileSync(file, code)
    const component = (await import(file.href)).default
    const refreshKey = ref(0)
    const root = node('root')
    app = renderer.createApp({
      setup: () => () =>
        h(component, { caseId: 'idtra', version: 1, mode: 'edit', refreshKey: refreshKey.value }),
    })
    app.mount(root)
    await settle()
    assert.equal(tree(root).filter((n) => n.type === 'table').length, 0)
    await click(root, 'Agregar mercancía')
    await input(root, 'Equipo de transporte', 'one')
    await input(root, 'Descripción comercial', 'Repuestos')
    await input(root, 'Cantidad de bultos', '3')
    await input(root, 'Tipo de bulto', 'pkg')
    await input(root, 'Peso bruto total', '20')
    assert.equal(get(root, 'input', 'Peso neto total'), undefined)
    await input(root, 'Volumen total', '2')
    assert.equal(get(root, 'input', 'Largo unitario (opcional)'), undefined)
    await submit(root)
    assert.deepEqual(feedback, [['success', 'actions.cargoSaved']])
    assert.equal(lines[0].size, null)
    assert.equal(previewCargo(lines[0]).volumeCbm, 2)
    assert.equal(lines.length, 1)
    assert.equal(lines[0].equipmentId, 'one')
    assert.equal(lines[0].quantity, 3)
    assert.deepEqual(lines[0].gross, { value: 20, unit: 'KG', isTotal: true })
    assert.equal(previewCargo(lines[0]).grossKg, 20)
    const id = lines[0].id
    await click(root, 'Gestionar mercancías')
    await click(root, 'Duplicar mercancía')
    await submit(root)
    assert.equal(lines.length, 2)
    assert.notEqual(lines[1].id, id)
    await click(root, 'Bajar mercancía')
    assert.equal(lines[1].id, id)
    await click(root, 'Editar o trasladar mercancía')
    await input(root, 'Equipo de transporte', 'two')
    rejectNextSave = true
    const beforeFailure = feedback.length
    await submit(root)
    assert.deepEqual(feedback.slice(beforeFailure), [['error', 'actions.cargoSaveFailed']])
    assert.equal(lines.filter((l) => l.equipmentId === 'two').length, 0)
    await submit(root)
    assert.equal(lines.filter((l) => l.equipmentId === 'two').length, 1)
    await click(root, 'Confirmar datos de la carga')
    assert.ok(confirmedAtUtc)
    await click(root, 'Eliminar mercancía')
    await click(root, 'Eliminar')
    assert.equal(lines.length, 1)
    // External cargo invalidation arrives independently of the parent case version.
    await click(root, 'Editar o trasladar mercancía')
    await input(root, 'Descripción comercial', 'Borrador local')
    version++
    lines = lines.map((row) => ({ ...row, commercialDescription: 'Cambio remoto' }))
    refreshKey.value++
    await settle()
    assert.equal(get(root, 'input', 'Descripción comercial').props.value, 'Borrador local')
    assert.equal(
      get(root, 'button', 'Guardar mercancía')?.props.disabled ??
        get(root, 'button', 'Guardar')?.props.disabled,
      true,
    )
    await click(root, 'Cancelar')
    await settle()
    await click(root, 'Editar o trasladar mercancía')
    assert.equal(get(root, 'input', 'Descripción comercial').props.value, 'Cambio remoto')
    await click(root, 'Cancelar')
    // The same editor operates before an IDTRA exists: no cargo REST write.
    const draftRoot = node('root')
    const topology = openingCargoTopology('FCL', [{ equipmentType: '40HC', quantity: 2 }])
    const draft = ref({
      topology: topology.key,
      equipmentIds: ['draft-one', 'draft-two'],
      lines: [],
    })
    const savedVersion = version
    draftApp = renderer.createApp({
      setup: () => () =>
        h(component, {
          caseId: 'opening-draft',
          version: 0,
          mode: 'edit',
          aperture: true,
          draft: openingCargoSnapshot(draft.value, 'FCL', 6000, 0),
          onDraftSaved: (rows) => {
            draft.value = { ...draft.value, lines: rows }
          },
        }),
    })
    draftApp.mount(draftRoot)
    await settle()
    await click(draftRoot, 'Agregar mercancía')
    await input(draftRoot, 'Equipo de transporte', 'draft-one')
    await input(draftRoot, 'Descripción comercial', 'Carga inicial')
    await input(draftRoot, 'Cantidad de bultos', '2')
    await input(draftRoot, 'Tipo de bulto', 'pkg')
    await submit(draftRoot)
    assert.equal(draft.value.lines.length, 1)
    assert.equal(draft.value.lines[0].equipmentId, 'draft-one')
    assert.equal(draft.value.lines[0].quantity, 2)
    assert.equal(version, savedVersion)
    assert.equal(get(draftRoot, 'button', 'Confirmar datos de la carga'), undefined)
    // Managed operational forms only apply temporary modal changes. The parent
    // owns the persisted version and may cancel the entire draft.
    const managedRoot = node('root')
    const applied = ref(null)
    const appliedEdit = ref(null)
    const managedMode = ref('edit')
    const beforeManagedVersion = version
    const beforeManagedLines = JSON.stringify(lines)
    managedApp = renderer.createApp({
      setup: () => () =>
        h(component, {
          caseId: 'idtra',
          version,
          mode: managedMode.value,
          managed: true,
          stage: 'COORDINACION_ORIGEN',
          equipmentCatalog: [{ value: 'type-id', label: '40HC' }],
          applied: applied.value,
          appliedEdit: appliedEdit.value,
          onApply: (edit, snapshot) => {
            appliedEdit.value = edit
            applied.value = snapshot
          },
        }),
    })
    managedApp.mount(managedRoot)
    await settle()
    assert.equal(get(managedRoot, 'button', 'Agregar mercancía'), undefined)
    await click(managedRoot, 'Editar equipo', lines[0].equipmentId === 'one' ? 0 : 1)
    await click(managedRoot, 'Editar o trasladar mercancía')
    await input(managedRoot, 'Descripción comercial', 'Temporal, no persistir')
    await click(managedRoot, 'Aplicar línea')
    assert.equal(version, beforeManagedVersion)
    assert.equal(JSON.stringify(lines), beforeManagedLines)
    assert.equal(appliedEdit.value, null)
    await click(managedRoot, 'Aplicar cambios')
    assert.equal(appliedEdit.value.lines[0].commercialDescription, 'Temporal, no persistir')
    assert.equal(version, beforeManagedVersion)
    await click(managedRoot, 'Editar equipo', lines[0].equipmentId === 'one' ? 0 : 1)
    await click(managedRoot, 'Editar o trasladar mercancía')
    await input(managedRoot, 'Descripción comercial', 'Segundo borrador descartado')
    await click(managedRoot, 'Aplicar línea')
    await click(managedRoot, 'Cancelar')
    assert.equal(appliedEdit.value.lines[0].commercialDescription, 'Temporal, no persistir')
    await click(managedRoot, 'Editar equipo', lines[0].equipmentId === 'one' ? 0 : 1)
    await click(managedRoot, 'Editar o trasladar mercancía')
    assert.equal(
      get(managedRoot, 'input', 'Descripción comercial').props.value,
      'Temporal, no persistir',
    )
    await click(managedRoot, 'Cancelar línea')
    await click(managedRoot, 'Cancelar')
    applied.value = null
    appliedEdit.value = null
    managedMode.value = 'read'
    await settle()
    await click(managedRoot, 'Consultar equipo')
    assert.equal(get(managedRoot, 'button', 'Editar o trasladar mercancía'), undefined)
    assert.equal(JSON.stringify(lines), beforeManagedLines)
    assert.equal(version, beforeManagedVersion)
    managedMode.value = 'edit'
    await settle()
    await click(managedRoot, 'Agregar equipo')
    await input(managedRoot, 'Tipo y tamaño de equipo', 'type-id')
    await input(managedRoot, 'Contenedor', 'NEW-123')
    await input(managedRoot, 'IMO', 'true')
    await input(managedRoot, 'Sobrepeso', 'false')
    await click(managedRoot, 'Agregar mercancía')
    assert.equal(get(managedRoot, 'input', 'Equipo de transporte'), undefined)
    await input(managedRoot, 'Descripción comercial', 'Nueva carga')
    assert.equal(get(managedRoot, 'input', 'Largo unitario (opcional)'), undefined)
    assert.equal(get(managedRoot, 'input', 'Peso bruto'), undefined)
    assert.equal(get(managedRoot, 'input', 'Cantidad de bultos').props.value, '')
    await input(managedRoot, 'Peso bruto total', '12503')
    assert.equal(get(managedRoot, 'input', 'Peso neto total'), undefined)
    await input(managedRoot, 'Volumen total', '35')
    await input(managedRoot, 'Cantidad de bultos', '558')
    await click(managedRoot, 'Aplicar línea')
    assert.equal(tree(managedRoot).filter((n) => n.type === 'dialog').length, 1)
    await click(managedRoot, 'Aplicar cambios')
    const newUnit = appliedEdit.value.equipment.find((e) => e.number === 'NEW-123')
    assert.ok(newUnit)
    assert.equal(newUnit.imo, true)
    assert.equal(newUnit.overweight, false)
    const newLine = appliedEdit.value.lines.find((l) => l.equipmentId === newUnit.id)
    assert.equal(previewCargo(newLine).grossKg, 12503)
    assert.equal(newLine.net, null)
    assert.equal(version, beforeManagedVersion)
    const ro = node('root')
    readOnly = renderer.createApp(component, { caseId: 'idtra', version, mode: 'read' })
    readOnly.mount(ro)
    await settle()
    assert.equal(get(ro, 'button', 'Agregar mercancía'), undefined)
    await click(ro, 'Ver detalle')
    assert.equal(get(ro, 'button', 'Editar o trasladar mercancía'), undefined)
    assert.equal(get(ro, 'button', 'Agregar mercancía'), undefined)
    // Consolidated cargo retains historical dimensions while operators edit explicit volume.
    modality = 'LCL'
    const historicalSize = { length: 120, width: 100, height: 150, unit: 'CM' }
    lines = [
      {
        ...basic('entrepiso'),
        commercialDescription: 'ENTREPISO',
        quantity: 2,
        gross: { value: 2368, unit: 'KG', isTotal: true },
        net: null,
        volume: { value: 10.35, unit: 'CBM', isTotal: true },
        size: historicalSize,
        stackable: true,
      },
    ]
    confirmedAtUtc = null
    const exactRoot = node('root')
    const exactApplied = ref(null)
    entrepisoApp = renderer.createApp(component, {
      caseId: '7ca50b63-8faa-497e-a867-6152533f8daa',
      version,
      mode: 'edit',
      managed: true,
      stage: 'COORDINACION_ORIGEN',
      onApply(edit) {
        exactApplied.value = edit
      },
    })
    entrepisoApp.mount(exactRoot)
    await settle()
    await click(exactRoot, 'Gestionar mercancías')
    assert.equal(
      tree(exactRoot).filter((n) => n.type === 'button' && n.props.label === 'Agregar mercancía')
        .length,
      1,
    )
    assert.equal(get(exactRoot, 'button', 'Confirmar datos de la carga').props.disabled, false)
    await click(exactRoot, 'Editar o trasladar mercancía')
    assert.equal(get(exactRoot, 'input', 'Volumen total').props.value, '10.35')
    for (const axis of ['Largo', 'Ancho', 'Alto']) {
      assert.equal(get(exactRoot, 'input', axis + ' unitario (opcional)'), undefined)
    }
    await input(exactRoot, 'Volumen total', '11')
    await click(exactRoot, 'Aplicar línea')
    await click(exactRoot, 'Confirmar datos de la carga')
    await click(exactRoot, 'Aplicar cambios')
    assert.equal(exactApplied.value.confirm, true)
    assert.equal(exactApplied.value.lines[0].volume.value, 11)
    assert.deepEqual(exactApplied.value.lines[0].size, historicalSize)
  } finally {
    entrepisoApp?.unmount()
    app?.unmount()
    readOnly?.unmount()
    draftApp?.unmount()
    managedApp?.unmount()
    unlinkSync(file)
    delete globalThis.__cargoMock
  }
})
