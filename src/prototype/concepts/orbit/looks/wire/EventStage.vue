<template>
  <div ref="root" class="ev" :class="[`v-${variant}`, { gone: expired, ended, gl: mode === 'gl' && canDrag, dragging }]" role="img" :aria-label="summary"
    @pointerdown="dragStart" @pointermove="dragMove" @pointerup="dragEnd" @pointercancel="dragEnd">
    <canvas v-show="mode === 'gl'" ref="canvas" class="layer" :style="{ width: `${box.w}px`, height: `${box.h}px` }" aria-hidden="true"></canvas>
    <template v-if="box.w > 0">
      <WireSvg v-if="mode === 'svg'" :lines="model.lines" :frame="frame" :muted="ended" />

      <div class="tag host" aria-hidden="true" :style="tagStyle(tags.host)">
        <b>{{ centreLabel.toUpperCase() }}</b>
        <span v-if="postWord && variant !== 'strip'" :class="postTone">{{ postWord }}</span>
      </div>

      <div class="tag locker" aria-hidden="true" :style="tagStyle(tags.locker)">
        <template v-if="expired"><b>Deleted · nothing kept</b></template>
        <template v-else>
          <b v-if="variant !== 'strip'">LOCKER · {{ kept }}</b>
          <span>Encrypted · kept until it’s deleted</span>
          <span v-if="event.files === 'live' && variant !== 'strip'">Files pass through live, not kept</span>
        </template>
      </div>

      <span v-for="d in drops" :key="d" class="drop" aria-hidden="true" :style="{ transform: `translate(${lockerFootPt.x}px, ${lockerFootPt.y}px)` }"></span>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from "vue";
import { SecondThrottle } from "../../eventGeometry";
import { postTitle, type ProtoEvent } from "../../../../mock-event";
import type { ProtoPaste } from "../../../../mock";
import WireSvg from "./WireSvg.vue";
import { WireGL } from "./renderer";
import { buildEvent, type EventModel } from "./eventScene";
import { canUseWebGL, fit, project, type Frame, type View } from "./scene";

type Variant = "full" | "compact" | "strip" | "projector";
const PART = 8_000_000;
const LIVE_STEP = 1_200_000;
const MAX_STEPS = 12;

const VIEWS: Record<Variant, View> = {
  full: { theta: 28, phi: 40 },
  compact: { theta: 28, phi: 34 },
  strip: { theta: 0, phi: 40 },
  projector: { theta: 22, phi: 36 },
};

const bytesOf = (p: ProtoPaste) => p.files?.reduce((s, f) => s + f.size, 0) ?? 0;

