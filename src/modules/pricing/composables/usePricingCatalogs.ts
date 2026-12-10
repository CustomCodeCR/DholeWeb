import { computed, ref } from 'vue'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'
import type { CostDto, RateDto } from '@/core/interfaces/pricing'
import { maritimeContainerDimensions } from '@/modules/pricing/utils/maritimeContainerCatalog'

export interface PricingCatalogItem {
  id: string
  name: string
  code: string
  slug: string
  value: string
  metadataJson: string | null
}

export interface PricingOption {
  label: string
  value: string
}

export interface ContainerEquipmentDimensions {
  size: string
  kind: string
  kindCode: string
}

export const PRICING_CATALOG_SLUGS = {
  carriers: 'carriers',
  pol: 'pol',
  pod: 'pod',
  poe: 'poe',
  currencies: 'currencies',
  agents: 'agents',
  // containerTypes remains the canonical maritime equipment catalog for backwards compatibility.
  containerTypes: 'container-types',
  containerSizes: 'container-sizes',
  containerKinds: 'container-kinds',
  landEquipmentTypes: 'land-equipment-types',
  landEquipmentSizes: 'land-equipment-sizes',
  landEquipmentKinds: 'land-equipment-kinds',
  importProfiles: 'pricing-imports-profiles',
  incoterms: 'incoterms',
  services: 'pricing-services',
} as const

const agents = ref<PricingCatalogItem[]>([])
const carriers = ref<PricingCatalogItem[]>([])
const currencies = ref<PricingCatalogItem[]>([])
const polPorts = ref<PricingCatalogItem[]>([])
const poePorts = ref<PricingCatalogItem[]>([])
const podPorts = ref<PricingCatalogItem[]>([])
const containerTypes = ref<PricingCatalogItem[]>([])
const containerSizes = ref<PricingCatalogItem[]>([])
const containerKinds = ref<PricingCatalogItem[]>([])
const landEquipmentTypes = ref<PricingCatalogItem[]>([])
const landEquipmentSizes = ref<PricingCatalogItem[]>([])
const landEquipmentKinds = ref<PricingCatalogItem[]>([])
const importProfiles = ref<PricingCatalogItem[]>([])
const incoterms = ref<PricingCatalogItem[]>([])
const services = ref<PricingCatalogItem[]>([])
const loading = ref(false)
const loaded = ref(false)
let activeLoad: Promise<void> | null = null
let catalogRefreshTimer: ReturnType<typeof setTimeout> | null = null
let catalogRefreshInstalled = false
function installCatalogRefresh() {
  if (catalogRefreshInstalled || typeof window === 'undefined') return
  catalogRefreshInstalled = true
  window.addEventListener('dhole:catalog:changed', () => {
    if (!loaded.value && !activeLoad) return
    if (catalogRefreshTimer) clearTimeout(catalogRefreshTimer)
    catalogRefreshTimer = setTimeout(() => {
      catalogRefreshTimer = null
      void loadAll(true).catch(() => { /* retry via REST on reconnect */ })
    }, 200)
  })
}

const legacyKindSlugs: Record<string, string> = {
  DV: 'dry-van',
  HC: 'high-cube',
  OT: 'open-top',
  OS: 'open-side',
  TK: 'tank',
  FR: 'flat-rack',
  NOR: 'nor',
}

