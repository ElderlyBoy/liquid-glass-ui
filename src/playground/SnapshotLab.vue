<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { getRenderer, type RendererStats } from '@/engine'
import GlassCard from '@/components/GlassCard.vue'
import GlassButton from '@/components/GlassButton.vue'

/**
 * 真实 DOM 背景采样验证区。
 *
 * 页面刻意在同一个采样根里放置多种真实元素：
 * - 纯色、线性/径向渐变
 * - 多行中英文文本
 * - 普通图片、内联 SVG
 * - 圆角/边框容器、多层 DOM、z-index
 *
 * 玻璃卡片和按钮是采样根的兄弟层，且组件宿主带 data-glass-ignore，
 * 因此不会把玻璃自己的画布重新绘入背景纹理。
 */
const renderer = getRenderer()
const rootRef = ref<HTMLElement | null>(null)
const stats = ref<RendererStats>(renderer.getStats())
let stopStats: (() => void) | null = null

const getSnapshotRoot = () => rootRef.value

onMounted(() => {
  stopStats = renderer.subscribe((next) => {
    stats.value = next
  })
})

onBeforeUnmount(() => {
  stopStats?.()
  stopStats = null
})

function refreshSnapshot(): void {
  renderer.invalidateSnapshots()
}
</script>

<template>
  <section class="snapshot-lab" aria-labelledby="snapshot-lab-title">
    <header class="snapshot-lab__head">
      <div>
        <p class="snapshot-lab__eyebrow">Real DOM backdrop</p>
        <h2 id="snapshot-lab-title">背景采样验证</h2>
      </div>
      <button class="snapshot-lab__refresh" type="button" @click="refreshSnapshot">
        手动刷新快照
      </button>
    </header>

    <div class="snapshot-lab__body">
      <div ref="rootRef" class="snapshot-lab__scene" aria-hidden="true">
        <div class="snapshot-lab__tile snapshot-lab__tile--solid"></div>
        <div class="snapshot-lab__tile snapshot-lab__tile--gradient"></div>
        <div class="snapshot-lab__tile snapshot-lab__tile--radial"></div>

        <div class="snapshot-lab__rounded">
          <span class="snapshot-lab__caption">ROUNDED / BORDER</span>
          <p class="snapshot-lab__copy">
            Real DOM text with mixed 中英文排版, wraps across multiple lines
            and keeps its actual browser layout inside the glass texture.
          </p>
        </div>

        <figure class="snapshot-lab__media">
          <img src="/backdrop-aurora.svg" alt="" />
          <figcaption>IMG · SVG</figcaption>
        </figure>

        <svg class="snapshot-lab__svg" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="46" fill="none" stroke="#9ed8ff" stroke-width="3" />
          <path d="M20 88 L60 24 L100 88 Z" fill="rgba(255, 170, 210, 0.55)" />
        </svg>

        <div class="snapshot-lab__stack snapshot-lab__stack--low">z-index 1</div>
        <div class="snapshot-lab__stack snapshot-lab__stack--high">z-index 4 · layered</div>
      </div>

      <div class="snapshot-lab__overlay">
        <GlassCard size="small" material="frosted" :snapshot-root="getSnapshotRoot">
          <p class="snapshot-lab__glass-copy">
            这片磨砂玻璃正在采样左侧真实 DOM：图片、SVG、多行文字和渐变。
          </p>
        </GlassCard>
        <GlassButton size="small" material="clear" :snapshot-root="getSnapshotRoot">
          Refracted
        </GlassButton>
      </div>
    </div>

    <dl class="snapshot-lab__stats">
      <div>
        <dt>采样根</dt>
        <dd>{{ rootRef ? 'snapshot-lab__scene' : '—' }}</dd>
      </div>
      <div>
        <dt>Roots</dt>
        <dd>{{ stats.snapshotRoots }}</dd>
      </div>
      <div>
        <dt>Captures</dt>
        <dd>{{ stats.snapshotCaptures }}</dd>
      </div>
      <div>
        <dt>Pending</dt>
        <dd>{{ stats.pendingSnapshots }}</dd>
      </div>
      <div>
        <dt>状态</dt>
        <dd :class="{ 'is-bad': stats.snapshotFailures > 0 || !stats.available }">
          {{ !stats.available ? 'WebGL 降级' : stats.snapshotFailures > 0 ? `失败 ${stats.snapshotFailures}` : '正常' }}
        </dd>
      </div>
    </dl>
    <p v-if="stats.lastSnapshotWarning" class="snapshot-lab__warning">
      {{ stats.lastSnapshotWarning }}
    </p>
  </section>
</template>

