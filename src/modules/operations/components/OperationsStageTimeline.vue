<script setup lang="ts">
withDefaults(defineProps<{
  enabled?: boolean
  nested?: boolean
}>(), { enabled: true, nested: false })
</script>

<template>
  <div :class="enabled ? ['dh-operational-timeline', nested && 'dh-operational-timeline--nested'] : 'space-y-3'">
    <slot />
  </div>
</template>
