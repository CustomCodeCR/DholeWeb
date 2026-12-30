import { fetchClient } from '@/core/api/fetchConfig'
import { unwrapApiResponse } from '@/core/api/apiResponse'
import type { SignatureData } from './signatureRenderer'

export type SignatureRecord = SignatureData & {
  id: string
  revision: number
  templateVersion: string
  createdAtUtc: string
  updatedAtUtc: string | null
}
type SignatureWrite = SignatureData & { id: string; revision: number }
type SignaturePage = { items: SignatureRecord[]; totalCount: number }
const path = '/api/content/email-signatures'
export const SignatureService = {
  async list(search: string, page: number, size: number, signal?: AbortSignal): Promise<SignaturePage> {
    const params = new URLSearchParams({ search, offset: String((page - 1) * size), limit: String(size) })
    return unwrapApiResponse<SignaturePage>(await fetchClient<SignaturePage>(path + '?' + params, { method: 'GET', signal }))
  },
  async get(id: string): Promise<SignatureRecord> {
    return unwrapApiResponse<SignatureRecord>(await fetchClient<SignatureRecord>(path + '/' + encodeURIComponent(id), { method: 'GET' }))
  },
  async create(body: SignatureWrite): Promise<SignatureRecord> {
    return unwrapApiResponse<SignatureRecord>(await fetchClient<SignatureRecord>(path, { method: 'POST', body }))
  },
  async update(body: SignatureWrite): Promise<SignatureRecord> {
    return unwrapApiResponse<SignatureRecord>(await fetchClient<SignatureRecord>(path + '/' + encodeURIComponent(body.id), { method: 'PUT', body }))
  },
  async remove(id: string, revision: number) {
    await fetchClient<unknown>(path + '/' + encodeURIComponent(id) + '?revision=' + revision, { method: 'DELETE' })
  },
}
