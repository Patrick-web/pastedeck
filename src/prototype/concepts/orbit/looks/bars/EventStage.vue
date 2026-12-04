<template>
  <div ref="root" class="ev" :class="[`v-${variant}`, { reduced, gone: expired, ended: event.phase === 'ended' }]" role="img" :aria-label="summary" :style="vars">
    <div v-if="box.w > 0" class="shift" :style="{ transform: `translateX(${shift}px)` }">
      <div class="baseline" aria-hidden="true" :style="{ left: `${g.pad - 4}px`, width: `${used - 2 * g.pad + 8}px`, top: `${g.base}px` }"></div>

      <!-- POSTING: the host's upload, one bar per 8 MB part -->
      <div class="grp" aria-hidden="true" :style="{ left: `${g.xPost}px`, top: `${g.top}px`, width: `${g.postW}px` }">
        <span class="stack" :style="{ height: `${g.stackH}px` }">
          <span v-for="b in postBars" :key="b.i" class="bar" :class="b.cls"></span>
        </span>
      </div>
      <div class="lbl post-lbl" aria-hidden="true" :style="{ left: `${g.xPost + g.postW / 2}px`, top: `${g.base + g.lblGap}px` }">
        <b>{{ centreLabel.toUpperCase() }}</b>
        <span v-if="postWord" :class="postTone">{{ postWord }}</span>
      </div>

      <!-- The one straight line, host to locker, in the same steps -->
      <div class="wire" aria-hidden="true" :style="{ left: `${g.xPost + g.postW + 3}px`, width: `${g.conn - 6}px`, top: `${g.top + g.stackH / 2}px` }">
        <i v-for="(on, i) in wireSteps" :key="i" :class="{ on, danger: on && postState === 'failed' }"></i>
      </div>

      <!-- LOCKER: one bar per kept post -->
      <div class="grp locker" :class="{ bump }" aria-hidden="true" :style="{ left: `${g.xLock}px`, top: `${g.top}px`, width: `${g.lockW}px` }">
        <b v-if="!expired && variant !== 'strip'" class="kept">{{ kept }}</b>
        <span class="stack bottom" :class="{ empty: expired }" :style="{ height: `${g.stackH}px` }">
          <span v-for="i in lockerBars" :key="i" class="bar lit" :class="{ newest: i === lockerBars }" :style="{ height: `${g.lockBarH}px` }"></span>
        </span>
        <span v-for="d in drops" :key="d" class="drop"></span>
      </div>
      <div class="lbl lock-lbl" aria-hidden="true" :style="{ left: `${g.xLock}px`, top: `${g.base + g.lblGap}px`, width: `${g.lockLblW}px` }">
        <template v-if="expired"><b>Deleted · nothing kept</b></template>
        <template v-else>
          <b>{{ variant === "strip" ? `LOCKER · ${kept}` : "LOCKER" }}</b>
          <span>Encrypted · kept until it’s deleted</span>
          <span v-if="event.files === 'live' && variant !== 'strip'">Files pass through live, not kept</span>
        </template>
      </div>

      <!-- AUDIENCE: one cell per person, up to capacity -->
      <div class="aud" :class="{ glint }" aria-hidden="true" :style="audStyle">
        <span v-for="i in cells" :key="i" class="cell" :class="{ on: i <= shown }"></span>
      </div>
      <div class="lbl aud-lbl" aria-hidden="true" :style="{ left: `${g.xAud}px`, top: `${g.base + g.lblGap}px` }">
        <b>AUDIENCE</b>
        <span v-if="!expired"><CountFade :value="event.attendees" /> {{ variant === "strip" ? `/ ${capacity}` : "CONNECTED" }}</span>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import CountFade from "../../CountFade.vue";
import { SecondThrottle } from "../../eventGeometry";
import { postTitle, type ProtoEvent } from "../../../../mock-event";
import type { ProtoPaste } from "../../../../mock";

type Variant = "full" | "compact" | "strip" | "projector";
const PART = 8_000_000;
const LIVE_STEP = 1_200_000;
const MAX_STEPS = 12;

