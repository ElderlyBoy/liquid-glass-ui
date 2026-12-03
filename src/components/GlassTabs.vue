<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { GlassMaterialKind, GlassSize } from '@/types'
import type { GlassMaterialTuning } from '@/engine/materials'
import type { GlassOption, GlassSnapshotRoot } from '@/components/shared'
import { GLASS_SIZES } from '@/design/sizes'
import { Spring, getSpringSystem } from '@/engine/physics'
import { useGlassSurface, useSpringTuning, type GlassMotionTuning } from '@/composables'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    items: readonly GlassOption[]
    modelValue?: string
    /** 非受控模式的初始值；仅在 modelValue 未提供时生效 */
    defaultValue?: string
    size?: GlassSize
    material?: GlassMaterialKind
    snapshotRoot?: GlassSnapshotRoot
    disabled?: boolean
    orientation?: 'horizontal' | 'vertical'
    materialTuning?: GlassMaterialTuning
    motion?: GlassMotionTuning
  }>(),
  {
    modelValue: undefined,
    defaultValue: undefined,
    size: 'medium',
    material: 'clear',
    disabled: false,
    orientation: 'horizontal',
    materialTuning: undefined,
    motion: undefined,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

const hostRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const innerRef = ref<HTMLElement | null>(null)
const lensHostRef = ref<HTMLElement | null>(null)
const lensCanvasRef = ref<HTMLCanvasElement | null>(null)
const tabRefs = ref<HTMLElement[]>([])

/** 非受控模式内部状态；受控模式不会用它覆盖 props.modelValue */
const internalValue = ref<string>(
  props.defaultValue ??
    props.items.find((item) => !item.disabled)?.value ??
    props.items[0]?.value ??
    '',
)
const isControlled = computed(() => props.modelValue !== undefined)
const currentValue = computed(() => (isControlled.value ? props.modelValue! : internalValue.value))

const { fallback } = useGlassSurface({
  host: hostRef,
  canvas: canvasRef,
  size: () => props.size,
  material: () => props.material,
  snapshotRoot: () => props.snapshotRoot,
  materialTuning: () => props.materialTuning,
  texturePadding: 22,
})

const { surface: lensSurface, fallback: lensFallback } = useGlassSurface({
  host: lensHostRef,
  canvas: lensCanvasRef,
  size: () => props.size,
  material: () => 'tinted' as GlassMaterialKind,
  radius: () => GLASS_SIZES[props.size].height / 2 - 3,
  snapshotRoot: () => props.snapshotRoot,
  materialTuning: () => props.materialTuning,
  texturePadding: 18,
  materialOverrides: () => ({ opacity: 0.16, refraction: 1.22, frost: 0.04 }),
})

const activeIndex = computed(() => {
  const index = props.items.findIndex((item) => item.value === currentValue.value)
  return index < 0 ? 0 : index
})

const system = getSpringSystem()
const lensX = ref(0)
const lensWidth = ref(0)
const lensReady = ref(false)

const xSpring = new Spring(0, { stiffness: 360, damping: 27, restDelta: 0.15, restSpeed: 0.4 })
const widthSpring = new Spring(0, { stiffness: 340, damping: 28, restDelta: 0.15, restSpeed: 0.4 })
useSpringTuning([xSpring, widthSpring], () => props.motion)

let xHandle: ReturnType<typeof system.bind> | null = null
let widthHandle: ReturnType<typeof system.bind> | null = null
let resizeObserver: ResizeObserver | null = null

const lensStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {
    opacity: lensReady.value ? '1' : '0',
  }
  if (props.orientation === 'vertical') {
    style.left = '3px'
    style.right = '3px'
    style.top = `${lensX.value.toFixed(2)}px`
    style.width = 'auto'
    style.height = `${Math.max(0, lensWidth.value).toFixed(2)}px`
  } else {
    style.left = `${lensX.value.toFixed(2)}px`
    style.top = '0px'
    style.bottom = '0px'
    style.width = `${Math.max(0, lensWidth.value).toFixed(2)}px`
    style.height = 'auto'
  }
  return style
})

function markLensSnapshot(): void {
  lensSurface.value?.markSnapshotDirty()
}

