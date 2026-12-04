<template>
  <div ref="root" class="ev-att" :class="[expanded ? 'expanded' : 'compact', { feed }]">
    <!-- Deleted or expired: replaces the feed -->
    <section v-if="event.phase === 'expired'" class="full-panel" data-test="event-expired">
      <div class="gone-pic" aria-hidden="true"><CircuitEvent :event="event" variant="compact" :capacity="capacity" /></div>
      <h1 ref="goneHead" tabindex="-1">This event was deleted</h1>
      <p>Files you saved are still on this device.</p>
      <button type="button" class="btn primary" @click="leave">Leave</button>
    </section>

    <template v-else>
      <component :is="expanded ? 'aside' : 'header'" class="top" :aria-label="expanded ? 'Event' : undefined">
        <div class="title-row">
          <h1>Event</h1>
          <div class="menu-wrap">
            <button ref="menuBtn" type="button" class="icon-btn" aria-label="More" aria-haspopup="menu" :aria-expanded="menu" @click.stop="menu = !menu">
              <PIcon name="more" :size="22" />
            </button>
            <div v-if="menu" class="menu" role="menu" @keydown.esc="menu = false" @click.stop>
              <a role="menuitem" :href="reportHref" @click="menu = false">Report this event</a>
              <button type="button" role="menuitem" @click="aup">Acceptable use</button>
              <button type="button" role="menuitem" @click="leave">Leave</button>
            </div>
          </div>
        </div>
        <p class="status" role="status">
          <Led v-if="details.status" :state="led" />
          <span v-else class="state-dot" :class="event.phase" aria-hidden="true"></span>
          <template v-if="event.phase === 'live' && event.attendees > 0">{{ details.status ? "" : "Live · " }}<CountFade :value="event.attendees" :width="3" /> connected</template>
          <template v-else-if="event.phase === 'ended'">{{ details.status ? "" : "Ended" }}</template>
          <template v-else>{{ details.status ? "" : statusLine(event, "attendee") }}</template>
        </p>

        <!-- Feed first: one thin row (host, locker, who's connected) -->
        <div class="strip" :class="feed ? 'line' : { tall: expanded }">
          <CircuitEvent :event="event" :variant="feed ? 'line' : expanded ? 'compact' : 'strip'" :capacity="capacity" :drop-key="dropKey" />
        </div>
        <p class="privacy">End-to-end encrypted</p>

        <p class="expiry" :class="{ urgent: expiry.urgent }">
          <PIcon :name="expiry.urgent ? 'alert' : 'lock'" :size="15" /><span>{{ expiry.text }}</span>
        </p>

        <p v-if="expanded" class="side-links">
          <a :href="reportHref">Report this event</a> · <button type="button" class="link-btn" @click="aup">Acceptable use</button>
        </p>
      </component>

      <section class="feed-col" aria-label="Posts">
        <Transition name="fade">
          <button v-if="unseen > 0" type="button" class="new-pill" @click="toTop">↑ {{ unseen }} new {{ unseen === 1 ? "post" : "posts" }}</button>
        </Transition>
        <div ref="feed" class="feed" :class="{ instant: event.loadingHistory }" @scroll="onScroll">
          <div class="feed-inner">
            <template v-if="!event.posts.length && !event.loadingHistory">
              <EmptyBoard v-if="details.status" label="No posts yet" />
              <p v-else class="empty">Nothing posted yet</p>
            </template>
            <TransitionGroup name="post">
              <div v-for="p in newestFirst" :key="p.id" class="item">
                <PCard :paste="p" event-role="attendee" :now="now" @download="downloadPost" @open="viewing = $event" />
              </div>
            </TransitionGroup>
            <p v-if="event.loadingHistory" class="loading" role="status">Loading…</p>
            <footer class="foot">
              <a :href="reportHref">Report this event</a> · <button type="button" class="link-btn" @click="aup">Acceptable use</button>
              <span class="fine">Reporting opens your email app with this event’s id only.</span>
            </footer>
          </div>
        </div>
      </section>
    </template>

    <p class="sr-only" aria-live="polite">{{ announce }}</p>

    <Transition name="toast">
      <div v-if="event.notice" :key="event.notice.id" class="notice" role="status">
        <PIcon name="alert" :size="18" /><span>{{ event.notice.text }}</span>
      </div>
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
import { downloadPost, eventNotify, expiryLine, PLAN, statusLine, type ProtoEvent } from "../../mock-event";
import { details } from "../../details";
import { layoutState } from "../../layout";
import CountFade from "./CountFade.vue";
import EmptyBoard from "./board/EmptyBoard.vue";
import Led, { type LedState } from "./board/Led.vue";
import CircuitEvent from "./circuit/EventStage.vue";

const KIND_WORD: Record<ProtoPaste["kind"], string> = { text: "text", otp: "code", markdown: "notes", link: "link", code: "code", image: "image", file: "file" };

export default defineComponent({
  components: { CountFade, CircuitEvent, EmptyBoard, Led, PCard, PIcon },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
  },
  setup: () => ({ details }),
  data: () => ({
    width: 0,
    now: Date.now(),
    menu: false,
    atTop: true,
    unseen: 0,
    dropKey: 0,
    announce: "",
    pending: [] as string[],
    viewing: null as ProtoPaste | null,
    observer: null as ResizeObserver | null,
    timers: { tick: 0, announce: 0 } as Record<"tick" | "announce", ReturnType<typeof setTimeout> | 0>,
  }),
  computed: {
    expanded(): boolean {
      return this.width >= 840;
    },
    /** Layout switch: the board shrinks to a one-row strip. */
    feed(): boolean {
      return layoutState.layout === "feed";
    },
    capacity(): number {
      return PLAN.maxAttendees;
    },
    led(): LedState {
      if (this.event.phase === "live") return "live";
      if (this.event.phase === "connecting") return "connecting";
      return "ended";
    },
    newestFirst(): ProtoPaste[] {
      return [...this.event.posts].reverse();
    },
    expiry(): { text: string; urgent: boolean } {
      return expiryLine(this.event, this.now);
    },
    reportHref(): string {
      const subject = encodeURIComponent(`Report: Paste Deck event ${this.event.id}`);
      const body = encodeURIComponent(`Event id: ${this.event.id}\n\nWhat's wrong:`);
      return `mailto:?subject=${subject}&body=${body}`;
    },
  },
  watch: {
    "event.posts.length"(now: number, before: number) {
      if (this.event.loadingHistory || now <= before) return;
      // Only real new posts (appended, newest last), not a history reload.
      const fresh = this.event.posts.slice(before);
      if (this.atTop) this.dropKey++;
      else this.unseen += fresh.length;
      this.queueAnnounce(fresh.map((p) => KIND_WORD[p.kind]));
    },
    "event.loadingHistory"(loading: boolean) {
      if (loading) {
        this.unseen = 0;
        return;
      }
      this.say(`${this.event.posts.length} posts`);
    },
    "event.phase"(phase: string) {
      if (phase === "expired") this.$nextTick(() => (this.$refs.goneHead as HTMLElement | undefined)?.focus());
    },
  },
  mounted() {
    this.observer = new ResizeObserver(([entry]) => {
      if (entry) this.width = entry.contentRect.width;
    });
    this.observer.observe(this.$refs.root as HTMLElement);
    this.timers.tick = setInterval(() => (this.now = Date.now()), 60_000);
    document.addEventListener("click", this.closeMenu);
  },
  beforeUnmount() {
    this.observer?.disconnect();
    if (this.timers.tick) clearInterval(this.timers.tick);
    if (this.timers.announce) clearTimeout(this.timers.announce);
    document.removeEventListener("click", this.closeMenu);
  },
  methods: {
    statusLine,
    downloadPost,
    closeMenu() {
      this.menu = false;
    },
    aup() {
      this.menu = false;
      eventNotify(this.event, "In the app, this opens the acceptable use page.");
    },
    leave() {
      this.menu = false;
      eventNotify(this.event, "You left. Open the link again to come back while the event is kept.");
    },
    onScroll() {
      const el = this.$refs.feed as HTMLElement | undefined;
      if (!el) return;
      this.atTop = el.scrollTop < 40;
      if (this.atTop) this.unseen = 0;
    },
    toTop() {
      (this.$refs.feed as HTMLElement | undefined)?.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      this.unseen = 0;
    },
    /** One polite announcement per 2 s window (17 §4.3). Count changes are never announced. */
    queueAnnounce(words: string[]) {
      this.pending.push(...words);
      if (this.timers.announce) return;
      this.timers.announce = setTimeout(() => {
        const n = this.pending.length;
        this.say(n === 1 ? `New post: ${this.pending[0]}` : `${n} new posts`);
        this.pending = [];
        this.timers.announce = 0;
      }, 2000);
    },
    say(text: string) {
      this.announce = "";
      this.$nextTick(() => (this.announce = text));
    },
  },
});
</script>

