<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { getRenderer, type GlassSurface, type RendererStats } from '@/engine'
import { createMaterial } from '@/engine/materials'
import {
  Spring,
  clamp,
  getSpringSystem,
  type SpringHandle,
} from '@/engine/physics'
import {
  DragController,
  getPointerTracker,
} from '@/engine/interaction'

/**
 * Phase 5：弹簧 + 指针 + 拖拽的实验台。
 *
 * 三根解析弹簧分别驱动水平位移、悬停抬升、按压收缩；PointerTracker 把指针
 * 合并到一帧一次并换算成表面局部坐标；DragController 只负责手势，松手后由
 * 调用方把速度交给弹簧，形成带回弹的拖拽。
 *
 * 注意：puck 会相对快照根移动，Renderer 不会自动感知，位移期间必须每帧
 * markSnapshotDirty()，否则玻璃里会残留旧位置的背景。
 */

const PUCK_SIZE = 120
const BASE_RADIUS = 58
const BASE_REFRACTION = 1.15
const MAX_DRAG = 150

const sceneRef = ref<HTMLDivElement | null>(null)
const stageRef = ref<HTMLDivElement | null>(null)
const hostRef = ref<HTMLDivElement | null>(null)
const glassRef = ref<HTMLCanvasElement | null>(null)

const renderer = getRenderer()
const stats = ref<RendererStats>(renderer.getStats())
const fallback = ref(!renderer.available)
const hovered = ref(false)
const pressed = ref(false)

const offsetX = ref(0)
const metrics = reactive({
  x: 0,
  target: 0,
  velocity: 0,
  radius: BASE_RADIUS,
  refraction: BASE_REFRACTION,
  pointer: 0,
})

const system = getSpringSystem()

/** 水平位移：阻尼比略小于 1，松手会有一点过冲再回来 */
const xSpring = new Spring(0, {
  stiffness: 360,
  damping: 26,
  mass: 1,
  restDelta: 0.25,
  restSpeed: 0.5,
})

/** 悬停 0→1：抬升半径与折射；按压 0→1：收缩半径 */
const liftSpring = new Spring(0, { stiffness: 300, damping: 24, restDelta: 0.005, restSpeed: 0.01 })
const pressSpring = new Spring(0, { stiffness: 420, damping: 30, restDelta: 0.005, restSpeed: 0.01 })

let surface: GlassSurface | null = null
let handles: SpringHandle[] = []
let stopStats: (() => void) | null = null
let detachPointer: (() => void) | null = null
let drag: DragController | null = null
let lastSnapshotX = 0
let dragBaseX = 0
let dragLimit = MAX_DRAG

const state = computed(() => {
  if (!stats.value.available) return 'CSS fallback · no WebGL2'
  if (stats.value.contextLost) return 'Context lost'
  if (fallback.value) return 'CSS fallback'
  return 'Live · 3 springs'
})

const stateKind = computed(() => {
  if (!stats.value.available || fallback.value) return 'fallback'
  if (stats.value.contextLost) return 'lost'
  return 'live'
})

const puckStyle = computed(() => ({
  transform: `translate3d(${offsetX.value.toFixed(2)}px, 0, 0)`,
}))

/** 悬停抬升 + 按压收缩同时作用在半径与折射上 */
function applyShape(): void {
  const radius = BASE_RADIUS + liftSpring.value * 8 - pressSpring.value * 14
  const refraction = BASE_REFRACTION + liftSpring.value * 0.2 - pressSpring.value * 0.3

  metrics.radius = radius
  metrics.refraction = refraction

  if (!surface) return
  surface.radius = radius
  surface.refraction = refraction
  surface.markDirty()
}

function refreshEngagement(): void {
  const engaged = hovered.value || pressed.value
  system.setTarget(liftSpring, engaged ? 1 : 0)
}

/**
 * 拖拽期间直接写入弹簧值，不做跟随插值：
 * 玻璃必须和指针 1:1，任何弹簧滞后都会被感知成“不跟手”。
 * 松手后才把速度交给弹簧，由 SpringSystem 接管回位。
 */
function applyDragX(value: number): void {
  xSpring.snapTo(value)
  offsetX.value = value
  metrics.x = value
  metrics.target = value
  metrics.velocity = 0

  if (surface && Math.abs(value - lastSnapshotX) > 0.4) {
    lastSnapshotX = value
    surface.markSnapshotDirty()
  }
}

function onDragStart(): void {
  dragBaseX = xSpring.value
  pressed.value = true
  system.setTarget(pressSpring, 1)
  refreshEngagement()
}

function onDragMove(deltaX: number): void {
  applyDragX(clamp(dragBaseX + deltaX, -dragLimit, dragLimit))
}

function onDragEnd(deltaX: number, velocityX: number): void {
  // 先落到松手位置，再把速度注入弹簧；否则最后一小段位移会丢失
  applyDragX(clamp(dragBaseX + deltaX, -dragLimit, dragLimit))

  pressed.value = false
  system.setTarget(pressSpring, 0)

  xSpring.velocity = clamp(velocityX, -600, 600)
  system.setTarget(xSpring, 0)
  metrics.target = 0
  refreshEngagement()
}

