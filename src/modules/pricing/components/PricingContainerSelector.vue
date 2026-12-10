<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { DhSelect } from '@/shared/components/atoms'
import { usePricingCatalogs } from '@/modules/pricing/composables/usePricingCatalogs'
import { isSpecialMaritimeEquipment } from '@/modules/pricing/utils/specialMaritimeEquipment'

const props = withDefaults(
  defineProps<{
    modelValue: string
    transport?: 'maritime' | 'land'
    disabled?: boolean
    excludedEquipmentIds?: string[]
    error?: string
    showResolvedLabel?: boolean
    allowSpecialEquipment?: boolean
  }>(),
  {
    transport: 'maritime',
    disabled: false,
    excludedEquipmentIds: () => [],
    error: '',
    showResolvedLabel: true,
    allowSpecialEquipment: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const catalogs = usePricingCatalogs()
const sizeId = ref('')
const kindId = ref('')
let hydrating = false

const isLand = computed(() => props.transport === 'land')
const equipmentItems = computed(() =>
  isLand.value ? catalogs.landEquipmentSizes.value : catalogs.containerTypes.value,
)
const sizeItems = computed(() =>
  isLand.value ? catalogs.landEquipmentSizes.value : catalogs.containerSizes.value,
)
const kindItems = computed(() =>
  isLand.value ? catalogs.landEquipmentKinds.value : catalogs.containerKinds.value,
)

const hasDimensionCatalogs = computed(
  () =>
    !isLand.value &&
    sizeItems.value.length > 0 &&
    kindItems.value.length > 0 &&
    equipmentItems.value.length > 0,
)

const sizeOptions = computed(() =>
  isLand.value ? catalogs.landEquipmentSizeOptions.value : catalogs.containerSizeOptions.value,
)
const specialItems = computed(() => !isLand.value && props.allowSpecialEquipment
  ? equipmentItems.value.filter(item => isSpecialMaritimeEquipment(item) && (!props.excludedEquipmentIds.includes(item.id) || item.id === props.modelValue))
  : [])
const specialKind = computed(() => specialItems.value.find(item => item.id === kindId.value))
const specialKindOptions = computed(() => specialItems.value.map(item => ({ label: item.name, value: item.id })))

const kindOptions = computed(() => {
  const excluded = new Set(props.excludedEquipmentIds)
  const kinds = isLand.value
    ? catalogs.landEquipmentKindsForSize(sizeId.value)
    : catalogs.containerKindsForSize(sizeId.value)

  const regularOptions = kinds
    .filter((kind) => {
      const equipment = isLand.value
        ? catalogs.resolveLandEquipment(sizeId.value, kind.id)
        : catalogs.resolveContainerEquipment(sizeId.value, kind.id)
      if (!equipment) return false
      return equipment.id === props.modelValue || !excluded.has(equipment.id)
    })
    .map((item) => ({
      label: item.name,
      value: item.id,
    }))
  return [...regularOptions, ...specialKindOptions.value]
})

const legacyEquipmentOptions = computed(() => {
  const excluded = new Set(props.excludedEquipmentIds)
  const source = isLand.value ? catalogs.landEquipmentOptions.value : catalogs.containerOptions.value
  return source.filter(
    (option) => (option.value === props.modelValue || !excluded.has(option.value))
      && (!isSpecialMaritimeEquipment(catalogs.findById(equipmentItems.value, option.value)) || specialItems.value.some(item => item.id === option.value)),
  )
})

const selectedEquipment = computed(() => catalogs.findById(equipmentItems.value, props.modelValue))

function hydrateFromEquipment() {
  if (!hasDimensionCatalogs.value || !props.modelValue) {
    if (!props.modelValue) {
      sizeId.value = ''
      kindId.value = ''
    }
    return
  }

  const special = specialItems.value.find(item => item.id === props.modelValue)
  if (special) {
    hydrating = true
    sizeId.value = ''
    kindId.value = special.id
    hydrating = false
    return
  }

  const split = isLand.value
    ? catalogs.splitLandEquipment(props.modelValue)
    : catalogs.splitContainerEquipment(props.modelValue)
  hydrating = true
  sizeId.value = split.size?.id ?? ''
  kindId.value = split.kind?.id ?? ''
  hydrating = false
}

watch(
  () => [props.modelValue, props.transport],
  hydrateFromEquipment,
  { immediate: true },
)

watch(
  () => [sizeItems.value.length, kindItems.value.length, equipmentItems.value.length],
  hydrateFromEquipment,
)

watch([sizeId, () => props.excludedEquipmentIds], () => {
  if (hydrating) return
  if (sizeId.value && specialKind.value && props.modelValue === specialKind.value.id) {
    kindId.value = ''
    return
  }
  if (kindId.value && !kindOptions.value.some((option) => option.value === kindId.value)) {
    kindId.value = ''
  }
})

watch([sizeId, kindId], () => {
  if (hydrating || !hasDimensionCatalogs.value) return

  if (specialKind.value) {
    const id = specialKind.value.id
    sizeId.value = ''
    if (id !== props.modelValue) emit('update:modelValue', id)
    return
  }

  if (!sizeId.value || !kindId.value) {
    if (props.modelValue) emit('update:modelValue', '')
    return
  }

  const equipment = isLand.value
    ? catalogs.resolveLandEquipment(sizeId.value, kindId.value)
    : catalogs.resolveContainerEquipment(sizeId.value, kindId.value)
  if (!equipment) {
    if (props.modelValue) emit('update:modelValue', '')
    return
  }

  const excluded = new Set(props.excludedEquipmentIds)
  if (excluded.has(equipment.id) && equipment.id !== props.modelValue) {
    kindId.value = ''
    if (props.modelValue) emit('update:modelValue', '')
    return
  }

  if (equipment.id !== props.modelValue) emit('update:modelValue', equipment.id)
})

onMounted(() => {
  void catalogs.loadAll()
})
</script>

<template>
  <div v-if="hasDimensionCatalogs" class="grid gap-3 sm:grid-cols-2">
    <DhSelect
      v-model="sizeId"
      :disabled="disabled"
      label="Tamaño"
      :placeholder="isLand ? '48, 53...' : '20, 40, 45...'"
      :options="sizeOptions"
      :error="error && !sizeId ? error : undefined"
    />
    <DhSelect
      v-model="kindId"
      :disabled="disabled || (!sizeId && !specialKindOptions.length)"
      :label="isLand ? 'Tipo de equipo' : 'Tipo'"
      :placeholder="isLand ? 'Furgón seco, refrigerado...' : allowSpecialEquipment ? 'Dry Van, High Cube, RoRo, Break Bulk...' : 'Dry Van, High Cube...'"
      :options="kindOptions"
      :error="error && sizeId ? error : undefined"
    />
    <p v-if="selectedEquipment && props.showResolvedLabel" class="-mt-1 text-xs text-slate-500 sm:col-span-2">
      {{ isLand ? 'Equipo terrestre' : 'Equipo' }}:
      <strong>{{ selectedEquipment.name }}</strong>
      <span v-if="selectedEquipment.code"> ({{ selectedEquipment.code }})</span>
    </p>
    <p v-if="error" class="-mt-1 text-xs font-semibold text-red-500 sm:col-span-2">
      {{ error }}
    </p>
  </div>

  <DhSelect
    v-else
    :model-value="modelValue"
    :disabled="disabled"
    :label="isLand ? 'Furgón' : 'Tipo de contenedor'"
    :placeholder="isLand ? 'Seleccione furgón' : 'Seleccione contenedor'"
    :options="legacyEquipmentOptions"
    :error="error"
    @update:model-value="emit('update:modelValue', String($event ?? ''))"
  />
</template>
