// This is the existing wire code stored in relationshipTypeCode.
export const CUSTOMER_RELATIONSHIP_CODE = 'Cliente'

export function hasCustomerRelationship(value: unknown): boolean {
  return typeof value === 'string' && value.split(',').some(
    code => code.trim().toLowerCase() === CUSTOMER_RELATIONSHIP_CODE.toLowerCase(),
  )
}

export function accountCategoryDefault(type: unknown): string {
  return type === 'NVOCC' ? 'B' : type === 'LITTLE' ? 'A' : 'D'
}
