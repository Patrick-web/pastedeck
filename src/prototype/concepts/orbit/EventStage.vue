<template>
  <div ref="root" class="ev-stage" :class="[`v-${variant}`, { reduced, gone: expired, ended: event.phase === 'ended' }]"
    role="img" :aria-label="summary">
    <template v-if="box.w > 0">
      <svg class="sky" :width="box.w" :height="box.h" :viewBox="`0 0 ${box.w} ${box.h}`" aria-hidden="true">
        <!-- Orbit guides: drawn, never moving -->
        <ellipse v-for="(r, i) in layout.rings" :key="`g${i}`" class="guide" :cx="layout.cx" :cy="layout.cy" :rx="r" :ry="r * layout.flatten" />
        <ellipse class="guide inner" :cx="layout.cx" :cy="layout.cy" :rx="layout.locker.rx" :ry="layout.locker.rx * layout.flatten" />
        <!-- The one line: host to the locker. Attendees fetch from the locker; no lines to them. -->
        <line class="spoke" :class="{ busy: !!flight }" :x1="spoke.x0" :y1="spoke.y0" :x2="spoke.x1" :y2="spoke.y1" />
        <line v-if="flight && flight.state === 'moving'" class="spoke-fill" :x1="spoke.x0" :y1="spoke.y0" :x2="flight.x" :y2="flight.y" />
        <!-- Audience: one dot per person, anonymous, in a fixed fill order -->
        <TransitionGroup tag="g" name="dot" class="aud" :class="{ glint }">
          <circle v-for="(d, i) in dots" :key="i" class="dot" :cx="d.x" :cy="d.y" :r="d.r" :style="{ '--ring': d.ring }" />
        </TransitionGroup>
      </svg>

      <!-- Host in the middle -->
      <div class="host" aria-hidden="true" :style="place(layout.cx, layout.cy)">
        <span class="host-disc" :style="{ width: `${hostR * 2}px`, height: `${hostR * 2}px` }">
          <PIcon name="send" :size="Math.round(hostR * 0.8)" />
        </span>
        <span v-if="variant !== 'strip'" class="host-name">{{ centreLabel }}</span>
      </div>

      <!-- The locker: our server's store, encrypted -->
      <div class="locker" :class="{ bump, empty: expired, 'label-left': labelLeft }" aria-hidden="true" :style="place(layout.locker.x, layout.locker.y)">
        <span class="box" :style="{ width: `${lockerW}px`, height: `${lockerW * 0.78}px` }">
          <PIcon name="lock" :size="Math.round(lockerW * 0.36)" />
          <b v-if="!expired && kept > 0" class="kept">{{ kept }}</b>
        </span>
        <span class="locker-label" :style="{ '--shift': `${labelShift}px` }">
          <template v-if="expired">Deleted · nothing kept</template>
          <template v-else>
            <b>Encrypted · kept until it’s deleted</b>
            <span v-if="event.files === 'live' && variant !== 'strip'">Files pass through live, not kept</span>
          </template>
        </span>
      </div>

      <!-- A post on its way to the locker: position is bytes uploaded, not time -->
      <div v-if="flight" :key="flight.id" class="flight" :class="`st-${flight.state}`" aria-hidden="true" :style="place(flight.x, flight.y)">
        <span class="head"><PIcon :name="flight.icon" :size="variant === 'strip' ? 10 : 13" /></span>
        <span v-if="flight.more > 0" class="more">+{{ flight.more }}</span>
      </div>

      <!-- Attendee: a new post drops from the locker into the feed below -->
      <div v-for="d in drops" :key="d" class="drop" aria-hidden="true"
        :style="{ ...place(layout.locker.x, layout.locker.y), '--fall': `${box.h - layout.locker.y + 34}px` }">
        <span class="head"><PIcon name="text" :size="10" /></span>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import type { IconName } from "../../parts/icons";
import { postTitle, type ProtoEvent } from "../../mock-event";
import type { PasteKind, ProtoPaste } from "../../mock";
import { along, layoutEvent, SecondThrottle, type DotSlot, type EventLayout } from "./eventGeometry";
import { springEasing } from "./geometry";

export type StageVariant = "full" | "compact" | "strip" | "projector";