<style scoped>
.ev-att {
  container: room / inline-size;
  height: 100%;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(120% 50% at 50% 0%, color-mix(in oklab, var(--pd-color-accent) 9%, transparent), transparent 70%),
    var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  font-size: var(--pd-type-body-size);
  line-height: var(--pd-type-body-line);
}
.ev-att.expanded {
  flex-direction: row;
}
button {
  font: inherit;
  color: inherit;
}
a {
  color: var(--pd-color-accent-text);
}
h1 {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  font-weight: var(--pd-type-title-weight);
  letter-spacing: var(--pd-type-title-tracking);
}
.fine {
  display: block;
  margin-top: 4px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}

/* ---------- Top (compact) / side panel (expanded) ---------- */
.top {
  flex: none;
  display: flex;
  flex-direction: column;
  padding: calc(env(safe-area-inset-top) + 12px) var(--pd-size-margin) 0;
  position: relative;
  z-index: 3;
}
.expanded .top {
  width: 300px;
  padding: 24px 20px 24px 28px;
  border-right: 1px solid var(--pd-color-border);
  overflow-y: auto;
}
.title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.compact h1 {
  font-size: 24px;
  line-height: 30px;
}
.status {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: var(--pd-type-footnote-size);
  font-weight: 600;
}
.state-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 3px;
  background: var(--pd-color-text-secondary);
}
.state-dot.live {
  background: var(--pd-color-success);
}
.strip {
  height: 112px;
  margin: 2px calc(var(--pd-size-margin) * -1) 0;
  position: relative;
}
.strip.tall {
  height: 220px;
  margin: 12px 0 4px;
}
.strip.line {
  height: 44px;
  margin: 4px 0 2px;
}
.expanded .strip.line {
  margin: 12px 0 4px;
}
.privacy {
  margin: 0 0 4px;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  color: var(--pd-color-text-secondary);
}
.compact .privacy {
  display: none;
}
/* Sticky by construction: it sits above the scrolling feed. */
.expiry {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 0 calc(var(--pd-size-margin) * -1);
  padding: 7px var(--pd-size-margin);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
  border-bottom: 1px solid var(--pd-color-border);
}
.expiry :deep(svg) {
  flex: none;
  margin-top: 2px;
}
.expanded .expiry {
  margin: 8px 0 0;
  padding: 10px 12px;
  border: 0;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
}
.expiry.urgent {
  background: color-mix(in oklab, var(--pd-color-warning) 16%, var(--pd-color-surface));
  color: var(--pd-color-text);
  font-weight: 650;
}
.expiry.urgent :deep(svg) {
  color: var(--pd-color-warning);
}
.side-links {
  margin: 16px 0 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.menu-wrap {
  position: relative;
}
.icon-btn {
  width: var(--pd-size-target);
  height: var(--pd-size-target);
  border: 0;
  border-radius: 50%;
  background: none;
  display: grid;
  place-items: center;
  color: var(--pd-color-accent-text);
  cursor: pointer;
}
.menu {
  position: absolute;
  right: 0;
  top: 100%;
  z-index: 10;
  min-width: 210px;
  padding: 6px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-raised);
  box-shadow: 0 12px 32px color-mix(in oklab, var(--pd-color-text) 18%, transparent), 0 0 0 1px var(--pd-color-border);
  display: flex;
  flex-direction: column;
}
.expanded .menu {
  left: auto;
}
.menu a,
.menu button {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: none;
  text-align: left;
  text-decoration: none;
  color: var(--pd-color-text);
  cursor: pointer;
}
.menu a:hover,
.menu button:hover {
  background: var(--pd-color-surface-sunken);
}
.link-btn {
  border: 0;
  background: none;
  padding: 0;
  color: var(--pd-color-accent-text);
  text-decoration: underline;
  cursor: pointer;
}

