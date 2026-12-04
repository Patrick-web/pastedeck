<template>
  <div ref="root" class="native" :class="[expanded ? 'expanded' : 'compact', `view-${view}`]">
    <!-- Deleted -->
    <section v-if="event.phase === 'expired'" class="gone" role="status">
      <span class="gone-icon"><PIcon name="lock" :size="28" /></span>
      <h2>{{ view === "attendee" ? "This event is over" : "Event deleted" }}</h2>
      <p>{{ view === "attendee" ? "Its posts and files were deleted from the server, as planned. Anything you downloaded is still on this device." : "Every post and file is gone from the server. Attendees now see that the event is over." }}</p>
      <button type="button" class="btn primary">Go to the start page</button>
    </section>

    <!-- Projector -->
    <Presenter v-else-if="view === 'presenter'" :event="event" />

    <!-- Host -->
    <template v-else-if="view === 'host'">
      <aside v-if="expanded" class="sidebar" aria-label="Event">
        <p class="side-title">Your event</p>
        <HostPanel :event="event" :now="now" @present="presenting = true" @end="confirm = 'end'" @delete="confirm = 'delete'" @leave="leaveEvent(event)" />
      </aside>
      <main class="main">
        <header class="header">
          <div class="titlebar">
            <div class="title">
              <span class="room-name">{{ expanded ? "Your posts" : "Your event" }}</span>
              <span class="sub"><span class="dot" :class="`is-${event.phase}`"></span>{{ statusLine(event, "host") }}</span>
            </div>
            <button v-if="!expanded && event.phase === 'live'" type="button" class="icon-btn" aria-label="Present" @click="presenting = true"><PIcon name="qr" :size="20" /></button>
            <button v-if="!expanded" type="button" class="icon-btn" aria-label="Event details" :aria-expanded="sheet" @click="sheet = true"><PIcon name="more" :size="20" /></button>
          </div>
        </header>
        <div v-if="event.files === 'live' && event.phase === 'live'" class="banner" role="note">
          <PIcon name="alert" :size="18" />
          <span>Files are shared live: they reach only people connected now, and up to {{ liveLimit }} each. Text and links are kept for everyone.</span>
        </div>

        <div class="timeline">
          <div v-if="!event.posts.length && event.phase === 'live'" class="empty">
            <h2>Nothing posted yet</h2>
            <p>Post a link, code or a file. Everyone here gets it, and so does anyone who joins later.</p>
            <button type="button" class="btn quiet" @click="presenting = true"><PIcon name="qr" :size="18" /> Show the QR code on screen</button>
          </div>
          <div v-if="!event.posts.length && event.phase === 'ended'" class="empty">
            <h2>Nothing was posted</h2>
            <p>This event ended without any posts. You can delete it now, or let it be deleted on its own.</p>
          </div>
          <PCard v-for="p in newestFirst" :key="p.id" :paste="p" event-role="host" :now="now" class="mine" @open="viewing = $event" />
        </div>

        <div v-if="event.notice" class="notice" role="status"><span>{{ event.notice.text }}</span></div>

        <div v-if="event.phase === 'ended'" class="ended" role="status">
          <b>You ended this event.</b>
          <span>{{ expiry.text }}. Attendees can still download until then.</span>
          <button type="button" class="btn danger" @click="confirm = 'delete'">Delete now…</button>
        </div>
        <PComposer v-else :event="event" :show-recipient="false" />
      </main>

      <!-- Compact: event sheet -->
      <div v-if="sheet && !expanded" class="scrim" @click.self="sheet = false">
        <div class="sheet" role="dialog" aria-label="Event details">
          <div class="grabber" aria-hidden="true"></div>
          <div class="sheet-head"><b>Event</b><button type="button" class="link-btn" @click="sheet = false">Done</button></div>
          <HostPanel :event="event" :now="now" @present="openPresenter" @end="confirm = 'end'" @delete="confirm = 'delete'" @leave="leaveEvent(event)" />
        </div>
      </div>

      <!-- One-time: save your host link -->
      <div v-if="!event.hostLinkSaved" class="scrim center">
        <div class="dialog save" role="dialog" aria-labelledby="save-title" aria-modal="true">
          <span class="gone-icon"><PIcon name="lock" :size="24" /></span>
          <h2 id="save-title">Save your host link</h2>
          <p>It’s the only way to post to this event, end it or delete it, from this or any other device. We can’t send it to you again.</p>
          <code class="host-link">{{ event.hostLink.replace(/^https?:\/\//, "") }}</code>
          <div class="row">
            <button type="button" class="btn primary" @click="copyHost"><PIcon :name="copied ? 'check' : 'copy'" :size="16" /> {{ copied ? "Copied" : "Copy host link" }}</button>
            <button type="button" class="btn quiet" @click="shareHost"><PIcon name="open" :size="16" /> Share to yourself</button>
          </div>
          <p class="warning"><PIcon name="alert" :size="14" /> Keep it private. Anyone with it can post as you. Attendees get a different link.</p>
          <button type="button" class="btn link" @click="saveHostLink(event)">{{ copied ? "Continue" : "I’ve saved it" }}</button>
        </div>
      </div>

      <Presenter v-if="presenting" :event="event" closable @close="presenting = false" />
    </template>

    <!-- Attendee -->
    <template v-else>
      <aside v-if="expanded" class="sidebar" aria-label="Event">
        <p class="side-title">Event</p>
        <p class="status"><span class="dot" :class="`is-${event.phase}`"></span>{{ statusLine(event, "attendee") }}</p>
        <p class="expiry" :class="{ urgent: expiry.urgent }"><PIcon v-if="expiry.urgent" name="alert" :size="14" />{{ expiry.text }}</p>
        <p class="privacy"><PIcon name="lock" :size="14" /> Encrypted on the host’s device. The server stores it but can’t read it.</p>
        <div class="side-links">
          <button type="button" class="link-btn">Report this event</button>
          <button type="button" class="link-btn">Acceptable use</button>
          <button type="button" class="link-btn">Leave</button>
        </div>
      </aside>
      <main class="main">
        <header v-if="!expanded" class="header">
          <div class="titlebar">
            <div class="title">
              <span class="room-name">Event</span>
              <span class="sub"><span class="dot" :class="`is-${event.phase}`"></span>{{ statusLine(event, "attendee") }}</span>
            </div>
            <div class="menu-wrap">
              <button type="button" class="icon-btn" aria-label="More" :aria-expanded="menu" @click="menu = !menu"><PIcon name="more" :size="20" /></button>
              <div v-if="menu" class="menu" role="menu">
                <button type="button" role="menuitem">Report this event</button>
                <button type="button" role="menuitem">Acceptable use</button>
                <button type="button" role="menuitem">Leave</button>
              </div>
            </div>
          </div>
          <p class="expiry bar" :class="{ urgent: expiry.urgent }"><PIcon v-if="expiry.urgent" name="alert" :size="14" />{{ expiry.text }}</p>
        </header>
        <div v-if="event.phase === 'ended'" class="banner" role="status">
          <PIcon name="lock" :size="18" />
          <span>The host ended this event. Nothing new will be posted.</span>
        </div>
        <div v-else-if="event.files === 'live'" class="banner" role="note">
          <PIcon name="alert" :size="18" />
          <span>Files are shared live: keep this page open to get them.</span>
        </div>

        <button v-if="newAbove" type="button" class="new-pill top" @click="toTop">↑ {{ newAbove }} new {{ newAbove === 1 ? "post" : "posts" }}</button>

        <div ref="scroller" class="timeline feed" @scroll="onScroll">
          <div v-if="!event.posts.length && !event.loadingHistory" class="empty">
            <h2>Nothing posted yet</h2>
            <p>Keep this page open. Links, code and files appear here as soon as the host shares them.</p>
          </div>
          <PCard v-for="p in newestFirst" :key="p.id" :paste="p" event-role="attendee" :now="now" @open="viewing = $event" @download="downloadPost" />
          <p v-if="event.loadingHistory" class="loader" role="status"><span class="spinner" aria-hidden="true"></span> Loading earlier posts…</p>
          <footer v-if="!expanded" class="feed-foot">
            <p><PIcon name="lock" :size="14" /> Encrypted on the host’s device. The server stores it but can’t read it.</p>
            <p><button type="button" class="link-btn">Report this event</button> · <button type="button" class="link-btn">Acceptable use</button></p>
          </footer>
        </div>

        <div v-if="event.notice" class="notice" role="status"><span>{{ event.notice.text }}</span></div>
      </main>
    </template>

    <!-- Confirmations -->
    <div v-if="confirm" class="scrim" :class="sheetConfirm ? '' : 'center'" @click.self="confirm = null">
      <div class="dialog confirm" :class="{ 'action-sheet': sheetConfirm }" role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-body">
        <h2 id="confirm-title">{{ confirm === "end" ? "End the event?" : "Delete the event now?" }}</h2>
        <p id="confirm-body">{{ confirmBody }}</p>
        <div class="confirm-actions">
          <button type="button" class="btn quiet cancel" @click="confirm = null">Cancel</button>
          <button type="button" class="btn" :class="confirm === 'end' ? 'primary' : 'danger-fill'" @click="doConfirm">{{ confirm === "end" ? "End event" : "Delete for everyone" }}</button>
        </div>
      </div>
    </div>

    <div v-if="viewing" class="viewer" role="dialog" aria-label="Image viewer" @click.self="viewing = null">
      <button type="button" class="viewer-close" aria-label="Close" @click="viewing = null"><PIcon name="x" :size="22" /></button>
      <img v-for="f in viewing.files" :key="f.name" :src="f.url" :alt="f.name" />
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PCard from "../parts/PCard.vue";
import PComposer from "../parts/PComposer.vue";
import PIcon from "../parts/PIcon.vue";
import HostPanel from "./native/HostPanel.vue";
import Presenter from "./native/Presenter.vue";
import type { ProtoPaste } from "../mock";
import {
  deleteEvent, downloadPost, endEvent, expiryLine, formatDuration, leaveEvent, PLAN, saveHostLink, statusLine,
  type EventView, type ProtoEvent,
} from "../mock-event";

export default defineComponent({
  components: { HostPanel, PCard, PComposer, PIcon, Presenter },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
    view: { type: String as PropType<EventView>, required: true },
  },
  data: () => ({
    width: 0,
    now: Date.now(),
    viewing: null as ProtoPaste | null,
    presenting: false,
    sheet: false,
    menu: false,
    confirm: null as null | "end" | "delete",
    copied: false,
    atTop: true,
    seen: 0,
    skin: "",
    timer: 0 as ReturnType<typeof setInterval> | 0,
    observer: null as ResizeObserver | null,
  }),
  computed: {
    expanded(): boolean {
      return this.width >= 840;
    },
    newestFirst(): ProtoPaste[] {
      return [...this.event.posts].reverse();
    },
    expiry(): { text: string; urgent: boolean } {
      return expiryLine(this.event, this.now);
    },
    liveLimit(): string {
      return `${PLAN.maxLiveFileSize / 1_000_000} MB`;
    },
    newAbove(): number {
      return this.atTop ? 0 : Math.max(0, this.event.posts.length - this.seen);
    },
    /** iOS confirms with an action sheet; everyone else with a dialog (events.md, platform table). */
    sheetConfirm(): boolean {
      return this.skin === "ios" && !this.expanded;
    },
    confirmBody(): string {
      const keep = formatDuration(PLAN.retentionAfterEnd);
      return this.confirm === "end"
        ? `Nobody can post or join after this. Attendees can still download for ${keep}, then everything is deleted.`
        : "Every post and file is deleted from the server straight away, for everyone. This can’t be undone.";
    },
  },
  watch: {
    "event.posts.length"(n: number, old: number) {
      if (this.atTop) this.seen = n;
      else if (n < old) this.seen = n;
    },
    view() {
      this.presenting = false;
      this.sheet = false;
    },
  },
  mounted() {
    const root = this.$refs.root as HTMLElement;
    this.skin = root.closest<HTMLElement>("[data-skin]")?.dataset.skin ?? "";
    this.observer = new ResizeObserver(([entry]) => (this.width = entry?.contentRect.width ?? 0));
    this.observer.observe(root);
    this.timer = setInterval(() => (this.now = Date.now()), 15_000);
    this.seen = this.event.posts.length;
    addEventListener("keydown", this.onKey);
  },
  beforeUnmount() {
    this.observer?.disconnect();
    if (this.timer) clearInterval(this.timer);
    removeEventListener("keydown", this.onKey);
  },
  methods: {
    statusLine,
    downloadPost,
    leaveEvent,
    saveHostLink,
    onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (this.view === "host" && !this.presenting && (e.key === "p" || e.key === "P") && this.event.phase === "live") this.presenting = true;
      if (e.key === "Escape") {
        this.confirm = null;
        this.sheet = false;
        this.menu = false;
      }
    },
    openPresenter() {
      this.sheet = false;
      this.presenting = true;
    },
    doConfirm() {
      if (this.confirm === "end") endEvent(this.event);
      else deleteEvent(this.event);
      this.confirm = null;
      this.sheet = false;
    },
    copyHost() {
      void navigator.clipboard?.writeText(this.event.hostLink).catch(() => {});
      this.copied = true;
    },
    shareHost() {
      if (navigator.share) void navigator.share({ url: this.event.hostLink }).catch(() => {});
      else this.copyHost();
    },
    onScroll() {
      const el = this.$refs.scroller as HTMLElement;
      this.atTop = el.scrollTop < 40;
      if (this.atTop) this.seen = this.event.posts.length;
    },
    toTop() {
      (this.$refs.scroller as HTMLElement | undefined)?.scrollTo({ top: 0, behavior: "smooth" });
      this.seen = this.event.posts.length;
      this.atTop = true;
    },
  },
});
</script>

<style scoped>
.native {
  container: room / inline-size;
  height: 100%;
  display: flex;
  background: var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  font-size: var(--pd-type-body-size);
  line-height: var(--pd-type-body-line);
  letter-spacing: var(--pd-type-body-tracking);
  position: relative;
  overflow: hidden;
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}
button {
  font: inherit;
  color: inherit;
}
h2 {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  font-weight: var(--pd-type-title-weight);
}
p {
  margin: 0;
}

/* ---------- Header ---------- */
.header {
  position: relative;
  z-index: 2;
  background: var(--header-bg, var(--pd-color-bg));
  border-bottom: var(--header-border, 0);
  padding-top: env(safe-area-inset-top);
}
.titlebar {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: var(--pd-size-bar);
  padding: 0 calc(var(--pd-size-margin) - 8px) 0 var(--pd-size-margin);
}
.title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  text-align: var(--title-align, left);
}
.room-name {
  font-size: var(--pd-type-headline-size);
  font-weight: var(--pd-type-headline-weight);
  line-height: var(--pd-type-headline-line);
}
.sub {
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: var(--title-justify, flex-start);
  gap: 6px;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--pd-color-text-secondary);
  flex: none;
}
.dot.is-live {
  background: var(--pd-color-success);
}
.icon-btn {
  width: var(--pd-size-target);
  height: var(--pd-size-target);
  border: 0;
  background: none;
  border-radius: var(--pd-radius-control);
  display: grid;
  place-items: center;
  color: var(--pd-color-accent-text);
  cursor: pointer;
}
.expiry {
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.expiry.bar {
  padding: 0 var(--pd-size-margin) 10px;
  text-align: var(--title-align, left);
}
.expiry.urgent {
  color: var(--pd-color-danger);
  font-weight: 600;
}
.expiry :deep(svg),
.privacy :deep(svg),
.warning :deep(svg),
.feed-foot :deep(svg) {
  vertical-align: -2px;
  margin-right: 4px;
}
.menu-wrap {
  position: relative;
}
.menu {
  position: absolute;
  right: 0;
  top: 100%;
  z-index: 10;
  min-width: 200px;
  padding: 6px;
  border-radius: var(--pd-radius-card);
  background: var(--pd-color-surface-raised, var(--pd-color-surface));
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22);
  display: flex;
  flex-direction: column;
}
.menu button {
  text-align: left;
  border: 0;
  background: none;
  padding: 10px 12px;
  border-radius: var(--pd-radius-control);
  cursor: pointer;
}
.menu button:hover {
  background: var(--pd-color-surface-sunken);
}

