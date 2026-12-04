<template>
  <!-- Phone: one row under the header. You, a trace, each device; scrolls sideways when the room is full. -->
  <div v-if="orientation === 'row'" class="room-strip" :class="{ offline: !!room.banner, reduced }">
    <div class="scroller" role="radiogroup" aria-label="Send to">
      <button type="button" role="radio" class="you" :class="{ on: everyone }" :aria-checked="everyone"
        :aria-label="youLabel" @click="pick('everyone')">
        <span class="pin1" aria-hidden="true"></span>
        <b>YOU</b><span class="to">{{ toWord(7) }}</span>
      </button>
      <template v-for="c in chips" :key="c.id">
        <svg class="hop" :class="[`p-${c.act.path}`, { chosen: c.chosen, dim: c.dim, sweep: !!sweeps[c.id] }]" width="26" height="12" aria-hidden="true">
          <polyline v-if="c.device.link === 'connecting'" class="rats" points="0,6 26,6" />
          <template v-else-if="c.device.link !== 'cant-connect'">
            <polyline v-for="(s, i) in hop(c)" :key="`${sweeps[c.id] ?? 0}-${i}`" class="seg" :class="{ lit: s.lit, under: s.under }"
              :points="s.points" :style="{ '--i': i }" />
            <rect v-if="c.device.link === 'relayed'" class="via" x="9" y="2" width="8" height="8" />
          </template>
        </svg>
        <button type="button" role="radio" class="dev" :class="chipClass(c)" :aria-checked="c.chosen" :aria-label="c.act.aria"
          :data-device="c.id" @click="pick(c.id)">
          <span class="name"><i class="led" :data-led="c.led" aria-hidden="true"></i>{{ short(c.device.name, 9) }}</span>
          <span v-if="c.terse" class="word">{{ c.terse }}</span>
        </button>
      </template>
      <svg v-if="!full" class="hop" width="26" height="12" aria-hidden="true"><polyline class="rats" points="0,6 26,6" /></svg>
      <button v-if="!full" type="button" class="socket" aria-label="Add a device" @click="$emit('add')"><PIcon name="plus" :size="16" /></button>
    </div>
    <button type="button" class="board-btn" aria-label="Show the whole board" @click="$emit('board')">
      <span class="mini" aria-hidden="true"><i></i><i></i><i></i></span>
    </button>
  </div>

  <!-- Wide: a column beside the feed. A bus leaves the You chip and each device takes its own lane. -->
  <div v-else class="room-rail" :class="{ offline: !!room.banner, reduced }">
    <div class="rail-head">
      <span class="silk-label">SEND TO</span>
      <button type="button" class="board-link" @click="$emit('board')">Board</button>
    </div>
    <div class="rail-body" :style="{ width: `${width}px`, height: `${geo.h}px` }">
      <svg class="drawing" :width="width" :height="geo.h" aria-hidden="true">
        <text class="silk" x="0" :y="OFF - 4">U1</text>
        <rect v-for="(l, i) in geo.legs" :key="`l${i}`" class="leg" :class="{ small: l.small }" :x="l.x" :y="l.y" :width="l.w" :height="l.h" />
        <g v-for="t in geo.traces" :key="t.id" class="trace" :class="[`p-${t.chip.act.path}`, { chosen: t.chip.chosen, dim: t.chip.dim, sweep: !!sweeps[t.id] }]">
          <polyline v-if="t.chip.device.link === 'connecting'" class="rats" :points="t.whole" />
          <template v-else>
            <polyline v-for="(s, i) in t.steps" :key="`${sweeps[t.id] ?? 0}-${i}`" class="seg" :class="{ lit: s.lit, under: s.under }"
              :points="s.points" :style="{ '--i': t.chip.act.dir === 'in' ? i : t.steps.length - 1 - i }" />
          </template>
          <rect v-if="t.via" class="via" :x="t.via.x - 5" :y="t.via.y - 5" width="10" height="10" />
        </g>
        <text v-for="t in geo.traces" :key="`r-${t.id}`" class="silk" :x="geo.left" :y="t.y - DEV_H / 2 - 3">{{ t.chip.ref }}</text>
        <polyline v-if="!full" class="rats" :points="geo.addTrace" />
      </svg>

      <div class="seats" role="radiogroup" aria-label="Send to">
        <button type="button" role="radio" class="you big" :class="{ on: everyone }" :aria-checked="everyone" :aria-label="youLabel"
          :style="{ top: `${OFF}px`, width: `${width}px`, height: `${YOU_H}px` }" @click="pick('everyone')">
          <span class="pin1" aria-hidden="true"></span>
          <b>YOU</b><span class="to">{{ toWord(12) }}</span>
        </button>
        <button v-for="t in geo.traces" :key="t.id" type="button" role="radio" class="dev big" :class="chipClass(t.chip)"
          :aria-checked="t.chip.chosen" :aria-label="t.chip.act.aria" :data-device="t.id"
          :style="{ left: `${geo.left}px`, top: `${t.y - DEV_H / 2}px`, width: `${width - geo.left}px`, height: `${DEV_H}px` }"
          @click="pick(t.id)">
          <span class="name"><i class="led" :data-led="t.chip.led" aria-hidden="true"></i><PIcon :name="t.chip.device.kind" :size="12" />{{ short(t.chip.device.name, geo.max) }}</span>
          <span class="word">{{ t.chip.act.word || (t.chip.device.link === "direct" ? "DIRECT" : "") }}</span>
        </button>
      </div>
      <button v-if="!full" type="button" class="socket big" :style="{ left: `${geo.left}px`, top: `${geo.addY - DEV_H / 2}px`, width: `${width - geo.left}px`, height: `${DEV_H}px` }"
        @click="$emit('add')">
        <PIcon name="plus" :size="14" />Add a device
      </button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../../parts/PIcon.vue";
