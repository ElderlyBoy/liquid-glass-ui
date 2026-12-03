<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { getRenderer, type RendererStats } from '@/engine'
import BackdropLayer from '@/playground/BackdropLayer.vue'
import BackdropSwitcher from '@/playground/BackdropSwitcher.vue'
import EngineProbe from '@/playground/EngineProbe.vue'
import PhysicsLab from '@/playground/PhysicsLab.vue'
import SnapshotLab from '@/playground/SnapshotLab.vue'
import SectionDemo from '@/playground/SectionDemo.vue'
import TuningPanel from '@/playground/TuningPanel.vue'
import { PLAYGROUND_SECTIONS } from '@/playground/sections'
import { customColor, scene } from '@/playground/backdrop'

/**
 * 默认用彩色渐变而不是纯白：玻璃的折射、色散和 Fresnel 都需要有结构的
 * 背景才能被观察；纯白会让所有光学效果看起来像“普通半透明块”。
 * 背景状态放在 playground/backdrop.ts，页面与 DemoStage 共用。
 */
/** 页面唯一的渲染器实例；顶部状态栏读取它的真实统计 */
const renderer = getRenderer()
const rendererStats = ref<RendererStats>(renderer.getStats())

const dpr = ref(window.devicePixelRatio)
let stopStats: (() => void) | null = null

function syncDpr() {
  dpr.value = window.devicePixelRatio
}

onMounted(() => {
  stopStats = renderer.subscribe((next) => {
    rendererStats.value = next
  })
})

window.addEventListener('resize', syncDpr)
onBeforeUnmount(() => {
  window.removeEventListener('resize', syncDpr)
  stopStats?.()
  stopStats = null
})
</script>

<template>
  <div class="pg" :data-scene="scene">
    <BackdropLayer :scene="scene" :color="customColor" />

    <header class="pg-head">
      <div class="pg-brand">
        <span class="pg-brand__mark" aria-hidden="true"></span>
        <div class="pg-brand__text">
          <h1>Vue Liquid Glass</h1>
          <p>WebGL2 Powered Liquid Glass Components</p>
        </div>
      </div>

      <ul class="pg-status">
        <li class="pg-status__item">
          <span
            class="pg-status__dot"
            :class="{ 'is-off': !rendererStats.available || rendererStats.contextLost }"
            aria-hidden="true"
          ></span>
          <span class="pg-status__label">WebGL2</span>
          <span class="pg-status__value">
            {{
              rendererStats.available
                ? rendererStats.contextLost
                  ? 'Lost'
                  : 'Available'
                : 'Unavailable'
            }}
          </span>
        </li>
        <li class="pg-status__item">
          <span class="pg-status__label">Surfaces</span>
          <span class="pg-status__value">{{ rendererStats.surfaces }}</span>
        </li>
        <li class="pg-status__item">
          <span class="pg-status__label">Snapshots</span>
          <span class="pg-status__value">{{ rendererStats.snapshotCaptures }}</span>
        </li>
        <li class="pg-status__item pg-status__item--fps">
          <span class="pg-status__label">FPS</span>
          <span class="pg-status__value">{{ rendererStats.fps ?? '—' }}</span>
        </li>
        <li class="pg-status__item pg-status__item--dpr">
          <span class="pg-status__label">DPR</span>
          <span class="pg-status__value">{{ dpr.toFixed(2) }}</span>
        </li>
      </ul>
    </header>

    <BackdropSwitcher v-model="scene" v-model:color="customColor" />

    <main class="pg-main">
      <div class="pg-main__inner">
        <EngineProbe />
        <SnapshotLab />
        <PhysicsLab />
        <TuningPanel />

        <SectionDemo
          v-for="section in PLAYGROUND_SECTIONS"
          :key="section.id"
          :section="section"
        />

        <footer class="pg-foot">
          <span>Phase 8 · npm library + playground</span>
          <span>Independent Vue 3 implementation · Technique reference: bilalgursen/liquid-glass (MIT)</span>
        </footer>
      </div>
    </main>
  </div>
</template>
