<template>
  <div class="hexes" :class="{ dense, offline: !!room.banner, reduced }" :style="{ width: `${width}px`, height: `${height}px` }">
    <svg class="comb" :width="width" :height="height" aria-hidden="true">
      <path :d="combPath" />
    </svg>

    <!-- Empty room -->
    <div v-if="alone" class="alone">
      <p class="you-chip"><svg width="14" height="12" viewBox="-7 -6 14 12" aria-hidden="true"><polygon :points="glyph" /></svg>YOU · <b>{{ room.me.name }}</b></p>
      <div class="panel"><PPairing :code="room.code" small /></div>
    </div>

    <template v-else>
      <svg class="drawing" :width="width" :height="height" aria-hidden="true">
        <!-- Paths: one cell per step -->
        <g v-for="p in paths" :key="p.id" class="path" :class="[`p-${p.tone}`, { dim: p.dim, chosen: p.chosen, wait: p.waiting, sweep: !!sweeps[p.id] }]">
          <polygon v-for="(c, i) in p.cells" :key="`${sweeps[p.id] ?? 0}-${i}`" class="cell" :class="{ lit: c.lit, relay: c.relay }"
            :points="c.points" :style="{ '--i': p.dir === 'in' ? i : p.cells.length - 1 - i }" />
        </g>

        <!-- You: the centre cell and the ring round it -->
        <g class="flower" :class="{ on: everyone, pulse: pulsing }">
          <polygon v-for="(c, i) in flower" :key="i" class="petal" :class="{ core: i === 0 }" :points="c" />
        </g>

        <!-- Device cells -->
        <g v-for="s in seats" :key="`c-${s.id}`" class="dev" :class="[`tone-${s.act.tone}`, { on: s.chosen, dim: s.dim, gone: s.gone, wait: s.device.link === 'connecting', bad: s.device.link === 'cant-connect', flash: flash[s.id], fresh: fresh[s.id] }]">
          <polygon class="dev-cell" :points="s.points" />
        </g>
      </svg>

      <!-- Relay cells: tap to explain -->
      <button v-for="p in relayed" :key="`r-${p.id}`" type="button" class="relay" :class="{ dim: p.dim, lit: p.relayLit }" :style="box(p.relay.x, p.relay.y, cell * 2, cell * 1.732)"
        :aria-expanded="relayInfo === p.id" :aria-label="`${p.device.name} is relayed. What does that mean?`"
        @click.stop="relayInfo = relayInfo === p.id ? null : p.id">
        <PIcon name="lock" :size="Math.max(9, Math.round(cell * 0.5))" />
      </button>

      <!-- The paste on its way: in the newest lit cell -->
      <button v-for="m in markers" :key="m.key" type="button" class="marker" :class="[`st-${m.state}`, `dir-${m.dir}`, { off: !m.onLit }]" tabindex="-1" aria-hidden="true"
        :style="box(m.x, m.y, 20, 20)" @click.stop="$emit('focus', m.pasteId)">
        <PIcon :name="m.icon" :size="Math.max(9, Math.min(13, Math.round(cell * 0.55)))" />
        <span v-if="m.count > 1" class="count">{{ m.count }}</span>
      </button>

      <div class="seats" role="radiogroup" aria-label="Send to">
        <button type="button" role="radio" class="centre" :class="{ on: everyone }" :aria-checked="everyone"
          :aria-label="`Everyone: send to all ${room.devices.length} devices. This is you, ${room.me.name}.`"
          :style="big ? box(cx, cy, cell * 5, cell * 5.2) : box(cx, cy, Math.max(44, cell * 2), Math.max(44, cell * 1.732))" @click="pick('everyone')">
          <span class="you">YOU</span>
          <span v-if="big" class="to">{{ everyone ? "→ ALL" : `→ ${short(recipientName, 9)}` }}</span>
        </button>

        <button v-for="s in seats" :key="s.id" type="button" role="radio" class="seat" :class="[`tone-${s.act.tone}`, { on: s.chosen, dim: s.dim, gone: s.gone, up: s.up }]"
          :aria-checked="s.chosen" :aria-label="s.act.aria" :aria-hidden="s.gone" :tabindex="s.gone ? -1 : undefined"
          :style="seatBox(s)" @click="!s.gone && pick(s.id)">
          <span class="icon" :style="{ height: `${cell * 1.732}px` }"><PIcon :name="s.device.kind" :size="Math.max(10, Math.round(cell * 0.6))" /></span>
          <span class="label">
            <span class="name">{{ short(s.device.name, labelChars) }}</span>
            <span v-if="s.act.word" class="state">{{ s.act.word }}</span>
          </span>
        </button>
      </div>

      <div v-if="relayPath" class="relay-info" role="dialog" aria-label="Relayed connection" :style="popover(relayPath.relay)" @click.stop>
        <p>No direct route on this network; a relay passes it on, still end-to-end encrypted.</p>
        <button type="button" class="ok" @click="relayInfo = null">OK</button>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../../../parts/PIcon.vue";
