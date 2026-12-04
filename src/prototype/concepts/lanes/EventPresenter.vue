<template>
  <!-- Projected. Never the host link, the composer, usage or controls. Sizes are in cqh: the height of the presenting window. -->
  <div ref="root" class="presenter" :class="{ idle, gone }" data-test="presenter" tabindex="-1" @mousemove="wake" @keydown="onKey">
   <div class="screen">
    <div v-if="!gone" class="qr-wrap">
      <PQr class="qr" :value="event.attendeeLink" label="QR code for this event's link" level="L" />
    </div>

    <div class="side">
      <template v-if="gone">
        <h1 class="cta">This event has ended and everything was deleted</h1>
        <EventLane class="lane" still empty :locker-icon="stageIcon">
          <template #start><span class="node host">Host</span></template>
          <template #end><AudienceDots class="aud" :count="0" :max="max" :cols="20" /></template>
        </EventLane>
      </template>
      <template v-else>
        <h1 class="cta">Scan to get everything I share</h1>
        <p class="addr">{{ host }}</p>

        <!-- The lane, drawn large: host → locker (encrypted, kept) → audience. Static on a projector. -->
        <div class="stage-lane">
          <EventLane class="lane" still :closed="event.phase === 'ended'" :locker-count="lockerCount" :locker-icon="stageIcon">
            <template #start><span class="node host">Host</span></template>
            <template #locker><span class="locker-word">Encrypted<br />kept until it's deleted</span></template>
            <template #end><AudienceDots class="aud" :count="shown" :max="max" :cols="20" /></template>
          </EventLane>
        </div>

        <p class="count" :class="{ waiting: shown === 0 }">
          <template v-if="event.phase === 'ended'">
            <span class="ended-line">The event has ended. Everything stays until {{ deletedAt }}</span>
          </template>
          <template v-else-if="shown === 0">Waiting for people to join</template>
          <template v-else>
            <span class="live-dot" aria-hidden="true"></span>
            <span class="num"><Transition name="xf"><span :key="shown">{{ shown }}</span></Transition></span>
            <span class="label">connected</span>
            <span v-if="shown >= max" class="full">Full for now</span>
          </template>
        </p>

        <p class="latest">
          <span class="latest-label">Latest</span>
          <span class="latest-body"><Transition name="xf">
            <span :key="latest?.id ?? 'none'" class="latest-text">
              <template v-if="latest"><PIcon :name="kindIcon" :size="iconPx" /><span class="lt-title">{{ postTitle(latest) }}</span><span class="lt-time">· {{ relativeTime(latest.at, now).toLowerCase() }}</span></template>
              <template v-else>Nothing posted yet</template>
            </span>
          </Transition></span>
        </p>
      </template>
    </div>

    <p class="hint" :class="{ shown: hint }">P to close · F full screen</p>
   </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import PQr from "../../parts/PQr.vue";
import type { IconName } from "../../parts/icons";
import { relativeTime, type ProtoPaste } from "../../mock";
import { expiresAt, PLAN, postTitle, type ProtoEvent } from "../../mock-event";
import AudienceDots from "./AudienceDots.vue";
import EventLane from "./EventLane.vue";
import { CountThrottle, postsIn } from "./eventModel";
import { KIND_ICON } from "./model";

export default defineComponent({
  components: { AudienceDots, EventLane, PIcon, PQr },
  props: { event: { type: Object as PropType<ProtoEvent>, required: true } },
  data: () => ({
    shown: 0,
    now: Date.now(),
    hint: true,
    idle: false,
    height: 600,
    hintTimer: 0 as ReturnType<typeof setTimeout> | 0,
    idleTimer: 0 as ReturnType<typeof setTimeout> | 0,
    clock: 0 as ReturnType<typeof setInterval> | 0,
    throttle: null as CountThrottle | null,
    observer: null as ResizeObserver | null,
  }),
  computed: {
    max(): number {
      return PLAN.maxAttendees;
    },
    gone(): boolean {
      return this.event.phase === "expired";
    },
    host(): string {
      return location.host;
    },
    latest(): ProtoPaste | undefined {
      // The presenter window is an attendee: it only knows posts that reached the locker.
      return [...this.event.posts].reverse().find((p) => p.post?.state !== "posting" && p.post?.state !== "refused");
    },
    lockerCount(): number {
      return postsIn(this.event);
    },
    kindIcon(): IconName {
      return this.latest ? KIND_ICON[this.latest.kind] : "text";
    },
    deletedAt(): string {
      return new Date(expiresAt(this.event)).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
    },
    iconPx(): number {
      return Math.round(this.height * 0.035);
    },
    stageIcon(): number {
      return Math.round(this.height * 0.045);
    },
  },
  watch: {
    "event.attendees"(n: number) {
      this.throttle?.push(n);
    },
  },
  mounted() {
    this.shown = this.event.attendees;
    this.throttle = new CountThrottle((n) => (this.shown = n));
    this.clock = setInterval(() => (this.now = Date.now()), 15_000);
    const root = this.$refs.root as HTMLElement;
    this.observer = new ResizeObserver(([e]) => (this.height = e?.contentRect.height ?? this.height));
    this.observer.observe(root);
    root.focus({ preventScroll: true });
    this.wake();
  },
  beforeUnmount() {
    this.throttle?.stop();
    this.observer?.disconnect();
    if (this.clock) clearInterval(this.clock);
    if (this.hintTimer) clearTimeout(this.hintTimer);
    if (this.idleTimer) clearTimeout(this.idleTimer);
  },
  methods: {
    postTitle,
    relativeTime,
    /** The hint shows for 5 s on open and on mouse move; the cursor hides after 3 s idle. */
    wake() {
      this.hint = true;
      this.idle = false;
      if (this.hintTimer) clearTimeout(this.hintTimer);
      if (this.idleTimer) clearTimeout(this.idleTimer);
      this.hintTimer = setTimeout(() => (this.hint = false), 5000);
      this.idleTimer = setTimeout(() => (this.idle = true), 3000);
    },
    onKey(e: KeyboardEvent) {
      if (e.key === "f" || e.key === "F") {
        const root = this.$refs.root as HTMLElement;
        if (document.fullscreenElement) void document.exitFullscreen();
        else void root.requestFullscreen?.().catch(() => {});
      }
    },
  },
});
</script>

