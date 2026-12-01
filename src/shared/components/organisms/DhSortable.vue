<script setup lang="ts">
import { ref } from 'vue'
import { GripVertical, ArrowLeftRight } from 'lucide-vue-next'

export type DhSortableSize = 'compact' | 'small' | 'medium' | 'wide'
export interface DhSortableItem {
  id: string
  disabled?: boolean
  [key: string]: unknown
}

const props = defineProps<{
  modelValue: DhSortableItem[]
  itemLabel?: (item: DhSortableItem, index: number) => string
  layout?: 'list' | 'grid'
  gridColumns?: 2 | 4
  hideHandles?: boolean
  resizable?: boolean
  resizeLabel?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [items: DhSortableItem[]]
  reorder: [items: DhSortableItem[], from: number, to: number]
  resize: [id: string, size: DhSortableSize]
}>()

const draggingIndex = ref<number | null>(null)
const overIndex = ref<number | null>(null)
const gridRoot = ref<HTMLElement | null>(null)
const resizeState = ref<{id:string;pointer:number;startX:number;startSpan:number;columns:number;step:number;size:DhSortableSize|null}|null>(null)
const sizes:DhSortableSize[]=['compact','small','medium','wide']
function itemSize(item:DhSortableItem):unknown{return resizeState.value?.id===item.id&&resizeState.value.size?resizeState.value.size:item.size}
function beginResize(item:DhSortableItem,event:PointerEvent){
  if(!props.resizable||props.layout!=='grid'||props.gridColumns!==4||item.disabled||event.button!==0||!gridRoot.value||resizeState.value)return
  const handle=event.currentTarget as HTMLElement
  const parent=handle.closest('[data-dh-sortable-item]') as HTMLElement|null
  if(!parent)return
  const style=getComputedStyle(gridRoot.value)
  const columns=style.gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length
  if(columns!==2&&columns!==4)return
  const gap=parseFloat(style.columnGap)||0
  const step=(gridRoot.value.clientWidth+gap)/columns
  if(step<=0)return
  const startSpan=Math.max(1,Math.min(columns,Math.round((parent.getBoundingClientRect().width+gap)/step)))
  resizeState.value={id:item.id,pointer:event.pointerId,startX:event.clientX,startSpan,columns,step,size:null}
  handle.setPointerCapture(event.pointerId)
}
function resizeMove(event:PointerEvent){
  const state=resizeState.value
  if(!state||state.pointer!==event.pointerId)return
  const span=Math.max(1,Math.min(state.columns,state.startSpan+Math.round((event.clientX-state.startX)/state.step)))
  state.size=span===state.startSpan?null:state.columns===2?(span===1?'small':'wide'):sizes[span-1]!
}
function finishResize(event:PointerEvent,commit:boolean){
  const state=resizeState.value
  if(!state||state.pointer!==event.pointerId)return
  resizeState.value=null
  const handle=event.currentTarget as HTMLElement
  if(handle.hasPointerCapture(event.pointerId))handle.releasePointerCapture(event.pointerId)
  if(commit&&state.size&&props.resizable&&!props.modelValue.find(item=>item.id===state.id)?.disabled&&props.modelValue.some(item=>item.id===state.id))emit('resize',state.id,state.size)
}
function keyboardResize(item:DhSortableItem,event:KeyboardEvent){
  if(!props.resizable||item.disabled||!['ArrowLeft','ArrowRight'].includes(event.key))return
  event.preventDefault();event.stopPropagation()
  const index=Math.max(0,sizes.indexOf(item.size as DhSortableSize))
  const size=sizes[Math.max(0,Math.min(sizes.length-1,index+(event.key==='ArrowRight'?1:-1)))]!
  if(size!==item.size)emit('resize',item.id,size)
}

function reorder(from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= props.modelValue.length || to >= props.modelValue.length) return
  if (props.modelValue[from]?.disabled) return

  const next = [...props.modelValue]
  const [moved] = next.splice(from, 1)
  if (!moved) return
  next.splice(to, 0, moved)
  emit('update:modelValue', next)
  emit('reorder', next, from, to)
}

