<template>
  <!-- The board: this device wired to the three ways in by lanes of traces. The cards are the tabs. -->
  <div class="lanes-board" :style="{ '--sig': SIG[modelValue] }">
    <svg class="lanes" viewBox="0 0 580 420" aria-hidden="true" focusable="false" data-test="start-board">
      <g v-for="w in WAYS" :key="w.id" class="lane" :class="{ live: modelValue === w.id }" :style="{ '--sig': SIG[w.id] }"
        data-test="lane" :data-way="w.id">
        <path v-for="o in TRACES" :key="o" :d="trace(w.from, w.y, o)" />
        <rect v-for="o in TRACES" :key="`v${o}`" :x="X_END - 7" :y="w.y + o - 2" width="4" height="4" />
      </g>
    </svg>

    <div class="card you" aria-hidden="true">
      <PIcon :name="selfIcon" :size="28" />
      <span class="card-name">You</span>
    </div>

    <div class="ways" role="tablist" aria-label="Ways to connect" @keydown="onKey">
      <button v-for="w in WAYS" :id="`way-${w.id}`" :key="w.id" ref="tabs" type="button" role="tab" class="card way"
        :class="{ on: modelValue === w.id }" :style="{ top: `${(w.y / 420) * 100}%`, '--sig': SIG[w.id] }"
        :aria-selected="modelValue === w.id ? 'true' : 'false'" :aria-controls="panelId" :tabindex="modelValue === w.id ? 0 : -1"
        :data-test="`way-${w.id}`" @click="$emit('update:modelValue', w.id)">
        <PIcon :name="w.icon" :size="22" />
        <span class="card-name">{{ w.name }}</span>
      </button>
    </div>
  </div>
</template>

<script lang="ts">
/**
 * The start screen's board: "You" (this device's kind) wired to Nearby, Room and Events. Each way
 * is a card on the board and a tab (`v-model` is the picked way); the picked one's lane, card and
 * "You" take its colour. On phones only the cards show, as a bar along the bottom.
 */
import { defineComponent, type PropType } from "vue";
import PIcon from "../../ui/PIcon.vue";
import type { IconName } from "../../ui/icons";

export type Way = "nearby" | "room" | "event";

/** Each way's own colour, from the theme so every theme keeps its contrast. */
export const SIG: Record<Way, string> = {
  nearby: "var(--pd-kind-code)",
  room: "var(--pd-color-info)",
  event: "var(--pd-kind-file)",
};

/** Where each lane leaves "You" and where its card sits, on the 580 × 420 board. */
const WAYS: Array<{ id: Way; name: string; icon: IconName; from: number; y: number }> = [
  { id: "nearby", name: "Nearby", icon: "wifi", from: 170, y: 70 },
  { id: "room", name: "Room", icon: "lock", from: 210, y: 210 },
  { id: "event", name: "Events", icon: "users", from: 250, y: 350 },
];
/** Three traces per lane, 8 units apart. */
const TRACES = [-8, 0, 8];
const X_END = 360;

