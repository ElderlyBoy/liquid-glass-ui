<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { GlassMaterialKind, GlassSize } from '@/types'
import type { GlassMaterialTuning } from '@/engine/materials'
import type { GlassOption, GlassSnapshotRoot } from '@/components/shared'
import { GLASS_SIZES } from '@/design/sizes'
import { Spring, getSpringSystem } from '@/engine/physics'
import { useGlassSurface, useSpringTuning, type GlassMotionTuning } from '@/composables'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    options: readonly GlassOption[]
    modelValue?: string
    /** 非受控模式的初始值；仅在 modelValue 未提供时生效 */
    defaultValue?: string
    placeholder?: string
    size?: GlassSize
    material?: GlassMaterialKind
    snapshotRoot?: GlassSnapshotRoot
    disabled?: boolean
    materialTuning?: GlassMaterialTuning
    motion?: GlassMotionTuning
  }>(),
  {
    modelValue: undefined,
    defaultValue: undefined,
    placeholder: 'Select an option',
    size: 'medium',
    material: 'clear',
    disabled: false,
    materialTuning: undefined,
    motion: undefined,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
  openChange: [value: boolean]
}>()

const GAP = 6
const PANEL_PADDING = 5
const ROW_GAP = 2

const rootRef = ref<HTMLElement | null>(null)
const hostRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const optionRefs = ref<HTMLElement[]>([])
const panelId = useId()

const open = ref(false)
const activeIndex = ref(-1)

/** 非受控模式内部状态 */
const internalValue = ref<string>(props.defaultValue ?? '')
const isControlled = computed(() => props.modelValue !== undefined)
const currentValue = computed(() => (isControlled.value ? props.modelValue! : internalValue.value))

const token = computed(() => GLASS_SIZES[props.size])
const rowHeight = computed(() => Math.max(28, Math.round(token.value.height * 0.85)))
const panelHeight = computed(() => {
  const count = Math.max(1, props.options.length)
  return PANEL_PADDING * 2 + count * rowHeight.value + Math.max(0, count - 1) * ROW_GAP
})
const totalHeight = computed(() => token.value.height + GAP + panelHeight.value)

const rootVars = computed<Record<string, string>>(() => ({
  '--gsel-height': `${token.value.height}px`,
  '--gsel-font': `${token.value.font}px`,
  '--gsel-padding-x': `${token.value.paddingX}px`,
  '--gsel-radius': `${token.value.radius}px`,
  '--gsel-gap': `${GAP}px`,
  '--gsel-row-height': `${rowHeight.value}px`,
  '--gsel-panel-height': `${panelHeight.value}px`,
  '--gsel-total-height': `${totalHeight.value}px`,
}))

const { surface, fallback } = useGlassSurface({
  host: hostRef,
  canvas: canvasRef,
  size: () => props.size,
  material: () => props.material,
  radius: () => token.value.radius,
  snapshotRoot: () => props.snapshotRoot,
  materialTuning: () => props.materialTuning,
  texturePadding: 26,
})

const system = getSpringSystem()
const openSpring = new Spring(0, { stiffness: 320, damping: 30, restDelta: 0.003, restSpeed: 0.01 })
useSpringTuning([openSpring], () => props.motion)

const selectedOption = computed(() => props.options.find((item) => item.value === currentValue.value))

const panelStyle = computed(() => ({
  top: `calc(var(--gsel-height) + var(--gsel-gap))`,
  height: `${panelHeight.value}px`,
}))

let openHandle: ReturnType<typeof system.bind> | null = null
let resizeObserver: ResizeObserver | null = null

/** 展开时只改变 SDF 主体的高度，顶部保持不动，形成从触发器向下延伸的连续玻璃 */
function applyBody(progress?: number): void {
  const host = hostRef.value
  if (!host || !surface.value) return
  const width = host.clientWidth
  const total = host.clientHeight
  if (width < 2 || total < 2) return

  const p = Math.min(1, Math.max(0, progress ?? openSpring.value))
  const triggerHeight = token.value.height
  const closedHalfHeight = triggerHeight / 2
  const openHalfHeight = total / 2
  const halfHeight = closedHalfHeight + (openHalfHeight - closedHalfHeight) * p
  const y = -((total - triggerHeight) / 2) * (1 - p)

  surface.value.radius = token.value.radius
  surface.value.setBody({
    x: 0,
    y,
    halfWidth: width / 2 - 1,
    halfHeight,
  })
}

function focusOption(index: number): void {
  const option = optionRefs.value[index]
  option?.focus()
}