function measureLens(immediate = false): void {
  const inner = innerRef.value
  const tab = tabRefs.value[activeIndex.value]
  if (!inner || !tab) return

  const x = props.orientation === 'vertical' ? tab.offsetTop : tab.offsetLeft
  const width = props.orientation === 'vertical' ? tab.offsetHeight : tab.offsetWidth
  if (width < 1) return

  if (immediate || !lensReady.value) {
    xSpring.snapTo(x)
    widthSpring.snapTo(width)
    lensX.value = x
    lensWidth.value = width
    lensReady.value = true
    markLensSnapshot()
    return
  }

  system.setTarget(xSpring, x)
  system.setTarget(widthSpring, width)
}

function select(value: string): void {
  if (props.disabled || value === currentValue.value) return
  if (!isControlled.value) internalValue.value = value
  emit('update:modelValue', value)
  emit('change', value)
  nextTick(() => measureLens())
}

function focusTab(index: number): void {
  const target = props.items[index]
  if (target) tabRefs.value[index]?.focus()
}

function moveFocus(index: number, direction: -1 | 1): void {
  const count = props.items.length
  if (count === 0) return
  let next = index
  for (let step = 0; step < count; step++) {
    next = (next + direction + count) % count
    if (!props.items[next]?.disabled) break
  }
  const item = props.items[next]
  if (!item || item.disabled) return
  select(item.value)
  nextTick(() => focusTab(next))
}

function onTabKeydown(event: KeyboardEvent, index: number): void {
  const vertical = props.orientation === 'vertical'
  if (event.key === (vertical ? 'ArrowDown' : 'ArrowRight')) {
    event.preventDefault()
    moveFocus(index, 1)
  } else if (event.key === (vertical ? 'ArrowUp' : 'ArrowLeft')) {
    event.preventDefault()
    moveFocus(index, -1)
  } else if (event.key === 'Home') {
    event.preventDefault()
    const first = props.items.findIndex((item) => !item.disabled)
    if (first >= 0) {
      select(props.items[first]!.value)
      nextTick(() => focusTab(first))
    }
  } else if (event.key === 'End') {
    event.preventDefault()
    let last = props.items.length - 1
    while (last >= 0 && props.items[last]?.disabled) last -= 1
    if (last >= 0) {
      select(props.items[last]!.value)
      nextTick(() => focusTab(last))
    }
  }
}

watch(currentValue, () => nextTick(() => measureLens()))

watch(
  () => props.items.map((item) => `${item.value}:${item.label}`).join('|'),
  () => {
    // 非受控模式下选项变化后，保持内部值仍然合法
    if (!isControlled.value && !props.items.some((item) => item.value === internalValue.value)) {
      internalValue.value = props.items.find((item) => !item.disabled)?.value ?? ''
    }
    nextTick(() => measureLens(true))
  },
)

watch(
  () => props.size,
  () => nextTick(() => measureLens(true)),
)

watch(
  () => props.orientation,
  () => nextTick(() => measureLens(true)),
)

onMounted(() => {
  xHandle = system.bind(xSpring, (value) => {
    lensX.value = value
    markLensSnapshot()
  })
  widthHandle = system.bind(widthSpring, (value) => {
    lensWidth.value = value
    markLensSnapshot()
  })

  resizeObserver = new ResizeObserver(() => measureLens())
  if (hostRef.value) resizeObserver.observe(hostRef.value)
  if (innerRef.value) resizeObserver.observe(innerRef.value)

  nextTick(() => {
    measureLens(true)
    requestAnimationFrame(() => measureLens(true))
  })

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => measureLens(true)).catch(() => undefined)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
  xHandle?.dispose()
  xHandle = null
  widthHandle?.dispose()
  widthHandle = null
})
</script>

