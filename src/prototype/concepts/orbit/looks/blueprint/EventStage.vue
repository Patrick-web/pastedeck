<template>
  <div ref="root" class="bpe" :class="[`v-${variant}`, { reduced, expired, ended: event.phase === 'ended' }]" role="img" :aria-label="summary"
    :style="{ '--fs': `${plan.fs}px` }">
    <template v-if="box.w > 0">
      <svg class="ink" :width="box.w" :height="box.h" :viewBox="`0 0 ${box.w} ${box.h}`" aria-hidden="true">
        <!-- The hall's walls -->
        <rect class="wall" v-bind="rect(plan.hall)" />
        <!-- Locker room: its own walls, with a door where the route comes in -->
        <polyline v-for="(w, i) in plan.lockerWalls" :key="`w${i}`" class="wall" :points="pts(w)" />
        <rect class="dais" :class="{ hot: !!flight }" v-bind="rect(plan.stage)" />
        <!-- The route, stage to locker: dashes go solid one by one as the upload goes -->
        <polyline v-for="(s, i) in route" :key="`r${i}`" class="step" :class="{ lit: s.lit, bad: s.bad }" :points="pts(s.pts)" />
        <!-- Seats: one square per place, filled from the front as people join -->
        <rect v-for="(s, i) in plan.seats" :key="`s${i}`" class="seat" :class="{ on: i < filled }"
          :x="s.x" :y="s.y" :width="plan.seat" :height="plan.seat" />
      </svg>

      <div class="label stage-label" aria-hidden="true" :style="boxStyle(plan.stage)">
        <b>{{ centreLabel.toUpperCase() }}</b>
      </div>

      <div class="label locker" :class="{ flash: bump }" aria-hidden="true" :style="boxStyle(plan.lockerText)">
        <span class="l-head"><PIcon name="lock" :size="Math.round(plan.fs * 1.1)" /><b>LOCKER</b><b v-if="!expired && kept > 0" class="kept">{{ kept }}</b></span>
        <template v-if="expired"><span class="req">Deleted · nothing kept</span></template>
        <template v-else>
          <span class="req">Encrypted · kept until it’s deleted</span>
          <span v-if="event.files === 'live' && variant !== 'strip'" class="live">Files pass through live, not kept</span>
        </template>
      </div>

      <div v-if="variant === 'full' || variant === 'compact'" class="label count" aria-hidden="true" :style="{ transform: `translate(${plan.countAt.x}px, ${plan.countAt.y}px)` }">
        <Transition name="xf"><span :key="shownCount">{{ shownCount }}/{{ capacity }}</span></Transition>
      </div>

      <!-- The post on the route: it sits at the last solid dash -->
      <div v-if="flight" :key="flight.id" class="marker" :class="`st-${flight.state}`" aria-hidden="true" :style="place(flight.x, flight.y)">
        <PIcon :name="flight.icon" :size="variant === 'strip' ? 10 : 12" />
        <span v-if="flight.more > 0" class="more">+{{ flight.more }}</span>
      </div>

      <!-- Attendee: a new post steps out of the locker -->
      <div v-for="d in drops" :key="d.key" class="marker drop" aria-hidden="true" :style="place(d.x, d.y)">
        <PIcon name="text" :size="10" />
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../../../parts/PIcon.vue";
import type { IconName } from "../../../../parts/icons";
import { postTitle, type ProtoEvent } from "../../../../mock-event";
import type { ProtoPaste } from "../../../../mock";
import { kindIcon } from "../../OrbitStage.vue";
import { SecondThrottle } from "../../eventGeometry";
import { at, length, slice, steps, toPoints, type Pt, type Rect } from "./layout";

type Variant = "full" | "compact" | "strip" | "projector";

interface Plan {
  fs: number;
  hall: Rect;
  stage: Rect;
  lockerWalls: Pt[][];
  lockerText: Rect;
  route: Pt[];
  seats: Pt[];
  seat: number;
  countAt: Pt;
  door: Pt;
}

interface Drop {
  key: number;
  x: number;
  y: number;
}

