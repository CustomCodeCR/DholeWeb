<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Building2, Check, RefreshCcw, Ship } from 'lucide-vue-next'
import { DhBadge, DhButton, DhInput } from '@/shared/components/atoms'
import { DhDataTable, DhSearchInput, type DhTableColumn } from '@/shared/components/molecules'
import {
  OwnLclConsolidationService,
  type OwnLclCargoLineRequest,
  type OwnLclConsolidationDto,
  type OwnLclQuoteCalculationDto,
} from '@/core/services/ownLclConsolidationService'
import {
  LclRateSourceService,
  type LclColoaderRateDto,
  type LclColoaderRateLineDto,
} from '@/core/services/lclRateSourceService'
import type { ChargeBasis, CostDetailType, CostType } from '@/core/interfaces/pricing'
import { isBalboaOwnLclPoe, isChinaOwnLclPol, isMiamiOwnLclPol, isMoinOwnLclPoe, isOwnLclPoeEligible } from '@/modules/pricing/utils/ownLclPoeEligibility'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'

type SourceTab = 'Own' | 'Coloader'
type TableRow = Record<string, unknown>

export interface LclNormalizedRateLine {
  key: string
  section: 'pickup_origin' | 'origin_charges' | 'international_freight' | 'destination_charges' | 'delivery_destination'
  name: string
  costDetailType: CostDetailType
  costType: CostType
  chargeBasis: ChargeBasis
  costId?: string | null
  contextLabel?: string | null
  notes?: string | null
  currencyId: string
  currencyName: string
  currencyCode: string
  costAmount: number
  saleAmount: number
  included: boolean
  optional: boolean
  manual: boolean
  applyDestinationTax?: boolean
  destinationTaxRate?: number
}

export interface LclRateSourceSelection {
  kind: SourceTab
  id: string
  label: string
  requestedCbm: number
  providerId: string | null
  providerName: string | null
  providerCode: string | null
  carrierId: string | null
  carrierName: string | null
  carrierCode: string | null
  currencyId: string
  currencyName: string
  currencyCode: string
  freeDays: number
  transitDays: number
  validFrom: string | null
  validTo: string | null
  includes: string[]
  subjectTo: string[]
  excludes: string[]
  lines: LclNormalizedRateLine[]
  totalCost: number
  totalSale: number
  profitAmount: number
  profitPerCbm: number
  profitPercentage: number
  meetsMinimumMargin: boolean | null
  matrixVersion: string | null
  manual?: boolean
}

const props = withDefaults(defineProps<{
  modality?: 'Maritime' | 'Air' | 'AirConsol' | 'Land' | 'Multimodal'
  polId?: string | null
  polCode?: string | null
  polName?: string | null
  poeId?: string | null
  poeCode?: string | null
  poeName?: string | null
  podId?: string | null
  incotermId?: string | null
  incotermCode?: string | null
  destinationLabel?: string | null
  quoteDate?: string | null
  currencyId: string
  currencyName: string
  currencyCode: string
  modelValue?: string | null
  viewOnly?: boolean
  historicalOwnConsolidationId?: string | null
  requestedCbm?: number
  requestedWeightKg?: number
  requestedWeightUnit?: 'kg' | 'lb'
  requestedCbmLocked?: boolean
  cargoLines?: OwnLclCargoLineRequest[]
  commercialPlan?: string | null
  cargoValue?: number
  whsQty?: number
  includeSed?: boolean
  sedQty?: number
  dangerousCargo?: boolean
  bonded?: boolean
}>(), {
  modality: 'Maritime',
  polId: null,
  polCode: null,
  polName: null,
  poeId: null,
  poeCode: null,
  poeName: null,
  podId: null,
  incotermId: null,
  incotermCode: 'FOB',
  destinationLabel: null,
  quoteDate: null,
  modelValue: null,
  viewOnly: false,
  historicalOwnConsolidationId: null,
  requestedCbm: 1,
  requestedWeightKg: 0,
  requestedWeightUnit: 'kg',
  requestedCbmLocked: false,
  cargoLines: () => [],
  commercialPlan: null,
  cargoValue: 0,
  whsQty: 1,
  includeSed: true,
  sedQty: 1,
  dangerousCargo: false,
  bonded: false,
})

const emit = defineEmits<{
  select: [selection: LclRateSourceSelection]
  'update:modelValue': [value: string]
  'update:requestedCbm': [value: number]
}>()

const loading = ref(false)
const selecting = ref('')
const tab = ref<SourceTab>('Own')
const search = ref('')
// Mostrar todo el inventario propio por defecto, también salidas de otros POL.
// La compatibilidad se valida independientemente antes de cotizar.
const showAllOwnConsolidations = ref(false)
const ownRows = ref<Array<OwnLclConsolidationDto & TableRow>>([])
const coloaderRows = ref<Array<LclColoaderRateDto & TableRow>>([])
const error = ref('')
const currencyCatalog = ref<CatalogItemSelectDto[]>([])
const isAir = computed(() => props.modality === 'Air' || props.modality === 'AirConsol')
// Only an accepted, read-only quote passes its persisted own-consolidation ID.
// Never expose closed consolidations when selecting a source for a new quote.
const historicalOwnId = computed(() =>
  props.viewOnly ? String(props.historicalOwnConsolidationId ?? '').trim().toLowerCase() : '',
)
function isHistoricalOwn(row: OwnLclConsolidationDto) {
  return Boolean(historicalOwnId.value && String(row.id).toLowerCase() === historicalOwnId.value)
}
function historicalOwnUnavailable(row: OwnLclConsolidationDto) {
  return row.isActive === false || normalize(row.status) === 'closed' || ownDepartureExpired(row)
}
// Shanghai solo permite recolectas desde POL de China y Balboa como POE.
// Miami mantiene su ruta propia independiente hacia Moín.
const ownPoeEligible = computed(() =>
  !isAir.value && isOwnLclPoeEligible(props.polCode, props.polName, props.poeCode, props.poeName),
)

