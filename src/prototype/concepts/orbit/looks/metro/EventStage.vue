<template>
  <div ref="root" class="ev-metro" :class="[`v-${variant}`, `p-${event.phase}`, { reduced, glint, vertical }]" :style="vars" role="img" :aria-label="summary">
    <template v-if="box.w > 0">
      <svg class="map" :width="box.w" :height="box.h" :viewBox="`0 0 ${box.w} ${box.h}`" aria-hidden="true">
        <!-- Branches: the audience lines, fanning out of the locker at 45° -->
        <g class="branches">
          <polyline v-for="(b, i) in net.branches" :key="`b${i}`" class="branch" :points="line(b.pts)" />
        </g>
        <!-- Audience: one anonymous tick per place, lit as people join -->
        <g v-if="!expired" class="aud">
          <rect v-for="(s, i) in net.seats" :key="i" class="seat" :class="{ on: i < lit }"
            :x="s.x - net.tick.w / 2" :y="s.y - net.tick.h / 2" :width="net.tick.w" :height="net.tick.h" />
        </g>
        <!-- Trunk: host to locker, eight stops; uploads light it stop by stop -->
        <g class="trunk" :class="[`t-${trunkTone}`, { active: trunkTone !== 'idle' }]">
          <polyline class="track" :points="line(net.trunk)" />
          <polyline v-if="trunkTone !== 'idle'" class="core" :points="line(net.trunk)" />
          <polyline v-for="(s, i) in trunkSegs" :key="`s${i}`" class="lit" :class="{ on: s.on }" :points="s.points" />
          <rect v-for="(t, i) in trunkStops" :key="`t${i}`" class="stop" :class="{ on: t.on }"
            :x="t.x - stopSize / 2" :y="t.y - stopSize / 2" :width="stopSize" :height="stopSize" />
        </g>
      </svg>

      <!-- Host: the terminus -->
      <div class="host" aria-hidden="true" :style="place(net.host.x, net.host.y)">
        <span class="host-mark"><PIcon name="send" :size="Math.round(net.hostSize * 0.5)" /></span>
        <span v-if="variant !== 'strip'" class="host-name">{{ centreLabel.toUpperCase() }}</span>
      </div>

      <!-- The locker: an interchange, encrypted, on our server -->
      <div class="locker" :class="{ bump, empty: expired }" aria-hidden="true" :style="place(net.locker.x, net.locker.y)">
        <span class="locker-mark" :style="{ width: `${net.locker.w}px`, height: `${net.locker.h}px` }">
          <PIcon name="lock" :size="Math.round(Math.min(net.locker.w, net.locker.h) * 0.42)" />
        </span>
        <span v-if="!expired && kept > 0 && variant === 'strip'" class="kept" :style="{ transform: `translate(${-net.locker.w / 2 - 4}px, ${-net.locker.h / 2 - 6}px) translate(-100%, -50%)` }">{{ kept }}</span>
        <span v-if="variant !== 'strip'" class="locker-name" :style="lockerNameStyle">LOCKER<b v-if="!expired && kept > 0" class="kept-n">{{ kept }}</b></span>
      </div>
      <p class="locker-label" aria-hidden="true" :style="labelBox">
        <template v-if="expired"><b>Deleted · nothing kept</b></template>
        <template v-else>
          <b>Encrypted · kept until it’s deleted</b>
          <span v-if="event.files === 'live' && variant !== 'strip'" class="live">Files pass through live, not kept</span>
        </template>
      </p>

      <!-- A post on its way to the locker -->
      <div v-if="train" :key="train.id" class="train" :class="`st-${train.state}`" aria-hidden="true" :style="place(train.x, train.y)">
        <span class="car"></span>
        <span class="cargo"><PIcon :name="train.icon" :size="cargoSize" /></span>
        <span v-if="train.more > 0" class="more">+{{ train.more }}</span>
      </div>

      <!-- Attendee: a new post leaves the locker down the middle branch, stop by stop -->
      <div v-for="d in dropViews" :key="d.key" class="train drop" aria-hidden="true" :style="place(d.x, d.y)">
        <span class="car"></span>
        <span class="cargo"><PIcon name="text" :size="cargoSize" /></span>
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
import { at, layoutEventNet, transpose, polyline, slice, stops, STOPS, type EventNet, type EventNetOptions } from "./metroGeometry";
import type { Point } from "../../geometry";

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export type StageVariant = "full" | "compact" | "strip" | "projector";