function setOpen(next: boolean): void {
  if (props.disabled || open.value === next) return
  open.value = next
  emit('openChange', next)
  system.setTarget(openSpring, next ? 1 : 0)

  if (next) {
    const selected = props.options.findIndex((item) => item.value === currentValue.value)
    activeIndex.value = selected < 0 ? 0 : selected
    nextTick(() => focusOption(activeIndex.value))
  } else {
    activeIndex.value = -1
  }
}

function toggle(): void {
  if (props.disabled) return
  setOpen(!open.value)
}

function choose(option: GlassOption): void {
  if (props.disabled || option.disabled) return
  if (!isControlled.value) internalValue.value = option.value
  emit('update:modelValue', option.value)
  emit('change', option.value)
  setOpen(false)
  nextTick(() => triggerRef.value?.focus())
}

function moveActive(direction: -1 | 1): void {
  const count = props.options.length
  if (!count) return
  let next = activeIndex.value < 0 ? (direction > 0 ? -1 : 0) : activeIndex.value
  for (let step = 0; step < count; step++) {
    next = (next + direction + count) % count
    if (!props.options[next]?.disabled) break
  }
  if (props.options[next]?.disabled) return
  activeIndex.value = next
  nextTick(() => focusOption(next))
}

function jumpActive(index: number): void {
  if (props.options[index]?.disabled) return
  activeIndex.value = index
  nextTick(() => focusOption(index))
}

function onTriggerKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    if (!open.value) {
      setOpen(true)
      nextTick(() => {
        if (event.key === 'ArrowUp') {
          let last = props.options.length - 1
          while (last >= 0 && props.options[last]?.disabled) last -= 1
          if (last >= 0) {
            activeIndex.value = last
            focusOption(last)
          }
        }
      })
    } else {
      moveActive(event.key === 'ArrowDown' ? 1 : -1)
    }
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    toggle()
  } else if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    setOpen(false)
  }
}

function onPanelKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveActive(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveActive(-1)
  } else if (event.key === 'Home') {
    event.preventDefault()
    const first = props.options.findIndex((item) => !item.disabled)
    if (first >= 0) jumpActive(first)
  } else if (event.key === 'End') {
    event.preventDefault()
    let last = props.options.length - 1
    while (last >= 0 && props.options[last]?.disabled) last -= 1
    if (last >= 0) jumpActive(last)
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    const option = props.options[activeIndex.value]
    if (option) choose(option)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    setOpen(false)
    nextTick(() => triggerRef.value?.focus())
  }
}

const onDocumentPointerDown = (event: PointerEvent): void => {
  if (!open.value) return
  const target = event.target as Node | null
  if (rootRef.value && target && !rootRef.value.contains(target)) setOpen(false)
}

defineExpose({
  openPanel: (): void => setOpen(true),
  closePanel: (): void => setOpen(false),
  focusTrigger: (): void => triggerRef.value?.focus(),
})

watch(currentValue, (value) => {
  // 受控父组件更新选中值后，展开面板的键盘活动项要跟随，而不是停在旧项
  if (!open.value) return
  const index = props.options.findIndex((item) => item.value === value)
  activeIndex.value = index < 0 ? 0 : index
})

watch(
  () => [props.size, props.options.length],
  () => {
    nextTick(() => {
      applyBody()
    })
  },
)

onMounted(() => {
  openHandle = system.bind(openSpring, (value) => {
    applyBody(value)
  })

  if (rootRef.value) {
    resizeObserver = new ResizeObserver(() => applyBody())
    resizeObserver.observe(rootRef.value)
  }
  if (hostRef.value) resizeObserver?.observe(hostRef.value)

  document.addEventListener('pointerdown', onDocumentPointerDown, true)

  nextTick(applyBody)
  requestAnimationFrame(applyBody)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  resizeObserver?.disconnect()
  resizeObserver = null
  openHandle?.dispose()
  openHandle = null
})
</script>

