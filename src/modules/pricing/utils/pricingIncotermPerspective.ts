import type { RateOperationType } from '@/core/interfaces/pricing'

const ICC_INCOTERM_CODES = new Set([
  'EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP',
])

/** Resolve an ICC term from Config codes or labels without treating opaque IDs
 * (e.g. INC-2026-005) as Incoterms and without matching partial words. */
export function normalizeIncotermCode(code?: string | null, displayName?: string | null): string {
  for (const candidate of [code, displayName]) {
    const value = String(candidate ?? '').trim().toUpperCase()
    if (ICC_INCOTERM_CODES.has(value)) return value
    const match = value.match(/(?:^|[^A-Z])(EXW|FCA|FAS|FOB|CFR|CIF|CPT|CIP|DAP|DPU|DDP)(?=$|[^A-Z])/)
    if (match) return match[1]!
  }
  return String(code || displayName || '').trim().toUpperCase()
}

export type InlandBillingParty = 'Exporter' | 'Importer' | 'Both' | 'ByAgreement'

/**
 * ICC Incoterms retain their meaning in all trade directions:
 * EXW = buyer normally arranges collection; DDP = seller delivers duty paid.
 * A change in the party for whom Dhole prepares the quotation changes the
 * client's cost exposure, NOT the underlying contractual Incoterm.
 */
export function inlandBillingParty(
  operation: RateOperationType,
  incoterm: string,
): InlandBillingParty {
  if (operation === 'TransitDomestic') return 'Both' // Hybrid; each stop can override.
  const code = incoterm.trim().toUpperCase()
  if (code === 'EXW') return 'Importer'
  if (code === 'DDP') return 'Exporter'
  return 'ByAgreement' // Never infer responsibility from a partial transport leg.
}

export function incotermOperationExplanation(
  operation: RateOperationType,
  incoterm: string,
): string {
  const code = incoterm.trim().toUpperCase()
  if (operation === 'TransitDomestic') {
    return 'Tránsito / doméstico: operación híbrida. Asigne el responsable de cada tramo y punto; el Incoterm no cambia de significado.'
  }
  if (operation === 'Import' && code === 'EXW')
    return 'Importación EXW: el importador/comprador normalmente contrata transporte y recolección desde origen.'
  if (operation === 'Export' && code === 'DDP')
    return 'Exportación DDP: el exportador/vendedor normalmente asume entrega y despacho hasta el destino pactado.'
  if (code === 'EXW')
    return 'EXW: el comprador normalmente contrata la recolección. Cotizar como exportación no cambia esa obligación.'
  if (code === 'DDP')
    return 'DDP: el vendedor normalmente asume la entrega. Cotizar como importación no cambia esa obligación.'
  return 'La operación define la perspectiva comercial; distribuya los cargos según el Incoterm pactado y el tramo contratado.'
}

export type IncotermCostSection =
  | 'pickup_origin' | 'origin_charges' | 'international_freight'
  | 'destination_charges' | 'delivery_destination'
const SECTIONS: IncotermCostSection[] = [
  'pickup_origin', 'origin_charges', 'international_freight',
  'destination_charges', 'delivery_destination',
]
const BUYER_SECTIONS: Record<string, IncotermCostSection[]> = {
  EXW: SECTIONS,
  FCA: ['international_freight', 'destination_charges', 'delivery_destination'],
  FAS: ['international_freight', 'destination_charges', 'delivery_destination'],
  FOB: ['international_freight', 'destination_charges', 'delivery_destination'],
  CFR: ['destination_charges', 'delivery_destination'],
  CIF: ['destination_charges', 'delivery_destination'],
  CPT: ['destination_charges', 'delivery_destination'],
  CIP: ['destination_charges', 'delivery_destination'],
  DAP: ['destination_charges'], // Import clearance/duties remain buyer obligations.
  DPU: ['destination_charges'],
  DDP: [],
}

/** Cost sections for the party being quoted, not a renamed or inverted Incoterm. */
export function incotermClientSections(
  operation: RateOperationType,
  code: string,
  fallback: IncotermCostSection[] = ['international_freight'],
): IncotermCostSection[] {
  if (operation === 'TransitDomestic') return [...SECTIONS] // Hybrid, manually split costs.
  const buyerSections = BUYER_SECTIONS[normalizeIncotermCode(code)] ?? fallback
  if (operation === 'Import') return [...buyerSections]
  return SECTIONS.filter(section => !buyerSections.includes(section))
}

export function incotermClientPaysMainTransport(
  operation: RateOperationType,
  code: string,
): boolean {
  return incotermClientSections(operation, code).includes('international_freight')
}

