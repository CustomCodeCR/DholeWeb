export interface CargoInsuranceSettings {
  costPercentage: number
  costMinimumAmount: number
  salePercentage: number
  saleMinimumAmount: number
}

const insuranceDescription = /Seguro de carga · valor (?:carga|FOB) USD [0-9]+(?:[.,][0-9]+)?(?: · flete USD [0-9]+(?:[.,][0-9]+)? · valor asegurado 110% USD [0-9]+(?:[.,][0-9]+)?)? · (?:venta |tasa )?[0-9]+(?:[.,][0-9]+)?% · mínimo USD [0-9]+(?:[.,][0-9]+)?(?: · costo [0-9]+(?:[.,][0-9]+)?% · mínimo costo USD [0-9]+(?:[.,][0-9]+)?)?(?: · (?:porcentaje manual|mínimo manual|tarifa manual))*/gi

export function isGeneratedCargoInsurance(notes?: string | null) {
  return Boolean(String(notes ?? '').match(insuranceDescription))
}

export function calculateCargoInsurance(cargoValue: number, settings: CargoInsuranceSettings) {
  const value = Math.max(0, Number(cargoValue) || 0)
  return {
    insuredValue: roundMoney(value),
    cost: roundMoney(Math.max(value * settings.costPercentage / 100, settings.costMinimumAmount)),
    sale: roundMoney(Math.max(value * settings.salePercentage / 100, settings.saleMinimumAmount)),
  }
}

export function cargoInsuranceNote(cargoValue: number, settings: CargoInsuranceSettings) {
  return `Seguro de carga · valor carga USD ${roundMoney(cargoValue).toFixed(2)} · venta ${settings.salePercentage}% · mínimo USD ${settings.saleMinimumAmount.toFixed(2)} · costo ${settings.costPercentage}% · mínimo costo USD ${settings.costMinimumAmount.toFixed(2)}`
}

export function replaceCargoInsuranceNote(notes: string | null | undefined, cargoValue: number, settings: CargoInsuranceSettings) {
  const manual = String(notes ?? '').replace(insuranceDescription, '').replace(/(?:\s*·\s*){2,}/g, ' · ').replace(/^[\s·]+|[\s·]+$/g, '')
  return [cargoInsuranceNote(cargoValue, settings), manual].filter(Boolean).join(' · ')
}


function roundMoney(value: number) { return Math.round((value + Number.EPSILON) * 100) / 100 }
