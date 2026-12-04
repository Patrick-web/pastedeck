<template>
  <div class="board" :class="{ dense, offline, reduced }" :style="{ width: `${width}px`, height: `${height}px` }" data-test="stage">
    <svg class="grid" :width="width" :height="height" aria-hidden="true">
      <defs>
        <pattern :id="gridId" :width="16" :height="16" patternUnits="userSpaceOnUse">
          <rect x="0" y="0" width="1" height="1" class="grid-dot" />
        </pattern>
      </defs>
      <rect :width="width" :height="height" :fill="`url(#${gridId})`" />
    </svg>

    <!-- Empty room: the chip is alone; the pairing card sits in a silkscreen frame -->
    <div v-if="alone" class="alone">
      <p class="you-chip"><span class="pin1" aria-hidden="true"></span>YOU · <b>{{ selfName }}</b></p>
      <div class="socket">
        <span class="ref" aria-hidden="true">J1 · EMPTY</span>
        <Pairing :code="code" small />
      </div>
    </div>

    <template v-else>
      <svg class="drawing" :width="width" :height="height" aria-hidden="true">
        <rect v-for="(l, i) in legs" :key="`l${i}`" class="leg" :x="l.x" :y="l.y" :width="l.w" :height="l.h" />
        <rect v-for="(l, i) in seatLegs" :key="`s${i}`" class="leg small" :class="{ gone: l.gone }" :x="l.x" :y="l.y" :width="l.w" :height="l.h" />

        <!-- Traces, cut into steps. A step lights only when its share of the bytes is through. -->
        <g v-for="t in traces" :key="t.id" class="trace" :class="[`k-${t.kind}`, `p-${t.path}`, { dim: t.dim, chosen: t.chosen, sweep: !!sweeps[t.id] }]">
          <polyline v-if="t.kind === 'ratsnest'" class="rats" :points="t.whole" />
          <template v-else>
            <polyline v-for="(s, i) in t.segs" :key="`${sweeps[t.id] ?? 0}-${i}`" class="seg" :class="{ lit: s.lit, under: s.under }"
              :points="s.points" :style="{ '--i': t.dir === 'in' ? i : t.segs.length - 1 - i }" />
          </template>
        </g>
        <text v-for="s in seats" :key="`r-${s.id}`" class="silk" :class="{ gone: s.gone }" :x="s.x - s.w / 2" :y="s.y - s.h / 2 - 5">{{ s.ref }}</text>
        <text class="silk" :x="chip.x - chip.half" :y="chip.y - chip.half - chip.leg - 5">U1</text>
      </svg>

      <!-- Vias: the trace drops through a relay. Tap to explain. -->
      <button v-for="t in relayedTraces" :key="`v-${t.id}`" type="button" class="via" :class="{ dim: t.dim }" :style="place(t.relay.x, t.relay.y)"
        :aria-expanded="relayInfo === t.id" :aria-label="`${t.device.name} is relayed. What does that mean?`" data-test="via"
        @click.stop="relayInfo = relayInfo === t.id ? null : t.id">
        <span class="pad"><PIcon name="lock" :size="10" /></span>
        <span v-if="!dense" class="via-word">RELAY</span>
      </button>

      <!-- The paste on its way: sits at the end of the last lit step -->
      <button v-for="m in markers" :key="m.key" type="button" class="marker" :class="[`st-${m.state}`, `dir-${m.dir}`]" tabindex="-1" aria-hidden="true"
        :style="place(m.x, m.y)" @click.stop="$emit('focus', m.pasteId)">
        <PIcon :name="m.icon" :size="dense ? 10 : 12" />
        <span v-if="m.count > 1" class="count">{{ m.count }}</span>
      </button>

      <div class="seats" role="radiogroup" aria-label="Send to">
        <button type="button" role="radio" class="chip" :class="{ on: everyone, pulse: pulsing }" :aria-checked="everyone" data-test="everyone"
          :aria-label="everyoneLabel"
          :style="box(chip.x, chip.y, chip.half * 2, chip.half * 2)" @click="pick('everyone')">
          <span class="pin1" aria-hidden="true"></span>
          <span class="chip-you">YOU</span>
          <span class="chip-to">{{ everyone ? "→ ALL" : `→ ${short(recipientName, dense ? 6 : 9)}` }}</span>
        </button>

        <button v-for="s in seats" :key="s.id" type="button" role="radio" class="pkg" :data-test="s.gone ? 'peer-gone' : 'peer'" :title="s.device.name"
          :class="[`tone-${s.act.tone}`, { on: s.chosen, dim: s.dim, gone: s.gone, fresh: fresh[s.id], flash: flash[s.id], waiting: s.device.link === 'connecting', bad: s.device.link === 'cant-connect' }]"
          :aria-checked="s.chosen" :aria-label="s.act.aria" :aria-hidden="s.gone || undefined" :tabindex="s.gone ? -1 : undefined"
          :style="box(s.x, s.y, s.w, s.h)" @click="!s.gone && pick(s.id)">
          <span class="pkg-name">{{ short(s.device.name, s.max) }}</span>
          <span v-if="s.act.word" class="pkg-state pd-num">{{ s.act.word }}</span>
        </button>
      </div>

      <div v-if="relayTrace" class="relay-info" role="dialog" aria-label="Relayed connection" :style="popover(relayTrace.relay)" @click.stop>
        <p>No direct route on this network; still end-to-end encrypted.</p>
        <button type="button" class="ok" @click="relayInfo = null">OK</button>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
