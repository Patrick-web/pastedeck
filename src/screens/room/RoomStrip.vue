<template>
  <div v-if="orientation === 'row'" class="room-strip" :class="{ offline, reduced }" data-test="room-strip">
    <!-- Phone: one row under the header. You, a trace, each device; scrolls sideways when the room is full. -->
    <div class="scroller" role="radiogroup" aria-label="Send to">
      <button type="button" role="radio" class="you" :class="{ on: everyone }" :aria-checked="everyone" :aria-label="youLabel"
        data-test="everyone" @click="pick('everyone')">
        <span class="name"><PIcon class="kind" :name="deviceIcon(selfKind)" :size="13" :data-kind="deviceIcon(selfKind)" data-test="kind" /><b>YOU</b><span v-if="listening" class="self" data-test="nearby-self" :title="selfName"> · {{ selfName }}<template v-if="selfCode"> · {{ selfCode }}</template></span></span>
        <span v-if="toWord(7) && !(listening && !devices.length)" class="to">{{ toWord(7) }}</span>
        <span v-if="listening && !devices.length" class="listen" data-test="listening" role="status"><i></i><i></i><i></i><b class="listen-word">Listening</b></span>
      </button>
      <template v-for="c in chips" :key="c.id">
        <svg class="hop" :class="[`p-${c.act.path}`, { chosen: c.chosen, dim: c.dim, gone: c.gone, sweep: !!sweeps[c.id] }]" width="26" height="12" aria-hidden="true">
          <polyline v-if="c.gone || c.device.link === 'connecting'" class="rats" points="0,6 26,6" />
          <template v-else-if="c.device.link !== 'cant-connect'">
            <polyline v-for="(s, i) in hop(c)" :key="`${sweeps[c.id] ?? 0}-${i}`" class="seg" :class="{ lit: s.lit, under: s.under }"
              :points="s.points" :style="{ '--i': i }" />
            <rect v-if="c.device.link === 'relayed'" class="via" x="9" y="2" width="8" height="8" />
          </template>
        </svg>
        <button type="button" role="radio" class="dev" :class="chipClass(c)" :style="{ '--dev': deviceColourVar(c.id) }" :aria-checked="c.chosen" :aria-label="c.act.aria"
          :aria-hidden="c.gone || undefined" :tabindex="c.gone ? -1 : undefined" :title="c.device.name" :data-test="c.gone ? 'peer-gone' : 'peer'"
          @click="!c.gone && pick(c.id)">
          <span class="name"><PIcon class="kind" :name="deviceIcon(c.device.kind)" :size="13" :data-kind="deviceIcon(c.device.kind)" data-test="kind" />{{ short(c.device.name, 9) }}</span>
          <span v-if="c.terse" class="word">{{ c.terse }}</span>
        </button>
      </template>
      <template v-if="canAdd">
        <svg class="hop" width="26" height="12" aria-hidden="true"><polyline class="rats" points="0,6 26,6" /></svg>
        <button type="button" class="socket" aria-label="Add a device" data-test="add-slot" @click="$emit('add')"><PIcon name="plus" :size="16" /></button>
      </template>
    </div>
    <button type="button" class="board-btn" aria-label="Show the whole board" aria-haspopup="dialog" data-test="open-board" @click="$emit('board')">
      <span class="mini" aria-hidden="true"><i></i><i></i><i></i></span>
    </button>
  </div>

  <div v-else class="room-rail" :class="{ offline, reduced }" data-test="room-rail">
    <!-- Wide: a column beside the feed. A bus leaves the You chip and each device takes its own lane. -->
    <div class="rail-head">
      <span class="silk-label">SEND TO</span>
      <button type="button" class="board-link" aria-haspopup="dialog" data-test="open-board" @click="$emit('board')">Board</button>
    </div>
    <div class="rail-body" :style="{ width: `${width}px`, height: `${geo.h}px` }">
      <svg class="drawing" :width="width" :height="geo.h" aria-hidden="true">
        <rect v-for="(l, i) in geo.legs" :key="`l${i}`" class="leg" :class="{ small: l.small }" :x="l.x" :y="l.y" :width="l.w" :height="l.h" />
        <g v-for="t in geo.traces" :key="t.id" class="trace" :class="[`p-${t.chip.act.path}`, { chosen: t.chip.chosen, dim: t.chip.dim, gone: t.chip.gone, sweep: !!sweeps[t.id] }]">
          <polyline v-if="t.chip.gone || t.chip.device.link === 'connecting'" class="rats" :points="t.whole" />
          <template v-else>
            <polyline v-for="(s, i) in t.steps" :key="`${sweeps[t.id] ?? 0}-${i}`" class="seg" :class="{ lit: s.lit, under: s.under }"
              :points="s.points" :style="{ '--i': t.chip.act.dir === 'in' ? i : t.steps.length - 1 - i }" />
          </template>
          <rect v-if="t.via" class="via" :x="t.via.x - 5" :y="t.via.y - 5" width="10" height="10" />
        </g>
        <polyline v-if="canAdd" class="rats" :points="geo.addTrace" />
      </svg>

      <div class="seats" role="radiogroup" aria-label="Send to">
        <button type="button" role="radio" class="you big" :class="{ on: everyone }" :aria-checked="everyone" :aria-label="youLabel"
          data-test="everyone" :style="{ top: `${OFF}px`, width: `${width}px`, height: `${YOU_H}px` }" @click="pick('everyone')">
          <span class="name"><PIcon class="kind" :name="deviceIcon(selfKind)" :size="14" :data-kind="deviceIcon(selfKind)" data-test="kind" /><b>YOU</b><span v-if="listening" class="self" data-test="nearby-self" :title="selfName"> · {{ selfName }}<template v-if="selfCode"> · {{ selfCode }}</template></span></span>
          <span v-if="toWord(12) && !(listening && !devices.length)" class="to">{{ toWord(12) }}</span>
        <span v-if="listening && !devices.length" class="listen" data-test="listening" role="status"><i></i><i></i><i></i><b class="listen-word">Listening</b></span>
        </button>
        <button v-for="t in geo.traces" :key="t.id" type="button" role="radio" class="dev big" :class="chipClass(t.chip)"
          :aria-checked="t.chip.chosen" :aria-label="t.chip.act.aria" :aria-hidden="t.chip.gone || undefined" :tabindex="t.chip.gone ? -1 : undefined"
          :title="t.chip.device.name" :data-test="t.chip.gone ? 'peer-gone' : 'peer'"
          :style="{ left: `${geo.left}px`, top: `${t.y - DEV_H / 2}px`, width: `${width - geo.left}px`, height: `${DEV_H}px`, '--dev': deviceColourVar(t.id) }"
          @click="!t.chip.gone && pick(t.id)">
          <span class="name"><PIcon class="kind" :name="deviceIcon(t.chip.device.kind)" :size="14" :data-kind="deviceIcon(t.chip.device.kind)" data-test="kind" />{{ short(t.chip.device.name, geo.max) }}</span>
          <span class="word pd-num">{{ railWord(t.chip) }}</span>
        </button>
      </div>
      <button v-if="canAdd" type="button" class="socket big" data-test="add-slot" aria-label="Add a device" title="Add a device"
        :style="{ left: `${geo.left}px`, top: `${geo.addY - DEV_H / 2}px`, width: `${DEV_H}px`, height: `${DEV_H}px` }"
        @click="$emit('add')">
        <PIcon name="plus" :size="16" />
      </button>
    </div>
  </div>
