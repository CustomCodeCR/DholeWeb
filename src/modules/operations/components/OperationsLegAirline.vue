<script setup lang="ts">
import { toastText, useToastStore } from '@/core/stores/toastStore'
import { normalizeToastError } from '@/core/api/toastError'
import { computed, ref } from 'vue'
import { DhButton } from '@/shared/components/atoms'
import { operationsApi, type OperationsItineraryAirline } from '../services/operationsApi'
import OperationsAirlineSelect from './OperationsAirlineSelect.vue'

const props = defineProps<{
  caseId: string; caseVersion: number; legId: string; legVersion?: number; stageId?: string
  airline?: OperationsItineraryAirline | null; canEdit?: boolean; disabled?: boolean
}>()
const emit = defineEmits<{ saved: [] }>()
const draft = ref<{ airlineId: string; caseVersion: number; legVersion: number } | null>(null)
const busy = ref(false)
const error = ref('')
const toast = useToastStore()
const stale = computed(() => draft.value &&
  (draft.value.caseVersion !== props.caseVersion || draft.value.legVersion !== props.legVersion))

function edit() {
  if (!props.legVersion) return
  error.value = ''
  draft.value = { airlineId: props.airline?.airlineId || '', caseVersion: props.caseVersion, legVersion: props.legVersion }
}

async function save() {
  if (!draft.value || stale.value || !props.stageId || !props.canEdit || props.disabled || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await operationsApi.updateLegAirline(props.caseId, props.legId, {
      expectedCaseVersion: draft.value.caseVersion, expectedLegVersion: draft.value.legVersion,
      airlineId: draft.value.airlineId || null, stageId: props.stageId,
    })
    draft.value = null
    toast.success(toastText('actions.itineraryAirlineSaved'))
    emit('saved')
  } catch (cause) {
    const title = toastText('actions.itineraryAirlineFailed')
    error.value = normalizeToastError(cause, title).message
    toast.backendError(cause, undefined, title)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="min-w-0 space-y-2">
    <template v-if="draft && canEdit">
      <OperationsAirlineSelect v-model="draft.airlineId"
        :saved-name="draft.airlineId === (airline?.airlineId || '') ? airline?.airline || undefined : undefined"
        :disabled="disabled || busy || Boolean(stale)" />
      <p v-if="stale || error" role="alert" class="text-sm text-[var(--dh-text-muted)]">
        {{ stale ? 'El itinerario cambió. Cancela y vuelve a editar el tramo.' : error }}
      </p>
      <div class="flex flex-wrap gap-2">
        <DhButton label="Cancelar" size="sm" variant="secondary" :disabled="busy" @click="draft = null" />
        <DhButton label="Guardar aerolínea" size="sm" :loading="busy"
          :disabled="disabled || Boolean(stale) || draft.airlineId === (airline?.airlineId || '')" @click="save" />
      </div>
    </template>
    <template v-else>
      <p class="text-sm">Aerolínea · {{ airline?.airline || 'Por confirmar' }}</p>
      <DhButton v-if="canEdit && stageId" label="Modificar aerolínea" size="sm" variant="secondary"
        :disabled="disabled || !legVersion" @click="edit" />
    </template>
  </div>
</template>
