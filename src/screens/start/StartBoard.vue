<template>
  <!-- A still drawing: your device as a chip, wired to empty slots for the devices you'll add. Decoration only. -->
  <svg class="start-board" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false" data-test="start-board">
    <!-- Traces: 0°/45°/90° only, solid out of the chip, dashed where no device is yet -->
    <g class="trace">
      <path d="M118 90H176" />
      <path d="M176 90L226 40H258" class="dash" />
      <path d="M176 90H258" class="dash" />
      <path d="M176 90L226 140H258" class="dash" />
    </g>
    <g class="via">
      <circle cx="176" cy="90" r="4" />
      <circle cx="226" cy="40" r="3" />
      <circle cx="226" cy="140" r="3" />
    </g>

    <!-- Your chip -->
    <g class="pins">
      <rect v-for="x in [52, 66, 80, 94]" :key="`t${x}`" :x="x" y="56" width="4" height="8" />
      <rect v-for="x in [52, 66, 80, 94]" :key="`b${x}`" :x="x" y="116" width="4" height="8" />
    </g>
    <rect class="chip" x="38" y="64" width="80" height="52" />
    <rect class="dot" x="44" y="70" width="6" height="6" />
    <text class="chip-label" x="78" y="96" text-anchor="middle">YOU</text>

    <!-- Empty slots, one per kind of device -->
    <g v-for="slot in SLOTS" :key="slot.y" class="slot">
      <rect x="258" :y="slot.y - 18" width="96" height="36" />
      <path :d="slot.icon" :transform="`translate(276 ${slot.y - 12})`" />
      <path class="plus" :d="`M326 ${slot.y}h10M331 ${slot.y - 5}v10`" />
    </g>
  </svg>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { ICONS } from "../../ui/icons";

/** The slots' centres and icons: a phone, a laptop and a tablet, waiting to be added. */
const SLOTS = [
  { y: 40, icon: ICONS.phone },
  { y: 90, icon: ICONS.laptop },
  { y: 140, icon: ICONS.tablet },
];

export default defineComponent({
  data: () => ({ SLOTS }),
});
</script>

<style scoped>
.start-board {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.trace path {
  fill: none;
  stroke: var(--pd-color-border-strong);
  stroke-width: 2;
  stroke-linecap: square;
}
.trace .dash {
  stroke-dasharray: 6 5;
}
.via circle {
  fill: var(--pd-color-bg);
  stroke: var(--pd-color-border-strong);
  stroke-width: 2;
}
.pins rect {
  fill: var(--pd-color-border-strong);
}
.chip {
  fill: var(--pd-color-text);
}
.dot {
  fill: var(--pd-color-bg);
}
.chip-label {
  fill: var(--pd-color-bg);
  font-family: var(--pd-font-display);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.06em;
}
.slot rect {
  fill: var(--pd-color-bg);
  stroke: var(--pd-color-border-strong);
  stroke-width: 1.5;
  stroke-dasharray: 4 4;
}
.slot path {
  fill: none;
  stroke: var(--pd-color-text-secondary);
  stroke-width: 1.5;
  stroke-linecap: square;
}
.slot .plus {
  stroke: var(--pd-color-text-muted, var(--pd-color-text-secondary));
}
</style>