</template>

<script lang="ts">
/**
 * The circuit board shrunk so the feed can lead. `row` is the phone strip under
 * the header (scrolls sideways); `column` is the rail beside the feed on wide
 * screens. Same jobs as the full board (RoomStage): who is here, who the next
 * paste goes to (a real radiogroup), each link's health (LED and word, a via on
 * a relayed link, a dotted ratsnest while joining), steps that light as bytes
 * go, a flash when a paste arrives, and a moment's ghost of a device that left.
 *
 * Props: `devices` (StageDevice[]), `selfName`, `recipient` ("everyone" or an id),
 * `items` (timeline, newest first), `arrivals`, `orientation`, `width` (column:
 * the drawing's width), `offline` (dim it). Emits `pick(recipient)` (the chosen
 * device again gives "everyone"), `add` and `board`.
 */
import { defineComponent, type PropType } from "vue";
import PIcon from "../../ui/PIcon.vue";
import type { DeviceKind } from "../../../shared/signaling";
import type { Arrival, DeliveryState, TimelineEntry } from "../../timeline/types";
import { deviceColourVar } from "../../room/deviceColour";
import {
  chipsFor, deliveryStatesOf, justLanded, deviceIcon, polyLength, shortName, stepsAlong, svgPoints, withGhosts,
  type ChipView, type Ghost, type Point, type StageDevice, type Step,
} from "./roomModel";

