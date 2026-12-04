<template>
  <div ref="root" class="ev-host" :class="[expanded ? 'expanded' : 'compact', { feed, panes: details.panes }]">
    <!-- Deleted by you: replaces everything -->
    <section v-if="event.phase === 'expired'" class="full-panel" data-test="event-deleted">
      <div class="gone-pic" aria-hidden="true"><CircuitEvent :event="event" variant="compact" :capacity="capacity" centre-label="You" /></div>
      <h1 ref="goneHead" tabindex="-1">Event deleted</h1>
      <p>Every post and file is gone.</p>
      <div class="row-btns">
        <button type="button" class="btn primary" @click="notify('In the app, this opens “Host an event”.')">Host another event</button>
        <button type="button" class="btn" @click="leave">Leave</button>
      </div>
    </section>

    <!-- One-time: save your host link -->
    <section v-else-if="!event.hostLinkSaved" class="full-panel save" aria-labelledby="save-title">
      <div class="save-pic" aria-hidden="true"><CircuitEvent :event="event" variant="compact" :capacity="capacity" centre-label="You" /></div>
            <h1 id="save-title">Save your host link</h1>
      <p>The only way back in. It can’t be sent again.</p>
      <div class="field">
        <input class="link-field" readonly :value="event.hostLink" aria-label="Host link" @focus="selectAll" />
        <div class="row-btns">
          <button type="button" class="btn" @click="copyHost"><PIcon :name="hostCopied ? 'check' : 'copy'" :size="16" />{{ hostCopied ? "Copied" : "Copy" }}</button>
          <button v-if="canShare" type="button" class="btn" @click="shareHost"><PIcon name="open" :size="16" />Share</button>
        </div>
        <p v-if="copyFailed" class="warn-line" role="alert">Couldn’t copy. Copy the selected link.</p>
      </div>
      <p class="warn-line"><PIcon name="alert" :size="18" />Anyone with it can post as you.</p>
      <label class="check"><input v-model="savedTick" type="checkbox" /> Saved</label>
      <button type="button" class="btn primary wide" :disabled="!canContinue" @click="saveHostLink(event)">Continue</button>
    </section>

    <template v-else>
      <!-- Expanded: the event panel on the left -->
      <aside v-if="expanded" class="panel" aria-label="Event">
        <EventPanel :event="event" @present="present" @phone="openPhone" @end="ask('end')" @delete="ask('delete')" @leave="leave" />
      </aside>

      <section class="sky-col" aria-label="Your event">
        <header class="bar">
          <div class="title">
            <h1>Event</h1>
            <p class="status" role="status">
              <Led v-if="details.status" :state="led" />
              <span v-else class="state-dot" :class="event.phase" aria-hidden="true"></span>
              <template v-if="event.phase === 'live' && event.attendees > 0">{{ details.status ? "" : "Live · " }}<CountFade :value="event.attendees" :width="3" /> connected</template>
              <template v-else-if="event.phase === 'ended'">{{ details.status ? "" : "Ended · " }}<CountFade :value="event.attendees" :width="3" /> connected</template>
              <template v-else>{{ details.status ? ledRest : statusLine(event, "host") }}</template>
            </p>
            <p class="expiry" :class="{ urgent: expiry.urgent }">
              <PIcon v-if="expiry.urgent" name="alert" :size="15" />{{ expiry.text }}
            </p>
          </div>
          <button v-if="!expanded" type="button" class="event-btn" aria-haspopup="dialog" @click="sheet = true">
            <PIcon name="qr" :size="18" /> Event
          </button>
        </header>

        <!-- Feed first: the board is a one-row strip (you, the locker, who's connected) -->
        <div class="stage-box" :class="{ line: feed }">
          <CircuitEvent :event="event" :variant="feed ? 'line' : expanded ? 'full' : 'compact'" :capacity="capacity" centre-label="You" />
        </div>

        <!-- Compact, or feed first: posts and composer under the picture -->
        <template v-if="!expanded || feed">
          <div class="posts-head"><b>Your posts</b><span class="pill-count">{{ postCount }}</span></div>
          <div class="list">
            <template v-if="!event.posts.length">
              <EmptyBoard v-if="details.status" label="No posts yet" />
              <p v-else class="empty">Nothing posted yet</p>
            </template>
            <TransitionGroup name="post">
              <PCard v-for="p in newestFirst" :key="p.id" :paste="p" event-role="host" :now="now" />
            </TransitionGroup>
          </div>
          <PComposer v-if="event.phase === 'live'" class="composer-slot" :event="event" :show-recipient="false" />
          <div v-else class="ended-box" role="status"><PIcon name="lock" :size="18" /><span><b>The event has ended.</b> Nothing more can be posted. {{ expiry.text }}.</span></div>
        </template>
      </section>

      <section v-if="expanded && !feed" class="posts-col" aria-label="Your posts">
        <div class="posts-head"><b>Your posts</b><span class="pill-count">{{ postCount }}</span></div>
        <div class="list">
          <template v-if="!event.posts.length">
              <EmptyBoard v-if="details.status" label="No posts yet" />
              <p v-else class="empty">Nothing posted yet</p>
            </template>
          <TransitionGroup name="post">
            <PCard v-for="p in newestFirst" :key="p.id" :paste="p" event-role="host" :now="now" />
          </TransitionGroup>
        </div>
        <PComposer v-if="event.phase === 'live'" class="composer-slot" :event="event" :show-recipient="false" />
        <div v-else class="ended-box" role="status"><PIcon name="lock" :size="18" /><span><b>The event has ended.</b> Nothing more can be posted. {{ expiry.text }}.</span></div>
      </section>
    </template>

    <!-- Phone: the panel in a sheet -->
    <Transition name="sheet">
      <div v-if="sheet && !expanded && event.hostLinkSaved && event.phase !== 'expired'" class="scrim bottom" @click.self="sheet = false" @keydown.esc="sheet = false">
        <div class="sheet" role="dialog" aria-label="Event" aria-modal="true">
          <MountHoles v-if="details.panes" />
          <div class="sheet-head"><b>Event</b><button type="button" class="icon-btn" aria-label="Close" @click="sheet = false"><PIcon name="x" :size="20" /></button></div>
          <EventPanel :event="event" @present="present" @phone="openPhone" @end="ask('end')" @delete="ask('delete')" @leave="leave" />
        </div>
      </div>
    </Transition>

    <!-- Confirmations: focus starts on Cancel -->
    <Transition name="fade">
      <div v-if="confirming" class="scrim" @click.self="confirming = null" @keydown.esc="confirming = null">
        <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="cf-title" aria-describedby="cf-body">
          <MountHoles v-if="details.panes" />
          <template v-if="confirming === 'end'">
            <h2 id="cf-title">End the event?</h2>
            <p id="cf-body">Posting stops. Deleted <b>{{ endDeletes }}</b>. Can’t be restarted.</p>
            <div class="row-btns end">
              <button ref="cancel" type="button" class="btn" @click="confirming = null">Cancel</button>
              <button type="button" class="btn primary" @click="doEnd">End event</button>
            </div>
          </template>
          <template v-else>
            <h2 id="cf-title">Delete the event now?</h2>
            <p id="cf-body">Deletes every post and file now. Can’t be undone.</p>
            <div class="row-btns end">
              <button ref="cancel" type="button" class="btn" @click="confirming = null">Cancel</button>
              <button type="button" class="btn destructive" @click="doDelete">Delete</button>
            </div>
          </template>
        </div>
      </div>
    </Transition>

    <!-- Post from your phone: a private reveal -->
    <Transition name="fade">
      <div v-if="phone" class="scrim" @click.self="closePhone" @keydown.esc="closePhone">
        <div ref="phoneDialog" class="dialog phone" role="dialog" aria-modal="true" aria-labelledby="ph-title" tabindex="-1">
          <MountHoles v-if="details.panes" />
          <h2 id="ph-title">Post from your phone</h2>
          <template v-if="phone === 'warn'">
            <p class="warn-line"><PIcon name="alert" :size="18" />Host link. Anyone who scans it can post as you.</p>
            <div class="row-btns end">
              <button type="button" class="btn" @click="closePhone">Cancel</button>
              <button type="button" class="btn primary" @click="revealPhone">Show the code</button>
            </div>
          </template>
          <template v-else>
            <div class="phone-qr"><PQr :value="event.hostLink" label="QR code for your host link" /></div>
            <p class="fine">Hides in <span :class="{ readout: details.type }">{{ details.type ? clock(phoneLeft) : `${phoneLeft} s` }}</span></p>
            <BoardMeter v-if="details.status" :used="phoneLeft" :max="60" label="Hides in" :text="`${phoneLeft} seconds`" />
            <div class="row-btns end"><button type="button" class="btn" @click="closePhone">Done</button></div>
          </template>
        </div>
      </div>
    </Transition>

    <!-- Same-tab presenter (the fallback when a new window isn't possible) -->
    <div v-if="presenting" class="presenting">
      <EventPresenter :event="event" @close="presenting = false" />
    </div>

    <Transition name="toast">
      <div v-if="event.notice && !presenting" :key="event.notice.id" class="notice" role="status" :style="details.status ? dock : undefined">
        <PIcon name="alert" :size="18" /><span>{{ event.notice.text }}</span>
      </div>
    </Transition>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import PCard from "../../parts/PCard.vue";
import PComposer from "../../parts/PComposer.vue";
import PIcon from "../../parts/PIcon.vue";
import PQr from "../../parts/PQr.vue";
import type { ProtoPaste } from "../../mock";
import { deleteEvent, endEvent, eventNotify, expiresAt, expiryLine, leaveEvent, PLAN, saveHostLink, statusLine, type ProtoEvent } from "../../mock-event";
import { details } from "../../details";
import { layoutState } from "../../layout";
import CountFade from "./CountFade.vue";
import EmptyBoard from "./board/EmptyBoard.vue";
import Led, { type LedState } from "./board/Led.vue";
import BoardMeter from "./board/BoardMeter.vue";
import MountHoles from "./board/MountHoles.vue";
import { clock, ofMax } from "./board/readout";
import EventPanel from "./EventPanel.vue";
import EventPresenter from "./EventPresenter.vue";
import CircuitEvent from "./circuit/EventStage.vue";

export default defineComponent({
  components: { CountFade, EmptyBoard, EventPanel, EventPresenter, CircuitEvent, Led, BoardMeter, MountHoles, PCard, PComposer, PIcon, PQr },
  props: {
    event: { type: Object as PropType<ProtoEvent>, required: true },
  },
  setup: () => ({ details }),
  data: () => ({
    width: 0,
    now: Date.now(),
    sheet: false,
    confirming: null as "end" | "delete" | null,
    phone: null as "warn" | "shown" | null,
    phoneLeft: 60,
    presenting: false,
    hostCopied: false,
    copyFailed: false,
    shared: false,
    savedTick: false,
    canShare: typeof navigator !== "undefined" && typeof navigator.share === "function",
    observer: null as ResizeObserver | null,
    /** Where the status-line toast (25) docks. */
    dock: {} as Record<string, string>,
    timers: { tick: 0, phone: 0 } as Record<"tick" | "phone", ReturnType<typeof setInterval> | 0>,
  }),
  computed: {
    expanded(): boolean {
      return this.width >= 840;
    },
    /** Layout switch: posts in the centre and the board as a strip. */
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
    /** The status words the LED doesn't already say. */
    ledRest(): string {
      return this.event.phase === "live" ? `${details.type ? "000" : "0"} connected` : "";
    },
    postCount(): string {
      return details.type ? ofMax(this.event.posts.length, PLAN.maxPosts) : String(this.event.posts.length);
    },
    newestFirst(): ProtoPaste[] {
      return [...this.event.posts].reverse();
    },
    expiry(): { text: string; urgent: boolean } {
      return expiryLine(this.event, this.now);
    },
    canContinue(): boolean {
      return this.hostCopied || this.shared || this.savedTick;
    },
    /** min(now + retention, the live cap): what End would set. */
    endDeletes(): string {
      const at = expiresAt({ ...this.event, endedAt: this.now });
      return new Date(at).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    },
  },
  watch: {
    "event.notice"() {
      this.$nextTick(this.measureDock);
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
    this.timers.tick = setInterval(() => (this.now = Date.now()), 30_000);
    addEventListener("keydown", this.onKey);
  },
  beforeUnmount() {
    this.observer?.disconnect();
    if (this.timers.tick) clearInterval(this.timers.tick);
    if (this.timers.phone) clearInterval(this.timers.phone);
    removeEventListener("keydown", this.onKey);
  },
  methods: {
    statusLine,
    clock,
    measureDock() {
      const root = this.$refs.root as HTMLElement | undefined;
      const sky = root?.querySelector<HTMLElement>(".sky-col");
      if (!root) return;
      if (this.expanded && sky && this.feed) {
        const foot = sky.querySelector<HTMLElement>(":scope > .composer-slot, :scope > .ended-box");
        this.dock = { left: `${sky.offsetLeft}px`, right: `${root.offsetWidth - sky.offsetLeft - sky.offsetWidth}px`, bottom: `${foot?.offsetHeight ?? 0}px` };
      } else if (this.expanded && sky) {
        this.dock = { left: `${sky.offsetLeft}px`, right: `${root.offsetWidth - sky.offsetLeft - sky.offsetWidth}px` };
      } else {
        const foot = root.querySelector<HTMLElement>(".sky-col > .composer-slot, .sky-col > .ended-box");
        this.dock = { bottom: `${foot?.offsetHeight ?? 0}px` };
      }
    },
    saveHostLink,
    notify(text: string) {
      eventNotify(this.event, text);
    },
    leave() {
      this.sheet = false;
      leaveEvent(this.event);
    },
    present() {
      this.sheet = false;
      this.presenting = true;
    },
    onKey(e: KeyboardEvent) {
      if (this.presenting || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      if (e.key.toLowerCase() === "p" && this.event.hostLinkSaved && this.event.phase !== "expired" && !this.confirming && !this.phone) {
        e.preventDefault();
        this.present();
      }
    },
    ask(which: "end" | "delete") {
      this.sheet = false;
      this.confirming = which;
      this.$nextTick(() => (this.$refs.cancel as HTMLElement | undefined)?.focus());
    },
    doEnd() {
      this.confirming = null;
      endEvent(this.event);
    },
    doDelete() {
      this.confirming = null;
      this.presenting = false;
      deleteEvent(this.event);
    },
    openPhone() {
      this.sheet = false;
      this.phone = "warn";
      this.$nextTick(() => (this.$refs.phoneDialog as HTMLElement | undefined)?.focus());
    },
    revealPhone() {
      this.phone = "shown";
      this.phoneLeft = 60;
      this.timers.phone = setInterval(() => {
        this.phoneLeft--;
        if (this.phoneLeft <= 0) this.closePhone();
      }, 1000);
    },
    closePhone() {
      this.phone = null;
      if (this.timers.phone) clearInterval(this.timers.phone);
      this.timers.phone = 0;
    },
    selectAll(e: FocusEvent) {
      (e.target as HTMLInputElement).select();
    },
    async copyHost() {
      this.copyFailed = false;
      try {
        await navigator.clipboard.writeText(this.event.hostLink);
        this.hostCopied = true;
      } catch {
        this.copyFailed = true;
        (this.$el as HTMLElement).querySelector<HTMLInputElement>(".link-field")?.select();
      }
    },
    shareHost() {
      void navigator.share({ url: this.event.hostLink, title: "My Paste Deck host link" }).then(() => (this.shared = true)).catch(() => {});
    },
  },
});
</script>

<style scoped>
.ev-host {
  container: room / inline-size;
  height: 100%;
  display: flex;
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(120% 70% at 50% 0%, color-mix(in oklab, var(--pd-color-accent) 9%, transparent), transparent 70%),
    var(--pd-color-bg);
  color: var(--pd-color-text);
  font-family: var(--pd-font-ui);
  font-size: var(--pd-type-body-size);
  line-height: var(--pd-type-body-line);
}
button {
  font: inherit;
  color: inherit;
}
.eyebrow {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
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
  margin: 0;
  font-size: var(--pd-type-caption-size);
  line-height: var(--pd-type-caption-line);
  color: var(--pd-color-text-secondary);
}

/* ---------- Panel (expanded) ---------- */
.panel {
  width: 296px;
  flex: none;
  overflow-y: auto;
  padding: 24px 20px 24px 24px;
  border-right: 1px solid var(--pd-color-border);
  background: color-mix(in oklab, var(--pd-color-surface-sunken) 60%, transparent);
}

/* ---------- Centre: header + orbit ---------- */
.sky-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}
.bar {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: calc(env(safe-area-inset-top) + 14px) var(--pd-size-margin) 4px;
}
.expanded .bar {
  padding: 24px 28px 0 32px;
}
.title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.compact h1 {
  font-size: 22px;
  line-height: 28px;
}
.status,
.expiry {
  margin: 2px 0 0;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.status {
  color: var(--pd-color-text);
  font-weight: 600;
  gap: 4px;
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
.expiry.urgent {
  color: var(--pd-color-text);
  font-weight: 650;
}
.expiry.urgent :deep(svg) {
  color: var(--pd-color-warning);
}
.event-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--pd-size-target);
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
  font-weight: 650;
  cursor: pointer;
  flex: none;
}
.stage-box {
  position: relative;
  flex: 1;
  min-height: 0;
  margin: 8px 24px 0;
}
.compact .stage-box {
  flex: none;
  height: 196px;
  margin: 2px 8px 0;
}
.key {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 18px;
  margin: 0;
  padding: 10px 20px 18px;
  font-size: var(--pd-type-caption-size);
  color: var(--pd-color-text-secondary);
}
.key span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.k-line {
  width: 22px;
  height: 2px;
  background: color-mix(in oklab, var(--pd-color-text-secondary) 60%, transparent);
}
.k-box {
  width: 12px;
  height: 10px;
  border-radius: 3px;
  box-shadow: inset 0 0 0 1.5px var(--pd-color-text-secondary);
}
.k-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--pd-color-accent) 55%, var(--pd-color-text-secondary));
}