const SHAPE: Record<StageVariant, { flatten: number; lockerAngle: number; pad: number; rings: number }> = {
  full: { flatten: 0.86, lockerAngle: -40, pad: 18, rings: 4 },
  compact: { flatten: 0.52, lockerAngle: 0, pad: 10, rings: 3 },
  strip: { flatten: 0.27, lockerAngle: 192, pad: 6, rings: 3 },
  projector: { flatten: 0.62, lockerAngle: -32, pad: 12, rings: 4 },
};

interface FlightView {
  id: string;
  state: "moving" | "settle" | "failed";
  x: number;
  y: number;
  icon: IconName;
  more: number;
}

const kindIcon = (kind: PasteKind): IconName =>
  ({ text: "text", otp: "text", markdown: "text", link: "link", code: "code", image: "image", file: "file" } as const)[kind];

export default defineComponent({
  components: { PIcon },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    variant: { type: String as PropType<StageVariant>, default: "full" },
    /** "You" in the host view, "Host" elsewhere. */
    centreLabel: { type: String, default: "Host" },
    capacity: { type: Number, required: true },
    /** Attendee: bump to drop a new post from the locker into the feed. */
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
    shape(): (typeof SHAPE)[StageVariant] {
      return SHAPE[this.variant];
    },
    layout(): EventLayout {
      return layoutEvent(this.box.w, this.box.h, { flatten: this.shape.flatten, lockerAngle: this.shape.lockerAngle, pad: this.shape.pad, capacity: this.capacity, ringCount: this.shape.rings });
    },
    hostR(): number {
      if (this.variant === "strip") return 13;
      if (this.variant === "compact") return 20;
      return Math.max(20, Math.min(34, this.layout.rx * 0.12));
    },
    lockerW(): number {
      if (this.variant === "strip") return 26;
      if (this.variant === "compact") return 38;
      return Math.max(40, Math.min(64, this.layout.rx * 0.24));
    },
    /** Under the locker on small stages, nudged sideways so it never leaves the stage. */
    labelShift(): number {
      if (this.variant !== "compact" && this.variant !== "strip") return 0;
      const half = this.variant === "strip" ? 62 : 78;
      const x = this.layout.locker.x;
      return Math.min(Math.max(x, half + 4), this.box.w - half - 4) - x;
    },
    labelLeft(): boolean {
      return this.layout.locker.x < this.layout.cx;
    },
    spoke(): ReturnType<typeof along> {
      const host = { x: this.layout.cx, y: this.layout.cy };
      return along(host, this.layout.locker, this.hostR + 5, this.lockerW * 0.5 + 6, 1);
    },
    dots(): DotSlot[] {
      return this.expired ? [] : this.layout.slots.slice(0, Math.min(this.count, this.capacity));
    },
    /** Posts that are kept in the locker. Live files pass through and aren't. */
    kept(): number {
      return this.event.posts.filter((p) => p.post?.state === "posted" && !(this.event.files === "live" && p.files?.length)).length;
    },
    states(): Record<string, string> {
      const out: Record<string, string> = {};
      for (const p of this.event.posts) out[p.id] = p.post?.state ?? "posted";
      return out;
    },
    flight(): FlightView | null {
      const posting = this.event.posts.filter((p) => p.post?.state === "posting");
      const host = { x: this.layout.cx, y: this.layout.cy };
      const make = (p: ProtoPaste, state: FlightView["state"], t: number): FlightView => {
        const at = along(host, this.layout.locker, this.hostR + 5, this.lockerW * 0.5 + 6, t);
        const pos = state === "settle" ? this.layout.locker : at;
        return { id: p.id, state, x: pos.x, y: pos.y, icon: state === "failed" ? "alert" : kindIcon(p.kind), more: state === "moving" ? posting.length - 1 : 0 };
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
          this.after(this.reduced ? 300 : 650, () => delete this.settling[id]);
          this.after(this.reduced ? 0 : 320, () => this.settled());
        } else if (state === "refused") {
          this.failed[id] = Date.now();
          this.after(3200, () => delete this.failed[id]);
        }
      }
    },
    dropKey() {
      if (this.reduced) {
        this.settled();
        return;
      }
      const key = Date.now();
      this.drops.push(key);
      this.after(900, () => (this.drops = this.drops.filter((d) => d !== key)));
      this.bump = false;
      this.$nextTick(() => {
        this.bump = true;
        this.after(500, () => (this.bump = false));
      });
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
    // Signature's settle spring, except on a projector (M20: no bounce at 3 m).
    const css = getComputedStyle(root);
    const spring = springEasing(Number(css.getPropertyValue("--pd-motion-spring-stiffness")), Number(css.getPropertyValue("--pd-motion-spring-damping")));
    root.style.setProperty("--settle", this.variant === "projector" ? "var(--pd-motion-ease-standard)" : spring.easing);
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
    /** The post is in the locker: it settles, and the audience catches one soft glint. Once, never looped. */
    settled() {
      this.bump = false;
      this.glint = false;
      this.$nextTick(() => {
        this.bump = true;
        this.glint = true;
        this.after(1400, () => {
          this.bump = false;
          this.glint = false;
        });
      });
    },
    place(x: number, y: number): Record<string, string> {
      return { transform: `translate(${x}px, ${y}px)` };
    },
  },
});
</script>