/* ---------- Feed ---------- */
.feed-col {
  flex: 1;
  min-height: 0;
  min-width: 0;
  position: relative;
  background: var(--pd-color-surface-sunken);
}
.expanded .feed-col {
  background: transparent;
}
.feed {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.feed-inner {
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px var(--pd-size-margin) calc(20px + env(safe-area-inset-bottom));
}
.expanded .feed-inner {
  padding-top: 24px;
}
.expanded .feed-inner :deep(.card) {
  box-shadow: 0 0 0 1px var(--pd-color-border);
}
.empty,
.loading {
  margin: 16px 0;
  text-align: center;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.foot {
  margin-top: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--pd-color-border);
  text-align: center;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.new-pill {
  position: absolute;
  top: 10px;
  left: 50%;
  translate: -50% 0;
  z-index: 4;
  min-height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  font-weight: 650;
  font-size: var(--pd-type-footnote-size);
  box-shadow: 0 6px 18px color-mix(in oklab, var(--pd-color-accent) 35%, transparent);
  cursor: pointer;
}

/* M20: a new post enters at the top; history arrives without animation. */
.post-enter-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-enter), transform var(--pd-motion-medium) var(--pd-motion-ease-enter);
  transition-delay: 180ms;
}
.post-enter-from {
  opacity: 0;
  transform: translateY(-16px);
}
.post-move {
  transition: transform var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.instant .post-enter-active,
.instant .post-leave-active,
.instant .post-move {
  transition: none;
}

/* ---------- Full panel ---------- */
.full-panel {
  margin: auto;
  width: min(440px, 100% - 32px);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.full-panel h1:focus {
  outline: none;
}
.full-panel p {
  margin: 0;
  color: var(--pd-color-text-secondary);
}
.gone-pic {
  height: 140px;
  position: relative;
}
.btn {
  min-height: var(--pd-size-target);
  padding: 0 16px;
  border: 0;
  border-radius: var(--pd-radius-control);
  font-weight: 650;
  cursor: pointer;
}
.btn.primary {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}

.notice {
  position: absolute;
  left: 50%;
  bottom: 32px;
  z-index: 25;
  translate: -50% 0;
  display: flex;
  align-items: center;
  gap: 10px;
  width: max-content;
  max-width: calc(100% - 32px);
  padding: 10px 14px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  font-size: var(--pd-type-footnote-size);
}
.viewer {
  position: absolute;
  inset: 0;
  z-index: 30;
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
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.fade-enter-active,
.fade-leave-active,
.toast-leave-active {
  transition: opacity var(--pd-motion-short) var(--pd-motion-ease-standard);
}
.fade-enter-from,
.fade-leave-to,
.toast-leave-to {
  opacity: 0;
}
.toast-enter-active {
  transition: transform var(--pd-motion-medium) var(--pd-motion-ease-enter), opacity var(--pd-motion-medium);
}
.toast-enter-from {
  transform: translateY(8px);
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .post-enter-from,
  .toast-enter-from {
    transform: none;
  }
  .post-enter-active {
    transition-delay: 0ms;
  }
  .post-move {
    transition: none;
  }
}
</style>