import PPairing from "../../../../parts/PPairing.vue";
import type { IconName } from "../../../../parts/icons";
import { deviceById, type DeliveryState, type Device, type Room } from "../../../../mock";
import { seatAngles } from "../../geometry";
import { hexKey, hexPath, hexPoints, line, ring, toPixel, SQRT3, type Hex } from "./hexGrid";
import { activityOf, incomingFor, litSteps, outgoingFor, shortName, type Activity, type MarkerState, type Outgoing, type Point } from "./roomModel";

interface Ghost {
  device: Device;
  index: number;
}
interface SeatView extends Point {
  id: string;
  hex: Hex;
  device: Device;
  gone: boolean;
  points: string;
  up: boolean;
  chosen: boolean;
  dim: boolean;
  act: Activity;
}
interface PathView {
  id: string;
  device: Device;
  cells: Array<Point & { points: string; lit: boolean; relay: boolean }>;
  tone: Activity["path"];
  dir: "out" | "in";
  relay: Point | null;
  relayLit: boolean;
  head: Point & { lit: boolean };
  waiting: boolean;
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
  onLit: boolean;
}

export default defineComponent({
  components: { PIcon, PPairing },
  props: {
    room: { type: Object as PropType<Room>, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    dense: { type: Boolean, default: false },
  },
  emits: ["focus", "pick"],
  data: () => ({
    landing: {} as Record<string, number>,
    fresh: {} as Record<string, boolean>,
    flash: {} as Record<string, boolean>,
    sweeps: {} as Record<string, number>,
    ghosts: [] as Ghost[],
    pulse: 0,
    pulsing: false,
    relayInfo: null as string | null,
    reduced: false,
    timers: [] as Array<ReturnType<typeof setTimeout>>,
  }),
  computed: {
    alone(): boolean {
      return this.room.devices.length === 0 && this.ghosts.length === 0;
    },
    everyone(): boolean {
      return this.room.recipient === "everyone";
    },
    recipientName(): string {
      return deviceById(this.room, this.room.recipient)?.name ?? "all";
    },
    members(): Array<{ device: Device; gone: boolean }> {
      const list = this.room.devices.map((device) => ({ device, gone: false }));
      for (const g of [...this.ghosts].sort((x, y) => x.index - y.index)) {
        if (!list.some((m) => m.device.id === g.device.id)) list.splice(Math.min(g.index, list.length), 0, { device: g.device, gone: true });
      }
      return list;
    },
    cx(): number {
      return Math.round(this.width / 2);
    },
    cy(): number {
      return Math.round(this.height / 2);
    },
    labelW(): number {
      return this.dense ? 92 : 116;
    },
    labelChars(): number {
      return Math.floor(this.labelW / 7.2);
    },
    /** How far out the devices sit (rings) and how big a cell is: as many steps as fit. */
    grid(): { D: number; s: number } {
      const pad = this.dense ? 6 : 16;
      const labelH = this.dense ? 36 : 38;
      const fit = (D: number) =>
        Math.min((this.width / 2 - pad - this.labelW / 2) / (1.5 * D), (this.height / 2 - pad - labelH) / (SQRT3 * D + SQRT3 / 2));
      const min = this.dense ? 13 : 18;
      for (const D of [6, 5, 4, 3]) {
        const s = Math.min(this.dense ? 26 : 32, fit(D));
        if (s >= min) return { D, s };
      }
      return { D: 3, s: Math.max(10, fit(3)) };
    },
    cell(): number {
      return this.grid.s;
    },
    combPath(): string {
      const s = this.cell;
      const nq = Math.ceil(this.width / 2 / (1.5 * s)) + 1;
      const centres: Point[] = [];
      for (let q = -nq; q <= nq; q++) {
        const rMid = -q / 2;
        const nr = Math.ceil(this.height / 2 / (SQRT3 * s)) + 1;
        for (let r = Math.floor(rMid - nr); r <= Math.ceil(rMid + nr); r++) {
          const p = toPixel({ q, r }, s);
          const x = this.cx + p.x;
          const y = this.cy + p.y;
          if (x > -s && x < this.width + s && y > -s && y < this.height + s) centres.push({ x, y });
        }
      }
      return hexPath(centres, s - 1.5);
    },
    /** Room to spare: you take the centre and the ring round it. Tight: just the centre, so paths keep their steps. */
    big(): boolean {
      return this.grid.D >= 5;
    },
    flower(): string[] {
      return [{ q: 0, r: 0 }, ...(this.big ? ring(1) : [])].map((h) => this.poly(h));
    },
    outgoing(): Record<string, Outgoing> {
      return outgoingFor(this.room, this.landing);
    },
    /** Each device takes the free cell on the outer ring closest to its even angle. */
    placed(): Hex[] {
      const { D, s } = this.grid;
      const cells = ring(D);
      const taken = new Set<string>();
      const angles = seatAngles(this.members.length, this.width, this.height);
      return angles.map((deg) => {
        let best = cells[0]!;
        let bestErr = Infinity;
        for (const c of cells) {
          if (taken.has(hexKey(c))) continue;
          const p = toPixel(c, s);
          const a = (Math.atan2(p.y, p.x) * 180) / Math.PI;
          const err = Math.abs(((a - deg + 540) % 360) - 180);
          if (err < bestErr) [best, bestErr] = [c, err];
        }
        taken.add(hexKey(best));
        return best;
      });
    },
    seats(): SeatView[] {
      const incoming = incomingFor(this.room);
      return this.members.map((m, i): SeatView => {
        const hex = this.placed[i] ?? { q: 0, r: 0 };
        const p = this.at(hex);
        const chosen = this.room.recipient === m.device.id;
        return {
          id: m.device.id, hex, device: m.device, gone: m.gone, points: this.poly(hex, 0), up: p.y < this.cy - 1,
          ...p, chosen, dim: !m.gone && !this.everyone && !chosen,
          act: activityOf(m.device, m.gone, this.outgoing[m.device.id], incoming[m.device.id]),
        };
      });
    },
    paths(): PathView[] {
      return this.seats.flatMap((s): PathView[] => {
        if (s.device.link === "cant-connect") return [];
        const hexes = line({ q: 0, r: 0 }, s.hex).slice(this.big ? 2 : 1, -1);
        const n = hexes.length;
        if (!n) return [];
        const lit = litSteps(n, s.act.t);
        const inward = s.act.dir === "in";
        const relayAt = s.device.link === "relayed" ? Math.floor((n - 1) / 2) : -1;
        const cells = hexes.map((h, i) => ({ ...this.at(h), points: this.poly(h), lit: inward ? i >= n - lit : i < lit, relay: i === relayAt }));
        const headIndex = lit === 0 ? (inward ? n - 1 : 0) : inward ? n - lit : lit - 1;
        const relayCell = relayAt >= 0 ? cells[relayAt] ?? null : null;
        return [{
          id: s.id, device: s.device, cells, tone: s.act.path, dir: s.act.dir,
          relay: relayCell ? { x: relayCell.x, y: relayCell.y } : null, relayLit: !!relayCell?.lit,
          head: cells[headIndex] ?? cells[0]!, waiting: s.device.link === "connecting", chosen: s.chosen, dim: s.dim && !s.act.busy,
        }];
      });
    },
    relayed(): Array<PathView & { relay: Point }> {
      return this.paths.filter((p): p is PathView & { relay: Point } => p.relay !== null);
    },
    relayPath(): (PathView & { relay: Point }) | null {
      return this.relayed.find((p) => p.id === this.relayInfo) ?? null;
    },
    markers(): Marker[] {
      return this.paths.flatMap((p): Marker[] => {
        const m = this.seats.find((x) => x.id === p.id)?.act.marker;
        if (!m || p.waiting) return [];
        // A relay cell already shows its lock; the marker sits just off it.
        const onRelay = p.relay && p.relay.x === p.head.x && p.relay.y === p.head.y;
        return [{ key: `${m.pasteId}-${p.id}`, pasteId: m.pasteId, state: m.state, dir: p.dir, icon: m.icon, count: m.count, onLit: p.head.lit && !onRelay, x: p.head.x + (onRelay ? this.cell * 0.9 : 0), y: p.head.y - (onRelay ? this.cell * 0.6 : 0) }];
      });
    },
    deliveryStates(): Record<string, DeliveryState> {
      const states: Record<string, DeliveryState> = {};
      for (const p of this.room.pastes) {
        if (p.from !== "me") continue;
        for (const [id, d] of Object.entries(p.delivery ?? {})) states[`${p.id}:${id}`] = d.state;
      }
      return states;
    },
    arrivingIds(): string[] {
      return this.room.pastes.filter((p) => p.arriving !== undefined).map((p) => p.id);
    },
    devicesSnapshot(): Device[] {
      return this.room.devices.map((d) => ({ ...d }));
    },
    glyph(): string {
      return hexPoints(0, 0, 6);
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
    deliveryStates(now: Record<string, DeliveryState>, before: Record<string, DeliveryState>) {
      for (const [key, state] of Object.entries(now)) {
        if (state === "arrived" && before[key] && before[key] !== "arrived") {
          this.landing[key] = Date.now();
          this.after(900, () => delete this.landing[key]);
        }
      }
    },
    arrivingIds(now: string[], before: string[]) {
      if (before.some((id) => !now.includes(id))) this.pulse++;
    },
    "room.pastes.length"(now: number, before: number) {
      for (const p of this.room.pastes.slice(before, now)) {
        if (p.from === "me") continue;
        this.blink(p.from);
        if (p.arriving === undefined) {
          if (!this.reduced) {
            this.sweeps[p.from] = (this.sweeps[p.from] ?? 0) + 1;
            this.after(700, () => delete this.sweeps[p.from]);
          }
          this.pulse++;
        }
      }
    },
    devicesSnapshot(nowDevices: Device[], beforeDevices: Device[]) {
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
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;
    media.addEventListener("change", (e) => (this.reduced = e.matches));
    document.addEventListener("click", this.closeInfo);
  },
  beforeUnmount() {
    for (const t of this.timers) clearTimeout(t);
    document.removeEventListener("click", this.closeInfo);
  },
  methods: {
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
      this.$emit("pick", id !== "everyone" && this.room.recipient === id ? "everyone" : id);
    },
    blink(deviceId: string) {
      this.flash[deviceId] = false;
      this.$nextTick(() => {
        this.flash[deviceId] = true;
        this.after(600, () => (this.flash[deviceId] = false));
      });
    },
    at(h: Hex): Point {
      const p = toPixel(h, this.cell);
      return { x: this.cx + p.x, y: this.cy + p.y };
    },
    poly(h: Hex, inset = 2.5): string {
      const p = this.at(h);
      return hexPoints(p.x, p.y, this.cell - inset);
    },
    short(name: string, max: number): string {
      return shortName(name.toUpperCase(), max);
    },
    box(x: number, y: number, w: number, h: number): Record<string, string> {
      return { width: `${w}px`, height: `${h}px`, transform: `translate(${x - w / 2}px, ${y - h / 2}px)` };
    },
    /** The seat button covers the cell and its label, on the outer side. */
    seatBox(s: SeatView): Record<string, string> {
      const ch = this.cell * SQRT3;
      const w = Math.max(this.labelW, this.cell * 2);
      return {
        width: `${w}px`,
        transform: `translate(${s.x - w / 2}px, ${s.up ? `calc(${s.y + ch / 2}px - 100%)` : `${s.y - ch / 2}px`})`,
      };
    },
    popover(p: Point): Record<string, string> {
      const w = Math.min(240, this.width - 24);
      const x = Math.min(Math.max(12, p.x - w / 2), this.width - w - 12);
      const below = p.y < this.height / 2;
      const off = this.cell;
      return { width: `${w}px`, transform: `translate(${x}px, ${below ? p.y + off : p.y - off}px) translateY(${below ? "0" : "-100%"})` };
    },
  },
});
</script>

<style scoped>
.hexes {
  position: relative;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  --ink: var(--pd-color-accent);
}
.comb,
.drawing {
  position: absolute;
  inset: 0;
}
.comb path {
  fill: none;
  stroke: var(--pd-color-border-subtle);
  stroke-width: 1;
}
button {
  font: inherit;
  color: inherit;
  -webkit-tap-highlight-color: transparent;
}

/* ---------- Path cells ---------- */
.path {
  transition: opacity var(--pd-motion-short);
}
.path.dim {
  opacity: 0.35;
}
.cell {
  fill: transparent;
  stroke: var(--pd-color-border);
  stroke-width: 1.5;
}
.path.chosen .cell {
  stroke: var(--pd-color-border-strong);
}
.path.wait .cell {
  stroke-dasharray: 3 3;
}
.cell.relay {
  stroke: var(--pd-color-border-strong);
  stroke-width: 3;
  fill: var(--pd-color-surface-sunken);
}
.cell.lit {
  fill: var(--ink);
  stroke: var(--ink);
}
.p-danger .cell.lit {
  fill: var(--pd-color-danger);
  stroke: var(--pd-color-danger);
}
.p-done .cell.lit {
  fill: var(--pd-color-success);
  stroke: var(--pd-color-success);
  animation: settle 900ms steps(1, end) forwards;
}
@keyframes settle {
  60% {
    fill: var(--pd-color-success);
  }
  100% {
    fill: transparent;
    stroke: var(--pd-color-border);
  }
}
.path.sweep .cell {
  animation: sweep 200ms steps(1, end) calc(var(--i) * 90ms) 1 backwards;
}
@keyframes sweep {
  0% {
    fill: var(--ink);
    stroke: var(--ink);
  }
  100% {
    fill: transparent;
  }
}

/* ---------- You ---------- */
.petal {
  fill: var(--pd-color-surface);
  stroke: var(--pd-color-border-strong);
  stroke-width: 1.5;
}
.petal.core {
  stroke-width: 3;
}
.flower.on .petal {
  fill: var(--pd-color-surface-inverse);
  stroke: var(--pd-color-surface-inverse);
}
.flower.pulse .petal {
  animation: blink 400ms steps(2, jump-none) 1;
}
@keyframes blink {
  50% {
    stroke: var(--pd-color-text);
    stroke-width: 4;
  }
}

/* ---------- Devices ---------- */
.dev-cell {
  fill: var(--pd-color-surface);
  stroke: var(--pd-color-border-strong);
  stroke-width: 2;
  transition: opacity var(--pd-motion-short);
}
.dev.on .dev-cell {
  fill: var(--pd-color-surface-inverse);
  stroke: var(--pd-color-surface-inverse);
}
.dev.dim .dev-cell {
  opacity: 0.5;
}
.dev.wait .dev-cell {
  stroke-dasharray: 4 3;
}
.dev.bad .dev-cell,
.dev.tone-warn .dev-cell {
  stroke: var(--pd-color-danger);
}
.dev.tone-accent .dev-cell {
  stroke: var(--ink);
  stroke-width: 3;
}
.dev.gone .dev-cell {
  stroke-dasharray: 1 3;
  fill: transparent;
  animation: fade 300ms steps(3, end) 2.1s forwards;
}
.dev.flash .dev-cell,
.dev.fresh .dev-cell {
  animation: inverse 480ms steps(2, jump-none) 1;
}
@keyframes inverse {
  50% {
    fill: var(--pd-color-surface-inverse);
  }
}

/* ---------- Relay, marker ---------- */
.relay {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 2;
  display: grid;
  place-items: center;
  border: 0;
  padding: 0;
  background: none;
  cursor: pointer;
  clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%);
}
.relay::before {
  content: "";
  position: absolute;
  inset: -6px;
}
.relay.lit {
  color: var(--pd-color-on-accent);
}
.relay.dim {
  opacity: 0.45;
}
.relay[aria-expanded="true"] {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.relay:focus-visible {
  outline: none;
  background: var(--pd-color-focus);
}
.marker {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 3;
  display: grid;
  place-items: center;
  border: 0;
  padding: 0;
  background: none;
  color: var(--pd-color-on-accent);
  cursor: pointer;
}
.marker.st-failed {
  color: var(--pd-color-on-danger);
}
.marker.off,
.marker.off.st-failed {
  color: var(--pd-color-text);
  background: var(--pd-color-surface);
  outline: 1.5px solid var(--pd-color-border-strong);
  outline-offset: -1.5px;
}
.marker.off.st-waiting {
  outline-style: dashed;
}
.marker.st-waiting {
  color: var(--pd-color-text);
  outline: 1.5px dashed var(--pd-color-text);
  outline-offset: -1.5px;
}
.marker.st-landing {
  animation: fade 900ms steps(1, end) forwards;
}
.count {
  position: absolute;
  left: 15px;
  top: -10px;
  padding: 0 3px;
  font-size: 10px;
  font-weight: 700;
  line-height: 13px;
  font-variant-numeric: tabular-nums;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}

/* ---------- Buttons over the drawing ---------- */
.seats {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.centre,
.seat {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: auto;
  border: 0;
  padding: 0;
  background: none;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.centre {
  justify-content: center;
  gap: 2px;
  clip-path: polygon(20% 0, 80% 0, 100% 50%, 80% 100%, 20% 100%, 0 50%);
}
.centre.on {
  color: var(--pd-color-on-inverse);
}
.centre:focus-visible {
  outline: 3px solid var(--pd-color-focus);
  outline-offset: -3px;
}
.you,
.to {
  padding: 0 3px;
  background: var(--pd-color-surface);
}
.centre.on .you,
.centre.on .to {
  background: var(--pd-color-surface-inverse);
}
.you {
  font-weight: 800;
  font-size: 15px;
  letter-spacing: 0.1em;
}
.dense .you {
  font-size: 11px;
  letter-spacing: 0.04em;
}
.to {
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}
.seat.up {
  flex-direction: column-reverse;
}
.seat .icon {
  display: grid;
  place-items: center;
  min-height: 0;
}
.seat.on .icon {
  color: var(--pd-color-on-inverse);
}
.seat.dim,
.seat.gone {
  opacity: 0.55;
}
.seat.gone {
  cursor: default;
  animation: fade 300ms steps(3, end) 2.1s forwards;
}
.seat:focus-visible {
  outline: 3px solid var(--pd-color-focus);
  outline-offset: 2px;
}
.label {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 2px 4px;
  background: var(--pd-color-bg);
}
.seat.on .label {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.name {
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
}
.dense .name {
  font-size: 10.5px;
}
.state {
  font-size: 10px;
  letter-spacing: 0.03em;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  color: var(--pd-color-text-secondary);
}
.seat.on .state {
  color: inherit;
}
.seat.tone-accent .state {
  color: inherit;
  font-weight: 700;
}
.seat.tone-ok .state {
  color: var(--pd-color-success);
  font-weight: 700;
}
.seat.tone-warn .state {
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
  border: 1.5px solid var(--pd-color-border-strong);
  background: none;
  padding: 2px 10px;
  font-weight: 700;
  cursor: pointer;
}

.offline .drawing,
.offline .seats,
.offline .relay,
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
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 6px 12px;
  border: 1.5px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface);
  font-size: 12px;
  color: var(--pd-color-text-secondary);
}
.you-chip polygon {
  fill: var(--pd-color-text);
}
.you-chip b {
  color: var(--pd-color-text);
}
.panel {
  border: 1.5px solid var(--pd-color-border);
  background: var(--pd-color-bg);
  padding: 6px 12px;
}
.panel :deep(.pairing) {
  margin: 0;
}

@keyframes fade {
  to {
    opacity: 0;
  }
}

.reduced .path.sweep .cell,
.reduced .flower.pulse .petal,
.reduced .dev.flash .dev-cell,
.reduced .dev.fresh .dev-cell {
  animation: none;
}
@media (prefers-reduced-motion: reduce) {
  .path.sweep .cell,
  .flower.pulse .petal,
  .dev.flash .dev-cell,
  .dev.fresh .dev-cell {
    animation: none;
  }
}
</style>
