<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { BadgeDollarSign, Info, Save, Plus, Trash2 } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { DhButton, DhInput, DhSelect, DhTextarea } from '@/shared/components/atoms'
import { SRM_CONFIG_SCOPES } from '@/core/auth/scopes'
import { useAuthStore } from '@/core/stores/authStore'
import { SrmApi, type SrmPricingSupplierOption } from '@/modules/srm/services/srmApi'
import { useRealtimeListRefresh } from '@/core/realtime/useRealtimeListRefresh'
import { useDrawerStore } from '@/core/stores/drawerStore'
import { useToastStore } from '@/core/stores/toastStore'
import { PricingService } from '@/core/services/pricingService'
import { fetchClient } from '@/core/api/fetchConfig'
import type {
  ChargeBasis,
  CostDetailType,
  CostDto,
  CostOperationalCondition,
  CostType,
  CreateCostRequest,
  ShipmentMode,
} from '@/core/interfaces/pricing'
import { usePricingCatalogs } from '@/modules/pricing/composables/usePricingCatalogs'
import PricingMultiSelect from './PricingMultiSelect.vue'
import { formatMoney } from '@/modules/pricing/utils/pricingFormat'
import { readCostPricingRules, validateCostPricingRules, type CostPricingRule, type CostRuleDimension } from '@/modules/pricing/utils/pricingCostRules'

type CostShipmentMode = ShipmentMode | 'Any'

function initialShipmentModes(cost?: CostDto): CostShipmentMode[] {
  const configured = cost?.shipmentModes?.filter(
    (mode): mode is ShipmentMode => Boolean(mode),
  ) ?? []

  if (configured.length > 0) return [...new Set(configured)]
  if (cost?.shipmentMode) return [cost.shipmentMode]
  return ['Any']
}

type CostRouteScope =
  | ''
  | 'Any'
  | 'Pol'
  | 'Poe'
  | 'Pod'
  | 'PolPoe'
  | 'PoePod'
  | 'PodPol'
  | 'PolPoePod'

function initialRouteScope(cost?: CostDto): CostRouteScope {
  const roles = [
    cost?.polId ? 'Pol' : '',
    cost?.poeId ? 'Poe' : '',
    cost?.podId ? 'Pod' : '',
  ].filter(Boolean)
  if (roles.length === 3) return 'PolPoePod'
  if (roles.includes('Pol') && roles.includes('Poe')) return 'PolPoe'
  if (roles.includes('Poe') && roles.includes('Pod')) return 'PoePod'
  if (roles.includes('Pod') && roles.includes('Pol')) return 'PodPol'
  if (roles.length === 1) return roles[0] as CostRouteScope
  if (cost?.portId) return (cost.portRole ?? 'Any') as CostRouteScope
  return ''
}

const props = defineProps<{ cost?: CostDto; onSaved?: () => void | Promise<void> }>()
const { locale, t } = useI18n()
const drawerStore = useDrawerStore()
const toastStore = useToastStore()
// Cost editor needs current Config rows on every mount, including the compiled multi-port form.
const catalogs = usePricingCatalogs(true)
type CostPayee = { supplierId: string | null; supplierName: string | null;
  supplierCode: string | null; supplierType: string | null }
const auth = useAuthStore()
const canSelectPayee = computed(() => auth.isAuthenticated && auth.hasScope(SRM_CONFIG_SCOPES.pricingSuppliersView))
const suppliers = ref<SrmPricingSupplierOption[]>([])
let supplierLoadToken = 0
let payeeLoadToken = 0
const supplierLoadError = ref('')
const payeeLoadError = ref('')
const payeeLoading = ref(Boolean(props.cost))
const payeeSupplierId = ref('')
const existingPayee = ref<CostPayee | null>(null)
let persistedCostId = props.cost?.id ?? ''
const payeeOptions = computed(() => [
  { value: '', label: 'Sin proveedor asignado' },
  // SRM suppliers are no longer assigned shipment modes; any active supplier can be paid.
  ...suppliers.value.filter(row => row.isActive)
    .map(row => ({ value: row.id, label: row.name })),
  ...(existingPayee.value?.supplierId &&
     !suppliers.value.some(row => row.id === existingPayee.value?.supplierId)
    ? [{ value: existingPayee.value.supplierId,
      label: existingPayee.value.supplierName || 'Proveedor histórico' }] : []),
])
const selectedPayee = computed(() => suppliers.value.find(row => row.id === payeeSupplierId.value))
async function loadSupplierOptions() {
  const token = ++supplierLoadToken
  const actor = auth.userId, session = auth.sessionId
  const current = () => token === supplierLoadToken && actor === auth.userId && session === auth.sessionId && canSelectPayee.value
  if (!canSelectPayee.value) { suppliers.value = []; supplierLoadError.value = ''; return }
  try {
    const rows = await SrmApi.pricingSuppliers()
    if (!current()) return
    suppliers.value = rows
    supplierLoadError.value = ''
  } catch {
    if (current()) { suppliers.value = []; supplierLoadError.value = 'No se pudo consultar la lista de proveedores de SRM.' }
  }
}
async function loadSrmPayee() {
  const token = ++payeeLoadToken
  const actor = auth.userId, session = auth.sessionId
  const current = () => token === payeeLoadToken && actor === auth.userId && session === auth.sessionId
  if (!props.cost) { payeeLoading.value = false; return }
  try {
    const stored = await fetchClient<CostPayee>(
      '/api/pricing/costs/' + encodeURIComponent(props.cost.id) + '/payee', { method: 'GET' })
    if (!current()) return
    existingPayee.value = stored
    payeeSupplierId.value = stored?.supplierId || ''
  } catch {
    if (current()) payeeLoadError.value = 'No se pudo consultar el proveedor de pago actual; recargá el costo antes de guardarlo.'
  } finally {
    if (current()) payeeLoading.value = false
  }
}


