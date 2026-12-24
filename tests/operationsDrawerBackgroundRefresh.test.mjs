import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
const source=readFileSync(new URL('../src/modules/operations/views/OperationsCasesView.vue',import.meta.url),'utf8')
function fixture() {
  const body=source.slice(source.indexOf('let listController:'),source.indexOf('let detailSequence = 0'))
  const ref=value=>({value})
  const rows=ref([{id:'one'}]), total=ref(1), loading=ref(false), error=ref('')
  const requests=[]
  class ApiError extends Error { constructor(status){ super('denied');this.status=status } }
  const ctx={rows,total,loading,error,ApiError,dateRange:ref({}),page:ref(1),pages:ref(1),pageSize:ref(25),createdSort:ref(),updatedSort:ref(),etdSort:ref(),etaSort:ref(),search:ref(''),statuses:ref([]),apertureType:ref(''),accountIds:ref([]),operators:ref([]),quotePresence:ref(''),urgency:ref(''),filtersReady:ref(false),availableStatuses:ref([]),operationalStatusCatalog:ref([]),availableOperators:ref({}),route:{query:{}},caseClientNames:ref({}),resolvedPeople:ref({}),resolveAccountNames:()=>{},resolvePeople:()=>{},operationsApi:{cases:(page,filters,pageSize,signal)=>new Promise((resolve,reject)=>requests.push({resolve,reject,page,filters,pageSize,signal}))}}
  const load=Function(...Object.keys(ctx),body.replace(/: AbortController \| undefined|: ReturnType<typeof setTimeout> \| undefined/g,'')+';return load')(...Object.values(ctx))
  return {...ctx,load,requests}
}
test('case drawer recovery and dashboard invalidation keep populated list mounted while REST runs',async()=>{
  const f=fixture(), original=f.rows.value
  const result=f.load(true)
  assert.equal(f.loading.value,false)
  assert.equal(f.rows.value,original)
  f.requests[0].resolve({items:[{id:'one'},{id:'two'}],total:2})
  await result
  assert.equal(f.rows.value.length,2)
  assert.equal(f.loading.value,false)
  assert.match(source,/useOperationsCaseRealtime\(selectedCaseId,[\s\S]*?invalidateList\(\)[\s\S]*?refreshSelected\(\)/)
  assert.match(source,/useRealtimeListRefresh\(\{[\s\S]*?refresh: \(\) => \{ if \(filterTimer === undefined\) return load\(true\)/)
})
test('foreground load still indicates loading and stale responses do not overwrite a newer query',async()=>{
  const f=fixture();const a=f.load(true);const b=f.load()
  assert.equal(f.loading.value,true)
  assert.equal(f.requests[0].signal.aborted,true)
  f.requests[1].resolve({items:[{id:'new'}],total:1});await b
  f.requests[0].resolve({items:[{id:'stale'}],total:1});await a
  assert.equal(f.rows.value[0].id,'new')
})
test('background refresh retains populated rows on a temporary failure but clears on access denial',async()=>{
  const f=fixture();f.operationalStatusCatalog.value=[{code:'IN_TRANSIT'}];const a=f.load(true);f.requests[0].reject(new Error('offline'));await a
  assert.equal(f.rows.value[0].id,'one')
  assert.deepEqual(f.operationalStatusCatalog.value,[{code:'IN_TRANSIT'}])
  const b=f.load(true);f.requests[1].reject(new f.ApiError(403));await b
  assert.deepEqual(f.rows.value,[])
  assert.deepEqual(f.operationalStatusCatalog.value,[])
})

test('combined filters stay in the REST request and scoped options are returned by the server',async()=>{
  const f=fixture()
  f.statuses.value=['CARGO_PICKUP','IN_TRANSIT']; f.operators.value=['operator-id','unassigned']; f.quotePresence.value='without'
  f.urgency.value='urgent'; f.dateRange.value={etdFrom:'2027-01-01',etaTo:'2027-01-31',cargoReadyTo:'2027-01-25'}; f.etaSort.value='asc'
  const pending=f.load(true)
  assert.equal(f.requests[0].filters.urgency,'urgent')
  assert.equal(f.requests[0].filters.cargoReadyTo,'2027-01-25')
  assert.equal(f.requests[0].filters.etdFrom,'2027-01-01')
  assert.equal(f.requests[0].filters.etaTo,'2027-01-31')
  assert.equal(f.requests[0].filters.etaSort,'asc')
  assert.deepEqual(f.requests[0].filters.stageStatuses,['CARGO_PICKUP','IN_TRANSIT'])
  assert.deepEqual(f.requests[0].filters.operatorIds,['operator-id'])
  assert.equal(f.requests[0].filters.withoutOperator,true)
  assert.equal(f.requests[0].filters.quotePresence,'without')
  assert.equal(f.requests[0].filters.includeFilterOptions,true)
  assert.equal(f.requests[0].filters.includeOperationalReferences,true)
  f.requests[0].resolve({items:[],total:0,availableStatuses:['IN_TRANSIT'],operationalStatusCatalog:[{code:'IN_TRANSIT',label:'En tránsito',stage:'Tránsito',order:2}],availableOperators:{'operator-id':'Operativo'}})
  await pending
  assert.equal(f.filtersReady.value,true)
  assert.deepEqual(f.availableStatuses.value,['IN_TRANSIT'])
  assert.equal(f.operationalStatusCatalog.value[0].stage,'Tránsito')
  assert.equal(f.availableOperators.value['operator-id'],'Operativo')
})

test('confirmed quote rows are refreshed together with filtered counts; historical scalar cannot replace an explicit empty collection', async()=>{
  const f=fixture(); f.quotePresence.value='with'
  const first=f.load(true)
  f.requests[0].resolve({items:[{id:'one',currentQuotes:[{id:'a',quoteNumber:'QUO-A'},{id:'b',quoteNumber:'QUO-B'}]}],total:1}); await first
  assert.equal(f.rows.value[0].currentQuotes.length,2)
  const next=f.load(true); f.requests[1].resolve({items:[],total:0}); await next
  assert.equal(f.total.value,0); assert.deepEqual(f.rows.value,[])
  assert.match(source,/v-if="row.currentQuotes !== undefined"/)
  assert.match(source,/v-for="quote in row.currentQuotes"/)
  assert.match(source,/v-else-if="row.currentQuoteId === undefined/)
})
