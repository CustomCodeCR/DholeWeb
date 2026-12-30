<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Copy, Download, Plus, RefreshCw, Trash2 } from 'lucide-vue-next'
import { DhBadge, DhButton, DhInput, DhSelect } from '@/shared/components/atoms'
import { DhCard, DhDataTable, DhPagination, DhSearchInput, DhConfirmDialog, type DhTableColumn } from '@/shared/components/molecules'
import { DhModal } from '@/shared/components/organisms'
import { useLocale } from '@/core/stores/locale'
import { useAuthStore } from '@/core/stores/authStore'
import { ApiError } from '@/core/api/apiErrorHandler'
import { useToastStore } from '@/core/stores/toastStore'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { SignatureService, type SignatureRecord } from '@/modules/marketing/signatures/signatureService'
import { signaturePngMaxBytes } from '@/modules/marketing/signatures/signaturePng'
import type { SignatureData, SignatureResolution, createSignatureRenderer } from '@/modules/marketing/signatures/signatureRenderer'

const locale = useLocale()
const auth = useAuthStore()
const toast = useToastStore()
const tr = (es: string, en: string) => locale.locale === 'en' ? en : es
const canView = computed(() => auth.hasScope('dhole.content.signatures.view'))
const canDetail = computed(() => auth.hasScope('dhole.content.signatures.view-detail'))
const canSubscribe = computed(() => auth.hasScope('dhole.content.signatures.subscribe'))
const canCreate = computed(() => auth.hasScope('dhole.content.signatures.create'))
const canEdit = computed(() => auth.hasScope('dhole.content.signatures.edit'))
const canDelete = computed(() => auth.hasScope('dhole.content.signatures.delete'))
const rows = ref<SignatureRecord[]>([])
const total = ref(0), page = ref(1), pageSize = ref(25), search = ref('')
const listQuery = computed(() => ({ search: search.value.trim(), page: page.value, size: pageSize.value }))
let listRequest: { query: typeof listQuery.value; controller: AbortController } | undefined
const loading = ref(false), saving = ref(false), exporting = ref(false), detailLoading = ref(false)
const listError = ref(''), formError = ref('')
const open = ref(false), recordId = ref(''), revision = ref(0)
const pendingDelete = ref<SignatureRecord | null>(null)
const empty = (): SignatureData => ({ name: '', surname: '', job: '', email: '', phone: '', ext: '', alt: '' })
const form = ref<SignatureData>(empty())
const initial = ref('')
const dirty = computed(() => JSON.stringify(form.value) !== initial.value)
const editable = computed(() => revision.value ? canDetail.value && canEdit.value : canCreate.value)
const canvas = ref<HTMLCanvasElement | null>(null)
const resolution = ref<string | number>(4096)
const ready = ref(false), previewError = ref('')
const canPrepare = computed(() => open.value && canView.value && canDetail.value && revision.value > 0 && !dirty.value && ready.value && !saving.value)
const preparedPng = ref<Blob | null>(null)
const preparing = ref(false), exportError = ref('')
const pngSize = computed(() => new Intl.NumberFormat(locale.locale, {
  minimumFractionDigits: 3, maximumFractionDigits: 3,
}).format((preparedPng.value?.size ?? 0) / 1000))
const canExport = computed(() => canPrepare.value && !!preparedPng.value && !exporting.value)
const renderer = ref<Awaited<ReturnType<typeof createSignatureRenderer>> | null>(null)
let canvasSequence = 0, detailSequence = 0
const columns = computed<DhTableColumn<SignatureRecord>[]>(() => [
  { key: 'name', label: tr('Colaborador', 'Employee') },
  { key: 'job', label: tr('Puesto', 'Job title') },
  { key: 'email', label: tr('Correo', 'Email') },
  { key: 'phone', label: tr('Teléfono', 'Phone') },
  { key: 'actions', label: tr('Acciones', 'Actions') },
])
const fields = computed<Array<{key: keyof SignatureData; label: string; type: 'text' | 'email'}>>(() => [
  {key:'name',label:tr('Nombre(s) *','First name(s) *'),type:'text'},
  {key:'surname',label:tr('Apellido(s)','Last name(s)'),type:'text'},
  {key:'job',label:tr('Puesto','Job title'),type:'text'},
  {key:'email',label:tr('Correo electrónico','Email address'),type:'email'},
  {key:'phone',label:tr('Teléfono principal','Main phone'),type:'text'},
  {key:'ext',label:tr('Extensión','Extension'),type:'text'},
  {key:'alt',label:tr('Teléfono alternativo','Alternate phone'),type:'text'},
])
const resolutions = computed(() => [
  { value: 4096, label: tr('4096 px · Máxima calidad','4096 px · Highest quality') },
  { value: 2048, label: tr('2048 px · Correo','2048 px · Email') },
  { value: 1600, label: tr('1600 px · Compacto','1600 px · Compact') },
])
function toForm(row: SignatureRecord): SignatureData {
  return { name: row.name, surname: row.surname, job: row.job, email: row.email, phone: row.phone, ext: row.ext, alt: row.alt }
}
function signatureError(error: unknown, operation: 'list' | 'detail' | 'create' | 'update' | 'delete') {
  const status = error instanceof ApiError ? error.status : undefined
  if (status === 404 && (operation === 'list' || operation === 'create')) return tr('El servicio de firmas no tiene disponible la ruta solicitada (HTTP 404). Intenta actualizar más tarde.', 'The signature service route is unavailable (HTTP 404). Try refreshing later.')
  if (status === 409) return tr('La firma cambió en otra sesión. Actualiza el registro antes de guardar.', 'The signature changed in another session. Refresh the record before saving.')
  if (status === 401 || status === 403) return tr('No tienes autorización para esta operación.', 'You are not authorized for this operation.')
  if (status === undefined || status >= 500) return tr('No se pudo conectar con el servicio de firmas. Los cambios no se han confirmado.', 'Could not connect to the signature service. Changes have not been confirmed.')
  return tr('No se pudo completar la operación de firmas.', 'Could not complete the signature operation.')
}
async function load(invalidated = false) {
  if (!canView.value) return
  const query = listQuery.value
  if (!invalidated && listRequest?.query === query) return
  listRequest?.controller.abort()
  const controller = new AbortController()
  listRequest = { query, controller }
  loading.value = true; listError.value = ''
  try {
    const result = await SignatureService.list(query.search, query.page, query.size, controller.signal)
    if (controller.signal.aborted || query !== listQuery.value || !canView.value) return
    const lastPage = Math.max(1, Math.ceil(result.totalCount / query.size))
    if (query.page > lastPage) {
      page.value = lastPage
      return
    }
    rows.value = result.items; total.value = result.totalCount
  } catch (error) {
    if (controller.signal.aborted || query !== listQuery.value || !canView.value) return
    rows.value = []; total.value = 0
    listError.value = signatureError(error, 'list')
    toast.error(tr('Error al consultar firmas','Could not load signatures'), listError.value)
  } finally {
    if (listRequest?.controller === controller) {
      listRequest = undefined
      loading.value = false
    }
  }
}
watch(listQuery, () => void load())
async function start(row?: SignatureRecord) {
  if (saving.value || exporting.value || open.value || !canView.value || (row ? !canDetail.value : !canCreate.value)) return
  const sequence = ++detailSequence
  detailLoading.value = Boolean(row)
  try {
    const detail = row ? await SignatureService.get(row.id) : undefined
    if (sequence !== detailSequence || !canView.value || (row ? !canDetail.value : !canCreate.value)) return
    form.value = detail ? toForm(detail) : empty()
    initial.value = JSON.stringify(form.value)
    recordId.value = detail?.id ?? crypto.randomUUID()
    revision.value = detail?.revision ?? 0
    formError.value = ''
    open.value = true
  } catch (error) {
    if (sequence === detailSequence) toast.error(tr('No se pudo consultar la firma', 'Could not load signature'), signatureError(error, 'detail'))
  } finally {
    if (sequence === detailSequence) detailLoading.value = false
  }
}
const discard = ref(false)
function close() {
  if (saving.value || exporting.value) return
  if (dirty.value) { discard.value = true; return }
  open.value = false
}
function discardChanges() {
  discard.value = false
  open.value = false
}
function valid() {
  const f = form.value
  if (!f.name.trim()) { formError.value = tr('El nombre es obligatorio.', 'First name is required.'); return false }
  const limits: Record<keyof SignatureData, number> = { name:100,surname:100,job:100,email:120,phone:40,ext:12,alt:40 }
  if (Object.entries(f).some(([k,v]) => v.trim().length > limits[k as keyof SignatureData] || /[\x00-\x1f\x7f]/.test(v.trim()))) {
    formError.value = tr('Verifica la longitud de los campos.', 'Check field lengths.'); return false
  }
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+$/.test(f.email.trim())) {
    formError.value = tr('El correo no es válido.', 'Invalid email.'); return false
  }
  if (f.ext.trim() && (!f.phone.trim() || !/^\d+$/.test(f.ext.trim()))) {
    formError.value = tr('La extensión requiere teléfono principal y solo números.', 'Extension requires a primary phone and digits.'); return false
  }
  formError.value = ''; return true
}
async function save() {
  if (saving.value || !editable.value || !canView.value || !valid()) return
  saving.value = true
  try {
    const data = { ...form.value, id: recordId.value, revision: revision.value }
    const result = revision.value ? await SignatureService.update(data) : await SignatureService.create(data)
    if (canView.value && canDetail.value) {
      recordId.value = result.id; revision.value = result.revision
      form.value = toForm(result); initial.value = JSON.stringify(form.value)
    } else clearDetail()
    toast.success(tr('Firma guardada.', 'Signature saved.'))
    await load(true)
  } catch (error) {
    formError.value = signatureError(error, revision.value ? 'update' : 'create')
    toast.error(tr('No se guardó la firma','Signature not saved'), formError.value)
  } finally { saving.value = false }
}
async function deleteSignature() {
  const row = pendingDelete.value
  if (!row || !canView.value || !canDelete.value) return
  try {
    await SignatureService.remove(row.id, row.revision)
    pendingDelete.value = null
    toast.success(tr('Firma eliminada.', 'Signature deleted.'))
    await load(true)
  } catch (error) { toast.error(tr('No se eliminó la firma','Signature not deleted'), signatureError(error, 'delete')) }
}
watch(canvas, async (element) => {
  const sequence = ++canvasSequence
  renderer.value = null; ready.value = false; previewError.value = ''
  if (!element) return
  try {
    const { createSignatureRenderer } = await import('@/modules/marketing/signatures/signatureRenderer')
    const result = await createSignatureRenderer(element)
    if (sequence !== canvasSequence) return
    renderer.value = result; result.render(form.value); ready.value = true
  } catch {
    if (sequence === canvasSequence) previewError.value = tr('No se pudo cargar la plantilla.', 'Could not load the template.')
  }
}, { flush: 'post' })
watch(form, data => renderer.value?.render(data), { deep: true })
watch([canPrepare, renderer, resolution, initial, recordId, revision], async (_, __, onCleanup) => {
  preparedPng.value = null
  exportError.value = ''
  preparing.value = false
  const engine = renderer.value
  if (!engine || !canPrepare.value) return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  preparing.value = true
  try {
    const png = await engine.png({ ...form.value }, Number(resolution.value) as SignatureResolution, controller.signal)
    if (!controller.signal.aborted) preparedPng.value = png
  } catch {
    if (!controller.signal.aborted) exportError.value = tr('No se pudo preparar el PNG.', 'Could not prepare the PNG.')
  } finally {
    if (!controller.signal.aborted) preparing.value = false
  }
})
async function exportPng(copy: boolean) {
  const png = preparedPng.value
  if (!png || png.size > signaturePngMaxBytes || !canExport.value || !valid()) return
  const savedData = { ...form.value }
  exporting.value = true
  try {
    if (copy) {
      if (!navigator.clipboard || !window.ClipboardItem) throw new Error('Clipboard unavailable')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      toast.success(tr('Firma copiada.', 'Signature copied.'))
    } else {
      const { signatureFilename } = await import('@/modules/marketing/signatures/signatureRenderer')
      if (!canPrepare.value || preparedPng.value !== png) return
      const url = URL.createObjectURL(png)
      const a = document.createElement('a')
      a.href = url; a.download = signatureFilename(savedData); a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 3000)
    }
  } catch (error) { toast.backendError(error, tr('No se pudo exportar. Utiliza Descargar PNG.', 'Could not export. Use Download PNG.')) }
  finally { exporting.value = false }
}
function clearDetail() {
  ++detailSequence
  detailLoading.value = false
  open.value = false; discard.value = false
  form.value = empty(); initial.value = ''; recordId.value = ''; revision.value = 0; formError.value = ''
}
watch(canView, allowed => {
  if (!allowed) {
    listRequest?.controller.abort()
    listRequest = undefined
    rows.value = []; total.value = 0; loading.value = false; clearDetail(); pendingDelete.value = null
  }
  else void load()
})
watch(canDetail, allowed => { if (!allowed && (revision.value > 0 || detailLoading.value)) clearDetail() })
watch(canCreate, allowed => { if (!allowed && open.value && !revision.value) clearDetail() })
function reconcile() { if (!open.value) void load() }
useRealtimeListRefresh({ prefixes: ['/api/content/email-signatures'], refresh: () => canSubscribe.value ? load(true) : undefined })
onMounted(() => { void load(); window.addEventListener('online', reconcile); window.addEventListener('focus', reconcile) })
onBeforeUnmount(() => { listRequest?.controller.abort(); ++canvasSequence; ++detailSequence; window.removeEventListener('online', reconcile); window.removeEventListener('focus', reconcile) })
</script>

