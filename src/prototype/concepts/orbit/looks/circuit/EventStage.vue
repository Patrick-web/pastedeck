<template>
  <div ref="root" class="ev" :class="[`v-${variant}`, { reduced, expired, ended: event.phase === 'ended', row: L?.row }]" role="img" :aria-label="summary"
    :style="{ '--f': `${L?.font ?? 11}px` }">
    <template v-if="L">
      <svg class="drawing" :width="box.w" :height="box.h" aria-hidden="true">
        <defs>
          <pattern :id="gridId" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect width="1" height="1" class="grid-dot" />
          </pattern>
        </defs>
        <rect v-if="variant !== 'strip'" :width="box.w" :height="box.h" :fill="`url(#${gridId})`" />

        <!-- Legs on both chips -->
        <rect v-for="(l, i) in legs" :key="`l${i}`" class="leg" :x="l.x" :y="l.y" :width="l.w" :height="l.h" />

        <!-- Host to locker: one step per 8 MB part when a stored file goes up -->
        <g class="trace" :class="[`p-${trace.tone}`]">
          <line v-for="(s, i) in trace.segs" :key="`${trace.n}-${i}`" class="seg" :class="{ lit: s.lit }" :x1="s.x1" :y1="L.host.y" :x2="s.x2" :y2="L.host.y" />
        </g>

        <!-- Bus to the audience: lights once when a post lands -->
        <polyline class="bus" :class="{ lit: bump }" :points="busPoints" />

        <!-- Audience: one LED per seat, in a fixed order, no names -->
        <g class="leds" :class="{ glint }">
          <rect v-for="(d, i) in leds" :key="i" class="led" :class="{ on: d.on }" :x="d.x" :y="d.y" :width="d.s" :height="d.s"
            :style="{ '--i': i % 24 }" />
        </g>

        <text v-if="variant !== 'strip'" class="silk" :x="L.host.x - L.size / 2" :y="L.host.y - L.size / 2 - legLen - 4">U1</text>
        <text v-if="variant !== 'strip'" class="silk" :x="L.locker.x - L.size / 2" :y="L.locker.y - L.size / 2 - legLen - 4">U2 · LOCKER</text>
      </svg>

      <div class="chip host" aria-hidden="true" :style="square(L.host.x, L.host.y, L.size)">
        <span class="pin1"></span>
        <span class="chip-word">{{ centreLabel.toUpperCase() }}</span>
      </div>

      <div class="chip locker" :class="{ bump, empty: expired }" aria-hidden="true" :style="square(L.locker.x, L.locker.y, L.size)">
        <span class="pin1"></span>
        <PIcon name="lock" :size="Math.round(L.size * 0.34)" />
        <b v-if="!expired && kept > 0" class="kept">{{ kept }}</b>
      </div>

      <p class="label" aria-hidden="true" :style="rect(L.label)">
        <template v-if="expired"><b>Deleted · nothing kept</b></template>
        <template v-else>
          <b>Encrypted · kept until it’s deleted</b>
          <span v-if="event.files === 'live' && variant !== 'strip'">Files pass through live, not kept</span>
        </template>
      </p>

      <span v-if="trace.word && variant !== 'strip'" class="step-word" :class="`p-${trace.tone}`" aria-hidden="true"
        :style="{ transform: `translate(${(L.host.x + L.locker.x) / 2}px, ${L.host.y - L.size / 2 - 2}px) translate(-50%, -100%)` }">{{ trace.word }}</span>

      <!-- Attendee: a new post drops out of the locker -->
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
import { layoutBoard, type BoardLayout, type Rect } from "./eventLayout";

type StageVariant = "full" | "compact" | "strip" | "projector";

/** Stored files go up in parts of this size, so each step is a real part. */
const PART = 8 * 1024 * 1024;

