<template>
  <div ref="root" class="ev" :class="[`v-${variant}`, { reduced, expired, ended: event.phase === 'ended' }]" role="img" :aria-label="summary"
    :style="{ '--f': `${L?.font ?? 11}px` }">
    <template v-if="L">
      <svg class="drawing" :width="box.w" :height="box.h" aria-hidden="true">
        <!-- Upload path: one cell per step, host to locker -->
        <g class="path" :class="`p-${upload.tone}`">
          <polygon v-for="(c, i) in pathCells" :key="i" class="cell" :class="{ lit: i < upload.lit }" :points="c" />
        </g>
        <!-- Host -->
        <polygon class="host" :points="hex(L.host, L.s - 1.5)" />
        <!-- The locker: sealed, two walls -->
        <g class="locker" :class="{ bump, empty: expired }">
          <polygon class="wall" :points="hex(L.locker, L.s - 1.5)" />
          <polygon class="wall inner" :points="hex(L.locker, (L.s - 1.5) * 0.74)" />
        </g>
        <!-- Audience: one seat cell per place, filled middle first, no names -->
        <g class="seats" :class="{ glint }">
          <polygon v-for="(p, i) in seatCells" :key="i" class="seat" :class="{ on: i < filled }" :points="p" :style="{ '--i': i % 20 }" />
        </g>
      </svg>

      <span class="host-word" aria-hidden="true" :style="at(L.host.x, L.host.y)">{{ centreLabel.toUpperCase() }}</span>
      <span class="lock" :class="{ bump, empty: expired }" aria-hidden="true" :style="at(L.locker.x, L.locker.y)">
        <PIcon name="lock" :size="Math.max(9, Math.round(L.s * 0.55))" />
      </span>
      <b v-if="!expired && kept > 0" class="kept" aria-hidden="true" :style="at(L.locker.x + L.s * 0.8, L.locker.y - L.s * 0.85)">{{ kept }}</b>

      <p class="label" aria-hidden="true" :style="{ width: `${L.label.w}px`, transform: `translate(${L.label.x}px, ${L.label.y}px)` }">
        <template v-if="expired"><b>Deleted · nothing kept</b></template>
        <template v-else>
          <b>Encrypted · kept until it’s deleted</b>
          <span v-if="event.files === 'live' && variant !== 'strip'">Files pass through live, not kept</span>
        </template>
      </p>

      <span v-if="upload.word && variant !== 'strip'" class="step-word" :class="`p-${upload.tone}`" aria-hidden="true"
        :style="{ transform: `translate(${(L.host.x + L.locker.x) / 2}px, ${L.host.y - L.s * 0.95}px) translate(-50%, -100%)` }">{{ upload.word }}</span>

      <span v-for="d in drops" :key="d" class="drop" aria-hidden="true"
        :style="{ transform: `translate(${L.locker.x}px, ${L.locker.y}px)`, '--fall': `${box.h - L.locker.y + 30}px` }"></span>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../../../parts/PIcon.vue";
import { postTitle, type ProtoEvent } from "../../../../mock-event";
import { SecondThrottle } from "../../eventGeometry";
import { hexPoints } from "./hexGrid";
import { layoutHexEvent, type HexEventLayout } from "./eventLayout";

type StageVariant = "full" | "compact" | "strip" | "projector";

/** Stored files go up in parts of this size. */
const PART = 8 * 1024 * 1024;

