import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { stripTypeScriptTypes } from 'node:module'
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const editor = read('src/modules/operations/views/OperationsManualCreateView.vue')
const detail = read('src/modules/operations/views/OperationsCaseDetailView.vue')
test('persisted IDTRA saves through versioned PATCH without clearing creation draft or navigating', () => {
  const fn = editor.slice(editor.indexOf('function persistExistingOpening'), editor.indexOf('watch(existingEditFingerprint'))
  assert.match(fn, /if \(editWrite\) return editWrite/)
  assert.match(fn, /expectedVersion: existingVersion\.value/)
  assert.match(fn, /existingVersion\.value = saved\.version/)
  assert.match(fn, /savedEditFingerprint\.value = fingerprint/)
  assert.doesNotMatch(fn, /clearLocalDraft|router\.push|saveManualOpeningDraft/)
  assert.match(editor, /onBeforeRouteLeave\(async/)
  assert.match(editor, /beforeunload/)
})
test('detail stays mounted after saves and displays scoped historical cargo', () => {
  assert.match(detail, /<template v-if="record && workspace">/)
  assert.match(detail, /await load\(true\)/)
  assert.match(detail, /:columns="quoteCargoColumns" :rows="quoteCargoRows"/)
  assert.match(detail, /quoteDocuments/)
  assert.doesNotMatch(detail, /location\.reload/)
})

test('Aperturas never echoes the read-only originDetails projection in a PATCH', () => {
  const payload = editor.slice(editor.indexOf('function buildOpeningData()'), editor.indexOf('const completeness ='))
  assert.match(payload, /\.\.\.form\.value/)
  assert.match(payload, /originDetails: undefined/)
  assert.match(payload, /actualWeightKg: undefined/)
  assert.match(payload, /volumeValue: editingId\.value && Number\(form\.value\.volumeValue\) === 0 \? null/)
})


test('explicit opening save reports validation and server-confirmed changes', () => {
  assert.match(editor, /const saveValidationIssues = computed/)
  assert.match(editor, /const valid = computed\(\(\) => saveValidationIssues.value.length === 0\)/)
  assert.match(editor, /const result: string\[\] = \[\.\.\.\(editingId.value \? saveValidationIssues.value : \[\]\)\]/)
  assert.equal((editor.match(/:disabled="editingId \? existingSaveDisabled :/g) || []).length, 1)
  const save = editor.slice(editor.indexOf('async function save()'), editor.indexOf('watch(selectedPol'))
  assert.match(save, /saveValidationIssues.value.join/)
  assert.match(save, /await persistExistingOpening\(true\)/)
  assert.match(save, /saved && !existingEditDirty.value && editReady.value/)
  assert.match(save, /Modificaciones guardadas correctamente/)
})

 
// Execute the real script functions, not a reimplementation, with an API spy.
function openingHarness({ dirty = false, valid = true, reject = false, pending = false, reviewer = true, complete = true, approvalFails = false, summaryAccess = true, assigned = true } = {}) {
  const ref = value => ({ value })
  const requests = [], decisions = [], routes = [], order = []
  const ctx = {
    editingId: ref('case-123'), editReady: ref(true), hydratedEditActor: 'actor',
    auth: { userId: 'actor' }, canEdit: ref(true), valid: ref(valid),
    cargoBusy: ref(false), existingCargoEdit: ref(null), existingCargoPreview: ref(null), cargoRefreshKey: ref(0), existingEditDirty: ref(dirty), existingSaveDisabled: ref(false),
    existingEditPayload: ref({ modalityCode: 'FCL', openingData: { cargoDescription: 'Carga' } }),
    existingEditFingerprint: ref(JSON.stringify({ modalityCode: 'FCL', openingData: { cargoDescription: 'Carga' } })),
    savedEditFingerprint: ref(''), existingVersion: ref(7), saving: ref(false),
    autosaveState: ref('saved'), error: ref(''), lastAutoSaveAt: ref(''),
    manualSaveMessage: ref(''), saveValidationIssues: ref(['Cantidad de equipos']),
    finalizingOpening: ref(false), openingFieldLabel: x => x,
    router: { async replace(route) { routes.push(route); order.push('route') } },
    editTimer: undefined, editWrite: null, clearTimeout, Error, scheduleExistingEdit() {},
    operationsApi: { async updateCase(id, body) {
      requests.push({ id, body }); order.push('patch')
      if (reject) throw new Error('Conflicto de versión')
      ctx.existingEditDirty.value = false
      return { version: 8, updatedAtUtc: '2026-12-03T19:00:00Z' }
    },
    async caseDetail() { return { apertureType: 'AUTOMATIC', status: pending ? 'PENDING_VALIDATION' : 'APERTURA_VALIDADA', version: 8 } },
    async validations() { return { stage: {status:'PENDING_VALIDATION'}, validators: [{id:'review-1',userId:'actor',status:'PENDING',canReview:reviewer}] } },
    async openingCompleteness() { return { version: 8, canPassFieldValidation: complete, missingFields: complete ? [] : ['cargoDescription'] } },
    async decide(id, validationId, decision) { decisions.push({id,validationId,decision}); order.push('approve'); if(approvalFails) throw new Error('APERTURE_REVIEW_CLOSED'); return {status:'APPROVED',approved:true,originAssigned:assigned} },
    async caseTabs() { return {tabs:[{code:'RESUMEN',accessLevel:summaryAccess?'READ_ONLY':'LOCKED'}]} },
    },
  }
  const persist = editor.slice(editor.indexOf('function persistExistingOpening'), editor.indexOf('watch(existingEditFingerprint'))
  const save = editor.slice(editor.indexOf('async function save()'), editor.indexOf('  if (saving.value || quoteBusy.value', editor.indexOf('async function save()'))) + '\n}'
  const fns = runInNewContext(stripTypeScriptTypes(persist + '\n' + save + '\n;({ persistExistingOpening, save })'), ctx)
  return { ...fns, ctx, requests, decisions, routes, order }
}
test('clicking the single save button issues a versioned PATCH even with a clean autosaved snapshot', async () => {
  const { save, ctx, requests } = openingHarness()
  await save()
  assert.equal(requests.length, 1)
  assert.equal(requests[0].id, 'case-123')
  assert.equal(requests[0].body.expectedVersion, 7)
  assert.equal(requests[0].body.openingData.cargoDescription, 'Carga')
  assert.equal(ctx.existingVersion.value, 8)
  assert.equal(ctx.manualSaveMessage.value, 'Modificaciones guardadas correctamente.')
})
test('unchanged background autosave makes no request, but dirty background autosave does', async () => {
  const clean = openingHarness()
  await clean.persistExistingOpening()
  assert.equal(clean.requests.length, 0)
  const dirty = openingHarness({ dirty: true })
  await dirty.persistExistingOpening()
  assert.equal(dirty.requests.length, 1)
})
test('explicit save failure never reports success and preserves the version token', async () => {
  const { save, ctx, requests } = openingHarness({ reject: true })
  await save()
  assert.equal(requests.length, 1)
  assert.equal(ctx.existingVersion.value, 7)
  assert.equal(ctx.manualSaveMessage.value, '')
  assert.match(ctx.error.value, /Conflicto de versión/)
})
test('explicit save with invalid data reports validation instead of sending an invalid PATCH', async () => {
  const { save, ctx, requests } = openingHarness({ valid: false })
  await save()
  assert.equal(requests.length, 0)
  assert.match(ctx.error.value, /Cantidad de equipos/)
})

test('assigned reviewer saves, approves, then returns to summary in order', async () => {
  const h = openingHarness({ pending: true })
  await h.save()
  assert.deepEqual(h.order, ['patch','approve','route'])
  assert.equal(h.decisions[0].validationId, 'review-1')
  assert.equal(h.routes[0].name, 'operations-case-detail')
})
test('blocked or unauthorized opening never approves', async () => {
  const blocked = openingHarness({pending:true, complete:false})
  await blocked.save()
  assert.equal(blocked.decisions.length,0)
  assert.equal(blocked.routes.length,0)
  assert.match(blocked.ctx.error.value,/cargoDescription/)
  const other = openingHarness({pending:true,reviewer:false})
  await other.save()
  assert.equal(other.decisions.length,0)
  assert.equal(other.routes[0].name,'operations-case-detail')
})
test('approval error preserves saved data and does not navigate or report transfer', async () => {
  const h = openingHarness({pending:true,approvalFails:true})
  await h.save()
  assert.equal(h.ctx.existingVersion.value,8)
  assert.equal(h.routes.length,0)
  assert.match(h.ctx.error.value,/APERTURE_REVIEW_CLOSED/)
})
test('completed approval respects revoked summary access and ordinary edits do not reapprove', async () => {
  const h = openingHarness({pending:true,summaryAccess:false})
  await h.save()
  assert.equal(h.routes[0].name,'operations-cases')
  const later = openingHarness()
  await later.save()
  assert.equal(later.decisions.length,0)
  assert.equal(later.routes[0].name,'operations-case-detail')
})

test('pending pool assignment is not reported as completed', async () => {
  const h = openingHarness({pending:true,assigned:false})
  await h.save()
  assert.equal(h.routes[0].query.openingApproved,'pending')
  assert.match(h.ctx.manualSaveMessage.value,/pendiente/)
})

test('summary separates optional fields from approval authorization and exposes supervised decision', () => {
  const panel = read('src/modules/operations/components/OperationsApertureValidationPanel.vue')
  assert.match(panel, /reviewBlockedReason/)
  assert.match(panel, /validator.supervisoryReview/)
  assert.match(panel, /Aprobar y enviar a Coordinación Origen/)
  assert.match(panel, /:disabled="!readyToApprove"/)
  assert.match(panel, /completeness.value\?\.version \?\? props.version/)
  assert.match(detail, /QUO · Datos por confirmar/)
  assert.match(detail, /@approved="onApertureApproved"/)
})

test('cargo editing prevents concurrent opening autosave', async () => {
  const h = openingHarness({dirty:true})
  h.ctx.cargoBusy.value = true
  assert.equal(await h.persistExistingOpening(), false)
  assert.equal(h.requests.length, 0)
})