function normalize(value: string) {
  return value
    .trim()
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function mapSelectItem(item: CatalogItemSelectDto): PricingCatalogItem {
  const displayName = String(item.label || item.value || item.code).trim()
  const catalogCode = String(item.code || item.value || displayName).trim()

  return {
    id: item.id,
    name: displayName,
    code: catalogCode,
    slug: item.slug || normalize(displayName).replace(/\s+/g, '-'),
    value: String(item.value || ''),
    metadataJson: item.metadataJson ?? null,
  }
}

function canonicalIncotermValue(value: string) {
  const trimmed = value.trim()
  return /^[a-z]{3}$/i.test(trimmed) ? trimmed.toUpperCase() : trimmed
}

function normalizeIncoterm(item: PricingCatalogItem): PricingCatalogItem {
  const businessValue = canonicalIncotermValue(
    item.value.trim() || item.code.trim() || item.name.trim(),
  )
  const code = canonicalIncotermValue(item.code.trim() || businessValue)

  return {
    ...item,
    name: businessValue,
    value: businessValue,
    code,
  }
}

function normalizeCurrency(item: PricingCatalogItem): PricingCatalogItem {
  const isoLabel = [item.value, item.name, item.slug, item.code]
    .map((candidate) => candidate.trim())
    .find((candidate) => /^[a-z]{3}$/i.test(candidate))
    ?.toUpperCase()

  if (!isoLabel) return item

  return {
    ...item,
    name: isoLabel,
    code: isoLabel,
    value: isoLabel,
  }
}

async function loadFirstAvailable(slugs: string[]): Promise<PricingCatalogItem[]> {
  for (const slug of slugs) {
    try {
      const items = await CatalogItemsService.select({ catalogGroupSlug: slug })
      if (items.length > 0) return items.filter((item) => item.isActive !== false).map(mapSelectItem)
    } catch {
      // Try the compatibility slug used by older Config deployments.
    }
  }

  return []
}

async function loadAll(force = false) {
  if (loaded.value && !force) return
  if (activeLoad) {
    if (!force) return activeLoad
    // A realtime invalidation or drawer open during an in-flight load must refresh
    // after that load, not allow its older snapshot to overwrite the latest rows.
    await activeLoad
    return loadAll(true)
  }

  loading.value = true
  activeLoad = (async () => {
    const [
      agentRows,
      carrierRows,
      currencyRows,
      polRows,
      poeRows,
      podRows,
      containerRows,
      containerSizeRows,
      containerKindRows,
      landEquipmentRows,
      landEquipmentSizeRows,
      landEquipmentKindRows,
      profileRows,
      incotermRows,
      serviceRows,
    ] = await Promise.all([
      loadFirstAvailable([PRICING_CATALOG_SLUGS.agents]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.carriers]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.currencies]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.pol, 'ports']),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.poe, 'ports']),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.pod, 'ports']),
      CatalogItemsService.selectMaritimeEquipment().then(items => items.map(mapSelectItem)).catch(() => [] as PricingCatalogItem[]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.containerSizes]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.containerKinds]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.landEquipmentTypes]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.landEquipmentSizes]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.landEquipmentKinds]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.importProfiles]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.incoterms]),
      loadFirstAvailable([PRICING_CATALOG_SLUGS.services]),
    ])

    agents.value = agentRows
    carriers.value = carrierRows
    currencies.value = currencyRows.map(normalizeCurrency)
    polPorts.value = polRows
    poePorts.value = poeRows
    podPorts.value = podRows
    containerTypes.value = containerRows
    containerSizes.value = containerSizeRows
    containerKinds.value = containerKindRows
    landEquipmentTypes.value = landEquipmentRows
    landEquipmentSizes.value = landEquipmentSizeRows
    landEquipmentKinds.value = landEquipmentKindRows
    importProfiles.value = profileRows
    incoterms.value = incotermRows.map(normalizeIncoterm)
    services.value = serviceRows
    loaded.value = true
  })().finally(() => {
    loading.value = false
    activeLoad = null
  })

  return activeLoad
}

function options(items: PricingCatalogItem[]) {
  return items.map((item) => ({
    label: item.name,
    value: item.id,
  }))
}

function nameOptions(items: PricingCatalogItem[]) {
  return items.map((item) => ({
    label: item.name,
    value: item.id,
  }))
}

function findById(items: PricingCatalogItem[], id?: string | null) {
  return items.find((item) => item.id === id)
}

function findByCode(items: PricingCatalogItem[], value?: string | null) {
  const target = normalize(value ?? '')
  if (!target) return undefined

  return items.find((item) =>
    [item.code, item.name, item.slug, item.value].some(
      (candidate) => normalize(candidate) === target,
    ),
  )
}