<style scoped>
.ev-stage {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  color: var(--pd-color-text);
  --settle: var(--pd-motion-ease-standard);
}
.sky {
  position: absolute;
  inset: 0;
  overflow: visible;
}
.guide {
  fill: none;
  stroke: color-mix(in oklab, var(--pd-color-text-secondary) 16%, transparent);
  stroke-width: 1;
}
.guide.inner {
  stroke-dasharray: 3 4;
  stroke: color-mix(in oklab, var(--pd-color-text-secondary) 26%, transparent);
}
.spoke {
  stroke: color-mix(in oklab, var(--pd-color-text-secondary) 45%, transparent);
  stroke-width: 2;
  stroke-linecap: round;
}
.spoke-fill {
  stroke: var(--pd-color-accent);
  stroke-width: 3;
  stroke-linecap: round;
}
.dot {
  fill: color-mix(in oklab, var(--pd-color-accent) 55%, var(--pd-color-text-secondary));
  transform-box: fill-box;
  transform-origin: center;
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
/* Transform only while entering, so TransitionGroup never FLIPs dots when the stage resizes. */
.dot-enter-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard), transform var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.dot-enter-from {
  opacity: 0;
  transform: scale(0.3);
}
.dot-leave-to {
  opacity: 0;
}
.dot-leave-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-exit);
}
/* One soft glint, inner ring first, then still. */
.aud.glint .dot {
  animation: glint 700ms var(--pd-motion-ease-standard) calc(var(--ring) * 90ms) 1 backwards;
}
@keyframes glint {
  0%,
  100% {
    fill: color-mix(in oklab, var(--pd-color-accent) 55%, var(--pd-color-text-secondary));
  }
  40% {
    fill: var(--pd-color-accent);
  }
}

