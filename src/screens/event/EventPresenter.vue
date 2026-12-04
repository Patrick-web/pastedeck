<template>
  <div ref="root" class="presenter" :class="{ idle }" :style="colours" data-test="presenter" tabindex="-1" @mousemove="wake">
    <div v-if="!gone" ref="qr" class="qr-wrap">
      <PQr :value="attendeeLink" label="QR code for this event's link" crop />
    </div>

    <!-- Board detail 30: a trace from the QR chip's pins to the count. -->
    <svg v-if="!gone && traces.length" class="wires" :width="box.w" :height="box.h" aria-hidden="true" data-test="presenter-wires">
      <g v-for="t in traces" :key="t.key">
        <polyline class="wire" :points="polyline(t.points)" :stroke-width="box.stroke" />
        <rect class="via" :x="t.via.x - box.via / 2" :y="t.via.y - box.via / 2" :width="box.via" :height="box.via" />
        <rect class="via-hole" :x="t.via.x - box.via / 6" :y="t.via.y - box.via / 6" :width="box.via / 3" :height="box.via / 3" />
      </g>
    </svg>

    <div ref="side" class="side" :class="{ wide: gone }">
      <p v-if="name && !gone" class="name pd-caps" data-test="presenter-name">{{ name }}</p>
      <h1 class="cta" data-test="presenter-cta">{{ gone ? "Event ended" : "Scan to get everything I share" }}</h1>

      <div class="orbit-box">
        <EventStage variant="projector" centre-label="Host" :phase="phase" :attendees="attendees" :capacity="capacity" :kept="kept" :live-files="liveFiles" />
      </div>

      <div v-if="!gone" ref="count" class="count-row">
        <Transition name="xf">
          <p v-if="reconnecting" key="re" class="count waiting" data-test="presenter-count">Reconnecting…</p>
          <p v-else :key="`n${count}`" class="count" data-test="presenter-count">
            <span v-if="phase === 'live'" class="dot-live" aria-hidden="true"></span><b>{{ count }}</b> <span class="count-word">connected</span>
          </p>
        </Transition>
        <p v-if="phase === 'live' && count >= capacity" class="full">Full</p>
        <p v-if="phase === 'ended' && expiresAt" class="ended-line">Ended · deleted {{ deletedAt }}</p>
      </div>

    </div>

    <p class="hint" :class="{ shown: hint }" aria-hidden="true">P to close · F full screen</p>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PQr from "../../ui/PQr.vue";
import { themeSettings } from "../../design/applyTheme";
import { themeVariables } from "../../design/theme";
import EventStage from "./EventStage.vue";
import { SecondThrottle } from "./throttle";
import { polyline, wire, type Pt, type Trace } from "../../ui/qr/traces";

/**
 * The projected view: the attendee QR, the board and the count. Nothing private (no host
 * link, composer, usage, controls or notices) and no link text or latest post.
 * Light by default (projectors wash out dark screens); D switches to dark. Sizes in cqh.
 */
