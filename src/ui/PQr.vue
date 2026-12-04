<template>
  <!-- The QR as a chip (board details 16–17). Every decoration sits outside the white well;
       the well keeps its 4-module quiet zone, black on #fff in every theme. -->
  <div class="qr-chip" role="img" :aria-label="label" data-test="qr-chip">
    <div class="qc-body" :style="{ '--qr-modules': `${board.size}px` }">
      <div class="qc-well" data-test="qr-well">
        <svg :viewBox="`0 0 ${board.size} ${board.size}`" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <rect :width="board.size" :height="board.size" fill="#fff" />
          <path v-for="(p, i) in paths" :key="i" :d="p.d" :fill="p.fill" />
          <text v-if="board.text.size >= 1" class="qc-logo" :x="board.text.x" :y="board.text.y" :font-size="board.text.size" fill="#000" text-anchor="middle" dominant-baseline="central">PD</text>
        </svg>
      </div>
      <span class="qc-frame" aria-hidden="true"><span class="qc-pin1"></span></span>
      <span v-for="side in SIDES" :key="side" class="qc-pins" :class="side" aria-hidden="true">
        <i v-for="n in PINS" :key="n"></i>
      </span>
      <template v-if="crop">
        <span v-for="c in CORNERS" :key="c" class="qc-mark" :class="c" aria-hidden="true"></span>
      </template>
      <span class="qc-silk" data-test="qr-silk" aria-hidden="true">{{ silk }}</span>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { boardQr, type BoardQr } from "./qr/boardQr";
import { chipLabel } from "./qr/chipLabel";

const SIDES = ["t", "r", "b", "l"] as const;
const CORNERS = ["tl", "tr", "bl", "br"] as const;

/**
 * A QR code drawn locally (no third party sees the link), as a chip on the board: pins,
 * a pin-1 mark and a silkscreen label read from the link. The code itself is drawn as
 * copper with a Paste Deck chip in the middle (`qr/boardQr`, level H). The root fills its
 * slot; the well is 84% of it, the rest holds the pins and label.
 */
export default defineComponent({
  props: {
    value: { type: String, required: true },
    label: { type: String, required: true },
    /** Crop marks outside the chip (the projector). */
    crop: { type: Boolean, default: false },
  },
  setup: () => ({ SIDES, CORNERS, PINS: 6 }),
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
    silk(): string {
      return chipLabel(this.value);
    },
  },
});
</script>

<style scoped>
/* Padding (in % of the slot's width) keeps the pins and silkscreen inside the slot, so
   parents need no extra room. Sizes inside are in cqi of the well. */
.qr-chip {
  --line: max(1.5px, 0.6cqi);
  --band: 3.2cqi;
  --pin: 3.6cqi;
  --pin-w: max(2px, 1.4cqi);
  --out: calc(var(--band) + var(--line) + var(--pin));
  position: relative;
  padding: 8% 8% calc(8% + max(12px, 5%));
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
/* Package outline, with a band of board colour between it and the white well. */
.qc-frame {
  position: absolute;
  inset: calc(-1 * (var(--band) + var(--line)));
  border: var(--line) solid var(--pd-color-text);
  pointer-events: none;
}
.qc-pin1 {
  position: absolute;
  left: calc(var(--band) * 0.15);
  top: calc(var(--band) * 0.15);
  width: calc(var(--band) * 0.7);
  height: calc(var(--band) * 0.7);
  background: var(--pd-color-text);
}
.qc-pins {
  position: absolute;
  display: flex;
  justify-content: space-evenly;
}
.qc-pins i {
  display: block;
  background: var(--pd-color-border-strong);
}
.qc-pins.t,
.qc-pins.b {
  left: 8%;
  right: 8%;
  height: var(--pin);
}
.qc-pins.t {
  top: calc(-1 * var(--out));
}
.qc-pins.b {
  bottom: calc(-1 * var(--out));
}
.qc-pins.t i,
.qc-pins.b i {
  width: var(--pin-w);
  height: 100%;
}
.qc-pins.l,
.qc-pins.r {
  top: 8%;
  bottom: 8%;
  width: var(--pin);
  flex-direction: column;
}
.qc-pins.l {
  left: calc(-1 * var(--out));
}
.qc-pins.r {
  right: calc(-1 * var(--out));
}
.qc-pins.l i,
.qc-pins.r i {
  height: var(--pin-w);
  width: 100%;
}
/* Silkscreen under the chip, inside the root's bottom padding. */
.qc-silk {
  position: absolute;
  left: -50%;
  right: -50%;
  top: calc(100% + var(--out) + 1.2cqi);
  text-align: center;
  font-family: var(--pd-font-display);
  font-size: max(9px, 3.6cqi);
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.06em;
  white-space: nowrap;
  color: var(--pd-color-text-secondary);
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