export default defineComponent({
  components: { WireSvg },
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
      people: this.event.attendees,
      throttle: null as SecondThrottle | null,
      observer: null as ResizeObserver | null,
      themeWatch: null as MutationObserver | null,
      settling: {} as Record<string, number>,
      failed: {} as Record<string, number>,
      drops: [] as number[],
      reduced: false,
      mode: "svg" as "svg" | "gl",
      gl: null as WireGL | null,
      raf: 0,
      linesDirty: true,
      drag: { theta: 0, phi: 0 },
      dragFrom: null as { x: number; y: number; theta: number; phi: number; id: number } | null,
      dragging: false,
      timers: [] as Array<ReturnType<typeof setTimeout>>,
    };
  },
  computed: {
    expired(): boolean {
      return this.event.phase === "expired";
    },
    ended(): boolean {
      return this.event.phase === "ended" || this.expired;
    },
    /** The projector's camera never moves; the thin strip is no place for dragging either. */
    canDrag(): boolean {
      return this.variant === "full" || this.variant === "compact";
    },
    view(): View {
      const v = VIEWS[this.variant];
      // Tall boxes look down more steeply, so the hall fills them.
      const tall = this.box.h > this.box.w * 0.8 && this.variant !== "strip";
      const base = tall ? { theta: v.theta * 0.6, phi: v.phi + 16 } : v;
      if (this.mode !== "gl" || !this.canDrag) return base;
      return { theta: base.theta + this.drag.theta, phi: Math.min(70, Math.max(10, base.phi + this.drag.phi)) };
    },
    kept(): number {
      return this.event.posts.filter((p) => p.post?.state === "posted" && !(this.event.files === "live" && p.files?.length)).length;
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
    /** Upload steps: real 8 MB parts when files are stored. */
    parts(): { total: number; done: number; exact: boolean } {
      const p = this.current;
      if (!p) return { total: 6, done: 0, exact: false };
      const bytes = bytesOf(p);
      const t = this.postState === "posted" ? 1 : (p.post?.progress ?? 0);
      if (!bytes) return { total: 1, done: t >= 1 ? 1 : 0, exact: false };
      const step = this.event.files === "live" ? LIVE_STEP : PART;
      const real = Math.ceil(bytes / step);
      if (real <= MAX_STEPS) return { total: real, done: Math.min(real, Math.floor((t * bytes) / step + 1e-6)), exact: this.event.files !== "live" };
      return { total: MAX_STEPS, done: Math.floor(t * MAX_STEPS + 1e-6), exact: false };
    },
    postWord(): string {
      if (this.postState === "failed") return "REFUSED";
      if (this.postState === "posted") return "POSTED";
      if (this.postState !== "posting") return "";
      const { total, done, exact } = this.parts;
      if (exact && total > 1) return `POSTING ${done}/${total}`;
      return `POSTING ${Math.round((this.current?.post?.progress ?? 0) * 100)}%`;
    },
    postTone(): string {
      return this.postState === "failed" ? "warn" : "strong";
    },
    model(): EventModel {
      const { total, done } = this.parts;
      return buildEvent({
        capacity: this.capacity,
        people: this.people,
        kept: this.kept,
        steps: total,
        lit: this.postState === "posted" ? total : done,
        tone: this.postState === "failed" ? "danger" : this.postState === "posted" ? "ok" : "lit",
        expired: this.expired,
        shallow: this.variant === "strip",
      });
    },
    frame(): Frame {
      const v = this.variant;
      const pads = {
        full: { l: 10, r: 10, t: 52, b: 8 },
        compact: { l: 8, r: 8, t: 44, b: 4 },
        strip: { l: 6, r: 6, t: 18, b: 4 },
        projector: { l: 10, r: 10, t: 0.18 * this.box.h, b: 8 },
      }[v];
      const pts = [this.model.bounds, ...Object.entries(this.model.lines).filter(([k]) => k !== "grid").map(([, x]) => x)];
      return fit(pts, Math.max(1, this.box.w), Math.max(1, this.box.h), pads, this.view, 400);
    },
    hostPt(): { x: number; y: number } {
      return project(this.frame, this.model.host);
    },
    lockerPt(): { x: number; y: number } {
      return project(this.frame, this.model.locker);
    },
    /** Labels above the host and the locker, kept inside the box and clear of each other. */
    tags(): { host: { x: number; y: number; w: number }; locker: { x: number; y: number; w: number } } {
      const width = (chars: number) => Math.min(this.box.w - 8, chars * this.fs * 0.6 + 12);
      const lw = width(this.lockerChars);
      const lx = Math.min(Math.max(4, this.lockerPt.x - lw / 2), this.box.w - lw - 4);
      const hw = width(this.hostChars);
      let hx = Math.max(4, this.hostPt.x - hw / 2);
      if (hx + hw > lx - 6) hx = Math.max(4, lx - 6 - hw);
      return { host: { x: hx, y: this.hostPt.y, w: hw }, locker: { x: lx, y: this.lockerPt.y, w: lw } };
    },
    lockerFootPt(): { x: number; y: number } {
      return project(this.frame, this.model.lockerFoot);
    },
    hostChars(): number {
      return Math.max(this.centreLabel.length, this.variant === "strip" ? 0 : this.postWord.length);
    },
    lockerChars(): number {
      if (this.expired) return 22;
      return this.event.files === "live" && this.variant !== "strip" ? 33 : 35;
    },
    fs(): number {
      if (this.variant === "projector") return Math.max(13, Math.round(this.box.h * 0.045));
      return this.variant === "strip" ? 10 : 11;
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
    states(): Record<string, string> {
      const out: Record<string, string> = {};
      for (const p of this.event.posts) out[p.id] = p.post?.state ?? "posted";
      return out;
    },
  },
  watch: {
    "event.attendees"(n: number) {
      this.throttle?.push(n);
    },
    model() {
      this.linesDirty = true;
      this.requestDraw();
    },
    frame() {
      this.requestDraw();
    },
    ended() {
      this.requestDraw();
    },
    reduced(now: boolean) {
      if (now) this.useSvg();
      else this.tryGL();
    },
    states(now: Record<string, string>, before: Record<string, string>) {
      for (const [id, state] of Object.entries(now)) {
        if (before[id] !== "posting") continue;
        if (state === "posted") {
          this.settling[id] = Date.now();
          this.after(900, () => delete this.settling[id]);
        } else if (state === "refused") {
          this.failed[id] = Date.now();
          this.after(3200, () => delete this.failed[id]);
        }
      }
    },
    dropKey() {
      if (this.reduced) return;
      const key = Date.now();
      this.drops.push(key);
      this.after(900, () => (this.drops = this.drops.filter((d) => d !== key)));
    },
  },
  created() {
    this.throttle = new SecondThrottle((n) => (this.people = n));
  },
  mounted() {
    const root = this.$refs.root as HTMLElement;
    this.observer = new ResizeObserver(([entry]) => {
      if (entry) this.box = { w: Math.round(entry.contentRect.width), h: Math.round(entry.contentRect.height) };
    });
    this.observer.observe(root);
    this.themeWatch = new MutationObserver(() => this.requestDraw());
    for (let el = root.parentElement; el; el = el.parentElement) {
      this.themeWatch.observe(el, { attributes: true, attributeFilter: ["style", "class", "data-scheme", "data-skin", "data-theme"] });
    }
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", this.requestDraw);
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;
    media.addEventListener("change", (e) => (this.reduced = e.matches));
    if (!this.reduced) this.tryGL();
  },
  beforeUnmount() {
    this.observer?.disconnect();
    this.themeWatch?.disconnect();
    this.throttle?.stop();
    cancelAnimationFrame(this.raf);
    matchMedia("(prefers-color-scheme: dark)").removeEventListener("change", this.requestDraw);
    for (const t of this.timers) clearTimeout(t);
    this.useSvg();
  },
  methods: {
    after(ms: number, fn: () => void) {
      const t = setTimeout(() => {
        this.timers = this.timers.filter((x) => x !== t);
        fn();
      }, ms);
      this.timers.push(t);
    },
    tryGL() {
      if (this.gl || !canUseWebGL()) return;
      const canvas = this.$refs.canvas as HTMLCanvasElement | undefined;
      if (!canvas) return;
      WireGL.create(canvas).then((gl) => {
        if (this.reduced || !this.$refs.root) {
          gl.dispose();
          return;
        }
        this.gl = markRaw(gl);
        this.mode = "gl";
        this.linesDirty = true;
        this.requestDraw();
      }, () => (this.mode = "svg"));
    },
    useSvg() {
      this.gl?.dispose();
      this.gl = null;
      this.mode = "svg";
    },
    /** One frame, on demand. Nothing renders while idle. */
    requestDraw() {
      if (this.raf || !this.gl) return;
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        const gl = this.gl;
        const root = this.$refs.root as HTMLElement | undefined;
        if (!gl || !root || this.box.w === 0) return;
        if (this.linesDirty) {
          gl.setLines(this.model.lines);
          this.linesDirty = false;
        }
        gl.render(this.frame, root, this.ended);
      });
    },
    dragStart(e: PointerEvent) {
      if (this.mode !== "gl" || !this.canDrag) return;
      this.dragFrom = { x: e.clientX, y: e.clientY, theta: this.drag.theta, phi: this.drag.phi, id: e.pointerId };
      try {
        (this.$refs.root as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointers can't be captured.
      }
    },
    dragMove(e: PointerEvent) {
      const d = this.dragFrom;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!this.dragging && Math.hypot(dx, dy) < 4) return;
      this.dragging = true;
      this.drag = { theta: Math.min(35, Math.max(-35, d.theta - dx * 0.3)), phi: Math.min(25, Math.max(-12, d.phi + dy * 0.2)) };
    },
    dragEnd(e: PointerEvent) {
      if (!this.dragFrom || this.dragFrom.id !== e.pointerId) return;
      this.dragFrom = null;
      this.dragging = false;
    },
    tagStyle(t: { x: number; y: number; w: number }): Record<string, string> {
      return { width: `${t.w}px`, fontSize: `${this.fs}px`, transform: `translate(${t.x}px, ${t.y - 6}px) translateY(-100%)` };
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
  user-select: none;
  -webkit-user-select: none;
}
.ev.gl {
  cursor: grab;
  touch-action: none;
}
.ev.dragging {
  cursor: grabbing;
}
.layer {
  position: absolute;
  left: 0;
  top: 0;
}
.tag,
.drop {
  position: absolute;
  left: 0;
  top: 0;
}
.tag {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  line-height: 1.25;
  color: var(--pd-color-text-secondary);
  pointer-events: none;
}
.tag > * {
  padding: 0 3px;
  background: var(--pd-color-bg);
}
.tag b {
  color: var(--pd-color-text);
  font-weight: 700;
  letter-spacing: 0.03em;
  font-variant-numeric: tabular-nums;
}
.tag .strong {
  color: var(--pd-color-text);
  font-variant-numeric: tabular-nums;
}
.tag .warn {
  color: var(--pd-color-danger);
  font-weight: 700;
}
.v-strip .tag {
  line-height: 1.15;
}
.gone .tag b,
.ended .tag b {
  color: var(--pd-color-text-secondary);
}
.drop {
  width: 8px;
  height: 8px;
  margin: -4px 0 0 -4px;
  background: var(--pd-color-surface-inverse);
  animation: fall 820ms linear forwards;
}
@keyframes fall {
  to {
    translate: 0 48px;
    opacity: 0;
  }
}
</style>
