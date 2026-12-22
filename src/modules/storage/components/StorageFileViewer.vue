<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
} from 'lucide-vue-next'
import { StorageService, storagePreviewKind } from '@/core/services/storageService'
import type { StorageFileDescriptor } from '@/core/interfaces/storage'
import { DhButton } from '@/shared/components/atoms'
import { useToastStore } from '@/core/stores/toastStore'

const props = defineProps<StorageFileDescriptor & { operationsOwnerStageId?: string }>()
let disposed = false
const toastStore = useToastStore()
const loading = ref(true)
const zoom = ref(1)
const rotation = ref(0)
const imageFrame = ref<HTMLElement | null>(null)
function resetImageView() { zoom.value = 1; rotation.value = 0 }
async function fullscreenImage() { if (imageFrame.value?.requestFullscreen) await imageFrame.value.requestFullscreen().catch(() => {}) }
const objectUrl = ref<string | null>(null)
const textContent = ref('')
const errorMessage = ref<string | null>(null)
const renderedKind = ref<'image' | 'pdf' | 'text' | null>(null)
const kind = computed(() => renderedKind.value ?? storagePreviewKind(props))
const pdfPreviewUrl = computed(() =>
  kind.value === 'pdf' && objectUrl.value
    ? `${objectUrl.value}#toolbar=1&navpanes=0&view=FitH`
    : null,
)

function revokeObjectUrl() {
  if (!objectUrl.value) return
  URL.revokeObjectURL(objectUrl.value)
  objectUrl.value = null
}

function expectedMimeType() {
  if (kind.value === 'pdf') return 'application/pdf'

  if (kind.value === 'image') {
    const declared = props.contentType?.trim().toLowerCase()
    if (declared?.startsWith('image/')) return declared

    const extension = props.fileName.split('.').pop()?.toLowerCase()
    return (
      {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        webp: 'image/webp',
        bmp: 'image/bmp',
        tif: 'image/tiff',
        tiff: 'image/tiff',
        svg: 'image/svg+xml',
      } as Record<string, string>
    )[extension || '']
  }

  return undefined
}

function normalizePreviewBlob(blob: Blob) {
  const expected = expectedMimeType()
  if (!expected || blob.type.toLowerCase() === expected) return blob

  // Storage puede devolver application/octet-stream cuando el adjunto llegó desde correo.
  // Para PDF/imágenes el navegador necesita el MIME real para poder renderizar el blob URL.
  return new Blob([blob], { type: expected })
}

async function load() {
  loading.value = true
  errorMessage.value = null
  textContent.value = ''
  renderedKind.value = null
  revokeObjectUrl()

  try {
    const blob = props.operationsOwnerStageId
      ? await StorageService.getOperationsDocumentPreview(props.operationsOwnerStageId, props.id)
      : await StorageService.getContent(props.id)
    if (disposed) return
    if (blob.size === 0) {
      throw new Error('El archivo almacenado está vacío.')
    }

    if (props.operationsOwnerStageId) {
      const mime = blob.type.split(';')[0]?.toLowerCase()
      if (mime === 'text/plain') {
        renderedKind.value = 'text'
        textContent.value = await blob.text()
      } else if (mime === 'image/png') {
        renderedKind.value = 'image'
        objectUrl.value = URL.createObjectURL(blob)
      } else {
        errorMessage.value = 'Vista previa no disponible. Descargue el original.'
      }
      return
    }

    if (kind.value === 'image' || kind.value === 'pdf') {
      objectUrl.value = URL.createObjectURL(normalizePreviewBlob(blob))
      return
    }

    if (kind.value === 'text') {
      textContent.value = await blob.text()
      return
    }

    errorMessage.value = 'Este formato no tiene una vista previa disponible.'
  } catch (error) {
    errorMessage.value = props.operationsOwnerStageId
      ? 'Vista previa no disponible. Descargue el original.'
      : 'No se pudo cargar el contenido del archivo.'
    if (!props.operationsOwnerStageId) toastStore.backendError(error, errorMessage.value)
  } finally {
    loading.value = false
  }
}

