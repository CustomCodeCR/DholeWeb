<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import { resolveRequestFclAllocation } from '@/modules/pricing/utils/requestEquipmentLabel'
import { DhBadge, DhButton } from '@/shared/components/atoms'
import { DhDataTable, type DhTableColumn } from '@/shared/components/molecules'
import {
  ArrowRight, Box, CalendarDays, ChevronDown, ClipboardList, Download,
  FileText, Flag, MapPin, MessageSquareText, Package, Paperclip, Route,
  Ruler, Truck, UserRound, Warehouse, Weight,
} from 'lucide-vue-next'

interface SalesDocument {
  id: string
  categoryLabel: string
  fileName: string
  sizeInBytes: number
}

interface SalesSnapshot {
  form: Record<string, unknown>
  context: Record<string, unknown>
  sellerContext: Record<string, unknown>
  pickupLocations: unknown[]
  documents: SalesDocument[]
  clientName: string
  executiveName: string
  originName: string
  destinationName: string
  poeName: string
  podName: string
  priority: string
}

type HandoffComparisonRow = {
  id: string; field: string; action: string; original: string; requested: string;
  difference?: string; reason?: string; context?: string; note?: string
}
const props = defineProps<{
  snapshot: SalesSnapshot
  equipmentLabel: string
  serviceLabels: string
  originLabel: string
  destinationLabel: string
  podLabel: string
  incotermLabel: string
  isLand: boolean
  title?: string
  subtitle?: string
  comparisonRows?: HandoffComparisonRow[]
  comparisonOnly?: boolean
  comparisonUnavailable?: string
  requestHeading?: string
  requestReference?: string
  requestDescription?: string
  requestBadge?: string
  sourceLabel?: string
  attachmentsKnown?: boolean
  contextNotice?: string
  requestNotes?: string
  comparisonDraft?: boolean
  workflowOnly?: boolean
  workflow?: {
    source: 'Ventas' | 'Operations'
    ownerName?: string
    warning?: string
    status?: 'Working' | 'RequestedFromProvider' | null
    canSetStatus: boolean
    canClaim?: boolean
    claiming?: boolean
    saving?: boolean
    detail?: string
  }
}>()
const comparisonColumns = computed<DhTableColumn<HandoffComparisonRow>[]>(() => [
  { key: 'field', label: 'Campo / rubro' },
  { key: 'action', label: 'Acción' },
  { key: 'original', label: 'Antes · QUO original' },
  { key: 'requested', label: 'Después · solicitado' },
  { key: 'difference', label: 'Diferencia' },
  { key: 'reason', label: 'Motivo' },
])
function comparisonVariant(action: string) {
  return action.toLowerCase() === 'agregar' ? 'success' : action.toLowerCase() === 'eliminar' ? 'danger' : 'warning'
}
const emit = defineEmits<{ download: [document: SalesDocument]; 'work-status': [status: 'Working' | 'RequestedFromProvider']; claim: [] }>()

const raw = (key: string): unknown =>
  props.snapshot.form[key] ?? props.snapshot.context[key] ?? props.snapshot.sellerContext[key]

function label(key: string): string {
  const value = raw(key)
  if (value === null || value === undefined || value === '') return 'No indicado'
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (Array.isArray(value)) return value.filter((item) => typeof item === 'string').join(', ') || 'No indicado'
  if (typeof value === 'object') return 'No indicado'
  return String(value)
}

function firstProvided(...values: Array<string | null | undefined>): string {
  return values.find((value) => value?.trim() && value !== 'No indicado') || 'No indicado'
}

const modality = computed(() => {
  const value = label('modality')
  if (value === 'Land') return 'Terrestre'
  if (value === 'Ocean' || value === 'Maritime') return 'Marítimo'
  if (value === 'Air') return 'Aéreo'
  return value
})

const hasMaritimePod = computed(() => !props.isLand && !['air', 'airconsol', 'aéreo', 'land', 'terrestre'].includes(String(raw('modality') ?? '').trim().toLowerCase()))

const clientType = computed(() => {
  // Respetar la clasificación elegida al solicitar la tarifa, sin asumir
  // un tipo por defecto ni deducirlo del nombre del cliente.
  const value = [
    'clientType', 'customerType', 'clientCategory', 'miamiCommercialPlan', 'commercialPlan',
  ].map((key) => raw(key)).find((item) => typeof item === 'string' && item.trim())
  if (typeof value !== 'string') return 'No indicado'
  const selected = value.trim()
  const labels: Record<string, string> = {
    A: 'Cliente A', B: 'Cliente B', C: 'Cliente C', D: 'Cliente D',
    'NVOCC-A': 'Cliente NVOCC-A', 'NVOCC-B': 'Cliente NVOCC-B',
    LITTLE: 'CARGAS LITTLE', FINALCLIENT: 'Cliente final', NVOCC: 'NVOCC',
  }
  return labels[selected.toUpperCase()] ?? selected
})

const shipment = computed(() => label('shipmentMode'))
const priorityText = computed(() => ({
  Red: 'Urgente', Yellow: 'Prioritario', Green: 'Regular',
} as Record<string, string>)[props.snapshot.priority] || props.snapshot.priority || 'No indicada')
const priorityClasses = computed(() => ({
  Red: 'border-red-500/40 bg-red-500/12 text-red-600 dark:text-red-300',
  Yellow: 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300',
  Green: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
} as Record<string, string>)[props.snapshot.priority] || 'border-[var(--dh-border)] text-[var(--dh-text-muted)]')

