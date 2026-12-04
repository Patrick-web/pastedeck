<template>
  <div class="dm" :class="{ dense, offline: !!room.banner, reduced }" :style="{ width: `${width}px`, height: `${height}px`, '--c': `${c}px` }">
    <!-- Empty room: a dark board, you, and the pairing code -->
    <div v-if="alone" class="alone">
      <p class="you-tag"><span class="you-box">YOU</span>You're here as <b>{{ room.me.name }}</b></p>
      <PPairing :code="room.code" small />
    </div>

    <div v-else class="board">
      <svg class="px" :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
        <!-- Lines: pixel staircases; pixels switch on one by one as bytes move -->
        <g v-for="l in links" :key="l.id" class="link" :class="[`a-${l.activity}`, { dim: l.dim, chosen: l.chosen }]">
          <rect v-for="(p, i) in l.cells" :key="i" :class="p.on ? 'on' : 'off'" v-bind="cell(p)" />
        </g>
        <!-- Relay junctions: a hollow 3 × 3 -->
        <g v-for="l in relays" :key="`rj-${l.id}`" class="junction" :class="{ dim: l.dim, open: relayInfo === l.id }">
          <rect v-for="(p, i) in ring(l.relay.x - 1, l.relay.y - 1, 3, 3)" :key="i" v-bind="cell(p)" />
        </g>
        <!-- Blocks: you and each device -->
        <g v-for="b in blocks" :key="b.id" class="block" :class="b.cls">
          <rect v-for="(p, i) in b.cells" :key="i" v-bind="cell(p)" />
        </g>
      </svg>

      <button v-for="l in relays" :key="`r-${l.id}`" type="button" class="relay" :class="{ dim: l.dim }"
        :style="place((l.relay.x + 0.5) * c, (l.relay.y + 0.5) * c)" :aria-expanded="relayInfo === l.id"
        :aria-label="`${l.name} is relayed. What does that mean?`" @click.stop="toggleRelay(l.id)">
        <span v-if="!dense" class="relay-word">RELAY</span>
      </button>

      <div v-for="m in markers" :key="m.key" class="marker" :class="[`m-${m.dir}`, `a-${m.activity}`]" :style="place(m.x, m.y)"
        aria-hidden="true" @click.stop="m.pasteId && $emit('focus', m.pasteId)">
        <PIcon :name="m.icon" :size="dense ? 10 : 12" />
        <span v-if="m.count > 1" class="times">×{{ m.count }}</span>
      </div>

      <div class="seats" role="radiogroup" aria-label="Send to">
        <button type="button" role="radio" class="you" :class="{ on: everyone }" :aria-checked="everyone"
          :aria-label="`Everyone: send to all ${room.devices.length} devices. This is you, ${room.me.name}.`"
          :style="rectStyle(you)" @click="pick('everyone')">
          <span class="you-word">YOU</span>
          <span class="you-to">→ {{ everyone ? "ALL" : short(recipientName, dense ? 7 : 10).toUpperCase() }}</span>
        </button>

        <button v-for="s in seats" :key="s.id" type="button" role="radio" class="dev"
          :class="[`a-${s.activity}`, { on: s.chosen, dim: s.dim, gone: s.gone, fresh: fresh[s.id], flash: flash[s.id] }]"
          :aria-checked="s.chosen" :aria-label="s.aria" :aria-hidden="s.gone" :tabindex="s.gone ? -1 : undefined"
          :style="rectStyle(s.rect)" @click="!s.gone && pick(s.id)">
          <PIcon :name="s.activity === 'cant' ? 'x' : s.device.kind" :size="dense ? 13 : 16" />
          <span class="label" :class="s.up ? 'up' : 'down'" :style="{ width: `${size.col}px` }">
            <span class="l-name">{{ short(s.device.name, nameMax).toUpperCase() }}</span>
            <span class="l-state" :class="s.tone">{{ s.word }}</span>
          </span>
        </button>
      </div>

      <div v-if="relayAt" class="relay-info" role="dialog" aria-label="Relayed connection" :style="popover(relayAt)" @click.stop>
        <p>No direct route on this network; a relay passes it on, still end-to-end encrypted.</p>
        <button type="button" class="ok-btn" @click="relayInfo = null">OK</button>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import PIcon from "../../../../parts/PIcon.vue";
import PPairing from "../../../../parts/PPairing.vue";
import type { IconName } from "../../../../parts/icons";
import RoomBase, { type Activity, type DeviceView } from "./roomBase";
import { compass, inside, rasterize, route, type Pt, type Rect } from "./layout";

interface Seat extends DeviceView {
  /** Block, in cells (inclusive). */
  rect: Rect;
  centre: Pt;
  up: boolean;
}

