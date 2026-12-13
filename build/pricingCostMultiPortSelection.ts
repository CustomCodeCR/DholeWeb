import type { Plugin } from 'vite'

const FORM_PATH = '/src/modules/pricing/components/PricingCostFormDrawer.vue'
const SERVICE_PATH = '/src/core/services/pricingService.ts'

function replaceOne(source: string, anchor: string, replacement: string, label: string) {
  const count = source.split(anchor).length - 1
  if (count !== 1) {
    throw new Error(`[pricingCostMultiPortSelection] Expected one ${label}, found ${count}.`)
  }
  return source.replace(anchor, replacement)
}

function replaceRegexOne(source: string, pattern: RegExp, replacement: string, label: string) {
  const matches = source.match(
    new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g'),
  )
  if ((matches?.length ?? 0) !== 1) {
    throw new Error(
      `[pricingCostMultiPortSelection] Expected one ${label}, found ${matches?.length ?? 0}.`,
    )
  }
  return source.replace(pattern, replacement)
}

function patchPricingService(source: string) {
  const anchor = `  async createCost(payload: CreateCostRequest): Promise<string> {`
  const methods = `  async getCostRoutePorts(costId: string): Promise<{
    polIds: string[]
    poeIds: string[]
    podIds: string[]
    carrierIds: string[]
    agentIds: string[]
  }> {
    const response = await callEndpoint<unknown>({
      method: 'GET',
      path: \`/api/pricing/costs/\${costId}/route-ports\`,
    })
    const value = unwrapApiResponse<{
      polIds?: string[]
      poeIds?: string[]
      podIds?: string[]
      carrierIds?: string[]
      agentIds?: string[]
    }>(response as never)
    return {
      polIds: Array.isArray(value.polIds) ? value.polIds : [],
      poeIds: Array.isArray(value.poeIds) ? value.poeIds : [],
      podIds: Array.isArray(value.podIds) ? value.podIds : [],
      carrierIds: Array.isArray(value.carrierIds) ? value.carrierIds : [],
      agentIds: Array.isArray(value.agentIds) ? value.agentIds : [],
    }
  },

  async replaceCostRoutePorts(
    costId: string,
    payload: {
      polIds: string[]
      poeIds: string[]
      podIds: string[]
      carrierIds: string[]
      agentIds: string[]
    },
  ): Promise<void> {
    await callEndpoint<unknown, typeof payload>(
      { method: 'PUT', path: \`/api/pricing/costs/\${costId}/route-ports\` },
      { body: payload },
    )
  },

${anchor}`
  return replaceOne(source, anchor, methods, 'pricing service createCost anchor')
}