/**
 * The room as a circuit board: you are the chip in the middle (U1), each other
 * device a package (D1…) joined by a trace. Traces are cut into steps that light
 * as bytes go through; a dotted "ratsnest" while connecting; a via with a lock
 * where the link is relayed. The chip and packages are a real radiogroup: who
 * the next paste goes to.
 *
 * Props: `devices` (StageDevice[]), `selfName`, `code` (for the empty-room pairing),
 * `recipient` ("everyone" or a device id), `items` (timeline, newest first),
 * `arrivals`, `width`/`height` (px), `dense` (compact layout), `offline` (dim it all).
 * Emits `pick(recipient)` (tapping the chosen device again gives "everyone") and
 * `focus(pasteId)` (a marker was tapped).
 */
import { defineComponent, type PropType } from "vue";
import PIcon from "../../ui/PIcon.vue";
import Pairing from "../../ui/Pairing.vue";
import type { IconName } from "../../ui/icons";
import type { Arrival, DeliveryState, TimelineEntry } from "../../timeline/types";
import {
  activityOf, incomingFor, litSteps, outgoingFor, pointAtDist, polyLength, shortName, subPath, svgPoints,
  type Activity, type MarkerState, type Outgoing, type Point, type StageDevice,
} from "./roomModel";

interface Ghost {
  device: StageDevice;
  index: number;
}
interface Slot {
  c: -1 | 0 | 1;
  r: -1 | 0 | 1;
}
interface SeatView extends Point {
  id: string;
  ref: string;
  device: StageDevice;
  gone: boolean;
  slot: Slot;
  w: number;
  h: number;
  max: number;
  chosen: boolean;
  dim: boolean;
  act: Activity;
}
interface Trace {
  id: string;
  device: StageDevice;
  kind: "direct" | "relayed" | "ratsnest";
  whole: string;
  segs: Array<{ points: string; lit: boolean; under: boolean }>;
  dir: "out" | "in";
  path: Activity["path"];
  relay: Point | null;
  head: Point;
  chosen: boolean;
  dim: boolean;
}
interface Marker extends Point {
  key: string;
  pasteId: string;
  state: MarkerState;
  dir: "out" | "in";
  icon: IconName;
  count: number;
}

/** Which of the eight places round the chip each device takes, by how many there are. */
const SLOTS: Array<Array<[-1 | 0 | 1, -1 | 0 | 1]>> = [
  [],
  [[1, 0]],
  [[-1, 0], [1, 0]],
  [[0, -1], [-1, 1], [1, 1]],
  [[-1, 0], [1, 0], [0, -1], [0, 1]],
  [[0, -1], [1, 0], [1, 1], [-1, 1], [-1, 0]],
  [[-1, -1], [1, -1], [1, 0], [1, 1], [-1, 1], [-1, 0]],
  [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [-1, 1], [-1, 0]],
  [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]],
];