interface RailTrace {
  id: string;
  chip: ChipView;
  y: number;
  whole: string;
  steps: Step[];
  via: Point | null;
}
interface Leg {
  x: number;
  y: number;
  w: number;
  h: number;
  small: boolean;
}

/** Rail geometry, in px. */
const OFF = 14;
const YOU_H = 52;
const LEG = 6;
const DEV_H = 44;
const ROW = 56;
const LANE = 8;
const LANE_X0 = 18;
/** A room takes 8 devices: with 7 others there is no socket left to fill. */
const MAX_OTHERS = 7;

export default defineComponent({
  components: { PIcon },
  props: {
    devices: { type: Array as PropType<StageDevice[]>, required: true },
    selfName: { type: String, required: true },
    /** What kind of device this is, for the icon on the You chip. */
    selfKind: { type: String as PropType<DeviceKind>, default: undefined },
    recipient: { type: String, default: "everyone" },
    items: { type: Array as PropType<TimelineEntry[]>, required: true },
    arrivals: { type: Array as PropType<Arrival[]>, required: true },
    orientation: { type: String as PropType<"row" | "column">, default: "row" },
    width: { type: Number, default: 248 },
    offline: { type: Boolean, default: false },
    /** Nearby: waiting for other devices on the network, shown as a signal on the You chip. */
    listening: { type: Boolean, default: false },
    /** Nearby: this device's short code, shown after its name on the You chip. */
    selfCode: { type: String, default: "" },
  },
  emits: {
    pick: (recipient: string) => Boolean(recipient),
    add: () => true,
    board: () => true,
  },
  setup: () => ({ OFF, YOU_H, DEV_H }),
  data: () => ({
    landing: {} as Record<string, number>,
    fresh: {} as Record<string, boolean>,
    flash: {} as Record<string, boolean>,
    sweeps: {} as Record<string, number>,
    ghosts: [] as Ghost[],
    reduced: false,
    /** Ids of files that were arriving before the latest change: they don't sweep when they land. */
    arrivingBefore: [] as string[],
    media: null as MediaQueryList | null,
    timers: [] as Array<ReturnType<typeof setTimeout>>,
  }),
  computed: {
    everyone(): boolean {
      return this.recipient === "everyone";
    },
    /** A socket to add another device: once someone has joined or the feed has something (until then the feed's empty state does it) and while there's room. */
    canAdd(): boolean {
      return (this.devices.length > 0 || this.items.length > 0) && !this.full;
    },
    full(): boolean {
      return this.devices.length >= MAX_OTHERS;
    },
    chips(): ChipView[] {
      return chipsFor(withGhosts(this.devices, this.ghosts), this.recipient, this.items, this.arrivals, this.landing);
    },
    youLabel(): string {
      const n = this.devices.length;
      if (!n) return `You, ${this.selfName}. No other devices yet.`;
      return `Everyone: send to ${n === 1 ? "the other device" : `all ${n} devices`}. This is you, ${this.selfName}.`;
    },
    geo(): { h: number; left: number; max: number; legs: Leg[]; traces: RailTrace[]; addY: number; addTrace: string } {
      const n = this.chips.length;
      const lanes = Math.max(n, 1);
      const laneX = (i: number) => LANE_X0 + (n - 1 - i) * LANE;
      const left = LANE_X0 + (lanes - 1) * LANE + 40;
      const busY = OFF + YOU_H + LEG;
      const top = busY + 14;
      const rowY = (i: number) => top + i * ROW + DEV_H / 2;
      const legs: Leg[] = [];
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
        const relayAt = chip.device.link === "relayed" && !chip.gone ? len - stub / 2 : null;
        for (const dy of [-12, 0, 12]) legs.push({ x: left - 4, y: y + dy - 1.5, w: 4, h: 3, small: true }, { x: this.width, y: y + dy - 1.5, w: 4, h: 3, small: true });
        return {
          id: chip.id, chip, y, whole: svgPoints(pts),
          steps: chip.device.link === "cant-connect" ? [] : stepsAlong(pts, 12, chip.act, relayAt),
          via: relayAt === null ? null : { x: left - 4 - stub / 2, y },
        };
      });
      const addY = rowY(n);
      const ax = Math.max(4, LANE_X0 - LANE);
      const addTrace = svgPoints([{ x: ax, y: busY }, { x: ax, y: addY }, { x: left - 4, y: addY }]);
      if (n === 0) legs.push({ x: ax - 2, y: OFF + YOU_H, w: 4, h: LEG, small: false });
      return { h: (this.full ? rowY(n - 1) : addY) + DEV_H / 2 + 8, left, max: Math.max(4, Math.floor((this.width - left - 20) / 7)), legs, traces, addY, addTrace };
    },
    deliveryStates(): Record<string, DeliveryState> {
      return deliveryStatesOf(this.items);
    },
    arrivingIds(): string[] {
      return this.arrivals.map((a) => a.id);
    },
    receivedIds(): Array<{ id: string; from: string }> {
      return this.items.filter((e) => e.from !== "me").map((e) => ({ id: e.id, from: e.from }));
    },
    devicesSnapshot(): StageDevice[] {
      return this.devices.map((d) => ({ ...d }));
    },
  },
  watch: {
    deliveryStates(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>) {
      for (const key of justLanded(now, before)) {
        this.landing[key] = Date.now();
        this.after(900, () => delete this.landing[key]);
      }
    },
    arrivingIds(_now: string[], before: string[]) {
      this.arrivingBefore = before;
    },
    receivedIds(now: Array<{ id: string; from: string }>, before: Array<{ id: string; from: string }>) {
      const seen = new Set(before.map((e) => e.id));
      for (const e of now) {
        if (seen.has(e.id)) continue;
        this.blink(e.from);
        // Arrived in one go (not a tracked file): the trace lights once, device to you, then goes still.
        if (!this.reduced && !this.arrivingBefore.includes(e.id)) {
          this.sweeps[e.from] = (this.sweeps[e.from] ?? 0) + 1;
          this.after(700, () => delete this.sweeps[e.from]);
        }
      }
    },
    devicesSnapshot(nowDevices: StageDevice[], beforeDevices: StageDevice[]) {
      const now = nowDevices.map((d) => d.id);
      const before = beforeDevices.map((d) => d.id);
      for (const id of now) {
        if (before.includes(id)) continue;
        this.ghosts = this.ghosts.filter((g) => g.device.id !== id);
        this.fresh[id] = true;
        this.after(700, () => delete this.fresh[id]);
      }
      for (const id of before.filter((x) => !now.includes(x))) {
        const device = beforeDevices.find((d) => d.id === id);
        if (!device) continue;
        this.ghosts.push({ device, index: before.indexOf(id) });
        this.after(2600, () => (this.ghosts = this.ghosts.filter((g) => g.device.id !== id)));
      }
    },
  },
  mounted() {
    if (typeof matchMedia === "function") {
      this.media = matchMedia("(prefers-reduced-motion: reduce)");
      this.reduced = this.media.matches;
      this.media.addEventListener?.("change", this.onMotion);
    }
  },
  beforeUnmount() {
    for (const t of this.timers) clearTimeout(t);
    this.media?.removeEventListener?.("change", this.onMotion);
  },
  methods: {
    deviceColourVar,
    deviceIcon,
    onMotion(e: MediaQueryListEvent) {
      this.reduced = e.matches;
    },
    after(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    blink(deviceId: string) {
      this.flash[deviceId] = true;
      this.after(600, () => delete this.flash[deviceId]);
    },
    pick(id: string) {
      this.$emit("pick", id !== "everyone" && this.recipient === id ? "everyone" : id);
    },
    toWord(max: number): string {
      if (!this.devices.length) return "ALONE";
      if (this.everyone) return "";
      return `→ ${this.short(this.devices.find((d) => d.id === this.recipient)?.name ?? "all", max)}`;
    },
    short(name: string, max: number): string {
      return shortName(name.toUpperCase(), Math.max(4, max));
    },
    railWord(c: ChipView): string {
      if (c.gone) return "LEFT";
      return c.act.word || (c.device.link === "direct" ? "DIRECT" : "");
    },
    hop(c: ChipView): Step[] {
      return stepsAlong([{ x: 0, y: 6 }, { x: 26, y: 6 }], 8, c.act, c.device.link === "relayed" ? 13 : null);
    },
    chipClass(c: ChipView): Array<string | Record<string, boolean>> {
      return [`tone-${c.act.tone || "none"}`, {
        on: c.chosen, dim: c.dim, gone: c.gone, fresh: !!this.fresh[c.id], flash: !!this.flash[c.id],
        waiting: !c.gone && c.device.link === "connecting", bad: !c.gone && c.device.link === "cant-connect",
      }];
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
/* A device that left: its trace and label fade with it. */
.trace.gone,
.hop.gone,
.silk.gone {
  animation: fade 300ms steps(3, end) 2.1s forwards;
}
@keyframes fade {
  to {
    opacity: 0;
  }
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
  border: 2px solid var(--pd-color-text);
  background: var(--pd-color-bg);
}
.you.on {
  background: var(--pd-color-surface);
  color: var(--pd-color-text);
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
/* The kind of device (phone, tablet, laptop), drawn in that device's own colour (deviceColour.ts) */
.kind {
  flex: none;
  color: var(--dev, currentColor);
}
.on .kind {
  color: currentColor;
}
.dev {
  align-items: flex-start;
  gap: 1px;
  border: 1.5px solid var(--pd-color-border-strong);
  transition: opacity var(--pd-motion-short);
}
/* Pressed: the same feedback for a finger, the moment it lands */
.dev:active {
  border-color: var(--pd-color-text);
}
@media (hover: hover) and (pointer: fine) {
  .dev:hover {
    border-color: var(--pd-color-text);
  }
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
/* Left: the "left" outline of the full board, then gone. */
.dev.gone {
  border-style: dotted;
  border-color: var(--pd-color-border-strong);
  background: none;
  color: var(--pd-color-text-secondary);
  cursor: default;
  animation: fade 300ms steps(3, end) 2.1s forwards;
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
.dev.on .word {
  color: inherit;
  font-weight: 700;
}
.tone-accent .word {
  color: var(--pd-color-info);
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
/* Pressed: the same feedback for a finger, the moment it lands */
.socket:active {
  color: var(--pd-color-text);
  border-color: var(--pd-color-text);
}
@media (hover: hover) and (pointer: fine) {
  .socket:hover {
    color: var(--pd-color-text);
    border-color: var(--pd-color-text);
  }
}
/* Offline: the links fade; You stays readable */
.offline :is(.drawing, .seats > :not(.you), .scroller > :not(.you)) {
  opacity: 0.45;
}

/* ---------- Row: the phone strip ---------- */
.room-strip {
  display: flex;
  align-items: center;
  height: 56px;
  flex: none;
  border-bottom: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-bg);
}
.scroller {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  padding: 0 4px 0 var(--pd-size-margin, 16px);
  overflow-x: auto;
  scrollbar-width: none;
}
.scroller::-webkit-scrollbar {
  display: none;
}
.room-strip .you,
.room-strip .dev,
.room-strip .socket {
  height: 44px;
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
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--pd-color-text-secondary);
}
.board-link {
  min-height: 32px;
  border: 1px solid var(--pd-color-border);
  background: none;
  padding: 0 10px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.board-link:active {
  border-color: var(--pd-color-text);
}
@media (hover: hover) and (pointer: fine) {
  .board-link:hover {
    border-color: var(--pd-color-text);
  }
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

/* Reduced motion: nothing sweeps, blinks or fades; states still change. */
.reduced :is(.sweep .seg, .dev.fresh, .dev.flash, .p-done .seg.lit) {
  animation: none;
}
@media (prefers-reduced-motion: reduce) {
  .sweep .seg,
  .dev.fresh,
  .dev.flash,
  .p-done .seg.lit {
    animation: none;
  }
  .dev.gone,
  .trace.gone,
  .hop.gone,
  .silk.gone {
    animation-duration: 1ms;
  }
}
/* Listening (Nearby, alone): three bars that rise in turn, like a signal being searched for */
.listen {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
}
.listen-word {
  margin-left: 6px;
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  line-height: 1;
}
.listen i {
  width: 3px;
  height: 4px;
  background: currentColor;
  animation: pd-listen 1.2s steps(1) infinite;
}
.listen i:nth-child(2) { height: 8px; animation-delay: 0.2s; }
.listen i:nth-child(3) { height: 12px; animation-delay: 0.4s; }
@keyframes pd-listen {
  0%, 100% { opacity: 0.25; }
  40% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .listen i { animation: none; }
}
.reduced .listen i { animation: none; }
.self {
  font-weight: 600;
  text-transform: none;
  letter-spacing: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
</style>