/** Squares on a grid of pitch p, with an aisle down the middle; returns the pitch that fits n. */
function fitSeats(area: Rect, n: number, aisle: boolean): { pitch: number; cols: number; rows: number } {
  const w = area.x1 - area.x0;
  const h = area.y1 - area.y0;
  for (let p = Math.min(26, h); p >= 3; p -= 0.25) {
    const cols = Math.floor((w - (aisle ? p : 0)) / p);
    const rows = Math.floor(h / p);
    if (cols * rows >= n) return { pitch: p, cols, rows };
  }
  return { pitch: 3, cols: Math.floor(w / 3), rows: Math.floor(h / 3) };
}

/** Seat positions, front row first, middle of the row before its ends. */
function layoutSeats(area: Rect, n: number, front: "top" | "left"): { seats: Pt[]; seat: number } {
  const aisle = front === "top";
  const { pitch, cols, rows } = fitSeats(area, n, aisle);
  const size = Math.max(2, Math.round(pitch * 0.62));
  const usedW = cols * pitch + (aisle ? pitch : 0);
  const usedH = rows * pitch;
  const ox = area.x0 + (area.x1 - area.x0 - usedW) / 2;
  const oy = area.y0 + (front === "top" ? 0 : (area.y1 - area.y0 - usedH) / 2);
  const all: Array<Pt & { f: number; c: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = ox + c * pitch + (aisle && c >= cols / 2 ? pitch : 0) + (pitch - size) / 2;
      const y = oy + r * pitch + (pitch - size) / 2;
      const f = front === "top" ? r : c;
      const across = front === "top" ? Math.abs(c - (cols - 1) / 2) : Math.abs(r - (rows - 1) / 2);
      all.push({ x: Math.round(x), y: Math.round(y), f, c: across });
    }
  }
  all.sort((a, b) => a.f - b.f || a.c - b.c);
  return { seats: all.slice(0, n).map(({ x, y }) => ({ x, y })), seat: size };
}

