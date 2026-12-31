<script setup lang="ts">
import { useToastStore } from '@/core/stores/toastStore'
import { computed, ref, watch } from 'vue'
import { DhButton, DhSelect, DhTextarea } from '@/shared/components/atoms'
import CrmAddressLocationFields from './CrmAddressLocationFields.vue'
import { emptyAddressLocation } from '../model/crmAddressLocation'
import { MapPin, Plus, Pencil, RefreshCw, X } from 'lucide-vue-next'
import { crmError, crmPath, crmRequest, type CrmRow } from '../services/crmApi'
import CrmVisitMapPicker from './CrmVisitMapPicker.vue'
import { useCrmDraftAutosave } from '../utils/crmDraftAutosave'

type LocationModel = { address: string; latitude: number | null; longitude: number | null }
const toast = useToastStore()

const props = withDefaults(defineProps<{
  leadId: string; countryId?: string; canManage: boolean; converted?: boolean
}>(), { countryId: '', converted: false })
const emit = defineEmits<{ changed: [] }>()
const locations = ref<CrmRow[]>([])
const busy = ref(false)
const saving = ref(false)
const error = ref('')
const message = ref('')
const editingId = ref('')
const expectedVersion = ref(0)
const editorOpen = ref(false)
const addressType = ref('WORK')
const location = ref<LocationModel>({ address: '', latitude: null, longitude: null })
const geography = ref(emptyAddressLocation())
const reference = ref('')
const mapOpen = ref(false)
const addressText = computed(() => location.value.address.trim() || [geography.value.admin3Name, geography.value.admin2Name, geography.value.admin1Name].filter(Boolean).join(', '))
function updateManualAddress(address: string) {
  if (address !== location.value.address) location.value = { address, latitude: null, longitude: null }
}
function captureLeadLocation() { return { addressType: addressType.value, location: location.value, geography: geography.value, reference: reference.value } }
const locationAutosave = useCrmDraftAutosave({
  scope: () => 'lead-location:' + props.leadId + ':' + (editingId.value || 'new'),
  enabled: () => editorOpen.value,
  capture: captureLeadLocation,
  apply: (snapshot: ReturnType<typeof captureLeadLocation>) => {
    addressType.value = snapshot.addressType
    location.value = { ...snapshot.location }
    geography.value = snapshot.geography ? { ...emptyAddressLocation(), ...snapshot.geography } : { ...emptyAddressLocation(), countryId: props.countryId || '' }
    reference.value = snapshot.reference ?? ''
  },
})
let requestId = 0
const locationTypes = [
  { value: 'WORK', label: 'Oficina / trabajo' },
  { value: 'WAREHOUSE', label: 'Bodega' },
  { value: 'BILLING', label: 'Facturación' },
  { value: 'OTHER', label: 'Otra ubicación' },
]
function typeLabel(value: unknown) {
  return locationTypes.find(x => x.value === value)?.label || 'Otra ubicación'
}
async function loadLocations() {
  const request = ++requestId
  busy.value = true
  error.value = ''
  try {
    const response = await crmRequest<CrmRow[]>(crmPath('leads', props.leadId, 'addresses'))
    if (request === requestId) locations.value = Array.isArray(response) ? response : []
  } catch (cause) {
    if (request === requestId) {
      locations.value = []
      error.value = crmError(cause)
    }
  } finally {
    if (request === requestId) busy.value = false
  }
}
watch(() => props.leadId, () => {
  locations.value = []
  editorOpen.value = false
  void loadLocations()
}, { immediate: true })
function resetEditor() {
  locationAutosave.stop()
  editingId.value = ''
  expectedVersion.value = 0
  addressType.value = 'WORK'
  geography.value = { ...emptyAddressLocation(), countryId: props.countryId || '' }
  reference.value = ''
  mapOpen.value = false
  location.value = { address: '', latitude: null, longitude: null }
  editorOpen.value = false
}
function startCreation() {
  resetEditor()
  message.value = ''
  error.value = ''
  editorOpen.value = true
  locationAutosave.begin()
}
function startEditing(item: CrmRow) {
  locationAutosave.stop()
  editingId.value = String(item.id)
  expectedVersion.value = Number(item.rowVersion ?? 0)
  addressType.value = String(item.addressType ?? 'WORK')
  geography.value = {
    countryId: String(item.countryId ?? props.countryId ?? ''), countryCode: String(item.countryCode ?? ''),
    admin1Code: String(item.admin1Code ?? ''), admin1Name: String(item.admin1Name ?? ''),
    admin2Code: String(item.admin2Code ?? ''), admin2Name: String(item.admin2Name ?? ''),
    admin3Code: String(item.admin3Code ?? ''), admin3Name: String(item.admin3Name ?? ''), postalCode: String(item.postalCode ?? ''),
  }
  reference.value = String(item.location ?? '')
  mapOpen.value = false
  location.value = {
    address: String(item.addressText ?? ''),
    latitude: item.locationLatitude == null ? null : Number(item.locationLatitude),
    longitude: item.locationLongitude == null ? null : Number(item.locationLongitude),
  }
  error.value = ''
  message.value = ''
  editorOpen.value = true
  locationAutosave.begin()
}
async function save() {
  if (saving.value || !props.canManage || props.converted) return
  const address = addressText.value
  if (!address) {
    error.value = 'Indicá las señas, seleccioná una división administrativa o marcá un punto en el mapa.'
    return
  }
  saving.value = true
  error.value = ''
  message.value = ''
  try {
    const body = {
      addressType: addressType.value,
      addressText: address,
      ...geography.value,
      countryId: geography.value.countryId || null,
      location: reference.value || null,
      locationLatitude: location.value.latitude,
      locationLongitude: location.value.longitude,
    }
    if (editingId.value) {
      await crmRequest(crmPath('lead-addresses', editingId.value), 'PATCH', {
        ...body, expectedVersion: expectedVersion.value, updateGeography: true,
      })
    } else {
      await crmRequest(crmPath('leads', props.leadId, 'addresses'), 'POST', {
        ...body,
      })
    }
    locationAutosave.commit()
    resetEditor()
    message.value = 'La ubicación quedó registrada en el prospecto.'
    toast.success(message.value)
    await loadLocations()
    emit('changed')
  } catch (cause) {
    error.value = crmError(cause)
    toast.backendError(cause, 'No se pudo guardar la ubicación del prospecto')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="space-y-4 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-4 sm:p-5"
    data-crm-lead-locations>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 class="text-base font-extrabold">Ubicaciones del prospecto</h3>
        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">
          Registrá sus oficinas, bodegas o lugares de visita. Aparecerán como opciones en la agenda comercial.
        </p>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" class="visit-location-action" :disabled="busy" @click="loadLocations">
          <RefreshCw class="h-4 w-4" /> Actualizar
        </button>
        <button v-if="canManage && !converted" type="button" class="visit-location-action" @click="startCreation">
          <Plus class="h-4 w-4" /> Nueva ubicación
        </button>
      </div>
    </div>
    <p v-if="editorOpen && locationAutosave.status.value !== 'idle'" role="status" class="text-xs text-[var(--dh-text-muted)]">{{ locationAutosave.status.value === 'restored' ? 'Ubicación recuperada.' : locationAutosave.status.value === 'saved' ? 'Borrador de ubicación guardado.' : 'No se pudo guardar el borrador local.' }}</p>
    <p v-if="error" role="alert" class="text-sm text-amber-600">{{ error }}</p>
    <p v-if="message" role="status" class="text-sm text-emerald-600">{{ message }}</p>
    <p v-if="busy" role="status" class="text-sm text-[var(--dh-text-muted)]">Cargando ubicaciones…</p>
    <p v-else-if="!locations.length && !error" class="rounded-lg border border-dashed border-[var(--dh-border)] p-4 text-sm text-[var(--dh-text-muted)]">
      Todavía no hay ubicaciones registradas para este prospecto.
    </p>
    <div v-if="locations.length" class="grid gap-3 sm:grid-cols-2">
      <article v-for="item in locations" :key="String(item.id)"
        class="flex flex-col justify-between gap-3 rounded-lg border border-[var(--dh-border)] bg-[var(--dh-shell)] p-3">
        <div class="flex items-start gap-2">
          <MapPin class="mt-0.5 h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
          <div class="min-w-0">
            <p class="text-xs font-bold text-[var(--dh-text-muted)]">{{ typeLabel(item.addressType) }}</p>
            <p class="mt-1 break-words text-sm font-semibold">{{ item.addressText }}</p>
            <p v-if="item.countryCode || item.admin1Name" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ [item.admin3Name, item.admin2Name, item.admin1Name, item.countryCode].filter(Boolean).join(', ') }}<span v-if="item.postalCode"> · CP {{ item.postalCode }}</span></p>
          </div>
        </div>
        <button v-if="canManage && !converted" type="button" class="visit-location-action self-end"
          @click="startEditing(item)"><Pencil class="h-4 w-4" /> Editar</button>
      </article>
    </div>
    <form v-if="editorOpen && canManage && !converted"
      class="space-y-3 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-shell)] p-4"
      @submit.prevent="save">
      <div class="flex items-center justify-between gap-2">
        <h4 class="text-sm font-extrabold">{{ editingId ? 'Editar ubicación' : 'Nueva ubicación' }}</h4>
        <button type="button" aria-label="Cerrar edición" @click="resetEditor"><X class="h-4 w-4" /></button>
      </div>
      <DhSelect v-model="addressType" label="Tipo de ubicación" :options="locationTypes" />
      <CrmAddressLocationFields v-model="geography" />
      <DhTextarea :model-value="location.address" label="Dirección exacta / señas" :rows="3"
        @update:model-value="updateManualAddress" />
      <DhTextarea v-model="reference" label="Referencia adicional (opcional)" :rows="2" />
      <DhButton type="button" variant="secondary" :icon="MapPin" :label="mapOpen ? 'Ocultar mapa' : 'Seleccionar ubicación en el mapa (opcional)'"
        @click="mapOpen = !mapOpen" />
      <CrmVisitMapPicker v-model="location" v-if="mapOpen" />
      <div class="flex justify-end gap-2">
        <DhButton type="button" variant="secondary" label="Cancelar" @click="resetEditor" />
        <DhButton type="submit" :disabled="saving || !addressText" :label="saving ? 'Guardando…' : 'Guardar ubicación'" />
      </div>
    </form>
  </section>
</template>

<style scoped>
.visit-location-action { display:inline-flex;align-items:center;gap:.4rem;border:1px solid var(--dh-border);border-radius:.7rem;min-height:38px;padding:.55rem .7rem;font-size:.78rem;font-weight:700; }
.visit-location-action:hover:not(:disabled) { border-color:var(--dh-primary);color:var(--dh-primary); }
.visit-location-action:disabled { opacity:.55; }
</style>
