import { callEndpoint } from '@/core/api/callEndpoint'
import { ApiError } from '@/core/api/apiErrorHandler'
import { STORAGE_SCOPES, OPERATIONS_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { fetchBlobClient } from '@/core/api/fetchBlobClient'
import { unwrapApiResponse, unwrapListResponse, unwrapPagedResponse } from '@/core/api/apiResponse'
import type { PagedResponse } from '@/core/api/apiResponse'
import { toQueryString } from '@/core/api/queryString'
import type {
  BrowseStorageFilesQuery,
  StorageFileDescriptor,
  StorageFileDto,
  StorageFileListItemDto,
  StoragePreviewKind,
  StorageProviderDto,
  StorageSummaryDto,
} from '@/core/interfaces/storage'
import type { Endpoint } from '@/core/composables/endpoints'
import { resolveGatewayBaseUrl } from '@/core/api/sameOriginGateway'

const gatewayBaseUrl = resolveGatewayBaseUrl(import.meta.env.VITE_API_URL as string | undefined)
const storageGatewayPath =
  ((import.meta.env.VITE_STORAGE_GATEWAY_PATH as string | undefined)?.trim() || '/api/storage')
    .replace(/^\/?/, '/')
    .replace(/\/$/, '')

export const STORAGE_BASE_URL = `${gatewayBaseUrl}${storageGatewayPath}`

const endpoints = {
  browse: { method: 'GET', path: '/api/v1/storage/files', baseUrl: STORAGE_BASE_URL },
  upload: { method: 'POST', path: '/api/v1/storage/files', baseUrl: STORAGE_BASE_URL },
  summary: { method: 'GET', path: '/api/v1/storage/files/summary', baseUrl: STORAGE_BASE_URL },
  get: { method: 'GET', path: '/api/v1/storage/files/{{fileId}}', baseUrl: STORAGE_BASE_URL },
  byEntity: { method: 'GET', path: '/api/v1/storage/files/by-entity', baseUrl: STORAGE_BASE_URL },
  delete: { method: 'DELETE', path: '/api/v1/storage/files/{{fileId}}', baseUrl: STORAGE_BASE_URL },
  providers: { method: 'GET', path: '/api/v1/storage/providers', baseUrl: STORAGE_BASE_URL },
} satisfies Record<string, Endpoint>

const downloadExtensions = new Set(['.xls', '.xlsx', '.xlsm', '.xlsb', '.doc', '.docx'])
const textExtensions = new Set(['.csv', '.txt', '.json', '.xml', '.html', '.htm', '.eml', '.log', '.md'])
const imageExtensions = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.tif', '.tiff', '.svg'])

function normalizedExtension(file: Pick<StorageFileDescriptor, 'fileName' | 'extension'>): string {
  if (file.extension?.trim()) {
    const value = file.extension.trim().toLowerCase()
    return value.startsWith('.') ? value : `.${value}`
  }

  const dot = file.fileName.lastIndexOf('.')
  return dot >= 0 ? file.fileName.slice(dot).toLowerCase() : ''
}

export function storagePreviewKind(file: StorageFileDescriptor): StoragePreviewKind {
  const contentType = file.contentType?.toLowerCase().trim() ?? ''
  const extension = normalizedExtension(file)

  if (downloadExtensions.has(extension)) return 'download'
  if (contentType.startsWith('image/') || imageExtensions.has(extension)) return 'image'
  if (contentType === 'application/pdf' || extension === '.pdf') return 'pdf'
  if (
    contentType.startsWith('text/') ||
    contentType.includes('json') ||
    contentType.includes('xml') ||
    contentType === 'message/rfc822' ||
    textExtensions.has(extension)
  ) {
    return 'text'
  }

  return 'unsupported'
}

export function parseStorageReference(reference?: string | null): string | null {
  if (!reference?.trim()) return null
  const value = reference.trim()
  const candidate = value.toLowerCase().startsWith('storage://') ? value.slice('storage://'.length) : value
  const normalized = candidate.replace(/^\/+|\/+$/g, '')
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalized)
    ? normalized
    : null
}