function reset(): void {
  xSpring.snapTo(0)
  pressSpring.snapTo(0)
  liftSpring.snapTo(hovered.value ? 1 : 0)

  offsetX.value = 0
  metrics.x = 0
  metrics.target = 0
  metrics.velocity = 0
  lastSnapshotX = 0

  applyShape()
  surface?.markSnapshotDirty()
}

onMounted(() => {
  stopStats = renderer.subscribe((next) => {
    if (
      next.available !== stats.value.available ||
      next.contextLost !== stats.value.contextLost ||
      next.surfaces !== stats.value.surfaces
    ) {
      stats.value = next
    }
  })

  const host = hostRef.value
  const scene = sceneRef.value
  if (!host || !scene || !glassRef.value) return

  handles.push(
    system.bind(xSpring, (value) => {
      offsetX.value = value
      metrics.x = value
      metrics.target = xSpring.target
      metrics.velocity = xSpring.velocity

      if (surface && Math.abs(value - lastSnapshotX) > 0.4) {
        lastSnapshotX = value
        surface.markSnapshotDirty()
      }
    }),
    system.bind(liftSpring, () => applyShape()),
    system.bind(pressSpring, () => applyShape()),
  )

  if (renderer.available) {
    surface = renderer.registerSurface({
      host,
      canvas: glassRef.value,
      radius: BASE_RADIUS,
      material: createMaterial('clear', { refraction: BASE_REFRACTION }),
      texturePadding: 22,
      snapshotRoot: scene,
      onFallback: (value) => {
        fallback.value = value
      },
    })
  }

  detachPointer = getPointerTracker().attach(host, (pointer) => {
    metrics.pointer = Math.round(Math.hypot(pointer.vx, pointer.vy))
    surface?.setPointer(pointer.x, pointer.y, pointer.active)

    const active = pointer.active > 0
    if (active !== hovered.value) {
      hovered.value = active
      refreshEngagement()
    }
  })

  const stageWidth = stageRef.value?.clientWidth ?? 640
  dragLimit = Math.min(MAX_DRAG, Math.max(48, stageWidth / 2 - PUCK_SIZE / 2 - 24))

  drag = new DragController(host, {
    axis: 'x',
    threshold: 4,
    bounds: { minX: -dragLimit, maxX: dragLimit },
    onStart: onDragStart,
    onMove: (dragState) => onDragMove(dragState.deltaX),
    onEnd: (dragState) => onDragEnd(dragState.deltaX, dragState.velocityX),
  })
})

onBeforeUnmount(() => {
  drag?.dispose()
  drag = null
  detachPointer?.()
  detachPointer = null

  for (const handle of handles) handle.dispose()
  handles = []

  if (surface) {
    renderer.unregisterSurface(surface)
    surface = null
  }

  stopStats?.()
  stopStats = null
})
</script>

<template>
  <section class="probe physics" aria-label="Spring and interaction lab">
    <div class="probe__bar">
      <span class="probe__tag">Interaction</span>
      <span class="probe__state" :data-state="stateKind">
        <i class="probe__dot" aria-hidden="true"></i>
        {{ state }}
      </span>
      <span class="probe__phase">Phase 5 · springs · pointer · drag</span>

      <div class="probe__actions">
        <button type="button" class="probe__button" @click="reset">Reset</button>
      </div>
    </div>

    <div ref="stageRef" class="probe__stage physics__stage">
      <div ref="sceneRef" class="physics__scene" aria-hidden="true">
        <div class="physics__scene-glow"></div>

        <span
          v-for="index in 9"
          :key="`v-${index}`"
          class="physics__scene-line physics__scene-line--v"
          :style="{ left: `${index * 10}%` }"
        ></span>
        <span
          v-for="index in 5"
          :key="`h-${index}`"
          class="physics__scene-line physics__scene-line--h"
          :style="{ top: `${index * 16.6}%` }"
        ></span>

        <span class="physics__scene-caption">SPRING · POINTER · DRAG</span>
        <span class="physics__scene-word">PHYSICS</span>
        <span class="physics__scene-note">解析弹簧 · 拖拽回弹 · 快照逐帧刷新</span>
      </div>

      <div
        ref="hostRef"
        class="physics__puck"
        :class="{ 'is-fallback': fallback, 'is-active': pressed }"
        :style="puckStyle"
      >
        <canvas ref="glassRef" class="probe__glass" data-glass-surface aria-hidden="true"></canvas>
        <span class="physics__puck-label">DRAG</span>
      </div>
    </div>

    <div class="physics__readout">
      <span><i>x</i>{{ metrics.x.toFixed(1) }} px</span>
      <span><i>v</i>{{ metrics.velocity.toFixed(0) }} px/s</span>
      <span><i>r</i>{{ metrics.radius.toFixed(1) }} px</span>
      <span><i>n</i>{{ metrics.refraction.toFixed(2) }}</span>
      <span><i>pointer</i>{{ metrics.pointer }} px/s</span>
    </div>
  </section>
</template>
