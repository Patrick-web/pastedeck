<template>
  <footer class="status-strip" :class="{ wide }">
    <!-- One line along the bottom. Left: the state, announced. Right: only what needs attention now. -->
    <p class="st-left" role="status" :data-test="statusTest"><slot /></p>
    <slot name="right" />
  </footer>
</template>

<script lang="ts">
import { defineComponent } from "vue";

/**
 * The status strip shared by the room and the event host: thin, plain text (an LED in the
 * slot carries the colour). Put a `.st-action` button (Try now) in the default slot and
 * `.st-item` warnings in the `right` slot.
 */
export default defineComponent({
  props: {
    /** data-test for the announced state, so each screen keeps its own. */
    statusTest: { type: String, default: "status" },
    /** Wide layout: the strip lines up with the wider page margins. */
    wide: { type: Boolean, default: false },
  },
});
</script>

<style scoped>
.status-strip {
  flex: none;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 30px;
  padding: 0 var(--pd-size-margin, 16px) env(safe-area-inset-bottom);
  border-top: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-bg);
  font-family: var(--pd-font-mono);
  font-size: 12px;
  line-height: 16px;
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.status-strip.wide {
  padding-left: 24px;
  padding-right: 24px;
}
.status-strip p,
.status-strip :deep(p) {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
}
.st-left {
  margin-right: auto !important;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* The state's words give way (with "…"); the LED and Try now never do */
.status-strip :deep(.st-text) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.status-strip :deep(.st-left > :not(.st-text)) {
  flex: none;
}
.status-strip :deep(.st-item) {
  color: var(--pd-color-text);
}
.status-strip :deep(.st-item svg) {
  flex: none;
  color: var(--pd-color-warning);
}
.status-strip :deep(.st-action) {
  min-height: 24px;
  padding: 0 8px;
  margin-left: 4px;
  border: 1px solid var(--pd-color-border-strong);
  background: transparent;
  color: var(--pd-color-text);
  font: inherit;
  cursor: pointer;
}
</style>