<style scoped>
/* Light, high-contrast set in every scheme (events.md "Presenter colours"); the hue only on the live dot. */
.presenter {
  container-type: size;
  height: 100%;
  outline: none;
}
.screen {
  position: relative;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 6cqh;
  padding: 0 6cqh 0 8cqh;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  overflow: hidden;
}
.presenter.idle {
  cursor: none;
}
.gone .screen {
  justify-content: center;
}
.qr-wrap {
  flex: none;
  width: 64cqh;
  min-width: min(480px, 64cqh);
}
.qr {
  width: 100%;
  border-radius: 1cqh;
}
.side {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2.4cqh;
}
.cta {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: 6cqh;
  line-height: 1.12;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.gone .side {
  max-width: 120cqh;
  text-align: center;
}
.addr {
  margin: 0;
  font-family: var(--pd-font-mono);
  font-size: 4.5cqh;
  line-height: 1.2;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stage-lane {
  margin: 2cqh 0 0;
}
.lane {
  --lane-h: 18cqh;
  --a: 5cqh;
  --b: calc((100% - 13cqh) / 2);
  --c: calc(100% - 18cqh);
  --rail-y: 6cqh;
  --locker-h: 7cqh;
  --locker-w: 9cqh;
  --locker-font: 3cqh;
  --dot: 1.1cqh;
  --dot-gap: 0.55cqh;
}
.lane :deep(.seg) {
  height: 0.8cqh;
  top: calc(var(--rail-y) - 0.4cqh);
}
.lane :deep(.door) {
  display: none;
}
.node.host {
  display: grid;
  place-items: center;
  width: 9cqh;
  height: 9cqh;
  border-radius: 50%;
  background: var(--pd-color-surface-raised);
  box-shadow:
    inset 0 0 0 0.4cqh var(--pd-color-text-secondary),
    0 0 0 1cqh var(--pd-color-bg);
  font-size: 2.4cqh;
  font-weight: 750;
}
.locker-word {
  position: absolute;
  top: calc(100% + 1.4cqh);
  width: 26cqh;
  text-align: center;
  line-height: 1.25;
  font-size: 2.4cqh;
  font-weight: 600;
  color: var(--pd-color-text-secondary);
}
.aud {
  padding: 1cqh;
  border-radius: 1.2cqh;
  background: var(--pd-color-bg);
}
.count {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0 2cqh;
  margin: 0;
  font-size: 4.5cqh;
  line-height: 1.1;
  font-weight: 600;
  min-height: 9cqh;
}
.count.waiting {
  color: var(--pd-color-text-secondary);
  align-items: center;
  font-size: 5.5cqh;
}
.live-dot {
  align-self: center;
  width: 2.2cqh;
  height: 2.2cqh;
  border-radius: 50%;
  background: var(--pd-color-success);
}
.num {
  display: inline-grid;
  font-family: var(--pd-font-display);
  font-size: 9cqh;
  line-height: 1;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
.num > span {
  grid-area: 1 / 1;
}
.full {
  flex-basis: 100%;
  font-size: 3.4cqh;
  color: var(--pd-color-text-secondary);
}
.ended-line {
  font-size: 4.5cqh;
  font-weight: 600;
}
.latest {
  display: flex;
  align-items: baseline;
  gap: 2cqh;
  margin: 0;
  font-size: 4cqh;
  line-height: 1.25;
  min-width: 0;
}
.latest-label {
  flex: none;
  font-size: 2.6cqh;
  font-weight: 750;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--pd-color-text-secondary);
}
.latest-body {
  display: grid;
  flex: 1;
  min-width: 0;
}
.latest-text {
  grid-area: 1 / 1;
  display: flex;
  align-items: baseline;
  gap: 1cqh;
  min-width: 0;
  white-space: nowrap;
}
.lt-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lt-time {
  flex: none;
  color: var(--pd-color-text-secondary);
}
.latest-text :deep(svg) {
  flex: none;
  align-self: center;
}
.hint {
  position: absolute;
  right: 3cqh;
  bottom: 2.5cqh;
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
/* M20: crossfade only on a projector, never a bounce or a slide (every skin). */
.xf-enter-active,
.xf-leave-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.num .xf-enter-active,
.num .xf-leave-active {
  transition-duration: var(--pd-motion-short);
}
.xf-enter-from,
.xf-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .xf-enter-active,
  .xf-leave-active {
    transition: opacity 150ms linear;
  }
  .num .xf-enter-active,
  .num .xf-leave-active {
    transition: none;
  }
}
</style>
