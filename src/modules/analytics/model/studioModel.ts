export interface StudioField { key:string;label:string;labelEn:string;type:'text'|'number'|'boolean'|'date';unit?:string|null }
export interface StudioRelation {key:string;label:string;labelEn:string;fields:StudioField[]}
export interface StudioDataset {key:string;label:string;labelEn:string;dateField:string;fields:StudioField[];relations?:StudioRelation[]}
export type StudioWindow='rank'|'denseRank'|'percentTotal'|'runningTotal'|'movingAverage'|'ytd'|'mtd'|'previous'
export interface StudioMeasure {label:string;expression:string;window?:StudioWindow|null;windowSize?:number|null}
export type StudioFilterOperator='eq'|'neq'|'contains'|'startsWith'|'endsWith'|'gt'|'gte'|'lt'|'lte'|'isNull'|'notNull'
export interface StudioFilter {field:string;value:string;op?:StudioFilterOperator|null}
export function filterOperators(field?:StudioField):StudioFilterOperator[]{
  const common:StudioFilterOperator[]=['eq','neq','isNull','notNull']
  return field?.type==='number'||field?.type==='date'?[...common,'gt','gte','lt','lte']:field?.type==='text'?[...common,'contains','startsWith','endsWith']:common
}
export function filterNeedsValue(op?:StudioFilterOperator|null){return op!=='isNull'&&op!=='notNull'}
export interface StudioQuery {dataset:string;dimensions:string[];measures:StudioMeasure[];filters?:StudioFilter[];limit:number;sort?:'label'|'asc'|'desc';from?:string|null;to?:string|null;relations?:string[];joinMode?:'inner'|'left'|null}
export interface StudioResult {labels:string[];units:(string|null)[];rows:{label:string;values:(number|null)[];dimensions?:string[]}[];sourceRows:number;matchedRows:number;groupsLimited:boolean;unmatchedRows?:number|null}
export type Aggregation='COUNT'|'COUNT_DISTINCT'|'SUM'|'AVG'|'MIN'|'MAX'|'MEDIAN'
export function aggregationOptions(field?:StudioField):Aggregation[]{
  return field?.type==='number'?['SUM','AVG','MIN','MAX','MEDIAN','COUNT','COUNT_DISTINCT']:field?['COUNT','COUNT_DISTINCT']:['COUNT']
}
export function expressionFor(field:StudioField|undefined,op:Aggregation){
  if(!aggregationOptions(field).includes(op))return null
  return op+'('+(field?.key??'')+')'
}
export function initialQuery(dataset:string):StudioQuery{
  return {dataset,dimensions:[],measures:[{label:'COUNT',expression:'COUNT()'}],filters:[],limit:100,sort:'label'}
}
export function fieldVisible(dataset:StudioDataset|undefined,query:StudioQuery){
  return !!dataset&&dataset.key===query.dataset&&query.dimensions.every(k=>dataset.fields.some(f=>f.key===k))&&(query.filters??[]).every(x=>dataset.fields.some(f=>f.key===x.field))
}
export function formatStudioValue(value:unknown,unit:string|null|undefined,locale:string){
  if(typeof value!=='number'||!Number.isFinite(value))return '—'
  if(unit&&['USD','CRC','EUR'].includes(unit))return new Intl.NumberFormat(locale,{style:'currency',currency:unit,maximumFractionDigits:2}).format(value)
  return new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(value)+(unit?' '+unit:'')
}

export const STUDIO_MAX_DIMENSIONS=6
export const STUDIO_MAX_MEASURES=12
export function pivotResult(result:StudioResult,dimensionLabels:string[]){
  const grouped=new Map<string,Record<string,unknown>>(),columnKeys=new Map<string,{key:string;label:string;unit:string|null}>()
  for(const row of result.rows){
    if(!row.dimensions||row.dimensions.length<2)continue
    const group=JSON.stringify(row.dimensions.slice(0,-1)),column=row.dimensions[row.dimensions.length-1]!
    let current=grouped.get(group)
    if(!current){current={id:group,...Object.fromEntries(row.dimensions.slice(0,-1).map((v,i)=>['d'+i,v]))};grouped.set(group,current)}
    row.values.forEach((value,i)=>{
      const identity=JSON.stringify([column,i])
      let col=columnKeys.get(identity)
      if(!col){col={key:'p'+columnKeys.size,label:column+' · '+(result.labels[i]??''),unit:result.units[i]??null};columnKeys.set(identity,col)}
      current![col.key]=value
    })
  }
  return {columns:[...dimensionLabels.slice(0,-1).map((label,i)=>({key:'d'+i,label})),...columnKeys.values()],rows:[...grouped.values()]}
}
export function tabularResult(result:StudioResult,dimensionLabels:string[]){
  return {columns:[...dimensionLabels.map((label,i)=>({key:'d'+i,label})),...result.labels.map((label,i)=>({key:'m'+i,label:label+(result.units[i]?' ('+result.units[i]+')':'')}))],
    rows:result.rows.map((row,index)=>({id:String(index),...Object.fromEntries(dimensionLabels.map((_,i)=>['d'+i,row.dimensions?.[i]??(i===0?row.label:null)])),...Object.fromEntries(row.values.map((v,i)=>['m'+i,v]))}))}
}
export function csvCell(value:unknown):string{
  // Prevent spreadsheet formula injection from names or user-authored labels.
  const raw=value==null?'':String(value)
  const safe=typeof value==='string'&&/^[\s\u0000-\u001f]*[=+\-@]/.test(raw)?"'"+raw:raw
  return '"'+safe.replaceAll('"','""')+'"'
}
export function studioCsv(table:{columns:{key:string;label:string}[];rows:Record<string,unknown>[]}){
  return '\uFEFF'+[table.columns.map(c=>csvCell(c.label)).join(','),...table.rows.map(r=>table.columns.map(c=>csvCell(r[c.key])).join(','))].join('\r\n')
}

