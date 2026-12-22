import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
const source=readFileSync(new URL('../src/modules/operations/views/OperationsCasesView.vue',import.meta.url),'utf8')
function fixture() {
  const body=source.slice(source.indexOf('let listSequence = 0'),source.indexOf('let detailSequence = 0'))
  const ref=value=>({value})
  const rows=ref([{id:'one'}]), total=ref(1), loading=ref(false), error=ref('')
  const requests=[]
  class ApiError extends Error { constructor(status){ super('denied');this.status=status } }
  const ctx={rows,total,loading,error,ApiError,dateRange:ref({}),page:ref(1),pages:ref(1),pageSize:ref(25),createdSort:ref(),updatedSort:ref(),search:ref(''),status:ref(''),apertureType:ref(''),accountIds:ref([]),assignmentFilter:ref(''),route:{query:{}},caseClientNames:ref({}),resolvedPeople:ref({}),resolveAccountNames:()=>{},resolvePeople:()=>{},operationsApi:{cases:()=>new Promise((resolve,reject)=>requests.push({resolve,reject}))}}
  const load=Function(...Object.keys(ctx),body+';return load')(...Object.values(ctx))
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
  assert.match(source,/useOperationsCaseRealtime\(selectedCaseId,[\s\S]*?Promise\.all\(\[load\(true\), refreshSelected\(\)\]\)/)
  assert.match(source,/useRealtimeListRefresh\(\{[\s\S]*?refresh: \(\) => load\(true\)/)
})
test('foreground load still indicates loading and stale responses do not overwrite a newer query',async()=>{
  const f=fixture();const a=f.load(true);const b=f.load()
  assert.equal(f.loading.value,true)
  f.requests[1].resolve({items:[{id:'new'}],total:1});await b
  f.requests[0].resolve({items:[{id:'stale'}],total:1});await a
  assert.equal(f.rows.value[0].id,'new')
})
test('background refresh retains populated rows on a temporary failure but clears on access denial',async()=>{
  const f=fixture();const a=f.load(true);f.requests[0].reject(new Error('offline'));await a
  assert.equal(f.rows.value[0].id,'one')
  const b=f.load(true);f.requests[1].reject(new f.ApiError(403));await b
  assert.deepEqual(f.rows.value,[])
})
