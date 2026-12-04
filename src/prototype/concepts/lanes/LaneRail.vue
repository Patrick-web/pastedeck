<template>
  <div class="rail" :class="[`o-${orientation}`, `s-${state}`, { lit, relayed, inbound }]" aria-hidden="true">
    <span class="track"></span>
    <span class="door"></span>
    <span class="fill" :style="fillStyle"></span>
    <span v-if="relayed" class="relay"><span class="diamond"></span><span class="relay-word">Relay</span></span>
    <span v-if="showRider" class="carrier" :style="carrierStyle">
      <span class="rider">
        <PIcon v-if="state === 'failed' || state === 'gone'" name="alert" :size="12" />
        <PIcon v-else-if="kind" :name="kindIcon" :size="12" />
      </span>
    </span>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import type { IconName } from "../../parts/icons";
import type { PasteKind } from "../../mock";
import { KIND_ICON, type RailState } from "./model";

/**
 * The lane's line from you to the device. It is the progress bar: the fill and the small card
 * riding it move with real bytes (transform only). Outgoing runs towards the device, incoming
 * runs back towards you, so direction is shape, not only colour.
 */
export default defineComponent({
  components: { PIcon },
  props: {
    orientation: { type: String as PropType<"h" | "v">, default: "h" },
    state: { type: String as PropType<RailState>, required: true },
    progress: { type: Number, default: 0 },
    relayed: { type: Boolean, default: false },
    /** This lane is a current recipient: the line from you to it is drawn in the accent. */
    lit: { type: Boolean, default: false },
    kind: { type: String as PropType<PasteKind | null>, default: null },
  },
  computed: {
    inbound(): boolean {
      return this.state === "receiving";
    },
    showRider(): boolean {
      return ["waiting", "sending", "sent", "receiving", "failed", "gone", "arrived"].includes(this.state) && this.kind !== null;
    },
    kindIcon(): IconName {
      return this.kind ? KIND_ICON[this.kind] : "file";
    },
    p(): number {
      if (this.state === "sent" || this.state === "arrived") return 1;
      return Math.max(0, Math.min(1, this.progress));
    },
    fillStyle(): Record<string, string> {
      const axis = this.orientation === "h" ? "scaleX" : "scaleY";
      const show = ["sending", "sent", "arrived", "receiving", "failed", "gone"].includes(this.state);
      return { transform: `${axis}(${show ? this.p : 0})` };
    },
    carrierStyle(): Record<string, string> {
      // The carrier is as long as the rail, so a percentage of itself is a fraction of the rail.
      const p = this.p;
      if (this.orientation === "h") return { transform: `translateX(${(this.inbound ? 1 - p : p - 1) * 100}%)` };
      return { transform: `translateY(${(this.inbound ? p - 1 : 1 - p) * 100}%)` };
    },
  },
});
</script>

