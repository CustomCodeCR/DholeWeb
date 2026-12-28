const categories: Record<string, string> = {
  origincharge: 'Origen', destinationcharge: 'Destino', agentcharge: 'Agente',
  '2': 'Origen', '3': 'Destino', '7': 'Agente', '1': 'Flete',
  pickuporigin: 'Recolecta', deliverydestination: 'Entrega',
  freight: 'Flete', flete: 'Flete', inlandtransport: 'Transporte terrestre',
  pickup: 'Recolecta', pickupcharge: 'Recolecta', delivery: 'Entrega', deliverycharge: 'Entrega',
  customscharge: 'Aduanas', documentation: 'Documentación', documentcharge: 'Documentación',
  insurance: 'Seguro', insurancecharge: 'Seguro', other: 'Otros', othercharge: 'Otros',
}
const bases: Record<string, string> = {
  pershipment: 'Por embarque', percontainer: 'Por contenedor', perdocument: 'Por documento',
  perchargeablecbm: 'Por CBM cobrable', percbm: 'Por CBM', percft: 'Por CFT',
  perkg: 'Por kg', perchargeablekg: 'Por kg cobrable', perlb: 'Por libra', perton: 'Por tonelada',
  perunit: 'Por unidad', perpallet: 'Por tarima', perpackage: 'Por bulto',
  perservice: 'Por servicio', perteu: 'Por TEU', perpickup: 'Por recolecta', perchargeablecft: 'Por CFT cobrable', per100kg: 'Por 100 kg',
  perday: 'Por día', perhour: 'Por hora', flat: 'Monto fijo', fixed: 'Monto fijo',
  percentage: 'Porcentaje', pertruck: 'Por camión', pertrip: 'Por viaje',
}
function normalize(value: unknown) { return String(value ?? '').trim().toLowerCase().replace(/[\s_-]/g, '') }
export function costCategoryLabel(value: unknown) { return categories[normalize(value)] ?? 'Categoría por confirmar' }
export function chargeBasisLabel(value: unknown) { return bases[normalize(value)] ?? 'Unidad por confirmar' }