const ownColumns: DhTableColumn<OwnLclConsolidationDto & TableRow>[] = [
  { key: 'source', label: 'Consolidado', width: '220px' },
  { key: 'route', label: 'Ruta / salida' },
  { key: 'capacity', label: 'Capacidad', align: 'right', width: '190px' },
  { key: 'cost', label: 'Costo base/CBM', align: 'right', width: '150px' },
  { key: 'action', label: '', align: 'right', width: '130px' },
]

const coloaderColumns: DhTableColumn<LclColoaderRateDto & TableRow>[] = [
  { key: 'source', label: 'Coloader / tarifario', width: '220px' },
  { key: 'route', label: 'Ruta' },
  { key: 'validity', label: 'Vigencia', width: '180px' },
  { key: 'sale', label: 'Flete / CBM', align: 'right', width: '160px' },
  { key: 'action', label: '', align: 'right', width: '120px' },
]

const airColoaderColumns = computed(() => coloaderColumns.map((column) =>
  column.key === 'sale' ? { ...column, label: `Flete / ${props.requestedWeightUnit}` } : column,
))

function n(value: unknown) {
  return Number(value ?? 0)
}
function money(value: unknown) {
  return n(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function coloaderFreightPerCbm(row: LclColoaderRateDto) {
  const freight = row.lines.find((line) => line.costDetailType === 'Freight')
  return freight ? n(freight.saleAmount || freight.costAmount) : null
}
// Provider prices are originally per kg or per lb; keep the displayed rate
// consistent with the customer's selected billing unit.
function coloaderFreightDisplayRate(row: LclColoaderRateDto) {
  const freight = row.lines.find((line) => line.costDetailType === 'Freight')
  const amount = coloaderFreightPerCbm(row)
  if (!isAir.value || !freight || amount === null) return amount
  const ratePerKg = freight.chargeBasis === 'PerLb' ? amount * 2.20462262
    : freight.chargeBasis === 'Per100Kg' ? amount / 100
    : freight.chargeBasis === 'PerTon' ? amount / 1000 : amount
  return props.requestedWeightUnit === 'lb' ? ratePerKg / 2.20462262 : ratePerKg
}
async function loadCurrencyCatalog() {
  if (currencyCatalog.value.length) return
  try {
    currencyCatalog.value = (await CatalogItemsService.select({ catalogGroupSlug: 'currencies' }))
      .filter((item) => item.isActive !== false)
  } catch {
    currencyCatalog.value = []
  }
}
function currencyValue(row: Pick<LclColoaderRateDto, 'currencyId' | 'currencyName'>) {
  const configuredValue = String(
    currencyCatalog.value.find((item) => item.id === row.currencyId)?.value ?? '',
  ).trim()
  if (configuredValue) return configuredValue

  // Never expose Config.Code (for example CUR-2026-001) as user-facing currency text.
  return String(row.currencyName ?? '').trim()
}
function normalize(value: unknown) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
}
function splitTerms(value: string | null | undefined) {
  return (value ?? '').split(/[,\n]+/).map((item) => item.trim()).filter(Boolean)
}
function destinationCode() {
  const value = normalize(props.destinationLabel)
  if (value.includes('costa rica') || value.includes('san jose') || value.includes('san josé') || value.includes('gam') || value.includes('caldera') || value.includes('limon') || value.includes('limón') || value.includes('moin') || value.includes('moín')) return 'CR'
  if (value.includes('panama') || value.includes('panamá') || value.includes('colon') || value.includes('colón') || value.includes('cfz') || value.includes('czf')) return 'PA'
  if (value.includes('nicaragua') || value.includes('managua')) return 'NI'
  if (value.includes('honduras') || value.includes('san pedro sula')) return 'HN'
  if (value.includes('guatemala')) return 'GT'
  if (value.includes('salvador') || value.includes('san salvador')) return 'SV'
  return ''
}
function sectionForDetail(type: CostDetailType, name = ''): LclNormalizedRateLine['section'] {
  const normalizedName = normalize(name)
  if (normalizedName.includes('recolecta') || normalizedName.includes('pickup') || normalizedName.includes('pick up')) return 'pickup_origin'
  if (type === 'Freight') return 'international_freight'
  if (type === 'OriginCharge' || type === 'CustomsCharge' || type === 'Documentation') return 'origin_charges'
  if (type === 'InlandTransport' && (normalizedName.includes('terrestre') || normalizedName.includes('delivery'))) return 'delivery_destination'
  return 'destination_charges'
}
function ownLineType(name: string): CostDetailType {
  const value = normalize(name)
  if (
    value.includes('flete internacional')
    || value.includes('flete miami')
    || value.includes('miami costa rica')
    || value.includes('ocean')
  ) return 'Freight'
  // PICK UP / Recolecta belong to origin. They must never be rendered or
  // persisted as a destination charge.
  if (value.includes('recolecta') || value.includes('pickup') || value.includes('pick up')) return 'OriginCharge'
  if (value.includes('custom')) return 'CustomsCharge'
  if (value.includes('seguro') || value.includes('insurance')) return 'Insurance'
  if (value.includes('doc') || value.includes('manifest') || value.includes('vgm')) return 'Documentation'
  if (value.includes('flete terrestre')) return 'InlandTransport'
  if (value.includes('cfs') || value.includes('whse') || value.includes('warehouse')) return 'OriginCharge'
  return 'DestinationCharge'
}
function ownBasis(basis: string): ChargeBasis {
  const value = normalize(basis)
  if (value.includes('cft')) return 'PerChargeableCft'
  if (value.includes('cbm')) return 'PerChargeableCbm'
  if (value.includes('document')) return 'PerDocument'
  return 'PerShipment'
}
function requested() {
  const minimum = props.commercialPlan ? 0.001 : 1
  return Math.max(minimum, n(props.requestedCbm || minimum))
}

function costaRicaTodayIso() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Costa_Rica',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
  return `${value('year')}-${value('month')}-${value('day')}`
}

function remainingCbm(row: OwnLclConsolidationDto) {
  return n(row.remainingCbm ?? (n(row.maximumCbm) - approvedCbm(row)))
}

function approvedCbm(row: OwnLclConsolidationDto) {
  return Math.max(0, n(row.approvedCbm))
}