/* ---------- Feed first: the strip, then the posts in a centred reading column ---------- */
.stage-box.line {
  flex: none;
  height: 44px;
  margin: 6px var(--pd-size-margin) 0;
}
.expanded.feed .stage-box.line,
.expanded.feed .posts-head,
.expanded.feed .list,
.expanded.feed .sky-col > .composer-slot,
.expanded.feed .sky-col > .ended-box {
  /* Centre a 720px column; the list still scrolls at the column's edge. */
  --gutter: max(var(--pd-size-margin), calc((100% - 720px) / 2));
}
.expanded.feed .stage-box.line {
  margin: 10px var(--gutter) 0;
}
.expanded.feed .posts-head {
  padding: 14px var(--gutter) 10px;
  border-top: 1px solid var(--pd-color-border);
  margin-top: 8px;
}
.expanded.feed .list {
  padding: 0 var(--gutter) 16px;
}
/* (11) The silkscreen legend already draws the rule. */
.expanded.feed.panes .posts-head {
  border-top: 0;
  margin-top: 0;
}
.expanded.feed .sky-col > .composer-slot,
.expanded.feed .sky-col > .ended-box {
  padding-left: var(--gutter);
  padding-right: var(--gutter);
}

/* ---------- Posts ---------- */
.posts-col {
  width: clamp(360px, 36%, 480px);
  flex: none;
  display: flex;
  flex-direction: column;
  background: var(--pd-color-surface-sunken);
  border-left: 1px solid var(--pd-color-border);
}
.posts-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 22px var(--pd-size-margin) 10px;
}
.compact .posts-head {
  padding: 4px var(--pd-size-margin) 8px;
  border-top: 1px solid var(--pd-color-border);
  padding-top: 12px;
}
.posts-head b {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-headline-size);
}
.pill-count {
  font-size: var(--pd-type-caption-size);
  font-weight: 700;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--pd-color-surface);
  color: var(--pd-color-text-secondary);
}
.compact .pill-count {
  background: var(--pd-color-surface-sunken);
}
.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 var(--pd-size-margin) 16px;
}
.list > :deep(.card) {
  flex: none;
}
.empty {
  margin: 8px 0;
  font-size: var(--pd-type-footnote-size);
  color: var(--pd-color-text-secondary);
  text-align: center;
}
.ended-box {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin: 0;
  padding: 14px var(--pd-size-margin) calc(14px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--pd-color-border);
  background: var(--pd-color-surface);
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text-secondary);
}
.ended-box b {
  color: var(--pd-color-text);
}
.ended-box :deep(svg) {
  flex: none;
  margin-top: 2px;
}
.compact .composer-slot {
  --composer-bg: var(--pd-color-surface-sunken);
}

