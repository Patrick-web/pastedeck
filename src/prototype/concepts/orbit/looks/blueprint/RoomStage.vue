<template>
  <div class="bp" :class="{ dense, offline: !!room.banner, reduced }" :style="{ width: `${width}px`, height: `${height}px` }">
    <!-- Empty room: an empty sheet, you, and the pairing code -->
    <div v-if="alone" class="alone">
      <p class="you-tag"><span class="you-box">YOU</span>You're here as <b>{{ room.me.name }}</b></p>
      <PPairing :code="room.code" small />
    </div>

    <div v-else class="sheet">
      <svg class="ink" :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
        <!-- Sheet border -->
        <rect class="frame" :x="frame.x0" :y="frame.y0" :width="frame.x1 - frame.x0" :height="frame.y1 - frame.y0" />

        <!-- Lines: dashed when idle, each step goes solid as bytes move -->
        <g v-for="l in links" :key="l.id" class="link" :class="[`a-${l.activity}`, { dim: l.dim, chosen: l.chosen }]">
          <polyline v-if="l.pending" class="pending" :points="pts(l.path)" />
          <template v-else>
            <polyline v-for="(s, i) in l.steps" :key="i" class="step" :class="{ lit: l.lit[i] }" :points="pts(l.lit[i] ? s.full : s.dash)" />
          </template>
        </g>

        <!-- Callout leaders: a short line with a tick at the label -->
        <g class="leaders">
          <template v-for="s in seats" :key="`ld-${s.id}`">
            <line :x1="s.x" :y1="s.leader.y0" :x2="s.x" :y2="s.leader.y1" />
            <line :x1="s.x - 4" :y1="s.leader.y1" :x2="s.x + 4" :y2="s.leader.y1" />
          </template>
        </g>
      </svg>

      <!-- Relay junction boxes, on the line -->
      <button v-for="l in relays" :key="`r-${l.id}`" type="button" class="relay" :class="{ dim: l.dim, open: relayInfo === l.id }"
        :style="place(l.relay.x, l.relay.y)" :aria-expanded="relayInfo === l.id" :aria-label="`${l.name} is relayed. What does that mean?`"
        @click.stop="toggleRelay(l.id)">{{ dense ? "RLY" : "RELAY" }}</button>

      <!-- What's on the line: sits at the last solid step; tap to find it in the timeline -->
      <div v-for="m in markers" :key="m.key" class="marker" :class="[`m-${m.dir}`, `a-${m.activity}`]" :style="place(m.x, m.y)"
        aria-hidden="true" @click.stop="m.pasteId && $emit('focus', m.pasteId)">
        <PIcon :name="m.icon" :size="dense ? 10 : 12" />
        <span v-if="m.count > 1" class="times">×{{ m.count }}</span>
      </div>

      <!-- The real controls -->
      <div class="seats" role="radiogroup" aria-label="Send to">
        <button type="button" role="radio" class="you" :class="{ on: everyone }" :aria-checked="everyone"
          :aria-label="`Everyone: send to all ${room.devices.length} devices. This is you, ${room.me.name}.`"
          :style="box(centre.x, centre.y, size.cw, size.ch)" @click="pick('everyone')">
          <span class="you-word">YOU</span>
          <span class="you-to">→ {{ everyone ? "ALL" : short(recipientName, dense ? 8 : 12).toUpperCase() }}</span>
        </button>

        <button v-for="s in seats" :key="s.id" type="button" role="radio" class="dev"
          :class="[`a-${s.activity}`, { on: s.chosen, dim: s.dim, gone: s.gone, fresh: fresh[s.id], flash: flash[s.id] }]"
          :aria-checked="s.chosen" :aria-label="s.aria" :aria-hidden="s.gone" :tabindex="s.gone ? -1 : undefined"
          :style="box(s.x, s.y, size.nw, size.nh)" @click="!s.gone && pick(s.id)">
          <PIcon :name="s.activity === 'cant' ? 'x' : s.device.kind" :size="dense ? 14 : 18" />
          <span class="callout" :class="s.up ? 'up' : 'down'" :style="{ width: `${size.col}px` }">
            <span class="c-name">{{ short(s.device.name, nameMax).toUpperCase() }}</span>
            <span class="c-state" :class="s.tone">{{ s.word }}</span>
          </span>
        </button>
      </div>

      <!-- Title block: the sheet's label -->
      <div class="title-block" aria-hidden="true" :style="{ right: `${width - frame.x1}px`, bottom: `${height - frame.y1}px` }">
        <span class="tb-k">ROOM</span><span class="tb-v">{{ room.code }}</span>
        <span class="tb-k">DEV</span><span class="tb-v">{{ room.devices.length + 1 }}</span>
      </div>

      <div v-if="relayView && relayAt" class="relay-info" role="dialog" aria-label="Relayed connection" :style="popover(relayAt)" @click.stop>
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
import { at, clip, compass, length, rectAround, route, slice, steps, toPoints, type Pt, type Rect } from "./layout";

