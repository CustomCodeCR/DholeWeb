import { sharedOperationalCase } from './originOperationalFields.ts'

export const draftDocumentTypes = [
  'BOOKING_REQUEST', 'SHIPPING_ORDER', 'SHIPPING_INSTRUCTIONS', 'HBL', 'PACKING_LIST',
  'PRE_ALERT', 'ARRIVAL_NOTICE', 'DELIVERY_ORDER', 'TRANSPORT_INSTRUCTIONS', 'CARGO_MANIFEST',
] as const

export function buildOperationsDocument(title: string, fields: Array<{ label: string; value: string }>, notes: string) {
  // The shared Reports binder escapes all values. The markup is fixed and never includes user HTML.
  const htmlContent = '<!doctype html><html lang="es"><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;color:#222;font-size:12px;margin:32px}h1{font-size:24px;color:#a80e18}h2{font-size:16px}table{width:100%;border-collapse:collapse}td{padding:10px;border-bottom:1px solid #ddd;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}.label{width:34%;font-weight:bold}.draft{border:2px solid #a80e18;padding:12px;font-weight:bold;color:#a80e18}.notes{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><h1>DHOLE · Operaciones</h1><p class="draft">BORRADOR OPERATIVO GENERADO POR DHOLE · NO EMITIDO</p><h2>{{title}}</h2><table>{{#each fields}}<tr><td class="label">{{label}}</td><td>{{value}}</td></tr>{{/each}}</table><h2>Observaciones</h2><p class="notes">{{notes}}</p><p>No sustituye documentos cuya emisión corresponde a una naviera, autoridad u otro tercero.</p></body></html>'
  return { htmlContent, sampleDataJson: JSON.stringify({ title, fields, notes }), pageSize: 'A4', orientation: 'Portrait' } as const
}

// Explicit allowlist; no UUIDs, internal notes, commercial prices or private data.
export function documentCaseFields(data: Record<string, unknown>, detail: { idtra: string; modalityCode: string; originCountryCode?: string | null; destinationCountryCode?: string | null }, customer: string, quote: string) {
  data = sharedOperationalCase(data)
  const display = (value: unknown): string => {
    if (typeof value === 'string') return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim()) ? '' : value.trim()
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
    if (Array.isArray(value)) return value.map(display).filter(Boolean).join(', ')
    if (value && typeof value === 'object') {
      const row = value as Record<string, unknown>
      return [row.name ?? row.displayName ?? row.label, row.quantity, row.size ?? row.containerSize, row.equipmentName ?? row.equipmentType ?? row.type ?? row.containerType].map(display).filter(Boolean).join(' · ')
    }
    return ''
  }
  const pick = (...keys: string[]) => keys.map(k => display(data[k])).find(Boolean) || ''
  const canonical = (key: string, ...fallback: string[]) => Object.hasOwn(data, key) ? display(data[key]) : pick(...fallback)
  const equipment = Array.isArray(data.equipmentUnits) ? data.equipmentUnits as Record<string, unknown>[] : []
  const equipmentValues = (key: string) => equipment.map((row, i) => display(row?.[key]) ? 'Equipo ' + (i + 1) + ': ' + display(row[key]) : '').filter(Boolean).join(' · ')
  const measure = (value: string, unit: string) => [value, unit].filter(Boolean).join(' ')
  return [
    { label: 'IDTRA', value: detail.idtra }, { label: 'QUO', value: quote },
    { label: 'Cliente', value: customer || pick('clientName') },
    { label: 'Modalidad', value: detail.modalityCode },
    { label: 'Origen / POL', value: canonical('pol','polName') || detail.originCountryCode || '' },
    { label: 'Puerto de entrada / POE', value: canonical('poe','poeName') },
    { label: 'Destino / POD', value: canonical('pod','podName') || detail.destinationCountryCode || '' },
    { label: 'Incoterm', value: canonical('incoterm','incotermName') },
    { label: 'Shipper', value: pick('shipperName','shippers','shipper') },
    { label: 'Consignatario', value: pick('consigneeName','consignee') },
    { label: 'Notify', value: pick('notifyName','notify') },
    { label: 'Naviera / transportista', value: canonical('carrierReference','carrierName','carrier') },
    { label: 'Agente', value: canonical('agentReference','agentName','agent') },
    { label: 'Booking', value: pick('bookingNumber','booking') },
    { label: 'HBL', value: pick('hblNumber','hbl') }, { label: 'MBL', value: pick('mblNumber','mbl') },
    { label: 'Barco', value: canonical('departureVessel','vesselName','vessel') }, { label: 'Viaje', value: canonical('departureVoyage','voyageNumber','voyage') },
    { label: 'ETD', value: canonical('etm','etd') }, { label: 'ETA', value: pick('eta') },
    { label: 'Contenedor', value: Object.hasOwn(data, 'equipmentUnits') ? equipmentValues('containerNumber') : pick('containerNumber','containerNumbers') }, { label: 'Marchamo', value: Object.hasOwn(data, 'equipmentUnits') ? equipmentValues('sealNumber') : pick('sealNumber','sealNumbers') },
    { label: 'Equipo', value: pick('equipment') },
    { label: 'Descripción de la carga', value: pick('cargoDescription') }, { label: 'Bultos', value: pick('packageCount') },
    { label: 'Peso real', value: measure(pick('actualWeightValue'),pick('actualWeightUnit')) },
    { label: 'Peso estimado', value: measure(pick('estimatedWeightValue','weightValue'),pick('estimatedWeightUnit','weightUnit')) },
    { label: 'Volumen', value: measure(pick('volumeValue'),pick('volumeUnit')) },
    { label: 'Referencia cliente / PO', value: pick('clientPoReference','quoteReferences') },
    { label: 'Factura', value: pick('invoiceReference','invoiceNumber') }, { label: 'WHS', value: canonical('whsName','warehouseName','whs') },
    { label: 'Consolidado', value: pick('consolidationReference','consolidationNumber') },
    { label: 'Recolecta', value: pick('pickupAddress') }, { label: 'Entrega', value: pick('destinationAddress') },
  ].map(row => ({ ...row, value: row.value || 'No registrado' }))
}
export function generatedDocumentDepartment(type: string, destination: string | null | undefined, context?: 'TRANSITO'): string {
  if (type === 'ARRIVAL_NOTICE' && context === 'TRANSITO') return 'TRANSITO'
  if (type === 'ARRIVAL_NOTICE' || type === 'DELIVERY_ORDER') {
    const code = destination?.trim().toUpperCase() || ''
    if (!/^[A-Z]{2}$/.test(code)) return 'DOCUMENTACION'
    return code === 'CR' ? 'COSTA_RICA' : code === 'PA' ? 'PANAMA' : 'DESTINO_' + code
  }
  if (type === 'PRE_ALERT' || type === 'CARGO_MANIFEST') return 'TRANSITO'
  if (type === 'HBL' || type === 'PACKING_LIST') return 'DOCUMENTACION'
  return 'COORDINACION_ORIGEN'
}
