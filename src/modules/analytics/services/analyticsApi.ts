import { fetchClient } from '@/core/api/fetchConfig'
import { unwrapListResponse, unwrapApiResponse } from '@/core/api/apiResponse'
import { operationsApi } from '@/modules/operations/services/operationsApi'
import { crmList } from '@/modules/crm/services/crmApi'
import { SrmApi,type SrmCollection } from '@/modules/srm/services/srmApi'
import type {PricingRow,Workspace,OperationalReport} from '../model/dashboardModel'
export const loadWorkspace=()=>fetchClient<Workspace>('/api/analytics/workspace',{method:'GET'})
export const saveWorkspace=(expectedRevision:number,document:Workspace['document'])=>fetchClient<Workspace>('/api/analytics/workspace',{method:'POST',body:{expectedRevision,document}})
export async function loadPricing():Promise<PricingRow[]>{
  const result=await fetchClient<unknown>('/api/pricing/rates/commercial-report',{method:'GET'})
  if(!Array.isArray(result)&&!(result&&typeof result==='object'&&['data','value','result','items'].some(k=>k in result)))throw new Error('Invalid report')
  return unwrapListResponse<PricingRow>(result)
}
export async function loadOperations():Promise<Record<string,number>>{
  const result=await operationsApi.dashboard()
  return {'operations.total':result.stats.total,'operations.manual':result.stats.manual,'operations.automatic':result.stats.automatic,'operations.awaiting':result.stats.awaitingAssignment}
}
export async function loadCount(id:string):Promise<number>{
  const [source,key]=id.split('.')
  if(source==='crm'&&key&&['accounts','leads','opportunities','activities'].includes(key)){
    const page=await crmList(key,{page:1,pageSize:1});if(!Number.isFinite(page.total))throw new Error('Invalid total');return page.total
  }
  if(source==='srm'&&key&&['suppliers','evaluations','contracts'].includes(key))return (await SrmApi.list(key as SrmCollection)).length
  throw new Error('Unknown metric')
}

export async function loadOperationalReport():Promise<OperationalReport>{
  const response=await fetchClient<unknown>('/api/pricing/rate-requests/operational-report',{method:'GET'})
  const result=unwrapApiResponse<OperationalReport>(response as never)
  if(!result||!Array.isArray(result.requests)||!Array.isArray(result.pendingSellerRates))throw new Error('Invalid operational report')
  return result
}

import type { StudioDataset, StudioQuery, StudioResult } from '../model/studioModel'
export const loadStudioCatalog=()=>fetchClient<StudioDataset[]>('/api/analytics/studio/datasets',{method:'GET'})
export const runStudioQuery=(query:StudioQuery)=>fetchClient<StudioResult>('/api/analytics/studio/query',{method:'POST',body:query})

import type { WorkspaceRevision, SharedDashboard, ShareAudienceKind, OperationsAudience } from '../model/dashboardModel'
export const loadHistory=()=>fetchClient<WorkspaceRevision[]>('/api/analytics/workspace/history',{method:'GET'})
export const loadRevision=(revision:number)=>fetchClient<Workspace>('/api/analytics/workspace/history/'+revision,{method:'GET'})
export const loadLibrary=()=>fetchClient<SharedDashboard[]>('/api/analytics/workspace/library',{method:'GET'})
export const publishTemplate=(dashboardId:string,audienceKind:ShareAudienceKind,audience:string,live=false)=>fetchClient<SharedDashboard>('/api/analytics/workspace/library',{method:'POST',body:{dashboardId,audienceKind,audience,live}})
export const revokeTemplate=(id:string)=>fetchClient<unknown>('/api/analytics/workspace/library/'+encodeURIComponent(id),{method:'DELETE'})

export const loadSharedDashboard=(id:string)=>fetchClient<SharedDashboard>('/api/analytics/workspace/library/'+encodeURIComponent(id),{method:'GET'})

export const loadOperationsAudiences=()=>fetchClient<OperationsAudience[]>('/api/analytics/workspace/audiences',{method:'GET'})