export default defineComponent({
  components: { PIcon },
  props: {
    modelValue: { type: String as PropType<Way>, required: true },
    /** This device's icon. */
    selfIcon: { type: String as PropType<"phone" | "tablet" | "laptop">, required: true },
    /** The id of the panel the tabs control. */
    panelId: { type: String, required: true },
  },
  emits: {
    "update:modelValue": (way: Way) => WAYS.some((w) => w.id === way),
  },
  setup: () => ({ WAYS, TRACES, X_END, SIG }),
  methods: {
    /** One trace: straight out of "You", a 45° run, straight into the card. The outer trace turns a little later and the inner one sooner, so the gap stays even. */
    trace(from: number, y: number, o: number): string {
      const dy = y - from;
      if (dy === 0) return `M150 ${from + o}H${X_END - 5}`;
      const bend = 196 - 0.414 * Math.sign(dy) * o;
      return `M150 ${from + o}H${bend}L${bend + Math.abs(dy)} ${y + o}H${X_END - 5}`;
    },
    /** Arrow keys move between the tabs, wrapping; Home and End go to the ends. */
    onKey(event: KeyboardEvent) {
      const at = WAYS.findIndex((w) => w.id === this.modelValue);
      const next =
        event.key === "ArrowRight" || event.key === "ArrowDown" ? (at + 1) % WAYS.length
        : event.key === "ArrowLeft" || event.key === "ArrowUp" ? (at + WAYS.length - 1) % WAYS.length
        : event.key === "Home" ? 0
        : event.key === "End" ? WAYS.length - 1
        : -1;
      if (next < 0) return;
      event.preventDefault();
      this.$emit("update:modelValue", WAYS[next]!.id);
      void this.$nextTick(() => ((this.$refs.tabs as HTMLButtonElement[] | undefined)?.[next])?.focus());
    },
  },
});
</script>

<style scoped>
.lanes-board {
  position: relative;
  width: min(100%, 600px);
  aspect-ratio: 580 / 420;
}
.lanes {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.lane path {
  fill: none;
  stroke: var(--pd-color-border-strong);
  stroke-width: 2;
}
.lane rect {
  fill: var(--pd-color-border-strong);
}
.lane.live path {
  stroke: var(--sig);
}
.lane.live rect {
  fill: var(--sig);
}

.card {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 10px;
  transform: translateY(-50%);
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  color: var(--pd-color-text);
  font: inherit;
}
.card-name {
  font-family: var(--pd-font-display);
  font-size: 18px;
  font-weight: 700;
}
/* "You" takes the picked way's colour, so the whole path reads as one */
.card.you {
  left: calc(50 / 580 * 100%);
  top: 50%;
  width: calc(100 / 580 * 100%);
  height: calc(110 / 420 * 100%);
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  border-color: var(--sig);
  color: var(--sig);
  outline: 1px solid var(--sig);
  background: color-mix(in srgb, var(--sig) 10%, var(--pd-color-surface));
}
.ways {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.card.way {
  left: calc(360 / 580 * 100%);
  width: calc(200 / 580 * 100%);
  min-height: 60px;
  padding: 0 16px;
  pointer-events: auto;
  cursor: pointer;
  text-align: left;
  color: var(--pd-color-text-secondary);
}
/* Pressed: the same feedback for a finger, the moment it lands */
.card.way:active {
  border-color: var(--pd-color-text-secondary);
  color: var(--pd-color-text);
}
@media (hover: hover) and (pointer: fine) {
  .card.way:hover {
    border-color: var(--pd-color-text-secondary);
    color: var(--pd-color-text);
  }
}
.card.way.on {
  border-color: var(--sig);
  color: var(--sig);
  outline: 1px solid var(--sig);
  background: color-mix(in srgb, var(--sig) 10%, var(--pd-color-surface));
}
.card.way:focus-visible {
  outline: 2px solid var(--pd-color-focus, var(--sig));
  outline-offset: 4px;
}

@media (max-width: 1000px) and (min-width: 761px) and (orientation: landscape) {
  .card-name {
    font-size: 15px;
  }
  .card.way {
    padding: 0 10px;
    gap: 8px;
  }
}

/* Phones: just the three cards, as a bar along the bottom */
@media (max-width: 760px) {
  .lanes-board {
    aspect-ratio: auto;
    width: 100%;
  }
  .lanes,
  .card.you {
    display: none;
  }
  .ways {
    position: static;
    display: flex;
    gap: 8px;
  }
  .card.way {
    position: relative;
    left: auto;
    top: auto !important;
    transform: none;
    flex: 1;
    width: auto;
    min-width: 0;
    min-height: 56px;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    padding: 8px 4px;
  }
  .card-name {
    font-size: 15px;
  }
}
</style>
