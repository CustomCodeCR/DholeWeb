/** Maritime provider fields are never applicable to an air quote. Keep all other
 * commercial fields intact, including historical price details and the agent. */
export function withoutMaritimeCarrier<T extends { shipmentMode?: unknown; carrierId?: string | null; carrierName?: string | null; carrierCode?: string | null }>(payload: T): T {
  return payload.shipmentMode === 'Air' || payload.shipmentMode === 'AirConsol'
    ? { ...payload, carrierId: null, carrierName: null, carrierCode: null }
    : payload
}