export interface UploadStorageFileInput {
  file: File
  sourceService: string
  entityType: string
  entityId: string
  providerId?: string | null
  metadataJson?: string | null
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName || 'archivo'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

// A logical upload has its own request identity, independent of the display name
// and bytes. Retain it only until Storage acknowledges the upload. Registration
// retries use the returned Storage ID, not a second upload.
const pendingProtectedUploads = new WeakMap<File, Map<string, string>>()

function assertProtectedDocumentScopes(scope: string, delegatedScope: string, method: 'GET' | 'POST', path: string): void {
  const auth = useAuthStore()
  if (!auth.hasRole('SuperAdmin') && (!auth.hasScope(scope) || !auth.hasScope(delegatedScope))) {
    throw new ApiError('No tiene permiso para esta acción documental.', path, method, 403, 'STORAGE_DOCUMENT_SCOPE_REQUIRED')
  }
}

function assertGeneralStorageScope(scope: string, method: 'GET' | 'POST', path: string): void {
  const auth = useAuthStore()
  if (!auth.hasRole('SuperAdmin') && !auth.hasScope(scope)) {
    throw new ApiError('No tiene permiso para esta acción de Storage.', path, method, 403, 'STORAGE_SCOPE_REQUIRED')
  }
}

export const StorageService = {
  async getFilesByEntity(sourceService: string, entityType: string, entityId: string): Promise<StorageFileDto[]> {
    const params = new URLSearchParams({ sourceService, entityType, entityId })
    const response = await callEndpoint<unknown>({
      ...endpoints.byEntity,
      path: endpoints.byEntity.path + '?' + params.toString(),
    })
    return unwrapListResponse<StorageFileDto>(response)
  },

  async browse(query?: BrowseStorageFilesQuery): Promise<PagedResponse<StorageFileListItemDto>> {
    const response = await callEndpoint<unknown>({
      ...endpoints.browse,
      path: endpoints.browse.path + (query ? toQueryString(query) : ''),
    })
    return unwrapPagedResponse<StorageFileListItemDto>(response)
  },

  async uploadFile(input: UploadStorageFileInput): Promise<StorageFileDto> {
    assertGeneralStorageScope(STORAGE_SCOPES.files.create, 'POST', endpoints.upload.path)
    const body = new FormData()
    body.append('file', input.file)
    body.append('sourceService', input.sourceService)
    body.append('entityType', input.entityType)
    body.append('entityId', input.entityId)
    if (input.providerId) body.append('providerId', input.providerId)
    if (input.metadataJson) body.append('metadataJson', input.metadataJson)

    const response = await callEndpoint<unknown>(endpoints.upload, { body, isFormData: true })
    return unwrapApiResponse<StorageFileDto>(response as never)
  },

  async getSummary(): Promise<StorageSummaryDto> {
    const response = await callEndpoint<unknown>(endpoints.summary)
    return unwrapApiResponse<StorageSummaryDto>(response as never)
  },

  async getFile(fileId: string): Promise<StorageFileDto> {
    const response = await callEndpoint<unknown>(endpoints.get, { params: { fileId } })
    return unwrapApiResponse<StorageFileDto>(response as never)
  },

  async getProviders(): Promise<StorageProviderDto[]> {
    const response = await callEndpoint<unknown>(endpoints.providers)
    return unwrapListResponse<StorageProviderDto>(response)
  },

  async deleteFile(fileId: string): Promise<void> {
    await callEndpoint<void>(endpoints.delete, { params: { fileId } })
  },

  async getContent(fileId: string): Promise<Blob> {
    assertGeneralStorageScope(STORAGE_SCOPES.files.download, 'GET', `/api/v1/storage/files/${encodeURIComponent(fileId)}/content`)
    return fetchBlobClient(
      `/api/v1/storage/files/${encodeURIComponent(fileId)}/content`,
      { method: 'GET' },
      STORAGE_BASE_URL,
    )
  },

  async downloadFile(file: StorageFileDescriptor): Promise<void> {
    downloadBlob(await this.getContent(file.id), file.fileName)
  },

  async uploadProtectedOperationsDocument(ownerId: string, file: File): Promise<{ id: string; fileName: string }> {
    const path = '/api/v1/storage/operations-documents/' + encodeURIComponent(ownerId) + '/files'
    assertProtectedDocumentScopes(STORAGE_SCOPES.operationsDocuments.create, OPERATIONS_SCOPES.granular.documentAccessCheckUpload, 'POST', path)
    let requests = pendingProtectedUploads.get(file)
    if (!requests) {
      requests = new Map<string, string>()
      pendingProtectedUploads.set(file, requests)
    }
    const ownerKey = ownerId.toLowerCase()
    const uploadId = requests.get(ownerKey) ?? crypto.randomUUID()
    requests.set(ownerKey, uploadId)
    const body = new FormData()
    body.append('file', file)
    body.append('uploadId', uploadId)
    const response = await callEndpoint<unknown>({
      method: 'POST', path, baseUrl: STORAGE_BASE_URL,
    }, { body, isFormData: true })
    const uploaded = unwrapApiResponse<{ id: string; fileName: string }>(response as never)
    if (!uploaded?.id) throw new Error('Storage did not acknowledge the protected upload.')
    if (requests.get(ownerKey) === uploadId) requests.delete(ownerKey)
    return uploaded
  },

  async getOperationsDocumentContent(stageId: string, fileId: string): Promise<Blob> {
    const path = `/api/v1/storage/operations-documents/${encodeURIComponent(stageId)}/files/${encodeURIComponent(fileId)}/content`
    assertProtectedDocumentScopes(STORAGE_SCOPES.operationsDocuments.download, OPERATIONS_SCOPES.granular.documentAccessCheckRead, 'GET', path)
    return fetchBlobClient(path, { method: 'GET' }, STORAGE_BASE_URL)
  },

  async getOperationsDocumentPreview(stageId: string, fileId: string): Promise<Blob> {
    const path = `/api/v1/storage/operations-documents/${encodeURIComponent(stageId)}/files/${encodeURIComponent(fileId)}/preview`
    assertProtectedDocumentScopes(STORAGE_SCOPES.operationsDocuments.download, OPERATIONS_SCOPES.granular.documentAccessCheckRead, 'GET', path)
    return fetchBlobClient(path, { method: 'GET' }, STORAGE_BASE_URL)
  },

  async downloadOperationsDocument(stageId: string, fileId: string, fileName: string): Promise<void> {
    downloadBlob(await this.getOperationsDocumentContent(stageId, fileId), fileName)
  },
}