<style scoped>
.snapshot-lab {
  margin: 26px 0 36px;
  padding: 20px;
  border: 1px solid var(--pg-line);
  border-radius: 26px;
  background: rgba(9, 15, 28, 0.62);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.28);
}

.snapshot-lab__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.snapshot-lab__eyebrow {
  margin: 0 0 4px;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.2em;
  color: rgba(170, 205, 255, 0.64);
  text-transform: uppercase;
}

.snapshot-lab h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: #f0f5ff;
}

.snapshot-lab__refresh {
  padding: 8px 12px;
  border: 1px solid rgba(160, 200, 255, 0.35);
  border-radius: 10px;
  background: rgba(120, 170, 255, 0.12);
  color: #dfeaff;
  font-size: 11px;
  cursor: pointer;
}

.snapshot-lab__refresh:hover {
  background: rgba(120, 170, 255, 0.22);
}

.snapshot-lab__body {
  position: relative;
  min-height: 360px;
  overflow: hidden;
  border: 1px solid rgba(160, 200, 255, 0.18);
  border-radius: 20px;
  isolation: isolate;
}

.snapshot-lab__scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #0a1020;
}

.snapshot-lab__tile {
  position: absolute;
  border-radius: 16px;
}

.snapshot-lab__tile--solid {
  left: 6%;
  top: 10%;
  width: 28%;
  height: 30%;
  background: #dfe9ff;
}

.snapshot-lab__tile--gradient {
  left: 36%;
  top: 8%;
  width: 30%;
  height: 34%;
  background: linear-gradient(135deg, #58c9ff, #ff75b7 55%, #ffd36e);
}

.snapshot-lab__tile--radial {
  right: 5%;
  top: 9%;
  width: 24%;
  height: 32%;
  background: radial-gradient(circle at 30% 30%, #8fffe0, transparent 65%), #152a4a;
}

.snapshot-lab__rounded {
  position: absolute;
  left: 6%;
  bottom: 9%;
  width: 42%;
  padding: 14px 16px;
  border: 1px solid rgba(255, 255, 255, 0.4);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.12);
}

.snapshot-lab__caption {
  display: block;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.16em;
  color: rgba(255, 255, 255, 0.74);
}

.snapshot-lab__copy {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.55;
  color: rgba(245, 250, 255, 0.9);
}

.snapshot-lab__media {
  position: absolute;
  right: 7%;
  bottom: 17%;
  width: 25%;
  margin: 0;
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.28);
}

.snapshot-lab__media img {
  display: block;
  width: 100%;
  height: 96px;
  object-fit: cover;
}

.snapshot-lab__media figcaption {
  padding: 5px 8px;
  font-size: 9px;
  letter-spacing: 0.12em;
  color: rgba(255, 255, 255, 0.7);
  background: rgba(5, 9, 18, 0.48);
}

.snapshot-lab__svg {
  position: absolute;
  right: 30%;
  top: 12%;
  width: 70px;
  height: 70px;
  opacity: 0.9;
}

.snapshot-lab__stack {
  position: absolute;
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 10px;
  letter-spacing: 0.08em;
}

.snapshot-lab__stack--low {
  right: 32%;
  bottom: 10%;
  z-index: 1;
  color: #0b1424;
  background: #a8c8ff;
}

.snapshot-lab__stack--high {
  right: 24%;
  bottom: 18%;
  z-index: 4;
  color: #fff4d8;
  background: rgba(105, 60, 20, 0.65);
  border: 1px solid rgba(255, 210, 140, 0.4);
}

.snapshot-lab__overlay {
  position: absolute;
  right: 3%;
  top: 13%;
  z-index: 2;
  display: grid;
  gap: 12px;
  width: min(280px, 40%);
}

.snapshot-lab__glass-copy {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: rgba(245, 250, 255, 0.9);
}

.snapshot-lab__stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin: 14px 0 0;
}

.snapshot-lab__stats > div {
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.06);
}

.snapshot-lab__stats dt {
  font-size: 9px;
  letter-spacing: 0.08em;
  color: rgba(170, 195, 235, 0.6);
  text-transform: uppercase;
}

.snapshot-lab__stats dd {
  margin: 4px 0 0;
  overflow: hidden;
  color: #e7f0ff;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.snapshot-lab__stats dd.is-bad {
  color: #ffb1b1;
}

.snapshot-lab__warning {
  margin: 10px 0 0;
  color: #ffb1b1;
  font-size: 11px;
}

@media (max-width: 720px) {
  .snapshot-lab {
    padding: 14px;
  }

  .snapshot-lab__body {
    min-height: 440px;
  }

  .snapshot-lab__overlay {
    right: 8%;
    top: 44%;
    width: 52%;
  }

  .snapshot-lab__stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