let uid = 0;

export default defineComponent({
  components: { PIcon, Pairing },
  props: {
    devices: { type: Array as PropType<StageDevice[]>, required: true },
    selfName: { type: String, required: true },
    code: { type: String, required: true },
    recipient: { type: String, default: "everyone" },
    items: { type: Array as PropType<TimelineEntry[]>, required: true },
    arrivals: { type: Array as PropType<Arrival[]>, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    dense: { type: Boolean, default: false },
    offline: { type: Boolean, default: false },
  },
  emits: {
    pick: (recipient: string) => Boolean(recipient),
    focus: (pasteId: string) => Boolean(pasteId),
  },
  data: () => ({
    gridId: `pcb-grid-${++uid}`,
    landing: {} as Record<string, number>,
    fresh: {} as Record<string, boolean>,
    flash: {} as Record<string, boolean>,
    sweeps: {} as Record<string, number>,
    ghosts: [] as Ghost[],
    pulse: 0,
    pulsing: false,
    relayInfo: null as string | null,
    reduced: false,
    /** Ids of files that were arriving before the latest change: they don't sweep when they land. */
    arrivingBefore: [] as string[],
    media: null as MediaQueryList | null,
    timers: [] as Array<ReturnType<typeof setTimeout>>,
  }),
  computed: {
    everyoneLabel(): string {
      const n = this.devices.length;
      return `Everyone: send to ${n === 1 ? "the other device" : `all ${n} devices`}. This is you, ${this.selfName}.`;
    },
    alone(): boolean {
      return this.devices.length === 0 && this.ghosts.length === 0;
    },
    everyone(): boolean {
      return this.recipient === "everyone";
    },
    recipientName(): string {
      return this.devices.find((d) => d.id === this.recipient)?.name ?? "all";
    },
    members(): Array<{ device: StageDevice; gone: boolean }> {
      const list = this.devices.map((device) => ({ device, gone: false }));
      for (const g of [...this.ghosts].sort((x, y) => x.index - y.index)) {
        if (!list.some((m) => m.device.id === g.device.id)) list.splice(Math.min(g.index, list.length), 0, { device: g.device, gone: true });
      }
      return list.slice(0, 8);
    },
    tall(): boolean {
      return this.height > this.width * 1.15;
    },
    pad(): number {
      return this.dense ? 8 : 20;
    },
    chip() {
      const half = this.dense ? 38 : Math.min(54, Math.max(42, Math.min(this.width, this.height) * 0.09));
      return { x: this.width / 2, y: this.height / 2, half, leg: this.dense ? 6 : 8 };
    },
    pkg(): { w: number; h: number } {
      const w = Math.round(Math.max(74, Math.min(this.dense ? 112 : 140, (this.width - 2 * this.pad - 32) / 3)));
      return { w, h: this.dense ? 44 : 50 };
    },
    outgoing(): Record<string, Outgoing> {
      return outgoingFor(this.items, this.landing);
    },
    incoming(): Record<string, Arrival> {
      return incomingFor(this.arrivals);
    },
    seats(): SeatView[] {
      const n = this.members.length;
      const X = this.width / 2 - this.pad - this.pkg.w / 2;
      const Y = this.height / 2 - this.pad - this.pkg.h / 2 - 12;
      return this.members.map((m, i): SeatView => {
        const [a, b] = SLOTS[n]![i]!;
        const slot: Slot = this.tall ? { c: b, r: a } : { c: a, r: b };
        const chosen = this.recipient === m.device.id;
        return {
          id: m.device.id, ref: `D${i + 1}`, device: m.device, gone: m.gone, slot,
          x: this.width / 2 + slot.c * X, y: this.height / 2 + slot.r * Y, w: this.pkg.w, h: this.pkg.h,
          max: Math.floor((this.pkg.w - 14) / 7), chosen, dim: !m.gone && !this.everyone && !chosen,
          act: activityOf(m.device, m.gone, this.outgoing[m.device.id], this.incoming[m.device.id]),
        };
      });
    },
    pinOffsets(): number[] {
      const e = this.chip.half - 10;
      return [-e, -e / 2, 0, e / 2, e];
    },
    legs(): Array<{ x: number; y: number; w: number; h: number }> {
      const { x, y, half, leg } = this.chip;
      const out: Array<{ x: number; y: number; w: number; h: number }> = [];
      for (const o of this.pinOffsets) {
        out.push({ x: x + o - 2, y: y - half - leg, w: 4, h: leg }, { x: x + o - 2, y: y + half, w: 4, h: leg });
        out.push({ x: x - half - leg, y: y + o - 2, w: leg, h: 4 }, { x: x + half, y: y + o - 2, w: leg, h: 4 });
      }
      return out;
    },
    seatLegs(): Array<{ x: number; y: number; w: number; h: number; gone: boolean }> {
      const out: Array<{ x: number; y: number; w: number; h: number; gone: boolean }> = [];
      for (const s of this.seats) {
        const n = 4;
        for (let i = 0; i < n; i++) {
          const lx = s.x - s.w / 2 + ((i + 1) * s.w) / (n + 1) - 1.5;
          out.push({ x: lx, y: s.y - s.h / 2 - 4, w: 3, h: 4, gone: s.gone }, { x: lx, y: s.y + s.h / 2, w: 3, h: 4, gone: s.gone });
        }
      }
      return out;
    },
    traces(): Trace[] {
      return this.seats.flatMap((s): Trace[] => {
        if (s.device.link === "cant-connect") return [];
        const pts = this.route(s);
        const len = polyLength(pts);
        const kind: Trace["kind"] = s.device.link === "connecting" || s.gone ? "ratsnest" : s.device.link === "relayed" ? "relayed" : "direct";
        const n = Math.max(3, Math.min(24, Math.round(len / (this.dense ? 13 : 16))));
        const step = len / n;
        const gap = Math.min(3, step * 0.25);
        const lit = litSteps(n, s.act.t);
        const inward = s.act.dir === "in";
        const segs = Array.from({ length: n }, (_, i) => ({
          points: svgPoints(subPath(pts, i * step + gap / 2, (i + 1) * step - gap / 2)),
          lit: inward ? i >= n - lit : i < lit,
          under: kind === "relayed" && (i + 0.5) * step > len / 2,
        }));
        const headDist = inward ? len - lit * step : lit * step;
        return [{
          id: s.id, device: s.device, kind, whole: svgPoints(pts), segs, dir: s.act.dir, path: s.act.path,
          relay: kind === "relayed" ? pointAtDist(pts, len / 2) : null, head: pointAtDist(pts, headDist),
          chosen: s.chosen, dim: s.dim && !s.act.busy,
        }];
      });
    },
    relayedTraces(): Array<Trace & { relay: Point }> {
      return this.traces.filter((t): t is Trace & { relay: Point } => t.relay !== null);
    },
    relayTrace(): (Trace & { relay: Point }) | null {
      return this.relayedTraces.find((t) => t.id === this.relayInfo) ?? null;
    },
    markers(): Marker[] {
      return this.traces.flatMap((t): Marker[] => {
        const s = this.seats.find((x) => x.id === t.id);
        const m = s?.act.marker;
        if (!s || !m || t.kind === "ratsnest") return [];
        return [{ key: `${m.pasteId}-${t.id}`, pasteId: m.pasteId, state: m.state, dir: t.dir, icon: m.icon, count: m.count, ...t.head }];
      });
    },
    deliveryStates(): Record<string, DeliveryState> {
      const states: Record<string, DeliveryState> = {};
      for (const p of this.items) {
        if (p.from !== "me") continue;
        for (const [id, d] of Object.entries(p.delivery ?? {})) states[`${p.id}:${id}`] = d.state;
      }
      return states;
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
    pulse() {
      this.pulsing = false;
      this.$nextTick(() => {
        this.pulsing = true;
        this.after(400, () => (this.pulsing = false));
      });
    },
    recipient() {
      this.relayInfo = null;
    },
    deliveryStates(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>) {
      for (const [key, state] of Object.entries(now)) {
        if (state === "sent" && before[key] && before[key] !== "sent") {
          this.landing[key] = Date.now();
          this.after(900, () => delete this.landing[key]);
        }
      }
    },
    receivedIds(now: Array<{ id: string; from: string }>, before: Array<{ id: string; from: string }>) {
      const seen = new Set(before.map((e) => e.id));
      for (const e of now) {
        if (seen.has(e.id)) continue;
        this.blink(e.from);
        // A paste that arrived in one go (not a tracked file): the trace lights once, device to chip.
        if (!this.reduced && !this.arrivingBefore.includes(e.id)) {
          this.sweeps[e.from] = (this.sweeps[e.from] ?? 0) + 1;
          this.after(700, () => delete this.sweeps[e.from]);
        }
        this.pulse++;
      }
    },
    arrivingIds(_now: string[], before: string[]) {
      this.arrivingBefore = before;
    },
    devicesSnapshot(nowDevices: StageDevice[], beforeDevices: StageDevice[]) {
      const now = nowDevices.map((d) => d.id);
      const before = beforeDevices.map((d) => d.id);
      for (const id of now) {
        if (before.includes(id)) continue;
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
    document.addEventListener("click", this.closeInfo);
  },
  beforeUnmount() {
    for (const t of this.timers) clearTimeout(t);
    this.media?.removeEventListener?.("change", this.onMotion);
    document.removeEventListener("click", this.closeInfo);
  },
  methods: {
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
    closeInfo() {
      this.relayInfo = null;
    },
    pick(id: string) {
      this.$emit("pick", id !== "everyone" && this.recipient === id ? "everyone" : id);
    },
    blink(deviceId: string) {
      this.flash[deviceId] = false;
      this.$nextTick(() => {
        this.flash[deviceId] = true;
        this.after(600, () => (this.flash[deviceId] = false));
      });
    },
    /** A trace from a chip pin to the package, at 0°, 45° and 90° only. */
    route(s: SeatView): Point[] {
      const { x: cx, y: cy, half, leg } = this.chip;
      const { c, r } = s.slot;
      const out = half + leg;
      const corner = half - 10;
      if (r === 0) return [{ x: cx + c * out, y: cy }, { x: s.x - (c * s.w) / 2, y: s.y }];
      if (c === 0) return [{ x: cx, y: cy + r * out }, { x: s.x, y: s.y - (r * (s.h + 8)) / 2 }];
      if (!this.tall) {
        const a = { x: cx + c * out, y: cy + r * corner };
        const b = { x: s.x, y: s.y - (r * (s.h + 8)) / 2 };
        const k = Math.max(0, Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) - 10);
        return [a, { x: b.x - c * k, y: a.y }, { x: b.x, y: a.y + r * k }, b];
      }
      const a = { x: cx + c * corner, y: cy + r * out };
      const b = { x: s.x - (c * s.w) / 2, y: s.y };
      const k = Math.max(0, Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) - 10);
      return [a, { x: a.x, y: b.y - r * k }, { x: a.x + c * k, y: b.y }, b];
    },
    short(name: string, max: number): string {
      return shortName(name.toUpperCase(), max);
    },
    place(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x}px, ${y}px)` };
    },
    box(x: number, y: number, w: number, h: number): Record<string, string> {
      return { width: `${w}px`, height: `${h}px`, transform: `translate(${x - w / 2}px, ${y - h / 2}px)` };
    },
    popover(p: Point): Record<string, string> {
      const w = Math.min(240, this.width - 24);
      const x = Math.min(Math.max(12, p.x - w / 2), this.width - w - 12);
      const below = p.y < this.height / 2;
      return { width: `${w}px`, transform: `translate(${x}px, ${below ? p.y + 16 : p.y - 16}px) translateY(${below ? "0" : "-100%"})` };
    },
  },
});
</script>

<style scoped>
.board {
  position: relative;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  --ink: var(--pd-color-accent);
  --idle: var(--pd-color-border);
  --step: 70ms;
}
.grid,
.drawing {
  position: absolute;
  inset: 0;
}
.grid-dot {
  fill: var(--pd-color-border-subtle);
}
button {
  font: inherit;
  color: inherit;
  -webkit-tap-highlight-color: transparent;
}

/* ---------- Drawing ---------- */
.leg {
  fill: var(--pd-color-border-strong);
}
.leg.small {
  fill: var(--pd-color-border);
}
.leg.gone {
  opacity: 0.3;
}
.silk {
  font-family: var(--pd-font-mono);
  font-size: 9px;
  letter-spacing: 0.06em;
  fill: var(--pd-color-text-muted);
}
.silk.gone {
  opacity: 0.3;
}
.trace {
  transition: opacity var(--pd-motion-short);
}
.trace.dim {
  opacity: 0.35;
}
.seg {
  fill: none;
  stroke: var(--idle);
  stroke-width: 2;
  stroke-linecap: butt;
  stroke-linejoin: miter;
}
.seg.under {
  /* Past the via the trace runs on the other layer: drawn hollow-dashed. */
  stroke-dasharray: 3 2;
}
.trace.chosen .seg {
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
/* Arrived in one go: each step lights once in turn, device to chip. */
.trace.sweep .seg {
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
  stroke: var(--idle);
  stroke-width: 1;
  stroke-dasharray: 1 4;
}

/* Via: a square pad on the trace, with a lock */
.via {
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  margin: -11px 0 0 -11px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  z-index: 2;
}
.via::before {
  content: "";
  position: absolute;
  inset: -11px;
}
.via.dim {
  opacity: 0.45;
}
.pad {
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  background: var(--pd-color-bg);
  outline: 2px solid var(--pd-color-text);
  outline-offset: -2px;
  box-shadow: inset 0 0 0 4px var(--pd-color-bg), inset 0 0 0 5px var(--pd-color-border);
}
.via[aria-expanded="true"] .pad {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  box-shadow: none;
}
.via-word {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  padding: 0 3px;
  background: var(--pd-color-bg);
}
.via:focus-visible .pad {
  outline-color: var(--pd-color-focus);
}

/* The paste on its way */
.marker {
  position: absolute;
  left: 0;
  top: 0;
  width: 20px;
  height: 20px;
  margin: -10px 0 0 -10px;
  padding: 0;
  display: grid;
  place-items: center;
  border: 0;
  cursor: pointer;
  z-index: 3;
  background: var(--ink);
  color: var(--pd-color-on-accent);
  transition: transform var(--step) steps(1, end);
}
.dense .marker {
  width: 18px;
  height: 18px;
  margin: -9px 0 0 -9px;
}
.marker.dir-in {
  background: var(--pd-color-bg);
  color: var(--ink);
  outline: 2px solid var(--ink);
  outline-offset: -2px;
}
.marker.st-waiting {
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  outline: 1.5px dashed var(--pd-color-text);
  outline-offset: -1.5px;
}
.marker.st-failed {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
.marker.st-landing {
  background: var(--pd-color-success);
  animation: gone 900ms steps(1, end) forwards;
}
@keyframes gone {
  60% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
.count {
  position: absolute;
  left: 14px;
  font-variant-numeric: tabular-nums;
  top: -12px;
  padding: 0 3px;
  font-size: 10px;
  font-weight: 700;
  line-height: 13px;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}

/* ---------- Seats ---------- */
.seats {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.chip,
.pkg {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: auto;
  padding: 0;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.chip:focus-visible,
.pkg:focus-visible {
  outline: 3px solid var(--pd-color-focus);
  outline-offset: 3px;
}

/* You: the black package in the middle. "Everyone" = inverse video. */
.chip {
  z-index: 1;
  gap: 4px;
  border: 2px solid var(--pd-color-text);
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
}
.chip.on {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.chip.pulse {
  animation: blink 360ms steps(2, jump-none) 1;
}
@keyframes blink {
  50% {
    outline: 3px solid var(--pd-color-text);
    outline-offset: 4px;
  }
}
.pin1 {
  position: absolute;
  left: 5px;
  top: 5px;
  width: 6px;
  height: 6px;
  background: currentColor;
}
.chip-you {
  font-weight: 800;
  font-size: 15px;
  letter-spacing: 0.1em;
}
.dense .chip-you {
  font-size: 13px;
}
.chip-to {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.pkg {
  gap: 2px;
  border: 1.5px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  transition: opacity var(--pd-motion-short);
}
.pkg:hover {
  border-color: var(--pd-color-text);
}
.pkg.on {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  border-color: var(--pd-color-surface-inverse);
}
.pkg.dim {
  opacity: 0.5;
}
.pkg.waiting {
  border-style: dashed;
}
.pkg.bad {
  border-color: var(--pd-color-danger);
}
.pkg.gone {
  border-style: dotted;
  cursor: default;
  animation: fade 300ms steps(3, end) 2.1s forwards;
}
.pkg.fresh {
  animation: blink 360ms steps(2, jump-none) 1;
}
.pkg.flash {
  animation: inverse 480ms steps(2, jump-none) 1;
}
@keyframes inverse {
  50% {
    background: var(--pd-color-surface-inverse);
    color: var(--pd-color-on-inverse);
  }
}
.pkg-name {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
}
.dense .pkg-name {
  font-size: 10.5px;
}
.pkg-state {
  font-size: 10px;
  letter-spacing: 0.04em;
  white-space: nowrap;
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.pkg.on .pkg-state {
  color: inherit;
}
.pkg.tone-accent .pkg-state {
  color: inherit;
  font-weight: 700;
}
.pkg.tone-ok .pkg-state {
  color: var(--pd-color-success);
  font-weight: 700;
}
.pkg.tone-warn .pkg-state {
  color: var(--pd-color-danger);
  font-weight: 700;
}

.relay-info {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 6;
  padding: 10px 12px;
  background: var(--pd-color-surface-overlay);
  border: 1.5px solid var(--pd-color-border-strong);
  font-size: 12px;
  line-height: 1.4;
}
.relay-info p {
  margin: 0 0 6px;
}
.ok {
  border: 1.5px solid var(--pd-color-text);
  background: none;
  padding: 2px 10px;
  font-weight: 700;
  cursor: pointer;
}

.offline .drawing,
.offline .seats,
.offline .via,
.offline .marker {
  opacity: 0.45;
}

/* ---------- Empty room ---------- */
.alone {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  overflow: hidden;
}
.you-chip {
  position: relative;
  margin: 0;
  padding: 6px 12px 6px 20px;
  border: 2px solid var(--pd-color-text);
  background: var(--pd-color-bg);
  font-size: 12px;
  color: var(--pd-color-text-secondary);
}
.you-chip b {
  color: var(--pd-color-text);
}
.you-chip .pin1 {
  left: 6px;
  top: 6px;
}
.socket {
  position: relative;
  border: 1px dashed var(--pd-color-border-strong);
  background: var(--pd-color-bg);
  padding: 6px 12px;
}
.socket .ref {
  position: absolute;
  left: -1px;
  top: -16px;
  font-size: 9px;
  letter-spacing: 0.06em;
  color: var(--pd-color-text-secondary);
}
.socket :deep(.pairing) {
  margin: 0;
}

@keyframes fade {
  to {
    opacity: 0;
  }
}

/* Reduced motion: nothing travels or blinks; states still change. */
.reduced .marker,
.reduced .trace.sweep .seg,
.reduced .chip.pulse,
.reduced .pkg.fresh,
.reduced .pkg.flash {
  transition: none;
  animation: none;
}
@media (prefers-reduced-motion: reduce) {
  .marker {
    transition: none;
  }
  .chip.pulse,
  .pkg.fresh,
  .pkg.flash,
  .trace.sweep .seg {
    animation: none;
  }
}
</style>
