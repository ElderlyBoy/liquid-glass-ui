<script setup lang="ts">
import { reactive } from 'vue'
import { GlassTabs } from '@/components'
import type { GlassOption } from '@/components/shared'
import { materialTuning, motionTuning } from '@/playground/tuning'
import DemoGroup from './DemoGroup.vue'
import DemoStage from './DemoStage.vue'

const sizes = ['mini', 'small', 'medium', 'large'] as const

const shortOptions: GlassOption[] = [
  { label: 'Overview', value: 'overview' },
  { label: 'API', value: 'api' },
  { label: 'Tokens', value: 'tokens' },
]

const longOptions: GlassOption[] = [
  ...shortOptions,
  { label: 'Motion', value: 'motion' },
  { label: 'A11y', value: 'a11y' },
  { label: 'Recipes', value: 'recipes' },
]

const sizeGroups = reactive(sizes.map((size) => ({ size, model: 'overview' })))
const countGroups = reactive([
  { label: '3 options', options: shortOptions, model: 'api' },
  { label: '6 options', options: longOptions, model: 'motion' },
])
const verticalGroups = reactive([
  { label: 'Medium · 4 options', size: 'medium' as const, options: longOptions.slice(0, 4), model: 'overview' },
  { label: 'Large · 5 options', size: 'large' as const, options: longOptions.slice(0, 5), model: 'tokens' },
])
</script>

<template>
  <DemoStage
    variant="sunset"
    word="TABS"
    caption="FOUR SIZES · OPTION COUNTS · HORIZONTAL / VERTICAL"
    :height="540"
  >
    <template #default="{ snapshotRoot }">
      <div class="tabs-demo">
        <DemoGroup label="Sizes" hint="lens springs between tabs">
          <GlassTabs
            v-for="group in sizeGroups"
            :key="group.size"
            v-model="group.model"
            :items="shortOptions"
            :size="group.size"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
          />
        </DemoGroup>

        <DemoGroup label="Option counts" hint="same component, different widths">
          <div v-for="group in countGroups" :key="group.label" class="tabs-demo__block">
            <span class="tabs-demo__caption">{{ group.label }}</span>
            <GlassTabs
              v-model="group.model"
              :items="group.options"
              size="small"
              :snapshot-root="snapshotRoot"
              :material-tuning="materialTuning"
              :motion="motionTuning"
            />
          </div>
        </DemoGroup>

        <DemoGroup label="Orientation" hint="vertical uses ArrowUp / ArrowDown">
          <div class="tabs-demo__vertical">
            <div v-for="group in verticalGroups" :key="group.label" class="tabs-demo__block">
              <span class="tabs-demo__caption">{{ group.label }}</span>
              <GlassTabs
                v-model="group.model"
                :items="group.options"
                :size="group.size"
                orientation="vertical"
                :snapshot-root="snapshotRoot"
                :material-tuning="materialTuning"
                :motion="motionTuning"
              />
            </div>
          </div>
        </DemoGroup>

        <p class="tabs-demo__models">
          Selected:
          <code v-for="group in sizeGroups" :key="group.size">{{ group.size }}={{ group.model }}</code>
        </p>
      </div>
    </template>
  </DemoStage>
</template>

<style scoped>
.tabs-demo {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 20px;
  width: min(680px, 100%);
}

.tabs-demo__block {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.tabs-demo__caption {
  font-size: 8.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(220, 230, 255, 0.5);
}

.tabs-demo__vertical {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 18px;
}

.tabs-demo__models {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  font-size: 9px;
  color: rgba(220, 230, 255, 0.5);
}

.tabs-demo__models code {
  padding: 3px 6px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(190, 255, 232, 0.9);
  font-family: ui-monospace, monospace;
}
</style>

