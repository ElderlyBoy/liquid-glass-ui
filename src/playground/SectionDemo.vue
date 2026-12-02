<script setup lang="ts">
import { computed, type Component } from 'vue'
import type { PlaygroundSection } from './sections'
import ButtonDemo from './demos/ButtonDemo.vue'
import ActionDemo from './demos/ActionDemo.vue'
import TabsDemo from './demos/TabsDemo.vue'
import SlideDemo from './demos/SlideDemo.vue'
import CardDemo from './demos/CardDemo.vue'
import SelectDemo from './demos/SelectDemo.vue'

const props = defineProps<{ section: PlaygroundSection }>()

const demos: Record<string, Component> = {
  'glass-button': ButtonDemo,
  'glass-action-button': ActionDemo,
  'glass-tabs': TabsDemo,
  'glass-slide-to-confirm': SlideDemo,
  'glass-card': CardDemo,
  'glass-select': SelectDemo,
}

const demo = computed<Component | null>(() => demos[props.section.id] ?? null)
</script>

<template>
  <section :id="section.id" class="pg-sec">
    <header class="pg-sec__head">
      <span class="pg-sec__no">{{ section.no }}</span>
      <div class="pg-sec__title">
        <h2>{{ section.name }}</h2>
        <p>{{ section.desc }}</p>
      </div>
      <ul class="pg-sec__meta" aria-label="Supported sizes">
        <li v-for="size in section.sizes" :key="size" class="pg-chip">{{ size }}</li>
      </ul>
    </header>

    <div class="pg-stage pg-stage--live">
      <component :is="demo" v-if="demo" :key="section.id" />
      <div v-else class="pg-note">
        <span class="pg-note__phase">{{ section.phase }}</span>
        <p>{{ section.note }}</p>
      </div>
    </div>
  </section>
</template>
