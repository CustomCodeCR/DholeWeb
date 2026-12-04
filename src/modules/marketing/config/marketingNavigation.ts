export interface MarketingLocalizedText {
  es: string
  en: string
}
const text = (es: string, en: string): MarketingLocalizedText => ({ es, en })
export const MARKETING_GROUPS = [
  { label: null, title: text('Firmas de correo', 'Email signatures'), items: [
    { key: 'design-email-signatures', label: 'Firmas de correo', icon: 'file', title: text('Firmas de correo', 'Email signatures'), description: text('Administra y genera firmas corporativas.', 'Manage and generate corporate signatures.') },
  ] },
] as const
export type MarketingSectionKey = (typeof MARKETING_GROUPS)[number]['items'][number]['key']
export const MARKETING_SECTION_KEYS = MARKETING_GROUPS.flatMap(group => group.items.map(item => item.key))
export function isMarketingSection(value: unknown): value is MarketingSectionKey {
  return typeof value === 'string' && (MARKETING_SECTION_KEYS as readonly string[]).includes(value)
}
export function localizeMarketing(value: MarketingLocalizedText, locale: string) {
  return locale === 'en' ? value.en : value.es
}
export function getMarketingSectionDefinition(key: MarketingSectionKey) {
  for (const group of MARKETING_GROUPS) {
    const item = group.items.find(entry => entry.key === key)
    if (item) return { group, item }
  }
  return null
}