export default defineComponent({
  components: { PIcon },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    variant: { type: String as PropType<Variant>, default: "full" },
    centreLabel: { type: String, default: "Host" },
    capacity: { type: Number, required: true },
    dropKey: { type: Number, default: 0 },
  },
  data() {
    return {
      box: { w: 0, h: 0 },
      count: this.event.attendees,
      shownCount: this.event.attendees,
      throttle: null as SecondThrottle | null,
      observer: null as ResizeObserver | null,
      settling: {} as Record<string, number>,
      failed: {} as Record<string, number>,
      bump: false,
      drops: [] as Drop[],
      reduced: false,
      timers: [] as Array<ReturnType<typeof setTimeout>>,
    };
  },
  computed: {
    expired(): boolean {
      return this.event.phase === "expired";
    },
    filled(): number {
      return this.expired ? 0 : Math.min(this.count, this.capacity);
    },
    plan(): Plan {
      const { w: W, h: H } = this.box;
      if (this.variant === "strip") return this.stripPlan(W, H);
      const proj = this.variant === "projector";
      const fs = proj ? Math.max(12, Math.round(H * 0.042)) : this.variant === "compact" ? 10.5 : 11.5;
      const pad = proj ? Math.round(H * 0.03) : 4;
      const hall = { x0: pad, y0: pad, x1: W - pad, y1: H - pad };
      const gap = Math.round(fs * 1.2);
      const fH = Math.min(H * 0.5, Math.max(Math.min(H * (this.variant === "compact" ? 0.45 : 0.36), W * 0.4), fs * 7.5));
      const lw = Math.min((W - 2 * pad) * 0.55, Math.max(W * 0.36, fs * 14));
      const locker = { x0: hall.x1 - lw, y0: hall.y0, x1: hall.x1, y1: hall.y0 + fH };
      const sh = Math.max(fs * 3, fH * 0.5);
      const cy = hall.y0 + fH / 2;
      const sw = Math.min(W * 0.24, locker.x0 - hall.x0 - gap * 4);
      const stage = { x0: hall.x0 + gap, y0: cy - sh / 2, x1: hall.x0 + gap + sw, y1: cy + sh / 2 };
      const doorHalf = fs;
      const route = [{ x: stage.x1, y: cy }, { x: locker.x0, y: cy }];
      const area = { x0: hall.x0 + gap, y0: locker.y1 + gap, x1: hall.x1 - gap, y1: hall.y1 - gap - fs };
      const { seats, seat } = layoutSeats(area, this.capacity, "top");
      return {
        fs, hall, stage, route, seats, seat,
        // Two runs of wall with a door between them, where the route comes in.
        lockerWalls: [
          [{ x: locker.x0, y: hall.y0 }, { x: locker.x0, y: cy - doorHalf }],
          [{ x: locker.x0, y: cy + doorHalf }, { x: locker.x0, y: locker.y1 }, { x: locker.x1, y: locker.y1 }],
        ],
        lockerText: { x0: locker.x0 + fs * 0.7, y0: locker.y0 + fs * 0.5, x1: locker.x1 - fs * 0.5, y1: locker.y1 - fs * 0.5 },
        countAt: { x: hall.x0 + gap, y: hall.y1 - fs * 0.9 },
        door: { x: locker.x0 + lw / 2, y: locker.y1 },
      };
    },
    route(): Array<{ pts: Pt[]; lit: boolean; bad: boolean }> {
      const path = this.plan.route;
      const all = steps(path, this.variant === "projector" ? this.plan.fs : 9).map((full) => ({ full, dash: slice(full, 0, length(full) * 0.55) }));
      const f = this.flight;
      const done = !f ? 0 : f.state === "settle" ? all.length : Math.floor(f.t * all.length);
      return all.map((s, i) => ({ pts: i < done ? s.full : s.dash, lit: i < done, bad: f?.state === "failed" && i < done }));
    },
    kept(): number {
      return this.event.posts.filter((p) => p.post?.state === "posted" && !(this.event.files === "live" && p.files?.length)).length;
    },
    states(): Record<string, string> {
      const out: Record<string, string> = {};
      for (const p of this.event.posts) out[p.id] = p.post?.state ?? "posted";
      return out;
    },
    flight(): (Pt & { id: string; state: "moving" | "settle" | "failed"; t: number; icon: IconName; more: number }) | null {
      const posting = this.event.posts.filter((p) => p.post?.state === "posting");
      const path = this.plan.route;
      const total = length(path);
      const make = (p: ProtoPaste, state: "moving" | "settle" | "failed", t: number) => {
        const n = Math.max(3, Math.round(total / (this.variant === "projector" ? this.plan.fs : 9)));
        const stepT = state === "settle" ? 1 : Math.floor(t * n) / n;
        return { id: p.id, state, t, ...at(path, stepT * total), icon: state === "failed" ? ("alert" as const) : kindIcon(p.kind), more: state === "moving" ? posting.length - 1 : 0 };
      };
      const newest = posting[posting.length - 1];
      if (newest) return make(newest, "moving", newest.post?.progress ?? 0);
      const byId = (id: string) => this.event.posts.find((p) => p.id === id);
      const settle = Object.keys(this.settling).map(byId).filter((p): p is ProtoPaste => !!p).pop();
      if (settle) return make(settle, "settle", 1);
      const failed = Object.keys(this.failed).map(byId).filter((p): p is ProtoPaste => !!p).pop();
      if (failed) return make(failed, "failed", failed.post?.progress ?? 0);
      return null;
    },
    summary(): string {
      if (this.expired) return "The event was deleted. Nothing is kept.";
      const who = this.centreLabel === "You" ? "Your posts go" : "The host’s posts go";
      const people = this.event.attendees === 1 ? "1 person connected" : `${this.event.attendees} people connected`;
      const live = this.event.files === "live" ? " Files pass through live and aren’t kept." : "";
      const posting = this.event.posts.filter((p) => p.post?.state === "posting").pop();
      const now = posting ? ` Posting ${postTitle(posting)}, ${Math.round((posting.post?.progress ?? 0) * 100)}%.` : "";
      return `${who} to a locker on our server, encrypted, and are kept until the event is deleted. ${this.kept} posts kept. ${people}.${live}${now}`;
    },
  },
  watch: {
    "event.attendees"(n: number) {
      this.throttle?.push(n);
    },
    states(now: Record<string, string>, before: Record<string, string>) {
      for (const [id, state] of Object.entries(now)) {
        if (before[id] !== "posting") continue;
        if (state === "posted") {
          this.settling[id] = Date.now();
          this.after(this.reduced ? 300 : 650, () => delete this.settling[id]);
          this.flashLocker();
        } else if (state === "refused") {
          this.failed[id] = Date.now();
          this.after(3200, () => delete this.failed[id]);
        }
      }
    },
    dropKey() {
      this.flashLocker();
      if (this.reduced) return;
      // Out of the locker door and down, in six steps, then gone.
      const key = Date.now();
      const from = this.plan.door;
      const fall = this.box.h - from.y;
      for (let i = 0; i <= 6; i++) {
        this.after(i * 70, () => {
          const d = { key, x: from.x, y: from.y + (fall * i) / 6 };
          this.drops = [...this.drops.filter((x) => x.key !== key), d];
        });
      }
      this.after(7 * 70, () => (this.drops = this.drops.filter((x) => x.key !== key)));
    },
  },
  created() {
    this.throttle = new SecondThrottle((n) => {
      this.count = n;
      this.shownCount = n;
    });
  },
  mounted() {
    const root = this.$refs.root as HTMLElement;
    this.observer = new ResizeObserver(([entry]) => {
      if (entry) this.box = { w: Math.round(entry.contentRect.width), h: Math.round(entry.contentRect.height) };
    });
    this.observer.observe(root);
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;
    media.addEventListener("change", (e) => (this.reduced = e.matches));
  },
  beforeUnmount() {
    this.observer?.disconnect();
    this.throttle?.stop();
    for (const t of this.timers) clearTimeout(t);
  },
  methods: {
    stripPlan(W: number, H: number): Plan {
      const fs = 10;
      const hall = { x0: 1, y0: 1, x1: W - 1, y1: H - 1 };
      const bw = 44;
      const bh = 30;
      const stage = { x0: hall.x0 + 8, y0: hall.y0 + 8, x1: hall.x0 + 8 + bw, y1: hall.y0 + 8 + bh };
      const lx0 = stage.x1 + 30;
      const locker = { x0: lx0, y0: stage.y0, x1: lx0 + bw + 30, y1: stage.y1 };
      const cy = (stage.y0 + stage.y1) / 2;
      const area = { x0: locker.x1 + 12, y0: hall.y0 + 6, x1: hall.x1 - 6, y1: hall.y1 - 6 };
      const { seats, seat } = layoutSeats(area, this.capacity, "left");
      const lockerWalls = [[
        { x: locker.x0, y: cy - 6 }, { x: locker.x0, y: locker.y0 }, { x: locker.x1, y: locker.y0 },
        { x: locker.x1, y: locker.y1 }, { x: locker.x0, y: locker.y1 }, { x: locker.x0, y: cy + 6 },
      ]];
      return {
        fs, hall, stage, seats, seat, lockerWalls,
        route: [{ x: stage.x1, y: cy }, { x: locker.x0, y: cy }],
        lockerText: { x0: hall.x0 + 8, y0: locker.y0, x1: locker.x1, y1: hall.y1 - 4 },
        countAt: { x: 0, y: 0 },
        door: { x: (locker.x0 + locker.x1) / 2, y: locker.y1 },
      };
    },
    after(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    flashLocker() {
      this.bump = false;
      this.$nextTick(() => {
        this.bump = true;
        this.after(600, () => (this.bump = false));
      });
    },
    pts: toPoints,
    rect(r: Rect) {
      return { x: r.x0, y: r.y0, width: Math.max(0, r.x1 - r.x0), height: Math.max(0, r.y1 - r.y0) };
    },
    boxStyle(r: Rect): Record<string, string> {
      return { width: `${r.x1 - r.x0}px`, height: `${r.y1 - r.y0}px`, transform: `translate(${r.x0}px, ${r.y0}px)` };
    },
    place(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x}px, ${y}px)` };
    },
  },
});
</script>

<style scoped>
.bpe {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  font-family: var(--pd-font-mono);
  font-size: var(--fs);
  color: var(--pd-color-text);
  --ink: var(--pd-color-text);
  --faint: var(--pd-color-border);
  --minor: var(--pd-color-border-subtle);
  background-image: linear-gradient(var(--minor) 1px, transparent 1px), linear-gradient(90deg, var(--minor) 1px, transparent 1px);
  background-size: 10px 10px;
}
.ink {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.wall {
  fill: none;
  stroke: var(--ink);
  stroke-width: 2;
  stroke-linejoin: miter;
}
.dais {
  fill: var(--pd-color-bg);
  stroke: var(--ink);
  stroke-width: 2;
}
.step {
  fill: none;
  stroke: var(--faint);
  stroke-width: 1.25;
}
.step.lit {
  stroke: var(--pd-color-text);
  stroke-width: 3;
}
.step.bad {
  stroke: var(--pd-color-danger);
}
.seat {
  fill: var(--pd-color-bg);
  stroke: var(--pd-color-border-strong);
  stroke-width: 1;
  opacity: 0.7;
  transition: fill var(--pd-motion-short) steps(1, end), opacity var(--pd-motion-short) steps(1, end);
}
.seat.on {
  fill: var(--ink);
  stroke: var(--ink);
  opacity: 1;
}

.label,
.marker {
  position: absolute;
  left: 0;
  top: 0;
}
.label {
  line-height: 1.25;
  letter-spacing: 0.03em;
}
.stage-label {
  display: grid;
  place-items: center;
  letter-spacing: 0.12em;
}
.locker {
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow: hidden;
}
.l-head {
  display: flex;
  align-items: center;
  gap: 5px;
  letter-spacing: 0.1em;
}
.kept {
  margin-left: auto;
  padding: 0 4px;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font-variant-numeric: tabular-nums;
}
.req {
  font-weight: 700;
}
.live {
  color: var(--pd-color-text-secondary);
}
.locker.flash .l-head {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.count {
  padding: 0 4px;
  background: var(--pd-color-bg);
  display: grid;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  translate: 0 -50%;
}
.count > span {
  grid-area: 1 / 1;
}
.xf-enter-active,
.xf-leave-active {
  transition: opacity var(--pd-motion-short) linear;
}
.xf-enter-from,
.xf-leave-to {
  opacity: 0;
}

/* Strip: the label sits under the stage and locker */
.v-strip .locker {
  justify-content: flex-end;
}
.v-strip .l-head {
  position: absolute;
  left: 90px;
  top: 7px;
  flex-direction: column;
  gap: 1px;
  font-size: 9px;
}
.v-strip .l-head b:first-of-type {
  display: none;
}
.v-strip .kept {
  position: absolute;
  left: 18px;
  top: 0;
  margin: 0;
}
.v-strip .req {
  font-size: 10px;
  line-height: 12px;
}

.marker {
  z-index: 2;
  width: 20px;
  height: 20px;
  margin: -10px 0 0 -10px;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.v-strip .marker {
  width: 16px;
  height: 16px;
  margin: -8px 0 0 -8px;
}
.v-projector .marker {
  width: calc(var(--fs) * 1.8);
  height: calc(var(--fs) * 1.8);
  margin: calc(var(--fs) * -0.9) 0 0 calc(var(--fs) * -0.9);
}
.marker.st-settle {
  opacity: 0;
  transition: opacity var(--pd-motion-medium) steps(2, end);
}
.marker.st-failed {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
.marker.drop {
  background: var(--pd-color-bg);
  color: var(--ink);
  border: 1.5px solid var(--ink);
}
.more {
  position: absolute;
  left: 100%;
  top: -12px;
  margin-left: 2px;
  font-size: 10px;
  font-weight: 700;
  color: var(--ink);
}

/* Ended: calmer. Deleted: nothing left but the drawing. */
.ended .seat.on {
  opacity: 0.5;
}
.ended .step:not(.lit) {
  stroke-dasharray: 1 3;
}
.expired .wall,
.expired .dais,
.expired .seat {
  opacity: 0.4;
}
.expired .stage-label {
  color: var(--pd-color-text-secondary);
}

@media (prefers-reduced-motion: reduce) {
  .seat,
  .xf-enter-active,
  .xf-leave-active,
  .marker.st-settle {
    transition: none;
  }
}
</style>
