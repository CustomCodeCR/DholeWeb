<script setup lang="ts">
import { DhBadge } from '@/shared/components/atoms'

interface TimelineStep {
  key: string
  id: string
  title: string
  order: number
  total: number
  completed: number
  planned?: number
  stageId?: string
  status?: string
}

withDefaults(defineProps<{
  steps: readonly TimelineStep[]
  idPrefix: string
  enabled?: boolean
  nested?: boolean
}>(), { enabled: true, nested: false })
</script>

<template>
  <div :class="enabled ? ['dh-operational-timeline', nested && 'dh-operational-timeline--nested'] : 'space-y-3'">
    <div v-for="step in steps" :key="step.key" :style="{ order: step.order }"
      class="dh-timeline-heading" :data-timeline-category="step.key" :data-timeline-stage="step.stageId"
      tabindex="-1" :id="idPrefix + '-timeline-' + step.id">
      <span class="dh-timeline-number">{{ step.id }}</span>
      <h2 class="text-base font-bold">{{ step.title }}</h2>
      <DhBadge v-if="step.total" :variant="step.completed === step.total ? 'success' : 'neutral'">{{ step.completed }}/{{ step.total }}</DhBadge>
      <DhBadge v-if="step.planned" variant="neutral">{{ step.planned }} previstas</DhBadge>
      <DhBadge v-if="!step.total && !step.planned" variant="neutral">Sin tareas registradas</DhBadge>
      <DhBadge v-if="step.status" variant="neutral">{{ step.status }}</DhBadge>
    </div>
    <slot />
  </div>
</template>
