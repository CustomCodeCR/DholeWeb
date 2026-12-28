<script setup lang="ts">
withDefaults(defineProps<{
  steps?: readonly { key: string; id: string; title: string; order: number; stageId?: string }[]
  idPrefix?: string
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
    </div>
    <slot />
  </div>
</template>