function initialChargeBasis(cost?: CostDto): ChargeBasis {
  if (!cost) return 'PerShipment'

  // Compatibility for costs created before chargeBasis existed. The old
  // isAccountant=true flag meant that the value was applied per equipment unit.
  if (cost.isAccountant && cost.chargeBasis === 'PerShipment') {
    const modes = initialShipmentModes(cost).filter(
      (mode): mode is ShipmentMode => mode !== 'Any',
    )
    return modes.length === 1 && modes[0] === 'Ftl' ? 'PerTruck' : 'PerContainer'
  }

  return cost.chargeBasis ?? 'PerShipment'
}

type RuleFormRow = {
  minValue: string
  maxValue: string
  containerTypeId: string
  calculationMode: 'Flat' | 'PerKg' | 'PerExtraDay'
  includedStorageDays: string
  costAmount: string
  saleAmount: string
}
const configuredPricingRules = readCostPricingRules(props.cost?.pricingRulesJson)

const form = reactive({
  name: props.cost?.name ?? '',
  costType: (props.cost?.costType ?? 'Fixed') as CostType,
  costDetailType: (props.cost?.costDetailType ?? 'DestinationCharge') as CostDetailType,
  shipmentModes: initialShipmentModes(props.cost),
  chargeBasis: initialChargeBasis(props.cost),
  minimumCostAmount: String(props.cost?.minimumCostAmount ?? ''),
  minimumSaleAmount: String(props.cost?.minimumSaleAmount ?? ''),
  kgPerCbm: String(props.cost?.kgPerCbm ?? ''),
  pricingDimension: (configuredPricingRules[0]?.dimension ?? '') as CostRuleDimension | '',
  pricingRows: configuredPricingRules.map((rule): RuleFormRow => ({
    minValue: String(rule.minValue ?? ''),
    maxValue: String(rule.maxValue ?? ''),
    containerTypeId: rule.containerTypeId ?? '',
    calculationMode: rule.calculationMode ?? 'Flat',
    includedStorageDays: String(rule.includedStorageDays ?? ''),
    costAmount: String(rule.costAmount),
    saleAmount: String(rule.saleAmount),
  })),
  associationType: (props.cost?.agentId ? 'Agent' : props.cost?.carrierId ? 'Carrier' : 'None') as
    | 'None'
    | 'Agent'
    | 'Carrier',
  carrierId: props.cost?.carrierId ?? '',
  agentId: props.cost?.agentId ?? '',
  routeScope: initialRouteScope(props.cost),
  portId: props.cost?.portId ?? '',
  polId: props.cost?.polId ?? (props.cost?.portRole === 'Pol' ? (props.cost?.portId ?? '') : ''),
  poeId: props.cost?.poeId ?? (props.cost?.portRole === 'Poe' ? (props.cost?.portId ?? '') : ''),
  podId: props.cost?.podId ?? (props.cost?.portRole === 'Pod' ? (props.cost?.portId ?? '') : ''),
  incotermIds: props.cost?.incoterms?.map((item) => item.id) ?? [],
  serviceIds: props.cost?.services?.map((item) => item.id) ?? [],
  operationalConditionIds: [...(props.cost?.operationalConditions ?? [])] as CostOperationalCondition[],
  currencyId: props.cost?.currencyId ?? '',
  costAmount: String(props.cost?.costAmount ?? ''),
  saleAmount: String(props.cost?.saleAmount ?? ''),
  isAccountant: props.cost?.isAccountant ?? false,
  notes: props.cost?.notes ?? '',
  saving: false,
  submitted: false,
})

const isAgentCost = computed(() => form.associationType === 'Agent')
const isAgentSaleDisabled = computed(() => form.costDetailType === 'AgentCharge')
const isCarrierCost = computed(() => form.associationType === 'Carrier')
const isEquipmentBasis = computed(
  () => form.chargeBasis === 'PerContainer' || form.chargeBasis === 'PerTruck',
)
const shipmentModeSelection = computed<string[]>({
  get: () => form.shipmentModes,
  set: (value) => {
    const unique = [...new Set(value)] as CostShipmentMode[]
    const hadAny = form.shipmentModes.includes('Any')

    if (unique.includes('Any')) {
      form.shipmentModes =
        hadAny && unique.length > 1 ? unique.filter((mode) => mode !== 'Any') : ['Any']
      return
    }

    form.shipmentModes = unique.length > 0 ? unique : ['Any']
  },
})
const concreteShipmentModes = computed<ShipmentMode[]>(() =>
  form.shipmentModes.filter((mode): mode is ShipmentMode => mode !== 'Any'),
)
const shipmentModeSummary = computed(() =>
  concreteShipmentModes.value.length > 0
    ? concreteShipmentModes.value.map((mode) => mode.toUpperCase()).join(' / ')
    : 'TODAS',
)

function suggestedChargeBasis(modes: readonly ShipmentMode[]): ChargeBasis | null {
  if (modes.length === 1 && modes[0] === 'Fcl') return 'PerContainer'
  if (modes.length === 1 && modes[0] === 'Ftl') return 'PerTruck'
  if (modes.length > 0 && modes.every((mode) => mode === 'Lcl' || mode === 'Ltl')) {
    return 'PerChargeableCbm'
  }
  return null
}