let uid = 0;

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
      gridId: `pcb-ev-${++uid}`,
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
    L(): BoardLayout | null {
      if (this.box.w <= 0 || this.box.h <= 0) return null;
      const lines = this.expired ? ["Deleted · nothing kept"] : ["Encrypted · kept until it’s deleted"];
      if (!this.expired && this.event.files === "live" && this.variant !== "strip") lines.push("Files pass through live, not kept");
      return layoutBoard(this.box.w, this.box.h, this.variant, Math.max(1, this.capacity), lines);
    },
    legLen(): number {
      return this.variant === "strip" ? 3 : this.variant === "projector" ? 8 : 5;
    },
    legs(): Array<{ x: number; y: number; w: number; h: number }> {
      const L = this.L;
      if (!L) return [];
      const out: Array<{ x: number; y: number; w: number; h: number }> = [];
      const k = this.legLen;
      const lw = this.variant === "projector" ? 5 : 3;
      for (const c of [L.host, L.locker]) {
        const half = L.size / 2;
        for (let i = 1; i <= 4; i++) {
          const o = -half + (i * L.size) / 5 - lw / 2;
          out.push({ x: c.x + o, y: c.y - half - k, w: lw, h: k }, { x: c.x + o, y: c.y + half, w: lw, h: k });
        }
      }
      return out;
    },
    kept(): number {
      return this.event.posts.filter((p) => p.post?.state === "posted" && !(this.event.files === "live" && p.files?.length)).length;
    },
    states(): Record<string, string> {
      const out: Record<string, string> = {};
      for (const p of this.event.posts) out[p.id] = p.post?.state ?? "posted";
      return out;
    },
    /** The trace's steps and which are lit. */
    trace(): { n: number; segs: Array<{ x1: number; x2: number; lit: boolean }>; tone: "idle" | "accent" | "danger" | "done"; word: string } {
      const L = this.L;
      if (!L) return { n: 0, segs: [], tone: "idle", word: "" };
      const x0 = L.host.x + L.size / 2 + this.legLen + 2;
      const x1 = L.locker.x - L.size / 2 - this.legLen - 2;
      const len = Math.max(10, x1 - x0);
      const posting = this.event.posts.filter((p) => p.post?.state === "posting");
      const byId = (id: string) => this.event.posts.find((p) => p.id === id);
      const newest = posting[posting.length - 1];
      const failed = Object.keys(this.failed).map(byId).filter((p) => !!p).pop();
      const settled = Object.keys(this.settling).length > 0;
      const post = newest ?? failed;
      const bytes = post?.files?.reduce((s, f) => s + f.size, 0) ?? 0;
      const stored = bytes > 0 && this.event.files === "stored";
      // Stored files: one step per 8 MB part. Text: one step. Live files and idle: even steps by length.
      const even = Math.max(3, Math.round(len / (this.variant === "strip" ? 10 : 16)));
      const n = post ? (stored ? Math.max(1, Math.min(48, Math.ceil(bytes / PART))) : bytes > 0 ? even : 1) : even;
      const progress = newest ? (newest.post?.progress ?? 0) : failed ? (failed.post?.progress ?? 0) : settled ? 1 : 0;
      const lit = progress >= 1 ? n : Math.min(n - 1, Math.floor(progress * n));
      const step = len / n;
      const gap = n === 1 ? 0 : Math.min(3, step * 0.3);
      const tone = newest ? "accent" : failed ? "danger" : settled ? "done" : "idle";
      const segs = Array.from({ length: n }, (_, i) => ({ x1: x0 + i * step + gap / 2, x2: x0 + (i + 1) * step - gap / 2, lit: tone !== "idle" && i < lit }));
      let word = "";
      if (newest) word = stored ? `PART ${Math.min(n, lit + 1)}/${n}` : `POSTING ${Math.round(progress * 100)}%`;
      else if (failed) word = "REFUSED";
      if (newest && posting.length > 1) word += ` +${posting.length - 1}`;
      return { n, segs, tone, word };
    },
    busPoints(): string {
      return (this.L?.bus ?? []).map((p) => `${p.x},${p.y}`).join(" ");
    },
    leds(): Array<{ x: number; y: number; s: number; on: boolean }> {
      const L = this.L;
      if (!L) return [];
      const on = this.expired ? 0 : Math.min(this.count, this.capacity);
      const s = Math.max(1.5, L.led.cell * 0.62);
      return Array.from({ length: Math.max(1, this.capacity) }, (_, i) => ({
        x: L.led.x + (i % L.led.cols) * L.led.cell,
        y: L.led.y + Math.floor(i / L.led.cols) * L.led.cell,
        s,
        on: i < on,
      }));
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
    /** The post is in the locker: the bus and the lit LEDs blink once. Never looped. */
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
    square(x: number, y: number, s: number): Record<string, string> {
      return { width: `${s}px`, height: `${s}px`, transform: `translate(${x - s / 2}px, ${y - s / 2}px)` };
    },
    rect(r: Rect): Record<string, string> {
      return { width: `${r.w}px`, transform: `translate(${r.x}px, ${r.y}px)` };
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
  --idle: var(--pd-color-border);
}
.drawing {
  position: absolute;
  inset: 0;
}
.grid-dot {
  fill: var(--pd-color-border-subtle);
}
.leg {
  fill: var(--pd-color-border-strong);
}
.silk {
  font-family: var(--pd-font-mono);
  font-size: calc(var(--f) * 0.82);
  letter-spacing: 0.06em;
  fill: var(--pd-color-text-muted);
}
.seg {
  stroke: var(--idle);
  stroke-width: 2;
}
.v-projector .seg {
  stroke-width: 3;
}
.seg.lit {
  stroke: var(--ink);
  stroke-width: 4;
}
.v-projector .seg.lit {
  stroke-width: 7;
}
.p-danger .seg.lit {
  stroke: var(--pd-color-danger);
}
.p-done .seg.lit {
  stroke: var(--pd-color-success);
}
.bus {
  fill: none;
  stroke: var(--idle);
  stroke-width: 2;
  stroke-dasharray: 4 3;
}
.bus.lit {
  stroke: var(--ink);
  stroke-dasharray: none;
}
.led {
  fill: none;
  stroke: var(--pd-color-border);
  stroke-width: 1;
  transition: fill var(--pd-motion-medium) steps(2, end);
}
.led.on {
  fill: var(--ink);
  stroke: var(--ink);
}
/* A post landed: lit LEDs flicker off once, in short runs, then still. */
.leds.glint .led.on {
  animation: flicker 160ms steps(1, end) calc(var(--i) * 14ms) 1;
}
@keyframes flicker {
  0% {
    fill: transparent;
  }
}

.chip {
  position: absolute;
  left: 0;
  top: 0;
  display: grid;
  place-items: center;
  border: 2px solid var(--pd-color-text);
  background: var(--pd-color-bg);
}
.v-projector .chip {
  border-width: 4px;
}
.host {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  border-color: var(--pd-color-surface-inverse);
}
.chip-word {
  font-weight: 800;
  font-size: calc(var(--f) * 1.05);
  letter-spacing: 0.08em;
}
.v-strip .chip-word {
  font-size: 8px;
  letter-spacing: 0;
}
.v-projector .chip-word {
  font-size: calc(var(--f) * 1.2);
}
.pin1 {
  position: absolute;
  left: 4px;
  top: 4px;
  width: 5px;
  height: 5px;
  background: currentColor;
}
.v-strip .pin1 {
  display: none;
}
/* The locker: a secure chip, double-walled. */
.locker {
  outline: 2px solid var(--pd-color-text);
  outline-offset: 3px;
}
.v-strip .locker {
  outline-offset: 2px;
  outline-width: 1px;
}
.locker.bump {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  transition: background-color 0s, color 0s;
}
.locker.empty {
  border-style: dashed;
  outline-style: dashed;
  color: var(--pd-color-text-secondary);
}
.kept {
  position: absolute;
  right: -9px;
  bottom: -9px;
  min-width: 17px;
  padding: 0 3px;
  font-size: 10px;
  line-height: 15px;
  text-align: center;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  border: 1.5px solid var(--pd-color-text);
  font-variant-numeric: tabular-nums;
}
.v-projector .kept {
  font-size: var(--f);
  line-height: 1.3;
  right: -14px;
  bottom: -14px;
}
.label {
  position: absolute;
  left: 0;
  top: 0;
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
  position: absolute;
  left: 0;
  top: 0;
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
  position: absolute;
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

/* Ended: calmer. Expired: everything off. */
.ended .seg,
.ended .bus {
  stroke-dasharray: 2 4;
}
.ended .led.on {
  fill: var(--pd-color-text-secondary);
  stroke: var(--pd-color-text-secondary);
}
.ended .host {
  background: var(--pd-color-text-secondary);
  border-color: var(--pd-color-text-secondary);
}
.expired .drawing,
.expired .host {
  opacity: 0.45;
}

@media (prefers-reduced-motion: reduce) {
  .leds.glint .led.on,
  .drop {
    animation: none;
  }
  .led {
    transition: none;
  }
}
</style>