function compact(value: string) {
  return normalize(value).replace(/[^a-z0-9]/g, '')
}

function equipmentDimensions(item?: PricingCatalogItem | null): ContainerEquipmentDimensions | null {
  if (!item) return null
  const maritime = maritimeContainerDimensions(item)
  if (maritime) return maritime

  if (item.metadataJson) {
    try {
      const metadata = JSON.parse(item.metadataJson) as Record<string, unknown>
      const size = String(metadata.size ?? '').trim()
      const kind = String(metadata.kind ?? '').trim()
      const kindCode = String(metadata.kindCode ?? '').trim().toUpperCase()
      if (size && kind && kindCode) return { size, kind, kindCode }
    } catch {
      // Fall back to the legacy maritime equipment code below.
    }
  }

  const match = compact(item.code || item.value || item.name)
    .toUpperCase()
    .match(/^(20|40|45|48)(DV|HC|OT|OS|TK|FR|NOR)$/)
  if (!match) return null

  const size = match[1]
  const kindCode = match[2]
  if (!size || !kindCode) return null

  return {
    size,
    kindCode,
    kind: legacyKindSlugs[kindCode] ?? kindCode.toLowerCase(),
  }
}

function splitEquipment(
  equipmentId: string | null | undefined,
  equipmentItems: PricingCatalogItem[],
  sizeItems: PricingCatalogItem[],
  kindItems: PricingCatalogItem[],
) {
  const equipment = findById(equipmentItems, equipmentId)
  const dimensions = equipmentDimensions(equipment)
  if (!equipment || !dimensions) {
    return { equipment, size: undefined, kind: undefined }
  }

  const size = sizeItems.find((item) =>
    [item.code, item.value, item.slug].some((candidate) => candidate === dimensions.size),
  )
  const kind = kindItems.find(
    (item) => item.slug === dimensions.kind || item.code.toUpperCase() === dimensions.kindCode,
  )

  return { equipment, size, kind }
}

function equipmentKindsForSize(
  sizeId: string | null | undefined,
  equipmentItems: PricingCatalogItem[],
  sizeItems: PricingCatalogItem[],
  kindItems: PricingCatalogItem[],
) {
  const size = findById(sizeItems, sizeId)
  if (!size) return kindItems

  const sizeCode = size.code || size.value || size.slug
  const allowed = new Set(
    equipmentItems
      .map(equipmentDimensions)
      .filter((dimension): dimension is ContainerEquipmentDimensions => Boolean(dimension))
      .filter((dimension) => dimension.size === sizeCode)
      .map((dimension) => dimension.kindCode),
  )

  return kindItems.filter((kind) => allowed.has(kind.code.toUpperCase()))
}

function resolveEquipment(
  sizeId: string | null | undefined,
  kindId: string | null | undefined,
  equipmentItems: PricingCatalogItem[],
  sizeItems: PricingCatalogItem[],
  kindItems: PricingCatalogItem[],
) {
  const size = findById(sizeItems, sizeId)
  const kind = findById(kindItems, kindId)
  if (!size || !kind) return undefined

  const sizeCode = size.code || size.value || size.slug
  const kindCode = kind.code.toUpperCase()

  return equipmentItems.find((equipment) => {
    const dimensions = equipmentDimensions(equipment)
    return dimensions?.size === sizeCode && dimensions.kindCode === kindCode
  })
}

function splitContainerEquipment(equipmentId?: string | null) {
  return splitEquipment(equipmentId, containerTypes.value, containerSizes.value, containerKinds.value)
}

function containerKindsForSize(sizeId?: string | null) {
  return equipmentKindsForSize(sizeId, containerTypes.value, containerSizes.value, containerKinds.value)
}

function resolveContainerEquipment(sizeId?: string | null, kindId?: string | null) {
  return resolveEquipment(sizeId, kindId, containerTypes.value, containerSizes.value, containerKinds.value)
}