interface Seat extends DeviceView, Pt {
  up: boolean;
  leader: { y0: number; y1: number };
}

interface Step {
  full: Pt[];
  dash: Pt[];
}

interface Link {
  id: string;
  name: string;
  activity: Activity;
  dim: boolean;
  chosen: boolean;
  pending: boolean;
  path: Pt[];
  steps: Step[];
  lit: boolean[];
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

export default defineComponent({
  components: { PIcon, PPairing },
  extends: RoomBase,
  computed: {
    size() {
      return this.dense
        ? { pad: 8, nw: 44, nh: 30, cw: 72, ch: 40, col: 108, label: 26, leader: 8, step: 8, tb: 20 }
        : { pad: 16, nw: 60, nh: 40, cw: 104, ch: 56, col: 150, label: 30, leader: 12, step: 11, tb: 26 };
    },
    nameMax(): number {
      return Math.floor(this.size.col / 7);
    },
    frame(): Rect {
      const g = this.size.pad / 2;
      return { x0: g, y0: g, x1: this.width - g, y1: this.height - g };
    },
    grid() {
      const z = this.size;
      const n = this.views.length;
      const y0 = z.pad;
      const y1 = this.height - z.pad - z.tb;
      const callout = z.leader + z.label;
      const rows = n >= 3;
      const top = y0 + callout + z.nh / 2;
      const bottom = y1 - z.nh / 2 - callout;
      const mid = rows ? (top + bottom) / 2 : (y0 + y1 - callout) / 2;
      const left = z.pad + z.col / 2;
      const right = this.width - z.pad - z.col / 2;
      return { xs: [left, this.width / 2, right], ys: [top, mid, bottom], cx: this.width / 2, cy: mid };
    },
    centre(): Pt {
      return { x: this.grid.cx, y: this.grid.cy };
    },
    seats(): Seat[] {
      const cells = compass(this.views.length);
      const z = this.size;
      return this.views.map((v, i): Seat => {
        const [col, row] = cells[i] ?? [1, 0];
        const x = this.grid.xs[col + 1]!;
        const y = this.grid.ys[row + 1]!;
        const up = row === -1;
        const edge = up ? y - z.nh / 2 : y + z.nh / 2;
        const leader = { y0: edge, y1: up ? edge - z.leader : edge + z.leader };
        return { ...v, x, y, up, leader };
      });
    },
    links(): Link[] {
      const z = this.size;
      const from = rectAround(this.centre, z.cw, z.ch, 3);
      return this.seats.flatMap((s): Link[] => {
        if (s.gone || s.activity === "cant") return [];
        const path = clip(route(this.centre, s), from, rectAround(s, z.nw, z.nh, 3));
        const all = steps(path, z.step).map((full): Step => {
          const len = length(full);
          return { full, dash: slice(full, 0, len * 0.55) };
        });
        const n = all.length;
        const done = s.activity === "sent" || s.activity === "landing" ? n : Math.floor(s.progress * n);
        const lit = all.map((_, i) => (s.dir === "out" ? i < done : i >= n - done));
        const total = length(path);
        return [{
          id: s.id, name: s.device.name, activity: s.activity, dim: s.dim, chosen: s.chosen, path, steps: all, lit,
          pending: s.activity === "connecting", relay: s.relayed && s.linked ? at(path, total / 2) : null,
        }];
      });
    },
    relays(): Array<Link & { relay: Pt }> {
      return this.links.filter((l): l is Link & { relay: Pt } => l.relay !== null);
    },
    relayAt(): Pt | null {
      return this.relays.find((l) => l.id === this.relayInfo)?.relay ?? null;
    },
    markers(): Marker[] {
      return this.links.flatMap((l): Marker[] => {
        const s = this.seats.find((x) => x.id === l.id);
        if (!s || !s.icon || l.pending || s.activity === "landing") return [];
        const total = length(l.path);
        const done = l.lit.filter(Boolean).length / Math.max(1, l.steps.length);
        const p = at(l.path, s.dir === "out" ? done * total : (1 - done) * total);
        return [{ key: `${s.id}-${s.pasteId ?? ""}`, dir: s.dir, activity: s.activity, icon: s.icon, pasteId: s.pasteId, count: s.count, ...p }];
      });
    },
  },
  methods: {
    pts: toPoints,
    place(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x}px, ${y}px)` };
    },
    box(x: number, y: number, w: number, h: number): Record<string, string> {
      return { width: `${w}px`, height: `${h}px`, transform: `translate(${x - w / 2}px, ${y - h / 2}px)` };
    },
    popover(p: Pt): Record<string, string> {
      const w = Math.min(240, this.width - 24);
      const x = Math.min(Math.max(12, p.x - w / 2), this.width - w - 12);
      const below = p.y < this.height / 2;
      return { width: `${w}px`, transform: `translate(${x}px, ${below ? p.y + 16 : p.y - 16}px) translateY(${below ? "0" : "-100%"})` };
    },
  },
});
</script>

<style scoped>
.bp {
  position: relative;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  --ink: var(--pd-color-text);
  --faint: var(--pd-color-border);
  --minor: var(--pd-color-border-subtle);
  --major: var(--pd-color-border);
  /* Grid paper: fine lines every 10 px, a heavier line every 50 px. */
  background-image:
    linear-gradient(var(--major) 1px, transparent 1px),
    linear-gradient(90deg, var(--major) 1px, transparent 1px),
    linear-gradient(var(--minor) 1px, transparent 1px),
    linear-gradient(90deg, var(--minor) 1px, transparent 1px);
  background-size: 50px 50px, 50px 50px, 10px 10px, 10px 10px;
  background-position: -1px -1px;
}
.sheet,
.alone {
  position: absolute;
  inset: 0;
}
.sheet > * {
  position: absolute;
  left: 0;
  top: 0;
}
.ink {
  overflow: visible;
}
button {
  font: inherit;
  color: inherit;
}

/* ---------- Ink ---------- */
.frame {
  fill: none;
  stroke: var(--ink);
  stroke-width: 1.5;
}
polyline {
  fill: none;
  stroke-linecap: butt;
  stroke-linejoin: miter;
}
.step {
  stroke: var(--faint);
  stroke-width: 1.25;
}
.step.lit {
  stroke: var(--pd-color-text);
  stroke-width: 3;
}
.link.chosen .step:not(.lit) {
  stroke: var(--ink);
  stroke-width: 1.75;
}
.link.a-failed .step.lit {
  stroke: var(--pd-color-danger);
}
.link.a-landing .step.lit {
  stroke: var(--pd-color-success);
}
.pending {
  stroke: var(--faint);
  stroke-width: 1.25;
  stroke-dasharray: 1 5;
}
.link.dim {
  opacity: 0.4;
}
.leaders line {
  stroke: var(--faint);
  stroke-width: 1;
}

/* ---------- Relay junction box ---------- */
.relay {
  z-index: 2;
  translate: -50% -50%;
  padding: 1px 5px;
  border: 1.5px solid var(--ink);
  background: var(--pd-color-bg);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  line-height: 14px;
  cursor: pointer;
}
.relay::before {
  content: "";
  position: absolute;
  inset: -14px -8px;
}
.relay.open {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.relay.dim {
  opacity: 0.5;
}
.relay:focus-visible {
  outline: 2px solid var(--pd-color-focus);
  outline-offset: 2px;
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
  border: 1px solid var(--ink);
  background: none;
  padding: 2px 10px;
  font-weight: 700;
  cursor: pointer;
}

/* ---------- Marker on the line ---------- */
.marker {
  z-index: 3;
  width: 20px;
  height: 20px;
  margin: -10px 0 0 -10px;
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
  border: 1.5px solid var(--ink);
}
.marker.a-failed {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
.times {
  position: absolute;
  left: 100%;
  top: -12px;
  margin-left: 2px;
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
  border: 1.5px solid var(--ink);
  background: var(--pd-color-bg);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.dev::before,
.you::before {
  /* 44 px targets even for the small dense boxes. */
  content: "";
  position: absolute;
  inset: -7px;
}
.you {
  z-index: 2;
  border-width: 2px;
}
.you-word {
  font-weight: 800;
  font-size: 15px;
  letter-spacing: 0.12em;
  line-height: 1.1;
}
.dense .you-word {
  font-size: 12px;
}
.you-to {
  font-size: 10px;
  letter-spacing: 0.04em;
  white-space: nowrap;
}
.you.on,
.dev.on {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.you:focus-visible,
.dev:focus-visible {
  outline: 2px solid var(--pd-color-focus);
  outline-offset: 3px;
}
.dev.dim {
  opacity: 0.5;
}
.dev.a-connecting,
.dev.a-cant,
.dev.gone {
  border-style: dashed;
}
.dev.a-cant {
  border-color: var(--pd-color-danger);
  color: var(--pd-color-danger);
}
.dev.a-failed {
  border-color: var(--pd-color-danger);
}
.dev.gone {
  cursor: default;
  animation: fade-out var(--pd-motion-medium) linear 2.1s forwards;
}
.dev.fresh {
  animation: blink-in var(--pd-motion-medium) steps(3, end);
}
.dev.flash {
  outline: 3px solid var(--ink);
  outline-offset: 2px;
}
.callout {
  position: absolute;
  left: 50%;
  translate: -50% 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 10.5px;
  line-height: 13px;
  letter-spacing: 0.05em;
  white-space: nowrap;
  color: var(--ink);
  pointer-events: none;
}
.dense .callout {
  font-size: 9.5px;
  line-height: 12px;
}
.callout.down {
  top: calc(100% + var(--leader, 12px) + 1px);
}
.dense .callout.down {
  top: calc(100% + 9px);
}
.callout.up {
  bottom: calc(100% + 13px);
}
.dense .callout.up {
  bottom: calc(100% + 9px);
}
.c-name {
  font-weight: 700;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.c-state {
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
}
.c-state.accent,
.c-state.ok {
  color: var(--ink);
  font-weight: 700;
}
.c-state.warn {
  color: var(--pd-color-danger);
  font-weight: 700;
}

/* ---------- Title block ---------- */
.title-block {
  left: auto !important;
  top: auto !important;
  display: grid;
  grid-template-columns: auto auto auto auto;
  border-top: 1.5px solid var(--ink);
  border-left: 1.5px solid var(--ink);
  background: var(--pd-color-bg);
  font-size: 10px;
  line-height: 1;
  letter-spacing: 0.05em;
}
.title-block > span {
  padding: 4px 6px;
  border-right: 1px solid var(--ink);
}
.title-block > span:last-child {
  border-right: 0;
}
.tb-k {
  color: var(--pd-color-text-secondary);
}
.tb-v {
  font-weight: 700;
}
.dense .title-block {
  font-size: 9px;
}
.dense .title-block > span {
  padding: 3px 5px;
}

.offline .sheet {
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
  border: 1.5px solid var(--ink);
  background: var(--pd-color-bg);
  font-size: 12px;
}
.you-box {
  padding: 4px 8px;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font-weight: 800;
  letter-spacing: 0.1em;
}
.alone :deep(.pairing) {
  margin: 0;
  padding-top: 8px;
  padding-bottom: 8px;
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
  .dev.gone {
    animation-duration: 1ms;
  }
}
</style>
