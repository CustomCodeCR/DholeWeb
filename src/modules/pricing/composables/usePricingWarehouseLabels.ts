import { ref, watch, type Ref } from 'vue'
import { CatalogItemsService } from '@/core/services/catalogItemsService'
import { useAuthStore } from '@/core/stores/authStore'
import { isUuid, warehouseLabel } from '@/modules/pricing/utils/pricingReviewEvidence'

const warehouseGroups = ['pricing-warehouses', 'warehouses', 'whs', 'fca-warehouses']
export function usePricingWarehouseLabels(ids: Ref<string[]>) {
  const auth = useAuthStore()
  const labels = ref<Record<string, string>>({})
  let generation = 0
  watch(() => ({ values: ids.value, user: auth.userId }), async ({ values }) => {
    const current = ++generation
    labels.value = {}
    const unique = [...new Set(values.filter(value => typeof value === 'string' && isUuid(value)).map(value => value.toLowerCase()))]
    if (!unique.length) return
    const result: Record<string, string> = {}
    // Use the same selectable WHS catalogs as the existing wizard, including compatibility slugs.
    for (const slug of warehouseGroups) {
      try {
        const items = await CatalogItemsService.select({ catalogGroupSlug: slug })
        for (const item of items) {
          const id = item.id.toLowerCase()
          if (!unique.includes(id)) continue
          const name = [item.label, item.value, item.code].find(value => value && !isUuid(value))
          if (name) result[id] = name
        }
      } catch { /* Try the next compatibility catalog. */ }
      if (unique.every(id => result[id])) break
    }
    await Promise.all(unique.filter(id => !result[id]).map(async id => {
      try {
        const item = await CatalogItemsService.getById(id)
        if (!warehouseGroups.includes(item.catalogGroupSlug)) return
        const name = [item.name, item.value, item.code].find(value => value && !isUuid(value))
        if (name) result[id] = name
      } catch { /* Never expose an internal UUID in place of a missing label. */ }
    }))
    if (current === generation) labels.value = result
  }, { immediate: true })
  return (value: string | null | undefined) => warehouseLabel(value, labels.value)
}