<style scoped>
.rail {
  position: relative;
  pointer-events: none;
}
.o-h {
  height: 14px;
}
.o-v {
  width: 14px;
  height: 100%;
}
.track,
.fill {
  position: absolute;
  z-index: 0;
  border-radius: 2px;
}
.o-h .track,
.o-h .fill {
  left: 0;
  right: 0;
  top: 6px;
  height: 2.5px;
}
.o-h .fill {
  top: 5px;
  height: 4.5px;
}
.o-v .fill {
  left: 5px !important;
  width: 4.5px !important;
}
.o-v .track,
.o-v .fill {
  top: 0;
  bottom: 0;
  left: 6px;
  width: 2.5px;
}
.track {
  background: var(--pd-color-border);
  transition: background-color var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.lit .track {
  background: color-mix(in oklch, var(--pd-color-accent) 35%, var(--pd-color-border));
}
/* Not connected yet: the line isn't there yet, so it's drawn as a dotted promise. */
.s-connecting .track,
.s-waiting .track,
.s-unreachable .track,
.s-gone .track {
  background: repeating-linear-gradient(to right, var(--pd-color-text-secondary) 0 3px, transparent 3px 8px);
  opacity: 0.6;
}
.o-v.s-connecting .track,
.o-v.s-waiting .track,
.o-v.s-unreachable .track,
.o-v.s-gone .track {
  background: repeating-linear-gradient(to top, var(--pd-color-text-secondary) 0 3px, transparent 3px 8px);
}
.fill {
  opacity: 0;
  background: var(--pd-color-accent);
  transform-origin: left center;
  transition:
    transform 100ms linear,
    background-color var(--pd-motion-short) var(--pd-motion-ease-standard),
    opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.o-h.inbound .fill {
  transform-origin: right center;
}
.o-v .fill {
  transform-origin: center bottom;
}
.o-v.inbound .fill {
  transform-origin: center top;
}
.s-sending .fill,
.s-sent .fill,
.s-receiving .fill,
.s-failed .fill,
.s-gone .fill {
  opacity: 1;
}
/* Handed over, not confirmed: the line is full but quiet. */
.s-sent .fill {
  background: var(--pd-color-text-secondary);
}
.s-arrived .fill {
  background: var(--pd-color-success);
  animation: settle var(--pd-motion-long) var(--pd-motion-ease-standard) 1;
}
@keyframes settle {
  from {
    opacity: 1;
  }
}
.s-failed .fill,
.s-gone .fill {
  background: var(--pd-color-danger);
}

.door {
  position: absolute;
  z-index: 1;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--pd-color-border);
}
.o-h .door {
  right: -3px;
  top: 4px;
}
.o-v .door {
  top: -3px;
  left: 4px;
}
.lit .door {
  background: color-mix(in oklch, var(--pd-color-accent) 55%, var(--pd-color-border));
}

/* The relay checkpoint: neutral, never a warning colour. */
.relay {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--pd-color-text-secondary);
}
.o-h .relay {
  left: var(--relay-at, 50%);
  top: 0;
  transform: translateX(-7px);
}
.o-v .relay {
  top: 50%;
  left: 0;
  transform: translateY(-7px);
}
.diamond {
  width: 14px;
  height: 14px;
  display: block;
  background: var(--pd-color-bg);
  border: 2px solid var(--pd-color-text-secondary);
  border-radius: 3px;
  transform: rotate(45deg) scale(0.72);
}
.relay-word {
  position: absolute;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
}
.o-h .relay-word {
  left: 50%;
  bottom: 13px;
  transform: translateX(-50%);
}
.o-v .relay-word {
  display: none;
}

/* The card riding the line. */
.carrier {
  position: absolute;
  z-index: 2;
  inset: 0;
  transition: transform 100ms linear;
}
.rider {
  position: absolute;
  width: 26px;
  height: 20px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  box-shadow: 0 2px 8px color-mix(in srgb, var(--pd-color-accent) 40%, transparent);
  transition:
    background-color var(--pd-motion-short) var(--pd-motion-ease-standard),
    color var(--pd-motion-short) var(--pd-motion-ease-standard),
    opacity var(--pd-motion-medium) var(--pd-motion-ease-exit),
    transform var(--pd-motion-medium) var(--pd-motion-ease-exit);
}
.o-h .rider {
  right: 0;
  top: -3px;
}
.o-h.inbound .rider {
  right: auto;
  left: 0;
}
.o-v .rider {
  top: 0;
  left: -6px;
}
.o-v.inbound .rider {
  top: auto;
  bottom: 0;
}
/* Waiting at the device's door: hollow, still. */
.s-sent .rider,
.s-waiting .rider {
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-text);
  box-shadow: inset 0 0 0 1.5px var(--pd-color-text-secondary);
}
.s-waiting .rider {
  box-shadow: inset 0 0 0 1.5px var(--pd-color-text-secondary);
  opacity: 0.8;
}
.s-arrived .rider {
  opacity: 0;
  transform: scale(0.4);
}
.s-failed .rider,
.s-gone .rider {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
  box-shadow: none;
}
.inbound .rider {
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-accent-text);
  box-shadow: inset 0 0 0 1.5px var(--pd-color-accent);
}

@media (prefers-reduced-motion: reduce) {
  .rider {
    transition: opacity 150ms linear;
  }
  .s-arrived .rider {
    transform: none;
  }
}
</style>