const fromName = computed(() => firstProvided(props.snapshot.originName, props.originLabel))
const toName = computed(() => firstProvided(props.snapshot.poeName, props.snapshot.destinationName, props.destinationLabel))
const finalDestinationName = computed(() => firstProvided(props.snapshot.podName, props.podLabel))
const readyDate = computed(() => firstProvided(label('cargoReadyDate'), label('loadDate')))
const remarks = computed(() => label('cargoObservations'))
const description = computed(() => label('cargoDescription'))
const notes = computed(() => firstProvided(label('notes'), label('comments')))
const portHandling = computed(() => {
  if (!hasMaritimePod.value && !props.isLand) return ''
  const selected = props.snapshot.sellerContext.portHandlingMode
  const value = typeof selected === 'string' && selected.trim() ? selected : raw('portHandlingMode')
  return value === 'Anticipado' || value === 'Redestino' ? value : ''
})
const selectedCargoOptions = computed(() => ([
  { key: 'dangerousCargo', name: 'Carga peligrosa' },
  { key: 'overweight', name: 'Sobrepeso' },
  { key: 'nonStackable', name: 'No estibable' },
  { key: 'emptyReturn', name: 'Retiro de vacío' },
  { key: 'electronicSeal', name: 'Marchamo electrónico' },
  { key: 'merchantHaulage', name: 'Merchant' },
  { key: 'carrierHaulage', name: 'Naviera' },
]).filter((option) => raw(option.key) === true
  && (hasMaritimePod.value || props.isLand || !['emptyReturn', 'electronicSeal', 'carrierHaulage'].includes(option.key))))

// Las líneas originales son la fuente para solicitudes LCL/LTL con múltiples bultos.
// Los totales persistidos evitan volver a calcular el volumen con solo la primera línea.
// Ventas puede declarar 3 piezas en una tarima: el número de bultos no es
// la cantidad de líneas ni debe multiplicar las dimensiones.
const sellerCargoLines = computed(() => {
  const context = props.snapshot.sellerContext
  const lines = Array.isArray(context.consolidatedCargoLines) ? context.consolidatedCargoLines : []
  const origin = [
    props.snapshot.originName, props.originLabel,
    props.snapshot.context.originCountryName, props.snapshot.context.originCountryCode,
  ].filter((value) => typeof value === 'string').join(' ')
  const legacyUsOrigin = /\b(miami|usa|united states|estados unidos)\b/i.test(origin)
  const storageUnit = context.cargoDimensionStorageUnit === 'in'
    || (!context.cargoDimensionStorageUnit && legacyUsOrigin) ? 2.54 : 1
  const numberOrZero = (value: unknown) => {
    const parsed = Number(value)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  }
  return lines.flatMap((candidate, index) => {
    if (candidate == null || typeof candidate !== 'object' || Array.isArray(candidate)) return []
    const line = candidate as Record<string, unknown>
    const quantity = Math.max(1, Math.trunc(numberOrZero(line.quantity)))
    const lengthCm = numberOrZero(line.length) * storageUnit
    const widthCm = numberOrZero(line.width) * storageUnit
    const heightCm = numberOrZero(line.height) * storageUnit
    const unitType = ['Pallet', 'Loose', 'Box', 'Other'].includes(String(line.unitType))
      ? String(line.unitType) : 'Legacy'
    const unitName = ({ Pallet: 'Tarima', Loose: 'Bulto suelto', Box: 'Caja',
      Other: 'Otra unidad', Legacy: 'Unidad sin clasificar (histórica)' } as Record<string, string>)[unitType]
    return [{
      key: index,
      description: String(line.description || 'Línea ' + (index + 1)),
      quantity, unitType, unitName, lengthCm, widthCm, heightCm,
      weightKg: numberOrZero(line.weightKg),
      stackable: line.isStackable !== false && heightCm < 177.8,
      physicalCbm: quantity * lengthCm * widthCm * heightCm / 1_000_000,
    }]
  })
})
const sellerPalletsLabel = computed(() => {
  if (!sellerCargoLines.value.length) return label('cargoPallets')
  if (sellerCargoLines.value.some((line) => line.unitType === 'Legacy')) {
    return label('cargoPallets') + ' (histórico, sin tipo de unidad por línea)'
  }
  return String(sellerCargoLines.value.reduce(
    (sum, line) => sum + (line.unitType === 'Pallet' ? line.quantity : 0), 0))
})
const sellerVolumeMismatch = computed(() => {
  if (!sellerCargoLines.value.length) return false
  const persisted = Number(props.snapshot.sellerContext.physicalVolumeCbm)
  if (!Number.isFinite(persisted) || persisted <= 0) return false
  const calculated = sellerCargoLines.value.reduce((sum, line) => sum + line.physicalCbm, 0)
  return Math.abs(calculated - persisted) > 0.02
})