import { deviceById, type DeliveryState, type Device, type Room } from "../../../mock";
import { chipsFor, deliveryStatesOf, justArrived, polyLength, shortName, stepsAlong, svgPoints, type ChipView, type Point, type Step } from "./roomModel";

interface RailTrace {
  id: string;
  chip: ChipView;
  y: number;
  whole: string;
  steps: Step[];
  via: Point | null;
}

/** Rail geometry, in px. */
const OFF = 14;
const YOU_H = 52;
const LEG = 6;
const DEV_H = 44;
const ROW = 56;
const LANE = 8;
const LANE_X0 = 18;

/**
 * PROTOTYPE (layout "feed"): the circuit board shrunk so the feed can lead.
 * `row` is the phone strip under the header; `column` is the rail beside the feed on wide screens.
 * Same jobs as the full board: who's here, who you're sending to, and each link's health.
 */
export default defineComponent({
  components: { PIcon },
  props: {
    room: { type: Object as PropType<Room>, required: true },
    orientation: { type: String as PropType<"row" | "column">, default: "row" },
    /** Column only: the rail's inner width. */
    width: { type: Number, default: 248 },
  },
  emits: ["pick", "add", "board"],
  setup: () => ({ OFF, YOU_H, DEV_H }),
  data: () => ({
    landing: {} as Record<string, number>,
    fresh: {} as Record<string, boolean>,
    flash: {} as Record<string, boolean>,
    sweeps: {} as Record<string, number>,
    reduced: false,
    timers: [] as Array<ReturnType<typeof setTimeout>>,
  }),
  computed: {
    everyone(): boolean {
      return this.room.recipient === "everyone";
    },
    /** Eight devices is the most a room takes: no socket left to fill. */
    full(): boolean {
      return this.room.devices.length >= 7;
    },
    chips(): ChipView[] {
      return chipsFor(this.room, this.landing);
    },
    youLabel(): string {
      const n = this.room.devices.length;
      return n ? `Everyone: send to all ${n} devices. This is you, ${this.room.me.name}.` : `You, ${this.room.me.name}. No other devices yet.`;
    },
    geo(): { h: number; left: number; max: number; legs: Array<{ x: number; y: number; w: number; h: number; small: boolean }>; traces: RailTrace[]; addY: number; addTrace: string } {
      const n = this.chips.length;
      const lanes = Math.max(n, 1);
      const laneX = (i: number) => LANE_X0 + (n - 1 - i) * LANE;
      const left = LANE_X0 + (lanes - 1) * LANE + 40;
      const busY = OFF + YOU_H + LEG;
      const top = busY + 14;
      const rowY = (i: number) => top + i * ROW + DEV_H / 2;
      const legs: Array<{ x: number; y: number; w: number; h: number; small: boolean }> = [];
      // The You chip's legs: one per lane, then a few spare pins along the rest of its edge.
      for (let i = 0; i < n; i++) legs.push({ x: laneX(i) - 2, y: OFF + YOU_H, w: 4, h: LEG, small: false });
      const spare = 4;
      for (let k = 0; k < spare; k++) legs.push({ x: left + ((k + 0.5) * (this.width - left - 8)) / spare - 2, y: OFF + YOU_H, w: 4, h: LEG, small: false });
      const traces = this.chips.map((chip, i): RailTrace => {
        const x = laneX(i);
        const y = rowY(i);
        const pts: Point[] = [{ x, y: busY }, { x, y: y - 8 }, { x: x + 8, y }, { x: left - 4, y }];
        const len = polyLength(pts);
        const stub = left - 4 - (x + 8);
        const relayAt = chip.device.link === "relayed" ? len - stub / 2 : null;
        for (const dy of [-12, 0, 12]) legs.push({ x: left - 4, y: y + dy - 1.5, w: 4, h: 3, small: true }, { x: this.width, y: y + dy - 1.5, w: 4, h: 3, small: true });
        return {
          id: chip.id, chip, y, whole: svgPoints(pts),
          steps: chip.device.link === "cant-connect" ? [] : stepsAlong(pts, 12, chip.act, relayAt),
          via: relayAt === null ? null : { x: left - 4 - stub / 2, y },
        };
      });
      const addY = rowY(n);
      const ax = LANE_X0 - LANE;
      const addTrace = svgPoints([{ x: Math.max(4, ax), y: busY }, { x: Math.max(4, ax), y: addY }, { x: left - 4, y: addY }]);
      if (n === 0) legs.push({ x: Math.max(4, ax) - 2, y: OFF + YOU_H, w: 4, h: LEG, small: false });
      return { h: (this.full ? rowY(n - 1) : addY) + DEV_H / 2 + 8, left, max: Math.floor((this.width - left - 44) / 7), legs, traces, addY, addTrace };
    },
    deliveryStates(): Record<string, DeliveryState> {
      return deliveryStatesOf(this.room);
    },
    devicesSnapshot(): string[] {
      return this.room.devices.map((d) => d.id);
    },
  },
  watch: {
    deliveryStates(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>) {
      for (const key of justArrived(now, before)) {
        this.landing[key] = Date.now();
        this.after(900, () => delete this.landing[key]);
      }
    },
    devicesSnapshot(now: string[], before: string[]) {
      for (const id of now.filter((x) => !before.includes(x))) {
        this.fresh[id] = true;
        this.after(700, () => delete this.fresh[id]);
      }
    },
    "room.pastes.length"(now: number, before: number) {
      for (const p of this.room.pastes.slice(before, now)) {
        if (p.from === "me") continue;
        this.flash[p.from] = true;
        this.after(600, () => delete this.flash[p.from]);
        if (p.arriving === undefined && !this.reduced) {
          // Arrived in one go: the trace lights once, device to you, then goes still.
          this.sweeps[p.from] = (this.sweeps[p.from] ?? 0) + 1;
          this.after(700, () => delete this.sweeps[p.from]);
        }
      }
    },
  },
  mounted() {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;
    media.addEventListener("change", (e) => (this.reduced = e.matches));
  },
  beforeUnmount() {
    for (const t of this.timers) clearTimeout(t);
  },
  methods: {
    after(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    pick(id: string) {
      this.$emit("pick", id !== "everyone" && this.room.recipient === id ? "everyone" : id);
    },
    toWord(max: number): string {
      if (!this.room.devices.length) return "ALONE";
      return this.everyone ? "→ ALL" : `→ ${this.short(deviceById(this.room, this.room.recipient)?.name ?? "all", max)}`;
    },
    short(name: string, max: number): string {
      return shortName(name.toUpperCase(), Math.max(4, max));
    },
    hop(c: ChipView): Step[] {
      return stepsAlong([{ x: 0, y: 6 }, { x: 26, y: 6 }], 8, c.act, c.device.link === "relayed" ? 13 : null);
    },
    chipClass(c: ChipView): Array<string | Record<string, boolean>> {
      const d: Device = c.device;
      return [`tone-${c.act.tone || "none"}`, { on: c.chosen, dim: c.dim, fresh: !!this.fresh[c.id], flash: !!this.flash[c.id], waiting: d.link === "connecting", bad: d.link === "cant-connect" }];
    },
  },
});
</script>

<style scoped>
.room-strip,
.room-rail {
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  --ink: var(--pd-color-accent);
  --idle: var(--pd-color-border);
}
button {
  font: inherit;
  color: inherit;
  -webkit-tap-highlight-color: transparent;
  cursor: pointer;
}
button:focus-visible {
  outline: 3px solid var(--pd-color-focus);
  outline-offset: 2px;
}

/* ---------- Traces (shared) ---------- */
.seg {
  fill: none;
  stroke: var(--idle);
  stroke-width: 2;
  stroke-linecap: butt;
  stroke-linejoin: miter;
}
.seg.under {
  stroke-dasharray: 3 2;
}
.chosen .seg {
  stroke: var(--pd-color-text);
}
.seg.lit {
  stroke: var(--ink);
  stroke-width: 4;
  stroke-dasharray: none;
}
.p-danger .seg.lit {
  stroke: var(--pd-color-danger);
}
.p-done .seg.lit {
  stroke: var(--pd-color-success);
  animation: settle 900ms steps(1, end) forwards;
}
@keyframes settle {
  60% {
    stroke: var(--pd-color-success);
    stroke-width: 4;
  }
  100% {
    stroke: var(--idle);
    stroke-width: 2;
  }
}
.sweep .seg {
  animation: sweep 240ms steps(1, end) calc(var(--i) * 40ms) 1 backwards;
}
@keyframes sweep {
  0% {
    stroke: var(--ink);
    stroke-width: 4;
  }
  100% {
    stroke: var(--idle);
  }
}
.rats {
  fill: none;
  stroke: var(--pd-color-border-strong);
  stroke-width: 1;
  stroke-dasharray: 1 3;
}
.via {
  fill: var(--pd-color-bg);
  stroke: var(--pd-color-text);
  stroke-width: 1.5;
}
.dim {
  opacity: 0.4;
}
.trace,
.hop {
  transition: opacity var(--pd-motion-short);
}

/* ---------- Chips (shared) ---------- */
.you,
.dev,
.socket {
  position: relative;
  flex: none;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 0 8px;
  border-radius: 0;
  background: var(--pd-color-surface);
  white-space: nowrap;
  line-height: 1.25;
}
.you {
  align-items: flex-start;
  padding-left: 18px;
  border: 2px solid var(--pd-color-text);
  background: var(--pd-color-bg);
}
.you.on {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.you b {
  font-size: 12px;
  letter-spacing: 0.1em;
}
.to {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
.pin1 {
  position: absolute;
  left: 5px;
  top: 5px;
  width: 5px;
  height: 5px;
  background: currentColor;
}
.dev {
  align-items: flex-start;
  gap: 1px;
  border: 1.5px solid var(--pd-color-border-strong);
  transition: opacity var(--pd-motion-short);
}
.dev:hover {
  border-color: var(--pd-color-text);
}
.dev.on {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  border-color: var(--pd-color-surface-inverse);
}
.dev.dim {
  opacity: 0.5;
}
.dev.waiting {
  border-style: dashed;
}
.dev.bad {
  border-color: var(--pd-color-danger);
}
.dev.fresh {
  animation: blink 360ms steps(2, jump-none) 1;
}
.dev.flash {
  animation: inverse 480ms steps(2, jump-none) 1;
}
@keyframes blink {
  50% {
    outline: 3px solid var(--pd-color-text);
    outline-offset: 3px;
  }
}
@keyframes inverse {
  50% {
    background: var(--pd-color-surface-inverse);
    color: var(--pd-color-on-inverse);
  }
}
.name {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
}
.word {
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.dev.on .word,
.tone-accent .word {
  color: inherit;
  font-weight: 700;
}
.tone-ok .word {
  color: var(--pd-color-success);
  font-weight: 700;
}
.tone-warn .word {
  color: var(--pd-color-danger);
  font-weight: 700;
}
/* Link LED: ■ direct, ▣ relay, □ connecting, red ■ can't connect. Never blinks. */
.led {
  width: 7px;
  height: 7px;
  flex: none;
  box-sizing: border-box;
  background: currentColor;
}
.led[data-led="connecting"] {
  background: none;
  border: 1.5px solid currentColor;
}
.led[data-led="relay"] {
  border: 1.5px solid currentColor;
  background: none;
  box-shadow: inset 0 0 0 1px var(--pd-color-surface), inset 0 0 0 4px currentColor;
}
.dev.on .led[data-led="relay"] {
  box-shadow: inset 0 0 0 1px var(--pd-color-surface-inverse), inset 0 0 0 4px currentColor;
}
.led[data-led="offline"] {
  background: var(--pd-color-danger);
}
.socket {
  flex-direction: row;
  align-items: center;
  gap: 6px;
  border: 1px dashed var(--pd-color-border-strong);
  background: none;
  color: var(--pd-color-text-secondary);
  font-size: 11px;
  font-weight: 700;
}
.socket:hover {
  color: var(--pd-color-text);
  border-color: var(--pd-color-text);
}
.offline :is(.drawing, .seats, .scroller) {
  opacity: 0.45;
}

/* ---------- Row: the phone strip ---------- */
.room-strip {
  display: flex;
  align-items: center;
  height: 56px;
  border-bottom: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-bg);
}
.scroller {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  padding: 0 4px 0 var(--pd-size-margin);
  overflow-x: auto;
  scrollbar-width: none;
}
.scroller::-webkit-scrollbar {
  display: none;
}
.room-strip .you,
.room-strip .dev,
.room-strip .socket {
  height: 40px;
  min-width: 44px;
}
.room-strip .socket {
  justify-content: center;
  padding: 0;
  margin-right: 8px;
}
.hop {
  flex: none;
  display: block;
}
.board-btn {
  flex: none;
  width: 48px;
  height: 100%;
  border: 0;
  border-left: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-bg);
  display: grid;
  place-items: center;
  color: var(--pd-color-text);
}
/* A tiny board: a chip and two packages. */
.mini {
  position: relative;
  width: 22px;
  height: 18px;
}
.mini i {
  position: absolute;
  border: 1.5px solid currentColor;
}
.mini i:nth-child(1) {
  left: 7px;
  top: 5px;
  width: 8px;
  height: 8px;
  background: currentColor;
}
.mini i:nth-child(2) {
  left: 0;
  top: 0;
  width: 5px;
  height: 5px;
}
.mini i:nth-child(3) {
  right: 0;
  bottom: 0;
  width: 5px;
  height: 5px;
}

/* ---------- Column: the wide rail ---------- */
.room-rail {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 32px;
}
.silk-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--pd-color-text-secondary);
}
.board-link {
  border: 1px solid var(--pd-color-border);
  background: none;
  padding: 3px 10px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.board-link:hover {
  border-color: var(--pd-color-text);
}
.rail-body {
  position: relative;
  flex: none;
}
.drawing {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.leg {
  fill: var(--pd-color-border-strong);
}
.leg.small {
  fill: var(--pd-color-border);
}
.silk {
  font-family: var(--pd-font-mono);
  font-size: 9px;
  letter-spacing: 0.06em;
  fill: var(--pd-color-text-muted);
}
.seats {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.room-rail .you,
.room-rail .dev,
.room-rail .socket {
  position: absolute;
  left: 0;
  pointer-events: auto;
}
.room-rail .you {
  gap: 2px;
}
.room-rail .you b {
  font-size: 14px;
}

/* Reduced motion: nothing sweeps or blinks; states still change. */
.reduced :is(.sweep .seg, .dev.fresh, .dev.flash) {
  animation: none;
}
@media (prefers-reduced-motion: reduce) {
  .sweep .seg,
  .dev.fresh,
  .dev.flash {
    animation: none;
  }
}
</style>
