<script setup lang="ts">
import { reactive, ref } from 'vue'
import {
  TUNING_DEFAULTS,
  resetTuning,
  tuningState,
  type PlaygroundTuningState,
} from './tuning'

interface Control {
  key: keyof PlaygroundTuningState
  label: string
  hint: string
  min: number
  max: number
  step: number
  unit: string
}

const controls: readonly Control[] = [
  { key: 'refraction', label: 'Refraction', hint: '折射位移', min: 0.4, max: 2.4, step: 0.01, unit: '×' },
  { key: 'blur', label: 'Blur', hint: '磨砂额外模糊', min: 0, max: 24, step: 0.5, unit: 'px' },
  { key: 'fresnel', label: 'Fresnel', hint: '边缘菲涅尔', min: 0, max: 2.4, step: 0.01, unit: '×' },
  { key: 'specular', label: 'Specular', hint: '高光强度', min: 0, max: 2.4, step: 0.01, unit: '×' },
  { key: 'rim', label: 'Rim Light', hint: '轮廓亮边', min: 0, max: 2.4, step: 0.01, unit: '×' },
  { key: 'tint', label: 'Tint Opacity', hint: '染色透明度', min: 0, max: 1.6, step: 0.01, unit: '×' },
  { key: 'stiffness', label: 'Spring Stiffness', hint: '刚度倍率', min: 0.4, max: 2.4, step: 0.01, unit: '×' },
  { key: 'damping', label: 'Spring Damping', hint: '阻尼倍率', min: 0.5, max: 2.4, step: 0.01, unit: '×' },
]

const open = ref(true)
const dirty = reactive<Record<keyof PlaygroundTuningState, boolean>>({
  refraction: false,
  blur: false,
  fresnel: false,
  specular: false,
  rim: false,
  tint: false,
  stiffness: false,
  damping: false,
})

function onInput(key: keyof PlaygroundTuningState): void {
  dirty[key] = Math.abs(tuningState[key] - TUNING_DEFAULTS[key]) > 1e-6
}

function reset(): void {
  resetTuning()
  for (const control of controls) dirty[control.key] = false
}

function format(control: Control): string {
  const value = tuningState[control.key]
  const decimals = control.step < 1 ? 2 : 1
  return `${value.toFixed(decimals)}${control.unit}`
}
</script>

<template>
  <section class="tune" aria-labelledby="tune-title">
    <header class="tune__head">
      <div>
        <p class="tune__eyebrow">Live engine parameters</p>
        <h2 id="tune-title">Shader &amp; Spring Tuning</h2>
        <p class="tune__desc">
          所有滑杆直接写入材质 uniform 与弹簧解析解，三种材质与六个组件同步更新。
        </p>
      </div>
      <div class="tune__actions">
        <span class="tune__badge">LIVE</span>
        <button type="button" class="tune__reset" @click="reset">Reset</button>
        <button
          type="button"
          class="tune__toggle"
          :aria-expanded="open"
          aria-controls="tune-grid"
          @click="open = !open"
        >
          {{ open ? 'Hide' : 'Show' }}
        </button>
      </div>
    </header>

    <div v-show="open" id="tune-grid" class="tune__grid">
      <label
        v-for="control in controls"
        :key="control.key"
        class="tune__control"
        :class="{ 'is-dirty': dirty[control.key] }"
      >
        <span class="tune__label">
          <span class="tune__name">{{ control.label }}</span>
          <span class="tune__value">{{ format(control) }}</span>
        </span>
        <input
          v-model.number="tuningState[control.key]"
          class="tune__range"
          type="range"
          :min="control.min"
          :max="control.max"
          :step="control.step"
          @input="onInput(control.key)"
        />
        <span class="tune__hint">{{ control.hint }}</span>
      </label>
    </div>
  </section>
</template>

<style scoped>
.tune {
  position: relative;
  padding: 20px 22px 22px;
  border: 1px solid var(--pg-line);
  border-radius: 20px;
  background:
    radial-gradient(circle at 10% 0%, rgba(114, 168, 255, 0.14), transparent 46%),
    rgba(10, 14, 24, 0.72);
  isolation: isolate;
}

.tune__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 18px;
}

.tune__eyebrow {
  margin: 0 0 6px;
  font-size: 9px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: rgba(158, 190, 255, 0.72);
}

.tune__head h2 {
  margin: 0;
  font-size: 18px;
  letter-spacing: -0.01em;
  color: #f2f6ff;
}

.tune__desc {
  margin: 8px 0 0;
  max-width: 520px;
  font-size: 11px;
  line-height: 1.65;
  color: rgba(226, 234, 255, 0.62);
}

.tune__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}

.tune__badge {
  padding: 4px 7px;
  border: 1px solid rgba(124, 255, 214, 0.35);
  border-radius: 999px;
  font-size: 8px;
  letter-spacing: 0.18em;
  color: #8fffd9;
}

.tune__reset,
.tune__toggle {
  height: 28px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  color: rgba(240, 246, 255, 0.82);
  font-size: 10px;
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: background 160ms ease, border-color 160ms ease;
}

.tune__reset:hover,
.tune__toggle:hover {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.3);
}

.tune__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px 20px;
  margin-top: 20px;
}

.tune__control {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.tune__label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.tune__name {
  font-size: 10px;
  letter-spacing: 0.08em;
  color: rgba(232, 240, 255, 0.82);
}

.tune__value {
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  color: rgba(150, 188, 255, 0.92);
}

.tune__control.is-dirty .tune__value {
  color: #9fffd8;
}

.tune__hint {
  font-size: 9px;
  color: rgba(210, 222, 255, 0.46);
}

.tune__range {
  width: 100%;
  height: 18px;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}

.tune__range::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(116, 170, 255, 0.9), rgba(168, 130, 255, 0.7));
}

.tune__range::-webkit-slider-thumb {
  appearance: none;
  width: 13px;
  height: 13px;
  margin-top: -5px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 50%;
  background: #eaf1ff;
  box-shadow: 0 0 10px rgba(112, 160, 255, 0.5);
}

.tune__range::-moz-range-track {
  height: 3px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(116, 170, 255, 0.9), rgba(168, 130, 255, 0.7));
}

.tune__range::-moz-range-thumb {
  width: 13px;
  height: 13px;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 50%;
  background: #eaf1ff;
}

@media (max-width: 960px) {
  .tune__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 620px) {
  .tune {
    padding: 18px 16px;
  }

  .tune__head {
    flex-direction: column;
  }

  .tune__actions {
    align-self: stretch;
  }

  .tune__grid {
    grid-template-columns: 1fr;
    gap: 14px;
  }
}
</style>
