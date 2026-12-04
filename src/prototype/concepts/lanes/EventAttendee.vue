<template>
  <div ref="root" class="att" :class="board ? 'is-board' : 'is-phone'">
    <!-- ============ Panel (top on a phone, left on a wide screen) ============ -->
    <aside class="panel">
      <header class="top">
        <h1 ref="title" class="title" tabindex="-1">Event</h1>
        <div class="menu-wrap">
          <button type="button" class="icon-btn" aria-label="Event menu" aria-haspopup="menu" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
            <PIcon name="more" :size="20" />
          </button>
          <div v-if="menuOpen" class="menu" role="menu" @keydown.esc="menuOpen = false">
            <button type="button" role="menuitem" @click="report">Report this event</button>
            <button type="button" role="menuitem" @click="acceptableUse">Acceptable use</button>
            <button type="button" role="menuitem" class="danger" @click="leave">Leave</button>
          </div>
        </div>
      </header>
      <p class="status" role="status">
        <span class="dot" :class="`p-${event.phase}`" aria-hidden="true"></span>
        <span>{{ statusText }}</span>
      </p>
      <p v-if="event.phase !== 'expired'" class="expiry" :class="{ urgent: expiry.urgent }">
        <PIcon :name="expiry.urgent ? 'alert' : 'lock'" :size="14" />
        <span>{{ expiry.text }}</span>
      </p>

      <!-- The lane: host → locker (encrypted, on our server) → you. Downloads fill the last stretch. -->
      <div v-if="event.phase !== 'expired'" class="strip">
        <EventLane class="lane" segment="out" :state="lane.state === 'downloading' ? 'active' : 'idle'" :progress="lane.progress"
          :kind="lane.kind" :closed="event.phase === 'ended'" :locker-count="lockerCount" :drop="drop" :drop-kind="dropKind">
          <template #start><span class="node small"></span><span class="node-label">Host</span></template>
          <template #locker><span class="node-label">Locker</span></template>
          <template #end><span class="node you">You</span><span class="node-label">{{ shown > 1 ? `+ ${shown - 1} more` : "Just you" }}</span></template>
        </EventLane>
        <p class="lane-text" :class="`l-${lane.state}`">{{ lane.text }}</p>
      </div>

      <footer v-if="board" class="side-foot">
        <button type="button" class="link" @click="report">Report this event</button>
        <span aria-hidden="true">·</span>
        <button type="button" class="link" @click="acceptableUse">Acceptable use</button>
        <p class="foot-hint">A report sends this event's id only, never its key.</p>
      </footer>
    </aside>

    <!-- ============ Feed ============ -->
    <main ref="body" class="body" @scroll.passive="onScroll">
      <div v-if="event.phase === 'expired'" class="gone" data-test="expired">
        <EventLane class="gone-lane" empty>
          <template #start><span class="node small"></span></template>
          <template #end><span class="node you">You</span></template>
        </EventLane>
        <h2 ref="goneTitle" tabindex="-1">The host deleted this event</h2>
        <p>Every post and file is gone, for everyone. Nothing is left in the locker.</p>
        <button type="button" class="btn" @click="leave">Leave</button>
      </div>

      <template v-else>
        <button v-if="pill" type="button" class="pill" @click="toTop">↑ {{ pill }} new {{ pill === 1 ? "post" : "posts" }}</button>
        <p v-if="!event.posts.length && !event.loadingHistory" class="empty">
          Nothing posted yet. New posts appear here as soon as the host shares them.
        </p>
        <ol class="feed" aria-label="Posts, newest first">
          <li v-for="p in feed" :key="p.id" :data-id="p.id" class="item">
            <PCard :paste="p" event-role="attendee" :now="now" @download="downloadPost" @open="viewing = $event" />
          </li>
        </ol>
        <p v-if="event.loadingHistory" class="loading" role="status">Loading earlier posts…</p>
        <footer v-if="!board" class="foot">
          <button type="button" class="link" @click="report">Report this event</button>
          <span aria-hidden="true">·</span>
          <button type="button" class="link" @click="acceptableUse">Acceptable use</button>
          <p class="foot-hint">A report sends this event's id only, never its key.</p>
        </footer>
      </template>
    </main>

    <p class="sr" aria-live="polite">{{ announce }}</p>

    <Transition name="toast">
      <div v-if="event.notice" :key="event.notice.id" class="notice" role="status">{{ event.notice.text }}</div>
    </Transition>

    <div v-if="viewing" class="viewer" role="dialog" aria-label="Image viewer" @click.self="viewing = null" @keydown.esc="viewing = null">
      <button type="button" class="viewer-close" aria-label="Close" @click="viewing = null"><PIcon name="x" :size="22" /></button>
      <img v-for="f in viewing.files" :key="f.name" :src="f.url" :alt="f.name" />
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PCard from "../../parts/PCard.vue";
import PIcon from "../../parts/PIcon.vue";
import type { ProtoPaste } from "../../mock";
import { downloadPost, eventNotify, expiryLine, statusLine, type ProtoEvent } from "../../mock-event";
import EventLane from "./EventLane.vue";
import { attendeeLane, CountThrottle, postsIn } from "./eventModel";
import { pasteTitle } from "./model";