interface Geo {
  pad: number;
  top: number;
  base: number;
  stackH: number;
  lblGap: number;
  postW: number;
  conn: number;
  xPost: number;
  xLock: number;
  lockW: number;
  lockLblW: number;
  lockBarH: number;
  lockMax: number;
  xAud: number;
  audW: number;
}

const bytesOf = (p: ProtoPaste) => p.files?.reduce((s, f) => s + f.size, 0) ?? 0;

export default defineComponent({
  components: { CountFade },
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
      shown: this.event.attendees,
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
    /** One unit: 1 px on screens, more on a projector so it reads from the back of the room. */
    u(): number {
      return this.variant === "projector" ? Math.max(1.3, Math.min(this.box.h / 260, this.box.w / 480)) : 1;
    },
    vars(): Record<string, string> {
      const fs = { full: 11, compact: 10, strip: 9.5, projector: 12 }[this.variant] * this.u;
      return { "--fs": `${fs}px`, "--u": String(this.u) };
    },
    g(): Geo {
      const u = this.u;
      const v = this.variant;
      const pad = (v === "strip" ? 8 : v === "compact" ? 10 : 18) * u;
      const labelH = (v === "strip" ? 30 : v === "compact" ? 46 : 60) * u;
      const countH = v === "strip" ? 0 : 16 * u;
      const lblGap = 5 * u;
      const stackH = Math.max(24, Math.min(v === "projector" ? 9999 : 220, this.box.h - 2 * pad - labelH - countH));
      const top = Math.max(pad + countH, (this.box.h - stackH - labelH - countH) / 2 + countH);
      const postW = (v === "strip" ? 16 : v === "compact" ? 22 : 30) * u;
      const conn = (v === "strip" ? 20 : v === "compact" ? 34 : 56) * u;
      const lockW = (v === "strip" ? 26 : v === "compact" ? 36 : 54) * u;
      const lockLblW = (v === "strip" ? 112 : v === "compact" ? 132 : 176) * u;
      const xPost = pad;
      const xLock = xPost + postW + conn;
      const xAud = xLock + Math.max(lockW, lockLblW) + (v === "strip" ? 10 : 22) * u;
      const audW = Math.max(30, this.box.w - pad - xAud);
      const gap = 2;
      const lockMax = Math.max(1, Math.floor((stackH + gap) / (3 + gap)));
      const n = Math.min(lockMax, Math.max(1, this.kept));
      const lockBarH = Math.min(14 * u, (stackH - gap * (n - 1)) / n);
      return { pad, top, base: top + stackH + 1, stackH, lblGap, postW, conn, xPost, xLock, lockW, lockLblW, lockBarH, lockMax, xAud, audW };
    },
    /** Posts kept in the locker. Live files pass through and aren't. */
    kept(): number {
      return this.event.posts.filter((p) => p.post?.state === "posted" && !(this.event.files === "live" && p.files?.length)).length;
    },
    lockerBars(): number {
      return this.expired ? 0 : Math.min(this.kept, this.g.lockMax);
    },
    current(): ProtoPaste | null {
      const posting = this.event.posts.filter((p) => p.post?.state === "posting").pop();
      if (posting) return posting;
      const byId = (id: string) => this.event.posts.find((p) => p.id === id);
      const settle = Object.keys(this.settling).map(byId).filter((p): p is ProtoPaste => !!p).pop();
      if (settle) return settle;
      return Object.keys(this.failed).map(byId).filter((p): p is ProtoPaste => !!p).pop() ?? null;
    },
    postState(): "idle" | "posting" | "posted" | "failed" {
      const p = this.current;
      if (!p) return "idle";
      if (p.post?.state === "refused") return "failed";
      return p.post?.state === "posting" ? "posting" : "posted";
    },
    /** Steps for the current post: real 8 MB parts when files are stored. */
    parts(): { total: number; done: number; exact: boolean } {
      const p = this.current;
      if (!p) return { total: 1, done: 0, exact: false };
      const bytes = bytesOf(p);
      const t = this.postState === "posted" ? 1 : (p.post?.progress ?? 0);
      if (!bytes) return { total: 1, done: t >= 1 ? 1 : 0, exact: false };
      const step = this.event.files === "live" ? LIVE_STEP : PART;
      const real = Math.ceil(bytes / step);
      if (real <= MAX_STEPS) return { total: real, done: Math.min(real, Math.floor((t * bytes) / step + 1e-6)), exact: this.event.files !== "live" };
      return { total: MAX_STEPS, done: Math.floor(t * MAX_STEPS + 1e-6), exact: false };
    },
    postBars(): Array<{ i: number; cls: string[] }> {
      const { total, done } = this.parts;
      const tone = this.postState === "failed" ? "danger" : "lit";
      return Array.from({ length: total }, (_, top) => {
        const i = total - 1 - top;
        const cls = this.postState === "idle" ? ["idle"] : i < done ? [tone] : [];
        return { i, cls };
      });
    },
    wireSteps(): boolean[] {
      const n = this.variant === "strip" ? 3 : 5;
      const { total, done } = this.parts;
      if (this.postState === "idle") return Array.from({ length: n }, () => false);
      const lit = this.postState === "posted" ? n : Math.floor((done / total) * n + 1e-6);
      return Array.from({ length: n }, (_, i) => i < lit);
    },
    postWord(): string {
      if (this.postState === "failed") return "REFUSED";
      if (this.postState === "posted") return "POSTED";
      if (this.postState !== "posting") return "";
      const { total, done, exact } = this.parts;
      if (exact && total > 1) return `${done}/${total}`;
      return `${Math.round((this.current?.post?.progress ?? 0) * 100)}%`;
    },
    postTone(): string {
      return this.postState === "failed" ? "warn" : "strong";
    },
    cells(): number {
      return this.expired ? 0 : this.capacity;
    },
    /** Centre the whole row in wide boxes. */
    used(): number {
      return this.g.xAud + this.grid.cols * this.grid.cell + (this.grid.cols - 1) * this.grid.gap + this.g.pad;
    },
    shift(): number {
      return Math.max(0, Math.floor((this.box.w - this.used) / 2));
    },
    grid(): { cols: number; rows: number; cell: number; gap: number } {
      const cap = Math.max(1, this.capacity);
      const gap = this.variant === "projector" ? 2 * this.u : this.capacity > 120 ? 1 : 2;
      const w = this.g.audW;
      const h = this.g.stackH;
      let best = { cols: cap, cell: 0 };
      for (let cols = 1; cols <= cap; cols++) {
        const rows = Math.ceil(cap / cols);
        const cell = Math.min((w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows);
        if (cell > best.cell) best = { cols, cell };
      }
      const max = (this.variant === "strip" ? 8 : this.variant === "compact" ? 11 : 16) * this.u;
      const cell = Math.max(1.5, Math.floor(Math.min(best.cell, max) * 2) / 2);
      return { cols: best.cols, rows: Math.ceil(cap / best.cols), cell, gap };
    },
    audStyle(): Record<string, string> {
      const { cols, rows, cell, gap } = this.grid;
      return {
        left: `${this.g.xAud}px`,
        top: `${this.g.base - 1 - rows * cell - (rows - 1) * gap}px`,
        gridTemplateColumns: `repeat(${cols}, ${cell}px)`,
        gridAutoRows: `${cell}px`,
        gap: `${gap}px`,
      };
    },
    states(): Record<string, string> {
      const out: Record<string, string> = {};
      for (const p of this.event.posts) out[p.id] = p.post?.state ?? "posted";
      return out;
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
          this.after(900, () => delete this.settling[id]);
          this.settled();
        } else if (state === "refused") {
          this.failed[id] = Date.now();
          this.after(3200, () => delete this.failed[id]);
        }
      }
    },
    dropKey() {
      if (!this.reduced) {
        const key = Date.now();
        this.drops.push(key);
        this.after(900, () => (this.drops = this.drops.filter((d) => d !== key)));
      }
      this.settled();
    },
  },
  created() {
    this.throttle = new SecondThrottle((n) => (this.shown = n));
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
    /** The newest locker bar blinks once and the audience catches one glint. Never looped. */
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
  },
});
</script>