function splitLandEquipment(equipmentId?: string | null) {
  return splitEquipment(
    equipmentId,
    landEquipmentTypes.value,
    landEquipmentSizes.value,
    landEquipmentKinds.value,
  )
}

function landEquipmentKindsForSize(sizeId?: string | null) {
  return equipmentKindsForSize(
    sizeId,
    landEquipmentTypes.value,
    landEquipmentSizes.value,
    landEquipmentKinds.value,
  )
}

function resolveLandEquipment(sizeId?: string | null, kindId?: string | null) {
  return resolveEquipment(
    sizeId,
    kindId,
    landEquipmentTypes.value,
    landEquipmentSizes.value,
    landEquipmentKinds.value,
  )
}

function findBestMatch(
  items: PricingCatalogItem[],
  id: string | null | undefined,
  ...values: Array<string | number | null | undefined>
) {
  const exactId = findById(items, id)
  if (exactId) return exactId

  const candidates = [...new Set(values.map((value) => String(value ?? '').trim()).filter(Boolean))]
  let best: { item: PricingCatalogItem; score: number } | undefined

  for (const item of items) {
    const itemValues = [item.code, item.name, item.slug, item.value]
      .map((value) => normalize(value))
      .filter(Boolean)
    const compactItemValues = itemValues.map(compact)

    for (const candidate of candidates) {
      const normalizedCandidate = normalize(candidate)
      const compactCandidate = compact(candidate)
      if (!normalizedCandidate) continue

      let score = 0
      if (itemValues.includes(normalizedCandidate)) score = 1000
      else if (compactCandidate && compactItemValues.includes(compactCandidate)) score = 950
      else if (
        normalizedCandidate.length >= 3 &&
        itemValues.some(
          (value) => value.includes(normalizedCandidate) || normalizedCandidate.includes(value),
        )
      ) {
        score = 700 + Math.min(normalizedCandidate.length, 100)
      }

      if (!best || score > best.score) best = score > 0 ? { item, score } : best
    }
  }

  return best?.item
}