export default defineComponent({
  components: { EventStage, PQr },
  props: {
    attendeeLink: { type: String, required: true },
    /** A named event's name as words, so people can also type it; "" for a random event. */
    name: { type: String, default: "" },
    phase: { type: String as PropType<"live" | "ended" | "expired" | null>, default: null },
    attendees: { type: Number, default: 0 },
    capacity: { type: Number, required: true },
    kept: { type: Number, default: 0 },
    liveFiles: { type: Boolean, default: false },
    expiresAt: { type: Number as PropType<number | null>, default: null },
    /** The connection dropped: the count is replaced, the QR stays. */
    reconnecting: { type: Boolean, default: false },
  },
  emits: ["close"],
  data() {
    return {
      count: this.attendees,
      throttle: null as SecondThrottle | null,
      hint: true,
      idle: false,
      dark: false,
      timers: { hint: 0, idle: 0, settle: 0 } as Record<"hint" | "idle" | "settle", ReturnType<typeof setTimeout> | 0>,
      traces: [] as Trace[],
      box: { w: 0, h: 0, stroke: 2, via: 10 },
      resize: null as ResizeObserver | null,
    };
  },
  computed: {
    gone(): boolean {
      return this.phase === "expired";
    },
    colours(): Record<string, string> {
      const settings = { theme: themeSettings.theme, scheme: this.dark ? "dark" : "light", hue: themeSettings.hue } as const;
      const vars = themeVariables(settings, { systemDark: this.dark, contrastMore: true, pointer: "fine" });
      return Object.fromEntries(Object.entries(vars).filter(([k]) => k.startsWith("--pd-color-")));
    },
    deletedAt(): string {
      return this.expiresAt ? new Date(this.expiresAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }) : "";
    },
  },
  watch: {
    attendees(n: number) {
      this.throttle?.push(n);
    },
    gone: "rewire",
    count: "rewire",
    reconnecting: "rewire",
  },
  created() {
    this.throttle = new SecondThrottle((n) => (this.count = n));
  },
  mounted() {
    this.wake();
    (this.$refs.root as HTMLElement).focus({ preventScroll: true });
    addEventListener("keydown", this.onKey);
    if (typeof ResizeObserver !== "undefined") {
      this.resize = new ResizeObserver(() => this.measure());
      for (const ref of ["root", "side"]) this.resize.observe(this.$refs[ref] as HTMLElement);
    }
    this.rewire();
  },
  beforeUnmount() {
    this.throttle?.stop();
    for (const t of Object.values(this.timers)) if (t) clearTimeout(t);
    removeEventListener("keydown", this.onKey);
    this.resize?.disconnect();
    if (typeof document !== "undefined" && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  },
  methods: {
    polyline,
    /** Measure once the DOM settles, and again once the crossfade has ended. */
    rewire() {
      void this.$nextTick(() => this.measure());
      if (this.timers.settle) clearTimeout(this.timers.settle);
      this.timers.settle = setTimeout(() => this.measure(), 300);
    },
    /** Board detail 30: a trace from a free pin of the QR chip to the count. */
    measure() {
      const root = this.$refs.root as HTMLElement | undefined;
      const qr = this.$refs.qr as HTMLElement | undefined;
      if (this.gone || !root || !qr) {
        this.traces = [];
        return;
      }
      const o = root.getBoundingClientRect();
      const pins = (side: "r" | "b"): Pt[] =>
        [...qr.querySelectorAll<HTMLElement>(`.qc-pins.${side} i`)].map((el) => {
          const r = el.getBoundingClientRect();
          return side === "r" ? { x: r.right - o.left, y: r.top + r.height / 2 - o.top } : { x: r.left + r.width / 2 - o.left, y: r.bottom - o.top };
        });
      this.box = { w: o.width, h: o.height, stroke: Math.max(2, o.height * 0.004), via: Math.max(8, o.height * 0.018) };
      const targets = (["count"] as const).flatMap((key) => {
        const row = this.$refs[key] as HTMLElement | undefined;
        const line = row?.firstElementChild;
        if (!row || !line) return [];
        const r = line.getBoundingClientRect();
        return [{ key, x: row.getBoundingClientRect().left - o.left - this.box.via * 1.2, y: r.top + r.height / 2 - o.top }];
      });
      this.traces = wire(pins("r"), pins("b"), targets, this.box.via);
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
/* The white well stays 64cqh; the chip's pins and label sit in its own padding (8% a
   side), so the slot is wider than the well. */
.qr-wrap {
  flex: none;
  width: calc(64cqh / 0.84);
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
.count-word {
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
/* A named event's name, so people can type it as well as scan. */
.name {
  margin: 0 0 1.5cqh;
  font-family: var(--pd-font-mono);
  font-size: 3.2cqh;
  line-height: 1.2;
  color: var(--pd-color-text-secondary);
  overflow-wrap: anywhere;
}
.cta {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: 6cqh;
  line-height: 1.12;
  font-weight: 600;
  letter-spacing: -0.01em;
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
.count-row {
  display: grid;
}
.count-row > * {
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
  line-height: 9cqh;
  color: var(--pd-color-text-secondary);
}
/* Static: says "live", never pulses. */
.dot-live {
  align-self: center;
  width: 2.4cqh;
  height: 2.4cqh;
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
.hint {
  position: absolute;
  right: 3cqh;
  bottom: 2.4cqh;
  margin: 0;
  font-size: 2cqh;
  color: var(--pd-color-text-secondary);
  opacity: 0;
  transition: opacity 400ms ease-out;
}
.hint.shown {
  opacity: 1;
  transition-duration: 150ms;
}
/* Crossfades only: no bounce or slide on a projector. */
.xf-enter-active,
.xf-leave-active {
  transition: opacity 240ms ease;
}
.xf-enter-from,
.xf-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .xf-enter-active,
  .xf-leave-active,
  .hint {
    transition: none;
  }
}
</style>
