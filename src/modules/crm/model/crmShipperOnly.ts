/** Only an exclusive Shipper relationship is exempt from commercial assignment. */
export function isShipperOnly(value: unknown): boolean {
  const types = String(value ?? '').split(',').map(type => type.trim().toLowerCase()).filter(Boolean)
  return types.length > 0 && types.every(type => type === 'shipper')
}
