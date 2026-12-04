<template>
  <div ref="root" class="dme" :class="[`v-${variant}`, { reduced, expired, ended: event.phase === 'ended' }]" role="img" :aria-label="summary"
    :style="{ '--c': `${c}px` }">
    <template v-if="box.w > 0">
      <svg class="px" :width="box.w" :height="box.h" :viewBox="`0 0 ${box.w} ${box.h}`" aria-hidden="true">
        <!-- Audience: one pixel per place, lit when someone is there -->
        <g class="aud">
          <rect v-for="(p, i) in plan.seats" :key="`s${i}`" :class="i < filled ? 'on' : 'off'" v-bind="cell(p)" />
        </g>
        <!-- Host to locker: pixels switch on one by one as the upload goes -->
        <g class="line" :class="{ bad: flight?.state === 'failed' }">
          <rect v-for="(p, i) in plan.line" :key="`l${i}`" :class="i < lit ? 'on' : 'off'" v-bind="cell(p)" />
        </g>
        <g class="block host">
          <rect v-for="(p, i) in hostCells" :key="`h${i}`" v-bind="cell(p)" />
        </g>
        <g class="block locker" :class="{ flash: bump }">
          <rect v-for="(p, i) in lockerCells" :key="`k${i}`" v-bind="cell(p)" />
        </g>
        <g v-for="d in drops" :key="d.key" class="block drop">
          <rect v-for="(p, i) in d.cells" :key="i" v-bind="cell(p)" />
        </g>
      </svg>

      <span class="tag host-tag" aria-hidden="true" :style="at(plan.hostLabel)">{{ centreLabel.toUpperCase() }}</span>

      <div class="tag locker-tag" aria-hidden="true" :style="{ ...at(plan.lockerLabel), width: `${plan.lockerLabelW}px` }">
        <span class="l-head"><b>LOCKER</b><b v-if="!expired && kept > 0" class="kept">{{ kept }}</b></span>
        <span v-if="expired" class="req">Deleted · nothing kept</span>
        <template v-else>
          <span class="req">Encrypted · kept until it’s deleted</span>
          <span v-if="event.files === 'live' && variant !== 'strip'" class="live">Files pass through live, not kept</span>
        </template>
      </div>

      <div v-if="flight && variant !== 'strip'" :key="flight.id" class="marker" :class="`st-${flight.state}`" aria-hidden="true" :style="at(flight)">
        <PIcon :name="flight.icon" :size="variant === 'projector' ? Math.round(c * 1.6) : 11" />
        <span v-if="flight.more > 0" class="more">+{{ flight.more }}</span>
      </div>

      <!-- Projector: a departure board. Letters flip once when a post arrives, digits when the count changes. -->
      <div v-if="variant === 'projector'" class="board" aria-hidden="true" :style="at(plan.boardAt)">
        <span v-for="(ch, i) in titleChars" :key="`t${i}`" class="flap" :class="{ flip: flipTitle[i] }" :style="{ '--i': i }">
          <svg :width="tile.w" :height="tile.h" :viewBox="`0 0 ${tile.w} ${tile.h}`">
            <rect v-for="(p, j) in glyph(ch)" :key="j" :x="tile.pad + p.x * tile.u" :y="tile.pad + p.y * tile.u" :width="tile.u - 0.5" :height="tile.u - 0.5" />
          </svg>
        </span>
        <span class="gap"></span>
        <span v-for="(ch, i) in countChars" :key="`n${i}`" class="flap num" :class="{ flip: flipCount[i] }" :style="{ '--i': i }">
          <svg :width="tile.w" :height="tile.h" :viewBox="`0 0 ${tile.w} ${tile.h}`">
            <rect v-for="(p, j) in glyph(ch)" :key="j" :x="tile.pad + p.x * tile.u" :y="tile.pad + p.y * tile.u" :width="tile.u - 0.5" :height="tile.u - 0.5" />
          </svg>
        </span>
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
import { GLYPHS, glyphCells, type Pt } from "./layout";
import { boardText, glyph, GLYPH_H, GLYPH_W } from "./pixelFont";

type Variant = "full" | "compact" | "strip" | "projector";

interface Plan {
  host: Pt;
  locker: Pt;
  line: Pt[];
  seats: Pt[];
  /** px */
  hostLabel: Pt;
  lockerLabel: Pt;
  lockerLabelW: number;
  boardAt: Pt;
}

interface Drop {
  key: number;
  cells: Pt[];
}

const HOST = { w: 7, h: 7 };
const LOCKER = { w: 7, h: 8 };