<template>
  <div
    ref="rootRef"
    class="glass-select"
    data-glass-ignore
    :class="[`is-${size}`, { 'is-open': open, 'is-disabled': disabled, 'is-fallback': fallback }]"
    :style="rootVars"
    v-bind="$attrs"
  >
    <div ref="hostRef" class="glass-select__host" aria-hidden="true">
      <canvas ref="canvasRef" class="glass-select__canvas" data-glass-surface></canvas>
    </div>

    <button
      ref="triggerRef"
      type="button"
      class="glass-select__trigger"
      :disabled="disabled"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="toggle"
      @keydown="onTriggerKeydown"
    >
      <span class="glass-select__value" :class="{ 'is-placeholder': !selectedOption }">
        {{ selectedOption?.label ?? placeholder }}
      </span>
      <svg class="glass-select__chevron" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M3.5 6 L8 10.5 L12.5 6" fill="none" stroke="currentColor" stroke-width="1.8" />
      </svg>
    </button>

    <div
      :id="panelId"
      class="glass-select__panel"
      :class="{ 'is-open': open }"
      :style="panelStyle"
      role="listbox"
      :aria-hidden="!open"
      :inert="!open"
      @keydown="onPanelKeydown"
    >
      <button
        v-for="(option, index) in options"
        :key="option.value"
        :ref="(el) => { if (el) optionRefs[index] = el as HTMLElement }"
        type="button"
        role="option"
        class="glass-select__option"
        :class="{ 'is-active': option.value === currentValue, 'is-focused': index === activeIndex }"
        :aria-selected="option.value === currentValue"
        :disabled="option.disabled"
        @click="choose(option)"
      >
        <span>{{ option.label }}</span>
        <svg
          v-if="option.value === currentValue"
          viewBox="0 0 16 16"
          width="12"
          height="12"
          aria-hidden="true"
        >
          <path d="M3 8.4 L6.3 11.4 L13 4.6" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.glass-select {
  position: relative;
  width: 100%;
  height: var(--gsel-height);
  isolation: isolate;
  -webkit-tap-highlight-color: transparent;
}

.glass-select__host {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: var(--gsel-total-height);
  border-radius: var(--gsel-radius);
  pointer-events: none;
}

.glass-select__canvas {
  width: 100%;
  height: 100%;
  border-radius: inherit;
  pointer-events: none;
}

.glass-select__trigger {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  height: var(--gsel-height);
  padding: 0 calc(var(--gsel-padding-x) + 2px) 0 var(--gsel-padding-x);
  border-radius: var(--gsel-radius);
  background: transparent;
  color: rgba(244, 247, 255, 0.92);
  font-size: var(--gsel-font);
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.glass-select__value {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.glass-select__value.is-placeholder {
  color: rgba(244, 247, 255, 0.58);
}

.glass-select__chevron {
  flex: 0 0 auto;
  color: rgba(244, 247, 255, 0.62);
  transition: transform var(--glass-duration-base) var(--glass-ease-out);
}

.glass-select.is-open .glass-select__chevron {
  transform: rotate(180deg);
}

.glass-select__trigger:focus-visible {
  outline: none;
  box-shadow: var(--glass-focus-ring);
}

.glass-select__panel {
  position: absolute;
  left: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 5px;
  visibility: hidden;
  opacity: 0;
  transform: translateY(-5px);
  transition:
    opacity var(--glass-duration-base) var(--glass-ease-out),
    transform var(--glass-duration-base) var(--glass-ease-out),
    visibility 0s linear var(--glass-duration-base);
}

.glass-select__panel.is-open {
  visibility: visible;
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity var(--glass-duration-base) var(--glass-ease-out),
    transform var(--glass-duration-base) var(--glass-ease-out),
    visibility 0s;
}

.glass-select__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: var(--gsel-row-height);
  padding: 0 calc(var(--gsel-padding-x) - 2px);
  border-radius: calc(var(--gsel-radius) - 3px);
  background: transparent;
  color: rgba(244, 247, 255, 0.78);
  font-size: var(--gsel-font);
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--glass-duration-fast) var(--glass-ease-out),
    color var(--glass-duration-fast) var(--glass-ease-out);
}

.glass-select__option:hover:not(:disabled),
.glass-select__option.is-focused {
  background: rgba(255, 255, 255, 0.09);
  color: #ffffff;
}

.glass-select__option.is-active {
  color: #ffffff;
}

.glass-select__option:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.55);
}

.glass-select__option:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.glass-select.is-disabled .glass-select__trigger {
  opacity: 0.5;
  cursor: not-allowed;
}

.glass-select.is-fallback .glass-select__host {
  height: var(--gsel-height);
  background: var(--glass-fallback-bg);
  border: 1px solid var(--glass-fallback-border);
  backdrop-filter: blur(16px) saturate(140%);
}

.glass-select.is-fallback.is-open .glass-select__host {
  height: var(--gsel-total-height);
}

.glass-select.is-fallback .glass-select__canvas {
  opacity: 0;
}
</style>
