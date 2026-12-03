// Protected Operations uploads are deliberately distinct from preview formats.
const documentMimes: Readonly<Record<string, string>> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp',
}
export const operationsDocumentAccept = Object.keys(documentMimes).join(',')
export const operationsDocumentFormatsLabel = 'PDF, Word (DOCX), Excel (XLSX), PNG, JPG, GIF o WebP'
export const operationsDocumentInvalidMessage = 'Formatos permitidos: ' + operationsDocumentFormatsLabel + '. No se admiten ejecutables, scripts, macros ni archivos comprimidos.'

export function normalizeOperationsDocumentFile(file: File): File | null {
  const dot = file.name.lastIndexOf('.')
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : ''
  const mime = Object.hasOwn(documentMimes, ext) ? documentMimes[ext] : undefined
  if (!mime || file.size <= 0) return null
  const supplied = file.type.trim().toLowerCase()
  if (supplied && supplied !== 'application/octet-stream' && supplied !== mime) return null
  // Some browsers omit the Office MIME. The server still checks the actual package.
  return supplied === mime ? file : new File([file], file.name, { type: mime, lastModified: file.lastModified })
}