/* ---------- Timeline ---------- */
.timeline {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px var(--pd-size-margin) 16px;
}
.timeline > * {
  width: 100%;
  max-width: 720px;
  margin-inline: auto;
}
.card.mine {
  background: var(--mine-bg, var(--pd-color-surface));
}
.empty {
  margin-block: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  padding: 24px;
  color: var(--pd-color-text-secondary);
}
.empty h2 {
  color: var(--pd-color-text);
}
.loader {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--pd-color-text-secondary);
  font-size: var(--pd-type-footnote-size);
}
.spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--pd-color-border);
  border-top-color: var(--pd-color-accent);
  animation: spin 0.9s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(1turn);
  }
}
.feed-foot {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
  text-align: center;
}
.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px var(--pd-size-margin);
  background: var(--pd-color-surface-sunken);
  font-size: var(--pd-type-footnote-size);
}
.banner :deep(svg) {
  flex: none;
}
.link-btn {
  border: 0;
  background: none;
  color: var(--pd-color-accent-text);
  font-weight: 600;
  cursor: pointer;
  padding: 6px 0;
}
.new-pill {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3;
  border: 0;
  padding: 8px 14px;
  border-radius: 999px;
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
  font-weight: 600;
  font-size: var(--pd-type-footnote-size);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.2);
  cursor: pointer;
}
.new-pill.top {
  top: calc(var(--pd-size-bar) + 76px);
}
.expanded .new-pill.top {
  top: 16px;
}
.notice {
  margin: 0 var(--pd-size-margin) 8px;
  padding: 8px 12px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
  font-size: var(--pd-type-footnote-size);
}
.ended {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  padding: 12px var(--pd-size-margin) calc(12px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--pd-color-border);
  background: var(--pd-color-surface);
  font-size: var(--pd-type-footnote-size);
}
.ended span {
  flex: 1 1 220px;
  color: var(--pd-color-text-secondary);
}

