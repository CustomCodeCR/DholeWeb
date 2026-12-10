type EquipmentIdentity = { code?: string | null; slug?: string | null; name?: string | null } | null | undefined

export function isSpecialMaritimeEquipment(item: EquipmentIdentity): boolean {
  if (!item) return false
  return [item.code, item.slug, item.name].some(value => {
    const code = (value ?? '').trim().toUpperCase().replace(/[\s_-]+/g, '')
    return code === 'RORO' || code === 'BREAKBULK'
  })
}

export type SpecialMaritimeFreightBasis = 'PerShipment' | 'PerCbm'
export type SpecialMaritimeCargoLine = { quantity: number; lengthCm: number; widthCm: number; heightCm: number }

export function specialMaritimePhysicalCbm(lines: readonly SpecialMaritimeCargoLine[]): number {
  if (!lines.length) throw new RangeError('Se requieren dimensiones')
  return lines.reduce((sum, line) => {
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0 ||
        ![line.lengthCm, line.widthCm, line.heightCm].every(n => Number.isFinite(n) && n > 0))
      throw new RangeError('Dimensiones y cantidad deben ser positivas')
    const total = sum + line.quantity * line.lengthCm * line.widthCm * line.heightCm / 1_000_000
    if (!Number.isFinite(total)) throw new RangeError('Volumen inválido')
    return total
  }, 0)
}

export function specialMaritimeFreightQuantity(basis: SpecialMaritimeFreightBasis, volumeCbm: number): number {
  if (basis === 'PerShipment') return 1
  if (basis !== 'PerCbm' || !Number.isFinite(volumeCbm) || volumeCbm <= 0) throw new RangeError('Base o volumen inválido')
  return volumeCbm
}

// A total is only editable outside the line editor when exactly one line exists.
// Its unit weight is derived without rounding, so quantity × weight remains exact.
export function specialMaritimeUnitWeightForTotal(totalKg: number, quantity: number): number {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new RangeError('Cantidad inválida')
  return Math.max(0, Number.isFinite(totalKg) ? totalKg : 0) / quantity
}

export function specialMaritimeFreightLineBasis(stored: string | null | undefined, selected: SpecialMaritimeFreightBasis): SpecialMaritimeFreightBasis {
  return stored === 'PerCbm' || stored === 'PerShipment' ? stored : selected
}

export function specialMaritimeContainerChargeAllowed(basis: string | null | undefined): boolean {
  return basis !== 'PerContainer' && basis !== 'PerTeu'
}