export function usePricingCatalogs(refreshOnLoad = false) {
  installCatalogRefresh()
  function resolveRateLabels(rate: RateDto): RateDto {
    const label = (
      items: PricingCatalogItem[],
      id: string | null | undefined,
      fallback?: string | null,
    ) => items.find((item) => item.id === id)?.name || fallback || '—'

    const incoterm = incoterms.value.find((item) => item.id === rate.incotermId)
    const equipmentCatalog =
      rate.shipmentMode === 'Ftl' || rate.shipmentMode === 'Ltl'
        ? landEquipmentSizes.value
        : containerTypes.value

    return {
      ...rate,
      agentName: label(agents.value, rate.agentId, rate.agentName),
      carrierName: label(carriers.value, rate.carrierId, rate.carrierName),
      polName: label(polPorts.value, rate.polId, rate.polName),
      poeName: label(poePorts.value, rate.poeId, rate.poeName),
      podName: label(podPorts.value, rate.podId, rate.podName),
      containerTypeName: label(equipmentCatalog, rate.containerTypeId, rate.containerTypeName),
      incotermName: incoterm?.value || canonicalIncotermValue(rate.incotermName ?? ''),
      incotermCode: incoterm?.code || canonicalIncotermValue(rate.incotermCode ?? ''),
      currencyName: label(currencies.value, rate.currencyId, rate.currencyName),
      currencyCode:
        currencies.value.find((item) => item.id === rate.currencyId)?.code || rate.currencyCode,
    }
  }

  function resolveCostLabels(cost: CostDto): CostDto {
    const portCatalog =
      cost.portRole === 'Pol'
        ? polPorts.value
        : cost.portRole === 'Poe'
          ? poePorts.value
          : cost.portRole === 'Pod'
            ? podPorts.value
            : [...polPorts.value, ...poePorts.value, ...podPorts.value]
    const currency = currencies.value.find((item) => item.id === cost.currencyId)
    const resolveRelations = (
      relations: CostDto['carriers'],
      items: PricingCatalogItem[],
    ) =>
      (relations ?? []).map((relation) => {
        const current = items.find((item) => item.id === relation.id)
        return current
          ? { id: current.id, name: current.name, code: current.code }
          : {
              ...relation,
              name: relation.name || relation.code || relation.id,
            }
      })

    return {
      ...cost,
      agentName: agents.value.find((item) => item.id === cost.agentId)?.name || cost.agentName,
      carrierName:
        carriers.value.find((item) => item.id === cost.carrierId)?.name || cost.carrierName,
      portName: portCatalog.find((item) => item.id === cost.portId)?.name || cost.portName,
      polName: polPorts.value.find((item) => item.id === cost.polId)?.name || cost.polName,
      polCode: polPorts.value.find((item) => item.id === cost.polId)?.code || cost.polCode,
      poeName: poePorts.value.find((item) => item.id === cost.poeId)?.name || cost.poeName,
      poeCode: poePorts.value.find((item) => item.id === cost.poeId)?.code || cost.poeCode,
      podName: podPorts.value.find((item) => item.id === cost.podId)?.name || cost.podName,
      podCode: podPorts.value.find((item) => item.id === cost.podId)?.code || cost.podCode,
      currencyName: currency?.name || cost.currencyName,
      currencyCode: currency?.code || cost.currencyCode,
      pols: resolveRelations(cost.pols, polPorts.value),
      poes: resolveRelations(cost.poes, poePorts.value),
      pods: resolveRelations(cost.pods, podPorts.value),
      carriers: resolveRelations(cost.carriers, carriers.value),
      agents: resolveRelations(cost.agents, agents.value),
      services: (cost.services ?? []).map((costService) => {
        const current = services.value.find((item) => item.id === costService.id)
        return current
          ? { id: current.id, name: current.name, code: current.code }
          : costService
      }),
      incoterms: (cost.incoterms ?? []).map((costIncoterm) => {
        const current = incoterms.value.find((item) => item.id === costIncoterm.id)
        return current
          ? { id: current.id, name: current.value, code: current.code }
          : {
              ...costIncoterm,
              name: canonicalIncotermValue(costIncoterm.name ?? ''),
              code: canonicalIncotermValue(costIncoterm.code ?? ''),
            }
      }),
    }
  }

  return {
    agents,
    carriers,
    currencies,
    polPorts,
    poePorts,
    podPorts,
    containerTypes,
    containerSizes,
    containerKinds,
    landEquipmentTypes,
    landEquipmentSizes,
    landEquipmentKinds,
    importProfiles,
    incoterms,
    services,
    loading,
    loaded,
    agentOptions: computed(() => options(agents.value)),
    carrierOptions: computed(() => options(carriers.value)),
    currencyOptions: computed(() => nameOptions(currencies.value)),
    polOptions: computed(() => options(polPorts.value)),
    poeOptions: computed(() => options(poePorts.value)),
    podOptions: computed(() => options(podPorts.value)),
    containerOptions: computed(() => options(containerTypes.value)),
    containerSizeOptions: computed(() => options(containerSizes.value)),
    containerKindOptions: computed(() => options(containerKinds.value)),
    // FTL furgones are the items configured in the land-equipment-sizes catalog.
    landEquipmentOptions: computed(() => options(landEquipmentSizes.value)),
    landEquipmentSizeOptions: computed(() => options(landEquipmentSizes.value)),
    landEquipmentKindOptions: computed(() => options(landEquipmentKinds.value)),
    profileOptions: computed(() => options(importProfiles.value)),
    incotermOptions: computed(() => options(incoterms.value)),
    serviceOptions: computed(() => options(services.value)),
    loadAll: (force = refreshOnLoad) => loadAll(force),
    findById,
    findByCode,
    findBestMatch,
    equipmentDimensions,
    splitContainerEquipment,
    containerKindsForSize,
    resolveContainerEquipment,
    splitLandEquipment,
    landEquipmentKindsForSize,
    resolveLandEquipment,
    resolveRateLabels,
    resolveCostLabels,
  }
}