export function previousRange(from?:string|null,to?:string|null):{from:string;to:string}|null{
  if(!from||!to)return null
  const start=Date.parse(from+'T00:00:00Z'),end=Date.parse(to+'T00:00:00Z'),day=86400000
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return null
  return {from:new Date(start-(end-start+day)).toISOString().slice(0,10),to:new Date(start-day).toISOString().slice(0,10)}
}

export function visualEligible(kind:string,dimensions:number,measures:number){
 if(kind==='kpi')return dimensions===0
 if(kind==='gauge')return dimensions===0&&measures===1
 if(dimensions===0)return false
 if(['combo','scatter'].includes(kind))return measures===2
 if(kind==='heatmap')return dimensions===2&&measures===1
 if(kind==='pivot')return dimensions>=2
 if(['doughnut','polarArea','funnel','treemap','waterfall'].includes(kind))return measures===1
 return true
}
export function waterfallValues(values:(number|null)[]):([number,number]|null)[]{
 let running=0
 return values.map(value=>{if(value===null)return null;const start=running;running+=value;return [start,running]})
}
export function treemapCells(rows:StudioResult['rows']){
 const values=rows.map((r,index)=>({label:r.label,value:r.values[0]??0,index})).filter(r=>r.value>0)
 const total=values.reduce((s,r)=>s+r.value,0)
 if(total<=0)return []
 let x=0
 return values.map(r=>{const width=100*r.value/total;const cell={...r,x,width};x+=width;return cell})
}

export function effectiveDataset(dataset:StudioDataset|undefined,query:StudioQuery|undefined|null):StudioDataset|undefined{
 if(!dataset||!query||dataset.key!==query.dataset)return undefined
 const selected=query.relations??[]
 if(selected.length>4||new Set(selected).size!==selected.length)return undefined
 const fields=[...dataset.fields]
 for(const key of selected){const relation=dataset.relations?.find(r=>r.key===key);if(!relation)return undefined;fields.push(...relation.fields)}
 return {...dataset,fields}
}
export function canRemoveRelation(before:StudioDataset,after:StudioDataset,query:StudioQuery){
 const removed=before.fields.filter(f=>!after.fields.some(a=>a.key===f.key))
 return removed.every(f=>!query.dimensions.includes(f.key)&&!(query.filters??[]).some(v=>v.field===f.key)&&!query.measures.some(m=>new RegExp('\\b'+f.key+'\\b').test(m.expression)))
}

/** Build a guided query from the current authorized catalog, never from arbitrary field names. */
export function guidedQuery(dataset:StudioDataset|undefined,fieldKey:string,operation:Aggregation,dimensionKey:string,measureLabel:string):StudioQuery|null{
  if(!dataset)return null
  const field=fieldKey?dataset.fields.find(f=>f.key===fieldKey):undefined
  if(fieldKey&&!field)return null
  const dimension=dimensionKey?dataset.fields.find(f=>f.key===dimensionKey):undefined
  if(dimensionKey&&!dimension)return null
  const expression=expressionFor(field,operation)
  const label=measureLabel.trim().slice(0,120)
  if(!expression||!label)return null
  return {...initialQuery(dataset.key),dimensions:dimension?[dimension.key]:[],measures:[{label,expression}],sort:dimension&&recommendedVisual(dataset,dimensionKey)!=='line'?'desc':'label'}
}
export function recommendedVisual(dataset:StudioDataset|undefined,dimensionKey:string):'kpi'|'line'|'bar'{
  if(!dimensionKey)return 'kpi'
  const field=dataset?.fields.find(f=>f.key===dimensionKey)
  return field&&(field.type==='date'||['day','week','month','year'].includes(field.key))?'line':'bar'
}

