<template>
  <div ref="root" class="presenter" :class="{ idle, dark }" :style="colours" data-test="presenter" tabindex="-1"
    @mousemove="wake">
    <div v-if="!gone" ref="qr" class="qr-wrap" :class="{ chip: chipOn }">
      <PQr :value="event.attendeeLink" label="QR code for this event's link" level="L" :chip="details.projector" crop chip-label="SCAN TO JOIN" />
    </div>

    <!-- Board detail 30: traces from the QR chip's pins to the count and the latest post. -->
    <svg v-if="wired" class="wires" :width="box.w" :height="box.h" aria-hidden="true">
      <g v-for="t in traces" :key="t.key">
        <polyline class="wire" :points="t.points" :stroke-width="box.stroke" />
        <rect class="via" :x="t.via.x - box.via / 2" :y="t.via.y - box.via / 2" :width="box.via" :height="box.via" />
        <rect class="via-hole" :x="t.via.x - box.via / 6" :y="t.via.y - box.via / 6" :width="box.via / 3" :height="box.via / 3" />
      </g>
    </svg>

    <div class="side" :class="{ wide: gone, wired }">
      <h1 class="cta">{{ gone ? "Event ended" : "Scan to get everything I share" }}</h1>
      <p v-if="!gone" class="addr">{{ hostName }}</p>

      <div class="orbit-box">
        <CircuitEvent :event="event" variant="projector" :capacity="capacity" centre-label="Host" />
      </div>

      <div v-if="!gone" ref="count" class="count-row">
        <Transition name="xf">
          <p :key="countLine" class="count" :class="{ waiting: count === 0 }">
            <template v-if="count === 0">Waiting for people to join</template>
            <template v-else><span class="dot-live" aria-hidden="true"></span><b>{{ count }}</b> <span class="count-word">connected</span></template>
          </p>
        </Transition>
        <p v-if="event.phase === 'live' && count >= capacity" class="full">Full for now</p>
        <p v-if="event.phase === 'ended'" class="ended-line">Ended · deleted {{ deletedAt }}</p>
      </div>

      <div v-if="!gone" ref="latest" class="latest-row">
        <Transition name="xf">
          <p :key="latestKey" class="latest">
            <template v-if="latest">
              <span class="latest-label">Latest</span>
              <PIcon :name="latestIcon" :size="28" class="latest-icon" />
              <span class="latest-title" dir="auto">{{ latestTitle }}</span>
              <span class="latest-time">· {{ latestTime }}</span>
            </template>
            <span v-else class="latest-none">Nothing posted yet</span>
          </p>
        </Transition>
      </div>
    </div>

    <p class="hint" :class="{ shown: hint }" aria-hidden="true">P to close · F full screen</p>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import PQr from "../../parts/PQr.vue";
import type { IconName } from "../../parts/icons";
import { cssVariables, skinTokens, type Scheme } from "../../../design/tokens";
import { hierarchyVars, terminalTokens, themeFor, themeState } from "./terminal";
import { relativeTime, type ProtoPaste } from "../../mock";
import { expiresAt, PLAN, postTitle, type ProtoEvent } from "../../mock-event";
import CircuitEvent from "./circuit/EventStage.vue";
import { SecondThrottle } from "./throttle";
import { details } from "../../details";

interface Trace {
  key: string;
  points: string;
  via: { x: number; y: number };
}
interface Pt {
  x: number;
  y: number;
}

/**
 * A 0°/45°/90° route from a pin to the left edge of a row. "right" leaves sideways from a
 * right-hand pin; "down" leaves from a bottom pin and turns right.
 */