const perServiceId = computed<string>({
  get: () => form.serviceIds[0] ?? '',
  set: (value) => {
    form.serviceIds = value ? [value] : []
  },
})
const utility = computed(() => Number(form.saleAmount || 0) - Number(form.costAmount || 0))
const anyPortOptions = computed(() =>
  [...catalogs.polOptions.value, ...catalogs.poeOptions.value, ...catalogs.podOptions.value].filter(
    (option, index, values) => values.findIndex((item) => item.value === option.value) === index,
  ),
)

function scopeIncludes(role: 'Pol' | 'Poe' | 'Pod') {
  return form.routeScope.includes(role)
}

const routeSelectionValid = computed(() => {
  if (!form.routeScope) return true
  if (form.routeScope === 'Any') return Boolean(form.portId)
  if (scopeIncludes('Pol') && !form.polId) return false
  if (scopeIncludes('Poe') && !form.poeId) return false
  if (scopeIncludes('Pod') && !form.podId) return false
  return true
})

// The same cost rules must resolve both maritime container-types and land FTL
// equipment IDs used by the quotation wizard.
const conditionalEquipmentOptions = computed(() => {
  const items = [
    ...catalogs.containerTypes.value.map((item) => ({ label: `Marítimo · ${item.name}`, value: item.id })),
    ...catalogs.landEquipmentTypes.value.map((item) => ({ label: `Terrestre · ${item.name}`, value: item.id })),
    ...catalogs.landEquipmentSizes.value.map((item) => ({ label: `Terrestre · ${item.name}`, value: item.id })),
  ]
  return items.filter((item, index) => items.findIndex((other) => other.value === item.value) === index)
})

const pricingCalculationOptions = [
  { label: 'Monto fijo por tramo', value: 'Flat' },
  { label: 'Monto por cada kilogramo', value: 'PerKg' },
  { label: 'Monto por día adicional de almacenaje', value: 'PerExtraDay' },
]

const pricingDimensionOptions = [
  { label: 'Sin reglas · Monto fijo', value: '' },
  { label: 'Por rango de peso (kg)', value: 'WeightKg' },
  { label: 'Por rango de volumen (CBM)', value: 'VolumeCbm' },
  { label: 'Por cantidad de bultos', value: 'Packages' },
  { label: 'Por tipo y tamaño de contenedor', value: 'ContainerType' },
]

function addPricingRule() {
  form.pricingRows.push({
    minValue: '',
    maxValue: '',
    containerTypeId: '',
    calculationMode: 'Flat',
    includedStorageDays: '',
    costAmount: '',
    saleAmount: '',
  })
}

function pricingRulesPayload(): CostPricingRule[] {
  if (!form.pricingDimension) return []
  return form.pricingRows.map((row) => ({
    dimension: form.pricingDimension as CostRuleDimension,
    minValue: row.minValue === '' ? null : Number(row.minValue),
    maxValue: row.maxValue === '' ? null : Number(row.maxValue),
    containerTypeId: form.pricingDimension === 'ContainerType' ? row.containerTypeId || null : null,
    calculationMode: row.calculationMode === 'PerKg' && form.pricingDimension !== 'WeightKg' ? 'Flat' : row.calculationMode,
    includedStorageDays: row.calculationMode === 'PerExtraDay' && row.includedStorageDays !== '' ? Number(row.includedStorageDays) : null,
    costAmount: Number(row.costAmount),
    saleAmount: isAgentSaleDisabled.value ? 0 : Number(row.saleAmount),
  }))
}

const pricingRulesError = computed(() => {
  if (!form.pricingDimension) return null
  if (!form.serviceIds.length) return 'Seleccione el servicio al que pertenece este costo.'
  if (!form.pricingRows.length) return 'Agregue al menos un rango.'
  if (form.pricingRows.some((row) =>
    row.costAmount.trim() === '' || (!isAgentSaleDisabled.value && row.saleAmount.trim() === ''),
  )) {
    return 'Ingrese manualmente el costo y la venta de cada tramo (puede indicar 0 expresamente).'
  }
  return validateCostPricingRules(pricingRulesPayload())
})

watch(() => form.pricingDimension, () => {
  form.pricingRows = []
  if (form.pricingDimension) addPricingRule()
})

const costTypeOptions = [
  { label: 'Fijo automático', value: 'Fixed' },
  { label: 'Opcional', value: 'Optional' },
  { label: 'Variable', value: 'Variable' },
]

const operationalConditionOptions: Array<{ label: string; value: CostOperationalCondition }> = [
  { label: 'Carga peligrosa', value: 'DangerousCargo' },
  { label: 'Sobrepeso · 3 ejes', value: 'Overweight' },
  { label: 'Merchant', value: 'MerchantHaulage' },
  { label: 'Naviera', value: 'CarrierHaulage' },
  { label: 'Retiro de vacío', value: 'EmptyReturn' },
  { label: 'Marchamo electrónico', value: 'ElectronicSeal' },
  { label: 'Anticipado', value: 'Anticipado' },
  { label: 'Redestino', value: 'Redestino' },
  { label: 'Carga fiscal', value: 'FiscalCargo' },
  { label: 'Carga nacionalizada', value: 'NationalizedCargo' },
]

const shipmentModeOptions: Array<{ label: string; value: CostShipmentMode }> = [
  { label: 'Any · Todas las modalidades', value: 'Any' },
  { label: 'FCL · Contenedor completo', value: 'Fcl' },
  { label: 'LCL · Marítimo consolidado', value: 'Lcl' },
  { label: 'LCL Aéreo · Consolidado aéreo', value: 'AirConsol' },
  { label: 'FTL · Camión completo', value: 'Ftl' },
  { label: 'LTL · Terrestre consolidado', value: 'Ltl' },
]

