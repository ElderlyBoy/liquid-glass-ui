<script setup lang="ts">
import { reactive, ref } from 'vue'
import { GlassSelect } from '@/components'
import type { GlassOption } from '@/components/shared'
import { materialTuning, motionTuning } from '@/playground/tuning'
import DemoGroup from './DemoGroup.vue'
import DemoStage from './DemoStage.vue'

const sizes = ['mini', 'small', 'medium', 'large'] as const

const baseOptions: GlassOption[] = [
  { label: 'Aurora', value: 'aurora' },
  { label: 'Sunset', value: 'sunset' },
  { label: 'Lagoon', value: 'lagoon' },
  { label: 'Mono', value: 'mono' },
]

const manyOptions: GlassOption[] = [
  ...baseOptions,
  { label: 'Ember', value: 'ember' },
  { label: 'Moss', value: 'moss' },
  { label: 'Paper', value: 'paper' },
]

const sizeGroups = reactive(sizes.map((size) => ({ size, model: 'aurora' })))
const countGroups = reactive([
  { label: '2 options', options: baseOptions.slice(0, 2), model: 'sunset' },
  { label: '7 options', options: manyOptions, model: 'lagoon' },
])

const largeRef = ref<InstanceType<typeof GlassSelect> | null>(null)
const keyboardRef = ref<InstanceType<typeof GlassSelect> | null>(null)
const expandedOpen = ref(false)

function openLarge(): void {
  largeRef.value?.openPanel()
}

function focusKeyboard(): void {
  keyboardRef.value?.focusTrigger()
}
</script>

<template>
  <DemoStage variant="lagoon" word="SELECT" caption="FOUR SIZES · COUNTS · KEYBOARD · DISABLED" :height="600">
    <template #default="{ snapshotRoot }">
      <div class="select-demo">
        <DemoGroup label="Sizes" hint="click to open; Escape / outside click closes">
          <GlassSelect
            v-for="group in sizeGroups"
            :key="group.size"
            v-model="group.model"
            :options="baseOptions"
            :size="group.size"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            :placeholder="`${group.size} select`"
            class="select-demo__item"
          />
        </DemoGroup>

        <DemoGroup label="Expanded state" hint="real open spring, not a static mock">
          <div class="select-demo__expanded" :class="{ 'is-expanded': expandedOpen }">
            <GlassSelect
              ref="largeRef"
              v-model="sizeGroups[3].model"
              :options="manyOptions.slice(0, 5)"
              size="large"
              :snapshot-root="snapshotRoot"
              :material-tuning="materialTuning"
              :motion="motionTuning"
              class="select-demo__item select-demo__item--wide"
              @open-change="expandedOpen = $event"
            />
            <button type="button" class="select-demo__button" @click="openLarge">Open large</button>
          </div>
        </DemoGroup>

        <DemoGroup label="Option counts" hint="panel height follows the list">
          <div v-for="group in countGroups" :key="group.label" class="select-demo__block">
            <span class="select-demo__caption">{{ group.label }}</span>
            <GlassSelect
              v-model="group.model"
              :options="group.options"
              size="medium"
              :snapshot-root="snapshotRoot"
              :material-tuning="materialTuning"
              :motion="motionTuning"
            />
          </div>
        </DemoGroup>

        <DemoGroup label="Disabled & keyboard" hint="Enter / ArrowDown opens; arrows move active option">
          <GlassSelect
            v-model="sizeGroups[0].model"
            :options="baseOptions"
            size="medium"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            disabled
            placeholder="Disabled"
            class="select-demo__item"
          />
          <GlassSelect
            ref="keyboardRef"
            v-model="sizeGroups[2].model"
            :options="baseOptions"
            size="medium"
            :snapshot-root="snapshotRoot"
            :material-tuning="materialTuning"
            :motion="motionTuning"
            class="select-demo__item"
          />
          <button type="button" class="select-demo__button" @click="focusKeyboard">Focus select</button>
        </DemoGroup>

        <p class="select-demo__note">
          Keyboard path: Tab or “Focus select” → Enter / Space opens → Arrow keys move → Enter chooses → Escape returns focus.
        </p>
      </div>
    </template>
  </DemoStage>
</template>

<style scoped>
.select-demo {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 18px;
  width: min(680px, 100%);
}

.select-demo__item {
  width: 160px;
  max-width: 100%;
}

.select-demo__item--wide {
  width: 210px;
}

.select-demo__expanded {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
}

.select-demo__expanded.is-expanded {
  min-height: 300px;
}

.select-demo__block {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.select-demo__caption {
  font-size: 8.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(220, 232, 255, 0.5);
}

.select-demo__button {
  height: 28px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  color: rgba(236, 244, 255, 0.84);
  font-size: 10px;
  cursor: pointer;
}

.select-demo__button:hover {
  background: rgba(255, 255, 255, 0.14);
}

.select-demo__note {
  margin: 0;
  font-size: 9.5px;
  line-height: 1.65;
  color: rgba(218, 230, 255, 0.44);
}
</style>
