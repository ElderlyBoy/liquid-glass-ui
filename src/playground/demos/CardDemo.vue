<script setup lang="ts">
import { GlassCard } from '@/components'
import type { GlassMaterialKind } from '@/types'
import { materialTuning } from '@/playground/tuning'
import DemoGroup from './DemoGroup.vue'
import DemoStage from './DemoStage.vue'

const sizes = ['mini', 'small', 'medium', 'large'] as const
const materials: { kind: GlassMaterialKind; title: string; desc: string; value: string; delta: string }[] = [
  {
    kind: 'clear',
    title: 'Clear glass',
    desc: 'Specular highlights and a crisp rim, no diffusion.',
    value: '42.8k',
    delta: '+12.4% this week',
  },
  {
    kind: 'frosted',
    title: 'Frosted glass',
    desc: 'Blurred backdrop for dense dashboards and reading.',
    value: '18.6%',
    delta: '+3.1 pt conversion',
  },
  {
    kind: 'tinted',
    title: 'Tinted glass',
    desc: 'Color wash keeps hierarchy without hiding the scene.',
    value: '96.2',
    delta: 'P95 latency · ms',
  },
]
</script>

<template>
  <DemoStage variant="mono" word="CARD" caption="FOUR SIZES · CLEAR / FROSTED / TINTED" :height="650">
    <template #default="{ snapshotRoot }">
      <div class="card-demo">
        <DemoGroup label="Material" hint="same content, different optics">
          <div class="card-demo__materials">
            <GlassCard
              v-for="item in materials"
              :key="item.kind"
              size="medium"
              :material="item.kind"
              :snapshot-root="snapshotRoot"
              :material-tuning="materialTuning"
              class="card-demo__card card-demo__card--medium"
            >
              <template #header>
                <div class="card-demo__eyebrow">
                  <span class="card-demo__icon" aria-hidden="true">
                    <svg viewBox="0 0 16 16">
                      <path d="M8 2 L14 5.4 V10.6 L8 14 L2 10.6 V5.4 Z" fill="none" stroke="currentColor" stroke-width="1.1" />
                      <circle cx="8" cy="8" r="2.1" fill="currentColor" opacity="0.8" />
                    </svg>
                  </span>
                  <span>{{ item.kind }}</span>
                </div>
              </template>
              <h3>{{ item.title }}</h3>
              <p>{{ item.desc }}</p>
              <div class="card-demo__stat">
                <strong>{{ item.value }}</strong>
                <span>{{ item.delta }}</span>
              </div>
            </GlassCard>
          </div>
        </DemoGroup>

        <DemoGroup label="Sizes" hint="mini → large keeps the metric block">
          <div class="card-demo__sizes">
            <GlassCard
              v-for="size in sizes"
              :key="size"
              :size="size"
              material="frosted"
              :snapshot-root="snapshotRoot"
              :material-tuning="materialTuning"
              class="card-demo__card"
              :class="`card-demo__card--${size}`"
            >
              <template #header>
                <div class="card-demo__eyebrow">
                  <span class="card-demo__icon" aria-hidden="true">
                    <svg viewBox="0 0 16 16">
                      <path d="M2 12 L6 7 L9 10 L11 8 L14 12" fill="none" stroke="currentColor" stroke-width="1.2" />
                      <circle cx="11" cy="4.5" r="1.5" fill="currentColor" opacity="0.7" />
                    </svg>
                  </span>
                  <span>{{ size }}</span>
                </div>
              </template>
              <h3>{{ size }} card</h3>
              <p>Snapshot-aware glass over a real DOM scene.</p>
              <div class="card-demo__stat">
                <strong>24.7k</strong>
                <span>+8.6% MoM</span>
              </div>
            </GlassCard>
          </div>
        </DemoGroup>

        <p class="card-demo__note">
          Every card samples the scene behind it; pointer glow follows the cursor over the surface.
        </p>
      </div>
    </template>
  </DemoStage>
</template>

<style scoped>
.card-demo {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 20px;
  width: min(760px, 100%);
}

.card-demo__materials {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.card-demo__sizes {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 12px;
}

.card-demo__card {
  width: 100%;
}

.card-demo__card--mini {
  width: 136px;
}

.card-demo__card--small {
  width: 160px;
}

.card-demo__card--medium {
  width: 188px;
}

.card-demo__card--large {
  width: 236px;
}

.card-demo__eyebrow {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(225, 235, 255, 0.72);
}

.card-demo__icon {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.12);
  color: rgba(180, 230, 255, 0.9);
}

.card-demo__icon svg {
  width: 12px;
  height: 12px;
}

.card-demo h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 620;
  letter-spacing: -0.01em;
  color: #f5f8ff;
}

.card-demo p {
  margin: 6px 0 12px;
  font-size: 10.5px;
  line-height: 1.55;
  color: rgba(222, 232, 255, 0.58);
}

.card-demo__stat {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding-top: 9px;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
}

.card-demo__stat strong {
  font-size: 18px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: rgba(158, 255, 224, 0.95);
}

.card-demo__stat span {
  font-size: 9px;
  color: rgba(220, 232, 255, 0.5);
}

.card-demo__note {
  margin: 0;
  font-size: 9.5px;
  line-height: 1.6;
  color: rgba(218, 230, 255, 0.42);
}

@media (max-width: 720px) {
  .card-demo__materials {
    grid-template-columns: 1fr;
  }

  .card-demo__card--mini,
  .card-demo__card--small,
  .card-demo__card--medium,
  .card-demo__card--large {
    width: 100%;
  }
}
</style>



