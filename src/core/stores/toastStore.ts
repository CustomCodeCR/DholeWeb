import { onScopeDispose, ref, toRaw } from 'vue'
import { defineStore } from 'pinia'
import { createUuid } from '@/core/utils/id'
import { i18n } from '@/core/i18n'
import { normalizeToastError, safeFeedbackText } from '@/core/api/toastError'

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading'
export interface ToastInput {
  title: string
  message?: string
  type: ToastType
  duration?: number
  action?: { label: string; run: () => void | Promise<void> }
  traceId?: string
}
export interface ToastItem extends ToastInput {
  id: string
  duration: number
  visible: boolean
  revision: number
}

const durations: Record<ToastType, number> = {
  success: 4_000,
  info: 5_000,
  warning: 7_000,
  error: 10_000,
  loading: 0,
}
export const toastText = (key: string, values: Record<string, string | number> = {}) => i18n.global.t('toast.' + key, values)

export const useToastStore = defineStore('toast', () => {
  const items = ref<ToastItem[]>([])
  let generation = 0
  const timers = new Map<string, {
    remaining: number
    started: number
    timeout?: ReturnType<typeof setTimeout>
    paused: boolean
  }>()

  function resume(id: string) {
    const timer = timers.get(id)
    if (!timer || timer.timeout !== undefined) return
    timer.paused = false
    if (!timer.remaining) return
    timer.started = Date.now()
    timer.timeout = setTimeout(() => dismiss(id), timer.remaining)
  }

  function pause(id: string) {
    const timer = timers.get(id)
    if (!timer) return
    timer.paused = true
    if (timer.timeout === undefined) return
    clearTimeout(timer.timeout)
    timer.timeout = undefined
    timer.remaining = Math.max(1, timer.remaining - (Date.now() - timer.started))
  }

  function clearTimer(id: string) {
    clearTimeout(timers.get(id)?.timeout)
    timers.delete(id)
  }

  function start(item: ToastItem, paused = false) {
    timers.set(item.id, { remaining: item.duration, started: 0, paused })
    if (!paused) resume(item.id)
  }

  function promote() {
    let visible = items.value.filter(item => item.visible).length
    while (visible < 3) {
      const next = items.value.find(item => !item.visible && item.type === 'error')
        ?? items.value.find(item => !item.visible)
      if (!next) return
      next.visible = true
      start(next)
      visible++
    }
  }

  function content(input: ToastInput) {
    const message = safeFeedbackText(input.message)
    return {
      ...input,
      title: safeFeedbackText(input.title) || toastText(input.type === 'error' || input.type === 'warning' ? 'failed' : input.type),
      message,
      duration: input.type === 'loading' ? 0 : (input.duration ?? (input.action ? 15_000 : durations[input.type])),
    }
  }

  function same(item: ToastItem, input: ToastInput) {
    return item.type === input.type && item.title === input.title && item.message === input.message
      && item.traceId === input.traceId && toRaw(item.action) === toRaw(input.action)
  }

  function show(input: ToastInput) {
    const next = content(input)
    const duplicate = next.type !== 'loading' && items.value.find(item => same(item, next))
    if (duplicate) return duplicate.id
    const id = createUuid()
    items.value.push({ ...next, id, visible: false, revision: 0 })
    promote()
    return id
  }

  function update(id: string, input: ToastInput) {
    const item = items.value.find(item => item.id === id)
    if (!item) return
    const next = content(input)
    if (next.type !== 'loading' && items.value.some(other => other.id !== id && same(other, next))) {
      dismiss(id)
      return
    }
    const paused = timers.get(id)?.paused
    clearTimer(id)
    Object.assign(item, next, { action: next.action, traceId: next.traceId, revision: item.revision + 1 })
    if (item.visible) start(item, paused)
  }

  function dismiss(id: string) {
    clearTimer(id)
    items.value = items.value.filter(item => item.id !== id)
    promote()
  }

  function clear() {
    generation++
    for (const id of timers.keys()) clearTimer(id)
    items.value = []
  }

  function success(title: string, message?: string) { return show({ title, message, type: 'success' }) }
  function error(title: string, message?: string) { return show({ title, message, type: 'error' }) }
  function warning(title: string, message?: string) { return show({ title, message, type: 'warning' }) }
  function info(title: string, message?: string) { return show({ title, message, type: 'info' }) }
  function loading(title: string, message?: string) { return show({ title, message, type: 'loading' }) }

  function report(cause: unknown, type: 'error' | 'warning', fallback?: string, title?: string) {
    const details = normalizeToastError(cause, fallback)
    const heading = title ?? safeFeedbackText(fallback) ?? toastText(type === 'error' ? 'failed' : 'warning')
    return show({ title: heading, type, ...details, message: details.message === heading ? undefined : details.message })
  }
  function backendError(cause: unknown, fallback?: string, title?: string) {
    return report(cause, 'error', fallback, title)
  }
  function backendWarning(cause: unknown, fallback?: string, title?: string) {
    return report(cause, 'warning', fallback, title)
  }

  async function promise<T>(run: () => Promise<T>, labels: {
    loading: string
    success: string | ((result: T) => ToastInput)
    error: string
  }): Promise<T> {
    const current = generation
    const id = loading(labels.loading)
    try {
      const result = await run()
      update(id, typeof labels.success === 'string' ? { type: 'success', title: labels.success } : labels.success(result))
      return result
    } catch (cause) {
      if (current === generation) {
        const feedback = { type: 'error' as const, title: labels.error, ...normalizeToastError(cause) }
        if (items.value.some(item => item.id === id)) update(id, feedback)
        else show(feedback)
      }
      throw cause
    }
  }

  async function runAction(item: ToastItem) {
    if (!item.action || !items.value.some(current => current.id === item.id)) return
    dismiss(item.id)
    try {
      await item.action.run()
    } catch (cause) {
      backendError(cause)
    }
  }

  onScopeDispose(clear)
  return {
    items, show, update, dismiss, remove: dismiss, clear, pause, resume, success, error,
    warning, info, loading, backendError, backendWarning, promise, runAction,
  }
})