function patchCostForm(source: string) {
  let code = source

  const partyStateAnchor = `  carrierId: props.cost?.carrierId ?? '',
  agentId: props.cost?.agentId ?? '',`
  const partyStateReplacement = `${partyStateAnchor}
  carrierIds: props.cost?.carriers?.map((item) => item.id)
    ?? (props.cost?.carrierId ? [String(props.cost.carrierId)] : []) as string[],
  agentIds: props.cost?.agents?.map((item) => item.id)
    ?? (props.cost?.agentId ? [String(props.cost.agentId)] : []) as string[],`
  code = replaceOne(code, partyStateAnchor, partyStateReplacement, 'party selection state')

  const stateAnchor = `  portId: props.cost?.portId ?? '',
  polId: props.cost?.polId ?? (props.cost?.portRole === 'Pol' ? (props.cost?.portId ?? '') : ''),
  poeId: props.cost?.poeId ?? (props.cost?.portRole === 'Poe' ? (props.cost?.portId ?? '') : ''),
  podId: props.cost?.podId ?? (props.cost?.portRole === 'Pod' ? (props.cost?.portId ?? '') : ''),`
  const stateReplacement = `${stateAnchor}
  polIds: props.cost?.pols?.map((item) => item.id)
    ?? ((props.cost?.polId ?? (props.cost?.portRole === 'Pol' ? props.cost?.portId : null))
      ? [String(props.cost?.polId ?? props.cost?.portId)]
      : []) as string[],
  poeIds: props.cost?.poes?.map((item) => item.id)
    ?? ((props.cost?.poeId ?? (props.cost?.portRole === 'Poe' ? props.cost?.portId : null))
      ? [String(props.cost?.poeId ?? props.cost?.portId)]
      : []) as string[],
  podIds: props.cost?.pods?.map((item) => item.id)
    ?? ((props.cost?.podId ?? (props.cost?.portRole === 'Pod' ? props.cost?.portId : null))
      ? [String(props.cost?.podId ?? props.cost?.portId)]
      : []) as string[],`
  code = replaceOne(code, stateAnchor, stateReplacement, 'route selection state')

  const validationAnchor = `  if (scopeIncludes('Pol') && !form.polId) return false
  if (scopeIncludes('Poe') && !form.poeId) return false
  if (scopeIncludes('Pod') && !form.podId) return false`
  const validationReplacement = `  if (scopeIncludes('Pol') && form.polIds.length === 0) return false
  if (scopeIncludes('Poe') && form.poeIds.length === 0) return false
  if (scopeIncludes('Pod') && form.podIds.length === 0) return false`
  code = replaceOne(code, validationAnchor, validationReplacement, 'route validation')

  const agentWatchAnchor = `      form.carrierId = ''
      return`
  const agentWatchReplacement = `      form.carrierId = ''
      form.carrierIds = []
      return`
  code = replaceOne(code, agentWatchAnchor, agentWatchReplacement, 'agent party watcher')

  const partyClearAnchor = `    form.agentId = ''
    if (associationType === 'None') form.carrierId = ''`
  const partyClearReplacement = `    form.agentId = ''
    form.agentIds = []
    if (associationType === 'None') {
      form.carrierId = ''
      form.carrierIds = []
    }`
  code = replaceOne(code, partyClearAnchor, partyClearReplacement, 'party type watcher cleanup')

  const watchAnchor = `    if (scope !== 'Any') form.portId = ''
    if (!scope.includes('Pol')) form.polId = ''
    if (!scope.includes('Poe')) form.poeId = ''
    if (!scope.includes('Pod')) form.podId = ''`
  const watchReplacement = `    if (scope !== 'Any') form.portId = ''
    if (!scope.includes('Pol')) {
      form.polId = ''
      form.polIds = []
    }
    if (!scope.includes('Poe')) {
      form.poeId = ''
      form.poeIds = []
    }
    if (!scope.includes('Pod')) {
      form.podId = ''
      form.podIds = []
    }`
  code = replaceOne(code, watchAnchor, watchReplacement, 'route scope watcher')

  const partySelectedAnchor = `  const carrier = selected(catalogs.carriers.value, form.carrierId)
  const agent = selected(catalogs.agents.value, form.agentId)`
  const partySelectedReplacement = `  const carrier = selected(catalogs.carriers.value, form.carrierIds[0] ?? '')
  const agent = selected(catalogs.agents.value, form.agentIds[0] ?? '')`
  code = replaceOne(code, partySelectedAnchor, partySelectedReplacement, 'first party for legacy contract')

  const selectedAnchor = `  const pol = selected(catalogs.polPorts.value, form.polId)
  const poe = selected(catalogs.poePorts.value, form.poeId)
  const pod = selected(catalogs.podPorts.value, form.podId)`
  const selectedReplacement = `  const pol = selected(catalogs.polPorts.value, form.polIds[0] ?? '')
  const poe = selected(catalogs.poePorts.value, form.poeIds[0] ?? '')
  const pod = selected(catalogs.podPorts.value, form.podIds[0] ?? '')`
  code = replaceOne(code, selectedAnchor, selectedReplacement, 'first route ports for legacy contract')

  const partyValidationAnchor = `    (isAgentCost.value && !agent) ||
    (isCarrierCost.value && !carrier) ||`
  const partyValidationReplacement = `    (isAgentCost.value && form.agentIds.length === 0) ||
    (isCarrierCost.value && form.carrierIds.length === 0) ||`
  code = replaceOne(code, partyValidationAnchor, partyValidationReplacement, 'party validation')

  const submitAnchor = `    if (props.cost) await PricingService.updateCost(props.cost.id, payload)
    else await PricingService.createCost(payload)`
  const submitReplacement = `    let savedCostId = props.cost?.id ?? ''
    if (props.cost) await PricingService.updateCost(props.cost.id, payload)
    else savedCostId = await PricingService.createCost(payload)

    await PricingService.replaceCostRoutePorts(savedCostId, {
      polIds: scopeIncludes('Pol') ? [...form.polIds] : [],
      poeIds: scopeIncludes('Poe') ? [...form.poeIds] : [],
      podIds: scopeIncludes('Pod') ? [...form.podIds] : [],
      carrierIds: isCarrierCost.value ? [...form.carrierIds] : [],
      agentIds: isAgentCost.value ? [...form.agentIds] : [],
    })`
  // Since the SRM payee feature, the raw cost form tracks persistedCostId to
  // safely retry a failed payee update. Preserve that idempotency while
  // attaching multi-port / multi-party selections before saving the payee.
  const payeeSubmitAnchor = `    if (persistedCostId) await PricingService.updateCost(persistedCostId, payload)
    else persistedCostId = await PricingService.createCost(payload)`
  const payeeSubmitReplacement = `${payeeSubmitAnchor}

    await PricingService.replaceCostRoutePorts(persistedCostId, {
      polIds: scopeIncludes('Pol') ? [...form.polIds] : [],
      poeIds: scopeIncludes('Poe') ? [...form.poeIds] : [],
      podIds: scopeIncludes('Pod') ? [...form.podIds] : [],
      carrierIds: isCarrierCost.value ? [...form.carrierIds] : [],
      agentIds: isAgentCost.value ? [...form.agentIds] : [],
    })`
  code = code.includes(payeeSubmitAnchor)
    ? replaceOne(code, payeeSubmitAnchor, payeeSubmitReplacement, 'cost submit with SRM payee')
    : replaceOne(code, submitAnchor, submitReplacement, 'cost submit')

  const mountedAnchor = `onMounted(catalogs.loadAll)`
  const mountedReplacement = `onMounted(async () => {
  await catalogs.loadAll()
  if (!props.cost?.id) return

  const hasEmbeddedSelections =
    Array.isArray(props.cost.pols)
    || Array.isArray(props.cost.poes)
    || Array.isArray(props.cost.pods)
    || Array.isArray(props.cost.carriers)
    || Array.isArray(props.cost.agents)

  // Las relaciones embebidas pueden ser parciales (por ejemplo, los puertos
  // llegan pero las navieras no). Consultar siempre la tabla de asociaciones.
  // Conservar valores existentes si la API todavía no soporta route-ports.
  const embeddedPolIds = props.cost.pols?.map((item) => item.id) ?? (form.polId ? [form.polId] : [])
  const embeddedPoeIds = props.cost.poes?.map((item) => item.id) ?? (form.poeId ? [form.poeId] : [])
  const embeddedPodIds = props.cost.pods?.map((item) => item.id) ?? (form.podId ? [form.podId] : [])
  const embeddedCarrierIds = props.cost.carriers?.map((item) => item.id) ?? (form.carrierId ? [form.carrierId] : [])
  const embeddedAgentIds = props.cost.agents?.map((item) => item.id) ?? (form.agentId ? [form.agentId] : [])
  form.polIds = embeddedPolIds
  form.poeIds = embeddedPoeIds
  form.podIds = embeddedPodIds
  form.carrierIds = embeddedCarrierIds
  form.agentIds = embeddedAgentIds

  try {
    const routePorts = await PricingService.getCostRoutePorts(props.cost.id)
    form.polIds = routePorts.polIds.length ? [...routePorts.polIds] : embeddedPolIds
    form.poeIds = routePorts.poeIds.length ? [...routePorts.poeIds] : embeddedPoeIds
    form.podIds = routePorts.podIds.length ? [...routePorts.podIds] : embeddedPodIds
    form.carrierIds = routePorts.carrierIds.length ? [...routePorts.carrierIds] : embeddedCarrierIds
    form.agentIds = routePorts.agentIds.length ? [...routePorts.agentIds] : embeddedAgentIds

    if (form.agentIds.length) form.associationType = 'Agent'
    else if (form.carrierIds.length) form.associationType = 'Carrier'
    else form.associationType = 'None'
  } catch {
    // Backward-compatible fallback while an older Pricing API is being replaced during deploy.
    form.polIds = embeddedPolIds
    form.poeIds = embeddedPoeIds
    form.podIds = embeddedPodIds
    form.carrierIds = embeddedCarrierIds
    form.agentIds = embeddedAgentIds
  }
})`
  const supplierMountedAnchor = `onMounted(() => {
  void catalogs.loadAll()
  void loadSupplierOptions()
  void loadSrmPayee()
})`
  const payeeMountedAnchor = `onMounted(() => {
  void catalogs.loadAll()
  void loadSrmPayee()
})`
  code = code.includes(supplierMountedAnchor)
    ? replaceOne(code, supplierMountedAnchor,
      mountedReplacement.replace('  await catalogs.loadAll()',
        '  await catalogs.loadAll()\n  void loadSupplierOptions()\n  void loadSrmPayee()'),
      'cost form mounted hydration including supplier options and SRM payee')
    : code.includes(payeeMountedAnchor)
    ? replaceOne(code, payeeMountedAnchor,
      mountedReplacement.replace('  await catalogs.loadAll()',
        '  await catalogs.loadAll()\n  void loadSrmPayee()'),
      'cost form mounted hydration including SRM payee')
    : replaceOne(code, mountedAnchor, mountedReplacement, 'cost form mounted hydration')

  code = replaceRegexOne(
    code,
    /<DhSelect\s+v-if="isAgentCost"\s+v-model="form\.agentId"[\s\S]*?\/>/,
    `<PricingMultiSelect
          v-if="isAgentCost"
          v-model="form.agentIds"
          :options="catalogs.agentOptions.value"
          label="Agentes"
          placeholder="Seleccione uno o varios agentes"
          empty-text="No hay agentes disponibles."
          search-placeholder="Buscar agente..."
        />`,
    'agent selector',
  )

  code = replaceRegexOne(
    code,
    /<DhSelect\s+v-else-if="isCarrierCost"\s+v-model="form\.carrierId"[\s\S]*?\/>/,
    `<PricingMultiSelect
          v-else-if="isCarrierCost"
          v-model="form.carrierIds"
          :options="catalogs.carrierOptions.value"
          label="Navieras"
          placeholder="Seleccione una o varias navieras"
          empty-text="No hay navieras disponibles."
          search-placeholder="Buscar naviera..."
        />`,
    'carrier selector',
  )

  code = replaceRegexOne(
    code,
    /<DhSelect\s+v-if="scopeIncludes\('Pol'\)"\s+v-model="form\.polId"[\s\S]*?\/>/,
    `<PricingMultiSelect
          v-if="scopeIncludes('Pol')"
          v-model="form.polIds"
          :options="catalogs.polOptions.value"
          label="POL · Puertos de origen"
          placeholder="Seleccione uno o varios POL"
          empty-text="No hay puertos POL disponibles."
        />`,
    'POL selector',
  )

  code = replaceRegexOne(
    code,
    /<DhSelect\s+v-if="scopeIncludes\('Poe'\)"\s+v-model="form\.poeId"[\s\S]*?\/>/,
    `<PricingMultiSelect
          v-if="scopeIncludes('Poe')"
          v-model="form.poeIds"
          :options="catalogs.poeOptions.value"
          label="POE · Puertos de entrada"
          placeholder="Seleccione uno o varios POE"
          empty-text="No hay puertos POE disponibles."
        />`,
    'POE selector',
  )

  code = replaceRegexOne(
    code,
    /<DhSelect\s+v-if="scopeIncludes\('Pod'\)"\s+v-model="form\.podId"[\s\S]*?\/>/,
    `<PricingMultiSelect
          v-if="scopeIncludes('Pod')"
          v-model="form.podIds"
          :options="catalogs.podOptions.value"
          label="POD · Puertos de destino"
          placeholder="Seleccione uno o varios POD"
          empty-text="No hay puertos POD disponibles."
        />`,
    'POD selector',
  )

  return code
}

export function pricingCostMultiPortSelection(): Plugin {
  return {
    name: 'dhole-pricing-cost-multi-port-selection',
    enforce: 'pre',
    transform(source, id) {
      if (id.includes('?')) return null
      const normalizedId = id.replaceAll('\\\\', '/').split('?')[0]
      if (normalizedId.endsWith(FORM_PATH)) return { code: patchCostForm(source), map: null }
      if (normalizedId.endsWith(SERVICE_PATH)) return { code: patchPricingService(source), map: null }
      return null
    },
  }
}