<template>
  <div
    ref="hostRef"
    class="glass-tabs"
    data-glass-ignore
    :class="[`is-${size}`, `is-${orientation}`, { 'is-fallback': fallback || lensFallback, 'is-disabled': disabled }]"
    role="tablist"
    :aria-orientation="orientation"
    v-bind="$attrs"
  >
    <canvas ref="canvasRef" class="glass-tabs__canvas" data-glass-surface aria-hidden="true"></canvas>

    <div ref="innerRef" class="glass-tabs__inner">
      <div ref="lensHostRef" class="glass-tabs__lens" :style="lensStyle" aria-hidden="true">
        <canvas ref="lensCanvasRef" class="glass-tabs__lens-canvas" data-glass-surface></canvas>
      </div>

      <button
        v-for="(item, index) in items"
        :key="item.value"
        :ref="(el) => { if (el) tabRefs[index] = el as HTMLElement }"
        type="button"
        role="tab"
        class="glass-tabs__tab"
        :class="{ 'is-active': index === activeIndex }"
        :aria-selected="index === activeIndex"
        :tabindex="index === activeIndex ? 0 : -1"
        :disabled="disabled || item.disabled"
        @click="select(item.value)"
        @keydown="onTabKeydown($event, index)"
      >
        {{ item.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.glass-tabs {
  position: relative;
  display: inline-flex;
  height: var(--gt-height);
  padding: 3px;
  border-radius: var(--gt-radius);
  isolation: isolate;
  -webkit-tap-highlight-color: transparent;
}

.glass-tabs.is-mini {
  --gt-height: var(--glass-mini-height);
  --gt-radius: var(--glass-mini-radius);
  --gt-font: var(--glass-mini-font);
  --gt-padding-x: var(--glass-mini-padding-x);
}

.glass-tabs.is-small {
  --gt-height: var(--glass-small-height);
  --gt-radius: var(--glass-small-radius);
  --gt-font: var(--glass-small-font);
  --gt-padding-x: var(--glass-small-padding-x);
}

.glass-tabs.is-medium {
  --gt-height: var(--glass-medium-height);
  --gt-radius: var(--glass-medium-radius);
  --gt-font: var(--glass-medium-font);
  --gt-padding-x: var(--glass-medium-padding-x);
}

.glass-tabs.is-large {
  --gt-height: var(--glass-large-height);
  --gt-radius: var(--glass-large-radius);
  --gt-font: var(--glass-large-font);
  --gt-padding-x: var(--glass-large-padding-x);
}

.glass-tabs.is-vertical {
  flex-direction: column;
  width: 184px;
  height: auto;
}

.glass-tabs__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  pointer-events: none;
}

.glass-tabs__inner {
  position: relative;
  display: flex;
  align-items: stretch;
  gap: 2px;
  height: 100%;
}

.glass-tabs.is-vertical .glass-tabs__inner {
  flex-direction: column;
  width: 100%;
  height: auto;
}

.glass-tabs__lens {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 0;
  border-radius: calc(var(--gt-height) / 2 - 3px);
  opacity: 0;
  transition: opacity var(--glass-duration-fast) var(--glass-ease-out);
  pointer-events: none;
}

.glass-tabs.is-vertical .glass-tabs__lens {
  border-radius: calc(var(--gt-height) / 2 - 3px);
}

.glass-tabs__lens-canvas {
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.glass-tabs__tab {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 52px;
  padding: 0 calc(var(--gt-padding-x) * 0.7);
  border-radius: calc(var(--gt-height) / 2 - 2px);
  background: transparent;
  color: rgba(244, 247, 255, 0.62);
  font-size: var(--gt-font);
  font-weight: 500;
  white-space: nowrap;
  transition: color var(--glass-duration-fast) var(--glass-ease-out);
  cursor: pointer;
}

.glass-tabs.is-vertical .glass-tabs__tab {
  width: 100%;
  height: var(--gt-height);
}

.glass-tabs__tab:hover:not(:disabled) {
  color: rgba(255, 255, 255, 0.85);
}

.glass-tabs__tab.is-active {
  color: #ffffff;
}

.glass-tabs__tab:focus-visible {
  outline: none;
  box-shadow: var(--glass-focus-ring);
}

.glass-tabs.is-disabled .glass-tabs__tab {
  cursor: not-allowed;
  opacity: 0.55;
}

.glass-tabs.is-fallback {
  background: var(--glass-fallback-bg);
  border: 1px solid var(--glass-fallback-border);
  backdrop-filter: blur(14px) saturate(140%);
}

.glass-tabs.is-fallback .glass-tabs__canvas,
.glass-tabs.is-fallback .glass-tabs__lens-canvas {
  opacity: 0;
}

.glass-tabs.is-fallback .glass-tabs__lens {
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: calc(var(--gt-height) / 2 - 2px);
}
</style>