interface TrainView extends Point {
  id: string;
  state: "moving" | "settle" | "failed";
  icon: IconName;
  more: number;
}

interface Drop {
  key: number;
  stop: number;
}

export default defineComponent({
  components: { PIcon },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    variant: { type: String as PropType<StageVariant>, default: "full" },
    /** "You" in the host view, "Host" elsewhere. */
    centreLabel: { type: String, default: "Host" },
    capacity: { type: Number, required: true },
    /** Attendee: bump to send a new post out of the locker. */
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
      drops: [] as Drop[],
      reduced: false,
      timers: [] as Array<ReturnType<typeof setTimeout>>,
    };
  },
  computed: {
    expired(): boolean {
      return this.event.phase === "expired";
    },
    /** One unit = 1 % of the stage height, for the projector. */
    u(): number {
      return this.box.h / 100;
    },
    options(): EventNetOptions {
      const capacity = this.capacity;
      // "h" is the width across the branches, "w" the length along them, whichever way the network runs.
      const [w, h] = this.vertical ? [this.box.h, this.box.w] : [this.box.w, this.box.h];
      switch (this.variant) {
        case "strip":
          return { capacity, branches: 3, pad: 6, hostSize: 22, lockerW: 24, lockerAt: Math.max(0.36, 128 / w), port: 7 };
        case "compact":
          return h < 170
            ? { capacity, branches: 3, pad: 8, hostSize: 26, lockerW: 30, lockerAt: Math.max(0.38, 150 / w), port: 9 }
            : { capacity, branches: clamp(Math.round((h - 20) / 56), 3, 5), pad: 10, hostSize: 30, lockerW: 34, lockerAt: Math.max(0.4, 160 / w), port: 10 };
        case "projector": {
          const u = this.u;
          return { capacity, branches: 5, pad: Math.round(4 * u), hostSize: Math.round(9 * u), lockerW: Math.round(11 * u), lockerAt: 0.38, port: Math.round(4 * u) };
        }
        default:
          return { capacity, branches: clamp(Math.round((h - 32) / 72), 3, 7), pad: 16, hostSize: 36, lockerW: 42, lockerAt: Math.max(0.36, 210 / w), port: 12 };
      }
    },
    /** Tall boxes (a phone column, a narrow host panel) run the network top to bottom. */
    vertical(): boolean {
      return (this.variant === "full" || this.variant === "compact") && this.box.h > this.box.w * 1.1;
    },
    net(): EventNet {
      if (this.vertical) return transpose(layoutEventNet(this.box.h, this.box.w, this.options));
      return layoutEventNet(this.box.w, this.box.h, this.options);
    },
    stopSize(): number {
      if (this.variant === "projector") return Math.round(2.2 * this.u);
      return this.variant === "strip" ? 6 : 8;
    },
    cargoSize(): number {
      if (this.variant === "projector") return Math.round(2.6 * this.u);
      return this.variant === "strip" ? 10 : 12;
    },
    vars(): Record<string, string> {
      const rail = this.variant === "projector" ? Math.max(4, Math.round(1.1 * this.u)) : this.variant === "strip" ? 3 : 4;
      const label = this.variant === "projector" ? Math.max(14, Math.round(2.9 * this.u)) : this.variant === "strip" ? 9.5 : 11;
      const car = this.variant === "projector" ? Math.round(4.6 * this.u) : this.variant === "strip" ? 22 : 30;
      return { "--rail": `${rail}px`, "--label": `${label}px`, "--car": `${car}px`, "--host": `${this.net.hostSize}px` };
    },
    /** How many audience ticks are lit: the throttled count, never more than there are places. */
    lit(): number {
      return Math.min(this.count, this.capacity);
    },
    /** The locker line sits under the trunk, between host and locker. */
    lockerNameStyle(): Record<string, string> {
      const { w, h } = this.net.locker;
      if (this.vertical) return { transform: `translate(${-w / 2 - 8}px, -50%) translateX(-100%)` };
      return { transform: `translate(-50%, ${-h / 2 - 6}px) translateY(-100%)` };
    },
    labelBox(): Record<string, string> {
      if (this.vertical) {
        const left = this.net.host.x + this.net.hostSize / 2 + 10;
        const top = this.net.host.y - this.net.hostSize / 2;
        return { left: `${left}px`, top: `${top}px`, width: `${Math.max(90, Math.min(220, this.box.w - left - 8))}px` };
      }
      const left = Math.max(2, this.net.host.x - this.net.hostSize / 2);
      const right = this.net.locker.x + (this.variant === "strip" ? this.net.locker.w / 2 : 0);
      const gap = this.variant === "strip" ? 8 : Math.max(this.net.hostSize, this.net.locker.h) / 2 + 8;
      const top = this.net.host.y + (this.variant === "strip" ? this.net.hostSize / 2 + 4 : gap);
      return { left: `${left}px`, top: `${top}px`, width: `${Math.max(90, right - left)}px` };
    },
    /** Posts kept in the locker. Live files pass through and aren't. */
    kept(): number {
      return this.event.posts.filter((p) => p.post?.state === "posted" && !(this.event.files === "live" && p.files?.length)).length;
    },
    states(): Record<string, string> {
      const out: Record<string, string> = {};
      for (const p of this.event.posts) out[p.id] = p.post?.state ?? "posted";
      return out;
    },
    posting(): ProtoPaste[] {
      return this.event.posts.filter((p) => p.post?.state === "posting");
    },
    trainStop(): number {
      const t = this.train;
      if (!t) return 0;
      if (t.state === "settle") return STOPS;
      const p = this.event.posts.find((x) => x.id === t.id);
      return Math.floor((p?.post?.progress ?? 0) * STOPS);
    },
    trunkTone(): "idle" | "accent" | "danger" {
      if (!this.train) return "idle";
      return this.train.state === "failed" ? "danger" : "accent";
    },
    trunkSegs(): Array<{ points: string; on: boolean }> {
      const lit = this.train ? this.trainStop : 0;
      return Array.from({ length: STOPS }, (_, i) => ({ points: polyline(slice(this.net.trunk, i / STOPS, (i + 1) / STOPS)), on: i < lit }));
    },
    trunkStops(): Array<Point & { on: boolean }> {
      const lit = this.train ? this.trainStop : 0;
      return stops(this.net.trunk).map((s, i) => ({ x: s.x, y: s.y, on: i + 1 <= lit }));
    },
    train(): TrainView | null {
      const trunk = this.net.trunk;
      const make = (p: ProtoPaste, state: TrainView["state"], stop: number): TrainView => {
        const pos = state === "settle" ? { x: this.net.locker.x, y: this.net.locker.y } : at(trunk, stop / STOPS);
        return { id: p.id, state, x: pos.x, y: pos.y, icon: state === "failed" ? "alert" : kindIcon(p.kind), more: state === "moving" ? this.posting.length - 1 : 0 };
      };
      const newest = this.posting[this.posting.length - 1];
      if (newest) return make(newest, "moving", Math.floor((newest.post?.progress ?? 0) * STOPS));
      const byId = (id: string) => this.event.posts.find((p) => p.id === id);
      const settle = Object.keys(this.settling).map(byId).filter((p): p is ProtoPaste => !!p).pop();
      if (settle) return make(settle, "settle", STOPS);
      const failed = Object.keys(this.failed).map(byId).filter((p): p is ProtoPaste => !!p).pop();
      if (failed) return make(failed, "failed", Math.floor((failed.post?.progress ?? 0) * STOPS));
      return null;
    },
    dropViews(): Array<Point & { key: number }> {
      const mid = this.net.branches[Math.floor(this.net.branches.length / 2)];
      if (!mid) return [];
      return this.drops.map((d) => ({ key: d.key, ...at(mid.pts, d.stop / STOPS) }));
    },
    summary(): string {
      if (this.expired) return "The event was deleted. Nothing is kept.";
      const who = this.centreLabel === "You" ? "Your posts go" : "The host’s posts go";
      const people = this.event.attendees === 1 ? "1 person connected" : `${this.event.attendees} people connected`;
      const live = this.event.files === "live" ? " Files pass through live and aren’t kept." : "";
      const posting = this.posting[this.posting.length - 1];
      const now = posting ? ` Posting ${postTitle(posting)}, ${Math.round((posting.post?.progress ?? 0) * 100)}%.` : "";
      return `${who} to a locker on our server, encrypted, and are kept until the event is deleted. ${this.kept} posts kept. ${people} fetch from it.${live}${now}`;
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
          this.after(this.reduced ? 300 : 600, () => delete this.settling[id]);
          this.after(this.reduced ? 0 : 260, () => this.settled());
        } else if (state === "refused") {
          this.failed[id] = Date.now();
          this.after(3200, () => delete this.failed[id]);
        }
      }
    },
    dropKey() {
      this.flashLocker();
      if (this.reduced) return;
      const d: Drop = { key: Date.now(), stop: 0 };
      this.drops.push(d);
      const hop = () => {
        const live = this.drops.find((x) => x.key === d.key);
        if (!live) return;
        if (live.stop >= STOPS) {
          this.drops = this.drops.filter((x) => x.key !== d.key);
          return;
        }
        live.stop++;
        this.after(80, hop);
      };
      this.after(80, hop);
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
    flashLocker() {
      this.bump = false;
      this.$nextTick(() => {
        this.bump = true;
        this.after(500, () => (this.bump = false));
      });
    },
    /** The post is in the locker: the locker flashes and the branches light once. Never looped. */
    settled() {
      this.flashLocker();
      this.glint = false;
      this.$nextTick(() => {
        this.glint = true;
        this.after(900, () => (this.glint = false));
      });
    },
    line(pts: Point[]): string {
      return polyline(pts);
    },
    place(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x}px, ${y}px)` };
    },
  },
});
</script>

<style scoped>
.ev-metro {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  font-family: var(--pd-font-mono);
  color: var(--pd-color-text);
  --ink: var(--pd-color-text);
  --line: var(--pd-color-border-strong, var(--pd-color-text-secondary));
  /* Inverse video. Text-on-bg rather than surface-inverse so it also holds on screens that only set the base colours (the projector). */
  --lit: var(--pd-color-text);
  --on-lit: var(--pd-color-bg);
  container-type: size;
}
.map {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.branch,
.track,
.core,
.lit {
  fill: none;
  stroke-linejoin: miter;
  stroke-linecap: butt;
}
.branch {
  stroke: var(--line);
  stroke-width: calc(var(--rail) - 1px);
  transition: stroke-width var(--pd-motion-short) steps(1, end);
}
.track {
  stroke: var(--line);
  stroke-width: calc(var(--rail) + 1px);
}
.trunk.active .track {
  stroke: var(--ink);
  stroke-width: calc(var(--rail) + 5px);
}
.core {
  stroke: var(--pd-color-bg);
  stroke-width: calc(var(--rail) - 1px);
}
.lit {
  stroke: transparent;
  stroke-width: calc(var(--rail) + 5px);
  transition: stroke 120ms linear;
}
.lit.on {
  stroke: var(--lit);
}
.t-danger .lit.on {
  stroke: var(--pd-color-danger);
}
.stop {
  fill: var(--pd-color-bg);
  stroke: var(--line);
  stroke-width: 1.75;
}
.stop.on {
  fill: var(--lit);
  stroke: var(--lit);
}
.t-danger .stop.on {
  fill: var(--pd-color-danger);
  stroke: var(--pd-color-danger);
}
.seat {
  fill: var(--pd-color-bg);
  stroke: var(--pd-color-border);
  stroke-width: 1;
  /* A place lights when someone takes it: a crossfade, at most once a second. */
  transition: fill var(--pd-motion-medium) var(--pd-motion-ease-standard), stroke var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.seat.on {
  fill: var(--lit);
  stroke: var(--lit);
}
.v-strip .seat {
  stroke-width: 0.75;
}
/* The post landed: every branch thickens for a moment, once. */
.glint .branch {
  stroke-width: calc(var(--rail) + 2px);
}

/* ---------- Host and locker ---------- */
.host,
.locker,
.train {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
}
.host-mark {
  position: absolute;
  translate: -50% -50%;
  width: var(--host);
  height: var(--host);
  display: grid;
  place-items: center;
  background: var(--lit);
  color: var(--on-lit);
}
.host-name {
  position: absolute;
  translate: -50% -100%;
  top: calc(var(--host) / -2 - 4px);
  font-size: var(--label);
  font-weight: 800;
  letter-spacing: 0.16em;
  white-space: nowrap;
}
.locker-mark {
  position: absolute;
  translate: -50% -50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-bg);
  color: var(--ink);
  box-shadow: inset 0 0 0 calc(var(--rail) - 1px) var(--ink);
}
.locker.bump .locker-mark {
  animation: invert 420ms steps(1, end);
}
.locker.empty .locker-mark {
  box-shadow: none;
  outline: 2px dashed var(--pd-color-text-secondary);
  outline-offset: -2px;
  color: var(--pd-color-text-secondary);
}
.locker-name {
  position: absolute;
  left: 0;
  top: 0;
  font-size: var(--label);
  font-weight: 800;
  letter-spacing: 0.16em;
  white-space: nowrap;
  background: var(--pd-color-bg);
  padding: 0 2px;
}
.kept-n {
  margin-left: 0.4em;
  padding: 0 0.3em;
  background: var(--lit);
  color: var(--on-lit);
  font-variant-numeric: tabular-nums;
}
.kept {
  position: absolute;
  left: 0;
  top: 0;
  min-width: 16px;
  padding: 0 4px;
  font-size: calc(var(--label) - 1px);
  font-weight: 800;
  line-height: 1.45;
  text-align: center;
  background: var(--lit);
  color: var(--on-lit);
  font-variant-numeric: tabular-nums;
}
.locker-label {
  position: absolute;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--label);
  line-height: 1.3;
  color: var(--pd-color-text-secondary);
}
.locker-label b {
  color: var(--ink);
  font-weight: 700;
}
.live {
  color: var(--pd-color-text-secondary);
}

.vertical .host-name {
  top: 0;
  left: calc(var(--host) / -2 - 8px);
  translate: -100% -50%;
}

/* ---------- Train ---------- */
.train {
  z-index: 2;
  transition: transform 220ms var(--pd-motion-ease-standard), opacity var(--pd-motion-short);
}
.car {
  position: absolute;
  width: var(--car);
  height: calc(var(--car) * 0.58);
  translate: -50% -50%;
  background: var(--lit);
  box-shadow: 0 0 0 2px var(--pd-color-bg);
}
.cargo {
  position: absolute;
  translate: -50% -50%;
  display: grid;
  place-items: center;
  color: var(--on-lit);
}
.st-failed .car {
  background: var(--pd-color-danger);
}
.st-failed .cargo {
  color: var(--pd-color-on-danger);
}
.st-settle .car,
.st-settle .cargo {
  opacity: 0;
  transition: opacity 360ms var(--pd-motion-ease-exit) 120ms;
}
.more {
  position: absolute;
  left: calc(var(--car) / 2 - 4px);
  top: calc(var(--car) * -0.29 - 16px);
  padding: 0 4px;
  font-size: 10px;
  font-weight: 800;
  line-height: 15px;
  background: var(--lit);
  color: var(--on-lit);
}
.drop {
  transition: transform 80ms steps(1, end);
}
.drop .car {
  background: var(--pd-color-bg);
  box-shadow: inset 0 0 0 2px var(--lit), 0 0 0 2px var(--pd-color-bg);
}
.drop .cargo {
  color: var(--lit);
}

/* ---------- Phases ---------- */
.p-ended .branch,
.p-ended .track {
  stroke-dasharray: 3 5;
  stroke: var(--pd-color-text-secondary);
}
.p-ended .seat.on {
  fill: var(--pd-color-text-secondary);
  stroke: var(--pd-color-text-secondary);
}
.p-ended .host-mark {
  background: var(--pd-color-text-secondary);
}
.p-expired .branch,
.p-expired .track {
  stroke-dasharray: 1 6;
  stroke: color-mix(in oklab, var(--pd-color-text-secondary) 60%, transparent);
}
.p-expired .stop {
  stroke: color-mix(in oklab, var(--pd-color-text-secondary) 60%, transparent);
}
.p-expired .host-mark {
  background: transparent;
  color: var(--pd-color-text-secondary);
  outline: 2px dashed var(--pd-color-text-secondary);
  outline-offset: -2px;
}
.p-connecting .track,
.p-connecting .branch {
  stroke-dasharray: 6 5;
}

/* ---------- Projector: a big, crisp diagram ---------- */
.v-projector .stop {
  stroke-width: 2.5;
}
.v-projector .seat {
  stroke-width: 1.5;
}
.v-projector .more {
  font-size: 2cqh;
  line-height: 1.4;
}

@keyframes invert {
  0% {
    background: var(--lit);
    color: var(--on-lit);
  }
}

@media (prefers-reduced-motion: reduce) {
  .train,
  .st-settle .car,
  .st-settle .cargo {
    transition: opacity 150ms linear;
  }
  .seat {
    transition: fill 150ms linear, stroke 150ms linear;
  }
  .locker.bump .locker-mark {
    animation: none;
  }
}
</style>
