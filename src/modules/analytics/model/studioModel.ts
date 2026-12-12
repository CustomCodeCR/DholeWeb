export interface StudioField { key:string;label:string;labelEn:string;type:'text'|'number'|'boolean'|'date';unit?:string|null }
export interface StudioDataset {key:string;label:string;labelEn:string;dateField:string;fields:StudioField[]}
export interface StudioMeasure {label:string;expression:string}
export interface StudioFilter {field:string;value:string;operator?:string|null}
export function filterOperators(field?:StudioField):string[]{
  return ['eq','ne',...(field?.type==='text'?['contains']:field?.type==='number'||field?.type==='date'?['gt','gte','lt','lte']:[]),'isNull','notNull']
}
export const filterNeedsValue=(operator?:string|null)=>operator!=='isNull'&&operator!=='notNull'
export interface StudioQuery {dataset:string;dimensions:string[];measures:StudioMeasure[];filters?:StudioFilter[];limit:number;sort?:'label'|'asc'|'desc';from?:string|null;to?:string|null}
export interface StudioResult {labels:string[];units:(string|null)[];rows:{label:string;values:(number|null)[]}[];sourceRows:number;matchedRows:number;groupsLimited:boolean}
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