/**
 * Visual indicator only. The Incoterm describes the usual contractual party
 * paying a block, not which services Dhole may contract or bill separately.
 * NEVER use this value to hide/delete stored RateDetails or alter their amounts.
 */
export type IncotermSectionApplicability = 'client' | 'other-party' | 'mixed' | 'unknown'
type VisualSection = IncotermCostSection | 'agent' | 'insurance'
const VISUAL_SECTIONS: readonly IncotermCostSection[] = [
  'pickup_origin', 'origin_charges', 'international_freight',
  'destination_charges', 'delivery_destination',
]
// Per section in VISUAL_SECTIONS: B=buyer, S=seller, M=mixed by exact place/charge.
const CONTRACTUAL_PARTY: Record<string, string> = {
  EXW: 'BBBBB',
  FCA: 'MMBBB',
  FAS: 'SMBBB',
  FOB: 'SSBBB',
  CFR: 'SSSMB',
  CIF: 'SSSMB',
  CPT: 'SSSMM',
  CIP: 'SSSMM',
  DAP: 'SSSMS',
  DPU: 'SSSMS',
  DDP: 'SSSSS',
}

export function incotermSectionApplicability(
  operation: RateOperationType,
  incoterm: string,
  section: VisualSection,
): IncotermSectionApplicability {
  if (operation !== 'Import' && operation !== 'Export') return 'unknown'
  const term = normalizeIncotermCode(incoterm)
  const mapping = CONTRACTUAL_PARTY[term]
  if (!mapping || section === 'agent') return 'unknown'
  // Insurance stays optional in other terms; under CIF/CIP the seller must
  // document coverage, but the importer must not be billed a second premium.
  if (section === 'insurance') {
    if (term !== 'CIF' && term !== 'CIP') return 'mixed'
    return operation === 'Export' ? 'client' : 'other-party'
  }
  const index = VISUAL_SECTIONS.indexOf(section)
  if (index < 0) return 'unknown'
  const party = mapping[index]
  if (party === 'M') return 'mixed'
  return party === (operation === 'Import' ? 'B' : 'S') ? 'client' : 'other-party'
}


/** Use one module-initialized predicate in every Vite-transformed Pricing wizard. */
const MARITIME_ONLY_INCOTERM_CODES = new Set(['FAS', 'FOB', 'CFR', 'CIF'])
export function isMaritimeOnlyIncoterm(code: string): boolean {
  return MARITIME_ONLY_INCOTERM_CODES.has(normalizeIncotermCode(code))
}