<style scoped>
.ev {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  font-family: var(--pd-font-mono);
  font-size: var(--fs);
  line-height: 1.3;
  color: var(--pd-color-text);
  --edge: var(--pd-color-border-subtle);
  --bw: calc(1px * var(--u));
}
.shift {
  position: absolute;
  inset: 0;
}
.shift > * {
  position: absolute;
}
.baseline {
  height: 0;
  border-top: var(--bw) solid var(--pd-color-text);
}
.stack {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
}
.stack.bottom {
  justify-content: flex-end;
}
.stack.empty {
  outline: 1px dashed var(--edge);
}
.grp .bar {
  flex: 1 1 0;
  min-height: 2px;
  box-shadow: inset 0 0 0 var(--bw) var(--edge);
  transition: background-color 90ms linear;
}
.locker .bar {
  flex: none;
}
.bar.idle {
  box-shadow: none;
  outline: var(--bw) dashed var(--edge);
  outline-offset: -1px;
}
.bar.lit {
  background: var(--pd-color-surface-inverse);
  box-shadow: none;
}
.bar.danger {
  background: var(--pd-color-danger);
  box-shadow: none;
}
.locker.bump .bar.newest {
  animation: blink 900ms steps(1, end) 1;
}
@keyframes blink {
  0%,
  66% {
    background: transparent;
    box-shadow: inset 0 0 0 var(--bw) var(--pd-color-surface-inverse);
  }
  33% {
    background: var(--pd-color-surface-inverse);
  }
}
.kept {
  position: absolute;
  bottom: 100%;
  margin-bottom: 2px;
  left: 0;
  width: 100%;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.wire {
  display: flex;
  gap: 3px;
  height: 0;
}
.wire i {
  flex: 1;
  height: 0;
  border-top: var(--bw) dashed var(--edge);
}
.wire i.on {
  border-top: calc(3px * var(--u)) solid var(--pd-color-surface-inverse);
  translate: 0 -1px;
}
.wire i.on.danger {
  border-top-color: var(--pd-color-danger);
}
.drop {
  position: absolute;
  left: 50%;
  top: 100%;
  width: 8px;
  height: 8px;
  margin-left: -4px;
  background: var(--pd-color-surface-inverse);
  animation: fall 820ms linear forwards;
}
@keyframes fall {
  to {
    translate: 0 40px;
    opacity: 0;
  }
}

/* Labels */
.lbl {
  display: flex;
  flex-direction: column;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
}
.lbl b {
  color: var(--pd-color-text);
  font-weight: 700;
  letter-spacing: 0.03em;
}
.post-lbl {
  translate: -50% 0;
  align-items: center;
}
.lock-lbl {
  white-space: normal;
}
.lbl .strong {
  color: var(--pd-color-text);
  font-variant-numeric: tabular-nums;
}
.lbl .warn {
  color: var(--pd-color-danger);
  font-weight: 700;
}
.v-strip .lbl {
  line-height: 1.2;
}

/* Audience */
.aud {
  display: grid;
  /* Fill from the baseline up, left to right. */
  transform: scaleY(-1);
}
.cell {
  box-shadow: inset 0 0 0 var(--bw) var(--pd-color-border-subtle);
  transition: background-color var(--pd-motion-medium) linear, box-shadow var(--pd-motion-medium) linear;
}
.cell.on {
  background: var(--pd-color-surface-inverse);
  box-shadow: none;
}
.aud.glint .cell.on {
  animation: glint 600ms steps(1, end) 1;
}
@keyframes glint {
  50% {
    background: transparent;
    box-shadow: inset 0 0 0 var(--bw) var(--pd-color-surface-inverse);
  }
}

/* Ended and deleted: calmer */
.ended .cell.on,
.ended .bar.lit {
  background: var(--pd-color-text-secondary);
}
.ended .baseline {
  border-top-style: dashed;
}
.gone .baseline {
  border-top: 1px dashed var(--edge);
}
.gone .lbl b {
  color: var(--pd-color-text-secondary);
}

@media (prefers-reduced-motion: reduce) {
  .bar,
  .cell {
    transition: none;
  }
  .aud.glint .cell.on {
    animation: none;
  }
}
</style>
