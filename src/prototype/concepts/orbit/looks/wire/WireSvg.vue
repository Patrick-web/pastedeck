<template>
  <svg class="wire-svg" :class="{ muted }" :width="frame.w" :height="frame.h" :viewBox="`0 0 ${frame.w} ${frame.h}`" aria-hidden="true">
    <path v-for="p in paths" :key="p.key" :class="`s-${p.key}`" :d="p.d" />
  </svg>
</template>

<script lang="ts">
/** PROTOTYPE: the wire model as a flat, still SVG: what slow phones and reduced motion get. */
import { defineComponent, type PropType } from "vue";
import { STYLE_ORDER, pathOf, type Frame, type LineSet, type StyleKey } from "./scene";

export default defineComponent({
  props: {
    lines: { type: Object as PropType<LineSet>, required: true },
    frame: { type: Object as PropType<Frame>, required: true },
    muted: { type: Boolean, default: false },
  },
  computed: {
    paths(): Array<{ key: StyleKey; d: string }> {
      return STYLE_ORDER.flatMap((key) => {
        const flat = this.lines[key];
        return flat?.length ? [{ key, d: pathOf(this.frame, flat) }] : [];
      });
    },
  },
});
</script>

<style scoped>
.wire-svg {
  position: absolute;
  inset: 0;
  overflow: visible;
}
path {
  fill: none;
  stroke-width: 1;
  stroke-linecap: square;
  vector-effect: non-scaling-stroke;
}
.s-grid,
.s-hall,
.s-seat,
.s-boxDim {
  stroke: var(--pd-color-border-subtle);
}
.s-beamFaint {
  stroke: var(--pd-color-border-subtle);
  stroke-dasharray: 2 4;
}
.s-floor,
.s-beam,
.s-box,
.s-stage {
  stroke: var(--pd-color-border);
}
.s-boxGhost {
  stroke: var(--pd-color-text-muted);
  stroke-dasharray: 3 3;
  opacity: 0.6;
}
.s-boxOn,
.s-lit,
.s-seatOn {
  stroke: var(--pd-color-text);
  stroke-width: 1.5;
}
.s-litIn {
  stroke: var(--pd-color-text-secondary);
  stroke-width: 1.25;
}
.s-relay,
.s-locker {
  stroke: var(--pd-color-border-strong);
  stroke-width: 1.25;
}
.s-boxWarn,
.s-danger {
  stroke: var(--pd-color-danger);
  stroke-width: 1.5;
}
.s-ok {
  stroke: var(--pd-color-success);
  stroke-width: 1.5;
}
.muted .s-boxOn,
.muted .s-lit,
.muted .s-seatOn,
.muted .s-litIn {
  stroke: var(--pd-color-text-secondary);
}
.muted {
  opacity: 0.75;
}
</style>