function route(s: Pt, t: Pt, exit: "right" | "down"): Pt[] {
  const dx = t.x - s.x;
  const dy = t.y - s.y;
  if (exit === "down") {
    const d = Math.max(0, Math.min(dx * 0.6, dy));
    return [s, { x: s.x, y: t.y - d }, { x: s.x + d, y: t.y }, t];
  }
  if (Math.abs(dy) < 0.5) return [s, t];
  if (dx < Math.abs(dy)) {
    const mx = s.x + dx / 2;
    return [s, { x: mx, y: s.y }, { x: mx, y: t.y }, t];
  }
  const a = (dx - Math.abs(dy)) / 3;
  return [s, { x: s.x + a, y: s.y }, { x: s.x + a + Math.abs(dy), y: t.y }, t];
}

/**
 * The projected view (events.md "Presenter view"). Nothing private: no host link, composer,
 * usage, controls or notices. Sizes are in container-height units (cqh), the prototype's
 * stand-in for the presenting window's vh.
 */
export default defineComponent({
  components: { CircuitEvent, PIcon, PQr },
  setup: () => ({ details }),
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
  },
  emits: ["close"],
  data() {
    return {
      count: this.event.attendees,
      throttle: null as SecondThrottle | null,
      now: Date.now(),
      hint: true,
      idle: false,
      dark: false,
      timers: { hint: 0, idle: 0, tick: 0 } as Record<"hint" | "idle" | "tick", ReturnType<typeof setTimeout> | 0>,
      traces: [] as Trace[],
      box: { w: 0, h: 0, stroke: 2, via: 10 },
      resize: null as ResizeObserver | null,
    };
  },
  computed: {
    capacity(): number {
      return PLAN.maxAttendees;
    },
    gone(): boolean {
      return this.event.phase === "expired";
    },
    chipOn(): boolean {
      return this.details.qr || this.details.projector;
    },
    wired(): boolean {
      return this.details.projector && !this.gone;
    },
    hostName(): string {
      return location.host;
    },
    /** The Orbit theme, light by default for projectors (D switches to dark); fixed-scheme themes keep theirs. */
    colours(): Record<string, string> {
      const hue = Number(new URLSearchParams(location.search).get("hue") ?? 0) || 0;
      const scheme: Scheme = this.dark ? "dark" : "light";
      const tokens = skinTokens("signature", { scheme, hue, contrastMore: true });
      const theme = themeFor(themeState.theme, scheme, tokens);
      const vars = { ...cssVariables(terminalTokens(tokens, theme)), ...hierarchyVars(theme) };
      return Object.fromEntries(Object.entries(vars).filter(([k]) => k.startsWith("--pd-color-")));
    },
    countLine(): string {
      return this.count === 0 ? "waiting" : `n${this.count}`;
    },
    latest(): ProtoPaste | null {
      const posted = this.event.posts.filter((p) => p.post?.state !== "posting" && p.post?.state !== "refused");
      return posted[posted.length - 1] ?? null;
    },
    latestKey(): string {
      return this.latest?.id ?? "none";
    },
    latestTitle(): string {
      return this.latest ? postTitle(this.latest) : "";
    },
    latestTime(): string {
      return this.latest ? relativeTime(this.latest.at, this.now).toLowerCase() : "";
    },
    latestIcon(): IconName {
      const kind = this.latest?.kind ?? "text";
      return ({ text: "text", otp: "text", markdown: "text", link: "link", code: "code", image: "image", file: "file" } as const)[kind];
    },
    deletedAt(): string {
      return new Date(expiresAt(this.event)).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
    },
  },
  watch: {
    "event.attendees"(n: number) {
      this.throttle?.push(n);
    },
    wired: "rewire",
    chipOn: "rewire",
    latestKey: "rewire",
    countLine: "rewire",
  },
  created() {
    this.throttle = new SecondThrottle((n) => (this.count = n));
  },
  mounted() {
    this.wake();
    this.timers.tick = setInterval(() => (this.now = Date.now()), 15_000);
    (this.$refs.root as HTMLElement).focus({ preventScroll: true });
    addEventListener("keydown", this.onKey);
    this.resize = new ResizeObserver(() => this.measure());
    this.resize.observe(this.$refs.root as HTMLElement);
    this.rewire();
  },
  beforeUnmount() {
    this.throttle?.stop();
    if (this.timers.hint) clearTimeout(this.timers.hint);
    if (this.timers.idle) clearTimeout(this.timers.idle);
    if (this.timers.tick) clearInterval(this.timers.tick);
    removeEventListener("keydown", this.onKey);
    this.resize?.disconnect();
  },
  methods: {
    /** After the DOM settles (and the crossfade ends), measure again. */
    rewire() {
      void this.$nextTick(() => this.measure());
      setTimeout(() => this.measure(), 400);
    },
    /** Board detail 30: route a trace from the nearest free pin to each row. */
    measure() {
      const root = this.$refs.root as HTMLElement | undefined;
      const qr = this.$refs.qr as HTMLElement | undefined;
      if (!this.wired || !root || !qr) {
        this.traces = [];
        return;
      }
      const o = root.getBoundingClientRect();
      const pins = (side: string): Pt[] =>
        [...qr.querySelectorAll<HTMLElement>(`.qc-pins.${side} i`)].map((el) => {
          const r = el.getBoundingClientRect();
          return side === "r" ? { x: r.right - o.left, y: r.top + r.height / 2 - o.top } : { x: r.left + r.width / 2 - o.left, y: r.bottom - o.top };
        });
      const right = pins("r");
      const bottom = pins("b");
      const h = o.height;
      this.box = { w: o.width, h, stroke: Math.max(2, h * 0.004), via: Math.max(8, h * 0.018) };
      const used = new Set<Pt>();
      const traces: Trace[] = [];
      for (const key of ["count", "latest"] as const) {
        const row = this.$refs[key] as HTMLElement | undefined;
        const line = row?.firstElementChild as HTMLElement | null | undefined;
        if (!row || !line) continue;
        const r = line.getBoundingClientRect();
        const t = { x: row.getBoundingClientRect().left - o.left - this.box.via * 1.2, y: r.top + r.height / 2 - o.top };
        const lastRight = right[right.length - 1];
        const chipBottom = bottom[0]?.y ?? Infinity;
        let points: Pt[];
        // Above the bottom pins' tips: leave sideways; below them: leave downwards.
        if (lastRight && t.y < chipBottom + this.box.via) {
          const free = right.filter((p) => !used.has(p));
          const s = free.reduce((a, b) => (Math.abs(b.y - t.y) < Math.abs(a.y - t.y) ? b : a), free[0] ?? lastRight);
          used.add(s);
          points = route(s, t, "right");
        } else {
          const s = [...bottom].reverse().find((p) => !used.has(p));
          if (!s) continue;
          used.add(s);
          points = route(s, t, "down");
        }
        traces.push({ key, points: points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "), via: t });
      }
      this.traces = traces;
    },
    /** The hint shows for 5 s on open and on mouse move; the cursor hides after 3 s still. */
    wake() {
      this.hint = true;
      this.idle = false;
      if (this.timers.hint) clearTimeout(this.timers.hint);
      if (this.timers.idle) clearTimeout(this.timers.idle);
      this.timers.hint = setTimeout(() => (this.hint = false), 5000);
      this.timers.idle = setTimeout(() => (this.idle = true), 3000);
    },
    onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const key = e.key.toLowerCase();
      if (key === "p" || (key === "escape" && !document.fullscreenElement)) {
        e.preventDefault();
        this.$emit("close");
      } else if (key === "f") {
        e.preventDefault();
        if (document.fullscreenElement) void document.exitFullscreen();
        else void (this.$refs.root as HTMLElement).requestFullscreen?.().catch(() => {});
      } else if (key === "d") {
        e.preventDefault();
        this.dark = !this.dark;
      }
    },
  },
});
</script>