.host,
.locker,
.flight,
.drop {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
}
.host-disc {
  position: absolute;
  left: 0;
  top: 0;
  translate: -50% -50%;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  box-shadow: 0 0 0 6px color-mix(in oklab, var(--pd-color-accent) 14%, transparent), 0 8px 24px color-mix(in oklab, var(--pd-color-accent) 28%, transparent);
}
.host-name {
  position: absolute;
  top: 0;
  translate: -50% 0;
  margin-top: 26px;
  font-family: var(--pd-font-display);
  font-weight: 700;
  font-size: var(--pd-type-footnote-size);
  white-space: nowrap;
  padding: 0 6px;
  border-radius: 999px;
  background: color-mix(in oklab, var(--pd-color-bg) 80%, transparent);
}
.v-full .host-name,
.v-projector .host-name {
  margin-top: 40px;
}
.box {
  position: absolute;
  left: 0;
  top: 0;
  translate: -50% -50%;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: var(--pd-color-surface-raised);
  color: var(--pd-color-text);
  box-shadow: inset 0 0 0 2px var(--pd-color-text-secondary), 0 6px 18px color-mix(in oklab, var(--pd-color-text) 14%, transparent);
  transition: scale var(--pd-motion-medium) var(--settle);
}
.locker.bump .box {
  animation: settle 520ms var(--settle) 1;
}
@keyframes settle {
  30% {
    scale: 1.12;
  }
}
.locker.empty .box {
  background: transparent;
  box-shadow: inset 0 0 0 1.5px color-mix(in oklab, var(--pd-color-text-secondary) 50%, transparent);
  color: var(--pd-color-text-secondary);
}
.kept {
  position: absolute;
  right: -8px;
  top: -8px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  font-size: 11px;
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.locker-label {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
  width: max-content;
  max-width: 190px;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  color: var(--pd-color-text-secondary);
  translate: 40px -50%;
  padding: 3px 8px;
  border-radius: 8px;
  background: color-mix(in oklab, var(--pd-color-bg) 92%, transparent);
  box-shadow: 0 0 0 1px var(--pd-color-border);
}
.locker-label b {
  color: var(--pd-color-text);
  font-weight: 650;
}
.locker.label-left .locker-label {
  translate: calc(-100% - 22px) -50%;
  text-align: right;
}
.v-compact .locker-label {
  translate: calc(-50% + var(--shift)) calc(-100% - 22px);
  max-width: 156px;
  text-align: center;
  padding: 2px 8px;
}
.v-compact .locker.label-left .locker-label {
  translate: calc(-50% + var(--shift)) calc(-100% - 22px);
  text-align: center;
}
.v-strip .locker-label,
.v-strip .locker.label-left .locker-label {
  translate: calc(-50% + var(--shift)) 16px;
  font-size: 10.5px;
  line-height: 13px;
  max-width: 120px;
  text-align: center;
  padding: 1px 6px;
}
.v-strip .locker-label b {
  font-weight: 600;
}
.v-strip .kept {
  min-width: 15px;
  height: 15px;
  line-height: 15px;
  font-size: 9.5px;
  right: -7px;
  top: -7px;
}
.v-projector .locker-label {
  font-size: 2.3cqh;
  line-height: 1.25;
  max-width: 26cqh;
  translate: 5.5cqh -50%;
}
.v-projector .host-name {
  font-size: 2.3cqh;
}

/* The post on its way */
.flight {
  z-index: 2;
  transition: transform 140ms linear;
}
.head {
  position: absolute;
  width: 24px;
  height: 24px;
  left: -12px;
  top: -12px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  box-shadow: 0 0 0 4px color-mix(in oklab, var(--pd-color-accent) 22%, transparent);
}
.v-strip .head {
  width: 18px;
  height: 18px;
  left: -9px;
  top: -9px;
  border-radius: 6px;
}
.st-settle {
  transition: transform var(--pd-motion-medium) var(--settle);
}
.st-settle .head {
  animation: into 560ms var(--pd-motion-ease-exit) forwards;
}
@keyframes into {
  to {
    scale: 0.3;
    opacity: 0;
  }
}
.st-failed .head {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
  box-shadow: 0 0 0 4px color-mix(in oklab, var(--pd-color-danger) 22%, transparent);
}
.more {
  position: absolute;
  left: 8px;
  top: -22px;
  padding: 0 5px;
  border-radius: 8px;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
}
.drop {
  z-index: 3;
  animation: fall 820ms var(--pd-motion-ease-enter) forwards;
}
.drop .head {
  width: 18px;
  height: 18px;
  left: -9px;
  top: -9px;
  border-radius: 6px;
}
@keyframes fall {
  to {
    translate: 0 var(--fall);
    opacity: 0;
  }
}
.ended .dot,
.gone .dot {
  opacity: 0.45;
}
.ended .spoke {
  stroke-dasharray: 2 5;
}

@media (prefers-reduced-motion: reduce) {
  .flight,
  .st-settle {
    transition: none;
  }
  .st-settle .head {
    animation: fade 150ms linear forwards;
  }
  .dot,
  .dot-enter-active,
  .dot-leave-active {
    transition: opacity 150ms linear;
  }
  .dot-enter-from {
    transform: none;
  }
  .aud.glint .dot,
  .locker.bump .box {
    animation: none;
  }
}
@keyframes fade {
  to {
    opacity: 0;
  }
}
</style>
