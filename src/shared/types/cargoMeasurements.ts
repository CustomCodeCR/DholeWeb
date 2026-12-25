export type CargoMeasurementOverrides = {
  physicalVolumeCbm?: number | null
  chargeableVolumeCbm?: number | null
  physicalWeightKg?: number | null
  chargeableWeightKg?: number | null
  airFactor?: number | null
}
export type CargoMeasurements = {
  overrides: CargoMeasurementOverrides
  physicalVolumeCbm: number
  chargeableVolumeCbm: number
  physicalWeightKg: number
  chargeableWeightKg: number
}
