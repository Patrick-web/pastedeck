<template>
  <div ref="root" class="ev-att" :class="expanded ? 'expanded' : 'compact'">
    <!-- Deleted or expired: replaces the feed -->
    <section v-if="deleted" class="full-panel" data-test="event-expired">
      <div class="gone-pic" aria-hidden="true">
        <EventStage variant="compact" phase="expired" :capacity="limits.maxAttendees" />
      </div>
      <h1 ref="goneHead" tabindex="-1">Event ended</h1>
      <p v-if="endReason" data-test="end-reason">{{ endReason }}</p>
      <p>Files you saved are still on this device.</p>
      <button type="button" class="btn primary" data-test="leave-event" @click="$emit('leave')">Leave</button>
    </section>

    <template v-else>
      <div class="main">
      <component :is="expanded ? 'aside' : 'header'" class="top" :aria-label="expanded ? 'Event' : undefined">
        <div class="title-row">
          <h1 data-test="event-title">{{ title }}</h1>
          <div class="actions">
            <div class="menu-wrap">
              <button type="button" class="icon-btn" aria-label="More" aria-haspopup="menu" :aria-expanded="menu" data-test="event-menu" @click.stop="menu = !menu">
                <PIcon name="more" :size="22" />
              </button>
              <div v-if="menu" class="menu pd-pop" role="menu" @keydown.esc="menu = false" @click.stop>
                <button type="button" role="menuitem" data-test="settings" @click="menuSettings">Settings</button>
                <a v-if="report" role="menuitem" :href="report" data-test="report-event" @click="menu = false">Report this event</a>
                <a role="menuitem" href="/acceptable-use.html" target="_blank" rel="noopener" data-test="acceptable-use" @click="menu = false">Acceptable use</a>
                <button type="button" role="menuitem" data-test="leave-event" @click="$emit('leave')">Leave</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Feed first: one thin row (host, locker, who's connected) -->
        <div class="strip pd-grid">
          <EventStage variant="line" :phase="phase" :attendees="state.attendees" :capacity="limits.maxAttendees"
            :kept="timeline.items.length" :live-files="liveFiles" :drop-key="dropKey" />
        </div>
        <p class="privacy">End-to-end encrypted</p>
        <p v-if="session.unreadable" class="unreadable" role="alert" data-test="unreadable">
          {{ session.unreadable }} {{ session.unreadable === 1 ? "post" : "posts" }} couldn't be opened. Check that you opened the full link you were given.
        </p>

        <p v-if="expiry" class="expiry" :class="{ urgent: expiry.urgent }" data-test="expires">
          <PIcon :name="expiry.urgent ? 'alert' : 'lock'" :size="15" /><span>{{ expiry.text }}</span>
        </p>

        <p v-if="expanded" class="side-links">
          <template v-if="report"><a :href="report">Report this event</a> · </template>
          <a href="/acceptable-use.html" target="_blank" rel="noopener">Acceptable use</a>
        </p>
      </component>

      <section class="feed-col pd-circuit" aria-label="Posts">
        <button v-if="unseen > 0" type="button" class="new-pill pd-caps" data-test="new-posts" @click="toTop">↑ {{ unseen }} new {{ unseen === 1 ? "post" : "posts" }}</button>
        <div ref="feed" class="feed" @scroll="onScroll">
          <div class="feed-inner">
            <EventFileList :files="session.files" @download="download" />
            <p v-if="!timeline.items.length && !session.files.length" class="empty" data-test="empty">Nothing posted yet. New posts show up here.</p>
            <PasteCard v-for="e in timeline.items" :key="e.id" :entry="e" hide-sender data-test="post" @open="viewing = $event" />
            <footer class="foot">
              <template v-if="report"><a :href="report">Report this event</a> · </template>
              <a href="/acceptable-use.html" target="_blank" rel="noopener">Acceptable use</a>
            </footer>
          </div>
        </div>
      </section>
      </div>

      <!-- Status strip, as in the room and for the host: the event's state on the left, Try now when it's down -->
      <StatusStrip status-test="event-status" :wide="expanded" data-test="status-strip">
        <Led :state="led" data-test="event-led" />
        <template v-if="state.status === 'connected' && phase === 'live' && state.attendees > 0"><CountFade :value="state.attendees" :width="3" /> connected</template>
        <template v-else>{{ statusRest }}</template>
        <button v-if="state.status === 'reconnecting' || state.status === 'refused'" type="button" class="st-action" data-test="retry-now"
          @click="session.retryNow()">Try now</button>
      </StatusStrip>
    </template>

    <p class="sr-only" aria-live="polite">{{ announce }}</p>

    <div v-if="viewing && viewingUrl" class="viewer" role="dialog" aria-label="Image viewer" @click.self="viewing = null" @keydown.esc="viewing = null">
      <button type="button" class="viewer-close" aria-label="Close" @click="viewing = null"><PIcon name="x" :size="22" /></button>
      <img :src="viewingUrl" :alt="viewing.paste.text_content" />
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PasteCard from "../../ui/PasteCard.vue";
import PIcon from "../../ui/PIcon.vue";
import type { EventConnectionState } from "../../events/connection";
import type { EventSession } from "../../events/session";
import { planLimits, type PlanLimits } from "../../../shared/plans";
import type { Timeline } from "../../timeline/timeline";
import type { TimelineEntry } from "../../timeline/types";
import StatusStrip from "../../ui/StatusStrip.vue";
import Led, { type LedState } from "../../ui/board/Led.vue";
import CountFade from "./CountFade.vue";
import { eventLed, ledRest } from "./eventLed";
import EventFileList from "./EventFileList.vue";
import EventStage from "./EventStage.vue";
import { endReasonText, eventTitle, expiryLine, isDeleted, pasteIcon, reportHref } from "./wording";
import { eventRoute, type EventLink } from "../../events/links";

/** History arrives in a burst after joining: posts within this long of the last one aren't "new". */
const HISTORY_QUIET_MS = 1500;

export default defineComponent({
  components: { CountFade, EventFileList, EventStage, Led, PasteCard, PIcon, StatusStrip },
  props: {
    link: { type: Object as PropType<EventLink>, required: true },
    session: { type: Object as PropType<EventSession>, required: true },
    timeline: { type: Object as PropType<Timeline>, required: true },
    reportEmail: { type: String as PropType<string | null>, default: null },
  },
  emits: ["leave", "settings"],
  data: () => ({
    width: 0,
    now: Date.now(),
    menu: false,
    atTop: true,
    unseen: 0,
    dropKey: 0,
    announce: "",
    pending: [] as string[],
    /** Still taking in history: no pill, no drop, one announcement at the end. */
    history: true,
    viewing: null as TimelineEntry | null,
    observer: null as ResizeObserver | null,
    timers: { tick: 0, announce: 0, history: 0 } as Record<"tick" | "announce" | "history", ReturnType<typeof setTimeout> | 0>,
  }),
  computed: {
    state(): EventConnectionState {
      return this.session.state;
    },
    expanded(): boolean {
      return this.width >= 840;
    },
    limits(): PlanLimits {
      return planLimits(this.state.plan);
    },
    deleted(): boolean {
      return isDeleted(this.state);
    },
    endReason(): string {
      return endReasonText(this.state.endReason);
    },
    phase(): "live" | "ended" | "expired" | null {
      return this.deleted ? "expired" : this.state.event;
    },
    liveFiles(): boolean {
      return this.state.files === "live";
    },
    led(): LedState {
      return eventLed(this.state);
    },
    statusRest(): string {
      return ledRest(this.state, "attendee");
    },
    expiry(): { text: string; urgent: boolean } | null {
      return expiryLine(this.state, this.limits, this.now);
    },
    /** A named event's name as words, or "Event". */
    title(): string {
      return eventTitle(this.link);
    },
    report(): string {
      // The route ("n/<id>" for a named event) is what the admin takedown path takes.
      return reportHref(this.reportEmail, eventRoute(this.link));
    },
    viewingUrl(): string {
      const p = this.viewing?.paste;
      return p && p.paste_type === "image" ? p.file_url : "";
    },
  },
  watch: {
    "timeline.items.length"(count: number, before: number) {
      if (count <= before) return;
      const fresh = this.timeline.items.slice(0, count - before);
      if (this.history) {
        this.quietHistory();
        return;
      }
      if (this.atTop) this.dropKey++;
      else this.unseen += fresh.length;
      this.queueAnnounce(fresh.map((e) => pasteIcon(e.paste)));
    },
    "session.files.length"(count: number, before: number) {
      if (count > before && !this.history) this.queueAnnounce(["file"]);
    },
    deleted(gone: boolean) {
      if (gone) this.$nextTick(() => (this.$refs.goneHead as HTMLElement | undefined)?.focus());
    },
  },
  mounted() {
    // Measure now, before the first paint, so a wide screen never shows the phone layout first.
    const width = (this.$refs.root as HTMLElement | undefined)?.getBoundingClientRect().width;
    if (width) this.width = width;
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(([entry]) => {
        if (entry) this.width = entry.contentRect.width;
      });
      this.observer.observe(this.$refs.root as HTMLElement);
    }
    this.timers.tick = setInterval(() => (this.now = Date.now()), 60_000);
    this.quietHistory();
    document.addEventListener("click", this.closeMenu);
  },
  beforeUnmount() {
    this.observer?.disconnect();
    for (const t of Object.values(this.timers)) if (t) clearTimeout(t);
    document.removeEventListener("click", this.closeMenu);
  },
  methods: {
    /** The menu's Settings: close the menu, then open settings. */
    menuSettings() {
      this.menu = false;
      this.$emit("settings");
    },
    /** History has finished once nothing new arrived for a moment; say how many posts there are, once. */
    quietHistory() {
      if (this.timers.history) clearTimeout(this.timers.history);
      this.timers.history = setTimeout(() => {
        this.timers.history = 0;
        this.history = false;
        if (this.timeline.items.length) this.say(this.timeline.items.length === 1 ? "1 post" : `${this.timeline.items.length} posts`);
      }, HISTORY_QUIET_MS);
    },
    closeMenu() {
      this.menu = false;
    },
    download(id: string) {
      void this.session.download(id);
    },
    onScroll() {
      const el = this.$refs.feed as HTMLElement | undefined;
      if (!el) return;
      this.atTop = el.scrollTop < 40;
      if (this.atTop) this.unseen = 0;
    },
    toTop() {
      const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      (this.$refs.feed as HTMLElement | undefined)?.scrollTo?.({ top: 0, behavior: reduce ? "auto" : "smooth" });
      this.unseen = 0;
      this.atTop = true;
    },
    /** One polite announcement per 2 s window. Count changes are never announced. */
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
  height: 100%;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
}
/* The event above, the status strip along the bottom */
.main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.expanded .main {
  flex-direction: row;
}
.empty {
  margin: 24px 0 0;
  text-align: center;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-footnote-size, 13px);
  color: var(--pd-color-text-secondary);
}
a {
  color: inherit;
}
h1 {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size, 28px);
  line-height: var(--pd-type-title-line, 34px);
  font-weight: 600;
}
.compact h1 {
  font-size: 24px;
  line-height: 30px;
}
.top {
  flex: none;
  display: flex;
  flex-direction: column;
  padding: calc(env(safe-area-inset-top) + 12px) var(--pd-size-margin, 16px) 0;
  position: relative;
  z-index: 3;
}
.expanded .top {
  width: 300px;
  padding: 24px 20px 24px 28px;
  border-right: 1px solid var(--pd-color-border-strong);
  overflow-y: auto;
}
.title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.actions {
  display: flex;
}
.strip {
  height: 44px;
  margin: 4px 0 2px;
  position: relative;
}
.expanded .strip {
  margin: 12px 0 4px;
}
.privacy {
  margin: 0 0 4px;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  color: var(--pd-color-text-secondary);
}
.unreadable {
  margin: 0;
  font-size: 13px;
  color: var(--pd-color-danger);
}
.expiry {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 0 calc(var(--pd-size-margin, 16px) * -1);
  padding: 7px var(--pd-size-margin, 16px);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
  border-bottom: 1px solid var(--pd-color-border-strong);
}
.expiry :deep(svg) {
  flex: none;
  margin-top: 2px;
}