export default defineComponent({
  components: { EventLane, PCard, PIcon },
  props: { event: { type: Object as PropType<ProtoEvent>, required: true } },
  data: () => ({
    width: 0,
    now: Date.now(),
    shown: 0,
    pill: 0,
    drop: 0,
    dropKind: null as ProtoPaste["kind"] | null,
    menuOpen: false,
    viewing: null as ProtoPaste | null,
    announce: "",
    pending: [] as string[],
    announceTimer: 0 as ReturnType<typeof setTimeout> | 0,
    clock: 0 as ReturnType<typeof setInterval> | 0,
    throttle: null as CountThrottle | null,
    observer: null as ResizeObserver | null,
    reduced: false,
    before: new Map<string, number>(),
  }),
  computed: {
    board(): boolean {
      return this.width >= 840;
    },
    feed(): ProtoPaste[] {
      return [...this.event.posts].reverse();
    },
    statusText(): string {
      return statusLine({ ...this.event, attendees: this.shown }, "attendee");
    },
    expiry(): { text: string; urgent: boolean } {
      return expiryLine(this.event, this.now);
    },
    lockerCount(): number {
      return postsIn(this.event);
    },
    lane(): ReturnType<typeof attendeeLane> {
      return attendeeLane(this.event);
    },
  },
  watch: {
    "event.attendees"(n: number) {
      this.throttle?.push(n);
    },
    "event.posts": {
      // Runs before the DOM updates: note where the top cards are, for the FLIP move (M20).
      handler() {
        this.before = new Map();
        const body = this.$refs.body as HTMLElement | undefined;
        if (!body) return;
        for (const el of [...body.querySelectorAll<HTMLElement>(".item")].slice(0, 8)) this.before.set(el.dataset.id ?? "", el.getBoundingClientRect().top);
      },
      flush: "pre",
    },
    "event.posts.length"(n: number, o: number) {
      if (n <= o || this.event.loadingHistory) return; // history: no animation (M20)
      const fresh = this.event.posts.slice(o).filter((p) => Date.now() - p.at < 3000);
      if (!fresh.length) return;
      const last = fresh[fresh.length - 1]!;
      this.drop += 1;
      this.dropKind = last.kind;
      for (const p of fresh) this.queueAnnounce(p);
      const body = this.$refs.body as HTMLElement | undefined;
      if (body && body.scrollTop > 40) {
        this.pill += fresh.length;
        return;
      }
      void this.$nextTick(() => this.animateIn(fresh.map((p) => p.id)));
    },
    "event.phase"(phase: string) {
      if (phase === "expired") void this.$nextTick(() => (this.$refs.goneTitle as HTMLElement | undefined)?.focus());
    },
  },
  mounted() {
    this.shown = this.event.attendees;
    this.throttle = new CountThrottle((n) => (this.shown = n));
    this.observer = new ResizeObserver(([e]) => (this.width = e?.contentRect.width ?? 0));
    this.observer.observe(this.$refs.root as HTMLElement);
    this.clock = setInterval(() => (this.now = Date.now()), 15_000);
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  },
  beforeUnmount() {
    this.throttle?.stop();
    this.observer?.disconnect();
    if (this.clock) clearInterval(this.clock);
    if (this.announceTimer) clearTimeout(this.announceTimer);
  },
  methods: {
    downloadPost,
    onScroll() {
      const body = this.$refs.body as HTMLElement;
      if (body.scrollTop < 8) this.pill = 0;
    },
    toTop() {
      (this.$refs.body as HTMLElement).scrollTo({ top: 0, behavior: this.reduced ? "auto" : "smooth" });
      this.pill = 0;
    },
    animateIn(ids: string[]) {
      const body = this.$refs.body as HTMLElement | undefined;
      if (!body) return;
      for (const el of body.querySelectorAll<HTMLElement>(".item")) {
        const id = el.dataset.id ?? "";
        if (ids.includes(id)) {
          const frames = this.reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(-16px)" }, { opacity: 1, transform: "none" }];
          // It lands after its card has run down the lane from the locker.
          el.animate(frames, { duration: this.reduced ? 150 : 320, easing: "cubic-bezier(0.2, 0, 0, 1)", delay: this.reduced ? 0 : 380, fill: "backwards" });
          continue;
        }
        const was = this.before.get(id);
        if (was === undefined || this.reduced) continue;
        const dy = was - el.getBoundingClientRect().top;
        if (dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(0.2, 0, 0, 1)" });
      }
    },
    /** One polite announcement, merged over 2 s ("3 new posts"), 17 §4.3. */
    queueAnnounce(p: ProtoPaste) {
      this.pending.push(pasteTitle(p));
      if (this.announceTimer) return;
      this.announceTimer = setTimeout(() => {
        this.announce = this.pending.length > 1 ? `${this.pending.length} new posts` : `New post: ${this.pending[0]}`;
        this.pending = [];
        this.announceTimer = 0;
      }, 2000);
    },
    report() {
      this.menuOpen = false;
      eventNotify(this.event, "Opens your email app with this event's id only (prototype).");
    },
    acceptableUse() {
      this.menuOpen = false;
      eventNotify(this.event, "Opens the acceptable use page (prototype).");
    },
    leave() {
      this.menuOpen = false;
      eventNotify(this.event, "You left. Open the link again to come back until it's deleted.");
    },
  },
});
</script>

<style scoped>
.att {
  container: room / inline-size;
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  font-size: var(--pd-type-body-size);
  line-height: var(--pd-type-body-line);
}
button {
  font: inherit;
  color: inherit;
}
.panel {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: calc(18px + env(safe-area-inset-top)) var(--pd-size-margin) 4px;
  background: var(--pd-color-bg);
  box-shadow: 0 1px 0 var(--pd-color-border);
  z-index: 2;
}
.top {
  display: flex;
  align-items: center;
  gap: 8px;
}
.title {
  flex: 1;
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: 22px;
  line-height: 28px;
  font-weight: 750;
  letter-spacing: -0.3px;
  outline: none;
}
.icon-btn {
  width: var(--pd-size-target);
  height: var(--pd-size-target);
  border: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
  cursor: pointer;
}
.menu-wrap {
  position: relative;
}
.menu {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 8;
  min-width: 220px;
  display: flex;
  flex-direction: column;
  padding: 6px;
  border-radius: var(--pd-radius-field);
  background: var(--pd-color-surface-raised);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
}
.menu button {
  min-height: var(--pd-size-target);
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: none;
  text-align: left;
  cursor: pointer;
}
.menu button:hover {
  background: var(--pd-color-surface-sunken);
}
.menu .danger {
  color: var(--pd-color-danger);
}
.status {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--pd-color-success);
}
.dot.p-ended,
.dot.p-expired {
  background: var(--pd-color-text-secondary);
}
.expiry {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 2px 0 0;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
}
.expiry :deep(svg) {
  flex: none;
  margin-top: 2px;
}
.expiry.urgent {
  padding: 6px 10px;
  border-radius: var(--pd-radius-field);
  background: color-mix(in srgb, var(--pd-color-warning) 20%, var(--pd-color-surface));
  color: var(--pd-color-text);
  font-weight: 650;
}
.strip {
  margin-top: 6px;
}
.lane {
  --lane-h: 58px;
  --rail-y: 20px;
  --a: 16px;
  --c: calc(100% - 32px);
  --locker-h: 26px;
}
.node {
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--pd-color-surface-raised);
  box-shadow:
    inset 0 0 0 2px var(--pd-color-text-secondary),
    0 0 0 3px var(--pd-color-bg);
  font-size: 10px;
  font-weight: 750;
}
.node.small {
  width: 26px;
  height: 26px;
}
.node.small::after {
  content: "";
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--pd-color-text-secondary);
}
.node.you {
  width: 36px;
  height: 36px;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  box-shadow: 0 0 0 3px var(--pd-color-bg);
  font-size: 12px;
}
.node-label {
  position: absolute;
  top: calc(100% + 1px);
  font-size: 11px;
  font-weight: 650;
  color: var(--pd-color-text-secondary);
  white-space: nowrap;
}
.lane :deep(.stop.b .node-label) {
  top: calc(100% + 4px);
}
.lane-text {
  margin: 0 0 4px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lane-text.l-downloading {
  color: var(--pd-color-accent-text);
  font-weight: 650;
}

/* ---------- Feed ---------- */
.body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 12px var(--pd-size-margin) 24px;
}
.feed {
  list-style: none;
  margin: 0 auto;
  padding: 0;
  max-width: 720px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.pill {
  position: sticky;
  top: 0;
  z-index: 3;
  display: block;
  margin: 0 auto 8px;
  min-height: 36px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  font-size: var(--pd-type-footnote-size);
  font-weight: 700;
  box-shadow: 0 6px 18px color-mix(in srgb, var(--pd-color-accent) 40%, transparent);
  cursor: pointer;
}
.empty,
.loading {
  max-width: 720px;
  margin: 24px auto;
  text-align: center;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.foot,
.side-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 4px 8px;
  max-width: 720px;
  margin: 28px auto 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.link {
  border: 0;
  background: none;
  padding: 8px 0;
  color: var(--pd-color-accent-text);
  font-weight: 600;
  cursor: pointer;
}
.foot-hint {
  flex-basis: 100%;
  margin: 0;
  text-align: center;
  font-size: var(--pd-type-caption-size);
}
.gone {
  max-width: 420px;
  margin: 12% auto 0;
  text-align: center;
}
.gone h2 {
  margin: 16px 0 6px;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  outline: none;
}
.gone p {
  margin: 0 0 18px;
  color: var(--pd-color-text-secondary);
}
.gone-lane {
  --lane-h: 48px;
  --a: 14%;
  --c: 86%;
}
.btn {
  min-height: var(--pd-size-control);
  padding: 0 22px;
  border: 0;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
  font-weight: 700;
  cursor: pointer;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  margin: 0;
}

/* ---------- Wide: panel on the left, feed on the right ---------- */
.is-board {
  flex-direction: row;
}
.is-board .panel {
  width: 300px;
  padding: 24px 20px;
  box-shadow: 1px 0 0 var(--pd-color-border);
  overflow-y: auto;
}
.is-board .strip {
  margin-top: 18px;
  padding: 12px 10px 6px;
  border-radius: var(--pd-radius-card);
  background: var(--pd-color-surface-sunken);
}
.is-board .lane :deep(.locker) {
  box-shadow:
    inset 0 0 0 2px var(--pd-color-text-secondary),
    0 0 0 4px var(--pd-color-surface-sunken);
}
.is-board .body {
  padding: 24px var(--pd-size-margin) 32px;
}
.side-foot {
  margin-top: auto;
  justify-content: flex-start;
}
.side-foot .foot-hint {
  text-align: left;
}

/* ---------- Toasts, viewer ---------- */
.notice {
  position: absolute;
  z-index: 6;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100% - 2 * var(--pd-size-margin));
  padding: 10px 14px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  font-size: var(--pd-type-footnote-size);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.25);
}
.toast-enter-active,
.toast-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
}
.viewer {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: rgba(0, 0, 0, 0.92);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 16px;
}
.viewer img {
  max-width: 100%;
  max-height: 100%;
  border-radius: 8px;
}
.viewer-close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 0;
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
}
</style>
