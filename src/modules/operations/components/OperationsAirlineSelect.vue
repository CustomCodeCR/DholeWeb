<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { DhSelect } from '@/shared/components/atoms'
import { useAuthStore } from '@/core/stores/authStore'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { SrmApi } from '@/modules/srm/services/srmApi'

const props = defineProps<{ modelValue?: string; savedName?: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const auth = useAuthStore()
const airlines = ref<Array<{ value: string; label: string }>>([])
const loading = ref(true)
const error = ref('')
let sequence = 0

const options = computed(() => {
  const items = [{ value: '', label: 'Por confirmar' }, ...airlines.value]
  if (props.modelValue && !items.some(item => item.value === props.modelValue))
    items.push({ value: props.modelValue, label: props.savedName || 'Aerolínea registrada' })
  return items
})

async function load() {
  const request = ++sequence
  loading.value = true
  error.value = ''
  try {
    const rows = await SrmApi.operationsAirlines()
    if (request !== sequence) return
    airlines.value = rows.map(row => ({ value: row.supplierId, label: row.supplierName }))
  } catch {
    if (request !== sequence) return
    airlines.value = []
    error.value = 'No se pudieron consultar las aerolíneas de SRM.'
  } finally {
    if (request === sequence) loading.value = false
  }
}

watch([() => auth.userId, () => auth.sessionId], () => {
  airlines.value = []
  void load()
}, { immediate: true, flush: 'sync' })
useRealtimeListRefresh({ prefixes: ['/api/config/srm', '/api/config/catalog-items'], refresh: load })
onScopeDispose(() => { ++sequence })
</script>

<template>
  <div class="min-w-0">
    <DhSelect label="Aerolínea" :model-value="modelValue || ''" :options="options" searchable
      :placeholder="loading ? 'Cargando aerolíneas…' : error ? 'Catálogo no disponible' : 'Por confirmar'"
      :error="error" :disabled="disabled || loading || Boolean(error)"
      @update:model-value="emit('update:modelValue', String($event))" />
    <p v-if="loading || (!error && !airlines.length)" role="status" class="mt-1 text-xs text-[var(--dh-text-muted)]">
      {{ loading ? 'Cargando aerolíneas…' : 'Sin aerolíneas activas registradas.' }}
    </p>
    <p v-if="!modelValue && savedName" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ savedName }}</p>
  </div>
</template>