/** Removing the final selected edge clears the optional join mode. */
export function queryWithRelations(query:StudioQuery,relations:string[]):StudioQuery{
  return {...query,relations,joinMode:relations.length?query.joinMode:null}
}

export function windowChoices(dimensions:string[],expression:string):StudioWindow[]{
 if(!dimensions.length)return []
 const keys:StudioWindow[]=['rank','denseRank']
 const additive=/^(SUM\([A-Za-z_][A-Za-z_0-9]*\)|COUNT\(\)|COUNT\([A-Za-z_][A-Za-z_0-9]*\))$/.test(expression)
 if(additive)keys.push('percentTotal')
 if(dimensions.length===1&&['day','week','month'].includes(dimensions[0]??'')){
   keys.push('movingAverage','previous')
   if(additive){keys.push('runningTotal');if(dimensions[0]!=='week')keys.push('ytd');if(dimensions[0]==='day')keys.push('mtd')}
 }
 return keys
}
export function visualResultEligible(kind:string,result:StudioResult){
 if(['polarArea','doughnut'].includes(kind)&&result.rows.some(row=>(row.values[0]??0)<0))return false
 if(['stacked','radar'].includes(kind)&&new Set(result.units.map(unit=>unit??'')).size>1)return false
 return true
}

/** Read-only drill query: retain all source, measure and filter semantics, changing only the grouping.
 * Windowed measures are intentionally excluded because their meaning depends on the original groups. */
export function drillQuery(dataset:StudioDataset|undefined,query:StudioQuery,dimension:string,group:string[]|null,globalFilters:StudioFilter[]=[]):StudioQuery|null{
 if(!dataset||!fieldVisible(dataset,query)||!dataset.fields.some(f=>f.key===dimension)||query.measures.some(m=>m.window))return null
 if(group&&(group.length!==query.dimensions.length||group.some(v=>typeof v!=='string'||v.length>512)))return null
 const filters=[...(query.filters??[]),...globalFilters.filter(f=>dataset.fields.some(field=>field.key===f.field)),...(group?query.dimensions.map((field,i)=>({field,value:group[i]!})):[])]
 if(filters.length>10)return null
 return {...query,dimensions:[dimension],measures:query.measures.map(m=>({...m})),filters:filters.map(f=>({...f})),limit:500,sort:['day','week','month','quarter','year'].includes(dimension)||dataset.fields.find(f=>f.key===dimension)?.type==='date'?'label':'desc'}
}

/** Conditional quick measures use the existing formula grammar and catalog only. */
export type ConditionalComparison='eq'|'neq'|'gt'|'gte'|'lt'|'lte'
export function conditionalComparisons(field?:StudioField):ConditionalComparison[]{
  if(!field)return []
  return field.type==='number'||field.type==='date'?['eq','neq','gt','gte','lt','lte']:['eq','neq']
}
export function conditionalExpression(dataset:StudioDataset|undefined,measureField:string,operation:Aggregation,conditionField:string,comparison:ConditionalComparison,value:string):string|null{
  const keyPattern=/^[A-Za-z_][A-Za-z_0-9.]*$/
  const field=dataset?.fields.find(f=>f.key===conditionField)
  if(!field||!keyPattern.test(field.key)||!conditionalComparisons(field).includes(comparison)||value.length>512)return null
  const operators:Record<ConditionalComparison,string>={eq:'=',neq:'!=',gt:'>',gte:'>=',lt:'<',lte:'<='}
  let literal:string
  if(field.type==='text')literal="'"+value.replaceAll("'","''")+"'"
  else if(field.type==='boolean'){if(value!=='true'&&value!=='false')return null;literal=value.toUpperCase()}
  else if(field.type==='number'){
    const normalized=value.trim().replace(',','.')
    if(!/^[+-]?[0-9]{1,20}(?:\.[0-9]{1,8})?$/.test(normalized))return null
    if(field.unit&&Number(normalized)!==0){
      if(field.unit.length>32)return null
      literal="QUANTITY("+normalized+",'"+field.unit.replaceAll("'","''")+"')"
    }else literal=normalized
  }else if(field.type==='date'){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'0001-01-01'||value>='9999-12-31')return null
    const date=new Date(value+'T00:00:00Z')
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return null
    literal="DATE('"+value+"')"
  }else return null
  const conditionKey=field.type==='date'?'LOCAL_DATE('+field.key+')':field.key
  const predicate=conditionKey+' '+operators[comparison]+' '+literal
  if(operation==='COUNT'&&!measureField)return 'COUNT_IF('+predicate+')'
  const measure=dataset?.fields.find(f=>f.key===measureField)
  if(!measure||measure.type!=='number'||!keyPattern.test(measure.key)||!['SUM','AVG','MIN','MAX'].includes(operation))return null
  return operation+'_IF('+measure.key+','+predicate+')'
}
