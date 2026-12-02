<script setup lang="ts">
import { ref } from 'vue'
import { GlassButton } from '@/components'
import { materialTuning, motionTuning } from '@/playground/tuning'
import DemoGroup from './DemoGroup.vue'
import DemoStage from './DemoStage.vue'

const count = ref(0)
const loading = ref(false)
const sizes = ['mini', 'small', 'medium', 'large'] as const
const focusRef = ref<InstanceType<typeof GlassButton> | null>(null)

function focusDemo(): void {
  focusRef.value?.$el.focus()
}

let loadingTimer = 0

/** loading 时按钮会被禁用，因此用定时器自动复位，避免无法再次点击关闭 */
function simulateLoading(): void {
  if (loading.value) return
  loading.value = true
  window.clearTimeout(loadingTimer)
  loadingTimer = window.setTimeout(() => {
    loading.value = false
  }, 1600)
}
</script>

<template>
  <DemoStage variant="aurora" word="BUTTON" caption="FOUR SIZES · CLEAR / TINTED · ALL STATES" :height="430">
    <template #default="{ snapshotRoot }">
      <div class="button-demo">
        <DemoGroup label="Sizes" hint="click to count">
          <GlassButton
            v-for="size in sizes"
            :key="size"
            :size="size"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            @click="count += 1"
          >
            {{ size }}
          </GlassButton>
        </DemoGroup>

        <DemoGroup label="Material" hint="clear / tinted / icon">
          <GlassButton
            size="medium"
            material="clear"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            @click="count += 1"
          >
            Clear
          </GlassButton>
          <GlassButton
            size="medium"
            material="tinted"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            @click="count += 1"
          >
            Tinted
          </GlassButton>
          <GlassButton
            size="medium"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            @click="count += 1"
          >
            <template #icon>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 2.2 L9.7 6.1 L13.6 7.8 L9.7 9.5 L8 13.4 L6.3 9.5 L2.4 7.8 L6.3 6.1 Z" fill="currentColor" opacity="0.9" />
              </svg>
            </template>
            With icon
          </GlassButton>
        </DemoGroup>

        <DemoGroup label="Interaction states" hint="hover / press are live on every button">
          <GlassButton
            size="medium"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            @click="count += 1"
          >
            Hover / Press me
          </GlassButton>

          <GlassButton
            size="medium"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            disabled
          >
            Disabled
          </GlassButton>

          <GlassButton
            size="medium"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            :loading="loading"
            @click="simulateLoading"
          >
            {{ loading ? 'Loading' : 'Click to load' }}
          </GlassButton>

          <GlassButton
            ref="focusRef"
            size="medium"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            @click="focusDemo"
          >
            Focus ring · click
          </GlassButton>
        </DemoGroup>

        <p class="button-demo__count">
          Clicks <strong>{{ count }}</strong>
          <span>· loading is a real prop, not a CSS costume</span>
        </p>
      </div>
    </template>
  </DemoStage>
</template>

<style scoped>
.button-demo {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 18px;
  width: min(640px, 100%);
}

.button-demo__count {
  margin: 0;
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.6);
}

.button-demo__count strong {
  color: rgba(255, 255, 255, 0.92);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.button-demo__count span {
  margin-left: 8px;
  letter-spacing: 0.02em;
  text-transform: none;
  color: rgba(200, 216, 255, 0.42);
}
</style>

