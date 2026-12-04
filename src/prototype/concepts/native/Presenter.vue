<template>
  <section ref="root" class="presenter" :class="{ idle }" tabindex="-1" aria-label="Presenter view" @mousemove="wake" @keydown="onKey">
    <div class="p-grid">
    <PQr class="p-qr" :value="event.attendeeLink" level="L" label="QR code: scan to get everything shared in this talk" />
    <div class="p-text">
      <p class="p-cta">Scan to get everything I share</p>
      <p class="p-host">{{ host }}</p>
      <p class="p-count" aria-live="polite">
        <template v-if="event.phase === 'ended'"><span class="p-wait">This event has ended</span></template>
        <template v-else-if="shownCount === 0"><span class="p-wait">Waiting for people to join</span></template>
        <template v-else>
          <Transition name="xfade" mode="out-in"><b :key="shownCount">{{ shownCount }}</b></Transition>
          <span>connected</span>
        </template>
      </p>
      <Transition name="xfade" mode="out-in">
        <p v-if="latest" :key="latest.id" class="p-latest">
          <span class="p-latest-label">Latest</span>
          <PIcon :name="iconFor(latest)" :size="24" />
          <span class="p-latest-title">{{ postTitle(latest) }}</span>
          <span class="p-latest-time">· {{ relativeTime(latest.at, now).toLowerCase() }}</span>
        </p>
      </Transition>
    </div>
    </div>
    <p class="p-hint" :class="{ faded: hintHidden }">
      <template v-if="closable">P or Esc to close · </template>F full screen
    </p>
  </section>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PIcon from "../../parts/PIcon.vue";
import PQr from "../../parts/PQr.vue";
import type { IconName } from "../../parts/icons";
import { relativeTime, type ProtoPaste } from "../../mock";
import { postTitle, type ProtoEvent } from "../../mock-event";

const ICON: Record<string, IconName> = { link: "link", file: "file", image: "image", code: "code" };

export default defineComponent({
  components: { PIcon, PQr },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    /** Opened from the host view: P or Esc closes it. */
    closable: { type: Boolean, default: false },
  },
  emits: ["close"],
  data() {
    return {
      shownCount: this.event.attendees,
      lastCountAt: 0,
      pending: 0 as ReturnType<typeof setTimeout> | 0,
      hintHidden: false,
      hintTimer: 0 as ReturnType<typeof setTimeout> | 0,
      idle: false,
      idleTimer: 0 as ReturnType<typeof setTimeout> | 0,
      now: Date.now(),
      clock: 0 as ReturnType<typeof setInterval> | 0,
    };
  },
  computed: {
    host(): string {
      return location.host;
    },
    latest(): ProtoPaste | undefined {
      const posted = this.event.posts.filter((p) => p.post?.state !== "posting" && p.post?.state !== "refused");
      return posted[posted.length - 1];
    },
  },
  watch: {
    // At most one count update a second (visualisation §2.6).
    "event.attendees"(value: number) {
      const wait = 1000 - (Date.now() - this.lastCountAt);
      if (this.pending) clearTimeout(this.pending);
      const apply = () => {
        this.shownCount = value;
        this.lastCountAt = Date.now();
        this.pending = 0;
      };
      if (wait <= 0) apply();
      else this.pending = setTimeout(apply, wait);
    },
  },
  mounted() {
    this.wake();
    this.clock = setInterval(() => (this.now = Date.now()), 15_000);
    (this.$refs.root as HTMLElement).focus();
  },
  beforeUnmount() {
    for (const t of [this.pending, this.hintTimer, this.idleTimer]) if (t) clearTimeout(t);
    if (this.clock) clearInterval(this.clock);
  },
  methods: {
    postTitle,
    relativeTime,
    iconFor(post: ProtoPaste): IconName {
      return ICON[post.kind] ?? "text";
    },
    wake() {
      this.hintHidden = false;
      this.idle = false;
      if (this.hintTimer) clearTimeout(this.hintTimer);
      if (this.idleTimer) clearTimeout(this.idleTimer);
      this.hintTimer = setTimeout(() => (this.hintHidden = true), 5000);
      this.idleTimer = setTimeout(() => (this.idle = true), 3000);
    },
    onKey(e: KeyboardEvent) {
      if (this.closable && (e.key === "p" || e.key === "P" || e.key === "Escape")) this.$emit("close");
      if (e.key === "f" || e.key === "F") {
        const el = this.$refs.root as HTMLElement;
        if (document.fullscreenElement) void document.exitFullscreen();
        else void el.requestFullscreen?.().catch(() => {});
      }
    },
  },
});
</script>

<style scoped>
/* Sizes are in container-height units so they hold on any projector (events.md "Presenter view"). */
.presenter {
  container-type: size;
  position: absolute;
  inset: 0;
  z-index: 30;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-display);
  outline: none;
}
.p-grid {
  height: 100%;
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 6cqh;
  padding: 8cqh 7cqw;
  box-sizing: border-box;
}
.presenter.idle {
  cursor: none;
}
.p-qr {
  width: 64cqh;
  border-radius: 1.5cqh;
  box-shadow: 0 0 0 1px var(--pd-color-border);
}
.p-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3cqh;
}
.p-text p {
  margin: 0;
}
.p-cta {
  font-size: 6cqh;
  line-height: 1.1;
  font-weight: 600;
}
.p-host {
  font-family: var(--pd-font-mono);
  font-size: 4.5cqh;
  color: var(--pd-color-accent-text);
  overflow-wrap: anywhere;
}
.p-count {
  display: flex;
  align-items: baseline;
  gap: 1.5cqh;
  font-size: 4.5cqh;
  color: var(--pd-color-text-secondary);
}
.p-count b {
  font-size: 9cqh;
  line-height: 1;
  color: var(--pd-color-text);
  font-variant-numeric: tabular-nums;
}
.p-wait {
  font-size: 5.5cqh;
  color: var(--pd-color-text);
}
.p-latest {
  display: flex;
  align-items: center;
  gap: 1.2cqh;
  font-size: 4cqh;
  white-space: nowrap;
  min-width: 0;
  padding-top: 3cqh;
  border-top: 1px solid var(--pd-color-border);
}
.p-latest :deep(svg) {
  width: 4cqh;
  height: 4cqh;
  flex: none;
}
.p-latest-label {
  color: var(--pd-color-text-secondary);
}
.p-latest-title {
  overflow: hidden;
  line-height: 1.35;
  text-overflow: ellipsis;
  font-weight: 600;
}
.p-latest-time {
  color: var(--pd-color-text-secondary);
  flex: none;
}
.p-hint {
  position: absolute;
  right: 3cqw;
  bottom: 3cqh;
  margin: 0;
  font-size: 2cqh;
  color: var(--pd-color-text-secondary);
  transition: opacity 600ms;
}
.p-hint.faded {
  opacity: 0;
}
/* 4:3 and narrower: the call to action wraps; stack if the QR wouldn't fit beside the text. */
@container (max-aspect-ratio: 5/4) {
  .p-grid {
    grid-template-columns: 1fr;
    align-content: center;
    justify-items: center;
    text-align: center;
  }
  .p-qr {
    width: 50cqh;
  }
  .p-count,
  .p-latest {
    justify-content: center;
  }
}
.xfade-enter-active,
.xfade-leave-active {
  transition: opacity var(--pd-motion-short) linear;
}
.xfade-enter-from,
.xfade-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .xfade-enter-active,
  .xfade-leave-active {
    transition: none;
  }
}
</style>