/** Illustrative named-place route; independent of pricing charge inclusion and persistence. */
export function incotermRouteVisualization(code: string, modality: string, shipmentMode = '') {
  const term = normalizeIncotermCode(code)
  if (!ICC_INCOTERM_CODES.has(term)) return null
  const token = (value: unknown) => String(value ?? '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const mode = token(modality)
  const shipment = token(shipmentMode)
  // Transport selection is authoritative; shipment code is the fallback for restored drafts.
  const resolvedMode = ['MULTIMODAL','MULTIMODALTRANSPORT'].includes(mode) ? 'Multimodal'
    : ['MARITIME','MARITIMO','SEA','OCEAN','TRANSPORTEMARITIMO'].includes(mode) ? 'Maritime'
    : ['AIR','AEREO','AIRFREIGHT','TRANSPORTEAEREO'].includes(mode) ? 'Air'
    : ['LAND','TERRESTRE','ROAD','TRANSPORTETERRESTRE'].includes(mode) ? 'Land'
    : ['FTL','LTL'].includes(shipment) ? 'Land'
    : ['AIR','AIRCONSOL','AEREO','AEREOCONSOL','AIRCARGO'].includes(shipment) ? 'Air'
    : ['FCL','LCL','RORO','BREAKBULK'].includes(shipment) ? 'Maritime' : ''
  const maritimeOnly = isMaritimeOnlyIncoterm(term)
  // A valid multimodal Incoterm never becomes incompatible just because
  // transport metadata is still loading. Use neutral logistics nodes until resolved.
  if (maritimeOnly && (resolvedMode === 'Air' || resolvedMode === 'Land')) return null
  modality = resolvedMode || (maritimeOnly ? 'Maritime' : '')
  const maritime = modality === 'Maritime' || modality === 'Multimodal'
  const nodes = [
    { key: 'prepare', label: 'Mercancía preparada', icon: 'package' },
    { key: 'seller', label: 'Vendedor', icon: 'factory' },
    { key: 'carrier', label: 'Transportista / lugar pactado', icon: 'truck' },
    ...(maritime ? [
      { key: 'alongside', label: 'Al costado del buque', icon: 'port' },
      { key: 'onboard', label: 'A bordo del buque', icon: 'ship' },
    ] : [{ key: 'departure', label: modality === 'Air' ? 'Aeropuerto de salida' : modality === 'Land' ? 'Salida / frontera' : 'Punto de salida', icon: modality === 'Air' ? 'plane' : modality === 'Land' ? 'truck' : 'package' }]),
    { key: 'freight', label: 'Transporte principal', icon: maritime ? 'ship' : modality === 'Air' ? 'plane' : modality === 'Land' ? 'truck' : 'package' },
    { key: 'arrival', label: maritime ? 'Puerto de destino' : modality === 'Air' ? 'Aeropuerto de destino' : modality === 'Land' ? 'Llegada / frontera' : 'Punto de llegada', icon: maritime ? 'port' : modality === 'Air' ? 'plane' : modality === 'Land' ? 'truck' : 'package' },
    { key: 'delivery', label: 'Lugar de destino pactado', icon: 'warehouse' },
    { key: 'unloaded', label: 'Mercancía descargada', icon: 'package' },
  ]
  const rules: Record<string, { name: string; cost: string; risk: string; description: string }> = {
    EXW: { name: 'En fábrica', cost: 'seller', risk: 'seller', description: 'El vendedor pone la carga a disposición en el lugar convenido, sin cargarla. El comprador asume desde allí el transporte, el riesgo y los trámites de exportación e importación.' },
    FCA: { name: 'Franco transportista', cost: 'carrier', risk: 'carrier', description: 'El vendedor entrega al transportista designado por el comprador en el punto pactado y despacha la exportación. Si la entrega es en sus instalaciones, carga la mercancía; en otro lugar, la entrega lista para descargar.' },
    FAS: { name: 'Franco al costado del buque', cost: 'alongside', risk: 'alongside', description: 'El vendedor entrega la carga al costado del buque en el puerto de embarque y despacha la exportación. Desde allí el comprador asume el riesgo y el transporte.' },
    FOB: { name: 'Franco a bordo', cost: 'onboard', risk: 'onboard', description: 'El vendedor entrega la mercancía a bordo del buque en origen y despacha la exportación. El comprador asume el riesgo y el flete desde el embarque.' },
    CFR: { name: 'Costo y flete', cost: 'arrival', risk: 'onboard', description: 'El vendedor paga el flete hasta el puerto de destino pactado, pero el riesgo pasa al comprador cuando la mercancía queda a bordo del buque en origen. No exige seguro del vendedor.' },
    CIF: { name: 'Costo, seguro y flete', cost: 'arrival', risk: 'onboard', description: 'El vendedor contrata el flete y el seguro exigido hasta el puerto de destino pactado. El riesgo pasa al comprador a bordo del buque en origen.' },
    CPT: { name: 'Transporte pagado hasta', cost: 'delivery', risk: 'carrier', description: 'El vendedor paga el transporte hasta el destino pactado; el riesgo pasa al comprador al entregar la carga al transportista contratado en origen, normalmente el primero. No exige seguro del vendedor.' },
    CIP: { name: 'Transporte y seguro pagados hasta', cost: 'delivery', risk: 'carrier', description: 'El vendedor paga el transporte y el seguro exigido hasta el destino pactado; el riesgo pasa al comprador al entregar la carga al transportista contratado en origen, normalmente el primero.' },
    DAP: { name: 'Entregada en lugar', cost: 'delivery', risk: 'delivery', description: 'El vendedor lleva la carga hasta el destino pactado, lista para descargar. El comprador asume la descarga, el despacho de importación y los tributos.' },
    DPU: { name: 'Entregada en lugar descargada', cost: 'unloaded', risk: 'unloaded', description: 'El vendedor entrega la mercancía descargada en el destino pactado. El comprador asume el despacho de importación y los tributos.' },
    DDP: { name: 'Entregada con derechos pagados', cost: 'delivery', risk: 'delivery', description: 'El vendedor entrega la carga en el destino pactado, lista para descargar, y asume los trámites y tributos de importación. El comprador normalmente realiza la descarga.' },
  }
  const rule = rules[term]!
  return {
    term, name: rule.name, description: rule.description, nodes,
    costIndex: nodes.findIndex(node => node.key === rule.cost),
    riskIndex: nodes.findIndex(node => node.key === rule.risk),
  }
}

/** Visual cost responsibility only; the handover node is shared by both parties. */
export function incotermRouteNodeActive(index: number, costIndex: number, operation: string): boolean {
  if (operation === 'Import') return index >= costIndex
  if (operation === 'Export') return index <= costIndex
  return false
}