<style scoped>
.presenter {
  container-type: size;
  position: relative;
  height: 100%;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6cqh;
  padding: 0 7cqh;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  outline: none;
  overflow: hidden;
}
.presenter.idle {
  cursor: none;
}
.qr-wrap {
  flex: none;
  width: 64cqh;
  height: 64cqh;
}
.qr-wrap :deep(.qr) {
  width: 100%;
  border-radius: 1cqh;
}
/* Chip (details 16/30): the white well stays 64cqh; pins and silkscreen sit in the
   chip's own padding (8% a side, 13% below), so the slot grows around it. */
.qr-wrap.chip {
  width: calc(64cqh / 0.84);
  height: auto;
  margin-right: -2cqh;
}
.wires {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.wire {
  fill: none;
  stroke: var(--pd-color-border-strong);
  stroke-linecap: butt;
  stroke-linejoin: miter;
}
.via {
  fill: var(--pd-color-text);
}
.via-hole {
  fill: var(--pd-color-bg);
}
.side.wired .count-word,
.side.wired .latest-label {
  font-family: var(--pd-font-display);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.side {
  flex: 1;
  min-width: 0;
  height: 86cqh;
  display: flex;
  flex-direction: column;
}
.side.wide {
  align-items: center;
  text-align: center;
}
.cta {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: 6cqh;
  line-height: 1.12;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.addr {
  margin: 1.6cqh 0 0;
  font-family: var(--pd-font-mono);
  font-size: 4.5cqh;
  line-height: 1.2;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.orbit-box {
  flex: 1;
  min-height: 0;
  margin: 1cqh 0;
  position: relative;
}
.side.wide .orbit-box {
  width: 100%;
}
.count-row,
.latest-row {
  display: grid;
}
.count-row > *,
.latest-row > * {
  grid-column: 1;
}
.count-row > .count {
  grid-row: 1;
}
.count {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: 4.5cqh;
  line-height: 1;
  font-weight: 600;
  display: flex;
  align-items: baseline;
  gap: 1.6cqh;
  white-space: nowrap;
}
.count b {
  font-size: 9cqh;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}
.count.waiting {
  font-size: 5.5cqh;
  line-height: 9cqh;
  color: var(--pd-color-text-secondary);
}
/* Static: says "live", never pulses. The hue's one appearance on the projector. */
.dot-live {
  align-self: center;
  width: 2.4cqh;
  height: 2.4cqh;
  border-radius: 50%;
  background: var(--pd-color-accent);
}
.full,
.ended-line {
  margin: 1cqh 0 0;
  font-size: 3.4cqh;
  line-height: 1.2;
  font-weight: 600;
  color: var(--pd-color-text-secondary);
}
.latest-row {
  margin-top: 2.4cqh;
  padding-top: 2cqh;
  border-top: 1px solid var(--pd-color-border);
}
.latest-row > .latest {
  grid-row: 1;
}
.latest {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 1.4cqh;
  min-width: 0;
  font-size: 4cqh;
  line-height: 1.25;
  white-space: nowrap;
}
.latest-label {
  font-weight: 700;
  color: var(--pd-color-text-secondary);
}
.latest-icon {
  flex: none;
  width: 4cqh;
  height: 4cqh;
}
.latest-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 600;
}
.latest-time,
.latest-none {
  color: var(--pd-color-text-secondary);
  flex: none;
}
.hint {
  position: absolute;
  right: 3cqh;
  bottom: 2.4cqh;
  margin: 0;
  font-size: 2cqh;
  color: var(--pd-color-text-secondary);
  opacity: 0;
  transition: opacity var(--pd-motion-long) var(--pd-motion-ease-exit);
}
.hint.shown {
  opacity: 1;
  transition-duration: var(--pd-motion-short);
}
/* Crossfades only: no bounce or slide on a projector (M20). */
.xf-enter-active,
.xf-leave-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.xf-enter-from,
.xf-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .xf-enter-active,
  .xf-leave-active {
    transition-duration: 150ms;
  }
}
</style>