function ownDepartureExpired(row: OwnLclConsolidationDto) {
  return Boolean(row.etd && row.etd.slice(0, 10) < costaRicaTodayIso())
}

function ownDepartureBeforeCargo(row: OwnLclConsolidationDto) {
  const cargoDate = String(props.quoteDate ?? '').slice(0, 10)
  return Boolean(row.etd && /^\d{4}-\d{2}-\d{2}$/.test(cargoDate) && row.etd.slice(0, 10) < cargoDate)
}

function ownCutoffExpired(row: OwnLclConsolidationDto) {
  return Boolean(row.scheduleCutoff && row.scheduleCutoff.slice(0, 10) < costaRicaTodayIso())
}

const chinaOwnLclOrigins = new Set([
  'shanghai', 'ningbo', 'qingdao', 'xiamen', 'shantou', 'dalian',
  'chongqing', 'fuzhou', 'shenzhen', 'xingang', 'shekou', 'guangzhou', 'yantian',
])

const ownLclOriginAliases: Record<string, string> = {
  shanghai: 'shanghai',
  cnsha: 'shanghai',
  ningbo: 'ningbo',
  cnngb: 'ningbo',
  qingdao: 'qingdao',
  cntao: 'qingdao',
  cnqng: 'qingdao',
  xiamen: 'xiamen',
  cnxmn: 'xiamen',
  shantou: 'shantou',
  cnswa: 'shantou',
  dalian: 'dalian',
  cndlc: 'dalian',
  chongqing: 'chongqing',
  cnckg: 'chongqing',
  fuzhou: 'fuzhou',
  cnfoc: 'fuzhou',
  shenzhen: 'shenzhen',
  cnszx: 'shenzhen',
  xingang: 'xingang',
  tianjin: 'xingang',
  cntsn: 'xingang',
  cntxg: 'xingang',
  shekou: 'shekou',
  cnshk: 'shekou',
  guangzhou: 'guangzhou',
  cncan: 'guangzhou',
  yantian: 'yantian',
  cnytn: 'yantian',
  miami: 'miami',
  usmia: 'miami',
  mia: 'miami',
}

function canonicalOwnLclOrigin(value: unknown) {
  const key = normalize(value).replace(/[^a-z0-9]/g, '')
  if (ownLclOriginAliases[key]) return ownLclOriginAliases[key]
  // Prioritize the actual POL in labels like "Yantian, Shenzhen, China".
  const firstPort = (normalize(value).split(',')[0] ?? '').trim().replace(/[^a-z0-9]/g, '')
  if (ownLclOriginAliases[firstPort]) return ownLclOriginAliases[firstPort]

  const aliases = Object.entries(ownLclOriginAliases)
    .sort(([left], [right]) => right.length - left.length)
  for (const [alias, canonical] of aliases) {
    if (key.includes(alias)) return canonical
  }
  return key
}

function requestedOwnLclOrigins() {
  const fromName = canonicalOwnLclOrigin(props.polName)
  const fromCode = canonicalOwnLclOrigin(props.polCode)
  // El nombre del catálogo identifica el puerto real. El código puede ser
  // auxiliar (POL-2026-xxx) y no debe sustituir al POL que eligió el usuario.
  const knownPorts = new Set([...chinaOwnLclOrigins, 'miami'])
  if (knownPorts.has(fromName)) return new Set([fromName])
  if (knownPorts.has(fromCode)) return new Set([fromCode])
  return new Set([fromName, fromCode].filter(Boolean))
}

// Recolecta POL → Shanghai exclusivamente para China sin tarifa en la matriz.
// Los POL ya tarifados conservan su propio diferencial de origen.
const unlistedShanghaiOrigin = computed(() => {
  const origin = canonicalOwnLclOrigin(props.polName || props.polCode)
  return Boolean(origin)
    && isChinaOwnLclPol(props.polCode, props.polName)
    && origin !== 'shanghai'
    && !chinaOwnLclOrigins.has(origin)
})
function ownFallback(row: OwnLclConsolidationDto) {
  return unlistedShanghaiOrigin.value
    && canonicalOwnLclOrigin(row.polName || row.polCode) === 'shanghai'
}
function ownCalculationPolCode(row: OwnLclConsolidationDto) {
  if (ownFallback(row)) {
    // Conservar el país del nombre para que Pricing valide China; si el nombre
    // no incluye el país pero el catálogo tiene UN/LOCODE CNxxx, enviar ese código.
    // Un código interno POL-2026-xxx no es evidencia del país.
    const commercialName = String(props.polName || '').trim()
    return isChinaOwnLclPol(null, commercialName)
      ? commercialName
      : String(props.polCode || '').trim()
  }
  const consolidationOrigin = canonicalOwnLclOrigin(row.polName || row.polCode)
  if (consolidationOrigin === 'miami') return 'MIAMI'
  // Guangzhou se cotiza usando el consolidado físico de Yantian.
  // Se envía el POL comercial para que Pricing valide esa equivalencia.
  if (consolidationOrigin === 'yantian' && requestedOwnLclOrigins().has('guangzhou')) return 'GUANGZHOU'

  if (consolidationOrigin !== 'shanghai') return consolidationOrigin.toUpperCase()
  const requestedOrigins = [...requestedOwnLclOrigins()]
  const requestedChinaOrigin = requestedOrigins.find((origin) => chinaOwnLclOrigins.has(origin))
  return (requestedChinaOrigin || consolidationOrigin).toUpperCase()
}

