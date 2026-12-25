<script setup lang="ts">
import { DhButton, DhInput } from '@/shared/components/atoms'
import type { CargoMeasurementOverrides } from '@/shared/types/cargoMeasurements'

const model = defineModel<CargoMeasurementOverrides>({ required: true })
const props = defineProps<{
  automatic?: Partial<Record<keyof CargoMeasurementOverrides, number | null>>
  disabled?: boolean
}>()
const fields = [
  { key: 'physicalVolumeCbm', label: 'Volumen físico (CBM)' },
  { key: 'chargeableVolumeCbm', label: 'Volumen cobrable (CBM)' },
  { key: 'physicalWeightKg', label: 'Peso físico (kg)' },
  { key: 'chargeableWeightKg', label: 'Peso cobrable (kg)' },
] as const

function update(key: (typeof fields)[number]['key'], input: unknown) {
  const value = Number(input)
  if (input === '' || input == null) model.value = { ...model.value, [key]: null }
  else if (Number.isFinite(value) && value > 0 && value <= 1_000_000_000)
    model.value = { ...model.value, [key]: value }
}
</script>

<template>
  <fieldset class="min-w-0 space-y-3" :disabled="props.disabled">
    <legend class="mb-2 text-sm font-semibold">Medidas físicas y cobrables</legend>
    <div class="grid gap-3 sm:grid-cols-2">
      <div v-for="field in fields" :key="field.key" class="space-y-1">
        <DhInput
          type="number"
          min="0.000001"
          max="1000000000"
          step="any"
          :label="field.label"
          :model-value="model[field.key] ?? ''"
          :placeholder="
            automatic?.[field.key] != null ? String(automatic[field.key]) : 'Automático'
          "
          @update:model-value="update(field.key, $event)"
        />
        <DhButton
          v-if="model[field.key] != null"
          type="button"
          size="sm"
          variant="secondary"
          :label="'Restablecer cálculo de ' + field.label.toLowerCase()"
          @click="update(field.key, null)"
        />
        <p v-else class="text-xs text-[var(--dh-text-muted)]">Cálculo automático</p>
      </div>
    </div>
  </fieldset>
</template>
