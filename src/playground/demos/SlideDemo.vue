<script setup lang="ts">
import { ref } from 'vue'
import { GlassSlideToConfirm } from '@/components'
import { materialTuning, motionTuning } from '@/playground/tuning'
import DemoGroup from './DemoGroup.vue'
import DemoStage from './DemoStage.vue'

const sizes = ['mini', 'small', 'medium', 'large'] as const
const confirmed = ref<string[]>([])

function onConfirm(size: string): void {
  confirmed.value = [size, ...confirmed.value].slice(0, 3)
}
</script>

<template>
  <DemoStage variant="aurora" word="SLIDE" caption="FOUR SIZES · DRAG / REBOUND / CONFIRM" :height="390">
    <template #default="{ snapshotRoot }">
      <div class="slide-demo">
        <DemoGroup label="Sizes" hint="drag 1:1; release past 82% to confirm">
          <div v-for="size in sizes" :key="size" class="slide-demo__row">
            <span class="slide-demo__size">{{ size }}</span>
            <GlassSlideToConfirm
              :size="size"
              :label="`Slide ${size}`"
              confirm-label="Confirmed"
              :snapshot-root="snapshotRoot"
              :material-tuning="materialTuning"
              :motion="motionTuning"
              @confirm="onConfirm(size)"
            />
          </div>
        </DemoGroup>

        <DemoGroup label="Disabled" hint="spring is bypassed">
          <GlassSlideToConfirm
            size="medium"
            label="Disabled slide"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            disabled
          />
        </DemoGroup>

        <p class="slide-demo__log" aria-live="polite">
          Confirmed:
          <strong v-if="confirmed.length">{{ confirmed.join(' · ') }}</strong>
          <span v-else>drag a thumb to the end</span>
        </p>
      </div>
    </template>
  </DemoStage>
</template>

<style scoped>
.slide-demo {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 18px;
  width: min(520px, 100%);
}

.slide-demo__row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
}

.slide-demo__size {
  width: 46px;
  flex: none;
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(220, 232, 255, 0.54);
}

.slide-demo__log {
  margin: 0;
  font-size: 9.5px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(220, 232, 255, 0.54);
}

.slide-demo__log strong {
  color: rgba(160, 255, 222, 0.95);
}

.slide-demo__log span {
  margin-left: 6px;
  text-transform: none;
  letter-spacing: 0.02em;
  color: rgba(220, 232, 255, 0.38);
}
</style>
