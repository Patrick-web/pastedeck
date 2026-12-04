<template>
  <div class="empty-board" role="status">
    <div class="fp" aria-hidden="true"><span v-for="n in 3" :key="n" class="foot"><i class="pin1"></i><b class="ref">P{{ n }}</b></span></div>
    <p class="label">{{ label }}</p>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";

/** Circuit board detail 26: an empty list as an unpopulated board: dashed footprints and one silkscreen label. */
export default defineComponent({
  props: { label: { type: String, required: true } },
});
</script>

<style scoped>
.empty-board {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 0;
}
.fp {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.foot {
  position: relative;
  height: 44px;
  border: 1px dashed var(--pd-color-border);
}
.foot:nth-child(2) {
  height: 64px;
}
.pin1 {
  position: absolute;
  top: 5px;
  left: 5px;
  width: 5px;
  height: 5px;
  border: 1px dashed var(--pd-color-border);
}
.ref {
  position: absolute;
  top: -7px;
  right: 8px;
  padding: 0 4px;
  background: var(--legend-bg, var(--pd-color-bg));
  font: 700 9px/12px var(--pd-font-display);
  letter-spacing: 0.06em;
  color: var(--pd-color-text-muted);
}
.label {
  margin: 0;
  text-align: center;
  font: 700 11px/16px var(--pd-font-display);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
</style>