function ownConsolidationSupportsPol(row: OwnLclConsolidationDto) {
  // El ID es la coincidencia más fuerte. Evita perder el consolidado cuando el
  // catálogo usa un código auxiliar distinto al UN/LOCODE (por ejemplo CY).
  if (props.polId && row.polId && String(props.polId) === String(row.polId)) return true

  const requestedOrigins = requestedOwnLclOrigins()
  if (ownFallback(row)) return true
  if (!requestedOrigins.size) return true

  const consolidationOrigins = new Set(
    [row.polCode, row.polName]
      .map(canonicalOwnLclOrigin)
      .filter(Boolean),
  )

  for (const origin of requestedOrigins) {
    if (consolidationOrigins.has(origin)) return true
  }
  // Guangzhou dispone de su consolidado específico de Yantian y también
  // pertenece a los escenarios FOB de Shanghai. Cada uno usa su propia matriz.
  if (requestedOrigins.has('guangzhou') && consolidationOrigins.has('yantian')) return true

  // Los consolidados que no son Shanghai solo admiten su propio POL.
  if (!consolidationOrigins.has('shanghai')) return false

  // Miami es una matriz independiente. Si el nombre del POL solicitado resuelve
  // a Miami, únicamente debe ofrecer consolidaciones Miami.
  if (requestedOrigins.has('miami')) {
    return consolidationOrigins.has('miami')
  }

  // Shanghai también contempla Yantian mediante la línea Shenzhen de su matriz.
  // No convierte el consolidado Yantian en uno de Shanghai: solo habilita esa
  // alternativa de precio para el POL real de la cotización.
  return consolidationOrigins.has('shanghai')
    && [...requestedOrigins].some((origin) => chinaOwnLclOrigins.has(origin))
}

function ownSelectionBlockReason(row: OwnLclConsolidationDto): string | null {
  if (!ownConsolidationSupportsPol(row)) return 'Otro POL'
  if (!ownConsolidationSupportsPoe(row) || !destinationCode()) return 'Otra ruta'
  return null
}

// La capacidad es informativa durante la cotización y no reserva espacios.
function ownHasInsufficientCapacity(row: OwnLclConsolidationDto) {
  return remainingCbm(row) <= 0 || remainingCbm(row) + 0.000001 < Math.max(0, n(props.requestedCbm))
}

function ownConsolidationSupportsPoe(row: OwnLclConsolidationDto) {
  if (!ownPoeEligible.value) return false
  // La matriz Miami utiliza Moín; algunos consolidados conservan el POE
  // operativo anterior. Validar el POE solicitado antes de ofrecerlos.
  if (isMiamiOwnLclPol(row.polCode, row.polName)) {
    return isMiamiOwnLclPol(props.polCode, props.polName)
      && isMoinOwnLclPoe(props.poeCode, props.poeName)
  }
  // China mantiene su regla exclusiva de Balboa.
  if (!isBalboaOwnLclPoe(props.poeCode, props.poeName)) return false
  if (!row.poeId && !row.poeCode && !row.poeName) return true
  if (props.poeId && row.poeId && String(props.poeId) === String(row.poeId)) return true
  return isBalboaOwnLclPoe(row.poeCode, row.poeName)
}

// Solo la compatibilidad comercial determina la elegibilidad; las fechas son informativas.
const eligibleOwnCount = computed(() => ownRows.value.filter((row) =>
  !isHistoricalOwn(row) && ownPoeEligible.value
  && row.isActive !== false && normalize(row.status) !== 'closed'
  && ownConsolidationSupportsPoe(row) && Boolean(destinationCode())
  && ownConsolidationSupportsPol(row),
).length)

const filteredOwn = computed(() => {
  // Los consolidados propios actuales son marítimos (China/Miami). Nunca deben
  // aparecer dentro de una cotización aérea aunque la ciudad del APT coincida.
  if (!ownPoeEligible.value && !historicalOwnId.value) return []
  const q = normalize(search.value)
  return ownRows.value.filter((row) => {
    // Preserve the actual selected source of an accepted quote regardless of
    // closure, ETD, changed port catalogs or the list's search text.
    if (isHistoricalOwn(row)) return true
    if (!ownPoeEligible.value) return false
    if (row.isActive === false || normalize(row.status) === 'closed') return false
    if (!ownConsolidationSupportsPoe(row)) return false
    // El listado completo conserva las salidas vigentes Shanghai/Yantian para comparación.
    // Filtrar por POL solo cuando el usuario lo solicita explícitamente.
    if (!showAllOwnConsolidations.value && !ownConsolidationSupportsPol(row)) return false
    if (!q) return true
    return [row.name, row.booking, row.carrierName, row.carrierCode, row.polName, row.polCode, row.containerName, row.containerCode, row.etd]
      .some((value) => normalize(value).includes(q))
  }).sort((left, right) => Number(isHistoricalOwn(right)) - Number(isHistoricalOwn(left)))
})

const filteredColoaders = computed(() => {
  const q = normalize(search.value)
  if (!q) return coloaderRows.value
  return coloaderRows.value.filter((row) => [row.rateName, row.rateCode, row.providerName, row.providerCode, row.carrierName, row.carrierCode, row.polName, row.poeName, row.podName]
    .some((value) => normalize(value).includes(q)))
})

let ownLoadGeneration = 0
async function load() {
  const generation = ++ownLoadGeneration
  void loadCurrencyCatalog()
  try {
    loading.value = true
    error.value = ''
    const [own, coloaders] = await Promise.all([
      !ownPoeEligible.value && !historicalOwnId.value ? Promise.resolve([] as OwnLclConsolidationDto[]) : OwnLclConsolidationService.browse(),
      LclRateSourceService.browseColoaders({
        modality: props.modality,
        polId: props.polId,
        pol: props.polName || props.polCode || undefined,
        poeId: props.poeId,
        poe: isAir.value ? props.destinationLabel || undefined : undefined,
        podId: props.podId,
        incotermId: props.incotermId,
        quoteDate: props.quoteDate,
      }),
    ])
    if (generation !== ownLoadGeneration) return
    // Browse omits inactive consolidations. Recover only the exact saved ID
    // for historical consultation, without recalculating or reopening it.
    const historicalId = historicalOwnId.value
    let historicalRow: OwnLclConsolidationDto | null = null
    if (historicalId && !own.some((row) => String(row.id).toLowerCase() === historicalId)) {
      try {
        historicalRow = await OwnLclConsolidationService.get(historicalId)
      } catch {
        error.value = 'No se pudo recuperar el consolidado histórico asociado a esta tarifa.'
      }
    }
    if (generation !== ownLoadGeneration || historicalId !== historicalOwnId.value) return
    // Revalidar al resolver: un cambio de POE durante la petición no debe reintroducir propios.
    ownRows.value = ownPoeEligible.value || historicalId
      ? [...own, ...(historicalRow ? [historicalRow] : [])].map((row) => ({ ...row }))
      : []
    coloaderRows.value = coloaders.map((row) => ({ ...row }))
    // Si hay inventario pero ninguna salida elegible, mostrarlo solo como consulta.
    showAllOwnConsolidations.value = ownRows.value.length > 0 && eligibleOwnCount.value === 0
    if (!ownPoeEligible.value && !historicalId) tab.value = 'Coloader'
    if (isAir.value || (!filteredOwn.value.length && filteredColoaders.value.length)) tab.value = 'Coloader'
    else if (historicalOwnId.value && filteredOwn.value.some(isHistoricalOwn)) tab.value = 'Own'
  } catch (e) {
    if (generation === ownLoadGeneration) error.value = e instanceof Error ? e.message : 'No fue posible consultar las fuentes LCL.'
  } finally {
    if (generation === ownLoadGeneration) loading.value = false
  }
}