function ring(x0: number, y0: number, w: number, h: number): Pt[] {
  const out: Pt[] = [];
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x === x0 || y === y0 || x === x0 + w - 1 || y === y0 + h - 1) out.push({ x, y });
  return out;
}

/** Seat pixels in an area (cells), front row first, middle of a row before its ends. */
function seatCells(x0: number, y0: number, x1: number, y1: number, n: number, front: "top" | "left"): Pt[] {
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  // The widest spacing (up to 4 cells) that still fits everyone, so the crowd fills the hall.
  let pitch = 4;
  while (pitch > 1 && Math.ceil(w / pitch) * Math.ceil(h / pitch) < n) pitch--;
  const cols = Math.ceil(w / pitch);
  const rows = Math.ceil(h / pitch);
  const all: Array<Pt & { f: number; a: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      all.push({
        x: x0 + c * pitch, y: y0 + r * pitch,
        f: front === "top" ? r : c,
        a: front === "top" ? Math.abs(c - (cols - 1) / 2) : Math.abs(r - (rows - 1) / 2),
      });
    }
  }
  all.sort((a, b) => a.f - b.f || a.a - b.a);
  return all.slice(0, n).map(({ x, y }) => ({ x, y }));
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
      throttle: null as SecondThrottle | null,
      observer: null as ResizeObserver | null,
      settling: {} as Record<string, number>,
      failed: {} as Record<string, number>,
      bump: false,
      drops: [] as Drop[],
      flipTitle: {} as Record<number, boolean>,
      flipCount: {} as Record<number, boolean>,
      reduced: false,
      timers: [] as Array<ReturnType<typeof setTimeout>>,
    };
  },
  computed: {
    expired(): boolean {
      return this.event.phase === "expired";
    },
    c(): number {
      if (this.variant === "strip") return 5;
      if (this.variant === "compact") return 6;
      if (this.variant === "projector") return Math.max(6, Math.round(this.box.h / 38));
      return 8;
    },
    /** Projector board tiles: one pixel letter each. */
    tile(): { u: number; pad: number; w: number; h: number } {
      const u = Math.max(2, Math.round(this.c * 0.42));
      const pad = u;
      return { u, pad, w: GLYPH_W * u + pad * 2, h: GLYPH_H * u + pad * 2 };
    },
    boardCols(): number {
      return Math.max(4, Math.floor((this.box.w - this.c * 2) / (this.tile.w + 2)) - 4);
    },
    plan(): Plan {
      const c = this.c;
      const cols = Math.floor(this.box.w / c);
      const rows = Math.floor(this.box.h / c);
      if (this.variant === "strip") {
        const host = { x: 1, y: 1 };
        const locker = { x: host.x + HOST.w + 6, y: 1 };
        const lineY = host.y + 3;
        const line = Array.from({ length: locker.x - (host.x + HOST.w) - 2 }, (_, i) => ({ x: host.x + HOST.w + 1 + i, y: lineY }));
        const ax0 = locker.x + LOCKER.w + 3;
        return {
          host, locker, line,
          seats: seatCells(ax0, 1, cols - 2, rows - 2, this.capacity, "left"),
          hostLabel: { x: (host.x + HOST.w / 2) * c, y: (host.y + HOST.h) * c + 7 },
          // Under the host and the locker.
          lockerLabel: { x: host.x * c, y: (locker.y + LOCKER.h + 1) * c },
          lockerLabelW: (ax0 - host.x - 1) * c,
          boardAt: { x: 0, y: 0 },
        };
      }
      const m = 1;
      const host = { x: m + 1, y: m + 1 };
      const lineLen = Math.max(6, Math.min(30, Math.round(cols * 0.22)));
      const locker = { x: host.x + HOST.w + lineLen + 2, y: host.y - 1 };
      const lineY = host.y + 3;
      const line = Array.from({ length: lineLen }, (_, i) => ({ x: host.x + HOST.w + 1 + i, y: lineY }));
      const labelX = (locker.x + LOCKER.w + 2) * c;
      const boardRows = this.variant === "projector" ? Math.ceil((this.tile.h + c) / c) + 1 : 0;
      const top = locker.y + LOCKER.h + 4;
      return {
        host, locker, line,
        seats: seatCells(2, top, cols - 3, rows - 2 - boardRows, this.capacity, "top"),
        hostLabel: { x: (host.x + HOST.w / 2) * c, y: (host.y + HOST.h) * c + 8 },
        lockerLabel: { x: labelX, y: locker.y * c },
        lockerLabelW: Math.max(110, this.box.w - labelX - c),
        boardAt: { x: c * 2, y: (rows - boardRows) * c },
      };
    },
    hostCells(): Pt[] {
      const { x, y } = this.plan.host;
      return [...ring(x, y, HOST.w, HOST.h), ...glyphCells(GLYPHS.up).map((p) => ({ x: x + 1 + p.x, y: y + 1 + p.y }))];
    },
    lockerCells(): Pt[] {
      const { x, y } = this.plan.locker;
      const edge = ring(x, y, LOCKER.w, LOCKER.h);
      const lock = glyphCells(GLYPHS.lock).map((p) => ({ x: x + 1 + p.x, y: y + 1 + p.y }));
      // Deleted: an empty, broken box.
      return this.expired ? edge.filter((p) => (p.x + p.y) % 2 === 0) : [...edge, ...lock];
    },
    filled(): number {
      return this.expired ? 0 : Math.min(this.count, this.capacity);
    },
    lit(): number {
      const f = this.flight;
      const n = this.plan.line.length;
      if (!f) return 0;
      return f.state === "settle" ? n : Math.floor(f.t * n);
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
      const c = this.c;
      const make = (p: ProtoPaste, state: "moving" | "settle" | "failed", t: number) => {
        const line = this.plan.line;
        const k = state === "settle" ? line.length : Math.floor(t * line.length);
        const head = line[Math.max(0, k - 1)] ?? { x: 0, y: 0 };
        return { id: p.id, state, t, x: (head.x + 0.5) * c, y: (head.y - 1.5) * c - 6, icon: state === "failed" ? ("alert" as const) : kindIcon(p.kind), more: state === "moving" ? posting.length - 1 : 0 };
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
    latestTitle(): string {
      const posted = this.event.posts.filter((p) => p.post?.state !== "posting" && p.post?.state !== "refused");
      const last = posted[posted.length - 1];
      return this.expired || !last ? "" : postTitle(last);
    },
    titleChars(): string[] {
      const n = this.boardCols;
      let t = boardText(this.latestTitle);
      if (t.length > n) t = `${t.slice(0, n - 1)}…`;
      return [...t.padEnd(n, " ")];
    },
    countChars(): string[] {
      return [...String(this.filled).padStart(3, " ")];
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
    titleChars(now: string[], before: string[]) {
      this.flipWhere(now, before, this.flipTitle);
    },
    countChars(now: string[], before: string[]) {
      this.flipWhere(now, before, this.flipCount);
    },
    dropKey() {
      this.flashLocker();
      if (this.reduced) return;
      // A 2 × 2 pixel steps down out of the locker, one cell at a time, then goes out.
      const key = Date.now();
      const { x, y } = this.plan.locker;
      const x0 = x + Math.floor(LOCKER.w / 2) - 1;
      const y0 = y + LOCKER.h + 1;
      const fall = Math.max(3, Math.floor(this.box.h / this.c) - y0 - 2);
      const stepMs = Math.max(30, Math.round(600 / fall));
      for (let i = 0; i <= fall; i++) {
        this.after(i * stepMs, () => {
          const cells = [{ x: x0, y: y0 + i }, { x: x0 + 1, y: y0 + i }, { x: x0, y: y0 + i + 1 }, { x: x0 + 1, y: y0 + i + 1 }];
          this.drops = [...this.drops.filter((d) => d.key !== key), { key, cells }];
        });
      }
      this.after((fall + 1) * stepMs, () => (this.drops = this.drops.filter((d) => d.key !== key)));
    },
  },
  created() {
    this.throttle = new SecondThrottle((n) => (this.count = n));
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
    glyph,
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
    /** Flip only the tiles whose letter changed, once. Not on first show, not when the board is resized. */
    flipWhere(now: string[], before: string[], into: Record<number, boolean>) {
      if (this.reduced || now.length !== before.length) return;
      now.forEach((ch, i) => {
        if (ch === before[i]) return;
        into[i] = true;
        this.after(520 + i * 28, () => delete into[i]);
      });
    },
    cell(p: Pt) {
      return { x: p.x * this.c + 1, y: p.y * this.c + 1, width: this.c - 1, height: this.c - 1 };
    },
    at(p: Pt): Record<string, string> {
      return { transform: `translate(${p.x}px, ${p.y}px)` };
    },
  },
});
</script>

<style scoped>
.dme {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  background-color: color-mix(in oklab, var(--pd-color-border-subtle) 60%, transparent);
  background-image: linear-gradient(90deg, var(--pd-color-bg) 1px, transparent 1px), linear-gradient(var(--pd-color-bg) 1px, transparent 1px);
  background-size: var(--c) var(--c);
}
.px {
  position: absolute;
  inset: 0;
  overflow: visible;
}
rect {
  shape-rendering: crispEdges;
}
.aud .off {
  fill: var(--pd-color-border);
}
.aud .on {
  fill: var(--pd-color-text);
}
.line .off {
  fill: var(--pd-color-border);
}
.line .on {
  fill: var(--pd-color-text);
}
.line.bad .on {
  fill: var(--pd-color-danger);
}
.block rect {
  fill: var(--pd-color-text);
}
.locker.flash rect {
  fill: var(--pd-color-text-secondary);
}

.tag,
.marker,
.board {
  position: absolute;
  left: 0;
  top: 0;
}
.tag {
  font-size: 10.5px;
  line-height: 1.25;
  letter-spacing: 0.1em;
}
.host-tag {
  translate: -50% 0;
  padding: 0 3px;
  background: var(--pd-color-bg);
  font-weight: 700;
  letter-spacing: 0.16em;
}
.locker-tag {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  letter-spacing: 0.02em;
}
.locker-tag > span {
  padding: 0 3px;
  background: var(--pd-color-bg);
}
.l-head {
  display: flex;
  gap: 6px;
  letter-spacing: 0.16em;
}
.kept {
  padding: 0 4px;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  letter-spacing: 0;
  font-variant-numeric: tabular-nums;
}
.req {
  font-weight: 700;
}
.live {
  color: var(--pd-color-text-secondary);
}
.v-strip .tag {
  font-size: 10px;
}
.v-strip .host-tag {
  display: none;
}
.v-strip .locker-tag {
  gap: 1px;
}
.v-projector .tag {
  font-size: calc(var(--c) * 1.7);
}

.marker {
  z-index: 2;
  width: 18px;
  height: 18px;
  margin: -9px 0 0 -9px;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
}
.v-projector .marker {
  width: calc(var(--c) * 2.6);
  height: calc(var(--c) * 2.6);
  margin: calc(var(--c) * -1.3) 0 0 calc(var(--c) * -1.3);
}
.marker.st-settle {
  opacity: 0;
  transition: opacity var(--pd-motion-medium) steps(2, end);
}
.marker.st-failed {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
.more {
  position: absolute;
  left: 100%;
  top: -4px;
  margin-left: 2px;
  padding: 0 2px;
  background: var(--pd-color-bg);
  font-size: 10px;
  font-weight: 700;
}

/* Departure board */
.board {
  display: flex;
  gap: 2px;
  perspective: 400px;
}
.flap {
  position: relative;
  display: block;
  background: var(--pd-color-surface-sunken);
  outline: 1px solid var(--pd-color-border);
  outline-offset: -1px;
}
.flap svg {
  display: block;
}
.flap rect {
  fill: var(--pd-color-text);
}
.flap::before,
.flap::after {
  /* The split between the two halves of a flap: a notch at each side. */
  content: "";
  position: absolute;
  top: calc(50% - 1px);
  width: 2px;
  height: 2px;
  background: var(--pd-color-bg);
}
.flap::before {
  left: 0;
}
.flap::after {
  right: 0;
}
.flap.num {
  background: var(--pd-color-surface-inverse);
}
.flap.num rect {
  fill: var(--pd-color-on-inverse);
}
.gap {
  flex: 1;
  min-width: 8px;
}
.flap.flip {
  animation: flap 420ms var(--pd-motion-ease-standard) calc(var(--i) * 28ms) 1 both;
  transform-origin: 50% 50%;
}
@keyframes flap {
  0% {
    transform: rotateX(0deg);
  }
  45% {
    transform: rotateX(-90deg);
  }
  55% {
    transform: rotateX(90deg);
  }
  100% {
    transform: rotateX(0deg);
  }
}

/* Ended: calmer. Deleted: nothing lit. */
.ended .aud .on {
  fill: var(--pd-color-text-secondary);
}
.ended .block rect {
  fill: var(--pd-color-text-secondary);
}
.expired .block rect,
.expired .aud .off {
  fill: var(--pd-color-border);
}
.expired .host-tag {
  color: var(--pd-color-text-secondary);
}

@media (prefers-reduced-motion: reduce) {
  .flap.flip {
    animation: none;
  }
  .marker.st-settle {
    transition: none;
  }
}
</style>