.expanded .expiry {
  margin: 8px 0 0;
  padding: 10px 12px;
  border: 1px solid var(--pd-color-border);
  background: var(--pd-color-surface-sunken);
}
.expiry.urgent {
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
  width: var(--pd-size-target, 44px);
  height: var(--pd-size-target, 44px);
  border: 0;
  background: none;
  display: grid;
  place-items: center;
  cursor: pointer;
}
.menu {
  position: absolute;
  right: 0;
  top: 100%;
  z-index: 10;
  min-width: 210px;
  padding: 4px 0;
  background: var(--pd-color-surface-overlay);
  border: 1px solid var(--pd-color-border-strong);
  display: flex;
  flex-direction: column;
}
.menu a,
.menu button {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  background: none;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
/* Pressed: the same feedback for a finger, the moment it lands */
.menu a:active,
.menu button:active {
  background: var(--pd-color-surface-sunken);
}
@media (hover: hover) and (pointer: fine) {
  .menu a:hover,
  .menu button:hover {
    background: var(--pd-color-surface-sunken);
  }
}
.feed-col {
  flex: 1;
  min-height: 0;
  min-width: 0;
  position: relative;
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
  gap: 24px;
  padding: 20px var(--pd-size-margin, 16px) calc(24px + env(safe-area-inset-bottom));
}
.expanded .feed-inner {
  padding-top: 24px;
}
.foot {
  margin-top: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--pd-color-border-strong);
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
  border: 1px solid var(--pd-color-surface-inverse);
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  font-weight: 650;
  font-size: var(--pd-type-footnote-size);
  cursor: pointer;
}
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
  min-height: var(--pd-size-target, 44px);
  padding: 0 16px;
  border: 1px solid var(--pd-color-border);
  background: transparent;
  font-weight: 650;
  cursor: pointer;
}
.btn.primary {
  background: var(--pd-color-surface-inverse);
  color: var(--pd-color-on-inverse);
  border-color: var(--pd-color-surface-inverse);
}
.viewer {
  position: absolute;
  inset: 0;
  z-index: 30;
  background: var(--pd-color-bg);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 16px;
}
.viewer img {
  max-width: 100%;
  max-height: 100%;
}
.viewer-close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 44px;
  height: 44px;
  border: 1px solid var(--pd-color-border-strong);
  background: var(--pd-color-surface-overlay);
  display: grid;
  place-items: center;
  cursor: pointer;
}
</style>