function cargoForCbm(cbm: number) {
  return [{ description: 'Cotización LCL', units: 1, totalWeightKg: 0, lengthCm: 100, widthCm: 100, heightCm: cbm * 100 }]
}

function mapOwnLines(calculation: OwnLclQuoteCalculationDto, unlistedOrigin = false): LclNormalizedRateLine[] {
  const commercialMarker = props.commercialPlan && isMiamiOwnLclPol(props.polCode, props.polName)
    ? ` · Plan Miami: ${props.commercialPlan} · WHS: ${Math.max(1, Math.trunc(n(props.whsQty)))} · SED: ${props.includeSed ? Math.max(1, Math.trunc(n(props.sedQty))) : 0} · Bonded: ${props.bonded ? 'Sí' : 'No'}`
    : ''
  const sourceMarker = `LCL PROPIO · ConsolidadoId: ${calculation.consolidationId} · Consolidado: #${calculation.consolidationNumber}${commercialMarker}`
  return calculation.lines.map<LclNormalizedRateLine>((line, index) => {
    const type = ownLineType(line.name)
    const normalizedName = normalize(line.name)
    const variable = normalizedName.includes('recolecta') || normalizedName.includes('pickup')
    const fallbackPickupLine = unlistedOrigin && normalizedName.startsWith('recolecta')
    const sourceBasis = normalize(line.chargeBasis)
    const volumeBased = sourceBasis.includes('cbm') || sourceBasis.includes('cft')
    const sourceQuantity = Math.max(0, n(line.quantity))
    // Las líneas planas con cantidad > 1 (por ejemplo 2 SED) deben conservar
    // el total calculado por Pricing. Si se deja solo saleUnit, Pantalla 7 cobra
    // una sola unidad y rompe la regla del cotizador Miami.
    const collapseFixedQuantity = !volumeBased && sourceQuantity > 1
    return {
      key: `own-lcl:${calculation.consolidationId}:${index}`,
      section: sectionForDetail(type, line.name),
      name: fallbackPickupLine
        ? `Recolecta ${props.polName || props.polCode || 'POL seleccionado'} → Shanghai, China`
        : line.name,
      costDetailType: type,
      costType: variable ? 'Variable' : 'Fixed',
      // CFS se cobra por CBM cobrable, igual que el resto de cargos volumétricos del consolidado.
      chargeBasis: normalizedName === 'cfs' ? 'PerChargeableCbm' : ownBasis(line.chargeBasis),
      contextLabel: fallbackPickupLine
        ? `Recolecta ${props.polName || props.polCode} → Shanghai · Referencia Guangzhou`
        : `Consolidado ${calculation.consolidationNumber} · ${calculation.matrixVersion}`,
      notes: fallbackPickupLine
        ? `${sourceMarker} · LCL ORIGEN SIN TARIFA · RECOLECTA OBLIGATORIA · ${props.polName || props.polCode} → Shanghai`
        : volumeBased
          ? sourceMarker
          : `${sourceMarker} · Base: ${line.chargeBasis}; cantidad aplicada: ${sourceQuantity || 1}.`,
      currencyId: props.currencyId,
      currencyName: props.currencyName,
      currencyCode: props.currencyCode,
      costAmount: collapseFixedQuantity ? n(line.costTotal) : n(line.costUnit),
      saleAmount: collapseFixedQuantity ? n(line.saleTotal) : n(line.saleUnit),
      included: true,
      optional: false,
      // Keep the unlisted-origin pickup in the regular Pantalla 7 'Recolecta' group.
      // It is a variable, editable line but must not appear in the extra manual-lines section.
      manual: fallbackPickupLine ? false : variable,
      applyDestinationTax: false,
      destinationTaxRate: 0,
    }
  }).filter((line) => String(props.incotermCode ?? '').trim().toUpperCase() !== 'FCA'
    || !/^(recolecta|pick\s*up)\b/i.test(line.name))
}

function ownSelectionContext() {
  return JSON.stringify([props.polId, props.polCode, props.polName, props.poeId, props.poeCode, props.poeName, props.podId, props.destinationLabel, props.incotermCode, props.requestedCbm, props.cargoLines, props.commercialPlan, props.cargoValue, props.whsQty, props.includeSed, props.sedQty, props.dangerousCargo, props.bonded])
}