export default defineComponent({
  components: { PIcon },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    variant: { type: String as PropType<StageVariant>, default: "full" },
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
      glint: false,
      bump: false,
      drops: [] as number[],
      reduced: false,
      timers: [] as Array<ReturnType<typeof setTimeout>>,
    };
  },
  computed: {
    expired(): boolean {
      return this.event.phase === "expired";
    },
    L(): HexEventLayout | null {
      if (this.box.w <= 0 || this.box.h <= 0) return null;
      const lines = this.expired ? ["Deleted · nothing kept"] : ["Encrypted · kept until it’s deleted"];
      if (!this.expired && this.event.files === "live" && this.variant !== "strip") lines.push("Files pass through live, not kept");
      return layoutHexEvent(this.box.w, this.box.h, this.variant, Math.max(1, this.capacity), lines);
    },
    pathCells(): string[] {
      const L = this.L;
      return L ? L.path.map((c) => hexPoints(c.x, c.y, L.s - 2.5)) : [];
    },
    seatCells(): string[] {
      const L = this.L;
      if (!L) return [];
      const r = Math.max(1, L.seatSize - Math.max(0.8, L.seatSize * 0.18));
      return L.seats.map((c) => hexPoints(c.x, c.y, r));
    },
    filled(): number {
      return this.expired ? 0 : Math.min(this.count, this.capacity);
    },
    kept(): number {
      return this.event.posts.filter((p) => p.post?.state === "posted" && !(this.event.files === "live" && p.files?.length)).length;
    },
    states(): Record<string, string> {
      const out: Record<string, string> = {};
      for (const p of this.event.posts) out[p.id] = p.post?.state ?? "posted";
      return out;
    },
    upload(): { lit: number; tone: "idle" | "accent" | "danger" | "done"; word: string } {
      const n = this.L?.path.length ?? 0;
      const posting = this.event.posts.filter((p) => p.post?.state === "posting");
      const byId = (id: string) => this.event.posts.find((p) => p.id === id);
      const newest = posting[posting.length - 1];
      const failed = Object.keys(this.failed).map(byId).filter((p) => !!p).pop();
      if (newest) {
        const t = newest.post?.progress ?? 0;
        const bytes = newest.files?.reduce((s, f) => s + f.size, 0) ?? 0;
        const parts = Math.max(1, Math.ceil(bytes / PART));
        const stored = bytes > 0 && this.event.files === "stored";
        const done = Math.min(parts, Math.floor(t * parts));
        let word = stored ? `PART ${Math.min(parts, done + 1)}/${parts}` : `POSTING ${Math.round(t * 100)}%`;
        if (posting.length > 1) word += ` +${posting.length - 1}`;
        // Stored files: a cell lights when its share of the parts is up, never before.
        const lit = stored ? Math.floor((done / parts) * n) : Math.min(n - 1, Math.floor(t * n));
        return { lit, tone: "accent", word };
      }
      if (failed) return { lit: Math.floor((failed.post?.progress ?? 0) * n), tone: "danger", word: "REFUSED" };
      if (Object.keys(this.settling).length) return { lit: n, tone: "done", word: "" };
      return { lit: 0, tone: "idle", word: "" };
    },
    summary(): string {
      if (this.expired) return "The event was deleted. Nothing is kept.";
      const who = this.centreLabel === "You" ? "Your posts go" : "The host’s posts go";
      const people = this.event.attendees === 1 ? "1 person connected" : `${this.event.attendees} people connected`;
      const live = this.event.files === "live" ? " Files pass through live and aren’t kept." : "";
      const posting = this.event.posts.filter((p) => p.post?.state === "posting").pop();
      const now = posting ? ` Posting ${postTitle(posting)}, ${Math.round((posting.post?.progress ?? 0) * 100)}%.` : "";
      return `${who} to a locker, encrypted, kept until the event is deleted. ${this.kept} posts kept. ${people}.${live}${now}`;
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
          this.after(this.reduced ? 300 : 700, () => delete this.settling[id]);
          this.settled();
        } else if (state === "refused") {
          this.failed[id] = Date.now();
          this.after(3200, () => delete this.failed[id]);
        }
      }
    },
    dropKey() {
      this.settled();
      if (this.reduced) return;
      const key = Date.now();
      this.drops.push(key);
      this.after(900, () => (this.drops = this.drops.filter((d) => d !== key)));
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
    after(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    /** The post is in the locker: the locker inverts and the filled seats blink once. Never looped. */
    settled() {
      this.bump = false;
      this.glint = false;
      this.$nextTick(() => {
        this.bump = true;
        this.glint = !this.reduced;
        this.after(900, () => {
          this.bump = false;
          this.glint = false;
        });
      });
    },
    hex(c: { x: number; y: number }, s: number): string {
      return hexPoints(c.x, c.y, s);
    },
    at(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` };
    },
  },
});
</script>

<style scoped>
.ev {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  --ink: var(--pd-color-accent);
}
.drawing {
  position: absolute;
  inset: 0;
}
.cell {
  fill: transparent;
  stroke: var(--pd-color-border);
  stroke-width: 1.5;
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
}
.host {
  fill: var(--pd-color-surface-inverse);
  stroke: var(--pd-color-surface-inverse);
  stroke-width: 1.5;
}
.wall {
  fill: var(--pd-color-surface);
  stroke: var(--pd-color-border-strong);
  stroke-width: 2;
}
.wall.inner {
  fill: none;
}
.v-projector .wall {
  stroke-width: 4;
}
.locker.bump .wall {
  fill: var(--pd-color-surface-inverse);
  stroke: var(--pd-color-surface-inverse);
}
.locker.bump .wall.inner {
  fill: none;
  stroke: var(--pd-color-on-inverse);
}
.locker.empty .wall {
  fill: none;
  stroke-dasharray: 4 3;
  stroke: var(--pd-color-border);
}
.seat {
  fill: transparent;
  stroke: var(--pd-color-border);
  stroke-width: 1;
}
.seat.on {
  fill: var(--ink);
  stroke: var(--ink);
}
.seats.glint .seat.on {
  animation: flicker 160ms steps(1, end) calc(var(--i) * 16ms) 1;
}
@keyframes flicker {
  0% {
    fill: transparent;
  }
}

.host-word,
.lock,
.kept,
.label,
.step-word,
.drop {
  position: absolute;
  left: 0;
  top: 0;
}
.host-word {
  font-weight: 800;
  font-size: var(--f);
  letter-spacing: 0.06em;
  color: var(--pd-color-on-inverse);
}
.v-strip .host-word {
  font-size: 8px;
  letter-spacing: 0;
}
.v-projector .host-word {
  font-size: calc(var(--f) * 1.2);
}
.lock {
  display: grid;
  color: var(--pd-color-text);
}
.lock.bump {
  color: var(--pd-color-on-inverse);
}
.lock.empty {
  color: var(--pd-color-text-muted);
}
.kept {
  min-width: 17px;
  padding: 0 3px;
  font-size: 10px;
  line-height: 15px;
  text-align: center;
  background: var(--pd-color-surface);
  border: 1.5px solid var(--pd-color-border-strong);
  font-variant-numeric: tabular-nums;
}
.v-projector .kept {
  font-size: var(--f);
  line-height: 1.3;
}
.label {
  margin: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  font-size: var(--f);
  line-height: 1.3;
  color: var(--pd-color-text-secondary);
}
.label b {
  color: var(--pd-color-text);
  font-weight: 700;
}
.step-word {
  font-size: calc(var(--f) * 0.92);
  font-weight: 700;
  letter-spacing: 0.04em;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.step-word.p-danger {
  color: var(--pd-color-danger);
}
.drop {
  left: -5px;
  top: -5px;
  width: 10px;
  height: 10px;
  background: var(--ink);
  animation: fall 800ms steps(8, end) forwards;
}
@keyframes fall {
  to {
    translate: 0 var(--fall);
  }
}

.ended .cell {
  stroke-dasharray: 2 3;
}
.ended .seat.on {
  fill: var(--pd-color-text-muted);
  stroke: var(--pd-color-text-muted);
}
.ended .host {
  fill: var(--pd-color-text-secondary);
  stroke: var(--pd-color-text-secondary);
}
.expired .drawing,
.expired .host-word {
  opacity: 0.45;
}

@media (prefers-reduced-motion: reduce) {
  .seats.glint .seat.on,
  .drop {
    animation: none;
  }
}
</style>