const chargeBasisOptions: Array<{ label: string; value: ChargeBasis }> = [
  { label: 'Por embarque', value: 'PerShipment' },
  { label: 'Por recolecta', value: 'PerPickup' },
  { label: 'Por Servicio', value: 'PerService' },
  { label: 'Por contenedor', value: 'PerContainer' },
  { label: 'Por TEU', value: 'PerTeu' },
  { label: 'Por camión', value: 'PerTruck' },
  { label: 'Por CBM', value: 'PerCbm' },
  { label: 'Por CBM cobrable', value: 'PerChargeableCbm' },
  { label: 'Por CFT', value: 'PerCft' },
  { label: 'Por CFT cobrable', value: 'PerChargeableCft' },
  { label: 'Por KG', value: 'PerKg' },
  { label: 'Por LB', value: 'PerLb' },
  { label: 'Por 100 KG', value: 'Per100Kg' },
  { label: 'Por tonelada', value: 'PerTon' },
  { label: 'Por pallet', value: 'PerPallet' },
  { label: 'Por bulto', value: 'PerPackage' },
  { label: 'Por BL / documento', value: 'PerDocument' },
]

const detailTypeOptions: Array<{ label: string; value: CostDetailType }> = [
  { label: 'Flete internacional', value: 'Freight' },
  { label: 'Costo de agente', value: 'AgentCharge' },
  { label: 'Cargo en origen', value: 'OriginCharge' },
  { label: 'Cargo en destino', value: 'DestinationCharge' },
  { label: 'Cargo portuario', value: 'PortCharge' },
  { label: 'Aduana', value: 'CustomsCharge' },
  { label: 'Transporte interno', value: 'InlandTransport' },
  { label: 'Documentación', value: 'Documentation' },
  { label: 'Seguro', value: 'Insurance' },
  { label: 'Otro', value: 'Other' },
]

const routeScopeOptions: Array<{ label: string; value: CostRouteScope }> = [
  { label: 'Sin condición de ruta', value: '' },
  { label: 'Cualquier punto específico', value: 'Any' },
  { label: 'POL', value: 'Pol' },
  { label: 'POE', value: 'Poe' },
  { label: 'POD', value: 'Pod' },
  { label: 'POL + POE', value: 'PolPoe' },
  { label: 'POE + POD', value: 'PoePod' },
  { label: 'POD + POL', value: 'PodPol' },
  { label: 'POL + POE + POD', value: 'PolPoePod' },
]

const associationTypeOptions = [
  { label: 'Sin asociación', value: 'None' },
  { label: 'Naviera', value: 'Carrier' },
  { label: 'Agente', value: 'Agent' },
]

function fieldError(value: string, message: string) {
  return form.submitted && !value ? message : undefined
}

function selected<T extends { id: string }>(items: T[], id: string) {
  return items.find((item) => item.id === id)
}

watch(
  () => form.associationType,
  (associationType) => {
    if (associationType === 'Agent') {
      // Asociar el costo a un agente solo filtra su aplicabilidad.
      // No convierte automáticamente el rubro en "Costo de agente".
      form.carrierId = ''
      return
    }

    form.agentId = ''
    if (associationType === 'None') form.carrierId = ''
    if (form.costDetailType === 'AgentCharge') form.costDetailType = 'DestinationCharge'
  },
)

watch(isAgentSaleDisabled, (disabled) => {
  if (disabled) form.saleAmount = '0'
})

watch(
  () => form.costType,
  (costType) => {
    if (costType !== 'Optional') form.operationalConditionIds = []
  },
)

watch(
  () => [form.costDetailType, concreteShipmentModes.value.join('|')] as const,
  ([detailType]) => {
    if (!props.cost && detailType === 'Documentation' && form.chargeBasis === 'PerShipment') {
      form.chargeBasis = 'PerDocument'
      return
    }

    if (!['Freight', 'InlandTransport'].includes(detailType)) return
    if (form.chargeBasis !== 'PerShipment' || props.cost) return

    const suggested = suggestedChargeBasis(concreteShipmentModes.value)
    if (suggested) form.chargeBasis = suggested
  },
  { immediate: true },
)

watch(
  () => form.costDetailType,
  (detailType, previousDetailType) => {
    if (props.cost) return
    if (
      previousDetailType === 'Documentation' &&
      detailType !== 'Documentation' &&
      form.chargeBasis === 'PerDocument'
    ) {
      if (detailType === 'Freight' || detailType === 'InlandTransport') {
        form.chargeBasis = suggestedChargeBasis(concreteShipmentModes.value) ?? 'PerShipment'
      } else {
        form.chargeBasis = 'PerShipment'
      }
    }
  },
)

watch(
  () => form.chargeBasis,
  (basis) => {
    form.isAccountant = basis === 'PerContainer' || basis === 'PerTruck'
    if (basis === 'PerService' && form.serviceIds.length > 1) {
      form.serviceIds = form.serviceIds.slice(0, 1)
    }
  },
  { immediate: true },
)

watch(
  () => form.routeScope,
  (scope) => {
    if (scope !== 'Any') form.portId = ''
    if (!scope.includes('Pol')) form.polId = ''
    if (!scope.includes('Poe')) form.poeId = ''
    if (!scope.includes('Pod')) form.podId = ''
  },
)

