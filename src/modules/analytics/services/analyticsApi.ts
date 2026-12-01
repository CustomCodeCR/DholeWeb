import { fetchClient } from '@/core/api/fetchConfig'
export interface AnalyticsStatus { service: string; version: string; datasetsEnabled: boolean }
export interface AnalyticsDataset { key: string; schemaVersion: number; nameEs: string; nameEn: string; fields: { key: string; nameEs: string; nameEn: string }[] }
export interface FormulaResult { status: string; value: string | null; unit: string | null; sampleData: boolean }
export const getAnalyticsStatus = () => fetchClient<AnalyticsStatus>('/api/analytics/status', { method: 'GET' })
export const getAnalyticsDatasets = () => fetchClient<AnalyticsDataset[]>('/api/analytics/datasets', { method: 'GET' })
export const previewAnalyticsFormula = (expression: string) => fetchClient<FormulaResult>('/api/analytics/preview/formula', { method: 'POST', body: { expression } })
