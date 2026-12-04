<template>
  <div class="meter" :class="tone" role="meter" :aria-label="label" :aria-valuenow="used" aria-valuemin="0" :aria-valuemax="max"
    :aria-valuetext="text || undefined" :style="{ '--cells': cells }">
    <span v-for="n in cells" :key="n" :class="{ on: n <= lit }"></span>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";

/**
 * Circuit board detail 24: the one progress indicator. `cells` steps (20 by default), each on or off,
 * never partly lit; all cells only at 100 %. Used for usage, sending and countdowns alike.
 */
export default defineComponent({
  props: {
    used: { type: Number, required: true },
    max: { type: Number, default: 1 },
    label: { type: String, required: true },
    text: { type: String, default: "" },
    cells: { type: Number, default: 20 },
    /** info: something on its way (a transfer); default: an amount (storage, seats). */
    tone: { type: String as PropType<"default" | "info" | "warn" | "danger">, default: "default" },
  },
  computed: {
    lit(): number {
      const r = this.max > 0 ? Math.max(0, Math.min(1, this.used / this.max)) : 0;
      return r >= 1 ? this.cells : Math.min(this.cells - 1, Math.round(r * this.cells));
    },
  },
});
</script>

<style scoped>
.meter {
  display: grid;
  grid-template-columns: repeat(var(--cells), 1fr);
  gap: 2px;
  height: 8px;
}
.meter span {
  border: 1px solid var(--pd-color-border);
}
.meter span.on {
  background: var(--pd-color-text);
  border-color: var(--pd-color-text);
}
.meter.info span.on {
  background: var(--pd-color-info);
  border-color: var(--pd-color-info);
}
.meter.warn span.on {
  background: var(--pd-color-warning);
  border-color: var(--pd-color-warning);
}
.meter.danger span.on {
  background: var(--pd-color-danger);
  border-color: var(--pd-color-danger);
}
</style>
