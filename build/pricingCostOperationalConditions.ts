import type { Plugin } from 'vite'
import { replaceScopedOptionalCostFunction } from './pricingOptionalCostFunctionScope.ts'

const WIZARD_PATH = '/src/modules/pricing/components/PricingAlternativeWizardCrystal.vue'

function replaceRegexOne(source: string, pattern: RegExp, replacement: string, label: string) {
  const flags = pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g'
  const matches = source.match(new RegExp(pattern.source, flags))
  if ((matches?.length ?? 0) !== 1) {
    throw new Error(
      `[pricingCostOperationalConditions] Expected one ${label}, found ${matches?.length ?? 0}.`,
    )
  }
  pattern.lastIndex = 0
  return source.replace(pattern, replacement)
}

function patchWizard(source: string) {
  let code = source

  code = replaceScopedOptionalCostFunction(
    code,
    `function operationalConditionSelected(condition: string) {
  switch (condition) {
    case 'DangerousCargo':
      return !ltlCargoMode.value && form.dangerousCargo
    case 'Overweight':
      return !ltlCargoMode.value && form.overweight
    case 'MerchantHaulage':
      return form.merchantHaulage
    case 'CarrierHaulage':
      return form.carrierHaulage
    case 'EmptyReturn':
      return form.emptyReturn
    case 'ElectronicSeal':
      return form.electronicSeal
    case 'Anticipado':
      return form.portHandlingMode === 'Anticipado'
    case 'Redestino':
      return form.portHandlingMode === 'Redestino'
    case 'FiscalCargo':
      return pickupLocations.value.some((pickup) => pickup.cargoCondition === 'FiscalCargo')
    case 'NationalizedCargo':
      return pickupLocations.value.some((pickup) => pickup.cargoCondition === 'NationalizedCargo')
    default:
      return false
  }
}

function operationalConditionsFor(line: {
  operationalConditions?: string[] | null
}) {
  return Array.isArray(line.operationalConditions)
    ? line.operationalConditions.filter(Boolean)
    : []
}

function operationalConditionsSatisfied(line: {
  operationalConditions?: string[] | null
}) {
  const conditions = operationalConditionsFor(line)
  if (!conditions.length) return true
  return conditions.every((condition) => operationalConditionSelected(condition))
}

function shouldIncludeOptionalCost(line: {
  id?: string | null
  costId?: string | null
  name?: string | null
  notes?: string | null
  operationalConditions?: string[] | null
}) {
  const automaticCostId = automaticOptionalCostId(line)
  if (automaticCostId && dismissedAutomaticOptionalCostIds.value.has(automaticCostId)) return false

  // Los tarifarios antiguos identifican Anticipado / Redestino por nombre,
  // sin OperationalConditions. No se pueden cobrar ambos ni ignorar el de Ventas.
  const label = normalizeCatalogValue(String(line.name ?? ''))
  const anticipado = label.includes('anticipado')
  const redestino = label.includes('redestino')
  if (anticipado !== redestino) {
    if (form.portHandlingMode !== (anticipado ? 'Anticipado' : 'Redestino')) return false
  } else if (anticipado && redestino) {
    // Un cargo ambiguo que ofrece ambas alternativas no se puede cobrar
    // automáticamente como si fuera uno de los dos servicios.
    return false
  }

  // Las condiciones explícitas de Pricing siempre tienen prioridad, incluidas
  // las reglas de muellaje configuradas desde Costos y recargos.
  return operationalConditionsSatisfied(line)
}`,
    'pricingCostOperationalConditions',
  )

  code = replaceRegexOne(
    code,
    /function syncHaulageOptionalLines\(\) \{[\s\S]*?\n\}(?=\n\nfunction toggleMerchantHaulage)/,
    `function syncHaulageOptionalLines() {
  if (props.viewOnly && props.rateId) return

  rateLines.value.forEach((line) => {
    if (!line.optional || line.detailId || !line.costId) return
    const configured = costs.value.find((cost) => cost.id === line.costId)
    if (!configured) return

    line.included = shouldIncludeOptionalCost({
      ...configured,
      costId: line.costId,
    })
    if (!line.included) line.applyDestinationTax = false
  })
}`,
    'operational condition synchronization',
  )

  code = replaceRegexOne(
    code,
    /const selectableOptionalLines = computed\(\(\) =>[\s\S]*?\n\)\nconst optionalChargeOptions = computed/,
    `const selectableOptionalLines = computed(() =>
  // Mostrar todos los Optional aplicables al contexto. Pantalla 4 solo decide
  // cuáles llegan preseleccionados; desde Pantalla 7 el operativo puede agregar
  // o quitar cualquiera de los cargos opcionales disponibles.
  rateLines.value.filter((line) =>
    line.optional
    && line.costDetailType !== 'Insurance'
    && (Boolean(line.detailId) || lineMatchesPickupCargoCondition(line)),
  ),
)
const optionalChargeOptions = computed`,
    'multimodal optional selector exclusion',
  )

  // No inventar cargos Inland por el botón. Los botones solo activan cargos
  // configurados en Costos y recargos que ya pasaron ruta/naviera/agente/etc.
  code = replaceRegexOne(
    code,
    /\n\s*const addHaulageOption = \(key: string, name: string\) => \{[\s\S]*?\n\s*if \(form\.carrierHaulage\) addHaulageOption\('haulage:carrier', 'Inland GAM Naviera'\)\n/,
    '\n',
    'synthetic haulage fallback',
  )

  return code
}

export function pricingCostOperationalConditions(): Plugin {
  return {
    name: 'dhole-pricing-cost-operational-conditions',
    transform(source, id) {
      if (id.includes('?')) return null
      const normalizedId = id.replaceAll('\\', '/').split('?')[0]
      if (!normalizedId.endsWith(WIZARD_PATH)) return null
      return { code: patchWizard(source), map: null }
    },
  }
}
