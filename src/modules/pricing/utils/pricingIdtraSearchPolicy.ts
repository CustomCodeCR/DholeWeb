/** An explicit search must be resolved or explicitly cleared before automatic opening. */
export function unresolvedIdtraSearch(search: string, selection: string, reserved: string): boolean {
  return !!search.trim() && !selection && !reserved
}

/** Match Pricing's persisted legacy AIR-LCL evidence; do not classify sea LCL by name alone. */
export function pricingIdtraMode(rate: {
  shipmentMode: string; polCode?: string; poeCode?: string; polName?: string; poeName?: string;
  rateDetails?: Array<{ notes?: string | null; costDetailType: string; chargeBasis: string; quantity: number }>
}): string {
  if (rate.shipmentMode !== 'Lcl') return rate.shipmentMode
  const lines = rate.rateDetails ?? []
  if (lines.some(row => /LCL\s*PROPIO|ConsolidadoId:|Fuente LCL:\s*Propio/i.test(row.notes ?? ''))) return 'Lcl'
  const airportCode = (code?: string) => (code ?? '').toUpperCase().split('_').includes('APT')
  if (airportCode(rate.polCode) && airportCode(rate.poeCode)) return 'AirConsol'
  const airport = (name?: string) => /\([A-Z]{3}\)\s*$/.test(name ?? '')
  const freight = lines.filter(row => row.costDetailType === 'Freight')
  return airport(rate.polName) && airport(rate.poeName) && freight.length > 0 &&
    freight.every(row => ['PerKg', 'PerLb', 'Per100Kg'].includes(row.chargeBasis) && row.quantity > 0)
    ? 'AirConsol' : 'Lcl'
}
