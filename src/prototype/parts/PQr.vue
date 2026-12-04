<template>
  <!-- Board detail 16–17: the QR as a chip. Every decoration sits outside the white well;
       the well keeps its 4-module quiet zone, black on #fff in every theme. -->
  <div v-if="asChip" class="qr-chip" :class="{ crop: showCrop }" role="img" :aria-label="label" data-test="qr-chip">
    <div class="qc-body">
      <div class="qc-well" v-html="svg"></div>
      <span class="qc-frame" aria-hidden="true"><span class="qc-pin1"></span></span>
      <span v-for="side in SIDES" :key="side" class="qc-pins" :class="side" aria-hidden="true">
        <i v-for="n in PINS" :key="n"></i>
      </span>
      <template v-if="showCrop">
        <span v-for="c in CORNERS" :key="c" class="qc-mark" :class="c" aria-hidden="true"></span>
      </template>
      <span class="qc-silk" aria-hidden="true">{{ silk }}</span>
    </div>
  </div>
  <div v-else class="qr" v-html="svg" role="img" :aria-label="label"></div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import QRCode from "qrcode";
import { details } from "../details";

const SIDES = ["t", "r", "b", "l"] as const;
const CORNERS = ["tl", "tr", "bl", "br"] as const;

/** A QR code drawn locally: no third party sees the link. Dark on pure white in every scheme. */
export default defineComponent({
  props: {
    value: { type: String, required: true },
    label: { type: String, required: true },
    /** "L" for projected codes (bigger modules), "M" elsewhere. */
    level: { type: String as PropType<"L" | "M">, default: "M" },
    /** Draw as a chip even when the QR details are off (the projector's detail 30). */
    chip: { type: Boolean, default: false },
    /** Crop marks outside the chip (projector), shown with the QR details. */
    crop: { type: Boolean, default: false },
    /** Silkscreen under the chip; derived from the link when not given. */
    chipLabel: { type: String, default: "" },
  },
  setup: () => ({ details, SIDES, CORNERS, PINS: 6 }),
  data: () => ({ svg: "" }),
  computed: {
    asChip(): boolean {
      return this.details.qr || this.chip;
    },
    showCrop(): boolean {
      return this.crop && this.details.qr;
    },
    /** A host link has a third part (the host token) after the event id and key. */
    silk(): string {
      if (this.chipLabel) return this.chipLabel;
      const event = /#event=([^&]*)/.exec(this.value)?.[1];
      if (event && event.split(".").length > 2) return "HOST LINK · PRIVATE";
      return "SCAN TO JOIN";
    },
  },
  watch: {
    value: { handler: "draw", immediate: true },
  },
  methods: {
    async draw() {
      this.svg = await QRCode.toString(this.value, { type: "svg", margin: 4, errorCorrectionLevel: this.level, color: { dark: "#000000", light: "#ffffff" } });
    },
  },
});
</script>

<style scoped>
.qr {
  aspect-ratio: 1;
  background: #fff;
  border-radius: 8px;
}
.qr :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
}

/* ---- Chip (details 16–17) ----
   The root fills its slot; padding (in % of the slot's width) keeps the pins and silkscreen
   inside it, so parents need no extra room. Sizes inside are in cqi of the well. */
.qr-chip {
  --line: max(1.5px, 0.6cqi);
  --band: 3.2cqi;
  --pin: 3.6cqi;
  --pin-w: max(2px, 1.4cqi);
  --out: calc(var(--band) + var(--line) + var(--pin));
  position: relative;
  padding: 8% 8% calc(8% + max(12px, 5%));
}
.qc-body {
  position: relative;
  container-type: inline-size;
}
.qc-well {
  aspect-ratio: 1;
  background: #fff;
}
/* Sharp modules: square corners, no smoothing between modules. */
.qc-well :deep(svg) {
  width: 100%;
  height: 100%;
  display: block;
  shape-rendering: crispEdges;
}
/* Package outline with a band of board colour between it and the white well. */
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
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--pd-color-text-muted);
}
/* Crop marks (17, projector): L shapes beyond the pins, at the corners only. */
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
