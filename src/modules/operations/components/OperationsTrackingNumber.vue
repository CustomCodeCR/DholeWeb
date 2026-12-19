<script setup lang="ts">
import { ref } from 'vue'
import { Copy, Save, Trash2 } from 'lucide-vue-next'
import { DhButton, DhInput } from '@/shared/components/atoms'
import { DhCard } from '@/shared/components/molecules'

const props = defineProps<{ value: string; draft: string; editable: boolean; busy: boolean; dirty: boolean; conflict?: boolean; error: string }>()
const emit = defineEmits<{ 'update:draft': [value: string]; save: []; discard: [] }>()
const copyMessage = ref('')
async function copyTracking() {
  try {
    await navigator.clipboard.writeText(props.value)
    copyMessage.value = 'Número copiado.'
  } catch { copyMessage.value = 'No se pudo copiar. Selecciona y copia el número manualmente.' }
}
</script>

<template>
  <DhCard title="Número de tracking" padding="sm" data-idtra-tracking-number>
    <div class="space-y-2">
      <DhInput v-if="editable" :model-value="draft" label="Número de tracking (opcional)" :disabled="busy" @update:model-value="emit('update:draft', $event)" />
      <p v-else class="break-all text-sm font-semibold">{{ value || 'Sin número de tracking' }}</p>
      <div class="flex flex-wrap items-center gap-2">
        <DhButton v-if="value" size="sm" variant="secondary" :icon="Copy" label="Copiar" @click="copyTracking" />
        <template v-if="editable">
          <DhButton size="sm" variant="secondary" :icon="Trash2" label="Eliminar" :disabled="busy || !draft" @click="emit('update:draft', '')" />
          <DhButton size="sm" :icon="Save" label="Guardar" :loading="busy" :disabled="busy || !dirty || conflict" @click="emit('save')" />
          <DhButton v-if="dirty || conflict" size="sm" variant="ghost" label="Descartar cambios" :disabled="busy" @click="emit('discard')" />
        </template>
      </div>
      <p v-if="editable && dirty" role="status" class="text-xs text-[var(--dh-text-muted)]">Cambios sin guardar</p>
      <p v-if="editable && conflict" role="alert" class="text-sm">El número de tracking cambió en otra sesión. Descarta para actualizar.</p>
      <p v-if="editable && error" role="alert" class="text-sm text-red-500">{{ error }}</p>
      <p v-if="copyMessage" role="status" class="text-xs text-[var(--dh-text-muted)]">{{ copyMessage }}</p>
    </div>
  </DhCard>
</template>
