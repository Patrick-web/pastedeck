<template>
  <!-- One dot per connected person, out of the plan's seats. Anonymous: no names, no lanes. -->
  <span class="dots" :class="{ full: count >= max }" :style="{ '--cols': String(cols) }" aria-hidden="true">
    <span v-for="i in max" :key="i" class="d" :class="{ on: i <= count }"></span>
  </span>
</template>

<script lang="ts">
import { defineComponent } from "vue";

export default defineComponent({
  props: {
    count: { type: Number, required: true },
    max: { type: Number, required: true },
    cols: { type: Number, default: 20 },
  },
});
</script>

<style scoped>
.dots {
  display: grid;
  grid-template-columns: repeat(var(--cols), var(--dot, 4px));
  gap: var(--dot-gap, 2px);
}
.d {
  width: var(--dot, 4px);
  height: var(--dot, 4px);
  border-radius: 50%;
  background: color-mix(in srgb, var(--pd-color-text-secondary) 22%, transparent);
  transition: background-color var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.d.on {
  background: var(--pd-color-accent);
}
@media (prefers-reduced-motion: reduce) {
  .d {
    transition: none;
  }
}
</style>
