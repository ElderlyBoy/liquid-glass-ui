<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    hint?: string
  }>(),
  { hint: '' },
)
</script>

<template>
  <div class="demo-group">
    <div class="demo-group__head">
      <span class="demo-group__label">{{ label }}</span>
      <span v-if="hint" class="demo-group__hint">{{ hint }}</span>
    </div>
    <div class="demo-group__body">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.demo-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.demo-group__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 0 2px;
}

.demo-group__label {
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(222, 232, 255, 0.62);
}

.demo-group__hint {
  font-size: 9px;
  letter-spacing: 0.04em;
  color: rgba(170, 192, 235, 0.5);
}

.demo-group__body {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}
</style>