async function chooseOwn(row: OwnLclConsolidationDto) {
  if (props.viewOnly || selecting.value) return
  const selectionContext = ownSelectionContext()
  const unavailableReason = ownSelectionBlockReason(row)
  if (unavailableReason) {
    error.value = unavailableReason === 'Otro POL'
      ? 'Este consolidado utiliza otro puerto de origen. Seleccione su POL en Pantalla 3 para cotizarlo.'
      : 'El consolidado propio no corresponde a la ruta comercial seleccionada.'
    return
  }
  if (!ownPoeEligible.value || !ownConsolidationSupportsPoe(row)) {
    error.value = 'El consolidado propio no corresponde a la ruta seleccionada.'
    return
  }
  const destination = destinationCode()
  if (!destination) {
    error.value = 'El destino seleccionado no está soportado por la matriz del consolidado propio.'
    return
  }
  try {
    selecting.value = `Own:${row.id}`
    const cbm = requested()
    const calculation = await OwnLclConsolidationService.calculate(row.id, {
      destinationCode: destination,
      incoterm: props.incotermCode || 'FOB',
      cargoLines: props.cargoLines.length ? props.cargoLines : cargoForCbm(cbm),
      polCode: ownCalculationPolCode(row),
      salePerCbm: null,
      sets: 1,
      hbl: 1,
      pickupCost: 0,
      pickupSale: 0,
      useShanghaiPickupFallback: ownFallback(row),
      discount: 0,
      commercialPlan: props.commercialPlan,
      cargoValue: Math.max(0, n(props.cargoValue)),
      whsQty: Math.max(1, Math.trunc(n(props.whsQty))),
      includeSed: Boolean(props.includeSed),
      sedQty: Math.max(1, Math.trunc(n(props.sedQty))),
      isDangerousCargo: Boolean(props.dangerousCargo),
      isBonded: Boolean(props.bonded),
    })
    const selection: LclRateSourceSelection = {
      kind: 'Own',
      id: row.id,
      label: `${row.name} · POL ${props.polName || props.polCode || row.polName || row.polCode} (consolidado ${row.polName || row.polCode})`,
      requestedCbm: cbm,
      providerId: null,
      providerName: 'Grupo Castro Fallas',
      providerCode: 'GCF',
      carrierId: row.carrierId,
      carrierName: row.carrierName,
      carrierCode: row.carrierCode,
      currencyId: props.currencyId,
      currencyName: props.currencyName,
      currencyCode: props.currencyCode,
      freeDays: 0,
      transitDays: 0,
      validFrom: null,
      validTo: null, // ETD is operational information, not commercial validity.
      includes: [],
      subjectTo: [],
      excludes: [],
      lines: mapOwnLines(calculation, ownFallback(row)),
      totalCost: calculation.totalCost,
      totalSale: calculation.finalSale,
      profitAmount: calculation.profitAmount,
      profitPerCbm: calculation.profitPerCbm,
      profitPercentage: calculation.profitPercentage,
      meetsMinimumMargin: calculation.meetsMinimumMargin,
      matrixVersion: calculation.matrixVersion,
    }
    // Una selección asíncrona no puede aplicar una fuente si el POE cambió.
    if (selectionContext !== ownSelectionContext() || props.viewOnly || !ownPoeEligible.value || !ownConsolidationSupportsPoe(row) || ownSelectionBlockReason(row)) return
    // Hydrate the wizard first; changing modelValue can advance/unmount Pantalla 5.
    emit('select', selection)
    emit('update:modelValue', `Own:${row.id}`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'No fue posible calcular el consolidado seleccionado.'
  } finally {
    selecting.value = ''
  }
}

function mapColoaderLine(line: LclColoaderRateLineDto, rate: LclColoaderRateDto): LclNormalizedRateLine {
  const airVolumeBasis = ['PerCbm', 'PerChargeableCbm', 'PerCft', 'PerChargeableCft'].includes(line.chargeBasis)
  return {
    key: `coloader:${rate.id}:${line.id}`,
    section: sectionForDetail(line.costDetailType, line.name),
    name: isAir.value && line.costDetailType === 'Freight' ? 'Flete Internacional' : line.name,
    costDetailType: line.costDetailType,
    costType: line.costType,
    chargeBasis: isAir.value && (airVolumeBasis || (line.costDetailType === 'Freight' && !['PerKg', 'PerLb', 'Per100Kg', 'PerTon'].includes(line.chargeBasis))) ? 'PerKg' : line.chargeBasis,
    costId: line.costId,
    contextLabel: `${rate.providerName || rate.providerCode || 'Coloader'} · ${rate.rateCode}`,
    notes: [`LCL COLOADER · RateId: ${rate.id}`, line.notes].filter(Boolean).join(' · '),
    currencyId: line.currencyId,
    currencyName: line.currencyName,
    currencyCode: line.currencyCode,
    costAmount: n(line.costAmount),
    saleAmount: n(line.saleAmount),
    included: true,
    optional: line.costType === 'Optional',
    manual: false,
    applyDestinationTax: line.applyDestinationTax,
    destinationTaxRate: n(line.destinationTaxRate),
  }
}

function chooseColoader(rate: LclColoaderRateDto) {
  if (props.viewOnly) return
  const cbm = requested()
  const profit = n(rate.totalSaleAmount) - n(rate.totalCostAmount)
  const selection: LclRateSourceSelection = {
    kind: 'Coloader',
    id: rate.id,
    label: `${rate.providerName || rate.providerCode || 'Coloader'} · ${rate.rateCode}`,
    requestedCbm: cbm,
    providerId: rate.providerId,
    providerName: rate.providerName,
    providerCode: rate.providerCode,
    carrierId: rate.carrierId,
    carrierName: rate.carrierName,
    carrierCode: rate.carrierCode,
    currencyId: rate.currencyId,
    currencyName: rate.currencyName,
    currencyCode: rate.currencyCode,
    freeDays: rate.freeDays,
    transitDays: Number.parseInt(rate.transitTime || '0', 10) || 0,
    validFrom: rate.validFrom,
    validTo: rate.validTo,
    includes: splitTerms(rate.includes).map((name) => isAir.value && /^flete\s+internacional(?:\s+mar[ií]timo)?(?:\s+lcl)?$/i.test(name) ? 'Flete Internacional' : name),
    subjectTo: splitTerms(rate.subjectTo),
    excludes: splitTerms(rate.excludes),
    lines: rate.lines.map((line) => mapColoaderLine(line, rate)),
    totalCost: n(rate.totalCostAmount),
    totalSale: n(rate.totalSaleAmount),
    profitAmount: profit,
    profitPerCbm: profit / cbm,
    profitPercentage: n(rate.marginPercentage),
    meetsMinimumMargin: null,
    matrixVersion: rate.rateCode,
  }
  // The selected provider/agent must reach the wizard before v-model changes the screen.
  emit('select', selection)
  emit('update:modelValue', `Coloader:${rate.id}`)
}

function chooseManualColoader() {
  if (props.viewOnly) return
  const cbm = requested()
  const selection: LclRateSourceSelection = {
    kind: 'Coloader',
    id: 'manual',
    label: 'Coloader · tarifa manual',
    requestedCbm: cbm,
    providerId: null,
    providerName: null,
    providerCode: null,
    carrierId: null,
    carrierName: null,
    carrierCode: null,
    currencyId: props.currencyId,
    currencyName: props.currencyName,
    currencyCode: props.currencyCode,
    freeDays: 0,
    transitDays: 0,
    validFrom: props.quoteDate ?? null,
    validTo: null,
    includes: [],
    subjectTo: [],
    excludes: [],
    lines: [],
    totalCost: 0,
    totalSale: 0,
    profitAmount: 0,
    profitPerCbm: 0,
    profitPercentage: 0,
    meetsMinimumMargin: null,
    matrixVersion: 'MANUAL',
    manual: true,
  }
  emit('select', selection)
  emit('update:modelValue', 'Coloader:manual')
}

function updateCbm(value: string | number | null) {
  if (props.requestedCbmLocked) return
  const minimum = props.commercialPlan ? 0.001 : 1
  emit('update:requestedCbm', Math.max(minimum, n(value)))
}

watch(
  () => [props.modality, props.polId, props.polCode, props.polName, props.poeId, props.poeCode, props.poeName, props.podId, props.incotermId, props.destinationLabel, props.quoteDate],
  () => void load(),
)

watch(
  () => [
    props.commercialPlan,
    props.cargoValue,
    props.whsQty,
    props.includeSed,
    props.sedQty,
    props.dangerousCargo,
    props.bonded,
    JSON.stringify(props.cargoLines),
  ],
  () => {
    // Miami pricing inputs changed: an already selected own consolidation must
    // be recalculated immediately so Pantalla 7 never keeps stale A/B/C/D,
    // NVOCC/LITTLE, insurance, SED, weight/volume or stackability values.
    if (!props.commercialPlan || !String(props.modelValue ?? '').startsWith('Own:')) return
    const selectedId = String(props.modelValue).slice(4)
    const row = ownRows.value.find((item) => String(item.id) === selectedId)
    if (row && !props.viewOnly) void chooseOwn(row)
  },
  { deep: true },
)

watch(ownPoeEligible, (eligible, previous) => {
  if (!eligible) {
    tab.value = 'Coloader'
    ownRows.value = []
  } else if (previous === false) {
    // El catálogo puede resolver el nombre de Balboa después del ID.
    void load()
  }
}, { immediate: true })
watch(historicalOwnId, () => void load())
onMounted(load)
</script>

<template>
  <section class="space-y-4">
    <div class="grid gap-3 lg:grid-cols-[minmax(0,1fr)_210px_auto] lg:items-end">
      <DhSearchInput v-model="search" placeholder="Buscar consolidado, coloader, naviera, ruta o código..." />
      <DhInput :model-value="requestedCbm" type="number" label="CBM cobrable calculado" :disabled="requestedCbmLocked" @update:model-value="updateCbm" />
      <DhButton label="Actualizar tarifas" :icon="RefreshCcw" variant="secondary" :loading="loading" @click="load" />
    </div>

    <div class="flex gap-2 rounded-[22px] border border-[var(--dh-border)] bg-[var(--dh-input)] p-1.5">
      <button v-if="ownPoeEligible || historicalOwnId" type="button" class="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-[16px] px-4 text-sm font-black transition" :class="tab === 'Own' ? 'bg-[var(--dh-card)] text-[var(--dh-primary)] shadow-[var(--dh-shadow-sm)]' : 'text-[var(--dh-text-muted)]'" @click="tab = 'Own'">
        <Ship class="h-4 w-4" /> Consolidados propios <span class="rounded-full bg-black/5 px-2 py-0.5 text-[10px] dark:bg-white/10">{{ filteredOwn.length }}</span>
      </button>
      <button type="button" class="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-[16px] px-4 text-sm font-black transition" :class="tab === 'Coloader' ? 'bg-[var(--dh-card)] text-[var(--dh-primary)] shadow-[var(--dh-shadow-sm)]' : 'text-[var(--dh-text-muted)]'" @click="tab = 'Coloader'">
        <Building2 class="h-4 w-4" /> {{ isAir ? 'Tarifarios aéreos' : 'Coloader' }} <span class="rounded-full bg-black/5 px-2 py-0.5 text-[10px] dark:bg-white/10">{{ filteredColoaders.length }}</span>
      </button>
    </div>

    <div v-if="tab === 'Own' && (ownPoeEligible || historicalOwnId)" class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--dh-border)] px-3 py-2">
      <p class="text-xs font-semibold text-[var(--dh-text-muted)]">{{ showAllOwnConsolidations ? 'Inventario del POE, incluidas salidas vencidas u otros POL. Las rutas comerciales compatibles se pueden cotizar sin importar ETD o capacidad.' : unlistedShanghaiOrigin ? 'POL de China sin tarifa directa: Shanghai como referencia y recolecta editable en Pantalla 7.' : 'Salidas compatibles con el POL seleccionado.' }}</p>
      <button type="button" class="rounded-lg border border-[var(--dh-border)] px-3 py-1.5 text-xs font-bold text-[var(--dh-text)] hover:bg-[var(--dh-input)]" @click="showAllOwnConsolidations = !showAllOwnConsolidations">
        {{ showAllOwnConsolidations ? 'Solo mi ruta' : 'Ver todas las salidas (consulta)' }}
      </button>
    </div>
    <div v-if="error" class="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs font-bold text-amber-700 dark:text-amber-300">{{ error }}</div>
    <div v-if="!loading && ownPoeEligible && ownRows.length && eligibleOwnCount === 0" class="rounded-xl border border-[var(--dh-border)] bg-[var(--dh-input)] px-4 py-3 text-xs font-semibold text-[var(--dh-text-muted)]">No hay salidas compatibles con {{ props.polName || props.polCode || 'el POL seleccionado' }} comercialmente. Se muestran otras salidas del POE solo para consulta.</div>
    <div v-if="tab === 'Own' && filteredOwn.some((row) => !isHistoricalOwn(row) && (ownHasInsufficientCapacity(row) || ownDepartureExpired(row) || ownDepartureBeforeCargo(row) || ownCutoffExpired(row) || ownSelectionBlockReason(row)))" class="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs font-bold text-amber-700 dark:text-amber-300">Puede cotizar un consolidado independientemente de su ETD, corte o capacidad. La cotización no reserva ni confirma espacio: verifique disponibilidad antes de gestionar el embarque. Las salidas de otro POL quedan solo para consulta.</div>

    <div v-if="tab === 'Own'">
      <DhDataTable :columns="ownColumns" :rows="filteredOwn" :loading="loading" empty-text="No hay consolidados propios disponibles para este POL.">
        <template #cell-source="{ row }">
          <div><p class="font-black">{{ row.name }}</p><p class="mt-0.5 text-[11px] font-semibold text-[var(--dh-text-muted)]">{{ row.matrixVersion }} · {{ row.booking || 'Sin booking' }}</p><DhBadge v-if="isHistoricalOwn(row)" class="mt-1" :label="historicalOwnUnavailable(row) ? 'Cerrado · seleccionado en esta tarifa' : 'Seleccionado en esta tarifa aceptada'" :variant="historicalOwnUnavailable(row) ? 'warning' : 'neutral'" /></div>
        </template>
        <template #cell-route="{ row }">
          <div><p class="font-bold">{{ row.polName || row.polCode }} → {{ row.poeName || row.poeCode || 'Panamá' }} / Centroamérica</p><p class="mt-0.5 text-xs text-[var(--dh-text-muted)]">{{ row.carrierName || row.carrierCode || 'Naviera pendiente' }} · ETD {{ row.etd || '—' }}</p></div>
        </template>
        <template #cell-capacity="{ row }">
          <div class="space-y-0.5 text-right">
            <p class="whitespace-nowrap font-black">{{ remainingCbm(row).toFixed(2) }} CBM disponibles</p>
            <p class="whitespace-nowrap text-[10px] font-semibold text-[var(--dh-text-muted)]">{{ approvedCbm(row).toFixed(2) }} aprobados / {{ n(row.maximumCbm).toFixed(2) }} totales</p>
            <DhBadge v-if="!isHistoricalOwn(row) && ownHasInsufficientCapacity(row)" label="Capacidad insuficiente · Solo cotización" variant="warning" />
          </div>
        </template>
        <template #cell-cost="{ row }"><span class="font-black">USD {{ money((n(row.oceanFreight) + n(row.carrierDestinationCostTotal)) / Math.max(n(row.maximumCbm), 1)) }}</span></template>
        <template #cell-action="{ row }">
          <div class="flex justify-end" @click.stop>
            <DhButton class="min-w-[108px]" :label="isHistoricalOwn(row) ? 'Seleccionado' : ownSelectionBlockReason(row) || (modelValue === `Own:${row.id}` ? 'Seleccionado' : 'Seleccionar')" :icon="modelValue === `Own:${row.id}` ? Check : undefined" size="sm" :disabled="viewOnly || Boolean(ownSelectionBlockReason(row))" :loading="selecting === `Own:${row.id}`" @click="chooseOwn(row)" />
          </div>
        </template>
      </DhDataTable>
    </div>

    <div v-else>
      <DhDataTable :columns="coloaderColumns" :rows="filteredColoaders" :loading="loading" :empty-text="isAir ? 'No hay tarifarios aéreos vigentes para esta ruta.' : 'No hay tarifarios LCL de coloader vigentes para esta ruta.'">
        <template #cell-source="{ row }">
          <div><p class="font-black">{{ row.providerName || row.providerCode || 'Coloader' }}</p><p class="mt-0.5 text-[11px] font-semibold text-[var(--dh-text-muted)]">{{ row.rateCode }} · {{ row.carrierName || row.carrierCode || 'Sin naviera' }}</p></div>
        </template>
        <template #cell-route="{ row }"><span class="font-bold">{{ row.polName }} → {{ row.podName || row.poeName }}</span></template>
        <template #cell-validity="{ row }"><div><p class="font-bold">{{ row.validFrom }} – {{ row.validTo }}</p><DhBadge class="mt-1" label="Tarifario LCL" variant="success" /></div></template>
        <template #cell-sale="{ row }">
          <div class="space-y-0.5 text-right">
            <p class="font-black">
              <template v-if="coloaderFreightDisplayRate(row) != null">{{ currencyValue(row) }} {{ money(coloaderFreightDisplayRate(row)) }}</template>
              <template v-else>—</template>
            </p>
            <p class="text-[10px] font-semibold text-[var(--dh-text-muted)]">Total base {{ currencyValue(row) }} {{ money(row.totalSaleAmount) }}</p>
          </div>
        </template>
        <template #cell-action="{ row }">
          <div class="flex justify-end" @click.stop>
            <DhButton :label="modelValue === `Coloader:${row.id}` ? 'Seleccionado' : 'Seleccionar'" :icon="modelValue === `Coloader:${row.id}` ? Check : undefined" size="sm" @click="chooseColoader(row)" />
          </div>
        </template>
      </DhDataTable>

      <div class="mt-4 flex flex-col gap-3 rounded-[22px] border border-dashed border-[rgb(var(--dh-primary-rgb)/0.35)] bg-[rgb(var(--dh-primary-rgb)/0.04)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p class="font-black">{{ isAir ? 'Tarifa aérea manual' : 'Tarifa LCL de coloader manual' }}</p>
          <p class="mt-1 text-xs font-semibold text-[var(--dh-text-muted)]">{{ isAir ? 'Úsela cuando no exista un tarifario aéreo vigente cargado. Podrá indicar proveedor, aerolínea, moneda, flete y líneas en las siguientes pantallas.' : 'Úsela cuando el coloader no tenga un tarifario vigente cargado. Podrá indicar agente, naviera, moneda, flete y líneas en las siguientes pantallas.' }}</p>
        </div>
        <DhButton
          class="shrink-0"
          :label="modelValue === 'Coloader:manual' ? 'Tarifa manual seleccionada' : 'Crear tarifa manual'"
          :icon="modelValue === 'Coloader:manual' ? Check : undefined"
          variant="secondary"
          @click="chooseManualColoader"
        />
      </div>
    </div>
  </section>
</template>