const cargoVolume = computed(() => {
  if (!isConsolidated.value) return null
  const context = props.snapshot.sellerContext
  // Compatibilidad con solicitudes anteriores que no guardaban la unidad de volumen.
  const origin = [
    props.snapshot.originName,
    props.originLabel,
    props.snapshot.context.originCountryName,
    props.snapshot.context.originCountryCode,
  ].filter((value) => typeof value === 'string').join(' ')
  const legacyUsOrigin = /\b(miami|usa|united states|estados unidos)\b/i.test(origin)
  const unit = context.cargoVolumeUnit === 'CFT' || (!context.cargoVolumeUnit && legacyUsOrigin)
    ? 'CFT' : 'CBM'
  const factor = unit === 'CFT' ? 35.31466672148859 : 1
  const positive = (value: unknown): number => {
    const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : 0
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  }
  let physicalCbm = 0
  let billableCbm = 0
  if (sellerCargoLines.value.length) {
    for (const line of sellerCargoLines.value) {
      physicalCbm += line.physicalCbm
      billableCbm += line.quantity * line.lengthCm * line.widthCm
        * (line.stackable ? line.heightCm : Math.max(266, line.heightCm)) / 1_000_000
    }
  } else {
    // Solo para solicitudes antiguas sin líneas guardadas.
    const length = positive(raw('cargoLengthCm'))
    const width = positive(raw('cargoWidthCm'))
    const height = positive(raw('cargoHeightCm'))
    const quantity = Math.max(1, Math.trunc(positive(raw('cargoPallets'))))
    physicalCbm = quantity * length * width * height / 1_000_000
    billableCbm = physicalCbm
  }
  // Las líneas guardadas son la fuente; los totales históricos pueden estar desfasados.
  if (!sellerCargoLines.value.length) {
    physicalCbm = positive(context.physicalVolumeCbm) || physicalCbm
    billableCbm = positive(context.billableVolumeCbm) || billableCbm
  }
  const totalWeightKg = sellerCargoLines.value.length
    ? sellerCargoLines.value.reduce((sum, line) => sum + line.quantity * line.weightKg, 0)
    : positive(raw('cargoWeightKg'))
  const weightCbm = totalWeightKg / (shipmentMode.value === 'LTL' ? 330 : 500)
  const calculatedChargeable = Math.max(billableCbm, weightCbm) > 0 ? Math.max(1, billableCbm, weightCbm) : 0
  const chargeableCbm = sellerCargoLines.value.length ? calculatedChargeable
    : positive(context.chargeableVolumeCbm) || calculatedChargeable
  const format = (cbm: number) => cbm > 0
    ? (cbm * factor).toLocaleString('es-CR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' ' + unit
    : 'No indicado'
  return { physical: format(physicalCbm), chargeable: format(chargeableCbm) }
})
const shipmentMode = computed(() => shipment.value.trim().toUpperCase())
const isConsolidated = computed(() => ['LCL', 'LTL'].includes(shipmentMode.value))
const fclAllocation = computed(() => shipmentMode.value === 'FCL'
  ? resolveRequestFclAllocation(props.snapshot.context, props.snapshot.form)
  : [])
const equipment = computed(() =>
  isConsolidated.value ? 'Carga consolidada' : fclAllocation.value.length
    ? fclAllocation.value.map(row => `${row.quantity} × ${row.label}`).join(' + ')
    : firstProvided(props.equipmentLabel, label('equipmentType')),
)
const equipmentSize = computed(() => {
  if (fclAllocation.value.length) return fclAllocation.value.map(row => row.label).join(' / ')
  const candidates = [label('equipmentSize'), label('equipmentType'), props.equipmentLabel]
  if (props.isLand) {
    for (const candidate of candidates) {
      const match = String(candidate ?? '').match(/(?:^|[^\d])(?:1\s*[x×]\s*)?(24|26|48|53)(?:\s*(?:pies|ft|feet))?(?=\D|$)/i)
      if (match) return match[1] + ' pies'
    }
  }
  return firstProvided(...candidates)
})
const isExw = computed(() =>
  /^EXW(?:$|\W)/.test(firstProvided(label('incotermCode'), props.incotermLabel).toUpperCase().trim()),
)
const cargoCondition = computed(() => {
  const format = (value: unknown) => value === 'FiscalCargo' ? 'Carga fiscal'
    : value === 'NationalizedCargo' ? 'Carga nacionalizada' : ''
  const pickups = props.snapshot.pickupLocations.map((item) => {
    const point = item && typeof item === 'object' ? item as Record<string, unknown> : {}
    return format(point.cargoCondition)
  }).filter(Boolean)
  const conditions = [...new Set(pickups)]
  return conditions.length ? conditions.join(' / ') : format(raw('cargoCondition')) || 'No indicada'
})
const requestedServiceIds = computed(() => {
  const ids = props.snapshot.form.serviceIds ?? props.snapshot.context.serviceIds
  return Array.isArray(ids) ? [...new Set(ids.filter((id): id is string => typeof id === 'string' && Boolean(id.trim())))] : []
})
const catalogServiceNames = ref<string[]>([])
let serviceGeneration = 0
watch(requestedServiceIds, async ids => {
  const generation = ++serviceGeneration
  catalogServiceNames.value = []
  if (!ids.length) return
  try {
    const items = await CatalogItemsService.select({ catalogGroupSlug: 'pricing-services' })
    if (generation !== serviceGeneration) return
    catalogServiceNames.value = ids.flatMap(id => {
      const item = items.find(entry => entry.id.toLowerCase() === id.toLowerCase())
      return item ? [item.label || item.value || item.code || ''].filter(Boolean) : []
    })
  } catch { /* Keep the submitted names when the catalog is unavailable. */ }
}, { immediate: true })
const serviceList = computed(() => {
  const names = props.serviceLabels.split(',').map(v => v.trim()).filter(v => v && v !== 'No indicado')
  const contextNames = raw('serviceNames')
  const submitted = Array.isArray(contextNames) ? contextNames.filter((v): v is string => typeof v === 'string' && Boolean(v.trim())) : []
  return [...new Set(catalogServiceNames.value.length === requestedServiceIds.value.length && requestedServiceIds.value.length
    ? catalogServiceNames.value : [...names, ...submitted, ...catalogServiceNames.value])]
})
function inlandLocation(kind: 'pickup' | 'delivery') {
  const enabled = serviceList.value.some(name => kind === 'pickup'
    ? /transporte.*recole|recole.*transporte|pickup/i.test(name)
    : /transporte.*entrega|entrega.*transporte|delivery/i.test(name))
  if (!enabled) return null
  const saved = raw(kind === 'pickup' ? 'inlandPickupLocation' : 'inlandDeliveryLocation')
  if (!saved || typeof saved !== 'object') return null
  const location = saved as Record<string, unknown>
  const address = String(location.address ?? '').trim()
  if (!address) return null
  const latitude = typeof location.latitude === 'number' && Number.isFinite(location.latitude)
    ? location.latitude : null
  const longitude = typeof location.longitude === 'number' && Number.isFinite(location.longitude)
    ? location.longitude : null
  return {
    address,
    coordinates: latitude != null && longitude != null ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}` : '',
  }
}
const inlandPickup = computed(() => inlandLocation('pickup'))
const inlandDelivery = computed(() => inlandLocation('delivery'))
function inlandLocations(kind: 'pickup' | 'delivery') {
  const saved = raw(kind === 'pickup' ? 'inlandPickupLocations' : 'inlandDeliveryLocations')
  const rows = Array.isArray(saved) ? saved : []
  return rows.flatMap(item => {
    if (!item || typeof item !== 'object') return []
    const point = item as Record<string, unknown>
    const address = String(point.address ?? '').trim()
    if (!address) return []
    const condition = point.cargoCondition === 'FiscalCargo' ? 'Carga fiscal'
      : point.cargoCondition === 'NationalizedCargo' ? 'Carga nacionalizada' : 'Tipo de carga pendiente'
    const responsible = point.billingParty === 'Exporter' ? 'Exportador'
      : point.billingParty === 'Importer' ? 'Importador'
        : point.billingParty === 'Both' ? 'Ambos' : 'Según acuerdo comercial'
    return [{ address, condition, responsible }]
  })
}
const inlandPickups = computed(() => inlandLocations('pickup'))
const inlandDeliveries = computed(() => inlandLocations('delivery'))

// Las magnitudes del formulario se conservan normalizadas para los cálculos,
 // pero Ventas debe ver las unidades elegidas al registrar la solicitud.
const cargoWeightUnit = computed(() => {
  if (!isConsolidated.value) return 'kg'
  const saved = props.snapshot.sellerContext.cargoWeightInputUnit
    ?? props.snapshot.form.miamiWeightInputUnit
  return saved === 'lb' ? 'lb' : 'kg'
})
const cargoDimensionInputUnit = computed(() => {
  if (!isConsolidated.value) return 'cm'
  const saved = props.snapshot.sellerContext.cargoDimensionInputUnit
    ?? props.snapshot.form.miamiDimensionInputUnit
  return saved === 'mm' || saved === 'm' || saved === 'in' ? saved : 'cm'
})
function cargoNumericValue(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}
function cargoDisplayNumber(value: number): string {
  return value.toLocaleString('es-CR', { maximumFractionDigits: 4 })
}
const cargoWeight = computed(() => {
  const weightKg = isConsolidated.value && sellerCargoLines.value.length
    ? sellerCargoLines.value.reduce((sum, line) => sum + line.quantity * line.weightKg, 0)
    : cargoNumericValue(raw('cargoWeightKg'))
  if (weightKg === null) return 'No indicado'
  const value = cargoWeightUnit.value === 'lb' ? weightKg * 2.2046226218 : weightKg
  return cargoDisplayNumber(value) + ' ' + cargoWeightUnit.value
})
const measurements = computed(() => {
  const valuesCm = ['cargoLengthCm', 'cargoWidthCm', 'cargoHeightCm']
    .map((key) => cargoNumericValue(raw(key)))
  if (valuesCm.some((value) => value === null)) return 'No indicado'
  const unit = cargoDimensionInputUnit.value
  const convert = (cm: number) => unit === 'in' ? cm / 2.54
    : unit === 'm' ? cm / 100 : unit === 'mm' ? cm * 10 : cm
  return valuesCm.map((value) => cargoDisplayNumber(convert(value!))).join(' × ') + ' ' + unit
})
const pickupCards = computed(() => props.snapshot.pickupLocations.map((item, index) => {
  const point = item && typeof item === 'object' ? item as Record<string, unknown> : {}
  const condition = String(point.cargoCondition ?? '')
  const latitude = typeof point.latitude === 'number' && Number.isFinite(point.latitude) ? point.latitude : null
  const longitude = typeof point.longitude === 'number' && Number.isFinite(point.longitude) ? point.longitude : null
  return {
    index: index + 1,
    address: String(point.address || 'Punto de recolecta ' + (index + 1)),
    condition: condition === 'FiscalCargo' ? 'Carga fiscal'
      : condition === 'NationalizedCargo' ? 'Carga nacionalizada' : 'Condición no indicada',
    coordinates: latitude !== null && longitude !== null
      ? latitude.toFixed(5) + ', ' + longitude.toFixed(5) : '',
  }
}))

function fileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 ** 2).toFixed(1) + ' MB'
}
function fileKind(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  if (ext === 'pdf') return 'PDF'
  if (['xlsx', 'xls', 'xlsm', 'xlsb'].includes(ext)) return 'Excel'
  if (['docx', 'doc'].includes(ext)) return 'Word'
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return 'Imagen'
  return 'Archivo'
}
</script>

<template>
  <div class="space-y-4">
  <template v-if="workflow">
    <div v-if="workflow.ownerName && !workflow.warning" class="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-semibold">
      Solicitud reservada para {{ workflow.ownerName }}. Nadie más puede trabajar esta solicitud mientras esté activa.
    </div>
    <div v-if="workflow.warning" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 text-sm font-semibold">
      <span>{{ workflow.warning }}</span>
      <DhButton v-if="workflow.canClaim" variant="secondary" size="sm" :loading="workflow.claiming" label="Recuperar reserva" @click="emit('claim')" />
    </div>
    <section data-commercial-request-workflow class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--dh-border)] bg-[var(--dh-card)] px-4 py-3">
      <div class="min-w-0">
        <p class="text-sm font-black text-[var(--dh-text)]">Estado visible para {{ workflow.source }}</p>
        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">Cambie el estado conforme avanza la cotización. {{ workflow.detail }}</p>
      </div>
      <div role="group" aria-label="Estado de trabajo de la solicitud" class="flex flex-wrap items-center gap-2">
        <DhButton v-if="workflow.canSetStatus" size="sm" :variant="workflow.status === 'Working' ? 'primary' : 'secondary'" :aria-pressed="workflow.status === 'Working'" :disabled="workflow.saving" label="Trabajando" @click="emit('work-status', 'Working')" />
        <DhButton v-if="workflow.canSetStatus" size="sm" :variant="workflow.status === 'RequestedFromProvider' ? 'primary' : 'secondary'" :aria-pressed="workflow.status === 'RequestedFromProvider'" :disabled="workflow.saving" label="Solicitado a proveedor" @click="emit('work-status', 'RequestedFromProvider')" />
        <DhButton v-if="workflow.canClaim && !workflow.canSetStatus && !workflow.warning" size="sm" :loading="workflow.claiming" label="Tomar solicitud" @click="emit('claim')" />
        <span v-if="workflow.saving" role="status" class="text-xs text-[var(--dh-text-muted)]">Guardando…</span>
      </div>
    </section>
  </template>
  <section v-if="!workflowOnly && requestHeading" data-modification-request-header class="space-y-3 rounded-[26px] border border-[rgb(var(--dh-primary-rgb)/0.28)] bg-[var(--dh-card)] p-4 sm:p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-base font-black text-[var(--dh-text)]">{{ requestHeading }}</h2>
        <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ requestReference || 'Cotización original' }} · {{ comparisonRows?.length ? comparisonRows.length + ' diferencias solicitadas' : comparisonUnavailable ? 'Comparación pendiente' : '0 diferencias solicitadas' }}</p>
      </div>
      <DhBadge variant="warning">{{ requestBadge || 'Solicitud de modificación' }}</DhBadge>
    </div>
    <p v-if="requestDescription" class="text-xs text-[var(--dh-text-muted)]">{{ requestDescription }}</p>
    <p class="text-sm font-semibold text-[var(--dh-text)]">El detalle de cada cambio, con el antes y el después solicitado, aparece en el resumen de solo lectura a continuación.</p>
    <slot name="request-details" />
  </section>
  <details v-if="!workflowOnly" open data-sales-handoff-preview class="group rounded-[26px] border border-[rgb(var(--dh-primary-rgb)/0.24)] bg-[var(--dh-card)] shadow-[var(--dh-shadow)]">
    <summary class="flex cursor-pointer list-none items-center gap-3 px-4 py-4 marker:hidden sm:px-6 sm:py-5 [&::-webkit-details-marker]:hidden">
      <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--dh-primary-rgb)/0.12)] text-[var(--dh-primary)]">
        <ClipboardList class="h-5 w-5" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-base font-black text-[var(--dh-text)] sm:text-lg">{{ title || 'Información proporcionada por Ventas' }}</span>
        <span class="mt-1 block text-xs font-medium text-[var(--dh-text-muted)]">{{ subtitle || 'Resumen original de las pantallas 1–4 · consulta sin edición' }}</span>
      </span>
      <span class="hidden rounded-full border border-[var(--dh-border)] px-3 py-1 text-[11px] font-bold text-[var(--dh-text-muted)] md:inline-flex">Solo lectura</span>
      <ChevronDown class="h-4 w-4 shrink-0 text-[var(--dh-text-muted)] transition group-open:rotate-180" />
    </summary>

    <div class="space-y-4 border-t border-[var(--dh-border)] px-4 pb-5 pt-4 sm:px-6 sm:pb-6">
      <section v-if="comparisonRows !== undefined" class="space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 class="text-sm font-black">Antes y después de la solicitud</h3>
            <p class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ comparisonDraft ? 'La columna Después muestra los cambios actuales del borrador; todavía no se han enviado a Pricing.' : 'La columna Después muestra lo solicitado, no una revisión aprobada o guardada. Los valores sin evidencia no se inventan.' }}</p>
          </div>
          <DhBadge variant="neutral">{{ comparisonRows.length ? comparisonRows.length + ' cambios registrados' : comparisonUnavailable ? 'Comparación no disponible' : '0 cambios registrados' }}</DhBadge>
        </div>
        <DhDataTable v-if="comparisonRows.length" :columns="comparisonColumns" :rows="comparisonRows">
          <template #cell-field="{ row }">
            <p class="font-bold">{{ row.field }}</p>
            <p v-if="row.context" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ row.context }}</p>
          </template>
          <template #cell-action="{ row }"><DhBadge :variant="comparisonVariant(row.action)">{{ row.action }}</DhBadge></template>
          <template #cell-original="{ row }"><span class="whitespace-pre-wrap break-words text-[var(--dh-text-muted)]">{{ row.original || 'Sin valor registrado' }}</span></template>
          <template #cell-requested="{ row }">
            <strong class="whitespace-pre-wrap break-words text-[var(--dh-text)]">{{ row.requested || 'Sin valor registrado' }}</strong>
            <p v-if="row.note" class="mt-1 text-xs text-[var(--dh-text-muted)]">{{ row.note }}</p>
          </template>
          <template #cell-difference="{ row }">{{ row.difference || '—' }}</template>
          <template #cell-reason="{ row }"><span class="whitespace-pre-wrap break-words">{{ row.reason || '—' }}</span></template>
        </DhDataTable>
        <p v-else class="text-sm text-[var(--dh-text-muted)]">{{ comparisonUnavailable || 'No hay diferencias detalladas registradas en la solicitud.' }}</p>
      </section>
      <section v-if="requestNotes" class="rounded-xl border border-[var(--dh-border)] p-3">
        <h3 class="text-sm font-black">Observaciones y evidencia original</h3>
        <p class="mt-1 whitespace-pre-wrap break-words text-sm">{{ requestNotes }}</p>
      </section>
      <template v-if="!comparisonOnly">
      <p v-if="contextNotice" class="text-xs font-semibold text-[var(--dh-text-muted)]" role="status">{{ contextNotice }}</p>
      <div class="grid gap-4 xl:grid-cols-2 items-start">
        <section class="overflow-hidden rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-input)]/40">
          <div class="flex items-center gap-2 border-b border-[var(--dh-border)] px-4 py-3">
            <Box class="h-4 w-4 text-[var(--dh-primary)]" />
            <h3 class="text-sm font-black">01 · Modalidad y cliente</h3>
          </div>
          <dl class="grid gap-3 p-4 text-sm sm:grid-cols-2">
            <div><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Modalidad</dt><dd class="font-bold">{{ modality }}</dd></div>
            <div><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Tipo de embarque</dt><dd><span class="inline-flex rounded-lg border border-[var(--dh-border)] px-2 py-0.5 text-xs font-black">{{ shipment }}</span></dd></div>
            <div class="sm:col-span-2"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Cliente</dt><dd class="break-words font-bold">{{ snapshot.clientName || 'No indicado' }}</dd></div>
            <div><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Tipo de cliente</dt><dd class="font-bold">{{ clientType }}</dd></div>
            <div><dt class="mb-1 flex items-center gap-1 text-xs font-semibold text-[var(--dh-text-muted)]"><UserRound class="h-3.5 w-3.5" /> Ejecutivo</dt><dd class="font-bold">{{ snapshot.executiveName || 'No indicado' }}</dd></div>
            <div><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Prioridad</dt><dd><span class="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-black" :class="priorityClasses"><Flag class="h-3.5 w-3.5" />{{ priorityText }}</span></dd></div>
          </dl>
        </section>

        <section class="overflow-hidden rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-input)]/40">
          <div class="flex items-center gap-2 border-b border-[var(--dh-border)] px-4 py-3">
            <Truck class="h-4 w-4 text-[var(--dh-primary)]" />
            <h3 class="text-sm font-black">02 · Datos del embarque</h3>
          </div>
          <dl class="grid gap-3 p-4 text-sm sm:grid-cols-2">
            <div><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Tipo de carga</dt><dd class="font-bold">{{ shipment }}</dd></div>
            <div><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ isConsolidated ? 'Operación' : 'Equipo' }}</dt><dd class="font-bold">{{ equipment }}</dd></div>
            <div v-if="!isConsolidated"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ isLand ? 'Tamaño de furgón' : 'Tamaño de contenedor' }}</dt><dd class="font-bold">{{ equipmentSize }}</dd></div>
            <div v-if="!isConsolidated"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Cantidad</dt><dd class="font-bold">{{ fclAllocation.length ? fclAllocation.reduce((total, row) => total + row.quantity, 0) : label('equipmentQuantity') }}</dd></div>
            <div v-if="isExw" class="sm:col-span-2"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Condición aduanera de la carga</dt><dd class="font-bold text-[var(--dh-text)]">{{ cargoCondition }}</dd></div>
            <div class="sm:col-span-2"><dt class="mb-2 text-xs font-semibold text-[var(--dh-text-muted)]">Servicios solicitados</dt><dd class="flex flex-wrap gap-2"><span v-for="service in serviceList" :key="service" class="rounded-full border border-[rgb(var(--dh-primary-rgb)/0.2)] bg-[rgb(var(--dh-primary-rgb)/0.06)] px-3 py-1 text-xs font-bold">{{ service }}</span><span v-if="!serviceList.length" class="text-xs text-[var(--dh-text-muted)]">No indicados</span></dd></div>
          </dl>
        </section>

        <section class="overflow-hidden rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-input)]/40">
          <div class="flex items-center gap-2 border-b border-[var(--dh-border)] px-4 py-3">
            <Route class="h-4 w-4 text-[var(--dh-primary)]" />
            <h3 class="text-sm font-black">03 · Ruta e Incoterm</h3>
          </div>
          <div class="m-4 flex flex-col gap-3 sm:flex-row sm:items-start rounded-xl border border-[rgb(var(--dh-primary-rgb)/0.18)] bg-[rgb(var(--dh-primary-rgb)/0.04)] p-3">
            <div class="min-w-0 flex-1"><div class="mb-1 text-[10px] font-bold uppercase tracking-wide text-[var(--dh-text-muted)]">{{ isLand ? 'Origen' : 'Origen · POL' }}</div><p class="flex items-start gap-1 text-sm font-black"><MapPin class="mt-0.5 h-4 w-4 shrink-0 text-[var(--dh-primary)]" /><span>{{ fromName }}</span></p></div>
            <ArrowRight class="h-4 w-4 shrink-0 text-[var(--dh-primary)]" />
            <div class="min-w-0 flex-1"><div class="mb-1 text-[10px] font-bold uppercase tracking-wide text-[var(--dh-text-muted)]">{{ isLand ? 'Destino' : 'Entrada · POE' }}</div><p class="flex items-start gap-1 text-sm font-black"><MapPin class="mt-0.5 h-4 w-4 shrink-0 text-[var(--dh-primary)]" /><span>{{ toName }}</span></p></div>
            <template v-if="hasMaritimePod && finalDestinationName !== 'No indicado'"><ArrowRight class="h-4 w-4 shrink-0 self-center text-[var(--dh-primary)]" /><div class="min-w-0 flex-1"><div class="mb-1 text-[10px] font-bold uppercase tracking-wide text-[var(--dh-text-muted)]">Destino final · POD</div><p class="flex items-start gap-1 text-sm font-black"><MapPin class="mt-0.5 h-4 w-4 shrink-0 text-[var(--dh-primary)]" /><span>{{ finalDestinationName }}</span></p></div></template>
          </div>
          <dl class="grid gap-3 px-4 pb-4 text-sm sm:grid-cols-2">
            <div><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Incoterm</dt><dd class="font-bold">{{ incotermLabel || label('incotermCode') }}</dd></div>
            <div><dt class="mb-1 flex items-center gap-1 text-xs font-semibold text-[var(--dh-text-muted)]"><CalendarDays class="h-3.5 w-3.5" /> Carga lista</dt><dd class="font-bold">{{ readyDate }}</dd></div>
            <div><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Dirección de recolecta EXW / FCA</dt><dd class="break-words font-semibold">{{ label('pickupAddress') }}</dd></div>
            <div v-if="inlandPickups.length" class="sm:col-span-2"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Recolecciones ({{ inlandPickups.length }})</dt><dd v-for="(point, index) in inlandPickups" :key="index" class="break-words text-sm"><strong>{{ index + 1 }}.</strong> {{ point.address }} · {{ point.condition }} · {{ point.responsible }}</dd></div>
            <div v-if="inlandDeliveries.length" class="sm:col-span-2"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Entregas ({{ inlandDeliveries.length }})</dt><dd v-for="(point, index) in inlandDeliveries" :key="index" class="break-words text-sm"><strong>{{ index + 1 }}.</strong> {{ point.address }} · {{ point.condition }} · {{ point.responsible }}</dd></div>
            <div v-if="inlandPickup && !inlandPickups.length"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Transporte de recolección · Ubicación</dt><dd class="break-words font-semibold">{{ inlandPickup.address }}<span v-if="inlandPickup.coordinates" class="mt-1 block text-xs text-[var(--dh-text-muted)]">{{ inlandPickup.coordinates }}</span></dd></div>
            <div v-if="inlandDelivery && !inlandDeliveries.length"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Transporte de entrega · Ubicación</dt><dd class="break-words font-semibold">{{ inlandDelivery.address }}<span v-if="inlandDelivery.coordinates" class="mt-1 block text-xs text-[var(--dh-text-muted)]">{{ inlandDelivery.coordinates }}</span></dd></div>
            <div><dt class="mb-1 flex items-center gap-1 text-xs font-semibold text-[var(--dh-text-muted)]"><Warehouse class="h-3.5 w-3.5" /> Almacén / WHS</dt><dd class="font-semibold">{{ firstProvided(label('warehouseName'), label('warehouseLabel')) }}</dd></div>
            <div v-if="hasMaritimePod"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Destino final (POD)</dt><dd class="font-semibold">{{ firstProvided(snapshot.podName, podLabel) }}</dd></div>
            <div v-if="hasMaritimePod"><dt class="mb-1 text-xs font-semibold text-[var(--dh-text-muted)]">Muellaje</dt><dd class="font-semibold">{{ portHandling || 'No indicado' }}</dd></div>
          </dl>
        </section>

        <section class="overflow-hidden rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-input)]/40">
          <div class="flex items-center gap-2 border-b border-[var(--dh-border)] px-4 py-3">
            <MessageSquareText class="h-4 w-4 text-[var(--dh-primary)]" />
            <h3 class="text-sm font-black">04 · Carga y comentarios</h3>
          </div>
          <div class="space-y-3 p-4">
            <div class="rounded-xl border border-[rgb(var(--dh-primary-rgb)/0.24)] bg-[rgb(var(--dh-primary-rgb)/0.055)] p-3">
              <div class="mb-1 flex items-center gap-2 text-xs font-black text-[var(--dh-primary)]"><MessageSquareText class="h-3.5 w-3.5" /> {{ sourceLabel ? 'Observaciones de ' + sourceLabel : 'Observaciones del vendedor' }}</div>
              <p class="whitespace-pre-wrap break-words text-sm leading-relaxed">{{ remarks }}</p>
            </div>
            <p v-if="description !== 'No indicado'" class="text-sm"><span class="font-black">Descripción: </span>{{ description }}</p>
            <div class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3">
              <p class="mb-2 text-xs font-black text-[var(--dh-text)]">Opciones seleccionadas en Pantalla 4</p>
              <div v-if="portHandling || selectedCargoOptions.length" class="flex flex-wrap gap-2">
                <span v-if="portHandling" class="rounded-full border border-[rgb(var(--dh-primary-rgb)/0.28)] bg-[rgb(var(--dh-primary-rgb)/0.08)] px-3 py-1 text-xs font-bold text-[var(--dh-primary)]">{{ portHandling }}</span>
                <span v-for="option in selectedCargoOptions" :key="option.key" class="rounded-full border border-[var(--dh-border)] bg-[var(--dh-input)] px-3 py-1 text-xs font-semibold">{{ option.name }}</span>
              </div>
              <p v-else class="text-xs text-[var(--dh-text-muted)]">{{ contextNotice ? 'Sin opciones adicionales verificadas.' : 'Sin opciones adicionales seleccionadas.' }}</p>
            </div>
            <dl class="grid gap-3 rounded-xl border border-[var(--dh-border)] p-3 text-sm sm:grid-cols-2">
              <div><dt class="mb-1 flex items-center gap-1 text-xs text-[var(--dh-text-muted)]"><Package class="h-3.5 w-3.5" /> {{ isConsolidated ? (sellerCargoLines.length ? 'Unidades de carga' : 'Bultos registrados (histórico)') : 'Bultos declarados' }}</dt><dd class="font-bold">{{ isConsolidated && sellerCargoLines.length ? sellerCargoLines.reduce((total, line) => total + line.quantity, 0) : label('cargoPackages') }}</dd></div>
              <div><dt class="mb-1 text-xs text-[var(--dh-text-muted)]">Tarimas (embalaje)</dt><dd class="font-bold">{{ isConsolidated ? sellerPalletsLabel : label('cargoPallets') }}</dd></div>
              <template v-if="isConsolidated && cargoVolume">
                <div><dt class="mb-1 text-xs text-[var(--dh-text-muted)]">Volumen físico</dt><dd class="font-black text-[var(--dh-text)]">{{ cargoVolume.physical }}</dd></div>
                <div><dt class="mb-1 text-xs text-[var(--dh-text-muted)]">Volumen cobrable</dt><dd class="font-black text-[var(--dh-primary)]">{{ cargoVolume.chargeable }}</dd></div>
              </template>
              <div><dt class="mb-1 flex items-center gap-1 text-xs text-[var(--dh-text-muted)]"><Weight class="h-3.5 w-3.5" /> Peso</dt><dd class="font-bold">{{ cargoWeight }}</dd></div>
              <div><dt class="mb-1 flex items-center gap-1 text-xs text-[var(--dh-text-muted)]"><Ruler class="h-3.5 w-3.5" /> {{ isConsolidated ? 'Medidas de la primera línea (no total)' : 'Medidas' }}</dt><dd class="font-bold">{{ measurements }}</dd></div>
              <div><dt class="mb-1 text-xs text-[var(--dh-text-muted)]">Valor de la carga</dt><dd class="font-semibold">{{ label('cargoValue') }}</dd></div>
              <div><dt class="mb-1 text-xs text-[var(--dh-text-muted)]">CABYS</dt><dd class="font-semibold">{{ label('cabysCode') }}</dd></div>
              <div><dt class="mb-1 text-xs text-[var(--dh-text-muted)]">Peligrosa / sobrepeso</dt><dd class="font-semibold">{{ label('dangerousCargo') }} / {{ label('overweight') }}</dd></div>
              <div><dt class="mb-1 text-xs text-[var(--dh-text-muted)]">No estibable / almacenaje</dt><dd class="font-semibold">{{ label('nonStackable') }} / {{ label('storageDays') }} días</dd></div>
            </dl>
            <div v-if="isConsolidated" class="space-y-3 rounded-xl border border-[var(--dh-border)] p-3">
              <p class="text-xs font-bold text-[var(--dh-text-muted)]">Cada línea indica un tipo de unidad de carga y su cantidad. La cantidad multiplica las dimensiones y el peso por unidad. En solicitudes anteriores, confirme el peso con Ventas antes de cotizar.</p>
              <div v-if="sellerVolumeMismatch" class="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-semibold text-amber-700 dark:text-amber-300">
                La solicitud original tiene un volumen guardado distinto del calculado con sus líneas. Se muestra el cálculo de las líneas; confirme la carga antes de cotizar. No se modificó la solicitud histórica.
              </div>
              <div v-if="sellerCargoLines.length" class="grid gap-2">
                <article v-for="line in sellerCargoLines" :key="line.key" class="rounded-lg border border-[var(--dh-border)] bg-[var(--dh-card)] p-3">
                  <p class="text-sm font-bold">{{ line.description }} · {{ line.quantity }} × {{ line.unitName }}</p>
                  <p class="mt-1 text-xs text-[var(--dh-text-muted)]">
                    Dimensiones exteriores por embalaje: {{ cargoDisplayNumber(line.lengthCm) }} × {{ cargoDisplayNumber(line.widthCm) }} × {{ cargoDisplayNumber(line.heightCm) }} cm
                    · Peso: {{ cargoDisplayNumber(line.weightKg) }} kg × {{ line.quantity }} = {{ cargoDisplayNumber(line.weightKg * line.quantity) }} kg
                    · Volumen físico: {{ line.physicalCbm.toFixed(3) }} CBM
                  </p>
                </article>
              </div>
              <p v-else class="text-xs font-semibold text-amber-700 dark:text-amber-300">Solicitud antigua sin desglose guardado: las medidas generales no permiten identificar cada unidad de carga. Confirmar con {{ sourceLabel || 'Ventas' }}.</p>
            </div>
            <div v-if="notes !== 'No indicado' && notes !== remarks" class="rounded-xl border border-[var(--dh-border)] p-3 text-xs"><p class="mb-1 font-black">Notas adicionales</p><p class="whitespace-pre-wrap break-words leading-relaxed">{{ notes }}</p></div>
          </div>
        </section>
      </div>

      <div class="grid gap-4 xl:grid-cols-2">
        <section v-if="isExw" class="rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-input)]/40 p-4">
          <div class="mb-3 flex items-center gap-2"><MapPin class="h-4 w-4 text-[var(--dh-primary)]" /><h3 class="text-sm font-black">Puntos de recolecta</h3><span class="rounded-full bg-[var(--dh-card)] px-2 py-0.5 text-[11px] font-bold text-[var(--dh-text-muted)]">{{ pickupCards.length }}</span></div>
          <div v-if="pickupCards.length" class="grid gap-2 md:grid-cols-2">
            <div v-for="pickup in pickupCards" :key="pickup.index" class="min-w-0 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3">
              <div class="mb-2 flex items-center gap-2"><span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[rgb(var(--dh-primary-rgb)/0.12)] text-xs font-black text-[var(--dh-primary)]">{{ pickup.index }}</span><span class="min-w-0 break-words text-xs font-black">{{ pickup.address }}</span></div>
              <p class="text-[11px] font-bold text-[var(--dh-primary)]">{{ pickup.condition }}</p>
              <p v-if="pickup.coordinates" class="mt-1 text-[11px] text-[var(--dh-text-muted)]">Coordenadas: {{ pickup.coordinates }}</p>
            </div>
          </div>
          <p v-else class="text-xs text-[var(--dh-text-muted)]">No se indicaron puntos adicionales de recolecta.</p>
        </section>

        <section class="rounded-[20px] border border-[var(--dh-border)] bg-[var(--dh-input)]/40 p-4">
          <div class="mb-3 flex items-center gap-2"><Paperclip class="h-4 w-4 text-[var(--dh-primary)]" /><h3 class="text-sm font-black">Adjuntos originales de {{ sourceLabel || 'Ventas' }}</h3><span class="rounded-full bg-[var(--dh-card)] px-2 py-0.5 text-[11px] font-bold text-[var(--dh-text-muted)]">{{ snapshot.documents.length }}</span></div>
          <div v-if="snapshot.documents.length" class="space-y-2">
            <div v-for="document in snapshot.documents" :key="document.id" class="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-[var(--dh-border)] bg-[var(--dh-card)] p-3">
              <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[rgb(var(--dh-primary-rgb)/0.09)] text-[var(--dh-primary)]"><FileText class="h-5 w-5" /></span>
              <div class="min-w-0 flex-1"><p class="break-all text-xs font-black">{{ document.fileName }}</p><p class="mt-1 text-[11px] text-[var(--dh-text-muted)]">{{ document.categoryLabel }} · {{ fileKind(document.fileName) }}<span v-if="fileSize(document.sizeInBytes)"> · {{ fileSize(document.sizeInBytes) }}</span></p></div>
              <button type="button" class="inline-flex items-center gap-1.5 rounded-xl border border-[var(--dh-border)] px-3 py-2 text-xs font-black transition hover:border-[var(--dh-primary)] hover:text-[var(--dh-primary)]" :aria-label="'Descargar ' + document.fileName" @click="emit('download', document)"><Download class="h-4 w-4" />Descargar</button>
            </div>
          </div>
          <p v-else class="text-xs text-[var(--dh-text-muted)]">{{ attachmentsKnown === false ? 'Los adjuntos de esta solicitud no están disponibles en la evidencia recibida.' : (sourceLabel || 'Ventas') + ' no adjuntó documentos a esta solicitud.' }}</p>
        </section>
      </div>
      </template>
    </div>
  </details>
  </div>
</template>