interface Link {
  id: string;
  name: string;
  activity: Activity;
  dim: boolean;
  chosen: boolean;
  cells: Array<Pt & { on: boolean }>;
  head: Pt | null;
  relay: Pt | null;
}

interface Marker extends Pt {
  key: string;
  dir: "out" | "in";
  activity: Activity;
  icon: IconName;
  pasteId: string | null;
  count: number;
}

const grow = (r: Rect, n: number): Rect => ({ x0: r.x0 - n, y0: r.y0 - n, x1: r.x1 + n, y1: r.y1 + n });

export default defineComponent({
  components: { PIcon, PPairing },
  extends: RoomBase,
  computed: {
    c(): number {
      return this.dense ? 6 : 8;
    },
    size() {
      return this.dense
        ? { pad: 6, yw: 12, yh: 7, dw: 7, dh: 5, col: 104, label: 26, gap: 6 }
        : { pad: 14, yw: 13, yh: 8, dw: 8, dh: 6, col: 150, label: 30, gap: 8 };
    },
    nameMax(): number {
      return Math.floor(this.size.col / 7);
    },
    /** Block centres in px, on a 3 × 3 grid. */
    grid() {
      const z = this.size;
      const c = this.c;
      const n = this.views.length;
      const dh = z.dh * c;
      const callout = z.gap + z.label;
      const y0 = z.pad;
      const y1 = this.height - z.pad;
      const top = y0 + callout + dh / 2;
      const bottom = y1 - dh / 2 - callout;
      const mid = n >= 3 ? (top + bottom) / 2 : (y0 + y1 - callout) / 2;
      return { xs: [z.pad + z.col / 2, this.width / 2, this.width - z.pad - z.col / 2], ys: [top, mid, bottom] };
    },
    you(): Rect {
      return this.block(this.width / 2, this.grid.ys[1]!, this.size.yw, this.size.yh);
    },
    youCentre(): Pt {
      return { x: Math.round((this.you.x0 + this.you.x1) / 2), y: Math.round((this.you.y0 + this.you.y1) / 2) };
    },
    seats(): Seat[] {
      const cells = compass(this.views.length);
      return this.views.map((v, i): Seat => {
        const [col, row] = cells[i] ?? [1, 0];
        const rect = this.block(this.grid.xs[col + 1]!, this.grid.ys[row + 1]!, this.size.dw, this.size.dh);
        const centre = { x: Math.round((rect.x0 + rect.x1) / 2), y: Math.round((rect.y0 + rect.y1) / 2) };
        return { ...v, rect, centre, up: row === -1 };
      });
    },
    links(): Link[] {
      const from = grow(this.you, 1);
      return this.seats.flatMap((s): Link[] => {
        if (s.gone || s.activity === "cant") return [];
        const to = grow(s.rect, 1);
        let path = rasterize(route(this.youCentre, s.centre)).filter((p) => !inside(p, from) && !inside(p, to));
        let relay: Pt | null = null;
        if (s.relayed && s.linked && path.length >= 5) {
          relay = path[Math.floor(path.length / 2)]!;
          const box = grow({ x0: relay.x, y0: relay.y, x1: relay.x, y1: relay.y }, 1);
          path = path.filter((p) => !inside(p, box));
        }
        if (s.activity === "connecting") path = path.filter((_, i) => i % 2 === 0);
        const n = path.length;
        const done = s.activity === "sent" || s.activity === "landing" ? n : s.activity === "connecting" ? 0 : Math.floor(s.progress * n);
        const cells = path.map((p, i) => ({ ...p, on: s.dir === "out" ? i < done : i >= n - done }));
        const head = done > 0 ? path[s.dir === "out" ? done - 1 : n - done] ?? null : path[s.dir === "out" ? 0 : n - 1] ?? null;
        return [{ id: s.id, name: s.device.name, activity: s.activity, dim: s.dim, chosen: s.chosen, cells, head, relay }];
      });
    },
    relays(): Array<Link & { relay: Pt }> {
      return this.links.filter((l): l is Link & { relay: Pt } => l.relay !== null);
    },
    relayAt(): Pt | null {
      const r = this.relays.find((l) => l.id === this.relayInfo)?.relay;
      return r ? { x: (r.x + 0.5) * this.c, y: (r.y + 0.5) * this.c } : null;
    },
    blocks(): Array<{ id: string; cls: Record<string, boolean>; cells: Pt[] }> {
      const solid = (r: Rect) => this.fill(r);
      const outline = (r: Rect) => this.ring(r.x0, r.y0, r.x1 - r.x0 + 1, r.y1 - r.y0 + 1);
      type Block = { id: string; cls: Record<string, boolean>; cells: Pt[] };
      const list: Block[] = [{ id: "you", cls: { you: true, on: this.everyone }, cells: this.everyone ? solid(this.you) : outline(this.you) }];
      for (const s of this.seats) {
        let cells = s.chosen ? solid(s.rect) : outline(s.rect);
        if (s.activity === "connecting" || s.activity === "cant" || s.gone) cells = cells.filter((p) => (p.x + p.y) % 2 === 0);
        list.push({ id: s.id, cls: { [`a-${s.activity}`]: true, on: s.chosen, dim: s.dim, gone: s.gone }, cells });
      }
      return list;
    },
    markers(): Marker[] {
      return this.links.flatMap((l): Marker[] => {
        const s = this.seats.find((x) => x.id === l.id);
        if (!s || !s.icon || !l.head || s.activity === "landing" || s.activity === "connecting") return [];
        // Beside the head pixel, never on top of the line.
        const c = this.c;
        return [{
          key: `${s.id}-${s.pasteId ?? ""}`, dir: s.dir, activity: s.activity, icon: s.icon, pasteId: s.pasteId, count: s.count,
          x: (l.head.x + 0.5) * c, y: (l.head.y + 0.5) * c - (this.dense ? 12 : 15),
        }];
      });
    },
  },
  methods: {
    block(x: number, y: number, w: number, h: number): Rect {
      const x0 = Math.round(x / this.c - w / 2);
      const y0 = Math.round(y / this.c - h / 2);
      return { x0, y0, x1: x0 + w - 1, y1: y0 + h - 1 };
    },
    fill(r: Rect): Pt[] {
      const out: Pt[] = [];
      for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) out.push({ x, y });
      return out;
    },
    ring(x0: number, y0: number, w: number, h: number): Pt[] {
      return this.fill({ x0, y0, x1: x0 + w - 1, y1: y0 + h - 1 }).filter((p) => p.x === x0 || p.y === y0 || p.x === x0 + w - 1 || p.y === y0 + h - 1);
    },
    cell(p: Pt) {
      return { x: p.x * this.c + 1, y: p.y * this.c + 1, width: this.c - 1, height: this.c - 1 };
    },
    rectStyle(r: Rect): Record<string, string> {
      const c = this.c;
      return { width: `${(r.x1 - r.x0 + 1) * c}px`, height: `${(r.y1 - r.y0 + 1) * c}px`, transform: `translate(${r.x0 * c}px, ${r.y0 * c}px)` };
    },
    place(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x}px, ${y}px)` };
    },
    popover(p: Pt): Record<string, string> {
      const w = Math.min(240, this.width - 24);
      const x = Math.min(Math.max(12, p.x - w / 2), this.width - w - 12);
      const below = p.y < this.height / 2;
      return { width: `${w}px`, transform: `translate(${x}px, ${below ? p.y + 18 : p.y - 18}px) translateY(${below ? "0" : "-100%"})` };
    },
  },
});
</script>

<style scoped>
.dm {
  position: relative;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  --ink: var(--pd-color-text);
  --unlit: color-mix(in oklab, var(--pd-color-border-subtle) 60%, transparent);
  --wire: var(--pd-color-border);
  /* The board: every cell an unlit pixel, 1 px apart. */
  background-color: var(--unlit);
  background-image: linear-gradient(90deg, var(--pd-color-bg) 1px, transparent 1px), linear-gradient(var(--pd-color-bg) 1px, transparent 1px);
  background-size: var(--c) var(--c);
}
.board,
.alone {
  position: absolute;
  inset: 0;
}
.board > * {
  position: absolute;
  left: 0;
  top: 0;
}
.px {
  overflow: visible;
}
button {
  font: inherit;
  color: inherit;
}

/* ---------- Pixels ---------- */
rect {
  shape-rendering: crispEdges;
}
.link .off {
  fill: var(--wire);
}
.link .on {
  fill: var(--pd-color-text);
}
.link.chosen .off {
  fill: var(--pd-color-border-strong);
}
.link.a-failed .on {
  fill: var(--pd-color-danger);
}
.link.a-landing .on {
  fill: var(--pd-color-success);
}
.link.dim,
.junction.dim,
.block.dim {
  opacity: 0.4;
}
.junction rect {
  fill: var(--ink);
}
.junction.open rect {
  fill: var(--pd-color-text);
}
.block rect {
  fill: var(--ink);
}
.block.on rect,
.block.you rect {
  fill: var(--pd-color-surface-inverse);
}
.block.a-cant rect,
.block.a-failed rect {
  fill: var(--pd-color-danger);
}
.block.gone {
  animation: fade-out var(--pd-motion-medium) steps(3, end) 2.1s forwards;
}

/* ---------- Relay hit area ---------- */
.relay {
  z-index: 2;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.relay-word {
  position: absolute;
  left: 50%;
  top: calc(50% + var(--c) * 1.5 + 2px);
  translate: -50% 0;
  padding: 0 3px;
  background: var(--pd-color-bg);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
}
.relay.dim {
  opacity: 0.5;
}
.relay:focus-visible {
  outline: 2px solid var(--pd-color-focus);
}
.relay-info {
  z-index: 6;
  padding: 10px 12px;
  border: 1.5px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-overlay);
  font-size: 12px;
  line-height: 1.4;
}
.relay-info p {
  margin: 0 0 6px;
}
.ok-btn {
  border: 0;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  padding: 2px 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  cursor: pointer;
}

/* ---------- Marker ---------- */
.marker {
  z-index: 3;
  width: 18px;
  height: 18px;
  margin: -9px 0 0 -9px;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  cursor: pointer;
}
.dense .marker {
  width: 16px;
  height: 16px;
  margin: -8px 0 0 -8px;
}
.marker.m-in,
.marker.a-waiting,
.marker.a-sent {
  background: var(--pd-color-bg);
  color: var(--ink);
  outline: 1.5px solid var(--ink);
  outline-offset: -1.5px;
}
.marker.a-failed {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
.times {
  position: absolute;
  left: 100%;
  top: -4px;
  margin-left: 2px;
  padding: 0 2px;
  background: var(--pd-color-bg);
  font-size: 10px;
  font-weight: 700;
}

/* ---------- Seats ---------- */
.seats {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.you,
.dev {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: auto;
  display: grid;
  place-items: center;
  align-content: center;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.you::before,
.dev::before {
  content: "";
  position: absolute;
  inset: -6px;
}
.you {
  z-index: 2;
}
.you-word {
  font-weight: 800;
  font-size: 14px;
  letter-spacing: 0.2em;
  line-height: 1.1;
  margin-right: -0.2em;
}
.dense .you-word {
  font-size: 12px;
}
.you-to {
  font-size: 10px;
  letter-spacing: 0.08em;
  white-space: nowrap;
}
.you.on,
.dev.on {
  color: var(--pd-color-on-inverse);
}
.you.on .you-word,
.you.on .you-to {
  background: var(--pd-color-surface-inverse);
}
.you:focus-visible,
.dev:focus-visible {
  outline: 2px solid var(--pd-color-focus);
  outline-offset: 2px;
}
.dev.dim {
  opacity: 0.5;
}
.dev.a-cant {
  color: var(--pd-color-danger);
}
.dev.gone {
  cursor: default;
  animation: fade-out var(--pd-motion-medium) steps(3, end) 2.1s forwards;
}
.dev.fresh {
  animation: blink-in var(--pd-motion-medium) steps(3, end);
}
.dev.flash {
  outline: 2px solid var(--ink);
  outline-offset: 3px;
}
.label {
  position: absolute;
  left: 50%;
  translate: -50% 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 10px;
  line-height: 13px;
  letter-spacing: 0.1em;
  white-space: nowrap;
  color: var(--ink);
  pointer-events: none;
}
.dense .label {
  font-size: 9px;
  line-height: 12px;
}
.label > span {
  padding: 0 3px;
  background: var(--pd-color-bg);
}
.label.down {
  top: calc(100% + 5px);
}
.label.up {
  bottom: calc(100% + 5px);
}
.l-name {
  font-weight: 700;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.l-state {
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.l-state.accent,
.l-state.ok {
  color: var(--ink);
  font-weight: 700;
}
.l-state.warn {
  color: var(--pd-color-danger);
  font-weight: 700;
}

.offline .board {
  opacity: 0.45;
}

/* ---------- Empty room ---------- */
.alone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.you-tag {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding-right: 10px;
  background: var(--pd-color-bg);
  outline: 2px solid var(--ink);
  outline-offset: -2px;
  font-size: 12px;
}
.you-box {
  padding: 4px 8px;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font-weight: 800;
  letter-spacing: 0.16em;
}
.alone :deep(.pairing) {
  margin: 0;
  padding-top: 8px;
  padding-bottom: 8px;
  background: var(--pd-color-bg);
}
.dense .alone :deep(.qr) {
  width: min(170px, 48vw);
}
.dense .alone :deep(.pairing) {
  gap: 10px;
}

@keyframes fade-out {
  to {
    opacity: 0;
  }
}
@keyframes blink-in {
  from {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dev.fresh {
    animation: none;
  }
  .dev.gone,
  .block.gone {
    animation-duration: 1ms;
  }
}
</style>