/* ---------- Sidebar (expanded) ---------- */
.sidebar {
  width: 300px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px 16px;
  background: var(--sidebar-bg, var(--pd-color-surface-sunken));
  border-right: 1px solid var(--pd-color-border);
  overflow-y: auto;
}
.side-title {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  font-weight: 650;
}
.status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}
.privacy {
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
  padding: 10px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface);
}
.side-links {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

/* ---------- Buttons ---------- */
.btn {
  min-height: var(--pd-size-control);
  padding: 0 16px;
  border-radius: var(--pd-radius-control);
  border: 0;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
}
.btn.primary {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}
.btn.quiet {
  background: var(--pd-color-surface);
  color: var(--pd-color-accent-text);
  box-shadow: inset 0 0 0 1px var(--pd-color-border);
}
.btn.danger {
  background: none;
  color: var(--pd-color-danger);
  box-shadow: inset 0 0 0 1px var(--pd-color-border);
}
.btn.danger-fill {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger, #fff);
}
.btn.link {
  background: none;
  color: var(--pd-color-accent-text);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}

/* ---------- Overlays ---------- */
.scrim {
  position: absolute;
  inset: 0;
  z-index: 25;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: flex-end;
  animation: fade var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.scrim.center {
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.sheet {
  width: 100%;
  max-height: 88%;
  overflow-y: auto;
  padding: 8px var(--pd-size-margin) calc(20px + env(safe-area-inset-bottom));
  border-radius: var(--sheet-radius, 14px 14px 0 0);
  background: var(--pd-color-bg);
  animation: rise var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.grabber {
  width: 36px;
  height: 5px;
  border-radius: 3px;
  margin: 0 auto 8px;
  background: var(--pd-color-border);
}
.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: var(--pd-type-headline-size);
}
.dialog {
  width: min(440px, 100%);
  padding: 24px;
  border-radius: var(--dialog-radius, 14px);
  background: var(--pd-color-surface-raised, var(--pd-color-surface));
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.save {
  align-items: center;
  text-align: center;
}
.host-link {
  width: 100%;
  padding: 10px;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
  font-family: var(--pd-font-mono);
  font-size: var(--pd-type-caption-size);
  overflow-wrap: anywhere;
}
.warning {
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
}
.confirm p {
  color: var(--pd-color-text-secondary);
}
.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}
/* iOS action sheet: destructive action first, Cancel last, full width. */
.action-sheet {
  width: 100%;
  margin: 8px;
  text-align: center;
  border-radius: 14px;
}
.action-sheet .confirm-actions {
  flex-direction: column-reverse;
}
.action-sheet .btn {
  width: 100%;
}
.gone {
  margin: auto;
  max-width: 440px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
}
.gone p {
  color: var(--pd-color-text-secondary);
}
.gone-icon {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
}
.viewer {
  position: absolute;
  inset: 0;
  z-index: 40;
  background: rgba(0, 0, 0, 0.92);
  display: flex;
  gap: 12px;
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
@keyframes fade {
  from {
    opacity: 0;
  }
}
@keyframes rise {
  from {
    transform: translateY(30%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .scrim,
  .sheet {
    animation: none;
  }
  .spinner {
    animation-duration: 3s;
  }
}

/* ================= Skin idioms (as NativeRoom) ================= */
[data-skin="ios"] .native {
  --title-align: center;
  --title-justify: center;
  --header-bg: color-mix(in srgb, var(--pd-color-bg) 78%, transparent);
  --header-border: 0.5px solid var(--pd-color-border);
  --mine-bg: color-mix(in srgb, var(--pd-color-accent) 9%, var(--pd-color-surface));
}
[data-skin="ios"] .header {
  backdrop-filter: saturate(1.8) blur(20px);
  -webkit-backdrop-filter: saturate(1.8) blur(20px);
}
[data-skin="ios"] .titlebar .title {
  padding-left: calc(var(--pd-size-target) * 2 - 8px);
}
[data-skin="android"] .native {
  --mine-bg: color-mix(in srgb, var(--pd-color-accent) 12%, var(--pd-color-surface));
  --sheet-radius: 28px 28px 0 0;
  --dialog-radius: 28px;
}
[data-skin="android"] .room-name {
  font-size: var(--pd-type-title-size);
  line-height: var(--pd-type-title-line);
  font-weight: 400;
}
[data-skin="android"] .confirm .btn {
  background: none;
  box-shadow: none;
  color: var(--pd-color-accent-text);
}
[data-skin="android"] .confirm .btn.danger-fill {
  color: var(--pd-color-danger);
}
[data-skin="android"] .notice {
  background: var(--pd-color-text);
  color: var(--pd-color-bg);
  border-radius: 4px;
}
[data-skin="mac"] .native {
  --sidebar-bg: color-mix(in srgb, var(--pd-color-bg) 70%, var(--pd-color-surface-sunken));
  --header-border: 1px solid var(--pd-color-border);
  --mine-bg: var(--pd-color-surface);
  --dialog-radius: 10px;
}
[data-skin="windows"] .native {
  --header-border: 1px solid var(--pd-color-border);
  --mine-bg: var(--pd-color-surface);
  --dialog-radius: 8px;
  --pd-icon-stroke: 1.5;
}
[data-skin="windows"] .notice {
  border-left: 3px solid var(--pd-color-accent);
  border-radius: 4px;
}
</style>