async function submit() {
  if (payeeLoading.value || payeeLoadError.value) return
  form.submitted = true
  const carrier = selected(catalogs.carriers.value, form.carrierId)
  const agent = selected(catalogs.agents.value, form.agentId)
  const port = selected(
    [...catalogs.polPorts.value, ...catalogs.poePorts.value, ...catalogs.podPorts.value],
    form.portId,
  )
  const pol = selected(catalogs.polPorts.value, form.polId)
  const poe = selected(catalogs.poePorts.value, form.poeId)
  const pod = selected(catalogs.podPorts.value, form.podId)
  const currency = selected(catalogs.currencies.value, form.currencyId)
  const incoterms = form.incotermIds
    .map((id) => selected(catalogs.incoterms.value, id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((item) => ({ id: item.id, name: item.name, code: item.code }))
  const services = form.serviceIds
    .map((id) => selected(catalogs.services.value, id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((item) => ({ id: item.id, name: item.name, code: item.code }))

  if (
    !form.name.trim() ||
    !currency ||
    (isAgentCost.value && !agent) ||
    (isCarrierCost.value && !carrier) ||
    !routeSelectionValid.value ||
    (form.chargeBasis === 'PerService' && services.length !== 1) ||
    Number(form.costAmount) < 0 ||
    Number(form.saleAmount) < 0 ||
    (form.minimumCostAmount !== '' && Number(form.minimumCostAmount) < 0) ||
    (form.minimumSaleAmount !== '' && Number(form.minimumSaleAmount) < 0) ||
    (form.kgPerCbm !== '' && Number(form.kgPerCbm) <= 0)
  )
    return

  if (pricingRulesError.value) return

  const shipmentModes = concreteShipmentModes.value

  const payload: CreateCostRequest = {
    name: form.name.trim(),
    costType: form.costType,
    costDetailType: form.costDetailType,
    carrierId: carrier?.id ?? null,
    carrierName: carrier?.name ?? null,
    carrierCode: carrier?.code ?? null,
    agentId: agent?.id ?? null,
    agentName: agent?.name ?? null,
    agentCode: agent?.code ?? null,
    portId: form.routeScope === 'Any' ? (port?.id ?? null) : null,
    portName: form.routeScope === 'Any' ? (port?.name ?? null) : null,
    portCode: form.routeScope === 'Any' ? (port?.code ?? null) : null,
    portRole: form.routeScope === 'Any' && port ? 'Any' : null,
    polId: scopeIncludes('Pol') ? (pol?.id ?? null) : null,
    polName: scopeIncludes('Pol') ? (pol?.name ?? null) : null,
    polCode: scopeIncludes('Pol') ? (pol?.code ?? null) : null,
    poeId: scopeIncludes('Poe') ? (poe?.id ?? null) : null,
    poeName: scopeIncludes('Poe') ? (poe?.name ?? null) : null,
    poeCode: scopeIncludes('Poe') ? (poe?.code ?? null) : null,
    podId: scopeIncludes('Pod') ? (pod?.id ?? null) : null,
    podName: scopeIncludes('Pod') ? (pod?.name ?? null) : null,
    podCode: scopeIncludes('Pod') ? (pod?.code ?? null) : null,
    currencyId: currency.id,
    currencyName: currency.name,
    currencyCode: currency.code,
    costAmount: Number(form.costAmount),
    saleAmount: isAgentSaleDisabled.value ? 0 : Number(form.saleAmount),
    notes: form.notes.trim() || null,
    isAccountant: isEquipmentBasis.value,
    incoterms,
    services,
    operationalConditions:
      form.costType === 'Optional' ? [...form.operationalConditionIds] : [],
    // Empty shipmentModes means "Any". Keep shipmentMode for backwards compatibility.
    shipmentMode: shipmentModes.length === 1 ? shipmentModes[0] : null,
    shipmentModes: [...shipmentModes],
    chargeBasis: form.chargeBasis,
    minimumCostAmount: form.minimumCostAmount === '' ? null : Number(form.minimumCostAmount),
    minimumSaleAmount: form.minimumSaleAmount === '' ? null : Number(form.minimumSaleAmount),
    kgPerCbm: form.kgPerCbm === '' ? null : Number(form.kgPerCbm),
    pricingRulesJson: form.pricingDimension ? JSON.stringify(pricingRulesPayload()) : null,
  }

  try {
    form.saving = true
    // Creation is idempotent within this drawer: if payee persistence fails,
    // retry the update against the already-created cost, never create a duplicate.
    if (persistedCostId) await PricingService.updateCost(persistedCostId, payload)
    else persistedCostId = await PricingService.createCost(payload)
    if (payeeLoadError.value) throw new Error(payeeLoadError.value)
    if (persistedCostId && canSelectPayee.value && !supplierLoadError.value) {
      const payee = selectedPayee.value
      const old = existingPayee.value
      await fetchClient<CostPayee>(
        '/api/pricing/costs/' + encodeURIComponent(persistedCostId) + '/payee', {
          method: 'PUT',
          body: {
            supplierId: payee?.id ?? (old?.supplierId === payeeSupplierId.value ? old?.supplierId : null) ?? null,
            supplierName: payee?.name ?? (old?.supplierId === payeeSupplierId.value ? old?.supplierName : null) ?? null,
            supplierCode: payee?.code ?? (old?.supplierId === payeeSupplierId.value ? old?.supplierCode : null) ?? null,
            supplierType: payee?.supplierType ??
              (old?.supplierId === payeeSupplierId.value ? old?.supplierType : null),
          },
        })
    } else if (canSelectPayee.value && supplierLoadError.value && payeeSupplierId.value) {
      // No replacement: the existing payee remains untouched while SRM is unavailable.
      throw new Error('El costo se guardó, pero no se pudo verificar el proveedor de pago. Volvé a guardar sin duplicar.')
    }
    toastStore.success(
      props.cost ? 'Costo actualizado' : 'Costo creado',
      'La matriz de costos quedó actualizada.',
    )
    drawerStore.close()
    await props.onSaved?.()
  } catch (error) {
    toastStore.backendError(
      error,
      props.cost ? 'No se pudo actualizar el costo.' : 'No se pudo crear el costo.',
    )
  } finally {
    form.saving = false
  }
}

watch(canSelectPayee, allowed => {
  if (!allowed) { ++supplierLoadToken; suppliers.value = []; supplierLoadError.value = ''; payeeSupplierId.value = existingPayee.value?.supplierId || '' }
  else void loadSupplierOptions()
}, { flush: 'sync' })
watch([() => auth.userId, () => auth.sessionId], () => {
  ++supplierLoadToken; ++payeeLoadToken; suppliers.value = []; existingPayee.value = null; payeeSupplierId.value = ''
  drawerStore.close()
}, { flush: 'sync' })
onBeforeUnmount(() => { ++supplierLoadToken; ++payeeLoadToken })
useRealtimeListRefresh({ prefixes: ['/api/config/srm'], refresh: () => canSelectPayee.value ? loadSupplierOptions() : undefined, isEditing: () => form.saving })
onMounted(() => {
  void catalogs.loadAll()
  void loadSupplierOptions()
  void loadSrmPayee()
})
</script>

<template>
  <form class="space-y-6" @submit.prevent="submit">
    <section class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5">
      <div class="mb-5 flex items-start gap-3">
        <div
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-[18px] dh-bg-primary-soft text-[var(--dh-primary)]"
        >
          <BadgeDollarSign class="h-5 w-5" />
        </div>
        <div>
          <h3 class="font-black text-[var(--dh-text)]">Identificación del costo</h3>
          <p class="mt-1 text-sm font-medium text-[var(--dh-text-muted)]">
            Defina cómo se aplicará este rubro al construir una tarifa.
          </p>
        </div>
      </div>

      <div class="grid gap-4 md:grid-cols-2">
        <DhInput
          v-model="form.name"
          label="Nombre"
          placeholder="THC, handling, BL..."
          :error="fieldError(form.name, 'Indique un nombre.')"
        />
        <DhSelect v-model="form.costType" label="Aplicación" :options="costTypeOptions" />
        <DhSelect v-model="form.costDetailType" label="Rubro" :options="detailTypeOptions" />
        <PricingMultiSelect
          v-model="shipmentModeSelection"
          label="Modalidad aplicable"
          placeholder="Seleccione una o varias modalidades"
          search-placeholder="Buscar modalidad..."
          :options="shipmentModeOptions"
        />
        <DhSelect v-model="form.chargeBasis" label="Base de cobro" :options="chargeBasisOptions" />
        <DhSelect
          v-if="form.chargeBasis === 'PerService'"
          v-model="perServiceId"
          label="Servicio de Pricing"
          placeholder="Seleccione el servicio"
          :options="catalogs.serviceOptions.value"
          :error="form.submitted && !perServiceId ? 'Seleccione el servicio de Pricing.' : undefined"
        />
        <DhSelect
          v-model="form.routeScope"
          label="Condición de ruta"
          :options="routeScopeOptions"
        />
      </div>
    </section>

    <section class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5">
      <h3 class="font-black text-[var(--dh-text)]">Relaciones operativas</h3>
      <p class="mb-5 mt-1 text-sm font-medium text-[var(--dh-text-muted)]">
        Los selects guardan el identificador y su snapshot para conservar el histórico.
      </p>

      <div class="grid gap-4 md:grid-cols-2">
        <DhSelect
          v-model="form.associationType"
          label="Costo asociado a"
          :options="associationTypeOptions"
        />
        <DhSelect
          v-if="isAgentCost"
          v-model="form.agentId"
          label="Agente"
          placeholder="Seleccione agente"
          :options="catalogs.agentOptions.value"
          :error="fieldError(form.agentId, 'Seleccione el agente.')"
        />
        <DhSelect
          v-else-if="isCarrierCost"
          v-model="form.carrierId"
          label="Naviera"
          placeholder="Seleccione naviera"
          :options="catalogs.carrierOptions.value"
          :error="fieldError(form.carrierId, 'Seleccione la naviera.')"
        />
        <DhSelect
          v-if="form.routeScope === 'Any'"
          v-model="form.portId"
          label="Puerto aplicable en cualquier punto"
          placeholder="Seleccione puerto"
          :options="anyPortOptions"
          :error="fieldError(form.portId, 'Seleccione el puerto.')"
        />
        <DhSelect
          v-if="scopeIncludes('Pol')"
          v-model="form.polId"
          label="POL · Puerto de origen"
          placeholder="Seleccione POL"
          :options="catalogs.polOptions.value"
          :error="fieldError(form.polId, 'Seleccione el POL.')"
        />
        <DhSelect
          v-if="scopeIncludes('Poe')"
          v-model="form.poeId"
          label="POE · Puerto de entrada"
          placeholder="Seleccione POE"
          :options="catalogs.poeOptions.value"
          :error="fieldError(form.poeId, 'Seleccione el POE.')"
        />
        <DhSelect
          v-if="scopeIncludes('Pod')"
          v-model="form.podId"
          label="POD · Destino final"
          placeholder="Seleccione POD"
          :options="catalogs.podOptions.value"
          :error="fieldError(form.podId, 'Seleccione el POD.')"
        />
        <DhSelect
          v-model="form.currencyId"
          label="Moneda"
          placeholder="Seleccione moneda"
          :options="catalogs.currencyOptions.value"
          :error="fieldError(form.currencyId, 'Seleccione la moneda.')"
        />
        <div v-if="form.chargeBasis !== 'PerService'" class="md:col-span-2">
          <PricingMultiSelect
            v-model="form.serviceIds"
            :options="catalogs.serviceOptions.value"
            label="Servicios que activan este costo"
            :placeholder="form.pricingDimension ? 'Seleccione un servicio' : 'Aplica a cualquier servicio'"
            empty-text="No hay servicios activos en pricing-services."
            search-placeholder="Buscar servicio..."
          />
          <p class="mt-2 text-xs font-semibold text-[var(--dh-text-muted)]">
            Seleccione los servicios reales de Config (por ejemplo, agenciamiento, almacenaje o transporte terrestre).
            No es obligatorio asociarlo al servicio de Transporte Internacional.
            Si agrega reglas por condiciones, debe elegir al menos un servicio.
          </p>
        </div>
        <div class="md:col-span-2">
          <PricingMultiSelect
            v-model="form.incotermIds"
            :options="catalogs.incotermOptions.value"
            label="Incoterms aplicables"
            placeholder="Todos los Incoterms"
            empty-text="No hay Incoterms activos en Config."
            search-placeholder="Buscar Incoterm..."
          />
          <p class="mt-2 text-xs font-semibold text-[var(--dh-text-muted)]">
            Puede seleccionar uno o varios. Si no selecciona ninguno, el costo aplica a cualquier
            Incoterm.
          </p>
        </div>
        <div v-if="form.costType === 'Optional'" class="md:col-span-2">
          <PricingMultiSelect
            v-model="form.operationalConditionIds"
            :options="operationalConditionOptions"
            label="Aplica cuando el usuario selecciona"
            placeholder="Sin condición automática"
            empty-text="No hay condiciones operativas disponibles."
            search-placeholder="Buscar condición..."
          />
          <p class="mt-2 text-xs font-semibold text-[var(--dh-text-muted)]">
            Si selecciona varias condiciones, todas deben cumplirse. Si no selecciona ninguna,
            el cargo queda disponible en Pantalla 7 pero no se marca automáticamente.
          </p>
        </div>
      </div>

      <div
        class="mt-4 flex items-start gap-2 rounded-2xl bg-blue-500/10 p-3 text-sm font-semibold text-blue-700 dark:text-blue-300"
      >
        <Info class="mt-0.5 h-4 w-4 shrink-0" />
        <p v-if="form.costType === 'Fixed'">
          El costo se agregará automáticamente únicamente cuando coincidan todas las relaciones
          configuradas. Puede usar una ruta simple o combinaciones POL + POE, POE + POD, POD + POL y
          POL + POE + POD, además de naviera/agente e Incoterm.
        </p>
        <p v-else-if="form.costType === 'Optional'">
          El rubro se ofrece únicamente cuando coincide la ruta y sus relaciones. Las condiciones
          de botones seleccionadas arriba controlan su preselección automática en Pantalla 7.
        </p>
        <p v-else>Este rubro queda disponible como plantilla ajustable para la cotización.</p>
      </div>
    </section>

    <section class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5">
      <div class="mb-4">
        <h3 class="font-black text-[var(--dh-text)]">Reglas de costos por condiciones</h3>
        <p class="mt-1 text-xs text-[var(--dh-text-muted)]">
          Agregue manualmente cada condición y su costo/venta. No se incluyen importes precargados
          ni se consultan las fotografías. Solo se aplica cuando el servicio contratado y el tramo coinciden.
          Los días de almacenaje fiscal son distintos de los días libres de naviera.
        </p>
      </div>
      <DhSelect
        v-model="form.pricingDimension"
        label="Determinar el monto según"
        :options="pricingDimensionOptions"
      />
      <div v-if="form.pricingDimension" class="mt-4 space-y-3">
        <div
          v-for="(rule, index) in form.pricingRows"
          :key="index"
          class="rounded-2xl border border-[var(--dh-border)] p-3"
        >
          <div class="mb-3 flex items-center justify-between">
            <p class="text-xs font-bold">Tramo {{ index + 1 }}</p>
            <button type="button" class="text-red-500" :aria-label="`Eliminar tramo ${index + 1}`"
              @click="form.pricingRows.splice(index, 1)">
              <Trash2 class="h-4 w-4" />
            </button>
          </div>
          <div class="grid gap-3 md:grid-cols-2">
            <template v-if="form.pricingDimension === 'ContainerType'">
              <div class="md:col-span-2">
                <DhSelect v-model="rule.containerTypeId" label="Tipo y tamaño de contenedor"
                  placeholder="Seleccione un equipo" :options="conditionalEquipmentOptions" />
              </div>
            </template>
            <template v-else>
              <DhInput v-model="rule.minValue" type="number" min="0" step="any"
                :label="form.pricingDimension === 'WeightKg' ? 'Desde (kg) · incluido' : form.pricingDimension === 'VolumeCbm' ? 'Desde (CBM) · incluido' : 'Desde (bultos) · incluido'"
                placeholder="Sin mínimo" />
              <DhInput v-model="rule.maxValue" type="number" min="0" step="any"
                :label="form.pricingDimension === 'WeightKg' ? 'Hasta (kg) · incluido' : form.pricingDimension === 'VolumeCbm' ? 'Hasta (CBM) · incluido' : 'Hasta (bultos) · incluido'"
                placeholder="Sin máximo" />
            </template>
            <DhSelect v-model="rule.calculationMode"
              label="Cómo se calcula el monto" :options="form.pricingDimension === 'WeightKg' ? pricingCalculationOptions : pricingCalculationOptions.filter((item) => item.value !== 'PerKg')" />
            <DhInput v-if="rule.calculationMode === 'PerExtraDay'" v-model="rule.includedStorageDays"
              type="number" min="0" step="1" label="Días incluidos sin recargo" />
            <DhInput v-model="rule.costAmount" type="number" min="0" step="any"
              placeholder="Ingrese el costo"
              :error="form.submitted && rule.costAmount.trim() === '' ? 'Indique el costo.' : undefined"
              :label="rule.calculationMode === 'PerKg' && form.pricingDimension === 'WeightKg' ? 'Costo por kg' : 'Costo del tramo'" />
            <DhInput v-model="rule.saleAmount" type="number" min="0" step="any"
              placeholder="Ingrese la venta"
              :error="form.submitted && !isAgentSaleDisabled && rule.saleAmount.trim() === '' ? 'Indique la venta.' : undefined"
              :label="rule.calculationMode === 'PerKg' && form.pricingDimension === 'WeightKg' ? 'Venta por kg' : 'Venta del tramo'"
              :disabled="isAgentSaleDisabled" />
          </div>
        </div>
        <p v-if="pricingRulesError && form.submitted" class="text-sm text-red-500">
          {{ pricingRulesError }}
        </p>
        <p v-if="form.pricingDimension === 'WeightKg'" class="text-xs text-[var(--dh-text-muted)]">
          Para fletes consolidados puede combinar un importe fijo de 1 a 500 kg con importes por kg
          para los rangos mayores. Use la base de cobro «Por embarque» para no multiplicar nuevamente el peso.
        </p>
        <DhButton type="button" variant="secondary" label="Agregar tramo" :icon="Plus" @click="addPricingRule" />
      </div>
    </section>

    <section class="rounded-[26px] border border-[var(--dh-border)] bg-[var(--dh-card)] p-5">
      <div class="grid gap-4 md:grid-cols-2">
        <DhInput
          v-model="form.costAmount"
          type="number"
          label="Costo por unidad"
          placeholder="0.00"
          :error="
            form.submitted && Number(form.costAmount) < 0
              ? 'El costo no puede ser negativo.'
              : undefined
          "
        />
        <DhInput
          v-model="form.saleAmount"
          type="number"
          label="Venta por unidad"
          placeholder="0.00"
          :disabled="isAgentSaleDisabled"
          :error="
            form.submitted && Number(form.saleAmount) < 0
              ? 'La venta no puede ser negativa.'
              : undefined
          "
        />
        <DhInput
          v-model="form.minimumCostAmount"
          type="number"
          min="0"
          label="Costo mínimo total"
          placeholder="Sin mínimo"
        />
        <DhInput
          v-model="form.minimumSaleAmount"
          type="number"
          min="0"
          label="Venta mínima total"
          placeholder="Sin mínimo"
        />
        <DhInput
          v-if="form.chargeBasis === 'PerChargeableCbm'"
          v-model="form.kgPerCbm"
          type="number"
          min="0.01"
          step="0.01"
          label="KG por CBM"
          :placeholder="concreteShipmentModes.length === 1 && concreteShipmentModes[0] === 'Ltl' ? '333' : '500'"
        />
      </div>
      <div
        class="mt-4 flex items-center justify-between rounded-2xl bg-black/[0.035] px-4 py-3 dark:bg-white/[0.05]"
      >
        <span class="text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]"
          >Utilidad del rubro</span
        >
        <span
          class="font-black"
          :class="utility >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'"
          >{{
            formatMoney(
              utility,
              catalogs.findById(catalogs.currencies.value, form.currencyId)?.code || 'USD',
              locale === 'en' ? 'en-US' : 'es-CR',
            )
          }}</span
        >
      </div>
      <div class="mt-4 rounded-2xl border border-[var(--dh-border)] p-4">
        <p class="text-xs font-black uppercase tracking-[0.12em] text-[var(--dh-text-muted)]">
          Regla de cálculo
        </p>
        <p class="mt-2 text-sm font-semibold text-[var(--dh-text)]">
          {{ chargeBasisOptions.find((item) => item.value === form.chargeBasis)?.label }}
          <span> · {{ shipmentModeSummary }}</span>
        </p>
        <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">
          Los mínimos se aplican al total del rubro después de calcular su cantidad cobrable.
        </p>
      </div>
      <p v-if="isAgentSaleDisabled" class="mt-2 text-xs font-semibold text-[var(--dh-text-muted)]">
        Los costos asociados a un agente no generan venta, excepto los cargos en origen.
      </p>
      <div class="mt-4">
        <DhTextarea
          v-model="form.notes"
          label="Notas"
          placeholder="Condiciones, alcance o evidencia del costo..."
        />
      </div>
      <div class="mt-4 space-y-2">
        <DhSelect
          v-model="payeeSupplierId"
          label="Proveedor"
          :placeholder="''"
          :options="payeeOptions"
          :disabled="payeeLoading || !canSelectPayee"
        />
        <p v-if="supplierLoadError || payeeLoadError" role="alert" class="text-xs text-amber-500">{{ supplierLoadError || payeeLoadError }}</p>
      </div>
    </section>

    <div
      class="sticky bottom-0 flex justify-end gap-2 border-t border-[var(--dh-border)] bg-[var(--dh-shell-strong)] py-4 backdrop-blur-xl"
    >
      <DhButton
        label="Cancelar"
        variant="secondary"
        :disabled="form.saving"
        @click="drawerStore.close()"
      />
      <DhButton
        :label="props.cost ? t('common.save') : 'Crear costo'"
        :icon="Save"
        type="submit"
        :loading="form.saving"
      />
    </div>
  </form>
</template>