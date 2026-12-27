import test from 'node:test'
import assert from 'node:assert/strict'
import { checklistPhaseGroups, destinationReferencePlans, destinationReferenceSteps } from '../src/modules/operations/utils/departmentChecklistGroups.ts'

test('unassigned destination displays authorized planned rules without inventing tasks', () => {
  const sections = [{stageId:'dest', stageStatus:'WAITING_ARRIVAL', checks:[{code:'DES-01',title:'Arribo'},{code:'DES-12',title:'Cierre'}]}]
  const rows = destinationReferencePlans(sections, [], [], 'COSTA_RICA', [])
  assert.deepEqual(rows.map(r=>[r.stageId,r.code,r.teamId]), [['dest','DES-01',''],['dest','DES-12','']])
  assert.deepEqual(destinationReferenceSteps('COSTA_RICA', rows).map(s=>[s.id,s.key,s.planned]), [['01','arrival',1],['02','closure',1]])
})

test('registered rules replace their previews; separate stages keep separate rules', () => {
  const sections = ['a','b'].map(stageId=>({stageId,stageStatus:'READY',checks:[{code:'DES-01',title:'Arribo'}]}))
  const rows = destinationReferencePlans(sections,[{caseStageId:'a',ruleCode:'DES-01'}], [{stageId:'b',teamId:'team',code:'DES-01',title:'Arribo'}], 'COSTA_RICA', [])
  assert.deepEqual(rows.map(r=>[r.stageId,r.code]), [['b','DES-01']])
})

test('historical stages do not acquire new planned tasks; missing stage only shows matching country references', () => {
  const refs = [{departmentCode:'PANAMA', code:'PAN-01',title:'Panamá',count:1},{departmentCode:'COSTA_RICA',code:'DES-01',title:'Arribo',count:1}]
  assert.deepEqual(destinationReferencePlans([],[],[],'COSTA_RICA',refs).map(r=>r.code),['DES-01'])
  assert.deepEqual(destinationReferencePlans([{stageId:'a',stageStatus:'COMPLETED',checks:[]}],[],[],'COSTA_RICA',refs),[])
  assert.deepEqual(checklistPhaseGroups('COSTA_RICA', refs.filter(x=>x.departmentCode==='COSTA_RICA')).map(g=>g.key),['arrival'])
})

test('the shared Vue layout renders numbered forms without checklist progress', async () => {
  const {readFileSync,writeFileSync,unlinkSync} = await import('node:fs')
  const {parse,compileScript} = await import('vue/compiler-sfc')
  const {transpileModule,ModuleKind,ScriptTarget} = await import('typescript')
  const {createSSRApp,h} = await import('vue')
  const {renderToString} = await import('vue/server-renderer')
  const source = readFileSync(new URL('../src/modules/operations/components/OperationsStageTimeline.vue',import.meta.url),'utf8')
  const {descriptor,errors}=parse(source)
  assert.deepEqual(errors,[])
  const script=compileScript(descriptor,{id:'destination-timeline-test',inlineTemplate:true})
  const code=transpileModule(script.content,{compilerOptions:{module:ModuleKind.ESNext,target:ScriptTarget.ESNext}}).outputText
  const file=new URL('./.destination-timeline-7212-'+process.pid+'.mjs',import.meta.url)
  try {
    writeFileSync(file,code)
    const component=(await import(file.href)).default
    const html=await renderToString(createSSRApp({render:()=>h(component,{idPrefix:'HUB-1',steps:[{key:'arrival',id:'01',title:'Arribo',order:10}]}, {default:()=>h('form', 'Arribo y descarga')})}))
    assert.match(html,/<form>Arribo y descarga<\/form>/)
    assert.match(html,/HUB-1-timeline-01/)
    assert.doesNotMatch(html,/previstas|progressbar|Sin tareas registradas/)
  } finally { unlinkSync(file) }
})