const downloading = ref(false)
async function downloadCurrentFile() {
  if (downloading.value) return
  downloading.value = true
  try {
    if (props.operationsOwnerStageId)
      await StorageService.downloadOperationsDocument(props.operationsOwnerStageId, props.id, props.fileName)
    else await StorageService.downloadFile(props)
  } catch (error) {
    toastStore.backendError(error, 'No se pudo descargar el original.')
  } finally { downloading.value = false }
}

function openCurrentFile() {
  if (!objectUrl.value) return
  window.open(objectUrl.value, '_blank', 'noopener,noreferrer')
}

onMounted(load)
onBeforeUnmount(() => { disposed = true; revokeObjectUrl() })
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-3 rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-4">
      <ImageIcon v-if="kind === 'image'" class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
      <FileText v-else class="h-5 w-5 shrink-0 text-[var(--dh-primary)]" />
      <div class="min-w-0 flex-1">
        <p class="truncate font-black text-[var(--dh-text)]">{{ fileName }}</p>
        <p class="text-xs font-semibold text-[var(--dh-text-muted)]">
          {{ contentType || 'Tipo desconocido' }}
          <template v-if="sizeInBytes != null"> · {{ (sizeInBytes / 1024).toFixed(1) }} KB</template>
        </p>
      </div>

      <div v-if="!loading" class="flex items-center gap-2">
        <button
          v-if="objectUrl"
          type="button"
          class="inline-flex items-center gap-2 rounded-xl border border-[var(--dh-border)] px-3 py-2 text-xs font-black text-[var(--dh-text)] transition hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
          @click="openCurrentFile"
        >
          <ExternalLink class="h-4 w-4" />
          Abrir
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-xl bg-[var(--dh-primary)] px-3 py-2 text-xs font-black text-white transition hover:opacity-90"
          :disabled="downloading"
          @click="downloadCurrentFile"
        >
          <Download class="h-4 w-4" />
          Descargar
        </button>
      </div>
    </div>

    <div v-if="loading" class="flex min-h-[420px] items-center justify-center rounded-[24px] bg-black/[0.025] dark:bg-white/[0.04]">
      <LoaderCircle class="h-8 w-8 animate-spin text-[var(--dh-primary)]" />
    </div>

    <div v-else-if="errorMessage" class="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-[24px] border border-amber-500/20 bg-amber-500/10 p-8 text-center">
      <AlertTriangle class="h-8 w-8 text-amber-600" />
      <p class="font-black text-[var(--dh-text)]">{{ errorMessage }}</p>
    </div>

    <div v-else-if="kind === 'image' && objectUrl" ref="imageFrame" class="space-y-2 bg-[var(--dh-card)]">
      <div class="flex flex-wrap items-center gap-2">
        <DhButton size="sm" variant="secondary" label="Reducir" :disabled="zoom <= 0.5" @click="zoom = Math.max(0.5, zoom - 0.25)" />
        <DhButton size="sm" variant="secondary" label="Ampliar" :disabled="zoom >= 4" @click="zoom = Math.min(4, zoom + 0.25)" />
        <DhButton size="sm" variant="secondary" label="Rotar" @click="rotation = (rotation + 90) % 360" />
        <DhButton size="sm" variant="secondary" label="Restablecer" @click="resetImageView" />
        <DhButton size="sm" variant="secondary" label="Pantalla completa" @click="fullscreenImage" />
      </div>
      <div class="max-h-[72vh] overflow-auto p-2">
        <img :src="objectUrl" :alt="fileName" :style="{ transform: 'rotate(' + rotation + 'deg) scale(' + zoom + ')', transformOrigin: 'center' }" class="mx-auto max-h-[70vh] max-w-full rounded-[24px] object-contain shadow-[var(--dh-shadow-lg)]" />
      </div>
    </div>

    <iframe
      v-else-if="kind === 'pdf' && pdfPreviewUrl"
      :src="pdfPreviewUrl"
      :title="fileName"
      class="h-[72vh] w-full rounded-[24px] border border-[var(--dh-border)] bg-white"
    />

    <pre
      v-else-if="kind === 'text'"
      class="dh-scrollbar max-h-[72vh] overflow-auto whitespace-pre-wrap break-words rounded-[24px] border border-[var(--dh-border)] bg-black/[0.025] p-5 text-sm leading-6 text-[var(--dh-text-soft)] dark:bg-white/[0.04]"
    >{{ textContent }}</pre>
  </div>
</template>
