<script setup lang="ts">
import { ref } from 'vue'
import { GlassActionButton } from '@/components'
import { materialTuning, motionTuning } from '@/playground/tuning'
import DemoGroup from './DemoGroup.vue'
import DemoStage from './DemoStage.vue'

const sizes = ['mini', 'small', 'medium', 'large'] as const
const log = ref<string[]>([])

function note(message: string): void {
  log.value = [message, ...log.value].slice(0, 3)
}

function delayed(ms: number, fail = false): () => Promise<unknown> {
  return () =>
    new Promise((resolve, reject) => {
      window.setTimeout(() => {
        if (fail) reject(new Error('Publish failed'))
        else resolve(`published-${Date.now()}`)
      }, ms)
    })
}

const actions = sizes.map((size) => ({ size, action: delayed(1400) }))
const outcomes = [
  { label: 'Async success', action: delayed(1100, false) },
  { label: 'Async error', action: delayed(1000, true) },
]
</script>

<template>
  <DemoStage variant="lagoon" word="ACTION" caption="FOUR SIZES · REAL ASYNC PENDING / SUCCESS / ERROR" :height="440">
    <template #default="{ snapshotRoot }">
      <div class="action-demo">
        <DemoGroup label="Sizes" hint="click each row; pending locks repeat clicks">
          <div v-for="entry in actions" :key="entry.size" class="action-demo__row">
            <span class="action-demo__size">{{ entry.size }}</span>
            <GlassActionButton
              :size="entry.size"
              :snapshot-root="snapshotRoot"
              :material-tuning="materialTuning"
              :motion="motionTuning"
              :action="entry.action"
              class="action-demo__button"
              @success="note(`${entry.size}: success`)"
              @error="note(`${entry.size}: error`)"
            >
              Publish {{ entry.size }}
            </GlassActionButton>
          </div>
        </DemoGroup>

        <DemoGroup label="Async outcomes" hint="pending is visible for ~1s">
          <div class="action-demo__inline">
            <GlassActionButton
              v-for="outcome in outcomes"
              :key="outcome.label"
              :snapshot-root="snapshotRoot"
              :material-tuning="materialTuning"
              :motion="motionTuning"
              :action="outcome.action"
              @success="note(`${outcome.label}: success`)"
              @error="note(`${outcome.label}: error`)"
            >
              {{ outcome.label }}
            </GlassActionButton>
          </div>
        </DemoGroup>

        <div class="action-demo__log" aria-live="polite">
          <span class="action-demo__log-label">Events</span>
          <span v-if="!log.length" class="action-demo__empty">waiting for an action</span>
          <span v-for="entry in log" :key="entry" class="action-demo__event">{{ entry }}</span>
        </div>
      </div>
    </template>
  </DemoStage>
</template>

<style scoped>
.action-demo {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 16px;
  width: min(560px, 100%);
}

.action-demo__row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
}

.action-demo__size {
  width: 46px;
  flex: none;
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(220, 232, 255, 0.54);
}

.action-demo__button {
  width: 280px;
  max-width: 100%;
}

.action-demo__inline {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 10px;
}

.action-demo__log {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-height: 22px;
  font-size: 9.5px;
  letter-spacing: 0.04em;
}

.action-demo__log-label {
  padding: 3px 6px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 4px;
  color: rgba(255, 255, 255, 0.62);
  text-transform: uppercase;
  letter-spacing: 0.14em;
}

.action-demo__event {
  color: rgba(170, 255, 222, 0.9);
}

.action-demo__empty {
  color: rgba(210, 225, 255, 0.42);
}
</style>