/* M20: a new post enters at the top; the others move down. */
.post-enter-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-enter), transform var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.post-enter-from {
  opacity: 0;
  transform: translateY(-16px);
}
.post-move {
  transition: transform var(--pd-motion-medium) var(--pd-motion-ease-standard);
}

/* ---------- Full panels ---------- */
.full-panel {
  margin: auto;
  width: min(460px, 100% - 32px);
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
  padding: 24px 0;
  overflow-y: auto;
  max-height: 100%;
}
.full-panel h1:focus {
  outline: none;
}
.full-panel p {
  margin: 0;
  color: var(--pd-color-text-secondary);
}
.save-pic,
.gone-pic {
  height: 150px;
  position: relative;
  flex: none;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: var(--pd-radius-card);
  background: var(--pd-color-surface);
  box-shadow: 0 0 0 1px var(--pd-color-border);
}
.link-field {
  width: 100%;
  border: 0;
  background: var(--pd-color-surface-sunken);
  border-radius: var(--pd-radius-field);
  padding: 10px;
  font: 12px/1.4 var(--pd-font-mono);
  color: var(--pd-color-text);
}
.warn-line {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin: 0;
  font-size: var(--pd-type-footnote-size);
  line-height: var(--pd-type-footnote-line);
  color: var(--pd-color-text) !important;
  font-weight: 600;
}
.warn-line :deep(svg) {
  flex: none;
  margin-top: 1px;
  color: var(--pd-color-warning);
}
.check {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--pd-size-target);
  font-size: var(--pd-type-footnote-size);
}
.check input {
  width: 20px;
  height: 20px;
  accent-color: var(--pd-color-accent);
}
.row-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.row-btns.end {
  justify-content: flex-end;
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: var(--pd-size-target);
  padding: 0 16px;
  border: 0;
  border-radius: var(--pd-radius-control);
  background: var(--pd-color-surface-sunken);
  color: var(--pd-color-accent-text);
  font-weight: 650;
  cursor: pointer;
}
.btn.primary {
  background: var(--pd-color-accent);
  color: var(--pd-color-on-accent);
}
.btn.destructive {
  background: var(--pd-color-danger);
  color: var(--pd-color-on-danger);
}
.btn.wide {
  width: 100%;
}
.btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* ---------- Overlays ---------- */
.scrim {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: var(--pd-color-scrim);
  display: grid;
  place-items: center;
  padding: 16px;
}
.scrim.bottom {
  place-items: end stretch;
  padding: 0;
}
.sheet {
  max-height: 88%;
  overflow-y: auto;
  padding: 8px var(--pd-size-margin) calc(20px + env(safe-area-inset-bottom));
  border-radius: var(--pd-radius-sheet) var(--pd-radius-sheet) 0 0;
  background: var(--pd-color-surface-raised);
}
.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: -8px;
  background: var(--pd-color-surface-raised);
  z-index: 1;
}
.sheet-head b {
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-headline-size);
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
.dialog {
  width: min(420px, 100%);
  padding: 20px;
  border-radius: var(--pd-radius-sheet);
  background: var(--pd-color-surface-raised);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
  display: flex;
  flex-direction: column;
  gap: 12px;
  outline: none;
}
.dialog h2 {
  margin: 0;
  font-family: var(--pd-font-display);
  font-size: var(--pd-type-headline-size);
}
.dialog p {
  margin: 0;
  color: var(--pd-color-text-secondary);
}
.phone-qr {
  width: min(240px, 70%);
  align-self: center;
}
.presenting {
  position: absolute;
  inset: 0;
  z-index: 30;
}
.notice {
  position: absolute;
  left: 50%;
  bottom: 96px;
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
.sheet-enter-active,
.sheet-leave-active {
  transition: opacity var(--pd-motion-medium) var(--pd-motion-ease-standard);
}
.sheet-enter-active .sheet,
.sheet-leave-active .sheet {
  transition: transform var(--pd-motion-medium) var(--pd-motion-ease-enter);
}
.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}
.sheet-enter-from .sheet,
.sheet-leave-to .sheet {
  transform: translateY(40px);
}

@container room (max-width: 1080px) {
  .panel {
    width: 268px;
  }
  .posts-col {
    width: 340px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .post-enter-from,
  .toast-enter-from,
  .sheet-enter-from .sheet,
  .sheet-leave-to .sheet {
    transform: none;
  }
  .post-move {
    transition: none;
  }
}
</style>
