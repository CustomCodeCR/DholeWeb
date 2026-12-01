export const draftDocumentTypes = [
  'BOOKING_REQUEST', 'SHIPPING_ORDER', 'SHIPPING_INSTRUCTIONS', 'HBL', 'PACKING_LIST',
  'PRE_ALERT', 'ARRIVAL_NOTICE', 'DELIVERY_ORDER', 'TRANSPORT_INSTRUCTIONS', 'CARGO_MANIFEST',
] as const

export function buildOperationsDraft(title: string, fields: Array<{ label: string; value: string }>, notes: string) {
  // The shared Reports binder escapes all values. The markup is fixed and never includes user HTML.
  const htmlContent = '<!doctype html><html lang="es"><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;color:#222;font-size:12px;margin:32px}h1{font-size:24px;color:#a80e18}h2{font-size:16px}table{width:100%;border-collapse:collapse}td{padding:10px;border-bottom:1px solid #ddd;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}.label{width:34%;font-weight:bold}.draft{border:2px solid #a80e18;padding:12px;font-weight:bold;color:#a80e18}.notes{white-space:pre-wrap;overflow-wrap:anywhere}</style></head><body><h1>DHOLE · Operaciones</h1><p class="draft">BORRADOR INTERNO · NO VÁLIDO COMO DOCUMENTO OFICIAL NI PARA EMISIÓN AUTOMÁTICA</p><h2>{{title}}</h2><table>{{#each fields}}<tr><td class="label">{{label}}</td><td>{{value}}</td></tr>{{/each}}</table><h2>Observaciones</h2><p class="notes">{{notes}}</p><p>Validar todos los datos y requisitos con el emisor autorizado antes de utilizar este documento.</p></body></html>'
  return { htmlContent, sampleDataJson: JSON.stringify({ title, fields, notes }), pageSize: 'A4', orientation: 'Portrait' } as const
}