<template>
  <DhCard v-if="!canView" padding="md">
    {{ tr('No tienes permiso para consultar firmas.', 'You do not have permission to view signatures.') }}
  </DhCard>
  <div v-else class="space-y-4">
    <DhCard padding="sm" class="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div class="min-w-0 flex-1">
        <DhSearchInput :model-value="search" :placeholder="tr('Buscar por nombre, correo o puesto', 'Search name, email or title')" @update:model-value="value => { page = 1; search = value }" />
      </div>
      <DhButton :label="tr('Actualizar','Refresh')" :icon="RefreshCw" variant="secondary" :loading="loading" @click="load()" />
      <DhButton v-if="canCreate" :label="tr('Nueva firma','New signature')" :icon="Plus" @click="start()" />
    </DhCard>
    <p v-if="listError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ listError }}</p>
    <DhDataTable v-if="!listError" :columns="columns" :rows="rows" :loading="loading" :empty-text="tr('No hay firmas guardadas.', 'No saved signatures.')" @row-click="start">
      <template #cell-name="{ row }">{{ [row.name,row.surname].filter(Boolean).join(' ') }}</template>
      <template #cell-actions="{ row }">
        <div class="flex flex-wrap gap-2">
          <DhButton v-if="canDetail" :disabled="detailLoading" :label="canEdit ? tr('Editar','Edit') : tr('Ver','View')" size="sm" variant="secondary" @click="start(row)" />
          <DhButton v-if="canDelete" :label="tr('Eliminar','Delete')" :icon="Trash2" size="sm" variant="danger" @click="pendingDelete = row" />
        </div>
      </template>
    </DhDataTable>
    <DhPagination v-if="!listError" v-model:page="page" :page-size="pageSize" :total="total"
      :page-size-options="[10, 25, 50, 100]" :visible-count="loading ? 0 : rows.length"
      @update:page-size="value => { page = 1; pageSize = value }" />
  </div>
  <DhModal :open="open && canView && (revision ? canDetail : canCreate)" :title="revision ? tr('Firma del colaborador','Employee signature') : tr('Nueva firma','New signature')" size="xl" @close="close">
    <div class="grid gap-5 lg:grid-cols-2">
      <div class="space-y-3">
        <DhInput v-for="field in fields" :key="field.key" v-model="form[field.key]" :type="field.type" :label="field.label" :disabled="!editable || saving || exporting" />
        <p v-if="formError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ formError }}</p>
      </div>
      <DhCard padding="md" class="space-y-4">
        <h3 class="text-base font-black">{{ tr('Vista previa en vivo','Live preview') }}</h3>
        <canvas ref="canvas" class="block h-auto w-full" width="2048" height="689" role="img" :aria-label="tr('Vista previa de la firma','Signature preview')" />
        <p v-if="previewError" role="alert" class="text-sm text-[var(--dh-text-muted)]">{{ previewError }}</p>
        <DhSelect v-model="resolution" :options="resolutions" :label="tr('Resolución PNG','PNG resolution')" :disabled="exporting" />
        <DhBadge v-if="preparing || preparedPng || exportError" role="status" :variant="exportError ? 'danger' : 'neutral'">
          {{ exportError || (preparing ? tr('Optimizando PNG…', 'Optimizing PNG…') : tr('Peso final', 'Final size') + ' · ' + pngSize + ' KB') }}
        </DhBadge>
        <div class="flex flex-wrap gap-2">
          <DhButton :label="tr('Copiar imagen','Copy image')" :icon="Copy" variant="secondary" :disabled="!canExport" @click="exportPng(true)" />
          <DhButton :label="tr('Descargar PNG','Download PNG')" :icon="Download" :disabled="!canExport" @click="exportPng(false)" />
        </div>
      </DhCard>
    </div>
    <template #footer>
      <div class="flex flex-wrap justify-end gap-2">
        <DhButton :label="tr('Cerrar','Close')" variant="secondary" :disabled="saving || exporting" @click="close" />
        <DhButton v-if="editable" :label="tr('Guardar firma','Save signature')" :loading="saving" :disabled="exporting" @click="save" />
      </div>
    </template>
  </DhModal>
  <DhModal :open="!!pendingDelete && canDelete" :title="tr('Eliminar firma','Delete signature')" size="sm" @close="pendingDelete = null">
    <DhConfirmDialog :title="tr('Eliminar registro','Delete record')" :message="tr('La firma dejará de aparecer en el directorio.', 'The signature will no longer appear in the directory.')" danger :on-confirm="deleteSignature" :on-cancel="() => pendingDelete = null" />
  </DhModal>
  <DhModal priority :open="discard" :title="tr('Cambios sin guardar','Unsaved changes')" size="sm" @close="discard = false">
    <DhConfirmDialog :title="tr('Descartar cambios','Discard changes')" :message="tr('Los cambios no guardados se perderán.', 'Unsaved changes will be lost.')" danger :on-confirm="discardChanges" :on-cancel="() => discard = false" />
  </DhModal>
</template>
