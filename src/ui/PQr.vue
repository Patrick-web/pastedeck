<template>
  <!-- Just the code: black on #fff in every theme, with its 4-module quiet zone. -->
  <div class="qr-chip" :class="{ crop }" role="img" :aria-label="label" data-test="qr-chip">
    <div class="qc-body" :style="{ '--qr-modules': `${board.size}px` }">
      <div class="qc-well" data-test="qr-well">
        <svg :viewBox="`0 0 ${board.size} ${board.size}`" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect :width="board.size" :height="board.size" fill="#fff" />
          <path v-for="(p, i) in paths" :key="i" :d="p.d" :fill="p.fill" />
          <text v-if="board.text.size >= 1" class="qc-logo" :x="board.text.x" :y="board.text.y" :font-size="board.text.size" fill="#000" text-anchor="middle" dominant-baseline="central">PD</text>
        </svg>
      </div>
      <template v-if="crop">
        <span v-for="c in CORNERS" :key="c" class="qc-mark" :class="c" aria-hidden="true"></span>
      </template>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { boardQr, type BoardQr } from "./qr/boardQr";

const CORNERS = ["tl", "tr", "bl", "br"] as const;

/**
 * A QR code drawn locally (no third party sees the link), with a Paste Deck mark in the
 * middle (`qr/boardQr`, level H). The root fills its slot; with crop marks (the projector)
 * the well is 84% of it, the rest holds the marks.
 */
export default defineComponent({
  props: {
    value: { type: String, required: true },
    label: { type: String, required: true },
    /** Crop marks outside the chip (the projector). */
    crop: { type: Boolean, default: false },
  },
  setup: () => ({ CORNERS }),
  computed: {
    board(): BoardQr {
      return boardQr(this.value);
    },
    /** Consecutive boxes of one colour as one path, in drawing order. */
    paths(): Array<{ fill: string; d: string }> {
      const out: Array<{ fill: string; d: string }> = [];
      for (const b of this.board.boxes) {
        const fill = b.fill === "k" ? "#000" : "#fff";
        const d = `M${+b.x.toFixed(3)} ${+b.y.toFixed(3)}h${+b.w.toFixed(3)}v${+b.h.toFixed(3)}h${-b.w.toFixed(3)}z`;
        const last = out[out.length - 1];
        if (last?.fill === fill) last.d += d;
        else out.push({ fill, d });
      }
      return out;
    },
  },
});
</script>

<style scoped>
/* With crop marks, padding (in % of the slot's width) keeps them inside the slot, so
   parents need no extra room. Sizes inside are in cqi of the well. */
.qr-chip {
  --line: max(1.5px, 0.6cqi);
  --out: 3cqi;
  position: relative;
}
.qr-chip.crop {
  padding: 8%;
}
/* The well wraps the symbol and its 4-module quiet zone exactly. From 2 px a module up it
   is the largest whole number of pixels a module that fits the slot (where round() is
   supported), centred; below that it fills the slot. */
.qc-body {
  position: relative;
  container-type: inline-size;
  width: 100%;
  width: max(min(100%, calc(2 * var(--qr-modules) - 0.01px)), round(down, calc(100% + 0.5px), var(--qr-modules)));
  margin-inline: auto;
}
.qc-well {
  aspect-ratio: 1;
  background: #fff;
}
/* Sharp modules: square corners, no smoothing between them. */
.qc-well svg {
  width: 100%;
  height: 100%;
  display: block;
  shape-rendering: crispEdges;
}
.qc-logo {
  font-family: "Space Grotesk Variable", "Space Grotesk", var(--pd-font-display), sans-serif;
  font-weight: 700;
  letter-spacing: -0.02em;
}
/* Crop marks (the projector): L shapes beyond the pins, at the corners only. */
.qc-mark {
  --gap: calc(var(--out) + 1.5cqi);
  --len: 3.5cqi;
  position: absolute;
  width: var(--len);
  height: var(--len);
  border: 0 solid var(--pd-color-text-muted);
}
.qc-mark.tl {
  left: calc(-1 * var(--gap) - var(--len));
  top: calc(-1 * var(--gap) - var(--len));
  border-right-width: var(--line);
  border-bottom-width: var(--line);
}
.qc-mark.tr {
  right: calc(-1 * var(--gap) - var(--len));
  top: calc(-1 * var(--gap) - var(--len));
  border-left-width: var(--line);
  border-bottom-width: var(--line);
}
.qc-mark.bl {
  left: calc(-1 * var(--gap) - var(--len));
  bottom: calc(-1 * var(--gap) - var(--len));
  border-right-width: var(--line);
  border-top-width: var(--line);
}
.qc-mark.br {
  right: calc(-1 * var(--gap) - var(--len));
  bottom: calc(-1 * var(--gap) - var(--len));
  border-left-width: var(--line);
  border-top-width: var(--line);
}
</style>
