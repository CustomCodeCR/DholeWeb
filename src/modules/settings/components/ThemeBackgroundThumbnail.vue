<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { usePersonalAppearanceStore } from '@/core/stores/personalAppearanceStore'

const props = defineProps<{ backgroundId: string | null }>()
const store = usePersonalAppearanceStore()
const root = ref<HTMLElement>()
const visible = ref(false)
const url = ref<string>()
let observer: IntersectionObserver | undefined

onMounted(() => {
  if (!root.value || typeof IntersectionObserver === 'undefined') {
    visible.value = true
    return
  }
  observer = new IntersectionObserver(([entry]) => {
    visible.value = entry?.isIntersecting === true
  })
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

watch([visible, () => props.backgroundId], async ([shown, id], _, onCleanup) => {
  let cancelled = false
  let objectUrl: string | undefined
  onCleanup(() => {
    cancelled = true
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  })
  url.value = undefined
  if (!shown || !id) return
  try {
    const image = await store.image(id, true)
    if (!image || cancelled) return
    url.value = objectUrl = URL.createObjectURL(image)
  } catch { /* Keep the color swatch visible when a thumbnail is unavailable. */ }
})
</script>

<template>
  <div ref="root" class="relative h-24 overflow-hidden rounded-[var(--dh-radius-sm)]">
    <img v-if="url" :src="url" alt="" decoding="async" class="h-full w-full object-cover" />
  </div>
</template>
