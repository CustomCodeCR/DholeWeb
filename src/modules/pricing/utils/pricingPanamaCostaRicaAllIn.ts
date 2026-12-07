import type { CatalogItemSelectDto } from '@/core/interfaces/catalogs'

type Port = Partial<Pick<CatalogItemSelectDto, 'code' | 'slug' | 'label' | 'value' | 'metadataJson'>> | null | undefined

function normalized(value: string | null | undefined): string {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
}

function metadataCountryCode(port: Port): string {
  if (!port?.metadataJson) return ''
  try {
    const parsed: unknown = JSON.parse(port.metadataJson)
    if (typeof parsed !== 'object' || !parsed || !('countryCode' in parsed)) return ''
    const code = (parsed as { countryCode?: unknown }).countryCode
    return typeof code === 'string' ? normalized(code).trim() : ''
  } catch {
    return ''
  }
}

function belongsToCountry(port: Port, expected: 'PA' | 'CR'): boolean {
  if (!port) return false
  const country = metadataCountryCode(port)
  if (country) {
    return expected === 'PA'
      ? ['PA', 'PAN', 'PANAMA'].includes(country)
      : ['CR', 'CRI', 'COSTA RICA'].includes(country)
  }
  const description = normalized([port.value, port.label, port.slug, port.code].filter(Boolean).join(' '))
  const code = normalized(port.code).trim()
  if (/^[A-Z]{2}[A-Z0-9]{3}$/.test(code)) return code.startsWith(expected)
  if (expected === 'PA') {
    return /\bPANAMA\b/.test(description)
      || ['PA', 'PAN', 'PANAMA'].includes(code) || code.startsWith('PA-') || /^PA[A-Z0-9]{3,}$/.test(code)
  }
  return /\bCOSTA RICA\b/.test(description)
    || code === 'CR' || code.startsWith('CR-') || /^CR[A-Z0-9]{3,}$/.test(code)
}

/**
 * ALL IN is a PDF/commercial presentation mode, not an additional charge.
 * Mandatory only for FCL with a multimodal route, independently for each MultiQUO alternative. Legacy export name retained.
 */
export function shouldUseFclPanamaCostaRicaAllIn(route: {
  modality: string | null | undefined
  shipmentMode: string | null | undefined
  poe: Port
  pod: Port
}): boolean {
  if (normalized(route.shipmentMode).trim() !== 'FCL') return false
  // The legacy synthetic POE represents Panama, never a separate country.
  // Modality and persisted flags cannot override the country pair.
  const poe = normalized([route.poe?.code, route.poe?.slug, route.poe?.label, route.poe?.value].filter(Boolean).join(' ')).replaceAll('_', ' ')
  const panamaPoe = belongsToCountry(route.poe, 'PA')
    || (!metadataCountryCode(route.poe) && /\bMULTIMODAL VIA PANAMA\b/.test(poe))
  return Boolean(panamaPoe && route.pod
    && (metadataCountryCode(route.pod) || [route.pod.code, route.pod.label, route.pod.value, route.pod.slug].some(value => Boolean(value?.trim())))
    && !belongsToCountry(route.pod, 'PA'))
}

type SavedCommercialRate = Pick<import('@/core/interfaces/pricing').RateDto,
  'useAllInPresentation' | 'manualAllInPresentation' | 'shipmentMode' | 'poeCode' | 'poeName' | 'podCode' | 'podName' |
  'currencyCode' | 'currencyName' | 'exchangeRateApplied' | 'exchangeRateSale' | 'rateDetails'>

export function savedRateUsesAllIn(rate: SavedCommercialRate | null | undefined): boolean {
  if (!rate) return false
  if (typeof rate.manualAllInPresentation === 'boolean') return rate.manualAllInPresentation
  if (normalized(rate.shipmentMode).trim() !== 'FCL') return false
  // Historical flags may have been set by the superseded destination-only rule.
  return shouldUseFclPanamaCostaRicaAllIn({
    modality: null, shipmentMode: rate.shipmentMode,
    poe: { code: rate.poeCode, label: rate.poeName },
    pod: { code: rate.podCode ?? undefined, label: rate.podName ?? undefined },
  })
}

function commercialIso(code: string, name: string): string {
  const c = normalized(code).trim(), n = normalized(name).trim()
  if (c === 'USD' || c === 'CRC') return c
  if (n.includes('USD')) return 'USD'
  if (n.includes('CRC') || n.includes('COLON')) return 'CRC'
  return c
}

/** Read only the persisted server projection used by the PDF, not wizard costs. */
export function savedAllInSummary(rate: SavedCommercialRate | null | undefined) {
  if (!rate || !savedRateUsesAllIn(rate)) return null
  const target = commercialIso(rate.currencyCode, rate.currencyName)
  const fx = Number(rate.exchangeRateApplied) > 0 ? Number(rate.exchangeRateApplied) : Number(rate.exchangeRateSale)
  if (!target || rate.rateDetails.some(line => typeof line.showOnClientPdf !== 'boolean')) return null
  const visible = rate.rateDetails.filter(line => line.showOnClientPdf)
  if (!visible.length) return null
  let subtotal = 0, tax = 0
  for (const line of visible) {
    const source = commercialIso(line.currencyCode, line.currencyName)
    const factor = source === target ? 1 : fx > 0 && source === 'USD' && target === 'CRC' ? fx
      : fx > 0 && source === 'CRC' && target === 'USD' ? 1 / fx : null
    if (factor === null || !Number.isFinite(factor) || typeof line.commercialSaleSubtotal !== 'number'
      || typeof line.commercialTaxAmount !== 'number' || !Number.isFinite(line.commercialSaleSubtotal)
      || !Number.isFinite(line.commercialTaxAmount)) return null
    subtotal += line.commercialSaleSubtotal * factor
    tax += line.commercialTaxAmount * factor
  }
  const money = (value: number) => Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100
  return { currency: target, subtotal: money(subtotal), tax: money(tax), total: money(money(subtotal) + money(tax)) }
}
