<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { DhSelect } from '@/shared/components/atoms'
import { usePricingCatalogs } from '@/modules/pricing/composables/usePricingCatalogs'
import { isSpecialMaritimeEquipment } from '@/modules/pricing/utils/specialMaritimeEquipment'
import { maritimeContainerDimensions, maritimeEquipmentForSize, maritimeKindCode, maritimeSizeCode } from '@/modules/pricing/utils/maritimeContainerCatalog'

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
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const catalogs = usePricingCatalogs()
const sizeId = ref('')
const kindId = ref('')
let pendingValue: string | undefined

const isLand = computed(() => props.transport === 'land')
const equipmentItems = computed(() =>
  isLand.value ? catalogs.landEquipmentSizes.value : catalogs.containerTypes.value,
)
const selectedEquipment = computed(() => catalogs.findById(equipmentItems.value, props.modelValue))
const allowed = (id: string) => id === props.modelValue || !props.excludedEquipmentIds.includes(id)
const conventional = computed(() => equipmentItems.value.filter(item => !isSpecialMaritimeEquipment(item) && maritimeContainerDimensions(item)))
const specialItems = computed(() => !isLand.value && props.allowSpecialEquipment
  ? equipmentItems.value.filter(item => isSpecialMaritimeEquipment(item) && allowed(item.id))
  : [])
const selectedSpecial = computed(() => specialItems.value.find(item => item.id === sizeId.value))
const sizes = computed(() => catalogs.containerSizes.value.map(item => ({
  value: item.id, label: item.name, size: maritimeSizeCode(item.code, item.value, item.slug, item.name),
})).filter(item => item.size && conventional.value.some(row => maritimeContainerDimensions(row)?.size === item.size)))
const hasDimensionCatalogs = computed(() => !isLand.value && sizes.value.length > 0)
const sizeOptions = computed(() => [
  ...sizes.value.map(({value, label}) => ({value, label})),
  ...specialItems.value.map(item => ({ value: item.id, label: item.name })),
])
const selectedSize = computed(() => sizes.value.find(item => item.value === sizeId.value)?.size ?? '')
const candidates = computed(() => maritimeEquipmentForSize(conventional.value, selectedSize.value))
function resolveKind(code: string) {
  const rows = candidates.value.filter(row => maritimeContainerDimensions(row)?.kindCode === code)
  // Keep an existing quote's UUID; never migrate it to a duplicate legacy row.
  const current = rows.find(row => row.id === props.modelValue)
  if (current) return current
  // A duplicate code in the compatibility catalog is the same commercial type.
  if (rows.some(row => props.excludedEquipmentIds.includes(row.id))) return undefined
  return rows[0]
}
const kindOptions = computed(() => {
  const codes = [...new Set(candidates.value.map(row => maritimeContainerDimensions(row)?.kindCode ?? '').filter(Boolean))]
  return codes.filter(code => resolveKind(code)).map(code => {
    const item = catalogs.containerKinds.value.find(kind => maritimeKindCode(kind.code, kind.value, kind.slug, kind.name) === code)
    return { label: item ? code + ' · ' + item.name : code, value: code }
  })
})
const legacyEquipmentOptions = computed(() => {
  const source = isLand.value ? catalogs.landEquipmentOptions.value : catalogs.containerOptions.value
  return source.filter(option => allowed(option.value) &&
    (isLand.value || Boolean(maritimeContainerDimensions(catalogs.findById(equipmentItems.value, option.value))) ||
      specialItems.value.some(item => item.id === option.value) || option.value === props.modelValue))
})
function updateEquipment(id: string) {
  if (id === props.modelValue) return
  pendingValue = id
  emit('update:modelValue', id)
}
function hydrateFromEquipment() {
  if (!props.modelValue) {
    sizeId.value = ''
    kindId.value = ''
    return
  }
  const special = specialItems.value.find(item => item.id === props.modelValue)
  const dimensions = maritimeContainerDimensions(selectedEquipment.value)
  sizeId.value = special?.id ?? sizes.value.find(item => item.size === dimensions?.size)?.value ?? ''
  kindId.value = special ? '' : dimensions?.kindCode ?? ''
}
function chooseSize(value: unknown) {
  sizeId.value = String(value ?? '')
  kindId.value = ''
  updateEquipment(selectedSpecial.value?.id ?? '')
}
function chooseKind(value: unknown) {
  kindId.value = String(value ?? '')
  updateEquipment(resolveKind(kindId.value)?.id ?? '')
}
watch(() => [props.modelValue, props.transport] as const, ([id], previous) => {
  if (previous && previous[1] === props.transport && pendingValue === id) {
    pendingValue = undefined
    return
  }
  pendingValue = undefined
  hydrateFromEquipment()
}, { immediate: true })
watch([equipmentItems, sizes, specialItems], () => {
  if (props.modelValue) hydrateFromEquipment()
  else if (sizeId.value && !sizeOptions.value.some(option => option.value === sizeId.value)) {
    sizeId.value = ''
    kindId.value = ''
  }
})
onMounted(() => { void catalogs.loadAll() })
</script>

<template>
  <div v-if="hasDimensionCatalogs" class="grid gap-3 sm:grid-cols-2">
    <DhSelect
      :model-value="sizeId"
      :disabled="disabled"
      :label="allowSpecialEquipment ? 'Tamaño / carga especial' : 'Tamaño'"
      :placeholder="allowSpecialEquipment ? '20, 40, 45, RoRo, Break Bulk...' : '20, 40, 45...'"
      :options="sizeOptions"
      :error="error && !sizeId ? error : undefined"
      @update:model-value="chooseSize"
    />
    <DhSelect
      v-if="!selectedSpecial"
      :model-value="kindId"
      :disabled="disabled || !selectedSize"
      label="Tipo"
      placeholder="DV, HC, TK, OT, FR..."
      :options="kindOptions"
      :error="error && sizeId ? error : undefined"
      @update:model-value="chooseKind"
    />
    <p v-if="selectedEquipment && props.showResolvedLabel" class="-mt-1 text-xs text-slate-500 sm:col-span-2">
      Equipo:
      <strong>{{ selectedEquipment.name }}</strong>
      <span v-if="selectedEquipment.code"> ({{ selectedEquipment.code }})</span>
    </p>
    <p v-if="error" class="-mt-1 text-xs font-semibold text-red-500 sm:col-span-2">{{ error }}</p>
  </div>
  <DhSelect
    v-else
    :model-value="modelValue"
    :disabled="disabled"
    :label="isLand ? 'Furgón' : 'Equipo marítimo'"
    :placeholder="isLand ? 'Seleccione furgón' : 'Seleccione equipo'"
    :options="legacyEquipmentOptions"
    :error="error"
    @update:model-value="updateEquipment(String($event ?? ''))"
  />
</template>
