import { defineStore } from 'pinia'
import type { OperationsCostChecks } from '../services/operationsApi'

export const useOperationsCostStore = defineStore('operations-cost-checks', {
  state: () => ({ checks: {} as Record<string, OperationsCostChecks> }),
  actions: {
    apply(next: OperationsCostChecks, partial = false) {
      const previous = this.checks[next.caseId]
      if (previous && next.version < previous.version) return
      const merge = <T extends { lineId: string }>(current: T[] = [], incoming: T[] = []) => {
        const byId = new Map(current.map(row => [row.lineId, row]))
        if (!partial) return incoming.map(row => {
          const old = byId.get(row.lineId)
          return old && JSON.stringify(old) === JSON.stringify(row) ? old : row
        })
        for (const row of incoming) byId.set(row.lineId, row)
        return [...byId.values()]
      }
      this.checks[next.caseId] = { ...next, items: merge(previous?.items, next.items),
        additionalCosts: merge(previous?.additionalCosts, next.additionalCosts) }
    },
  },
})
