export const SYSTEM_OPTIONS = [
  { value: 'erp', label: 'Dhole ERP' },
  { value: 'courier', label: 'Dhole Courier' },
  { value: 'cloud', label: 'Dhole Cloud' },
  { value: 'x4', label: 'Dhole X4' },
]
export function systemLabel(code: string) {
  return SYSTEM_OPTIONS.find(option => option.value === code)?.label ?? code
}