function onDragStart(index: number, event: DragEvent) {
  if (props.modelValue[index]?.disabled) {
    event.preventDefault()
    return
  }
  draggingIndex.value = index
  event.dataTransfer?.setData('text/plain', props.modelValue[index]?.id ?? '')
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function onDragOver(index: number, event: DragEvent) {
  if (draggingIndex.value === null) return
  event.preventDefault()
  overIndex.value = index
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
}

function onDrop(index: number, event: DragEvent) {
  if (draggingIndex.value === null) return
  event.preventDefault()
  event.stopPropagation()
  reorder(draggingIndex.value, index)
  draggingIndex.value = null
  overIndex.value = null
}

function onDragEnd() {
  draggingIndex.value = null
  overIndex.value = null
}

function onKeydown(index: number, event: KeyboardEvent) {
  if (!event.altKey || props.modelValue[index]?.disabled) return
  if (event.key === 'ArrowUp' && index > 0) {
    event.preventDefault()
    reorder(index, index - 1)
  }
  if (event.key === 'ArrowDown' && index < props.modelValue.length - 1) {
    event.preventDefault()
    reorder(index, index + 1)
  }
}
</script>

<template>
  <div ref="gridRoot" class="min-w-0" :class="layout === 'grid' ? (gridColumns === 4 ? 'grid gap-3 md:grid-cols-2 xl:grid-cols-4' : 'grid gap-3 lg:grid-cols-2') : 'space-y-2'">
    <slot name="before" :items="modelValue" />

    <template v-for="(item, index) in modelValue" :key="item.id">
      <div
        tabindex="0"
        :draggable="!item.disabled && resizeState===null"
        data-dh-sortable-item
        :aria-label="itemLabel?.(item, index)"
        class="flex min-w-0 items-stretch rounded-[var(--dh-radius-xl)] border bg-[var(--dh-input)] transition focus:outline-none focus:ring-2 focus:ring-[var(--dh-primary)]/40"
        :class="[
          overIndex === index ? 'border-[var(--dh-primary)] dh-bg-primary-soft' : 'border-[var(--dh-border)]',
          draggingIndex === index && 'opacity-50',
          item.disabled && !hideHandles && 'opacity-50',
          layout === 'grid' && gridColumns !== 4 && item.size === 'wide' && 'lg:col-span-2',
          layout === 'grid' && gridColumns === 4 && (itemSize(item) === 'wide' ? 'md:col-span-2 xl:col-span-4' : itemSize(item) === 'medium' ? 'md:col-span-2 xl:col-span-3' : itemSize(item) === 'small' ? 'md:col-span-1 xl:col-span-2' : 'md:col-span-1 xl:col-span-1'),
        ]"
        @dragstart="onDragStart(index, $event)"
        @dragend="onDragEnd"
        @dragover="onDragOver(index, $event)"
        @dragleave="overIndex === index && (overIndex = null)"
        @drop="onDrop(index, $event)"
        @keydown="onKeydown(index, $event)"
      >
        <div v-if="!hideHandles" class="flex w-10 shrink-0 items-center justify-center text-[var(--dh-text-muted)]">
          <GripVertical class="h-4 w-4" />
        </div>
        <div class="min-w-0 flex-1 p-2">
          <slot name="item" :item="item" :index="index" :dragging="draggingIndex === index">
            <span class="text-sm font-semibold text-[var(--dh-text)]">{{ item.id }}</span>
          </slot>
          <div v-if="resizable&&layout==='grid'&&gridColumns===4&&!item.disabled&&!hideHandles" class="mt-1 flex justify-end">
            <button type="button" class="hidden touch-none cursor-ew-resize rounded-[var(--dh-radius-xl)] p-2 text-[var(--dh-text-muted)] transition hover:text-[var(--dh-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--dh-primary)]/40 md:inline-flex" :aria-label="resizeLabel" :title="resizeLabel"
              @dragstart.stop.prevent @pointerdown.stop.prevent="beginResize(item,$event)" @pointermove.stop="resizeMove" @pointerup.stop="finishResize($event,true)" @pointercancel.stop="finishResize($event,false)" @lostpointercapture="finishResize($event,false)" @keydown="keyboardResize(item,$event)">
              <ArrowLeftRight class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <slot name="after" :item="item" :index="index" />
    </template>
  </div>
</template>
